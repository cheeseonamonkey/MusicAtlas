#!/usr/bin/env python3
"""Custom embeddings + nearest neighbours from the category-v1 topology.

Reads the topology section of a built static index (the same root/manifest
layout topology.py rewrites in place), builds the category-weighted
symmetrised adjacency W, and computes TWO custom embeddings of it, both by
a randomised range finder with CholeskyQR orthonormalisation (float32
throughout, block-wise Gram and rotation, so peak memory stays a few GB
at 1.6M artists):

  spectral   top-128 eigenvectors of the normalised operator
             D^-1/2 W D^-1/2. Global/community structure; peripheral
             artists embed well.
  profile    top-128 eigenvectors of the profile operator P = W^2,
             applied as two sparse matvecs (W^2 is never materialised),
             rows L2-normalised. Two artists are close when their
             length-2 neighbourhoods coincide, which is the geometry
             that behaves for hubs -- so this embedding, not the
             spectral one, is the source of the neighbours section.

Category weights (one witness per (pair, category) in the topology, so a
pair's weight is the max over the categories present, matching the
ranker's preference order): collaborations 1.0, covers 1.0,
production 0.8, memberships 0.7, professional 0.4.

Neighbours are extracted from the profile embedding with an Annoy
angular index. Annoy is ONLY the indexing/extraction layer over the
custom profile vectors -- it is not an embedding method. The index is
built on disk next to the index root and discarded: at 1.6M x 128 it is
far too large to ship, and only the extracted neighbours are written.

Writes three new sections into the same root, in the static-index Pack
format, and registers them in manifest.json (install-index.py rewrites
all sections generically, so no further wiring is needed to publish):

  embedding / profile_embedding
             one row per artist, block_size 512:
             {"dim":128, "scales":[f,...], "data":"<base64>"}
             data is row-major int8; value = q * scale, where
             scale = max|row| / 127 (0 for isolated artists).
  neighbors  one row per artist, block_size 512:
             {"counts":[c,...], "indices":"<base64>", "scores":"<base64>"}
             indices is little-endian int32, scores is int8 round(cos*127);
             row r holds counts[r] (<= 50) neighbours, best first,
             excluding the artist itself; isolated artists have count 0.

A self-check re-reads all three sections and fails loudly on any
mismatch: row counts vs manifest stats, finite scales, payload lengths,
no self-neighbours, in-range indices, non-increasing scores per row,
written top-1 cosines recomputed from the profile embedding, and a
recall check -- sampled artists' top-1 cosine must not trail the
brute-force best over a random 20k-artist candidate subset by > 0.05.

Embeddings are a per-snapshot artifact: this script runs against one
built index root (one corpus snapshot), never as part of a site deploy.

Usage: embeddings.py <index-root> [--dim 128] [--nn 50] [--trees 24]
"""
import argparse
import base64
from importlib import import_module
from pathlib import Path

import numpy as np
import orjson
from scipy import sparse

index = import_module("static-index")

WEIGHTS = {"collaborations": 1.0, "memberships": 0.7, "production": 0.8,
           "covers": 1.0, "professional": 0.4}
BLOCK = 512          # artists per section block, as topology's EDGES
OVERSAMPLE = 24
ITERATIONS = 3
SEED = 11
TREES = 24           # Annoy forest size for neighbour extraction
SEARCH_K_FACTOR = 5  # search_k = factor * trees * nn (Annoy default: 1x)


def log(*a):
    print(*a, flush=True)


def build_adjacency(root, m):
    """Stream the topology section into a weighted symmetrised CSR."""
    cats = orjson.loads((Path(__file__).resolve().parents[1] /
                         "ontology/categories.json").read_bytes())
    weight = [0.0] * 32
    for name, w in WEIGHTS.items():
        weight[cats[name]["bit"]] = w
    n = m["stats"]["artist"]
    indptr = np.zeros(n + 1, dtype=np.int64)
    rows = []
    count = 0
    for block in index.read_blocks(root, m, "topology"):
        for row in block:
            dests = []
            vals = []
            for j in range(0, len(row), 2):
                dest, word = row[j], row[j + 1]
                if dest == count:
                    continue
                w = weight[word & 31]
                if dests and dests[-1] == dest:   # one entry per category
                    if w > vals[-1]:
                        vals[-1] = w
                else:
                    dests.append(dest)
                    vals.append(w)
            rows.append((np.array(dests, dtype=np.int32),
                         np.array(vals, dtype=np.float32)))
            count += 1
            indptr[count] = indptr[count - 1] + len(dests)
    assert count == n, (count, n)
    indices = np.concatenate([r[0] for r in rows]) if rows else np.empty(0, np.int32)
    data = np.concatenate([r[1] for r in rows]) if rows else np.empty(0, np.float32)
    W = sparse.csr_matrix((data, indices, indptr), shape=(n, n))
    W = W.maximum(W.T).tocsr()
    log("weighted adjacency", n, "artists", W.nnz, "undirected entries")
    return W


def gram(A, B, block=200_000):
    G = np.zeros((A.shape[1], B.shape[1]), dtype=np.float32)
    for s in range(0, A.shape[0], block):
        e = min(s + block, A.shape[0])
        G += A[s:e].T @ B[s:e]
    return G


def rotate(X, R, block=200_000):
    out = np.empty((X.shape[0], R.shape[1]), dtype=np.float32)
    for s in range(0, X.shape[0], block):
        e = min(s + block, X.shape[0])
        out[s:e] = X[s:e] @ R
    return out


def range_eig(apply, n, dim):
    """Top-dim eigenvectors of a symmetric operator, randomised.

    `apply` maps an (n, k) float32 block to its image under the operator.
    Returns (U, evals) with U = eigenvectors * sqrt(max(evals, 0)).
    """
    M = dim + OVERSAMPLE
    rng = np.random.default_rng(SEED)
    Om = rng.standard_normal((n, M), dtype=np.float32)
    for it in range(ITERATIONS):
        Om = apply(Om)
        for _ in range(2):
            G = gram(Om, Om)
            # jitter scaled to the operator's magnitude (W^2 dwarfs I)
            jit = 1e-5 * max(float(np.trace(G)) / M, 1.0)
            L = np.linalg.cholesky(G + jit * np.eye(M, dtype=np.float32))
            Om = rotate(Om, np.linalg.inv(L).T)
        log("power iteration", it, "done")
    Y = apply(Om)
    G = gram(Om, Y)
    del Y
    G = (G + G.T) / 2
    evals, evecs = np.linalg.eigh(G.astype(np.float64))
    order = np.argsort(-evals)
    evals = evals[order][:dim].astype(np.float32)
    evecs = evecs[:, order][:, :dim].astype(np.float32)
    U = rotate(Om, evecs * np.sqrt(np.maximum(evals, 0))[None, :])
    del Om
    assert np.isfinite(U).all(), "non-finite embedding values"
    return U, evals


def embed(W, dim):
    """Spectral embedding: top eigenvectors of D^-1/2 W D^-1/2."""
    deg = np.asarray(W.sum(axis=1)).ravel()
    dinv = (1.0 / np.sqrt(np.maximum(deg, 1e-9))).astype(np.float32)

    def Anorm(X):
        return dinv[:, None] * (W @ (dinv[:, None] * X))

    U, evals = range_eig(Anorm, W.shape[0], dim)
    log("spectral eigh done; top eigenvalues", np.round(evals[:5], 4))
    assert 0.9 < evals[0] <= 1.001, evals[0]   # spectrum of D^-1/2 W D^-1/2
    return U, evals


def embed_profile(W, dim):
    """Profile-space embedding: top eigenvectors of P = W^2.

    P is applied as two sparse matvecs; the (dense, huge) W^2 matrix is
    never formed. Rows are L2-normalised, so cosine between rows of the
    embedding reflects shared length-2 neighbourhoods.
    """
    def P(X):
        return W @ (W @ X)

    V, evals = range_eig(P, W.shape[0], dim)
    log("profile eigh done; top eigenvalues", np.round(evals[:5], 1))
    assert evals[-1] >= -1e-3 * max(float(evals[0]), 1.0), evals[-1]  # PSD
    norms = np.linalg.norm(V, axis=1)
    live = norms > 0
    V[live] /= norms[live, None]
    return V, evals


def write_embedding(root, U, name):
    n, dim = U.shape
    for old in root.glob(name + "-*.bin"):
        old.unlink()
    pack = index.Pack(root, name)
    for s in range(0, n, BLOCK):
        block = U[s:s + BLOCK]
        scale = np.abs(block).max(axis=1) / 127.0
        safe = np.where(scale > 0, scale, 1.0)
        q = np.round(block / safe[:, None]).astype(np.int8)
        pack.add({"dim": dim, "scales": scale.tolist(),
                  "data": base64.b64encode(q.tobytes()).decode()})
    return pack.finish()


def nearest_annoy(V, nn, trees, root):
    """Top-nn cosine neighbours of the profile embedding, via Annoy.

    Annoy (angular metric) is purely the extraction index over the
    custom profile vectors. Artists with a zero profile row are left
    out of the index entirely: they get no neighbours and are never
    returned as one. The index lives on disk beside the index root and
    is deleted afterwards -- it is a build scratch artifact, far too
    large to publish.
    """
    from annoy import AnnoyIndex

    n, dim = V.shape
    best_i = np.full((n, nn), -1, dtype=np.int32)
    best_v = np.full((n, nn), -2.0, dtype=np.float32)
    live_ids = np.flatnonzero(np.linalg.norm(V, axis=1) > 0)
    if len(live_ids) == 0:
        return best_i, best_v
    path = Path(root) / "annoy-index.tmp"
    path.unlink(missing_ok=True)
    idx = AnnoyIndex(dim, "angular")
    idx.on_disk_build(str(path))
    for k, a in enumerate(live_ids):
        idx.add_item(k, V[a].tolist())
        if (k + 1) % 400_000 == 0:
            log("annoy add", k + 1, "/", len(live_ids))
    idx.build(trees)
    log("annoy index built:", len(live_ids), "items,", trees, "trees")
    search_k = SEARCH_K_FACTOR * trees * nn
    for k, a in enumerate(live_ids):
        ids, dists = idx.get_nns_by_item(k, nn + 1, search_k,
                                         include_distances=True)
        out = 0
        for j, dist in zip(ids, dists):
            b = int(live_ids[j])
            if b == a:
                continue
            best_i[a, out] = b
            best_v[a, out] = 1.0 - 0.5 * float(dist) ** 2  # angular -> cos
            out += 1
            if out == nn:
                break
        if (k + 1) % 400_000 == 0:
            log("annoy query", k + 1, "/", len(live_ids))
    idx.unload()
    path.unlink(missing_ok=True)
    return best_i, best_v


def write_neighbors(root, best_i, best_v):
    n, nn = best_i.shape
    for old in root.glob("neighbors-*.bin"):
        old.unlink()
    pack = index.Pack(root, "neighbors")
    for s in range(0, n, BLOCK):
        bi, bv = best_i[s:s + BLOCK], best_v[s:s + BLOCK]
        counts = (bi >= 0).sum(axis=1)
        idx = []
        sco = []
        for r in range(bi.shape[0]):
            c = int(counts[r])
            idx.append(bi[r, :c])
            sco.append(np.round(bv[r, :c] * 127).astype(np.int8))
        pack.add({"counts": counts.tolist(),
                  "indices": base64.b64encode(
                      np.concatenate(idx).astype("<i4").tobytes()).decode(),
                  "scores": base64.b64encode(
                      np.concatenate(sco).tobytes()).decode()})
    return pack.finish()


def check(root, m, U, V, dim, nn):
    n = m["stats"]["artist"]
    for section in ("embedding", "profile_embedding"):
        rows = 0
        for block in index.read_blocks(root, m, section):
            raw = base64.b64decode(block["data"])
            assert block["dim"] == dim
            assert len(raw) == len(block["scales"]) * dim
            assert all(np.isfinite(block["scales"]))
            rows += len(block["scales"])
        assert rows == n, (section, rows, n)
    rows = 0
    sampled = []
    for block in index.read_blocks(root, m, "neighbors"):
        counts = block["counts"]
        idx = np.frombuffer(base64.b64decode(block["indices"]), dtype="<i4")
        sco = np.frombuffer(base64.b64decode(block["scores"]), dtype=np.int8)
        assert len(idx) == len(sco) == sum(counts)
        assert (idx >= 0).all() and (idx < n).all()
        pos = 0
        for r, c in enumerate(counts):
            row = sco[pos:pos + c]
            assert (row[:-1] >= row[1:]).all(), "scores not non-increasing"
            assert rows + r not in idx[pos:pos + c], "self-neighbour"
            if c and len(sampled) < 8 and (rows + r) % 9973 == 0:
                sampled.append((rows + r, int(idx[pos]), int(row[0])))
            pos += c
        rows += len(counts)
    assert rows == n, (rows, n)
    # written top-1 cosines must match the profile embedding they came from
    for a, b, s in sampled:
        cos = float(V[a] @ V[b])   # V rows are L2-normalised
        assert abs(cos - s / 127) < 0.02, (a, b, cos, s / 127)
    # recall: Annoy's top-1 must not trail a dumb 20k-subset scan by much
    rng = np.random.default_rng(SEED)
    subset = rng.choice(n, size=min(20_000, n), replace=False)
    sub = V[subset]
    for a, b, s in sampled:
        sims = sub @ V[a]
        sims[subset == a] = -2.0
        best_sub = float(sims.max())
        cos = float(V[a] @ V[b])
        assert cos >= best_sub - 0.05, (a, cos, best_sub)
    log("self-check passed:", n, "artists,", len(sampled), "sampled neighbours")


def build(root, dim, nn, trees):
    m = orjson.loads((root / "manifest.json").read_bytes())
    assert m["edge_encoding"] == "category-v1", m["edge_encoding"]
    W = build_adjacency(root, m)
    U, evals = embed(W, dim)
    V, pevals = embed_profile(W, dim)
    del W
    emb = write_embedding(root, U, "embedding")
    pemb = write_embedding(root, V, "profile_embedding")
    best_i, best_v = nearest_annoy(V, nn, trees, root)
    nei = write_neighbors(root, best_i, best_v)
    empty = int((best_i[:, 0] < 0).sum())
    del best_i, best_v
    m["sections"]["embedding"] = {**emb, "block_size": BLOCK, "dim": dim,
                                  "encoding": "int8-rowscale-b64"}
    m["sections"]["profile_embedding"] = {**pemb, "block_size": BLOCK,
                                          "dim": dim,
                                          "encoding": "int8-rowscale-b64"}
    m["sections"]["neighbors"] = {**nei, "block_size": BLOCK, "count": nn,
                                  "encoding": "topk-pairs-b64"}
    m["embeddings"] = {
        "dim": dim, "nn": nn, "weights": WEIGHTS,
        "source": "topology category-v1",
        "methods": {
            "embedding": "custom spectral: top eigenvectors of "
                         "D^-1/2 W D^-1/2 (randomised range finder, "
                         "CholeskyQR)",
            "profile_embedding": "custom profile-space: top eigenvectors "
                                 "of W^2, applied as two sparse matvecs "
                                 "(randomised range finder, CholeskyQR), "
                                 "rows L2-normalised",
        },
        "neighbors": {"source": "profile_embedding",
                      "extraction": "Annoy angular index (approximate "
                                    "nearest-neighbour extraction over "
                                    "the custom profile vectors)",
                      "n_trees": trees,
                      "search_k": SEARCH_K_FACTOR * trees * nn},
        "eigenvalues_top": [round(float(x), 6) for x in evals[:8]],
        "profile_eigenvalues_top": [round(float(x), 3) for x in pevals[:8]],
        "artists_without_neighbours": empty}
    (root / "manifest.json").write_bytes(orjson.dumps(m))
    log("sections written; artists without neighbours:", empty)
    check(root, m, U, V, dim, nn)
    print("embeddings complete", m["stats"]["artist"], "artists", flush=True)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("root", type=Path)
    p.add_argument("--dim", type=int, default=128)
    p.add_argument("--nn", type=int, default=50)
    p.add_argument("--trees", type=int, default=TREES)
    a = p.parse_args()
    build(a.root, a.dim, a.nn, a.trees)
