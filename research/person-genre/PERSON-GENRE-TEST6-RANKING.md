# PERSON × GENRE — Test 6: ranking fidelity, three questions kept distinct

Status labels per house discipline. All numbers **MEASURED** unless
marked. Scripts and results:
`~/workspace/agents/b04368b0-de34-46d0-9622-7a5694813a03/test6/`
(`t6_build.py`, `t6_fit.py`, `fit6_results.json`, `features6.npz`).
Predecessors: Tests 1–5, esp. Test 5 (fully decoupled control).

**This report is structured by the three questions the user ruled
must never be blended:**

1. **Reconstruction fidelity** — how well a form reproduces the
   EXISTING full-graph (coupled) geometry. Product-relevant; carries
   no hypothesis evidence.
2. **Independent predictive fidelity** — half-B features → half-A
   resemblance, fully decoupled, fresh split. The ONLY axis on which
   hypothesis-evidence claims rest.
3. **Operational utility** — per-artist recommendation quality
   (NDCG / Recall / overlap / concordance), reported under BOTH
   regimes, because the product operates on the full graph while the
   science rests on the decoupled one.

## 0. Design

- **Fresh relationship split**: the 6,391,353 unique unordered pairs
  re-split with a NEW seed (20270101; half A 3.19M pairs). Areas,
  M, F, C from half B only (centroids rebuilt from half-B profile
  rows, 384+ exemplars live, as Test 5); R_A from half A only.
  Full-graph features and R_full computed on the same pairs for the
  reconstruction panel. W is graph-independent, shared.
- **Fresh artist split** (seed 20270102, 40% test). Models fitted on
  **66,129 train pairs** (train artists only; Test-5-style enriched
  frames A/B/C/D, bands on full-graph degree).
- **Ranking evaluation**: 1,050 query artists, all test-side,
  degree-stratified (350 per band: low deg 1–2, mid 3–9, high ≥10).
  Each query's candidate list (mean 69.7, cap 110) = its sampled
  direct neighbours and two-hop partners (test-side endpoints) plus
  60 random same-band test artists as matched negatives — 73,137
  query–candidate pairs. Candidates are ranked by each model's
  score; relevance is the actual profile cosine (R_full for the
  coupled panel, R_A for the decoupled panel). NDCG uses gain =
  relevance. Recall@50 / Overlap@10 are against the candidate list's
  own true top-50 / top-10.
- **Uncertainty**: artist-cluster bootstrap — queries resampled with
  replacement (300 reps), all headline differences recomputed per
  resample. (Pair-resampling CIs of Tests 2–5 understated this.)
- **Models**: ratio family R ≈ a + b[φ(G)(1 + √M) + √M/3] + garnish
  with φ = G^p (p fitted) and φ = G³; **rational-saturation family**
  R̂ = a + b·G^q + (c + d·G/(G + δ))·M/(M + ε) + garnish (ψ(M) =
  M/(M + ε) exactly as the user proposed; γ(G) = d·G/(G + δ));
  Test 3 hinge form refit; additive OLS; gradient-boosted trees
  (a benchmark, not a ceiling).

## Headline table — one column block per question

Per-artist ranking means over 1,050 queries (medians and band splits
in §3). Q1 and Q3-coupled score against R_full; Q2 and Q3-decoupled
against R_A.

| model | Q1 RECONSTRUCTION (coupled): Spearman (cand. pairs) | Q1: NDCG@10 | Q2 INDEPENDENT PREDICTION (decoupled): train-pair R² | Q2: Spearman (cand. pairs) | Q3 OPERATIONAL — coupled NDCG@10 / Recall@50 / Conc. | Q3 OPERATIONAL — decoupled NDCG@10 / Recall@50 / Conc. |
|---|---|---|---|---|---|---|
| ratio, φ = G^p | 0.683 | 0.714 | 0.050 | **0.515** | 0.714 / 0.865 / 0.920 | **0.280** / 0.893 / **0.694** |
| ratio, φ = G³ | 0.682 | 0.716 | 0.050 | **0.515** | 0.716 / 0.864 / 0.920 | **0.281** / 0.893 / **0.694** |
| rational saturation | 0.691 | **0.748** | 0.073 | **0.516** | **0.748** / 0.871 / **0.930** | **0.286** / **0.894** / **0.695** |
| hinge (Test 3 form) | 0.476 | 0.743 | 0.076 | 0.146 | 0.743 / 0.825 / 0.855 | 0.257 / 0.839 / 0.542 |
| additive OLS | 0.685 | 0.744 | 0.043 | **0.515** | 0.744 / 0.866 / 0.928 | 0.282 / 0.893 / **0.695** |
| trees (benchmark) | **0.777** | 0.747 | **0.132** | 0.191 | 0.747 / **0.938** / 0.889 | 0.251 / 0.861 / 0.640 |

**Headline verdict.** The elegant family's ordering advantage is
**real per-artist, not a global-Spearman artefact** — but it lives
entirely in the decoupled regime. On the honest axis (Q2/Q3-
decoupled), the small forms rank held-out artists' neighbourhoods
better than the trees on NDCG@10 (+0.029 to +0.035, cluster CIs
excluding 0), NDCG@50, Recall@50 and concordance, while explaining
almost no variance (train R² 0.05–0.07 vs trees 0.132). On the
reconstruction axis (Q1/Q3-coupled), the ranking reverses: trees
and the rational form tie at the top, and the ratio family trails
significantly. The two regimes answer different questions and both
answers are now measured. Details and caveats below — including
the one metric (Overlap@10 decoupled) where trees still win.

## 1. Q1 — Reconstruction fidelity (coupled, full graph)

Scored against R_full on the fresh pairs. This axis is operationally
relevant (the product's geometry IS the full graph) and evidentially
inert (construction overlap inflates everything, as Tests 2–5
established).

- Global Spearman on candidate pairs: trees **0.777**, rational
  0.691, additive 0.685, ratio 0.682–0.683, hinge 0.476. (Not
  comparable to Test 4's 0.890: that was the enriched pair sample;
  this is the ranking-candidate population, dominated by each
  query's neighbourhood and matched negatives.)
- Train-pair R²: trees 0.953, rational 0.943, hinge 0.942, additive
  0.894, ratio 0.54–0.56. The ratio family's coupled *calibration*
  remains poor even where its ordering is decent — the Test 4
  finding, replicated on fresh data.
- Per-artist (Q3-coupled, §3): rational and trees tie on NDCG@10
  (0.748 vs 0.747; difference +0.0007 [−0.0006, +0.0023], cluster
  bootstrap); ratio trails trees by −0.033 [−0.039, −0.027].
  **For reconstructing the existing geometry, the interpretable
  forms buy nothing over the benchmark except the rational form's
  parity.**

## 2. Q2 — Independent predictive fidelity (fully decoupled)

Half-B features → half-A R, fresh split, fresh pairs. Hypothesis
evidence rests here only.

- Train-pair R² (the Test 5 axis): trees **0.132**, hinge 0.076,
  rational 0.073, ratio 0.050, additive 0.043. Same ordering and
  same small stakes as Test 5 (trees 0.111 there, 0.132 here on the
  new split) — the collapse replicates.
- Candidate-pair R² is negative for every model (−0.20 to −0.41):
  models fitted on the enriched train-pair population are
  mis-calibrated in level for the query-candidate population
  (different intercept), which R² punishes and ranking ignores.
  Reported as measured; it is a statement about level transfer
  between two samplings, not about ordering.
- Candidate-pair Spearman: ratio / rational / additive ≈ **0.515**,
  trees 0.191, hinge 0.146. Test 5's global-ordering result
  (0.487–0.503 vs trees 0.375) replicates on the fresh split, and
  the hinge form's ordering collapses entirely once its cliff terms
  meet a G that shares nothing with R.
- Fitted rational-saturation parameters (decoupled): ε = **0.025**
  (ψ(M) = M/(M + ε) is nearly a presence indicator — the steep
  near-zero people response the user predicted from Test 5's
  exponent flight), δ → 0.0001 (the γ gate sits at the origin
  again: any genre overlap switches the modulation on), q = 5.43
  for the φ(G) = b·G^q level term, c = 0.141, d = 0.012 (the
  fitted modulation is mostly the *ungated* c·ψ(M) term; γ's
  genre-dependence is small). Coupled: ε = 0.396, q = 8.20.
- Ratio φ exponent: p = 2.90 decoupled (consistent with Test 5's
  2.58 [2.29, 2.96]); coupled p hits the grid bound 5.0.

## 3. Q3 — Operational utility (per-artist ranking, both regimes)

Means over queries; NDCG@10 medians are far below means in the
decoupled panel (median ≈ 0.03 for the elegant family, 0.00 for
hinge/trees) because the median query has almost no half-A
relevance mass among its candidates — the means are carried by
queries with real half-A neighbourhoods, and the band split shows
where: decoupled NDCG@10 by band (low/mid/high) is
0.041/0.286/0.513 (ratio) vs 0.029/0.220/0.504 (trees). The
elegant family's advantage is a mid-band phenomenon plus a
high-band tie; in the low band everyone is near zero.

**Decoupled (against R_A)** — the science-facing panel:

| model | NDCG@10 | NDCG@50 | Recall@50 | Overlap@10 | Concordance |
|---|---|---|---|---|---|
| ratio G^p | 0.280 | 0.344 | 0.893 | 0.649 | 0.694 |
| ratio G³ | 0.281 | 0.344 | 0.893 | 0.650 | 0.694 |
| rational | **0.286** | **0.347** | **0.894** | **0.655** | **0.695** |
| hinge | 0.257 | 0.309 | 0.839 | 0.689 | 0.542 |
| additive | 0.282 | 0.345 | 0.893 | 0.649 | 0.695 |
| trees | 0.251 | 0.329 | 0.861 | 0.687 | 0.640 |

Artist-cluster bootstrap, NDCG@10 differences (300 reps):
ratio_p − trees **+0.029 [0.020, 0.038]**; ratio_3 − trees
+0.030 [0.020, 0.038]; rational − trees **+0.035 [0.027, 0.042]**;
rational − hinge +0.029 [0.022, 0.036]. All exclude 0.

**The one exception: Overlap@10.** Trees (0.687) and hinge (0.689)
place the *very top* neighbours better than the elegant family
(0.649–0.655), even decoupled — while losing on NDCG@50,
Recall@50 and concordance. Reading: the flexible forms are
better at identifying a query's single strongest partners; the
elegant family orders the whole neighbourhood better. For a
top-10-display product surface that distinction matters and is
reported unresolved in the elegant family's favour only beyond
the first few ranks.

**Coupled (against R_full)** — the product-facing panel:
NDCG@10 rational 0.748 ≈ trees 0.747 > hinge 0.743 > ratio
0.714–0.716; Recall@50 trees 0.938 clearly best; concordance
rational 0.930 best. Medians are high for everyone (NDCG@10
median 0.93–0.97): reconstructing a geometry from its own
features is easy per-artist, and the forms are within noise of
each other except the ratio family, which trails.

**Does the ordering advantage survive per-artist?** Yes,
decoupled — it is not an artefact of enriched global sampling:
it appears in per-query NDCG (means), per-query concordance
(0.694 vs 0.640), and the cluster bootstrap over artists, which
is the resampling unit the user's caveat demanded. It does NOT
survive coupled, and it does not extend to Overlap@10 in either
regime.

## 4. The G ≈ 1 corner (reported, no mechanism claimed)

Queries with ≥ 10 candidates at G ≥ 0.99: 25 queries coupled,
10 decoupled. Coupled, every model is at NDCG@10 ≈ 0.97 — the
corner is trivially rankable in the full graph. Decoupled, the
elegant family holds up (0.877–0.879) and trees nearly match
(0.862), while the hinge form — whose Test 3 incarnation was
built on this corner — drops to 0.668. n is small (10 queries);
no mechanism is claimed for the corner in either direction.

## 5. What this settles

- **Predicting resemblance and ordering resemblance are
  different competences, now measured separately.** The trees
  are the best variance-explainers on both axes and the best
  reconstructors; the elegant family is the best decoupled
  *ranker* of neighbourhoods. Test 5's global-Spearman hint
  survives the per-artist test it had not previously faced.
- **The rational-saturation family is the best of the
  interpretable forms on both regimes** (ties trees coupled,
  beats everything decoupled), and its fitted shape ratifies
  the user's structural reading: ψ(M) = M/(M + ε) with ε ≈ 0.025
  is presence-like; the γ gate sits at the origin; genre enters
  as a steep level term. Its decoupled R² (0.073) remains
  hinge-class, not tree-class — it wins on ordering, not level.
- **The hinge form's remaining reputation was coupled.** On the
  fresh decoupled split its ordering (Spearman 0.146,
  concordance 0.542) is the worst measured. The Test 3 surface
  should now be read as a reconstruction device only.

## 6. Limitations

- Candidate construction: neighbours/two-hop partners plus
  same-band random negatives, endpoints restricted to test
  artists. Recall@50/Overlap@10 are relative to each list's own
  true top-k, not to the artist's global neighbourhood; absolute
  recommendation quality against the full atlas is a different
  (larger) measurement.
- Enriched train-pair sampling, as in Tests 2–5: model *levels*
  do not transfer to the candidate population (negative
  candidate-pair R² decoupled); rankings, which are level-free,
  are the robust readout — which is this test's premise, but the
  level failure is recorded, not hidden.
- Decoupled NDCG medians near zero: for the median query there
  is little half-A signal to rank. The headline means describe
  queries with non-trivial half-A neighbourhoods; band splits
  are reported so this cannot be misread as a population claim.
- The G = 1 corner rests on 10–25 queries. Reported, not
  mechanised.
- One fresh edge split and one fresh artist split; the halves
  machinery (doctrine weights, area construction) is inherited
  unchanged from Tests 1–5.
