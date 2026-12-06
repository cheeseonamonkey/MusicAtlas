#!/usr/bin/env python3
"""Spectral embeddings + nearest neighbours from the category-v1 topology.

Reads the topology section of a built static index (the same root/manifest
layout topology.py rewrites in place), builds the category-weighted
symmetrised adjacency, and computes the top-128 eigenvectors of the
normalised operator D^-1/2 W D^-1/2 by a randomised range finder with
CholeskyQR orthonormalisation (float32 throughout, block-wise Gram and
rotation, so peak memory stays a few GB at 1.6M artists).

Category weights (one witness per (pair, category) in the topology, so a
pair's weight is the max over the categories present, matching the ranker's
preference order): collaborations 1.0, covers 1.0, production 0.8,
memberships 0.7, professional 0.4.

Writes two new sections into the same root, in the static-index Pack
format, and registers them in manifest.json (install-index.py rewrites
all sections generically, so no further wiring is needed to publish):

  embedding  one row per artist, block_size 512:
             {"dim":128, "scales":[f,...], "data":"<base64>"}
             data is row-major int8; value = q * scale, where
             scale = max|row| / 127 (0 for isolated artists).
  neighbors  one row per artist, block_size 512:
             {"counts":[c,...], "indices":"<base64>", "scores":"<base64>"}
             indices is little-endian int32, scores is int8 round(cos*127);
             row r holds counts[r] (<= 50) neighbours, best first,
             excluding the artist itself; isolated artists have count 0.

A self-check re-reads both sections and fails loudly on any mismatch:
row counts vs manifest stats, finite scales, no self-neighbours,
non-increasing scores, and top-1 cosines recomputed from the embedding.

Usage: embeddings.py <index-root> [--dim 128] [--nn 50]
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


def embed(W, dim):
    n = W.shape[0]
    deg = np.asarray(W.sum(axis=1)).ravel()
    dinv = (1.0 / np.sqrt(np.maximum(deg, 1e-9))).astype(np.float32)

    def Anorm(X):
        return dinv[:, None] * (W @ (dinv[:, None] * X))

    M = dim + OVERSAMPLE
    rng = np.random.default_rng(SEED)
    Om = rng.standard_normal((n, M), dtype=np.float32)
    for it in range(ITERATIONS):
        Om = Anorm(Om)
        for _ in range(2):
            G = gram(Om, Om)
            L = np.linalg.cholesky(G + 1e-5 * np.eye(M, dtype=np.float32))
            Om = rotate(Om, np.linalg.inv(L).T)
        log("power iteration", it, "done")
    Y = Anorm(Om)
    G = gram(Om, Y)
    del Y
    G = (G + G.T) / 2
    evals, evecs = np.linalg.eigh(G.astype(np.float64))
    order = np.argsort(-evals)
    evals = evals[order][:dim].astype(np.float32)
    evecs = evecs[:, order][:, :dim].astype(np.float32)
    log("eigh done; top eigenvalues", np.round(evals[:5], 4))
    assert 0.9 < evals[0] <= 1.001, evals[0]   # spectrum of D^-1/2 W D^-1/2
    U = rotate(Om, evecs * np.sqrt(np.maximum(evals, 0))[None, :])
    del Om
    assert np.isfinite(U).all(), "non-finite embedding values"
    return U, evals


def write_embedding(root, U):
    n, dim = U.shape
    for old in root.glob("embedding-*.bin"):
        old.unlink()
    pack = index.Pack(root, "embedding")
    for s in range(0, n, BLOCK):
        block = U[s:s + BLOCK]
        scale = np.abs(block).max(axis=1) / 127.0
        safe = np.where(scale > 0, scale, 1.0)
        q = np.round(block / safe[:, None]).astype(np.int8)
        pack.add({"dim": dim, "scales": scale.tolist(),
                  "data": base64.b64encode(q.tobytes()).decode()})
    return pack.finish()


def nearest(U, nn):
    """Exact top-nn cosine neighbours, block-wise; U is normalised in place."""
    n = U.shape[0]
    norms = np.linalg.norm(U, axis=1)
    live = norms > 0
    U[live] /= norms[live, None]
    best_i = np.full((n, nn), -1, dtype=np.int32)
    best_v = np.full((n, nn), -2.0, dtype=np.float32)
    QB, TB = 2048, 16384
    for qs in range(0, n, QB):
        qe = min(qs + QB, n)
        if not live[qs:qe].any():
            continue
        Q = U[qs:qe]
        bi = best_i[qs:qe]
        bv = best_v[qs:qe]
        for ts in range(0, n, TB):
            te = min(ts + TB, n)
            sims = Q @ U[ts:te].T
            dead = np.flatnonzero(~live[ts:te])
            if len(dead):
                sims[:, dead] = -2.0
            for i in range(max(qs, ts), min(qe, te)):   # self-exclusion
                sims[i - qs, i - ts] = -2.0
            take = min(nn, te - ts)
            part = np.argpartition(-sims, take - 1, axis=1)[:, :take]
            pv = np.take_along_axis(sims, part, axis=1)
            ci = np.concatenate([bi, part + ts], axis=1)
            cv = np.concatenate([bv, pv], axis=1)
            keep = np.argpartition(-cv, nn - 1, axis=1)[:, :nn]
            bi = np.take_along_axis(ci, keep, axis=1)
            bv = np.take_along_axis(cv, keep, axis=1)
        best_i[qs:qe] = bi
        best_v[qs:qe] = bv
        log("neighbours", qe, "/", n)
    best_i[~live] = -1
    best_v[~live] = -2.0
    order = np.argsort(-best_v, axis=1)
    best_i = np.take_along_axis(best_i, order, axis=1)
    best_v = np.take_along_axis(best_v, order, axis=1)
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


def check(root, m, U, dim, nn):
    n = m["stats"]["artist"]
    rows = 0
    for block in index.read_blocks(root, m, "embedding"):
        raw = base64.b64decode(block["data"])
        assert block["dim"] == dim
        assert len(raw) == len(block["scales"]) * dim
        assert all(np.isfinite(block["scales"]))
        rows += len(block["scales"])
    assert rows == n, (rows, n)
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
    norms = np.maximum(np.linalg.norm(U, axis=1), 1e-9)
    for a, b, s in sampled:
        cos = float(U[a] @ U[b] / (norms[a] * norms[b]))
        assert abs(cos - s / 127) < 0.02, (a, b, cos, s / 127)
    log("self-check passed:", n, "artists,", len(sampled), "sampled neighbours")


def build(root, dim, nn):
    m = orjson.loads((root / "manifest.json").read_bytes())
    assert m["edge_encoding"] == "category-v1", m["edge_encoding"]
    W = build_adjacency(root, m)
    U, evals = embed(W, dim)
    del W
    emb = write_embedding(root, U)
    best_i, best_v = nearest(U, nn)
    nei = write_neighbors(root, best_i, best_v)
    empty = int((best_i[:, 0] < 0).sum())
    del best_i, best_v
    m["sections"]["embedding"] = {**emb, "block_size": BLOCK, "dim": dim,
                                  "encoding": "int8-rowscale-b64"}
    m["sections"]["neighbors"] = {**nei, "block_size": BLOCK, "count": nn,
                                  "encoding": "topk-pairs-b64"}
    m["embeddings"] = {"dim": dim, "nn": nn, "weights": WEIGHTS,
                       "source": "topology category-v1",
                       "eigenvalues_top": [round(float(x), 6) for x in evals[:8]],
                       "artists_without_neighbours": empty}
    (root / "manifest.json").write_bytes(orjson.dumps(m))
    log("sections written; artists without neighbours:", empty)
    check(root, m, U, dim, nn)
    print("embeddings complete", m["stats"]["artist"], "artists", flush=True)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("root", type=Path)
    p.add_argument("--dim", type=int, default=128)
    p.add_argument("--nn", type=int, default=50)
    a = p.parse_args()
    build(a.root, a.dim, a.nn)
