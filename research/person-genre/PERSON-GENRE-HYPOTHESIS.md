# The PERSON × GENRE hypothesis

Status: **SURVIVED FIRST TEST (2026-12-06)** — the no-fit 2×2 superadditivity test did NOT falsify it (report: ~/workspace/musicatlas-marketing/PERSON-GENRE-TEST1.md). Profile space, dominant-area G: S = +0.276 [0.267, 0.286] over 90,000 degree-stratified pairs; split-half control with P and R computed from disjoint edge halves: S = +0.362 [0.353, 0.371]. Genre-only cell ≈ 0.000 (genre alone buys nothing); the both-cell exceeds the additive prediction in every degree band. One operationalisation null recorded (continuous-G × self-zeroed R). The FITTED test (exponents, κ, pool coefficients, W-pathway fork) is still owed, and the geometry-validation gate still stands. Formulated 2026-12-06 (user, MusicAtlas chat). Origin: the observation that member-persons carry almost no directly assigned words — they are links between nodes that do — generalised into a claim about what resemblance is made of.

## Claim

Resemblance between two artists decomposes as:

**R ≈ (P × G)² × (κ + a + b + c)**

- **R** — measured resemblance: profile-space cosine (the quantity the NN/arithmetic layer runs on).
- **P** — people overlap: shared personnel strength (members, collaborators, producers), normalised (cosine over person-neighbourhoods).
- **G** — genre overlap: dot product of the two artists' measured membership profiles across the lexicon areas (embedder-measured, not tag-assigned); nesting priced in.
- **(P × G)²** — the core interaction. Neither factor signifies alone (shared people across genres = session noise; shared genre without shared people = label coincidence). The square claims compounding: scene/lineage membership is superlinear. Structural reading: people at two hops is W² (the profile operator that empirically beat spectral embeddings); genre at two levels is the area nesting.
- **κ + a + b + c** — a pooled correction with a floor. κ = the core's standalone strength when no garnish applies. a/b/c = era / place / texture overlap, small, freely substituting. The pool can only amplify, never create: P or G = 0 ⇒ R = 0 regardless of the pool. (The rejected alternative — corrections as multiplicative gates — lets the least important factors veto the core.) [This was the original pool sketch; the user's later working form below — (κ + F/15 + C/35 + W/80), over evidence channels rather than overlap factors — supersedes it as the form to fit. Reconciled 2026-12-07 per STATE-OF-PLAY.]

Everything else in resemblance is claimed additive garnish or noise; people and genre are the only factors that MUST interact.

## Theorem (symbolised)

**Status: interaction corroborated in weakened form under full decoupling; the cliff and the squared/cubic exponent claims are falsified as construction artefacts; the coupling remains a soft gating at low G, form still open.** Test 1 (no-fit 2×2): S = +0.276 main / +0.362 split-half decoupled. Test 2 (fitted): as-written form held-out R² = 0.050 (decoupled −0.068) — the squared core fails; freed-exponent multiplicative form R̂ ≈ M^0.4 · G^β_G · (1.0 + 0.19·F + 0.06·W), β_G unresolved, held-out R² 0.396 coupled / 0.045 decoupled, beaten in both regimes by an interaction-carrying additive benchmark at 0.886 / 0.209. Test 3 (coupling search): the transformed-additive hinge form reached held-out R² 0.930 coupled / 0.332 decoupled (tree ceiling 0.940 / 0.389), the first closed form to beat the additive benchmark under the decoupled control (+0.122 [0.107, 0.138]) — but its gains concentrated in the high-G corner, where that control's G still shared a graph half with R. Test 5 (fully decoupled G — areas rebuilt inside the predictor half — with a fresh holdout, 46,386 pairs): the Test 3 gains were substantially construction — hinge form R² 0.332 → 0.074, tree ceiling 0.389 → 0.111, additive M×G coefficient +0.580 → +0.020 [−0.025, 0.064] (n.s.). What survives on the clean footing: people are the dominant independent channel (tree importance M 0.107 vs G 0.048); genre carries a monotone level effect and modulates the people-slope ≈ 2×; covers and features take no positive weight; the elegant family keeps the best ordering (Spearman ≈ 0.49–0.50 vs trees 0.375). Full reports: PERSON-GENRE-TEST1.md, PERSON-GENRE-TEST2-FITTED.md, PERSON-GENRE-TEST3-COUPLING.md, PERSON-GENRE-TEST4-ELEGANT.md, PERSON-GENRE-TEST5-DECOUPLED.md.

### Symbols

| symbol | definition |
|---|---|
| R | measured resemblance between two artists: cosine of their exact W² shared-neighbour profile rows over the doctrine-weighted adjacency (collab 1.0 / prod 0.8 / memb 0.6 / prof 0.4 / covers 0.25) — the operative geometry in which the claim is stated and tested. |
| R̂ | predicted resemblance: the theorem's fitted value for R. |
| M | people factor: shared-personnel strength between the pair (the Claim's P; in the working form read as membership, its constitutive case). Test 2 operationalisation: cosine of doctrine-weighted neighbour rows. |
| G | genre factor: dot product of the two artists' measured membership profiles across the 119 lexicon areas (embedder-measured, not tag-assigned; nesting priced in). |
| F | feature-link strength between the pair (guest appearances): witness counts under cosine-style normalisation. |
| C | cover-link strength between the pair (covers, cover references, tributes): same normalisation. |
| W | word-link strength between the pair: IDF-weighted shared-phrase cosine over anchored word records (rarity-gated). |
| κ | pool floor: the core's standalone multiplier when F = C = W = 0. |
| the pool | (κ + w_F·F + w_C·C + w_W·W) — the floored sum of secondary evidence channels multiplying the core; in the working form w_F = 1/15, w_C = 1/35, w_W = 1/80 (guessed initialisation: ratios, not percentages). |
| β₁, β₂ | freed exponents on M and G in the general form (Test 2's β_M, β_G); the strong form asserts β₁ = β₂ = 2. |
| B(x, y) | belonging-space affinity of artists x and y, the same four evidence channels combined additively: B(x, y) = λ_M·Membership + λ_F·Feature + λ_C·Cover + λ_W·Words. |
| λ_M, λ_F, λ_C, λ_W | belonging-channel weights, under the ordering prior λ_M > λ_F > λ_C > λ_W (the ordering is legitimate prior knowledge; exact values are fitted, never asserted). |
| α | displacement coefficient of the space's arithmetic, A′ = A + α(B − A): the movement variable toward/away from points and areas — not a resemblance term. |
| S | superadditivity statistic: S = (R_both − R_neither) − [(R_Ponly − R_neither) + (R_Gonly − R_neither)] over the 2×2 cell means of pairs split by M > 0 × G > 0. |

### Statement

**Assumptions.** The domain is unordered artist pairs from the atlas, all quantities measured on a single frozen snapshot. R is the exact W² profile cosine above (nonnegative space: R ∈ [0, 1]). M, G, F, C, W are continuous, normalised per-pair strengths in [0, 1]; area membership is graded and embedder-measured. Evaluation is degree-stratified, and any test claiming to arbitrate the claim must decouple construction (predictors and R computed from disjoint relationship sets).

**Theorem (PERSON × GENRE, strong form).** Measured resemblance decomposes as

**R̂ = (M × G)² × (κ + F/15 + C/35 + W/80)**

—that is: resemblance is, in its first structure, the square of the people × genre interaction, scaled by a floored pool of secondary evidence channels. The only second-order term in resemblance is the people × genre product; every other channel enters at most linearly, inside the pool, and the pool multiplies a core it cannot replace.

**General (freed) form.** R̂ = M^β₁ · G^β₂ · (κ + w_F·F + w_C·C + w_W·W), or in log form, on pairs with M, G > 0:

log R̂ = β₁·log M + β₂·log G + log(κ + w_F·F + w_C·C + w_W·W).

The strong form is the point β₁ = β₂ = 2 with the pool weights at their guessed divisors; the freed form is the parameterisation in which the claim is fitted and may be corrected.

### Corollaries

1. **The pool can only amplify, never create.** M = 0 or G = 0 ⇒ R̂ = 0, for every value of the pool. No accumulation of features, covers, and shared words manufactures resemblance where the core is absent; garnish scales a nonzero interaction or does nothing.
2. **Degenerate cases.** Genre alone (M = 0, G > 0) predicts R̂ = 0: shared territory without shared people is label coincidence. People alone (M > 0, G = 0) likewise predicts R̂ = 0 in the strong form. Test 1 measured the genre-only cell at mean R ≈ 0.000 (0.000–0.006 across degree bands, indistinguishable from the neither cell) — as predicted. The people-only cell measured positive and degree-graded (0.813 / 0.432 / 0.219 by band in the main test; 0.021 / 0.137 / 0.133 decoupled): people alone do carry resemblance, which the strong form's zero does not admit — the first visible crack in the square, priced by Test 2 below.
3. **Superadditivity is the testable signature.** If the interaction is real, the both-cell must exceed the additive prediction: S > 0. Test 1: S = +0.276 [0.267, 0.286] over 90,000 degree-stratified pairs, and S = +0.362 [0.353, 0.371] under the split-half control with predictors and R sharing not a single relationship — near-constant (≈ 0.36) across degree bands in the control.

### Falsification conditions, against the symbolised form

- **β₁ ≈ 0** (the people exponent vanishes) → the core is dead. *Outcome (Test 2): not triggered — but β₁ = 2 is decisively rejected: fitted β_M = 0.415 [0.408, 0.419], ≈ 0.40 in every variant and in the decoupled control (0.397). The people response is strongly concave, not quadratic. The factor survives; the square does not.*
- **β₂ identified at ≈ 0, or at 2** → the genre exponent is settled, one way or the other. *Outcome: neither — β_G is unidentified (0.373 coupled / 1.64 decoupled, and undefined for binary G). Quote neither value; the genre exponent is an open parameter.*
- **S ≤ 0 under the decoupled control** → the interaction is dead. *Outcome: not triggered (S = +0.362, CI excluding 0; and inside Test 2's decoupled additive fit the M×G term is again the largest single term, +0.580).*
- **An additive rival with no dominant interaction term beats the multiplicative form on held-out pairs in both regimes** → the coupling is dead. *Outcome: triggered against the specific form, not against the interaction. Additive OLS beats every multiplicative variant in both regimes (R² 0.886 vs 0.396 coupled; 0.209 vs 0.045 decoupled), so per the pre-registered criterion the (M×G)² × pool form — and its freed-exponent descendant — is not confirmed as the functional form of R. But the winning decoupled model is interaction-dominated (M×G = +0.580, its largest term; its M main effect collapses 1.121 → 0.072 once construction overlap is removed), so the criterion's intended conclusion — plain addition suffices — is falsified by the same control. Neither pure form is the law; the surviving candidates are interaction-positive forms with a concave people response.*
- **κ ≈ 0 with pool terms fitting large** → the garnish was load-bearing; the core-floor doctrine is dead. *Outcome: not triggered — fitted κ = 1.030 [1.026, 1.033] (0.822 decoupled) dominates the pool in every credible fit; at F = C = W = 1 the fitted pool would add only ≈ 0.25 to the floor.*
- **W earns an independent additive pathway** (W outside the pool beats W inside it on held-out pairs) → the pool-only placement of words is wrong. *Outcome: not triggered — ΔR² +0.0002, Spearman worsens, and pairs with M = 0, W > 0 resemble at 0.0127 vs 0.0120 for M = 0, W = 0. W stays in the pool (conditional on current word coverage, ~156K of 1.6M artists).*
- **Attention-weighted M beats raw M** → the plain product is the wrong coupling. *Outcome: not triggered — M_att fits worse (R² 0.373 vs 0.396); the blend keeps it only at γ = 0.076 with ΔR² ≈ 0. Attention does not earn its complexity at this operationalisation.*
- **The ordering prior λ_M > λ_F > λ_C > λ_W fails in the fitted pool** → the channel hierarchy is wrong. *Outcome: partially triggered — fitted w_F = 0.195, w_W = 0.057, but w_C ≈ 0 in every free fit (both regimes): covers fall below words, inverting the prior's C > W. Covers carry no resemblance weight once shared people are accounted for — fitted support, from the resemblance side, for the two-graphs doctrine: a cover evidences regard, not resemblance.*

**Supersession.** Test 5's fully decoupled measurement supersedes Test 3's coupling as the descriptive summary. With G's areas rebuilt inside the predictor half and a fresh holdout (46,386 pairs), the transformed-additive hinge form (held-out R² 0.332 under the old control) falls to 0.074 and the tree ceiling from 0.389 to 0.111: the genre cliff at G ∈ [0.85, 1] was substantially construction, and the phase diagnostic confirms it — the people-slope steps softly at low-to-moderate G (0.159 → 0.344 across the band G ∈ [0.564, 0.868)) with NO transition at 0.85–0.95. The φ-transformation question dissolves: all five candidates — G^p (p = 2.58 [2.29, 2.96], on top), G³, G·e^{k(G−1)}, (G + G¹⁰)/2, and the parameter-free cliff 1 − √(1 − G), last by a tie's width — span just 0.0019 R², and the family's intercept does most of the work; though the elegant family keeps the best ordering of any form measured (Spearman ≈ 0.49–0.50, above the trees' 0.375). Gated forms do not rescue a threshold: the adaptive exponent (R² 0.060), the logistic gate (0.058), and the power gate (0.050) all fall short of the hinge benchmark (0.074), and every fitted gate sits at the origin — the power gate's interaction exponent collapses to its lower bound, the logistic gate's threshold runs to τ = 0 — so people switch on at ANY genre overlap, not beyond a high-G phase boundary. The (√, ³) exponents are not stable on the clean footing either: bootstrap drives the people exponent p → 0.075 and the genre exponent q → 7.5, both fleeing toward presence indicators. The theorem's surviving content is now: people are the dominant independent channel (tree importance M 0.107 vs G 0.048); genre carries a monotone level effect and modulates the people-slope ≈ 2×; covers and features take no positive weight; and the coupling is a soft gating at low G whose exact form remains open.

### Gloss

Two artists resemble each other, in the main, because the same people passed through both of them inside the same musical territory — and the conjunction is worth more than the sum of its parts: people who never shared a genre are session noise, a genre with no shared people in it is a coincidence of labels, and everything else — a guest appearance, a shared vocabulary, even a floor of unexplained affinity — only turns the volume up or down on a signal the conjunction either created or did not. The measurements have since corrected the arithmetic (the conjunction compounds gently, not quadratically, and covers contribute nothing at all), but not the anatomy: resemblance is people × genre, or it is garnish.

## Working form (user, 2026-12-06) and constraint release

**R̂ = (M × G)² × (κ + F/15 + C/35 + W/80)**

M = membership, G = genre, F = feature links, C = cover links, W = word links. The divisors are the user's guessed initialisation (ratios, not percentages — see the no-invented-numbers rule); coefficients, exponents, membership–genre attention, and finally the coupling function itself are released progressively during fitting, in that order.

**Open structural question (named by the user):** should W remain inside the multiplicative pool, or become an independent additive pathway? Inside the pool, perfect lexical agreement contributes nothing when membership overlap is zero (the pool vetoes). This is a testable fork, not a taste call.

**Prerequisite (reprioritised 2026-12-06):** no fitting until the coordinate system is validated — exact shared-neighbour profiles as reference geometry, compressed W² profiles as deployment geometry, spectral as negative control. Spectral measurements are a negative control only; no grounding-loss decisions derive from them.

## Fitting protocol (specced, not run)

1. Sample artist pairs (stratified; include zero-overlap pairs for the cell analysis).
2. Measure R, P, G, a, b, c per pair from the current snapshot + signals + area memberships.
3. Headline test (nonparametric): the 2×2 — pairs split by P>0 × G>0; the both-cell's mean R must beat the SUM of the single-factor cells (superadditivity).
4. Refinement: log-form fit — log R = β₁·log P + β₂·log G + log(κ + a + b + c) — exponents freed (the 2s are the hypothesis, not a constraint); compare against the additive rival (R ≈ αP + βG + …) on held-out pairs.
5. Residual diagnostics: pairs with measured R ≫ prediction = unexplained resemblance (missing factor, or the atlas's most interesting pairs); R ≪ prediction = suspected space/area errors.

## Falsification

- 2×2 both-cell not superadditive → the interaction is dead.
- Additive rival wins on held-out pairs → multiplication is dead.
- Pool terms fit large with κ ≈ 0 → the garnish was load-bearing; the doctrine is dead.

Any of these outcomes is itself reportable in the paper.

## Addenda (2026-12-06, review pass)

- **Layer assignment:** this hypothesis belongs to the GEOMETRY layer. It constrains how resemblance/areas are constructed; it does NOT dictate the compiler's architecture. The language model consumes a frozen, versioned geometry through a narrow interface (points, areas, memberships) and must remain redesign-free when the geometry changes. If the geometry encodes the interaction, plain moves inside it inherit the effect; no cross-attention in the model is implied.
- **Circularity risk (must be controlled in any test):** profile resemblance R is derived partly from personnel relationships, and genre membership G is measured in that same resemblance space — a naive 2×2 may partly recover its own construction. A convincing test needs held-out independent evidence (e.g., split-half relations: R from one relation subset, P from a disjoint subset).
- **Attention caveats:** softmax over areas manufactures belonging (sums to 1 even for artists outside every area) — measure absolute membership first, normalise only when useful. Reconstruction-from-centroids demonstrates geometric coverage, not semantic coverage; measure both. Personalised targets are an optional geometric operation, never the default semantics: α = 1 must arrive at the canonical target.
- **Experiment ladder (words are supervision, not parameters):** (1) Baseline — existing geometry + existing word placements, frozen. (2) Geometry refinement — fit PEOPLE × GENRE, then recompute word placements from their exemplars. (3) Joint refinement — optimise geometry and grounding simultaneously: PREMATURE and disfavoured, because joint fitting lets words compensate for geometry weaknesses and vice versa, concealing both. The durable knowledge is the word→exemplar ASSOCIATIONS; coordinates are merely a projection into the current space and are always recomputable.
- **Frozen words as an independent evaluation surface:** with placements frozen, the refined geometry can be scored on lexical coherence — synonym proximity, neighbourhood coherence, separation of unrelated concepts — provided the evaluated word associations were not used to construct the geometry. (Profile geometry is built from graph relations, not words, so the surface is largely clean; exclude words anchored only via exemplar artists for strictness.)

## Related standing results it builds on

- Ablation (measured 2026-11-28, re-measured 2026-12-05): memberships are load-bearing for CONNECTIVITY (giant 85.77% → 71.18% on removal). This hypothesis is the resemblance-side counterpart.
- W² profile algebra works (Slayer − Metallica + ABBA → ABBA's session band); dense spectral embeddings under the same algebra give mush.
- Two-graphs doctrine: connection graph = provenance; arithmetic geometry = resemblance. Covers evidence regard, not resemblance.
