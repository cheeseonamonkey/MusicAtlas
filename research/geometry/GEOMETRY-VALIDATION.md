# Geometry Validation — is the MusicAtlas coordinate system sound, and does the compressed profile preserve it?

Measured 2026-12-06 on the local snap2 artifacts (`analysis/snap2/`): topology CSR
(1,595,768 artists, 13,884,578 directed edges, category-v1 bitmasks), the v2 spectral
embedding (`embed/embeddings_v2_dim128.npy`), the 119-concept lexicon
(`lexicon/genres.json`, 471 exemplars), `lucero-corpus/grounding.jsonl`, and
`grounding/words.jsonl` (9,940,373 artist-anchored records, 486,053 distinct phrases).
Scripts and intermediates: `analysis/snap2/geomval/` (`g0`–`g5`, `part*.json`).
Status labels per house discipline. All numbers MEASURED unless marked.

**Definitions used throughout.** W = category-weighted symmetrised adjacency, built
exactly as `embeddings-ci/embeddings.py` builds it (per-pair weight = max over the
category bits present; symmetrisation = element-wise max with the transpose; self-pairs
dropped) but with the **doctrine weights** — collaborations 1.0 / production 0.8 /
memberships 0.6 / professional 0.4 / covers 0.25 — not the shipped script's stale
weights (covers 1.0, memberships 0.7; see §4). **Exact profile** of artist *i* = row *i*
of W² (the shared-neighbour operator), the representation `algebra.py`'s working
arithmetic uses. **Compressed profile** = the same row truncated to its top-128 entries
and renormalised. Sample for Part 1: 2,100 artists, degree-stratified (350 per stratum
across symmetrised-degree bands 1–2 / 3–5 / 6–15 / 16–50 / 51–200 / 201+), plus all
resolved lexicon exemplars (2,496 rows total). Exemplar name resolution: **444 of 471**
by exact name match (the spectral study resolved 407 against an older snapshot table;
the 27 misses are stylised name forms — resolve by MBID before training use, as before).

---

## Part 1 — Three geometries on a common sample

Pairwise-cosine Grams on the 2,100-artist stratified sample; alignment by RV
coefficient on the Grams and Pearson correlation of off-diagonal cosines; NN@10
computed **within the sample** under each geometry.

| Comparison | RV | Pearson (off-diag) | NN@10 overlap (mean / median) |
|---|---|---|---|
| **Compressed top-128 vs exact W²** | **0.863** | **0.872** | **7.27 / 8** of 10 |
| Spectral v2 vs exact W² | 0.183 | 0.118 | 0.95 / 0 of 10 |
| Neighbour rows (W) vs exact W² | 0.547 | 0.753 | 4.87 / 5 of 10 |
| Compressed vs spectral | — | — | 0.94 / 0 of 10 |

Global spot check (60 sampled artists, exact global NN@10 by candidate re-rank vs
exact dense spectral NN@10): mean overlap **2.23 / 10**, strongly bimodal — well-connected
artists agree (several 7–10), sparse artists mostly 0.

Context: in exact space the sample's pairwise cosines have mean 0.0094, median 0.0
(most pairs share no length-2 neighbourhood), p99 0.251 — resemblance is sparse and
specific, not a diffuse similarity haze. Exact profile rows average 4,717 nonzeros
on this sample (max hub row 68,466).

**Verdicts.**

1. **The compressed profile is a faithful deployment geometry.** Top-128 truncation
   preserves the shared-neighbour kernel (RV 0.86) and roughly three quarters of the
   exact neighbour structure (NN@10 7.3/10, median 8). Whatever is computed against
   exact W² profiles transfers to the truncated representation with modest,
   quantified loss.
2. **Spectral fails as a negative control should — completely.** RV 0.18 and
   median NN@10 overlap 0 against the exact geometry confirm, now against the
   reference rather than by intuition, that the spectral space encodes a different
   and weaker relation. Nothing trained or evaluated against spectral geometry
   says anything about the profile space.
3. **The project's two "profile" conventions are different geometries.** Neighbour
   rows (kernel W²) vs shared-neighbour rows (kernel W⁴) agree only moderately
   (RV 0.55, NN@10 4.9/10). They are not interchangeable; the W²-row convention —
   the one the algebra experiments validated — is the one measured here.

## Part 2 — The placed words as validation instrument (exact profile space)

Spectral beside-numbers are from `EMBEDDINGS-TRAINING-NOTES.md` or rerun through the
identical test here, as marked. Absolute cosines are **not** comparable across the two
spaces (nonnegative sparse vs dense signed); the comparable quantities are
signal-over-control ratios, ranks, recalls, and accuracies.

### 2a. Areas: dispersion, separation, classification

| Measure (exact profile) | Exact | Spectral |
|---|---|---|
| Exemplar → own centroid cosine, median | **0.629** | 0.548 |
| Within-area pairwise cosine, mean | **0.210** | — |
| Between-area pairwise cosine, mean | **0.045** | — |
| Leave-one-out nearest-centroid accuracy (444 exemplars) | **32.0%** | 8.6% |
| Areas with ≥ 50% LOO accuracy | **50 / 119** | 11 / 119 |
| Areas with 0% LOO accuracy | 54 / 119 | 94 / 119 |
| Max centroid–centroid cosine | 0.911 (country ↔ outlaw-country) | 0.61 (latin ↔ salsa) |

Within-area resemblance exceeds between-area by **4.7×**. LOO accuracy is 3.7× the
spectral figure and 38× chance (0.84%) — areas are real, separable-in-principle
neighbourhoods in exact space, though 54 leaf areas (mostly small-n subgenres) still
never win their own exemplars; the umbrella-swallows-leaf pattern persists, so soft,
hierarchical targets remain the right supervision shape — now as a refinement of a
working geometry rather than a workaround for a broken one.

### 2b. Blend (reconstruction) test, rerun in exact space

Non-negative blend of the ≤ 3 nearest area centroids, exact subset enumeration
(identical fit to the spectral study). Sample: 400 stratified artists + all exemplars.
Control: the artist's own profile values relocated to a uniformly random support
(matched sparsity and value multiset).

| | Exact profile | Spectral (study) |
|---|---|---|
| Artists, k ≤ 3 blend, median recon cosine | 0.077 | 0.331 |
| Control through identical fit, median | **0.0044** | 0.325 |
| **Signal / control ratio** | **≈ 17.6×** | ≈ 1.02× |
| Exemplars, k ≤ 3 blend, median | **0.662** (85.7% ≥ 0.5) | 0.599 (91.2% ≥ 0.5) |
| Artists ≥ 0.5 (k ≤ 3) | 18.0% | 0.31% |

The absolute artist median (0.077) looks low until it is stratified — reconstruction
is an evidence phenomenon, monotone in degree:

| Degree stratum | n | Median recon | ≥ 0.5 |
|---|---|---|---|
| 1–2 | 54 | 0.0005 | 0% |
| 3–5 | 71 | 0.010 | 0% |
| 6–15 | 77 | 0.049 | 0% |
| 16–50 | 64 | 0.091 | 9.4% |
| 51–200 | 66 | 0.226 | 27.3% |
| 201+ | 68 | **0.627** | **70.6%** |

Reading: a low-degree artist's profile row *is* a handful of specific people — no
3-centroid blend should reconstruct it, and in a coherent geometry it doesn't. As
neighbourhood evidence accumulates, the row becomes a mixture the areas genuinely
explain (0.63 median at degree 201+). In spectral space the same test could not
distinguish an artist from noise at any degree. **Caveat:** the pooled 0.077 is over
a degree-stratified sample; population-weighted (median degree 3) blend coverage
would be far lower. The cover holds where evidence exists; it is not a population
cover, and abstention for thin-evidence artists is a property of the geometry,
not a defect.

### 2c. Word → artist retrieval (grounding.jsonl, leave-one-out)

Point = centroid of an area's remaining exemplars; rank of the held-out exemplar
among **all 1,595,768 artists**. Exact-space ranks use Hutchinson-estimated W² row
norms (64 Rademacher probes; validated against exact sample norms: median relative
error **5.6%**, p90 13.4%). Spectral ranks are exact dense. n = 436 queries.

| | Exact profile | Spectral |
|---|---|---|
| Median rank of held-out exemplar | **1,976** (top 0.12%) | 356,656 |
| Recall@10 | 3.2% | 0.23% |
| Recall@50 | **12.4%** | 1.1% |
| Recall@200 | **22.9%** | 5.3% |
| MRR | 0.0107 | 0.0011 |

A 3–4-exemplar centroid does not pinpoint the held-out exemplar (thousands of
area members sit closer to the centre — expected), but it places it in the top
~0.1% of the atlas, 4–14× better than spectral on every measure.

**Deployment finding (candidate generation):** the naive dot-product prefilter
(top-200 by unnormalised ⟨W²_j, q⟩, the candidate method inherited from the binary-A
algebra code) **missed the held-out exemplar in 81.7% of queries** — in exact space,
profile norms grow with degree, so raw-dot candidate lists are hub lotteries.
Any production retrieval over exact profiles must be norm-aware (as the Annoy
index over a saved embedding is); raw-dot funnels are disqualified by measurement.

### 2d. Split-half placement stability

Point from half an area's exemplars vs point from the other half (90 areas with
≥ 4 exemplars), mean cosine; cross-area pairs as baseline.

| | Self (same area) | Cross (different areas) |
|---|---|---|
| Exact profile | **0.316** | 0.081 |
| Spectral | 0.097 | 0.0071 |

Exact-space area points are 3.3× more self-consistent in absolute terms; a word
placed by independent halves of its evidence lands in recognisably the same place.

### 2e. Folk words (words.jsonl) — the blunt-instrument baseline

500 phrases with ≥ 6 resolved artist anchors (of 53,620 qualifying), point =
anchor centroid. LOO anchor retrieval within a 9,137-artist candidate universe
(sample + exemplars + all sampled phrases' anchors): **median rank 1,850,
recall@10 7.7%, recall@50 18.6%** (chance recall@50 = 0.55%; ≈ 34× chance).
Synonym agreement: same-area phrase pairs' point cosine **0.0581** vs different-area
**0.0447**; phrase-point NN@10 overlap 1.40 (same) vs 0.96 (different). Spectral
beside-condition: 0.0142 vs 0.0074.

Reading: naive anchor-averaging carries real but weak signal — folk tags are broad,
and a broad tag's centroid is generic by construction. This is the baseline a
*learned* grounding (expansion-based placement, fitted weights) must beat; it is
not evidence that placement is impossible, it is the measurement of the free method.

## 3. What is now verified

- **The exact shared-neighbour geometry is coherent.** Areas separate (4.7×
  within/between contrast, 32% LOO classification vs 8.6% spectral), blends
  reconstruct artists at 17.6× the control (vs ~1.0× spectral), placed words
  retrieve their artists into the top 0.12% globally, and independent halves of
  the evidence agree on where areas are. Every instrument that returned noise
  for spectral returns structure for exact profiles.
- **The compressed (top-128) profile preserves that geometry** — RV 0.86,
  NN@10 7.3/10 against exact — so deployment-representation conclusions drawn
  from exact-space measurements stand.
- **Coherence is evidence-gated, uniformly.** Blend reconstruction, retrieval,
  and neighbour stability all rise monotonically with degree. The geometry is
  honest about thin evidence; supervision and abstention design should be
  degree-aware (as the training advice already prescribes).
- **Spectral is retired as anything but a negative control**, now by direct
  comparison against the reference geometry rather than by internal symptoms.

## 4. What is still open

- **The production profile embedding is unmeasured.** `embeddings.py`'s profile
  block is top-128 *eigenvectors* of W² — a different compression from the
  top-128 truncated rows validated here — and the workflow has still never run.
  Truncated rows are validated; the eigenvector variant is not.
- **Shipped weights ≠ doctrine weights.** This validation used doctrine weights;
  `embeddings.py` still carries covers 1.0 / memberships 0.7. Any artifact the
  workflow eventually produces will encode the stale table until that is fixed.
- **No saved profile artifact exists.** Exact profiles remain recompute-on-demand;
  §2c shows retrieval over them additionally needs norm-aware candidate
  generation. Both block production grounding until the embeddings run lands.
- **Distribution representation is still undecided** — and §2b informs it:
  for well-evidenced artists a ≤ 3-centroid blend already reconstructs at 0.63
  median, so sparse mixtures are viable where evidence exists; for the
  low-degree majority no area representation will reconstruct the row, which
  argues for dispersion-aware targets and degree-gated supervision rather than
  richer area summaries.
- **PERSON × GENRE fitting** was blocked on this validation; the geometry it
  would be fitted against is now verified (with the circularity controls from
  the hypothesis file still mandatory). The membership/belonging space remains
  an unfitted proposal.
- **Exemplar resolution by MBID** (27 of 471 still dropped by name matching)
  and small-n leaf areas (54 at 0% LOO) remain data-quality items for the
  lexicon, independent of geometry.

*Method notes.* Grams/RV/NN on the common stratified sample; blend fit by exact
subset enumeration over the ≤ 3 nearest centroid directions, centroids = means of
unit exemplar rows; permuted control preserves each row's value multiset and
support size. LOO spectral ranks exact-dense; exact-space ranks from
Hutchinson-estimated norms (validated, §2c). Words LOO is candidate-restricted
(§2e) and labelled as such. Cross-space comparisons use ratios, ranks, recalls
and accuracies only — never absolute cosines.
