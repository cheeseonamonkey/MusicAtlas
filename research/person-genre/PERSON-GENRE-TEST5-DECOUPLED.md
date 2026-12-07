# PERSON × GENRE — Test 5: the genre-transformation search on fully decoupled G, fresh holdout

Status labels per house discipline. All fit numbers are **MEASURED**
(held-out, artist-split test pairs) unless marked otherwise.
Scripts and result JSONs:
`~/workspace/agents/0174fdeb-0738-4eb5-a5dc-7c9f3bbb3431/test5/`
(`t5_sample.py`, `t5_features.py`, `t5_trees.py`, `t5_fit.py`,
`t5_perm.py`; `fit5_results.json`, `tree_results.json`,
`perm_supplement.json`). Predecessors: `PERSON-GENRE-TEST2-FITTED.md`,
`PERSON-GENRE-TEST3-COUPLING.md`, `PERSON-GENRE-TEST4-ELEGANT.md`
(the last now carries a Corrections note appended 2026-12-07: the
coupled √M CI [0.976, 0.986] excludes 1, and the pure form's
calibration is not strictly monotonic — see that file).

## 0. What this test was built to kill

Two standing problems from Tests 2–4:

1. **Residual construction coupling.** In every prior "decoupled"
   run, the split-half control severed P↔R but not G↔R: G's area
   centroids were the full-graph centroids (`geomval/centroids.npz`)
   and its membership profiles were computed from the same graph
   half as R. Test 3 §6 flagged that the new form's gains
   concentrated exactly in the high-G region where that residual
   lives.
2. **Adaptive overfitting.** The same artist-split test set had
   arbitrated four successive experiments.

**Design (as mandated).** Relationship halves A/B are Test 1's split
(seed 20261206) over the 6,391,353 unique unordered pairs.
**Genre areas are built using only half B**: exemplar centroids
C_B are means of exemplar unit profile rows in half-B profile space
(W_B² rows; 407 unique exemplar artists, 384 with nonzero half-B
rows, all 119 centroids nonzero), and area-membership profiles are
computed from half-B profile rows. **M** (half-B neighbour-row
cosine), **F, C** (half-B witness pairs) and **G** come from half B;
**R** is the exact profile cosine from **half A only** (W_A² rows).
W is graph-independent (words.jsonl anchors), as before. No artist's
G touches any relationship that enters that pair's R. **Fresh
holdout**: a new pair sample (sampling seed 91517; artist split seed
20261223, 40% test artists, same-side pairs only) with every Test-2
pair key excluded — **46,386 pairs (train 32,031 / test 14,355;
test bands 4,632 / 4,728 / 4,995)**, frames and band definitions
identical to Test 2's sampler. All forms below carry H = fitted
linear garnish in F, C, W, as specified.

**Headline verdict. The cliff was substantially construction.** On
the fully decoupled footing, every number from the old control
collapses: the 12-parameter hinge form falls from R² 0.332 to
**0.074**, the tree ceiling from 0.389 to **0.111**, the additive
M×G coefficient from +0.580 to **+0.020 [−0.025, 0.064]**. The
hinge/cliff gains do not survive a G that shares nothing with R —
they were, in large part, the residual coupling measuring itself,
concentrated in the high-G corner exactly as Test 3 §6 feared.
What survives is smaller and differently shaped: a genuine people
effect that genre *modulates* (the people-slope roughly doubles
from low-G to mid-G bands), an any-overlap gate at the origin
rather than a cliff at the top, and the elegant family's ordering
(Spearman ≈ 0.49–0.50, the best of any model here, trees
included). No closed form captures much of what little signal
remains: the trees bound it at 0.111 and beat the best closed form
by 0.037 [0.030, 0.044] (paired bootstrap).

## 1. The φ ranking (ratio form, 2 headline parameters + garnish)

R̂ = a + b·[φ(G)·(1 + √M) + √M/3] + c_F·F + c_C·C + c_W·W, fit on
train, held-out test:

| rank | φ(G) | fitted shape param | b [95% CI] | R² | Pearson | Spearman | per-band R² |
|---|---|---|---|---|---|---|---|
| 1 | G^p | p = 2.58 [2.29, 2.96] | 0.108 [0.100, 0.116] | **0.0457** | 0.214 | 0.493 | −0.034 / 0.013 / 0.175 |
| 2 | G³ | — | 0.110 [0.103, 0.117] | **0.0455** | 0.214 | 0.487 | −0.036 / 0.013 / 0.175 |
| 3 | G·e^{k(G−1)} | k = 2.15 [1.79, 2.64] | 0.110 [0.101, 0.118] | **0.0453** | 0.213 | 0.494 | −0.035 / 0.013 / 0.175 |
| 4 | (G + G¹⁰)/2 | — | 0.113 [0.106, 0.120] | **0.0440** | 0.210 | 0.501 | −0.037 / 0.012 / 0.172 |
| 5 | 1 − √(1 − G) | — | 0.110 [0.103, 0.117] | **0.0438** | 0.210 | 0.503 | −0.035 / 0.012 / 0.169 |

**The transformation question dissolves.** All five candidates land
within 0.0019 R² of each other; the fitted power (p = 2.58, CI
excluding both 2 and 3's neighbourhood edges only narrowly) and the
fitted gate (k = 2.15) both sit close to the cubic they were meant
to replace, and the parameter-free cliff 1 − √(1 − G) — the user's
favoured candidate — ranks last of the five by 0.0019, which at
these effect sizes is a tie wearing a ranking's clothes. The
two-parameter collapse the user hoped for is real but cheap:
a ≈ 0.082, b ≈ 0.11 across the whole family — the intercept (mean
half-A resemblance is 0.098) does most of the work, and the elegant
core contributes a small, well-ordered modulation. Where the ratio
family genuinely distinguishes itself is **ordering**: Spearman
0.487–0.503, above the trees (0.375) and far above the hinge form
(0.315). On the honest footing the elegant shape remains what
Test 4 found it to be — a ranking device, not a predictor — and it
is now the *best* ranking device measured.

## 2. The gated forms

| form | headline params | R² | Pearson | Spearman | per-band R² |
|---|---|---|---|---|---|
| (a) a + b·G³ + c·√M·G^k | k → **0.05** (lower bound) | 0.0501 | 0.224 | 0.474 | −0.037 / 0.005 / 0.212 |
| (b) a + b·G³ + c·√M·σ(k(G−τ)) | k = 210 [19, 300], τ → **0** | 0.0579 | 0.241 | 0.470 | −0.057 / 0.023 / 0.242 |
| (c) a + b·G^(q − λ√M) | q = 7.97 [7.59, 8.40], λ → **20** (upper bound) | 0.0602 | 0.245 | 0.449 | −0.017 / 0.003 / 0.229 |

**Every gate the data chose is at the origin, not at the cliff.**
In (a), the interaction's genre exponent collapses to its lower
bound: √M·G^k degenerates to √M alone — inside this term, the fit
wants people *ungated* by genre. In (b), the smooth gate's
threshold runs to τ = 0 with k ≈ 210: a step at G ≈ 0, i.e.
√M·1[G > 0] — shared personnel pay off when the pair shares *any*
genre-profile overlap at all, with no additional threshold at high
G. In (c), the adaptive exponent saturates its bound (λ = 20):
for √M ≳ 0.4 the exponent q − λ√M clips at its floor and the genre
term flattens to ≈ 1[G > 0] — once people overlap is substantial,
genre's *shape* stops mattering and only its presence registers;
for √M ≈ 0 the term is a steep G^8. Form (c) is the best of the
gated family and the most interesting structurally — people do
appear to modify genre's geometry rather than merely supplement
it — but its solution lives on the parameter bounds, so it should
be read as a direction (genre-as-presence, gated by people), not
as fitted constants. All three gated forms beat the ratio family
and the additive benchmark; none reaches the hinge form or the
power family below.

## 3. Benchmarks refit on the fresh footing

| form | params | R² | Pearson | Spearman | per-band R² | old-control R² (different footing — shown for the collapse, not as a comparison of equals) |
|---|---|---|---|---|---|---|
| trees (HistGBR, reference) | — | **0.111** | 0.334 | 0.375 | −0.004 / 0.056 / 0.323 | 0.389 |
| Test 3 hinge form | 12 | **0.074** | 0.272 | 0.315 | −0.036 / 0.028 / 0.272 | 0.332 |
| exponent fit (§4c) | 9 | 0.070 | 0.264 | 0.446 | −0.047 / 0.033 / 0.260 | — |
| power basis (CV: p = 0.25, q = 6) | 7 | 0.067 | 0.258 | 0.450 | −0.057 / 0.034 / 0.260 | 0.253 (at p = 1, q = 3) |
| gated (c) adaptive exponent | 7 | 0.060 | 0.245 | 0.449 | −0.017 / 0.003 / 0.229 | — |
| gated (b) smooth gate | 8 | 0.058 | 0.241 | 0.470 | −0.057 / 0.023 / 0.242 | — |
| ratio family (best, G^p) | 5 | 0.046 | 0.214 | 0.493 | −0.034 / 0.013 / 0.175 | — |
| additive OLS | 7 | 0.041 | 0.202 | 0.482 | −0.052 / 0.027 / 0.153 | 0.209 |

Tree permutation importance (R² drop, test): **M 0.107, W 0.052,
G 0.048, F 0.004, C 0.003** — on the honest footing, people are the
dominant independent signal and genre is third, the exact reverse
of the old control's ranking (G 0.650, M 0.088). The trees are a
benchmark, not a proven ceiling (the user's caveat, Test 3 §4);
here they beat the best closed form by ΔR² = 0.037 [0.030, 0.044]
(hinge vs trees, paired bootstrap), so the closed forms are *not*
at the learnable limit — but the limit itself is 0.111, not 0.389.

Inside the hinge form, the anatomy partially replicates and
partially inverts: H₀.₉₅'s main effect survives (+0.166
[0.130, 0.207], vs +0.557 on the old control) but √M×H₀.₉₅ is
strongly negative (−0.372 [−0.500, −0.249]), √M×G is positive
(+0.333 [0.272, 0.402]), and √M×H₀.₈₅ is negative (−0.209
[−0.366, −0.058]). The garnish, uniformly across every form in
this test: F ≈ 0 (CIs cover 0), C ≈ −0.08 and W ≈ −0.12 with CIs
excluding 0 — negative garnish on this footing, read as
conditioning/suppression structure (W's frame oversamples
word-linked pairs; conditional on M and G, the residual channels
tilt negative), **not** as evidence that covers or words reduce
resemblance. Covers' established reading — no positive resemblance
weight — is unchanged.

## 4. Diagnostics

### 4a. People-slope by genre band — is there a phase transition?

OLS of R on [1, √M, F, C, W] fit on train pairs within each G band
(bands: G = 0 mass plus percentiles of G | G > 0):

| G band | n (train/test) | people-slope ∂R/∂√M [95% CI] | mean R (test) |
|---|---|---|---|
| [0, 0.564) | 25,309 / 11,337 | **0.159** [0.139, 0.179] | 0.081 |
| [0.564, 0.868) | 3,361 / 1,546 | **0.344** [0.297, 0.384] | 0.125 |
| [0.868, 0.943) | 1,344 / 541 | 0.268 [0.208, 0.333] | 0.164 |
| [0.943, 0.972) | 672 / 340 | 0.227 [0.151, 0.301] | 0.215 |
| [0.972, 0.993) | 672 / 273 | 0.310 [0.211, 0.399] | 0.270 |
| [0.993, 1.000) | 423 / 198 | −0.063 [−0.160, 0.037] | 0.233 |
| G = 1 | 250 / 120 | **−0.385** [−0.689, −0.189] | 0.133 |

**There is a gate, but it is a step at moderate G, not a cliff at
the top, and the extreme corner reverses.** The people-slope
roughly doubles from the bottom band (which pools G = 0 with weak
overlap) to the [0.564, 0.868) band and stays in the 0.23–0.34
range through G = 0.993 — a soft transition somewhere in
G ∈ [0, 0.6], consistent with the fitted gates' τ → 0 / any-overlap
reading, and *no* additional transition at 0.85 or 0.95. Mean R
climbs steadily with G (0.081 → 0.270) — genre's level effect is
real and monotone — but at the very corner the pattern breaks:
mean R *falls* (0.233, then 0.133 at G = 1) and the people-slope
turns significantly negative. The G ≈ 1 corner — near-identical
area profiles — is where the old control's cliff lived; on the
honest footing it is a small-n anomaly (250 train pairs at G = 1)
pointing the other way. Reported as measured; the corner's n is
too small to bear a mechanism story.

### 4b. Conditional permutation of people

Permuting M within (degree band × G decile) strata on the test
set, 20 reps — does within-stratum people variation carry signal?

| form | base R² | ΔR² conditional | ΔR² global |
|---|---|---|---|
| hinge 12 | 0.074 | **0.067** (±0.002) | 0.081 |
| gated (b) | 0.058 | **0.054** (±0.002) | 0.053 |
| ratio φ = G³ | 0.046 | **0.020** (±0.001) | 0.012 |

Yes. For the hinge and gated forms, conditional permutation
destroys ~91–94% of the model's R² — as much as global
permutation — so people's contribution is *not* a between-strata
composition effect: within the same degree band and genre decile,
the pair with more shared people genuinely resembles more. For
the ratio form the conditional drop (0.020) exceeds the global
drop (0.012): its people signal is concentrated within strata.
This is the one piece of Tests 1–4's interaction story that
survives decoupling at full strength, in slope form (§4a): people
matter everywhere, and matter about twice as much inside shared
genre territory.

### 4c. Bootstrap stability of the √ and cubic exponents

Free power fit R̂ = a + b·M^p + c·G^q + d·M^pG^q + garnish
(R² 0.070), 200 train-pair bootstrap refits:

- **p (people) = 0.075, 95% CI [0.05, 0.10]** — piled at the lower
  bound. Not √ (0.5), not 0.4: on this footing the people response
  wants to be a near-*indicator* (any shared people vs none), with
  what little gradation remains compressed into very small M.
- **q (genre) = 7.5, 95% CI [5.0, 8.0]** — at the upper edge of the
  searched range. Not ³: the genre response wants to be steeper
  than cubic, again indicator-like (near-identical profiles vs
  everything else) — though §4a shows that steepness is a level
  effect whose top corner then misbehaves.
- The interaction in this parameterisation is negative
  (d = −0.062 [−0.097, −0.010]); the CV power basis independently
  chose (p, q) = (0.25, 6) with interaction −0.085 [−0.123, −0.049].

**The (√, ³) pair is not stable on the fully decoupled footing.**
Both exponents run to their fences, in the direction of *presence
indicators* rather than power laws. This does not resurrect the
square (freed people exponents remain ≪ 1 in every family); it
says the power-law family itself is the wrong vocabulary here —
the responses look like thresholds at the low end for people and
at the high end for genre, which is precisely what the gated
forms of §2 kept discovering from the other side.

## 5. What collapsed, what survived

**Collapsed (artefacts of the residual G↔R coupling):**

- The hinge form's margin: 0.332 → 0.074; its H₀.₉₅-driven cliff
  as the headline mechanism.
- The tree ceiling: 0.389 → 0.111. Roughly two-thirds of the old
  control's "learnable structure" was the construction measuring
  itself.
- The additive M×G interaction: +0.580 → +0.020, CI covering 0.
  The single most-quoted decoupled coefficient of Tests 2–3 does
  not survive a fully decoupled G.
- The (√M, G³) exponents as fitted constants (§4c).

**Survived (measured here, on pairs no prior test touched):**

- The people effect itself, as the dominant independent channel
  (tree importance 0.107; conditional permutation §4b).
- Genre's monotone level effect (mean R 0.081 → 0.270 across
  bands, §4a) and its *modulation* of the people-slope (≈ 0.16 →
  ≈ 0.34 from the bottom band to mid-G) — gating as slope
  modulation with a soft step at low-to-moderate G, not a cliff
  at 0.9.
- Covers at no positive weight; features at ≈ 0 — the garnish
  hierarchy's sign pattern, now with negative point estimates
  under conditioning (§3).
- The elegant family's ordering: Spearman ≈ 0.49–0.50 for the
  ratio forms, the best measured — the hypothesis's anatomy
  (people term, steep genre term, one interaction) still ranks
  reality better than any richer form, even as its calibration
  shrinks to b ≈ 0.11 on an intercept of 0.08.

**The surviving closed form, if one must be named:** the Test 3
hinge form remains the best closed form on the honest footing
(R² 0.074), with the exponent/power family at 0.067–0.070 — but
the honest summary is that the closed-form contest is now over
small stakes: every candidate sits between 0.041 and 0.074
against a tree benchmark of 0.111, all of them negative in the
low-degree band and carried by the high-degree band (R²
0.15–0.27). The two-parameter ratio form buys the best ordering
at 0.046. Which of those to keep is, as before, the user's
interpretability call — the price list is now measured on ground
that construction cannot contaminate.

## 6. Limitations

- The edge halves are Test 1's split (seed 20261206), reused so
  the halves mean the same thing across all five tests; only the
  pair sample and artist split are fresh. A fully fresh edge split
  would be a stronger (and much more expensive) design.
- Enriched sampling (frames A/C/D oversample connected pairs), as
  in Tests 2–4: all R² are within-sample; population resemblance
  is far sparser. Low-band R² is negative for every form — in the
  low-degree band nothing here predicts better than the band mean.
- Bootstrap CIs are pair-resampling (artists recur across pairs;
  somewhat optimistic, house caveat). Several nonlinear fits sit
  on parameter bounds (k, τ, λ, p, q) — reported as such; their
  CIs are one-sided piles at the fence, not symmetric intervals.
- The G = 1 corner (§4a) rests on 250 train / 120 test pairs; its
  negative slope is significant on those pairs but the corner is
  a selected subpopulation (artists whose half-B area profiles are
  near-identical), and no mechanism is claimed for it.
- A stored R0 (self-zeroed R) column was computed via the block
  helper path and contains values > 1 — a defect in that helper
  path (float32 rescaling where the zeroed norm is near zero).
  R0 is used by **no** form or number in this report; R itself is
  the standard unit-row cosine and is unaffected (max exactly 1).
- W remains graph-independent by construction and so was never
  part of the coupling problem; its negative garnish coefficient
  here is a conditioning artefact reading, flagged in §3, not a
  decoupling result.
