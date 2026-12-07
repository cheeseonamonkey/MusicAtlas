# PERSON × GENRE — Test 3: the coupling search

Status labels per house discipline. All fit numbers are **MEASURED** (held-out,
artist-split test pairs, n = 13,612 of 44,303) unless marked otherwise.
Data, features, and splits are Test 2's, reused unchanged
(`~/workspace/agents/97a983fd-3a41-4c81-8466-f6207ddd2de2/fit2/`).
Scripts and result JSONs for this test:
`~/workspace/agents/37f4fad5-d0e1-438a-83fc-0aa845305a77/test3/`.
Predecessor: `PERSON-GENRE-TEST2-FITTED.md` — the multiplicative form reached
R² 0.396 coupled / 0.045 decoupled; the additive-with-interaction benchmark
reached 0.886 / 0.209; the coupling function was left unidentified.

**Headline verdict. A more accurate closed form exists, and it is neither
purely multiplicative nor purely additive.** The winning family is
*additive in transformed coordinates*: a concave people term (√M), a
steeply convex genre term (G³ plus hinges at G = 0.85 / 0.95), and their
interaction. The headline form (12 parameters) reaches held-out
**R² = 0.930 coupled / 0.332 decoupled** — the first closed form to beat
the additive benchmark in the decoupled control
(ΔR² = **+0.122 [0.107, 0.138]**, paired bootstrap), and +0.286
[0.259, 0.313] over Test 2's fitted multiplicative form decoupled.
A 39-parameter tensor bilinear spline reaches 0.934 / 0.348, and the
gradient-boosted-tree ceiling is 0.940 / 0.389 — so the headline form
captures most of the learnable coupled structure and ~85% of the
decoupled gap between the additive benchmark and the tree ceiling.
**One caveat rides on the decoupled win** (§6): the control's known
residual — G is built from the same graph half as R — sits exactly in
the high-G region where the new form gains most. The win is real on the
control as constructed; a fully decoupled G is still the decisive
measurement.

---

## 1. The headline form

With H_t(G) = max(0, G − t)/(1 − t) (a hinge normalised to reach 1 at G = 1):

> R̂ = β₀ + β₁·√M + β₂·G + β₃·G³ + β₄·H₀.₈₅(G) + β₅·H₀.₉₅(G)
>      + β₆·√M·G + β₇·√M·H₀.₈₅(G) + β₈·√M·H₀.₉₅(G)
>      + β₉·F + β₁₀·C + β₁₁·W

Structure (exponents, hinge locations) was selected by 5-fold
artist-grouped cross-validation *inside the training pairs only*;
coefficients are OLS on the full training split, fit separately per
regime. Linear-form R² is unclipped, matching Test 2's convention.

| coefficient | coupled | 95% CI | decoupled | 95% CI |
|---|---|---|---|---|
| β₀ (intercept) | 0.001 | [0.000, 0.002] | 0.049 | [0.046, 0.052] |
| β₁ √M | 1.004 | [1.000, 1.008] | 0.076 | [0.061, 0.091] |
| β₂ G | −0.076 | [−0.086, −0.067] | −0.056 | [−0.073, −0.040] |
| β₃ G³ | 0.214 | [0.194, 0.232] | 0.195 | [0.166, 0.224] |
| β₄ H₀.₈₅(G) | −0.030 | [−0.053, −0.006] | −0.137 | [−0.170, −0.102] |
| β₅ H₀.₉₅(G) | 0.225 | [0.200, 0.248] | 0.557 | [0.527, 0.597] |
| β₆ √M·G | −0.262 | [−0.283, −0.240] | 0.370 | [0.320, 0.419] |
| β₇ √M·H₀.₈₅ | 0.175 | [0.119, 0.233] | −0.010 | [−0.140, 0.128] |
| β₈ √M·H₀.₉₅ | −0.218 | [−0.259, −0.177] | −0.367 | [−0.520, −0.240] |
| β₉ F | 0.042 | [0.036, 0.048] | 0.018 | [0.002, 0.034] |
| β₁₀ C | −0.019 | [−0.031, −0.008] | −0.052 | [−0.064, −0.036] |
| β₁₁ W | 0.009 | [0.005, 0.012] | −0.077 | [−0.084, −0.070] |

CIs: 300 train-pair bootstrap refits (pair-resampling CIs are somewhat
optimistic — test pairs share artists with each other; same caveat as
Test 2).

Held-out performance of the headline form:

| regime | R² | Pearson | Spearman | RMSE | per-band R² (low/mid/high) |
|---|---|---|---|---|---|
| coupled | **0.930** | 0.964 | 0.909 | 0.103 | 0.965 / 0.908 / 0.878 |
| decoupled | **0.332** | 0.576 | 0.568 | 0.184 | 0.294 / 0.335 / 0.334 |

Reading the decoupled coefficients as an effective people-slope,
∂R̂/∂√M = β₁ + β₆·G + β₇·H₀.₈₅ + β₈·H₀.₉₅: ≈ 0.08 at G = 0, ≈ 0.26 at
G = 0.5, ≈ 0.41 at G = 0.9, falling back to ≈ 0.07 at G = 1 — where the
large β₅ main effect (+0.557) has already lifted the level. People
overlap pays mainly in the G ∈ [0.5, 0.95] band; at G ≈ 1 resemblance
is high regardless of people. The garnish stays garnish decoupled
(F +0.018; C and W small *negative* once the surface is in — the
Test 2 conclusion that covers earn no resemblance weight survives).

A one-parameter-cheaper sibling (drop G³, 11 params) is within noise:
0.929 / 0.329. The G³ term is kept because it is the power-family
expression of the same steep genre convexity the hinges encode.

## 2. Master comparison (held-out R², coupled / decoupled)

| form | params | coupled | decoupled |
|---|---|---|---|
| Test 2 stage 2 — M^βM·G^βG·(κ + pool) | 6 | 0.396 | 0.045 |
| log-additive (positive subset, smearing-corrected) | 6 | 0.393 | 0.028 |
| log-additive (δ = 10⁻³, all pairs) | 6 | 0.751 | −0.061 |
| hybrid: product core + additive pool | 10 | 0.493 | 0.135 |
| exp-saturating product core, 1 − exp(−λ·core·pool) | 8 | 0.494 | 0.134 |
| Hill / logistic-in-log product core | 8 | 0.493 | 0.133 |
| additive OLS benchmark [1, M, G, M×G, F, C, W] | 7 | 0.886 | 0.209 |
| additive + all pairwise interactions | 16 | 0.892 | 0.212 |
| additive + pairwise, CV-pruned (per regime) | 6–9 | 0.890 | 0.211 |
| power basis [1, M^p, G^q, M^pG^q, F, C, W] (CV: p, q) | 7 | 0.920 (½, 3) | 0.253 (1, 3) |
| **headline: √M × hinge/G³ surface + garnish** | **12** | **0.930** | **0.332** |
| tensor bilinear spline in (M, G) + garnish | 39 | 0.934 | 0.348 |
| **tree ceiling (HistGradientBoosting, reference only)** | — | **0.940** | **0.389** |

Complexity accounting for the headline form, decoupled (the arbiter):
+5 parameters over the additive benchmark buys ΔR² +0.122
[0.107, 0.138]; +6 over Test 2's multiplicative form buys +0.286
[0.259, 0.313]. Coupled: ΔR² vs additive +0.044 [0.041, 0.046];
vs stage 2 +0.532 [0.507, 0.555]. The 39-parameter spline buys only
+0.017 decoupled over the headline form; the trees buy +0.057 — the
parsimonious surface, not parameter count, is doing the work.

## 3. Family-by-family findings

**Additive + interactions, systematically.** All 10 pairwise products
among {M, G, F, C, W} add almost nothing over the benchmark
(0.892 / 0.212 vs 0.886 / 0.209). Artist-grouped CV backward pruning
(strong hierarchy) keeps {M, G, F, M×G, M×F} coupled and
{M, G, F, C, W, M×G, G×F, G×C} decoupled — and neither pruned set beats
the full set materially. *In raw coordinates, the interaction surface
is already exhausted by M×G.* The structure the benchmark misses is
not more products; it is the *shape* of the M and G responses.

**Generalised multiplicative.** Every form built on a product core —
stage 2, the hybrid (core + additive pool, decoupled 0.135), the
exponential saturating link (0.134), the Hill / logistic-in-log link
(0.133) — fails decoupled against even the plain additive benchmark.
The bounded link is **not** what the product forms were missing: all
three links land within 0.002 of each other decoupled, because the
defect is upstream of the link. A product core forces R̂ ≈ 0 wherever
M ≈ 0, but decoupled resemblance at M = 0 is genre-carried (the tree
surface at M = 0 rises from 0.048 at G = 0 to 0.868 at G = 1). No link
function on a product can express a main effect the product zeroes out.

**Log-additive / geometric-mean.** Fit on the positive subset
(R, M, G > 0; Duan smearing correction; structural-zero rule M = 0 or
G = 0 ⇒ R̂ = 0): 0.393 / 0.028 — the geometric-mean geometry is the
product family's geometry in log dress and inherits its failure.
The δ = 10⁻³ all-pairs variant reaches 0.751 coupled but collapses
decoupled (−0.061): its coupled score is the construction overlap
speaking through log M. Rejected in both variants.

**Power basis (the bridge).** [1, M^p, G^q, M^pG^q, F, C, W] with
CV-chosen exponents already beats the benchmark in both regimes —
coupled (p, q) = (0.5, 3) → 0.920; decoupled (1, 3) → 0.253. Two
robust signals: the genre response is *steeply convex* (q = 3 in both
regimes), and the people response is concave-to-linear (p ∈ [0.5, 1]),
never quadratic. This is the fitted descendant of the hypothesis with
the square replaced by its measured shape — and it pointed directly at
the hinge refinement that became the headline form.

## 4. The tree ceiling and the learned M×G surface

HistGradientBoosting on the same five features and splits
(207 trees coupled, 119 decoupled; early stopping on a train-internal
validation fraction): **R² 0.940 coupled / 0.389 decoupled**;
per-band decoupled 0.363 / 0.355 / 0.458. Permutation importance
(R² drop, decoupled): G 0.650, M 0.088, W 0.023, F 0.003, C 0.003 —
genre-coordinate dominates the *decoupled* prediction, the reverse of
the coupled ranking (M 1.523, G 0.083). (Permuting G breaks its joint
distribution with everything else, so 0.650 overstates G's solo share;
read it as "the surface lives mostly along G decoupled".)

Partial dependence (test-row averaged, F/C/W at their observed values):

Decoupled PD, R̂ at (M, G):

| M \ G | 0 | 0.25 | 0.5 | 0.75 | 0.9 | 1.0 |
|---|---|---|---|---|---|---|
| 0 | 0.048 | 0.018 | 0.073 | 0.114 | 0.098 | **0.868** |
| 0.1 | 0.065 | 0.068 | 0.104 | 0.152 | 0.241 | 0.752 |
| 0.25 | 0.143 | 0.204 | 0.154 | 0.228 | 0.289 | 0.617 |
| 0.5 | 0.191 | 0.084 | 0.123 | 0.350 | 0.415 | 0.748 |
| 0.75 | 0.068 | 0.121 | 0.132 | 0.301 | 0.356 | 0.854 |
| 1.0 | 0.065 | 0.123 | 0.134 | 0.301 | 0.358 | 0.855 |

What the surface actually looks like, decoupled:

- **It is a gated surface, not a product and not a plane.** The M
  effect (0 → 0.5) is +0.066 at G = 0.25 but +0.317 at G = 0.9 —
  interaction contrast **+0.250**. People overlap is worth ~5× more
  inside shared genre territory. This is Test 1's superadditivity and
  Test 2's decoupled M×G = +0.580, now with a shape.
- **M saturates hard.** At G = 0.9, M 0.5 → 1.0 adds −0.057: beyond
  M ≈ 0.5, more shared people buy nothing. The people response is a
  concave ramp with a plateau — √M in the headline form is the
  parsimonious shadow of this.
- **G is a threshold, not a slope.** G 0 → 0.5 does nothing at low M
  (+0.007 at M = 0.05); G 0.5 → 1.0 does almost everything (+0.671).
  Within that, the single largest step is the last one: G = 0.9 → 1.0
  roughly doubles predictions at every M (e.g. M = 0: 0.098 → 0.868).
  G ≈ 1 means near-identical area profiles — the "same territory,
  exactly" corner. The headline form's G³ + H₀.₉₅ terms are the closed
  form's approximation of this cliff; the residual gap to the trees
  (0.332 vs 0.389) is mostly the cliff's sharpness.
- **Coupled, the same surface is M-dominated and near-additive**
  (interaction contrast only +0.069; M 0 → 0.5 worth +0.51 even at
  G = 0.25) — the mechanical M↔R overlap flattening the gate, exactly
  the construction artefact the control exists to expose.

## 5. What this settles, and what it does not

- The coupling is **interaction-positive with a concave people
  response and a threshold genre response** — expressible in closed
  form as additive-in-transformed-coordinates (§1). The hypothesis's
  anatomy (people × genre is the load-bearing interaction; the pool
  is a floor with garnish) survives its third test; every specific
  algebraic dress tried for it — squared product, freed-exponent
  product, saturated product, geometric mean — is falsified as the
  functional form.
- "A bounded link is what the product forms are missing" is
  **falsified**: three links, one answer (≈ 0.13 decoupled). The
  product core itself is the defect.
- The square remains dead in every family: freed people exponents
  land at 0.4 (multiplicative), 0.5–1.0 (power basis), √ (headline) —
  the response is concave everywhere it is measured.

## 6. Limitations

- **The decoupled control's declared residual applies with extra
  force here.** In the control, G's area profiles are built from the
  same graph half as R (Test 2 §8). The new form's decoupled gains
  concentrate in the high-G region — precisely where that residual
  lives, and the G ≈ 1 corner (near-identical area profiles) is where
  a same-half G could most plausibly inflate R mechanically. The
  +0.122 decoupled margin over the additive benchmark is measured on
  the control as constructed; the benchmark labours under the same
  residual, which is some defence, but a **fully decoupled G** (areas
  rebuilt inside the predictor half) remains the decisive next
  measurement, as Test 2 §9 already concluded. If the H₀.₉₅/G³ gains
  collapse there, they were construction, and the honest form falls
  back to the power basis (whose decoupled margin, +0.044 over the
  benchmark, leans less on the extreme corner).
- Enriched sampling (Test 2 §1): all R² are within-sample; population
  resemblance is far sparser.
- Structure selection used artist-grouped CV inside the training
  split, but the same artist-split test set has now arbitrated three
  successive tests; its margins should be read as benchmark numbers,
  not as fresh-sample guarantees.
- W's decoupled coefficient is negative in the headline form
  (−0.077) though ~0 in the benchmark and Test 2's fits — a
  suppression artefact of the richer surface, not evidence that shared
  words *reduce* resemblance. C likewise stays at its established
  reading: no positive resemblance weight.
- The tree PD surface averages over the test rows' F/C/W distribution;
  cells at extreme (M, G) combinations extrapolate over sparse support
  (notably M ≥ 0.75 at mid G decoupled), and wiggles there
  (e.g. the M = 0.75, G = 0 dip) are tree artefacts, not structure.
