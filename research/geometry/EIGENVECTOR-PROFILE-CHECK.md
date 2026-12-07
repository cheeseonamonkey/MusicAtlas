# Eigenvector Profile Check — does the shipped compression preserve the validated geometry?

Measured 2026-12-07 on the GEOMETRY-VALIDATION footing: the same doctrine-weighted
symmetrised adjacency (`analysis/snap2/geomval/W.npz`), the same degree-stratified
sample (2,100 artists) plus all 444 resolved lexicon exemplars (2,496 rows), the
same instruments (RV + off-diagonal Pearson on cosine Grams, NN@10 within the
sample on the 2,100 base artists, area dispersion / LOO nearest-centroid on the
444 exemplars). Width is **96** throughout (user-settled); the 128 figures from
GEOMETRY-VALIDATION are cited as reference context, not recomputed.
Scripts and intermediates: `analysis/snap2/eigcheck/` (`eig1_rangefinder.py`,
`eig2_metrics96.py`, `eig_metrics96.json`). All numbers MEASURED.

**Verdict up front: the gate fails.** At width 96 the shipped eigenvector method
preserves roughly **half** the kernel alignment and **~4 of 10** neighbours of the
exact geometry, where truncated rows at the same width preserve **0.83 RV and
~7 of 10**. Firing the Embeddings workflow publishes the eigenvector
representation, so it would publish an **unvalidated** geometry — and width is
not the problem: truncated rows at 96 (RV 0.833) sit within noise of truncated
rows at 128 (RV 0.863). The divergence is in the method, detailed below.

---

## 1. The shipped method, as actually specified

Read from `scripts/embeddings.py` on main (2026-12-07, read-only via the
Contents API) and reproduced in an independent reimplementation following the
code exactly:

- Adjacency: category-weighted symmetrised W, per-pair weight = max over
  category bits present. **The shipped `GEOMETRY_WEIGHTS` on current main are
  the doctrine weights** (collaborations 1.0 / production 0.8 / memberships 0.6 /
  professional 0.4 / covers 0.25) — identical to the adjacency used here. (This
  corrects GEOMETRY-VALIDATION §4: its "shipped weights are stale" item no
  longer holds on main.)
- `embed_profile`: top-`dim` eigenvectors of **P = W²**, applied as two sparse
  matvecs (W² never materialised), via `range_eig`:
  - randomised range finder: Gaussian sketch, seed 11, sketch width
    dim + 24 (oversample), **3 power iterations**, each followed by double
    CholeskyQR orthonormalisation (float64 Gram, jitter-escalating Cholesky);
  - Rayleigh–Ritz on the sketch: float64 `eigh` of the symmetrised projected
    Gram, top-`dim` modes kept;
  - **U = eigenvectors × √max(eigenvalue, 0)** (the same `range_eig` return
    convention the spectral embedding uses);
  - rows of U **L2-normalised** (zero rows stay zero; 1,595,203 of 1,595,768
    rows live, matching the isolate count).
- Publication encoding: per-row int8 quantisation, scale = max|row| / 127.
  Measured below: it costs nothing (RV 0.4512 → 0.4512).

## 2. Headline battery at width 96 (vs exact W² rows, the reference)

| Representation | RV | Pearson (off-diag) | NN@10 mean / median |
|---|---|---|---|
| **Truncated rows, top-96** | **0.833** | **0.845** | **6.98 / 8** |
| **Shipped eigenvectors, top-96** | **0.451** | **0.402** | **4.13 / 4** |
| Shipped eigenvectors, int8-published | 0.451 | 0.402 | 4.13 / 4 |
| Shipped eigenvectors, top mode deleted | 0.347 | 0.293 | 4.05 / 4 |
| *Reference context (width 128, from GEOMETRY-VALIDATION)* | | | |
| Truncated rows, top-128 | 0.863 | 0.872 | 7.27 / 8 |
| Spectral v2 (negative control) | 0.183 | 0.118 | 0.95 / 0 |

The eigenvector profile is a real geometry — it is 2.5× spectral's RV — but it
is not the validated one, and it is not close: it loses ~0.38 RV and ~2.9
neighbours-in-10 against truncated rows **at the same width, on the same
sample, against the same reference**.

## 3. Area instruments at width 96 (444 exemplars, 119 areas)

| Measure | Exact W² (ref) | Truncated-96 | Shipped eig-96 | Spectral (ref) |
|---|---|---|---|---|
| Exemplar → own centroid cos, median | 0.629 | 0.574 | 0.772 | 0.548 |
| Within-area cos, mean | 0.210 | 0.121 | 0.371 | — |
| Between-area cos, mean | 0.045 | 0.008 | 0.067 | — |
| LOO nearest-centroid accuracy | 32.0% | **34.9%** | 30.4% | 8.6% |
| Areas with ≥ 50% LOO accuracy | 50 | 57 | 43 | 11 |
| Areas with 0% LOO accuracy | 54 | 47 | 60 | 94 |
| Max centroid–centroid cos | 0.911 | 0.805 | **0.968** | 0.61 |

LOO accuracy is the one instrument where the eigenvector space looks near-par
(30.4% vs 32.0% exact) — and it is the coarsest instrument here: centroids are
averages, which wash out per-artist error. The finer instruments (RV, NN@10)
show the real gap. Note also the eigenvector space's absolute cosines are
inflated everywhere (within-area 0.371, between-area 0.067, two area centroids
— blues ↔ chicago-blues — at 0.968, nearly the same direction): the space is a
smoothed, denser geometry in which areas lean toward each other. Per the
validation's own discipline, absolute cosines are not comparable across
spaces; the comparable quantities are the alignment/neighbour/accuracy rows,
and on those the eigenvector method trails truncated rows on every one.

## 4. What specifically diverges

1. **The tail of the basis is unconverged and near-degenerate.** The W²
   spectrum decays slowly: μ₀ = 43,745 … μ₉₅ = 2,152, and the first *excluded*
   Ritz value is ≈ 2,125 — a **1.3% eigengap at the truncation boundary**.
   Ritz relative residuals from the shipped procedure (3 power iterations,
   oversample 24): k=0: 1.4×10⁻⁴, k=2: 1.0×10⁻³, **k=47: 0.128, k=95: 0.216**.
   The top modes are nailed; the bottom half of the retained basis is a loose,
   arbitrarily-rotated approximation of a near-degenerate subspace — and
   because the tail √λ weights are nearly equal, that rotation directly
   scrambles coordinates that carry equal weight.
2. **The √λ scaling targets the wrong kernel in the limit.** With
   U = eigenvectors × √λ, UUᵀ is a rank-96 truncation of **W² itself**, whose
   cosine geometry is the *neighbour-row* geometry — the project's other
   profile convention, which GEOMETRY-VALIDATION measured as a distinct
   geometry (RV 0.547 vs exact). Exact profile rows induce the W⁴ Gram;
   reproducing that kernel from an eigendecomposition would need λ scaling,
   not √λ. At rank 96 the measured Gram is in fact closer to exact (RV 0.451)
   than to the W-row Gram (RV 0.272, NN@10 2.41) — truncation error dominates
   the kernel-power effect at this width — but the construction guarantees
   that as width grows the shipped geometry converges to the neighbour-row
   kernel, **not** to the validated shared-neighbour geometry.
3. **Degree contamination is present but is not the diagnosis.** Column 0
   correlates 0.50 with log-degree (it is the Perron-like top mode of the
   unnormalised W²). Deleting it makes fidelity *worse* (RV 0.451 → 0.347,
   NN@10 4.13 → 4.05): unlike the spectral embedding's trivial eigenvector
   (REVIEW2-EMBEDDINGS E9), this mode carries genuine shared-neighbour
   signal. Removing it is not a fix.
4. **Sign ambiguity is a non-issue for the published geometry.** Per-column
   sign flips leave every row cosine unchanged; they would matter only for
   comparing raw coordinates across independent runs.
5. **int8 quantisation is free.** RV and NN@10 are identical to three
   decimals before and after the published encoding. The encoding is not
   part of the problem.
6. **The resulting space is denser and less specific.** Pairwise cosines on
   the base sample: eigenvector mean 0.0165 / median 0.0054 / min −0.63,
   vs exact mean 0.0094 / median 0.0. Exact profiles are sparse and specific
   (most pairs share no length-2 neighbourhood); the eigenvector smoothing
   manufactures a low level of similarity everywhere, which is exactly what
   the NN@10 deficit looks like from inside.

## 5. Verdict and what would change it

- **Do not treat a workflow run as publishing the validated geometry.** At
  width 96 (and, by the 128 reference context, at 128 either) the shipped
  `profile_embedding` — and therefore the `neighbors` section extracted from
  the joint profile+signals vector — encodes the eigenvector geometry
  measured here: RV 0.45, NN@10 ≈ 4.1/10 against exact W².
- **The validated compression is truncated rows.** Top-96 truncated profile
  rows: RV 0.833, NN@10 6.98/8, LOO 34.9% — statistically the 128 result
  (0.863 / 7.27 / 32.0%) at three quarters of the width. If the workflow is
  to publish a validated representation, `embed_profile` is the piece that
  has to change (emit truncated rows), not the width.
- **An eigenvector variant could in principle be fixed** — λ instead of √λ
  scaling to target the W⁴ kernel, plus substantially more power iterations
  / oversampling to converge the near-degenerate tail — but that variant is
  unmeasured and would need this same battery run against it before it
  could be called validated. As shipped, it is not.

*Method notes.* The reproduction is an independent reimplementation of the
shipped specification (same seed, oversample, iteration count, CholeskyQR
procedure, √λ return, row normalisation) run on the geomval adjacency; the
workflow's own run will differ in detail at BLAS level, but findings 1–3 are
properties of the method and the W² spectrum, not of the random draw.
Instruments, sample, exemplar resolution (444/471, exact name match), and
reference Grams are GEOMETRY-VALIDATION's own, reused unchanged. The
truncated-96 rows are the top-96 entries of the same exact W² rows the
validation truncated at 128.
