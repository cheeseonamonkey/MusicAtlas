# Review Round 2, Slice A — the embeddings builder (NEVER executed)

Scope: `scripts/embeddings.py` on branch `feat/embeddings-ci` (commits `ded51ce`,
`100e5732`, `5e64009`) and `.github/workflows/embeddings.yml` (`a341b6c`).
Cross-read for format/behaviour contracts: `scripts/static-index.py`,
`scripts/topology.py`, `scripts/people.py`, `scripts/rank-index.py`,
`scripts/install-index.py`, `scripts/pages-release.py`, `scripts/corpus.py`,
`ontology/categories.json`, `ontology/relations.json` (all at `feat/embeddings-ci`).

Method: plain-text reading only. No clone, no execution. This code's first run is a
45–75 min CI job, so every finding below is priced accordingly: a bug that fires at
minute 40 costs the whole run.

Line numbers are `scripts/embeddings.py` unless prefixed `yml:`.

---

## HIGH

### E1 — The workflow runs Annoy at the default 24 trees; the disk will not hold it
- **Where:** `yml:54` (the `uv run … python scripts/embeddings.py .cache/index`
  invocation passes no `--trees`), `embeddings.py:108` (`TREES = 24`),
  `embeddings.py:390–415` (`nearest_annoy`, `on_disk_build`).
- **Mechanism:** The Annoy on-disk index is ~2 nodes per item per tree; at the joint
  dim (~128 profile + ~17 signals ≈ 145) each node is ≈ 590 B. For ~1.59M live
  artists: 24 trees ≈ 76M nodes ≈ **25–45 GB** (the range reflects node-packing
  uncertainty). A standard `ubuntu-latest` runner has ~14 GB of free disk. The build
  dies with ENOSPC / an Annoy build failure deep into the run — after the two
  eigensolves have already burned their 15–30 min. The staged local recommendation
  for the first run was `--trees 8` (~9–13 GB); the workflow never encodes it, and
  the `release: published` trigger (yml:14–15) will hit the same wall automatically
  on the next corpus release.
- **Prepared fix:** add a `trees` dispatch input (default `8`) and pass it through;
  release-triggered runs use the same default:
  ```yaml
  # yml, under workflow_dispatch.inputs:
        trees:
          description: Annoy trees (8 ≈ 9-13 GB index; 24 does not fit a standard runner)
          required: false
          default: '8'
  # yml:54:
        run: uv run --no-project --with numpy==2.2.6 --with scipy==1.15.3 --with orjson==3.11.4 --with annoy==1.17.3 python scripts/embeddings.py .cache/index --trees "${{ inputs.trees || '8' }}"
  ```
  (`inputs.trees` is empty on release events, hence the `|| '8'` fallback.)

### E2 — The outputs cache key ignores the code, so fixed bugs silently ship stale embeddings
- **Where:** `yml:40–45` (`key: embeddings-${{ steps.tag.outputs.tag }}`).
- **Mechanism:** `actions/cache` entries are immutable per key. Re-dispatching the
  workflow for the same snapshot after *any* fix to `embeddings.py` (e.g. the E1/E3
  fixes) produces a cache **hit**: fetch, build and collect are all skipped, and the
  artifact uploaded is the previous run's output — built by the old, buggy code —
  with a green checkmark and a ~1-minute runtime as the only tells. For a pipeline
  whose first runs are expected to be debugged iteratively, this is the failure mode
  most likely to burn a day.
- **Prepared fix:**
  ```yaml
          key: embeddings-${{ steps.tag.outputs.tag }}-${{ hashFiles('scripts/embeddings.py', '.github/workflows/embeddings.yml') }}
  ```
  Any change to the builder or the workflow busts the cache; an unchanged re-run
  still restores.

---

## MEDIUM

### E3 — CholeskyQR in float32 with a fixed jitter can break down on the W² block
- **Where:** `embeddings.py:310–327` (`range_eig`; Gram at 322 via `gram()`,
  factorisation at 325–326).
- **Mechanism:** `gram()` accumulates `OmᵀOm` in float32 over 1.6M rows; its noise
  floor is ~1e-6–1e-5 relative. After 3 power iterations of `apply = W²`, the block's
  columns concentrate hard on the top eigenspace, so the Gram's small eigenvalues
  fall to/below that floor. The jitter (`1e-5 × trace/M`, line 324) is the same order
  as the noise: `np.linalg.cholesky` can still raise `LinAlgError` (crash, ~15+ min
  in, no checkpoint), or succeed while the tail directions come out essentially
  un-orthonormalised (CholeskyQR has no pivoting; it needs κ(Om) ≲ eps^-½ ≈ 3×10³ in
  float32). The second QR pass (the `for _ in range(2)` loop) only helps *after* a
  successful first factorisation.
- **Prepared fix:** compute the Gram in float64 (the matrix is 152×152; the block
  products can upcast per block at negligible cost) and escalate jitter on failure:
  ```python
  def gram64(A, B, block=200_000):
      G = np.zeros((A.shape[1], B.shape[1]), dtype=np.float64)
      for s in range(0, A.shape[0], block):
          e = min(s + block, A.shape[0])
          G += A[s:e].astype(np.float64).T @ B[s:e].astype(np.float64)
      return G
  ```
  and in `range_eig`, replace lines 322–326's inner body with:
  ```python
          for _ in range(2):
              G = gram64(Om, Om)
              base = 1e-10 * max(float(np.trace(G)) / M, 1.0)
              for attempt in range(4):
                  try:
                      L = np.linalg.cholesky(
                          G + (base * 30 ** attempt) * np.eye(M))
                      break
                  except np.linalg.LinAlgError:
                      if attempt == 3:
                          raise
              Om = rotate(Om, np.linalg.inv(L).T.astype(np.float32))
  ```
  (float64 Gram also improves the final Rayleigh–Ritz if `gram` at line 329 is
  swapped to `gram64` with the result cast back — one-line change, same helper.)

### E4 — Category bits/weights are read from the checkout, not from the snapshot being embedded
- **Where:** `embeddings.py:121–124` (`build_adjacency` loads
  `ontology/categories.json` relative to `__file__`).
- **Mechanism:** The run asserts only `m["edge_encoding"] == "category-v1"`
  (line 518). The bit→weight mapping comes from whatever commit the workflow
  checked out (the dispatch branch, or the release tag's commit for
  release-triggered runs) — *not* from the snapshot. The snapshot's own manifest
  already pins the exact categories it was built with (`topology.py` writes
  `m["categories"] = cats`). If the bit assignment or a weight ever changes between
  the snapshot build and an embeddings re-run, the builder silently embeds a
  different graph than the one the manifest describes. Bits are stable today, so
  this is latent — but the pinned copy exists precisely to close this hole.
- **Prepared fix:** in `build()`, pass the manifest's copy through:
  ```python
      W, cat_counts = build_adjacency(root, m)
  ```
  →
  ```python
      W, cat_counts = build_adjacency(root, m)
  ```
  with `build_adjacency` changed at lines 121–124 to:
  ```python
      cats = m.get("categories") or orjson.loads(
          (Path(__file__).resolve().parents[1] /
           "ontology/categories.json").read_bytes())
  ```

### E5 — A hard assert on a stochastic quantity guards the end of the spectral stage
- **Where:** `embeddings.py:352` — `assert 0.9 < evals[0] <= 1.001`.
- **Mechanism:** `evals[0]` is a Ritz value from 3 power iterations; Ritz values
  underestimate λmax (= 1 for the normalised operator). It will *probably* clear
  0.9 — but "probably" is doing real work: convergence of the top Ritz value depends
  on the spectral gap structure of this specific snapshot, the quantity is computed
  ~10 minutes into the job, and if it lands at 0.89 the run dies with nothing to
  show. An assert is the wrong tool for a diagnostic bound on an approximate solver.
- **Prepared fix:** demote to a loud warning with a much wider sanity band:
  ```python
      if not 0.5 < evals[0] <= 1.01:
          log("WARNING: spectral top Ritz value out of expected band:", evals[0])
  ```
  (Keep a hard failure only for the truly impossible: non-finite or ≤ 0.)

### E6 — The manifest is written *before* the self-check runs
- **Where:** `embeddings.py:586–588` — `manifest.json` is written, then `check()`
  is called.
- **Mechanism:** If `check()` fails, the root is left with a manifest that
  registers four sections which failed validation. In the workflow this is cosmetic
  (the job fails, Collect never runs). In any manual/local run — exactly how this
  builder will be debugged — the poisoned root looks publishable, and
  `install-index.py` would happily prefix and ship the sections.
- **Prepared fix:** swap the two statements (check reads the in-memory `m`, which
  already carries the new sections, so nothing else changes):
  ```python
      check(root, m, X, dim, nn, int(S.shape[1]))
      (root / "manifest.json").write_bytes(orjson.dumps(m))
  ```

---

## LOW

### E7 — The self-check's two strongest assertions can pass vacuously
- **Where:** `embeddings.py:494–513` (`check`).
- **Mechanism:** The written-top-1 recomputation and the 20k-subset recall check
  iterate over `sampled`, which is filled only from rows satisfying
  `c > 0 and (rows + r) % 9973 == 0`, capped at 8. On the real corpus ~160 rows
  qualify and the cap fills, so this is an edge case — but if `sampled` were empty
  (small test root, or a neighbour section that is somehow all-empty), both checks
  silently no-op and the log still prints "self-check passed". An all-empty
  neighbour section is precisely the silent failure these checks exist to catch.
- **Prepared fix:** after the block loop (before the sampled checks):
  ```python
      assert sampled or n <= 20_000, "self-check sampled no neighbours"
  ```

### E8 — `uv run` doesn't pin the interpreter; Annoy's wheel availability depends on it
- **Where:** `yml:54`.
- **Mechanism:** `annoy==1.17.3` ships wheels up to cp312. If `uv run --no-project`
  resolves a newer managed interpreter (3.13+), Annoy falls back to a source build —
  it works on the runner (compilers are present) but adds minutes and a failure
  surface for no benefit. Pinning removes the variance:
  ```yaml
        run: uv run --no-project --python 3.12 --with numpy==2.2.6 --with scipy==1.15.3 --with orjson==3.11.4 --with annoy==1.17.3 python scripts/embeddings.py .cache/index --trees "${{ inputs.trees || '8' }}"
  ```

### E9 — Spectral dim 0 is the trivial eigenvector (≈ √degree), and nothing says so
- **Where:** `embeddings.py:342–353` (`embed`).
- **Mechanism:** The top eigenvector of D^-½WD^-½ is D^½**1** (λ = 1): after the
  √λ row scaling, column 0 of the `embedding` section is essentially √degree — a
  structural meta-feature of exactly the kind the signals design excludes, sitting
  inside the shipped spectral embedding. Neighbours are unaffected (they come from
  the profile embedding), and many spectral pipelines keep the trivial component —
  but a consumer doing cosine NN over the `embedding` section will get
  degree-dominated results and no warning. At minimum the manifest's method string
  should disclose it; dropping the first Ritz pair (take `dim+1`, slice off pair 0)
  is the cleaner variant if the section is ever used for NN.

### E10 — `range_eig` has no convergence measurement; ITERATIONS=3 is taken on faith
- **Where:** `embeddings.py:105–107, 310–340`.
- **Mechanism:** No Ritz-residual or subspace-angle check exists; the tail of the
  128-dim spectrum (where the normalised operator's eigenvalues crowd) will be
  weakly resolved at 3 iterations, and `eigenvalues_top` recorded in the manifest
  (line ~578) presents the first 8 Ritz values as "eigenvalues" without an
  approximation caveat. Acceptable for a v1 embedding; worth one log line of
  residuals (`‖A·u − λu‖` on the final Ritz pairs — one extra `apply` on 128
  columns) so the first real run reports how converged it actually was, and a
  manifest note that values are Ritz estimates.

### E11 — `build_adjacency` is a pure-Python loop over 13.9M edge entries, and holds every row twice
- **Where:** `embeddings.py:116–166`.
- **Mechanism:** The per-entry Python loop over ~13.88M directed entries (dict
  lookups, per-entry branching) will take minutes, and `rows` retains 1.6M pairs of
  small numpy arrays (~0.5–0.7 GB of object overhead) until the `concatenate`.
  Neither threatens the 180-min budget; both are free to improve later by
  vectorising per block (rows within a block are flat lists; `np.unique` over the
  concatenated block array gives the same max-per-(dest) collapse). Not worth
  touching before the first run — flagging so the runtime is attributed correctly
  when the CI log shows a long silent stretch before "weighted adjacency".

### E12 — Peak memory ≈ 4–4.5 GB: fine on today's runner, worth knowing where it sits
- **Where:** `range_eig` (Om is 1.6M×152 float32 ≈ 0.97 GB; `apply` and `rotate`
  each allocate a second/third full copy → ~2.9 GB transient), `build` (U + V + X
  ≈ 2.6 GB co-resident), `check` (adds the normalised copy Xn ≈ 0.93 GB),
  `nearest_annoy` (`best_i` + `best_v` ≈ 0.64 GB while X is alive).
- **Mechanism:** No single blowup; the phases stack politely. ~4.5 GB worst-case
  fits the current 16 GB `ubuntu-latest` runner comfortably and a 7 GB runner
  barely. If `--dim` is ever raised, Om grows linearly and is the first thing to
  squeeze (rotate/apply could work in Om-sized chunks against a preallocated
  buffer). No fix prepared — informational.

### E13 (trivia) — Docstring overstates what `cat_counts` counts
- **Where:** `embeddings.py:118–120` vs `topology.py:33–41`.
- **Mechanism:** The docstring says "raw directed edge counts per category". The
  topology section stores **one entry per (pair, category)** (`pairs` dict in
  topology.py collapses witnesses first), so the counts are pair–category
  incidences, not witness counts. The category *mix* derived from them is
  unaffected semantically (arguably better: witness-heavy pairs don't dominate the
  mix), but the doc should say what the number is.

---

## Verified clean

- **Category bit convention.** `ontology/categories.json` defines `bit` as the mask
  *value* (1/2/4/8/16); topology words carry exactly one such bit in the low 5 bits
  (`topology.py` builds `(w<<5)|bit` from a `(dest, bit)`-keyed dict). The
  `weight[word & 31]` / `bitcol` indexing in `build_adjacency` is consistent with
  that convention, and the weights match the settled order (collaborations 1.0,
  covers 1.0, production 0.8, memberships 0.7, professional 0.4).
- **Consecutive-collapse dedupe is exact.** `topology.py` emits rows
  `sorted(pairs.items())` — sorted by `(dest, bit)` — so all entries for a dest are
  consecutive, and `build_adjacency`'s take-the-max collapse yields exactly one
  entry per (pair, best category), as the docstring promises. `W.maximum(W.T)`
  therefore never sees duplicate stored entries.
- **CholeskyQR algebra.** With G = OmᵀOm = LLᵀ, `rotate(Om, inv(L).T)` computes
  Om·L^-ᵀ, the correct orthonormaliser; the double pass is standard CholeskyQR2.
  The final Rayleigh–Ritz (G = OmᵀA·Om, symmetrised, float64 `eigh`, descending
  sort, √λ column scaling) is textbook.
- **W² operator.** Applied as two sparse matvecs, never materialised; the PSD
  assert on the smallest retained Ritz value is sound (Ritz values of a PSD
  operator w.r.t. an orthonormal basis are ≥ 0 up to float error). Live-row
  reasoning holds: any artist with ≥ 1 edge has W²[i,i] ≥ w² > 0, so
  live ⟺ has-edges (up to Ritz approximation).
- **Annoy usage.** Angular→cos conversion `1 − d²/2` is the correct inversion of
  Annoy's angular distance √(2(1−cos)). `search_k = 5 × trees × nn` (6000 at
  defaults) is sane. Lifecycle is right: stale file unlinked before
  `on_disk_build`, `unload()` before `unlink()` after queries, and the index is
  never copied into the outputs (yml:58–64 collects only sections + manifest).
  Self is excluded by construction and asserted in `check`.
- **int8 quantisation.** Per-row scale = max|row|/127 with the zero-row case made
  safe (`safe = 1`, q = 0, stored scale 0 → decodes to exact zeros); `check`
  asserts finite scales and exact payload lengths per block. Round-trip error
  ≤ scale/2 per value, as documented.
- **Pack format compatibility.** The builder uses `static-index.Pack` itself —
  same gzip-per-block members, same `[pack, offset, size]` index, same
  `{name}.index.json.gz` — and registers sections exactly the way `static-index`
  does (`finish()` dict + `block_size`, here 512 = topology's `EDGES`). Old pack
  files are glob-deleted before rewriting, per section, with no cross-section
  collisions (`embedding-*` does not match `profile_embedding-*`).
- **Publishing wiring claim is true.** `install-index.py` iterates
  `m["sections"].values()` generically and prefixes `index`/`packs` for every
  section — the four new sections publish with no further wiring, as the docstring
  claims.
- **Signals contracts all check out.** Role strings in `ROLES` match
  `ontology/relations.json` exactly (performer/featured/producer/original); fact
  rows are `[id, kind, title, source, people]` with `person[0]`/`person[1]` =
  artist/role, as read. Profile rows are `[type, disambiguation]` (`people.py`
  pack) and `TYPE_ORDER` matches the MusicBrainz `artist_type` vocabulary. The
  rank file contract matches `rank-index.py`'s output (`{"popular": {ordinal:
  rank}}`, written only into the *installed* root — so popularity is correctly
  skipped, with the reason recorded, for the plain root the workflow extracts).
- **The 10% signals scaling is exact, not approximate.** Live profile rows are
  L2-normalised (mean norm 1.0), so `scale = 0.10 × 1.0 / mean‖S_live‖` makes the
  realised mean-norm ratio 0.10 by construction; the self-check's 0.09–0.11 band
  has an enormous margin and cannot flake. Absent signal sources skip gracefully
  with reasons recorded in the manifest.
- **Neighbour section integrity.** Counts derive from the −1 sentinel, filled
  entries are packed from slot 0 by construction, and int8 score rounding is
  monotone, so the non-increasing order `check` asserts survives quantisation.
- **Workflow mechanics (other than E1/E2/E8).** Triggers match the per-snapshot
  doctrine (dispatch + `corpus-mb-*` release published, job-level `if` re-checks
  the prefix); `pages-release.py` is stdlib-only (system `python3` suffices) and
  sha256-verifies the tar; the tar is flat (`install-index.py` reads
  `manifest.json` at the extract root of the same archive), matching the
  workflow's `.cache/index` assumption; on a cache hit the restored outputs are
  still uploaded as the artifact; timeout 180 min is honest headroom.
- **Import chain.** `import_module("static-index")` works for the hyphenated
  module name, `scripts/` is on `sys.path` when run as
  `python scripts/embeddings.py`, and the transitive import (`corpus`) needs only
  gzip/orjson — no hidden heavy dependency joins the CI job.
- **Isolated artists.** Zero rows propagate safely through both operators, the
  quantiser, and the neighbour writer (count 0); they are excluded from the Annoy
  index both as queries and as results, as designed.
