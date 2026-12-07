# Dense Fix Check — does U·λ preserve the validated geometry?

Measured 2026-12-07 on the EIGENVECTOR-PROFILE-CHECK footing: the same
doctrine-weighted symmetrised adjacency (`analysis/snap2/geomval/W.npz`),
the same degree-stratified sample (2,100 artists) plus all 444 resolved
lexicon exemplars (2,496 rows), the same instruments (RV + off-diagonal
Pearson on cosine Grams, NN@10 within the sample on the 2,100 base artists,
area dispersion / LOO nearest-centroid on the 444 exemplars). Width is **96**
throughout. Scripts and intermediates: `analysis/snap2/eigcheck/`
(`dense1a_from_saved.py`, `dense1b_eigsh.py`, `dense2_metrics.py`,
`dense_build.json`, `dense_metrics.json`). All numbers MEASURED.

**Verdict up front: the dense route fails.** The λ scaling is a real fix
for the kernel-targeting error — it lifts RV from 0.451 to 0.675 under the
shipped procedure's own basis — but neither dense variant comes within
reach of the validated truncated-row geometry (RV 0.833 / NN@10 6.98 /
LOO 34.9%). The fully converged variant is, if anything, slightly *worse*
than the sloppy one (RV 0.600 / NN@10 3.75 / LOO 25.7%): with Ritz
residuals at 10⁻¹¹, the deficit is no longer numerics — it is the method.
A global rank-96 eigenbasis of W² does not represent the local, sparse
shared-neighbour geometry the battery measures. **The sparse coordinated
change (embed_profile emits truncated rows) is necessary.**

---

## 1. The two candidates, as constructed

**(a) U·λ, shipped convergence settings.** The shipped rangefinder's own
saved output (`eig_sample.npz`: Ritz vectors × √λ, seed 11, sketch
96 + 24, 3 power iterations, double CholeskyQR, Rayleigh–Ritz), with each
column rescaled by a further √λ to give λ scaling. The basis and Ritz
values are the shipped procedure's by construction — nothing was
re-drawn — so its convergence character is exactly the shipped one:
Ritz relative residuals k=0: 1.4×10⁻⁴, k=2: 1.0×10⁻³, **k=47: 0.128,
k=95: 0.216** (from EIGENVECTOR-PROFILE-CHECK). Rows L2-normalised.

**(b) U·λ, converged eigensolver.** scipy `eigsh` (ARPACK implicitly
restarted Lanczos) on the float64 operator P = W² (W cast to float64, so
residuals are operator-true), k = 96, which='LA', tol = 1e-8, ncv = 176,
fixed-seed start vector. Solve time 1,043 s wall on this shared VM under
heavy sibling load. **Ritz relative residuals: median 1.8×10⁻¹⁴, max
7.2×10⁻¹¹** (k=47: 3.2×10⁻¹⁴, k=95: 7.2×10⁻¹¹) — the tail is converged,
full stop. Re-measured under float32 application (the production
precision), the same vectors show residuals of 1.9×10⁻⁷ (k=47) and
2.8×10⁻⁷ (k=95): float32 is a floor at 10⁻⁷, still five orders of
magnitude tighter than the shipped procedure's tail, so production
precision is not the dense route's problem either.

The converged run also convicts the shipped Ritz *values*, not just its
vectors: μ₄₇ is 3,686.4 converged vs 3,562.6 shipped (−3.4%), and μ₉₅ is
**2,520.3 converged vs 2,152.4 shipped (−14.6%)** — the shipped tail
eigenvalues are materially underestimated (μ₀ agrees to 5 significant
figures: 43,744.68 both).

## 2. Headline battery at width 96 (vs exact W² rows, the reference)

| Representation | RV | Pearson (off-diag) | NN@10 mean / median | LOO |
|---|---|---|---|---|
| **Truncated rows, top-96** | **0.833** | **0.845** | **6.98 / 8** | **34.9%** |
| (a) U·λ, shipped convergence | 0.675 | 0.653 | 4.34 / 5 | 27.9% |
| (b) U·λ, converged | 0.600 | 0.570 | 3.75 / 4 | 25.7% |
| (b) U·λ converged, int8-published | 0.600 | 0.570 | 3.75 / 4 | — |
| Shipped U·√λ (from EIGENVECTOR-PROFILE-CHECK) | 0.451 | 0.402 | 4.13 / 4 | 30.4% |
| Spectral v2 (negative control) | 0.183 | 0.118 | 0.95 / 0 | 8.6% |

Reading the columns separately:

- **Scaling was a real error and λ fixes part of it.** Same basis, same
  everything, √λ → λ: RV 0.451 → 0.675, Pearson 0.402 → 0.653, NN@10
  4.13 → 4.34. The EIGENVECTOR-PROFILE-CHECK diagnosis (the √λ Gram
  targets the W² kernel, not the W⁴ Gram exact rows induce) was correct.
- **Convergence is exonerated — and slightly counterproductive.** Going
  from residuals of 0.13–0.22 to 10⁻¹¹ *costs* 0.075 RV, ~0.6
  neighbours-in-10, and 2.2 LOO points. The natural reading: the shipped
  basis's flaws act as accidental spectral damping. Its tail Ritz values
  run 3–15% low and its tail vectors are loose rotations, so its Gram
  systematically shrinks exactly the boundary components that the sharp
  rank-96 W⁴ truncation (b) applies at full strength. (b) is the
  mathematically exact rank-96 answer to the question the λ scaling asks
  — and the exact answer scores worse. The question itself is wrong for
  this geometry; see §4.
- **Neither dense variant is within noise of the reference on any
  instrument.** The gaps to truncated-96 are 0.16–0.23 RV, 2.6–3.2
  neighbours-in-10, 7–9 LOO points. For scale, truncated-96 vs
  truncated-128 (the width change the user already accepted) moved RV
  by 0.030 and NN@10 by 0.29.
- **int8 publication remains free** (RV 0.6002 → 0.6002 for (b)), as it
  was for the shipped method. The encoding is not part of any problem.

## 3. Area instruments at width 96 (444 exemplars, 119 areas)

| Measure | Exact W² (ref) | Truncated-96 | (a) U·λ ship-conv | (b) U·λ converged | Shipped U·√λ |
|---|---|---|---|---|---|
| Exemplar → own centroid cos, median | 0.629 | 0.574 | 0.833 | 0.841 | 0.772 |
| Within-area cos, mean | 0.210 | 0.121 | 0.466 | 0.486 | 0.371 |
| Between-area cos, mean | 0.045 | 0.008 | 0.158 | 0.169 | 0.067 |
| LOO nearest-centroid accuracy | 32.0% | **34.9%** | 27.9% | 25.7% | 30.4% |
| Areas with ≥ 50% LOO accuracy | 50 | 57 | 39 | 34 | 43 |
| Areas with 0% LOO accuracy | 54 | 47 | 60 | 63 | 60 |
| Max centroid–centroid cos | 0.911 | 0.805 | 0.980 | 0.980 | 0.968 |

Both λ variants inflate every absolute cosine far beyond even the √λ
space: within-area 0.47–0.49 against exact 0.210, between-area 0.16–0.17
against exact 0.045, and the country ↔ outlaw-country centroid pair at
0.980 — two distinct areas pointing in nearly the same direction. The
λ² weighting concentrates the space further onto its top modes, so
everything leans toward everything else, and the coarse LOO instrument
— the one place the √λ space looked near-par — actually *degrades*
under λ scaling (30.4% → 27.9% / 25.7%) even as RV improves. Per the
standing discipline, absolute cosines are not comparable across spaces;
the comparable rows are RV / NN@10 / LOO, and λ loses the third while
winning ground on the first two that it cannot convert into a pass.

One artifact worth naming: exact profile rows are non-negative, so every
exact cosine lies in [0, 1] — the reference geometry contains no
negative resemblance at all. All dense variants manufacture negative
similarities (pairwise min: shipped √λ −0.63, (a) −0.58), and the
converged λ space (b) contains a pair of sample artists mapped to
cosine **−1.000** — perfectly antipodal representations of two artists
in a geometry where antipodes cannot exist.

## 4. Why the dense route fails (structural, not numerical)

The battery's reference is the *cosine* Gram of exact W² rows, and the
cosine normalisation is where a global eigenbasis loses. The top-96
eigenspace of W² is hub-dominated global structure: eigenvalues are set
by high-degree mass, and a median artist's profile (degree 3–9, a
handful of shared neighbours) lives mostly *outside* that subspace —
GEOMETRY-VALIDATION already showed reconstruction quality is monotone
in degree. Truncating W⁴ to rank 96 keeps the global skeleton and
discards the local entries; row-renormalising then divides by small
norms precisely for the sparse majority, amplifying the truncation
error where most artists live. Truncated rows make the opposite trade:
each artist keeps their own 96 largest shared-neighbour entries — local
information, exactly what NN@10 and the cosine Gram reward — at the
cost of global coherence the battery does not ask for. That is why a
*sparse* representation with no optimality property beats the *optimal*
rank-96 approximation of the kernel on every instrument that compares
neighbourhoods, and why no rescaling or convergence improvement of the
eigenbasis can close the gap: the missing information is not in the
top of the spectrum at any attainable width (truncated-96 ≈
truncated-128 says the validated geometry is already width-saturated;
the eigenvector deficit at 96 is ~0.38 RV, an order larger than the
entire 96→128 width effect).

## 5. Verdict and threshold reasoning

Ship bar, set against the validated reference at the same width: a
dense candidate would need to sit within the noise band the validated
method itself shows across the accepted width change — roughly
**RV ≥ 0.80, NN@10 ≥ 6.5, LOO ≥ 33%**. Candidate (b), the strongest
form of the dense fix (right kernel, exact convergence), measures
**RV 0.600, NN@10 3.75, LOO 25.7%** — short by 0.20 RV, 2.75
neighbours, and 7 LOO points, i.e. by 7–10× the noise band on every
instrument simultaneously. Candidate (a) fails the same bar by similar
margins. This is not a near miss that more iterations, more oversample,
or a different width can plausibly rescue; §4's mechanism says the
deficit is intrinsic to representing this geometry with a global
eigenbasis.

**Therefore: the dense route fails, and the sparse coordinated change
becomes necessary.** `embed_profile` in `scripts/embeddings.py` must
emit top-96 truncated profile rows instead of the eigenvector factor —
coordinated, as before, with everything that consumes the profile
section (the neighbours extraction from the joint profile+signals
vector, the signals 10%-norm construction, and the pack format, which
becomes sparse). The λ-scaling finding is still worth recording for any
future dense use (e.g. a coarse global index): if an eigenvector factor
is ever published for another purpose, λ — never √λ — is the scaling
that targets the shared-neighbour kernel, and a rangefinder basis
should be expected to flatter it slightly relative to a converged one.

*Method notes.* Candidate (a) was built by rescaling the shipped run's
saved sample rows rather than re-running the rangefinder: same seed,
same settings, and the saved artifact *is* the shipped procedure's
output, so (a)'s basis, Ritz values, and residuals are the shipped ones
by construction (a fresh re-run was begun and abandoned under VM
contention; it would have reproduced the same basis up to BLAS-level
detail). Candidate (b)'s solver: ARPACK via scipy 1.11.4 `eigsh`,
float64 operator, ncv = 176, tol = 1e-8, maxiter = 20,000, start vector
seeded 20261207; it converged without restarts exhausting (1,043 s).
One production caveat for any future eigensolver route: ARPACK vectors
carry rounding-level (≈10⁻⁷ after float32 application) components on
isolate rows where the rangefinder produces exact zeros — the battery
sample contains no degree-0 artists, so no number here is affected,
but a production dense build would have to enforce the zero-row
convention explicitly. Instruments, sample, exemplar resolution, and
reference Grams are EIGENVECTOR-PROFILE-CHECK's own, reused unchanged.
