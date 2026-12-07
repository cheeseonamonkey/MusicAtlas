# PERSON × GENRE — Test 1: the no-fit 2×2 superadditivity test

Status: **MEASURED** (2026-12-06). Nonparametric falsification pass only — no model
fitting, no regression. Hypothesis statement: `~/workspace/musicatlas-paper/PERSON-GENRE-HYPOTHESIS.md`.
All inputs are local snapshot artifacts (snapshot `834dc70ca1852cf5fd6b`): the published
topology CSR (13,884,578 directed edges over 1,595,768 artists), the artist table, and
the genre lexicon (`lexicon/genres.json`, 119 concepts, 471 exemplars).

## Headline — read the caveat as part of the number

> **In the operative profile space, the interaction is superadditive: pooled
> S = +0.276, 95% CI [0.267, 0.286]. Under the split-half control — P measured on
> one disjoint half of the edges, R computed from the other half, so the two
> measurements share not a single relationship — S = +0.362, 95% CI [0.353, 0.371].**
>
> **⚠ PRIMARY LIMITATION — CIRCULARITY.** In the main test, P and R are computed
> from the *same* adjacency: the profile rows that define R are built out of the
> very relationships that P counts, so the main test's main effects are partly
> mechanical and its S cannot be taken at face value. The split-half control is
> the decoupled measurement and is the number to quote; the main test is reported
> because the control's design is defined against it. Even the control leaves one
> coupling unsevered (G is measured on the full graph — see §5). A positive S here
> means the interaction *survived this test at these operationalisations*; it is
> not evidence about the formula's exponents, which only the (out-of-scope) fit
> can price.

**Verdict: the interaction is NOT falsified.** It survives in the operative
resemblance space, in every degree band, under both genre operationalisations in
the control, and — decisively — with the P↔R construction overlap completely
removed. One operationalisation in the main test does return a null (see §4.3);
it does not replicate in the control.

## 1. Definitions, as operationalised

- **R (resemblance) — profile space (headline).** R(a,b) = cos(A²_a, A²_b), where
  A is the binary symmetrised adjacency (6,391,353 unique unordered pairs) and
  A²_a is artist a's shared-neighbour profile row: entry x = number of common
  neighbours of a and x. This is the project's own profile definition (the
  algebra experiments' `Profile(i) = row i of A²`), computed on demand per pair —
  no embedding matrix involved. A **self-zeroed variant** removes each row's own
  index entry before the cosine (the full row contains the terms
  A²[a,a]·A²[b,a] = deg(a)·shared(a,b), which couple R to P arithmetically).
- **R — spectral pilot (superseded).** The first pass used cosine over the local
  `embeddings_v2_dim128.npy`. That matrix is a *spectral* embedding of the
  category-weighted adjacency, not the profile space; per the space-provenance
  review it is reported only as a labelled pilot (§4.4). Its null would not have
  falsified the hypothesis, and its positive does not confirm it.
- **P (people).** P = 1 iff the pair shares ≥ 1 neighbour in the symmetrised
  adjacency. The local adjacency carries no node types, so "person-mediated"
  could not be verified node-by-node; this is the sanctioned fallback, declared.
  A category-based approximation was also run: **P_mem** = 1 iff some shared
  neighbour is connected to either artist by at least one membership-bit edge
  (34.5% of P=1 pairs qualify; a shared neighbour reached via
  collaboration/membership/production bits covers 98.9%, so that wider variant is
  nearly identical to P and is not reported separately).
- **G (genre).** Primary: G = 1 iff the pair shares the same *dominant area* —
  each artist's nearest of the 119 lexicon-area centroids (centroids = mean of
  exemplar artists' spectral vectors, L2-normalised; exemplars resolved by name
  against the artist table, same-name collisions resolved to the highest-degree
  artist). Sensitivity variant **G_alt**: G = 1 iff the pair's area-profile
  overlap (dot of rectified, normalised centroid-cosine profiles) exceeds the
  pooled median over sampled pairs.
- **Sampling.** Pairs are stratified by full-graph degree band (both artists in
  the same band: **low** = degree 1–2, 778,167 artists; **mid** = 3–9, 525,357;
  **high** = ≥10, 291,679), so degree cannot manufacture the effect. Per band:
  14,000 pairs drawn through shared neighbours (P=1 frame), 10,000 uniform pairs
  with no shared neighbour and different dominant areas, 6,000 uniform
  same-area pairs with no shared neighbour — 90,000 pairs (main test). Cell
  means are sampling-weighted: P=1 pairs carry weight 1/(shared-neighbour
  count), correcting the 2-hop draw's bias toward multiply-connected pairs;
  same-area P=0 pairs carry Horvitz–Thompson weights (area band size − 1).
- **Statistic.** Per band, on cell means:
  S = (R_both − R_neither) − [(R_Ponly − R_neither) + (R_Gonly − R_neither)].
  Pooled S = mean of the three band values. CIs: 2,000-rep bootstrap resampling
  pairs within (band × frame) strata. S > 0 with CI excluding 0 = the interaction
  survives; S ≤ 0 = falsified at this operationalisation.

## 2. Main test, profile space (headline test)

Cell entries: n / weighted mean R. Cells: 00 = neither, 01 = genre only,
10 = people only, 11 = both.

| band | 00 | 01 | 10 | 11 | S [95% CI] |
|---|---|---|---|---|---|
| low | 10,000 / 0.000 | 6,000 / 0.000 | 3,449 / 0.813 | 10,551 / 0.936 | **+0.122** |
| mid | 10,000 / 0.000 | 6,000 / 0.001 | 8,256 / 0.432 | 5,744 / 0.751 | **+0.319** |
| high | 10,000 / 0.004 | 6,000 / 0.006 | 11,673 / 0.219 | 2,327 / 0.609 | **+0.387** |
| pooled | | | | | **+0.276 [0.267, 0.286]** |

Two structural facts stand out. In profile space the genre-only cell is
indistinguishable from neither (R ≈ 0.000–0.006): sharing a dominant area, alone,
buys essentially no profile resemblance. And the people-only cell falls steeply
with degree (0.813 → 0.432 → 0.219): for a degree-1–2 artist, sharing a neighbour
nearly *is* their profile. The interaction is the both-cell standing above the
people-only cell in every band, growing with degree.

Variants (pooled S [95% CI]; per-band in the result JSONs):

| variant | pooled S | note |
|---|---|---|
| primary (above) | **+0.276 [0.267, 0.286]** | |
| self-zeroed R | **+0.199 [0.190, 0.208]** | low band shrinks to +0.023: the removed deg×shared terms carried much of the low-band effect — expected, declared in §1 |
| G_alt instead of dominant area | **+0.097 [0.091, 0.104]** | low band −0.005 (≈0; its P=1/G_alt=0 cell has only n=195) |
| P_mem instead of P | **+0.307 [0.289, 0.325]** | membership-mediated sharing is at least as interactive as sharing in general |
| middle group (P=1, no membership path; n=27,499) | R = 0.402 (G=0) / 0.861 (G=1) | non-membership sharing still interacts with genre; membership is not the whole of P |

## 3. Split-half control (the decoupled measurement)

Design: the 6,391,353 unique pairs were split into disjoint halves by a seeded
coin flip (A: 3,193,572 pairs; B: 3,197,781). **R is computed from half-A A²
profile rows only; P and shared counts are measured on half-B adjacency only.**
No relationship contributes to both sides. Bands and frames mirror the main test
(82,838 pairs; the low-band P=1 frame reached 6,838 of its 14,000 target — a
low-band pair sharing a *B*-neighbour while both artists retain A-edges is a rare
configuration, and the sampler exhausted its try budget; all cells still hold
n ≥ 2,856). Eligibility additionally requires half-A degree ≥ 1 (an A-profile
must exist), which makes the control's low band a selected subpopulation —
declared in §5.

| band | 00 | 01 | 10 | 11 | S [95% CI] |
|---|---|---|---|---|---|
| low | 10,000 / 0.000 | 6,000 / 0.001 | 3,982 / 0.021 | 2,856 / 0.382 | **+0.361** |
| mid | 10,000 / 0.000 | 6,000 / 0.000 | 8,456 / 0.137 | 5,544 / 0.493 | **+0.356** |
| high | 10,000 / 0.002 | 6,000 / 0.004 | 11,815 / 0.133 | 2,185 / 0.504 | **+0.369** |
| pooled | | | | | **+0.362 [0.353, 0.371]** |

Variants: self-zeroed R **+0.294 [0.287, 0.302]**; G_alt **+0.209 [0.204,
0.214]**; G_alt × self-zeroed **+0.178 [0.172, 0.183]** — all positive, all CIs
excluding 0.

Reading: with construction overlap removed, sharing people on held-out edges
still predicts resemblance (R_Ponly = 0.02–0.14, vs ≈0 for genre-only), and the
both-cell (0.38–0.50) exceeds the additive prediction by ~0.36 in *every* band —
the main test's band gradient (0.12/0.32/0.39) flattens to a near-constant
0.36, suggesting the gradient was largely the main test's own mechanical
inflation of the low-band people-only cell, while the interaction itself is
degree-stable. The control's S exceeding the main test's is the expected
direction under circularity: in the main test, mechanical coupling inflates the
people-only baseline that S subtracts.

## 4. Secondary results

### 4.1 Membership-mediated sharing (P_mem)
Pooled S = +0.307 (profile, full rows), +0.237 self-zeroed — in both cases ≥ the
general-P value. Restricting P to membership-bit paths does not weaken the
interaction; if anything it sharpens it, consistent with memberships being the
constitutive form of the people factor.

### 4.2 The middle group
Pairs sharing a neighbour but with no membership-bit path (n = 27,499) still
show a large genre split (R 0.402 vs 0.861, full rows). Personnel overlap beyond
formal membership — collaborators, producers — carries interaction too; P is
not membership alone.

### 4.3 The one null: G_alt × self-zeroed R, main test only
Pooled S = **−0.003 [−0.011, +0.005]**, driven by the low band (−0.221): with
self-terms removed, low-band pairs that share a neighbour but fall *below* the
median area overlap resemble each other more (0.894) than pairs above it (0.674).
This is a genuine operationalisation fragility and is reported as such. It does
not replicate under decoupling (control G_alt × self-zeroed: +0.178
[0.172, 0.183]), and the dominant-area operationalisation — the hypothesis's
primary G — is positive under every variant in both tests. The honest summary:
the result is robust for dominant-area G; for continuous-overlap G it is
positive in three of four (space × self-zeroing) combinations and null in the
most conservative main-test combination.

### 4.4 Spectral pilot (superseded space — do not quote as the result)
Cosine over `embeddings_v2_dim128.npy` (spectral embedding of the
category-weighted adjacency, old ranker weights): pooled S = +0.350
[0.340, 0.360]; G_alt +0.420 [0.412, 0.427]; P_mem +0.346 [0.330, 0.362].
Retained for the record and because its cell pattern (genre-only ≈ 0.054,
people-only 0.73/0.38/0.11) motivated the profile-space rerun. The space is
near-noise for hub artists and is not the operative resemblance.

## 5. Limitations

1. **Circularity (primary).** Main test: P, G, and R all derive from one
   adjacency. R's rows are sums over the same edges P counts; the full-row
   cosine contains deg×shared terms (the self-zeroed variant removes exactly
   those, and S survives, smaller). G's centroids live in a spectral space built
   from the same adjacency. The control severs the P↔R channel completely and
   the G↔R channel partially (areas are still *defined* via the full graph's
   spectral space — a fully decoupled G would define areas inside half A alone;
   that variant was not run). The spectral split-half rebuild that would have
   enabled it was attempted three times and OOM-killed on this shared VM each
   time; the profile-space control made it unnecessary for the P↔R question.
2. **Dominant-area binarisation is coarse.** Median cosine of an artist to its
   own dominant centroid is only 0.224 — area assignment is weakly determined
   for much of the catalogue, and argmax discards the membership profile's
   graded structure (the hypothesis's G is a dot product of profiles; G_alt is
   the closer cousin, and it is the more fragile operationalisation here).
   Binarised P likewise discards shared-neighbour counts (mean 3.12 among P=1
   pairs, main test; 1.58 on half-B).
3. **Exemplar resolution.** 444 of 471 exemplars resolved by name (94.3%); 86
   exemplar names are shared by multiple artists and were resolved to the
   highest-degree bearer — a fame-weighted choice that tilts centroids toward
   canonical bearers. All 119 concepts retained ≥2 resolved exemplars.
   Dominant-area populations came out near-uniform (10,244–18,362 artists per
   area), consistent with weak assignment (point 2).
4. **Local spaces, not production spaces.** The spectral matrix is a local
   experiment (old weights; the production profile embedding — top-128 of the
   W² operator with the newer geometry weights — is specced but its workflow
   has never run). Profile R here is the *raw* A²-row cosine of the project's
   algebra code, not the production embedding's cosine; the two are cousins,
   not twins. A decisive rerun on the published production space remains
   future work, as does the fitted test (exponents, κ, the pool).
5. **Sampling and inference caveats.** The 1/shared-count weighting corrects
   the 2-hop draw's leading bias but ignores the 1/deg(intermediate) path
   factors, so P=1 cell means are approximately, not exactly, uniform-over-cell
   estimates. Bootstrap resamples pairs as if independent; artists recur across
   pairs, so CIs are somewhat optimistic. The control's low band is a selected
   subpopulation (both halves must touch each artist; its P=1 frame is short
   7,162 pairs against target).
6. **What S can and cannot distinguish.** In profile space R_Gonly ≈ R_neither
   ≈ 0, so S ≈ R_both − R_Ponly: the test detects that genre *gates* the people
   effect, which the hypothesis predicts ("neither factor signifies alone"),
   but this 2×2 alone cannot separate (P×G)² from any other form in which G
   acts purely multiplicatively on P. That separation is the fit's job.

## 6. Reproducibility

Deterministic throughout (seeds: sampler 777/778, split 20261206, bootstrap
4242). The run's scratch (/tmp) was wiped mid-investigation by a runtime
recycle; every artifact was rebuilt in a persistent workspace directory and the
spectral pilot reproduced its S values exactly after the rebuild, which is the
regeneration check. Scripts (`pg_stage1/2/2c/3/4_build/6.py`, `pg_merge.py`)
and all result JSONs are preserved alongside this report's working papers in
`~/workspace/agents/6d34dd2d-64cb-4410-94fb-4834562907ad/pg/`.
