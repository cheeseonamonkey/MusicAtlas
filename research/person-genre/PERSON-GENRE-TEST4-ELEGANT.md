# PERSON × GENRE — Test 4: the elegant candidate, measured as proposed

Status labels per house discipline. All numbers **MEASURED** on Test 2's
44,303 pairs, artist-split (train 30,691 / test 13,612), continuous
M/G/F/C/W, exact profile-cosine R — the same data, features, and splits
as Tests 2–3, reused unchanged
(`~/workspace/agents/97a983fd-3a41-4c81-8466-f6207ddd2de2/fit2/`).
Script and result JSON: `/tmp/test4/run.py`, `/tmp/test4/test4_results.json`.
Predecessors: `PERSON-GENRE-TEST2-FITTED.md`,
`PERSON-GENRE-TEST3-COUPLING.md`.

The candidate, verbatim from the user:

> R ≈ √M·(1 + G³) + G³ + H, equivalently R ≈ (1 + √M)(1 + G³) − 1 + H;
> abstractly, with m = √M, g = G³: **R ≈ m + g + m·g + H**.

with the user's own caveat carried into the protocol: the unit
coefficients and the square-root exponent are untested, and this form
is to be measured *before* interpretability is sacrificed to additional
parameters.

**Headline verdict. The shape is real; the unit coefficients are not.**
The raw form ranks pairs well (Spearman 0.890 coupled / 0.646
decoupled — most of the tree ceiling's ordering) but is miscalibrated
by a factor of ~3–4.5, so as a predictor it scores negative R². With
nothing but a global rescale (2 parameters) it already beats the
7-parameter additive benchmark in the decoupled control. With its
three coefficients freed, it matches the power basis in both regimes.
What it cannot express, at any coefficient values, is Test 3's gated
surface: a single m·g term must pick one sign, and the data want the
interaction positive decoupled and ~zero coupled, with the genre cliff
carried by hinge terms this form doesn't have. The interpretability
cost, in numbers, is §5.

---

## 1. Pure conjecture (H = 0, all coefficients 1, zero fitted parameters)

R̂ = m + g + m·g, evaluated exactly as written.

| regime | R² | Pearson | Spearman | RMSE | per-band R² (low/mid/high) |
|---|---|---|---|---|---|
| coupled | **−3.229** | 0.825 | 0.890 | 0.799 | −2.373 / −3.318 / −5.504 |
| decoupled | **−3.313** | 0.482 | 0.646 | 0.468 | −0.939 / −1.713 / −10.280 |

The failure is pure scale, and it is total: the form's range is
[0, 3] (it equals 3 at M = G = 1) against R ∈ [0, 1]; mean prediction
0.808 vs mean actual 0.325 coupled (0.289 vs 0.093 decoupled). Zero
preservation holds exactly as advertised — no evidence, no
resemblance — and the *ordering* is strong: coupled Spearman 0.890 is
within 0.02 of the Test 3 winner's 0.909, from a form with no fitted
parameters at all.

Calibration, predicted-decile → mean actual (coupled; the core has a
large atom at exactly 0, so the lowest deciles collapse onto it):

| mean predicted | 0.00 | 0.00 | 0.06 | 0.36 | 0.70 | 0.92 | 1.20 | 1.93 | 2.82 |
|---|---|---|---|---|---|---|---|---|---|
| mean actual | 0.001 | 0.002 | 0.010 | 0.106 | 0.376 | 0.615 | 0.518 | 0.664 | 0.968 |

Monotone throughout — the shape orders reality correctly — but the
response is concave in the prediction: actual resemblance saturates
while the form keeps compounding. That saturation is the same one
Test 3's trees showed for M itself (plateau by M ≈ 0.5), here appearing
one level up: (1 + √M)(1 + G³) − 1 compounds two ramps that each
individually flatten.

## 2. Shape-only fit (R̂ = a + b·(m + g + m·g), 2 parameters)

| regime | a [95% CI] | b [95% CI] | R² | Pearson | Spearman | per-band R² |
|---|---|---|---|---|---|---|
| coupled | 0.041 [0.039, 0.044] | 0.350 [0.349, 0.351] | **0.681** | 0.825 | 0.890 | 0.641 / 0.690 / 0.720 |
| decoupled | 0.033 [0.030, 0.035] | 0.220 [0.214, 0.226] | **0.232** | 0.482 | 0.646 | 0.075 / 0.243 / 0.386 |

This is the cleanest single result of the test: **"shape right, scale
wrong," priced.** The fitted global scale is b ≈ 0.35 coupled /
0.22 decoupled — the unit form overshoots by ~2.9× / ~4.5×. With just
that correction, the 2-parameter elegant shape **beats the
7-parameter additive OLS benchmark decoupled (0.232 vs 0.209)** and
sits within 0.021 of the 7-parameter power basis (0.253). Coupled it
trails badly (0.681 vs 0.886) — expected: coupled resemblance is
M-dominated and near-additive (Test 3 §4), and a shape built around a
compounding core cannot follow a surface the construction has
flattened.

## 3. Garnish fit (unit core kept; H = c₀ + c_F·F + c_C·C + c_W·W fitted)

| regime | c₀ | c_F | c_C | c_W | R² |
|---|---|---|---|---|---|
| coupled | −0.527 [−0.535, −0.520] | 0.153 [0.114, 0.189] | 0.196 [0.145, 0.245] | 0.573 [0.544, 0.600] | **−1.621** |
| decoupled | −0.211 [−0.217, −0.206] | 0.156 [0.133, 0.179] | 0.107 [0.075, 0.134] | 0.184 [0.164, 0.201] | **−2.529** |

**These coefficients must not be read as channel weights.** Forced to
live on top of a core that overshoots by ~3–4.5×, the garnish is spent
fighting the core: a large *negative* intercept (−0.53 / −0.21 — the
opposite of a κ floor) and inflated F/C/W terms that absorb the
overshoot's correlation structure. Even so, R² stays deeply negative:
no linear garnish can repair a multiplicative scale error. The two
questions posed to this variant therefore answer as follows. *Does
covers stay ≈ 0?* Not here (c_C = +0.196 / +0.107) — but that is the
compensation artefact, not a measurement of covers; in the freed fit
(§4), where the core is allowed its true scale, C returns to ≤ 0,
consistent with every prior test. *Does a κ-like floor appear?* No —
the intercept the fit wants on top of the unit core is negative,
because the core already over-predicts the floor along with
everything else.

## 4. Freed check (coefficients on m, g, m·g free, + garnish; 7 parameters)

| regime | c₀ | m [CI] | g [CI] | m·g [CI] | F | C | W | R² |
|---|---|---|---|---|---|---|---|---|
| coupled | −0.017 | **0.981** [0.976, 0.986] | 0.160 [0.155, 0.165] | −0.085 [−0.093, −0.077] | 0.059 | −0.026 | 0.017 | **0.920** |
| decoupled | 0.037 | 0.096 [0.081, 0.109] | 0.270 [0.257, 0.281] | 0.272 [0.238, 0.315] | 0.033 | −0.050 | −0.071 | **0.248** |

Per-band R²: coupled 0.959 / 0.892 / 0.868; decoupled
0.162 / 0.261 / 0.295. CIs: 300 train-pair bootstrap refits (pair
resampling; somewhat optimistic, house caveat as in Tests 2–3).

**Do the coefficients cover 1? One of them does — strikingly.** The
coupled √M coefficient lands at **0.981 [0.976, 0.986]**: in the
regime where people dominate, the user's unit coefficient on the
concave people term is, to within noise, exactly right. Nothing else
survives at 1:

- **g = G³ carries 0.160 coupled / 0.270 decoupled**, not 1. The cubic
  *shape* was Test 3's robust finding (q = 3 chosen by CV in both
  regimes); its unit *weight* was the conjecture, and it fails — the
  genre main effect is real but a quarter-strength at most, with the
  rest of genre's action living in the cliff/hinge region this form
  cannot reach.
- **The interaction flips sign between regimes**: m·g = −0.085
  coupled vs +0.272 decoupled, both CIs excluding 0 and excluding 1.
  This is the gated surface asserting itself — coupled, construction
  flattens the gate and the term is slightly negative; decoupled, the
  interaction is genuinely positive but ~0.27, not 1. No single
  coefficient can be both, so the elegant form's central term is the
  one place where its symmetry is doing real violence to the data.
- Decoupled, even the people coefficient collapses (0.096): with
  construction removed, √M's main effect is small and almost all of
  people's value is *through* the interaction — which is, in the
  end, the hypothesis's own claim ("people × genre, or garnish")
  returning with fitted numbers.

Freed, the form ties the power basis almost exactly (0.920 / 0.248
vs 0.920 / 0.253 at the same parameter count) — the two are near-
reparameterisations of each other once coefficients are free, which
is itself evidence the (√, ³) exponent pair is the right skeleton.

## 5. The interpretability bill (held-out R², coupled / decoupled)

| form | params | coupled | decoupled |
|---|---|---|---|
| pure conjecture (as proposed) | 0 | −3.229 | −3.313 |
| shape-only (a + b·core) | 2 | 0.681 | 0.232 |
| garnish on unit core | 4 | −1.621 | −2.529 |
| freed elegant (m, g, m·g + garnish) | 7 | 0.920 | 0.248 |
| additive OLS benchmark | 7 | 0.886 | 0.209 |
| power basis | 7 | 0.920 | 0.253 |
| Test 3 winner (hinge surface) | 12 | 0.930 | 0.332 |
| tree ceiling (reference) | — | 0.940 | 0.389 |

What each concession costs or buys, decoupled (the arbiter):

- **Keeping the units exactly as written costs everything**: the form
  is a ranking device, not a predictor (Spearman 0.646 of the trees'
  ~0.65-class ordering survives; R² does not).
- **One global scale (2 params total) buys back nearly all of it
  that this shape can hold**: 0.232 — above the additive benchmark,
  0.100 below the Test 3 winner. That 0.100 is the full price of
  interpretability at this shape: it is the hinge/cliff structure
  (genre's action concentrated at G ∈ [0.85, 1]) that m + g + m·g
  has no way to say.
- **Freeing the three coefficients (7 params) buys a further
  +0.016 decoupled** (0.248) and a great deal coupled (+0.239, to
  0.920) — but at that point the form's claim has quietly changed:
  the coefficients *are* the finding (m ≈ 1 coupled / 0.10 decoupled,
  g ≈ 0.16–0.27, m·g regime-flipping), and the "1, 1, 1" elegance is
  gone in all but the coupled people term.
- **The remaining gap to the winner (0.248 → 0.332) is not
  coefficients at all** — it is functional vocabulary: hinges. No
  rescaling of m + g + m·g reaches it.

## 6. Verdict

The abstract statement **R ≈ m + g + m·g + H is the correct anatomy
at the correct exponents** — √ for people, ³ for genre, one
interaction term, garnish additive — and as a *summary of the
hypothesis* it loses nothing to the 12-parameter winner: it says what
the winner's surface means. As a *formula*, its unit coefficients are
falsified on two of three terms (g and m·g), its scale is off by
~3–4.5×, and its interaction term is asked to hold two regimes that
disagree in sign. The cheapest honest version is the shape-only fit:
**R ≈ 0.03 + 0.22·(√M + G³ + √M·G³) decoupled** (0.04 + 0.35·(·)
coupled) — two fitted numbers, the user's exact shape, R² 0.232
decoupled, beating the additive benchmark it would replace. Whether
that is worth 0.100 of decoupled R² against the hinge form is the
interpretability trade the user reserved for himself; the numbers
above are its price tag.

## Corrections (2026-12-07)

Two corrections to this report's own wording, recorded at the user's
prompt; neither changes any measured number.

1. **§4 / §6 — the coupled √M coefficient does not cover 1.** The
   freed fit's coupled people coefficient is 0.981 with 95% CI
   [0.976, 0.986], which **excludes** 1. The text above says the
   coefficient "lands at 0.981" and §6's phrasing ("to within noise,
   exactly right") overstates the case: the unit coefficient is
   *practically* very close to 1 but is statistically distinguishable
   from it at this sample size. Read every "covers 1" / "exactly
   right" phrasing in §§4–6 as "≈ 0.98, CI excluding 1."
2. **§1 — the pure form's calibration is not strictly monotonic.**
   The decile table in §1 shows mean actual resemblance *dropping*
   from 0.615 to 0.518 between successive predicted bins before
   rising again. The claim "Monotone throughout" is wrong, and with
   it the framing that the pure form's failure is *exclusively* a
   scaling problem: the scale error is the dominant failure (range
   [0, 3] against R ∈ [0, 1]), but the response also has a genuine
   non-monotonic wrinkle in the upper-middle range, consistent with
   the saturation the trees showed. §2's "shape right, scale wrong"
   should be read as "shape *mostly* right, scale wrong."

## 7. Limitations

- Same standing caveats as Tests 2–3: enriched sampling (R² are
  within-sample); the test set has now arbitrated four successive
  tests; the decoupled control's residual (G built from the same
  graph half as R) applies here too, and the fully-decoupled-G
  measurement remains the decisive outstanding test.
- The garnish-fit coefficients (§3) are compensation artefacts of a
  mis-scaled core and are reported for completeness, not as channel
  measurements; covers' ≈ 0 verdict rests on §4 and Tests 2–3, where
  it is consistent.
- The pure form's decile calibration has fewer than ten distinct
  bins: the core has a large atom at 0 (pairs with M = 0 and G ≈ 0),
  collapsing the lowest predicted deciles onto a single value.
