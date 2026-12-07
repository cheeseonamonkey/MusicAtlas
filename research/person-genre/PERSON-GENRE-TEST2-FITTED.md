# PERSON × GENRE — Test 2: the fitted test

Status labels per house discipline. All fit numbers are **MEASURED** (held-out,
artist-split test pairs) unless marked otherwise. Scripts and intermediates:
`~/workspace/agents/97a983fd-3a41-4c81-8466-f6207ddd2de2/fit2/`
(`f0`–`f8`, `fit_results.json`, `control_results.json`,
`control_additive.json`, `sensitivity_results.json`).

Hypothesis and working form: `~/workspace/musicatlas-paper/PERSON-GENRE-HYPOTHESIS.md`.
Test 1 (no-fit 2×2): `PERSON-GENRE-TEST1.md` — S = +0.276 main / +0.362
split-half decoupled. Geometry: exact W² profile space per
`GEOMETRY-VALIDATION.md`.

**Headline verdict.** The formula **as written does not fit** (held-out
R² = 0.050; −0.068 under the split-half control). Freeing the exponents is
the single release that earns its complexity (R² 0.396), and it **rejects
the square on the people factor**: β_M = 0.41 [0.41, 0.42], stable at
≈ 0.40 in every variant and in the decoupled control — the people response
is strongly *concave*, not quadratic. The genre exponent is not pinned by
the data (0.37 coupled / 1.64 decoupled / unidentified for binary G). The
pool's floor κ ≈ 1.0 dominates the garnish exactly as the doctrine wants,
but the fitted garnish ordering **inverts the guess for covers vs words**:
F ≈ 0.19 (real, ≈ 3× the guessed 1/15), W ≈ 0.06, **C ≈ 0 in every free
fit** — cover links carry no resemblance weight once shared people are
accounted for. The W fork and the attention variant both fail to earn
their complexity. Against the pre-registered falsification criteria: the
*interaction* survives (the decoupled additive model's M×G coefficient is
+0.58, its largest term — see §6), the *specific multiplicative form* does
not beat additive rivals in either regime, and the κ-floor doctrine
survives outright. What the data support is: resemblance is people-first,
concave in people overlap, positively genre-modulated, with feature links
a small genuine garnish and covers/words at the noise floor conditional on
people.

---

## 1. Operationalisations (all continuous, per pair)

- **R** — cosine of exact W² profile rows (doctrine-weighted adjacency:
  collab 1.0 / prod 0.8 / memb 0.6 / prof 0.4 / covers 0.25, symmetrised
  max), computed from cached unit rows for the sampled endpoints. R0
  (self-zeroed) computed analytically as a sensitivity (not the headline).
- **M** — cosine of doctrine-weighted neighbour rows (the W analogue of R).
- **G** — dot product of the two artists' area-membership profiles, where
  a profile is the L2-normalised, rectified (clip ≥ 0) vector of cosines
  to the **119 profile-native area centroids** (exemplar unit profile rows
  averaged in exact profile space — *not* Test 1's spectral centroids).
- **F / C** — direct-link strengths from a **witness-section join** (new
  in this test): the published API's witness rows carry the fact kind, so
  featured links *are* separable from generic collaborations — the
  limitation recorded for embeddings.py does not apply analysis-side.
  3,161,623 witnesses classified by kind (featured 533,001 records;
  cover-ish = cover + cover-reference + tribute, 72,836); mapped onto
  topology pairs via `weight >> 5`; **category-mask agreement with the
  witness kinds is 1.0** over all parsed packs. Result: 719,323 unordered
  featured pairs, 165,807 cover-ish pairs. F (resp. C) = witness count
  between the pair / √(artist totals) — a cosine-style normalisation.
- **W** — IDF-weighted shared-phrase cosine over `grounding/words.jsonl`
  artist-anchored records (9,940,373 records; IDF = log(T / count),
  21 ultra-broad phrases with count > 50,000 gated to IDF 0; 1,336,020
  incidences over 155,934 artists; 149,818 phrases with df ≥ 2).
- **M_att** (stage 4) — shared neighbours weighted by each shared
  neighbour's affinity to the pair's elementwise-shared area profile,
  m-vectors from the R side, same normaliser as M.

**Sampling.** 44,303 pairs, degree-band-stratified (binary symmetrised
degree: low 1–2 / mid 3–9 / high ≥10), drawn from four frames (two-hop,
uniform, direct featured/cover links, word-linked) because F, C, W are
structurally zero for most pairs — the sample is deliberately enriched;
held-out *comparisons within the sample* are the valid read, not
population R². **Train/test split is by artist** (rng 20261207, 40% of
artists held out; a pair is test iff both endpoints are held out):
train 30,691 / test 13,612 pairs, bands balanced. Feature distribution
(all pairs): R mean 0.324, M mean 0.226, G mean 0.467 (high floor — see
§7), F > 0 for 9.7%, C > 0 for 6.5%, W > 0 for 25.1% of pairs. Test-set
reference means: M > 0 pairs (n 7,017) mean R 0.619; F > 0 mean R 0.421;
C > 0 mean R 0.204; M = 0 & W = 0 (n 3,788) mean R 0.0120.

## 2. Release stages (held-out test, n = 13,612)

| stage | form | R² | Pearson | Spearman | RMSE | per-band R² (low/mid/high) |
|---|---|---|---|---|---|---|
| benchmark | train mean | −0.000 | 0.000 | 0.000 | 0.388 | — |
| benchmark | additive OLS [1, M, G, M×G, F, C, W] | **0.886** | 0.941 | 0.943 | 0.131 | 0.932 / 0.883 / 0.775 |
| benchmark | core only κ·(MG)² | 0.049 | 0.604 | 0.686 | 0.379 | −0.016 / 0.167 / −0.102 |
| **0 — as written** | (MG)²·(κ + F/15 + C/35 + W/80), κ fit | 0.050 | 0.605 | 0.686 | 0.379 | −0.014 / 0.169 / −0.102 |
| **1 — free pool** | exponents still 2 | 0.068 | 0.612 | 0.686 | 0.375 | 0.015 / 0.185 / −0.103 |
| **2 — free exponents** | M^βM · G^βG · (κ + wF·F + wC·C + wW·W) | 0.396 | 0.694 | 0.686 | 0.302 | 0.118 / 0.495 / 0.806 |
| **3 — W additive** | stage 2 + wW_add·W outside the core | 0.396 | 0.692 | 0.557 | 0.302 | 0.117 / 0.495 / 0.807 |
| **4a — attention replace** | M → M_att in stage-2 form | 0.373 | 0.678 | 0.680 | 0.308 | 0.082 / 0.472 / 0.812 |
| **4b — attention blend** | M′ = (1−γ)M + γ·M_att | 0.396 | 0.694 | 0.686 | 0.302 | 0.117 / 0.495 / 0.807 |

Paired-bootstrap ΔR² (200 reps, test pairs): stage1−stage0 **+0.018**
[0.015, 0.021]; stage2−stage1 **+0.328** [0.316, 0.341]; stage3−stage2
+0.0002 [0.0001, 0.0003]; stage4b−stage2 +0.0000 [−0.0001, +0.0001];
stage2−additive **−0.491** [−0.515, −0.465]. (Pair-resampling CIs are
somewhat optimistic — test pairs share artists with each other.)

### Stage 0 — as written
κ fits to **1.343**; the guessed pool contributes almost nothing beyond
the core (core-only R² 0.049 vs stage-0 0.050). The divisors 15/35/80 are
not the problem — the (MG)² core is: with exponents frozen at 2 the form
cannot express the data at any pool setting. **Does not earn its
complexity; the as-written formula is falsified as a quantitative form.**

### Stage 1 — free pool (exponents still 2)
κ = 1.301, wF = 2.210 [2.02, 2.41], wC = 2.518 [2.06, 3.51], wW = 0.046
[0, 0.25] — 33× and 88× the guessed 1/15 and 1/35. These are **not**
credible estimates: with the core misspecified, the pool inflates to
compensate (F/C > 0 pairs are exactly where the broken core underpredicts
most). Reported for completeness; stage 2's pool is the estimate. ΔR²
over stage 0 is real but small (+0.018). **Marginal earn.**

### Stage 2 — free exponents (the credible fit)
κ = **1.030** [1.026, 1.033]; wF = **0.195** [0.161, 0.215]; wC = **0**
(driven to the non-negativity bound in every free fit); wW = **0.057**
[0.021, 0.106]; **β_M = 0.415 [0.408, 0.419]; β_G = 0.373 [0.339, 0.405]**.
Normalised to wW = 1, the fitted pool ratios are **F 3.4 : C 0 : W 1**
against the guessed 5.3 : 2.3 : 1 — F's relative weight is roughly as
guessed, W's is roughly as guessed, and **covers drop out entirely**,
inverting the guessed C > W ordering. Against κ: the pool at F = C = W = 1
would add only ≈ 0.25 to κ ≈ 1.03 — the floor is the pool, as the
doctrine claims. The exponents are the story: both far below 2, β_M with
a tight interval. Within the M > 0 subpopulation the form's R² is
*negative* (−0.55, Pearson 0.37): its pooled R² comes mostly from
separating M = 0 from M > 0 pairs, not from grading resemblance among
people-sharing pairs. **Earns its complexity over stages 0–1 (+0.328),
and in doing so rejects the squared form.**

## 3. The W fork (stage 3)

Moving W out of the pool into an independent additive pathway
(wW_add = 0.034) changes held-out R² by **+0.0002** and *lowers* Spearman
(0.686 → 0.557 — the additive term re-ranks the large M = 0 block by W,
which ranks worse than the pool form's ties). On the decisive subset —
test pairs with M = 0 and W > 0 (n = 2,807) — actual mean R is **0.0127**,
against **0.0120** for M = 0 & W = 0 pairs: a difference of 0.0007,
within noise at this subset's spread (RMSE ≈ 0.043). The pool form
predicts 0 there by construction; the additive form predicts 0.0076 on
average with identical RMSE (0.0434 vs 0.0432). **Verdict: no measurable
independent W pathway in this data. Keep W inside the pool** — the
fork's motivating scenario (perfect lexical agreement creating
resemblance with zero people overlap) does not occur at detectable size
with the current word harvest (which covers only ~156K of 1.6M artists;
revisit if coverage deepens).

## 4. Attention (stage 4)

Replacing M by the area-affinity-weighted M_att makes the fit *worse*
(R² 0.373 vs 0.396). Blending recovers it only by nearly discarding the
attention term: γ = 0.076, ΔR² +0.0000 [−0.0001, +0.0001]. **Verdict:
the attention refinement does not earn its complexity** at this
operationalisation (shared neighbours weighted by affinity to the pair's
shared-area profile). Raw shared-people overlap already carries what
this weighting extracts.

## 5. G-operationalisation sensitivity

G's continuous profile has a high floor (mean 0.467) because profile
space is nonnegative — most pairs "share genre" substantially. Two
sharper variants, refit identically:

| G variant | stage-2 R² | β_M | β_G | additive R² |
|---|---|---|---|---|
| headline (rectified profile dot) | 0.396 | 0.415 | 0.373 | 0.886 |
| mean-centred, rectified | 0.396 | 0.402 | 0.306 | 0.895 |
| **binary same-dominant-area** (Test 1's G, profile space) | **0.691** | 0.384 | unidentified* | 0.866 |

*For binary G, G^β = G for any β, so β_G carries no information.
The multiplicative form fits far better with the sharp binary G
(R² 0.691, Pearson 0.865) — Test 1's superadditivity and this are the
same phenomenon seen through the same G. β_M ≈ 0.38–0.42 under every
variant. The additive rival still leads under every variant, but see §6
before reading that as a verdict on coupling.

## 6. Split-half circularity control (the arbitration)

Same pairs; R and area profiles from **half A** relationships only,
M/F/C from **half B** only (Test 1's split, regenerated exactly:
3,193,572 / 3,197,781 pairs per half; half-B featured pairs 360,001,
cover pairs 83,117). W is graph-independent and unchanged. Absolute R²
is not comparable across regimes (half-graph R is a different, noisier
variable); **parameters and model structure are the comparison.**

| fit | main (coupled) | control (decoupled) |
|---|---|---|
| stage 0 test R² / κ | 0.050 / 1.343 | −0.068 / 1.439 |
| stage-2-form test R² | 0.396 | 0.045 |
| κ | 1.030 | 0.822 |
| wF | 0.195 | 0.151 |
| wC | ≈ 0 | ≈ 0 |
| β_M | 0.415 | **0.397** |
| β_G | 0.373 | **1.637** |
| additive test R² | 0.886 | 0.209 |
| additive M coef | **1.121** | **0.072** |
| additive M×G coef | **−0.237** | **+0.580** |

Three findings:

1. **The additive model's main-test landslide is substantially
   construction-driven.** Its M coefficient collapses from 1.121 to
   0.072 once M and R share no relationships — in the coupled fit,
   "linear in M" is close to reading R's own construction back (shared
   neighbours mechanically inflate W²-row overlap). Any verdict drawn
   from the coupled comparison alone would be an artefact.
2. **Decoupled, the interaction is the largest single term.** The
   control additive's M×G coefficient flips sign to **+0.580** — people
   overlap predicts resemblance almost only in the presence of genre
   overlap, and vice versa. This is Test 1's superadditivity (S = +0.362
   decoupled) reappearing inside a fitted model. The purely additive
   reading is rejected by the same control that rejects the square.
3. **β_M ≈ 0.40 in both regimes** (and all G variants) — the one
   parameter that is robust everywhere. β_G is not robust (0.37 →
   1.64): the genre exponent cannot be estimated independently of the
   construction overlap and the G operationalisation, and neither
   regime supports quoting it as 2.

The stage-3-form refit on control features agrees with the stage-2-form
(κ 0.823, wF 0.151, wC ≈ 0, β_M 0.399, β_G 1.640, wW_add 0.026; R² 0.045).

## 7. Falsification scorecard (pre-registered criteria)

1. **"2×2 both-cell not superadditive → interaction dead."** Not
   triggered — the opposite: superadditivity confirmed in Test 1 and
   again as the decoupled additive's dominant M×G term (+0.580).
   **Interaction: alive.**
2. **"Additive rival wins on held-out pairs → multiplication dead."**
   Triggered in form, qualified in substance: the additive rival wins
   in both regimes (0.886 vs 0.396 coupled; 0.209 vs 0.045 decoupled),
   so **the specific (M×G)² × pool form — and its freed-exponent
   descendant — is not the right functional form for R**. But the
   winning decoupled model is interaction-dominated, not additive, so
   the criterion's intended conclusion (no interaction, plain addition
   suffices) is *also* falsified by the control. The coupling function
   remains unidentified; the candidates that survive contact with both
   regimes are interaction-positive forms with a concave people
   response.
3. **"Pool terms fit large with κ ≈ 0 → garnish was load-bearing."**
   Not triggered: κ = 1.03 (coupled) / 0.82 (decoupled) is the pool's
   dominant component in every credible fit. **Core-floor doctrine:
   survives.**

## 8. Limitations

- The coupled main fit's M↔R channel is algebraically entangled (shared
  neighbours mechanically raise W²-row overlap). The control severs it
  for M/F/C; **G shares its half with R in the control** (profiles and
  centroids from half A), the same declared residual as Test 1 — a
  fully decoupled G (areas defined inside half B alone) was not run.
- β_G is operationalisation-sensitive (§5–6); no genre exponent should
  be quoted from this test.
- Enriched sampling (four frames oversample connected and word-linked
  pairs): all R² values are within-sample. Population resemblance is
  far sparser (Test 1 / geometry validation: exact-space pairwise
  cosines have median 0).
- Word coverage: 155,934 of 1,595,768 artists carry any phrase; W is
  structurally 0 elsewhere, and anchor sets were capped at 30 records
  in the source aggregation. The W-fork verdict is conditional on this
  coverage.
- F/C count *witnesses* per pair from the witness section (one witness
  is surfaced per (pair, category) in the topology; counts here come
  from joining all witness rows, so multi-fact pairs count multiply —
  the intended "link strength" reading, but not identical to a fact
  count if the witness section itself deduplicates).
- M_att is one specific reading of the attention refinement
  (affinity to the pair's shared-area profile); other readings
  (e.g. W·A_G·W operator form) are untested.
- Fit quality is degree-gated throughout (stage-2 per-band R²:
  0.118 / 0.495 / 0.806) — sparse artists' resemblance remains largely
  unexplained by any variant, consistent with every prior measurement
  in this programme.

## 9. What this changes

- The working form's **square is retired**; if a closed form is needed
  for the geometry layer, the fitted shape is
  R̂ ≈ M^0.4 · G^βG · (1.0 + 0.19·F + 0.06·W) with β_G unresolved —
  and even that explains only ~40% of held-out variance (coupled) /
  ~5% (decoupled), against an interaction-carrying additive benchmark
  at 0.89 / 0.21. Treat any of these as descriptive, not as the
  geometry's law.
- **Covers earn no resemblance weight** once people are accounted for —
  independent fitted support for the two-graphs doctrine ("a cover
  evidences regard, not resemblance"): covers belong to the provenance
  graph, not the resemblance pool.
- Feature links are the one garnish with a real, stable weight
  (≈ 0.15–0.20 across regimes) — guest membership does register.
- The next discriminating measurement, if the coupling function is to
  be identified, is a **fully decoupled G** (areas rebuilt inside the
  predictor half) plus a form class that interpolates additive and
  multiplicative (e.g. R̂ = (α·M + β·G + γ·M·G + pool) with the product
  term free) fitted on control features — the control additive already
  suggests γ ≫ α there.
