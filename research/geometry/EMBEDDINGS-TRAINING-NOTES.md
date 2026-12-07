# Embeddings × Training Notes — what the local embedding artifacts measure, and what it means for grounding words into the space

Measured 2026-12-06 on the local snapshot-2 artifacts (`analysis/snap2/`): the v2 spectral embedding
(`embed/embeddings_v2_dim128.npy`, 1,595,768 × 128, float16, category-weighted normalised-adjacency
spectral), the v1 spectral embedding (`embeddings_dim64.npy`), the topology CSR, the artist table,
label-propagation labels, and the 119-concept lexicon (`lexicon/genres.json`, 471 exemplars).
Status labels per house discipline. All numbers below are MEASURED on these artifacts unless marked.

**Scope warning, stated once and applicable throughout:** both saved embeddings are *spectral*.
The profile (W² shared-neighbour) space — the one the arithmetic tab is designed around — exists
locally only as on-the-fly algebra code, not as a saved matrix. Several findings below are
indictments of the spectral space specifically, and §5 quantifies how little the two spaces agree.
Do not read them as measurements of the profile space.

---

## 0. Headline

The v2 spectral space is **directionally almost isotropic, norm-collapsed for most artists, and its
genre areas — while real as exemplar clusters — sit on top of each other and explain essentially no
positional variance for non-exemplars**: a non-negative blend of the 3 nearest area centroids
reconstructs a median artist at cosine **0.331**, versus **0.325** for *random unit vectors* pushed
through the same fit. Grounding supervision should not be trained against this space's raw geometry.
Details and the constructive version of that conclusion (what to train against instead) are below.

---

## 1. Anisotropy — there is no cone; the pathology is elsewhere

MEASURED (30K random nonzero rows, v2 dim128):

- Mean pairwise cosine: **0.00007** (std 0.090; p5–p95 = −0.147…+0.148).
- ‖mean unit vector‖: **0.0114** (a narrow cone would give 0.3+).
- Variance share: top PC **1.06%**, top-5 **5.2%**, top-10 **10.3%**.
- Participation ratio (effective dimensionality): **124.1 of 128**.

v1 dim64 is the same shape, slightly more concentrated: top PC 1.93%, participation ratio 63.1/64.

**Implication for training.** No centering or whitening is needed to fix a cone — there isn't one.
Directions are spread almost uniformly over the sphere, which inverts the usual word-embedding
playbook (where anisotropy correction is step one). The catch: near-isotropy at this dimensionality
means *random pairs already sit at cosine ~0 ± 0.09*, so any cosine-threshold supervision signal has
a high noise floor — a "positive" pair at cosine 0.15 is barely 1.7σ above chance. Grounding losses
must be **relative** (ranking / contrastive with in-batch negatives), never absolute-cosine
regression. A phrase pulled to cosine 0.2 of its target area has, by this space's own statistics,
barely moved.

## 2. Norm structure — norm is an anti-signal, and float16 storage is eating the tail

MEASURED (all 1,595,203 nonzero rows, v2):

- Norm percentiles: p1 **0.000064**, p25 **0.00056**, median **0.00128**, p75 **0.00283**, p99 **0.00926**
  — a ~145× spread from p1 to p99.
- **666,459 rows (41.8%) have norm < 10⁻³.**
- Norm vs degree (out+in): Spearman ρ = **−0.23** — norms *shrink* as degree grows. Median norm by
  degree bucket: degree 2 → 0.00183; 3–4 → 0.00162; 10–49 → 0.00108; 50–499 → 0.00066; ≥500 → 0.00042.
  (Normalised-adjacency spectral geometry: hub rows are averages of many directions and contract.)

**Implications.**
1. **Never use the raw vector (or its norm) as a training target.** Any loss computed in unnormalised
   space is dominated by the norm gradient, which here encodes (inversely) degree, not meaning.
   Grounding must be trained on **unit-normalised directions only**.
2. **float16 is lossy exactly where most artists live.** Median row norm 0.0013 means median
   components ~10⁻⁴, near float16's normal/subnormal boundary (min normal ≈ 6.1×10⁻⁵); the bottom
   few percent of rows have components in the subnormal range where relative precision collapses.
   The saved artifact's low-norm rows are measurably quantisation-degraded. For training, regenerate
   or rescale (store unit-normalised float32, or scale by 10³ before float16) — do not learn from
   the stored tail as-is.

## 3. Hubness — the classic pathology is absent; its opposite is present

MEASURED (1,000 random embedded artists as queries, exact top-10 cosine NN over all 1,595,203
embedded artists, v2 space; 10,000 NN slots):

- **Maximum occurrence count: 2.** No artist appears in more than 2 of the 1,000 top-10 lists.
  The "top hubs" are a many-way tie at 2 among obscure artists (total degrees 2–86) — no famous
  or high-degree artist appears at the top at all.
- Occurrence vs degree: Spearman ρ = **0.011** — NN popularity is uncorrelated with graph degree.
- Share of artists never appearing in any sampled top-10: **99.375%**. The uniform-lottery null
  (10 distinct artists drawn uniformly per list) predicts 99.37%. **The NN occurrence distribution
  is statistically indistinguishable from uniform random selection at this scale.**
- Top-1,000 artists by occurrence hold 10.4% of slots — the mild excess over the ~10.0% that
  near-even spreading implies; there is no concentration worth the name. (The raw skewness of the
  occurrence distribution, 12.7, is an artefact of a distribution that is 99.4% zeros with a thin
  layer of 1s and 2s; it does not indicate hub structure, and is not used as evidence here.)
- Power note: 1,000 queries bound any single artist's true top-10 rate to ≲ 0.5%; a hub swallowing
  even 1% of lists would almost certainly have surfaced. The designed 20,000-query run was cut
  short by this VM's BLAS (≈ 1.2 GFLOPS effective); the bound above is what the completed sample
  supports, and it is sufficient for the conclusion.

Contrast with §7: at the *centroid* level there IS extreme concentration (one area is nearest for
39% of artists). Centroids live in the small cone of "famous-artist directions"; individual artist
vectors do not. Hubness in this space is a property of the area layer, not the artist layer.

**Implication for training.** There are no NN hubs to debias, no frequent offenders to downweight
in negative sampling — because in this space a "nearest neighbour" is close to a lottery ticket.
Hard-negative mining from spectral NN lists would mine noise with extra steps; use random or
area-confusion-based negatives (§4) instead. And any method whose first step is "take the k nearest
artists in spectral space" (label propagation over NN graphs, NN-based smoothing of phrase targets)
inherits the lottery.

## 4. Area separability — areas are real clusters that almost completely overlap

Exemplar resolution: **407 of 471** lexicon exemplar names resolved to an embedded artist by exact
name match (86.4%). The 64 misses are name-form mismatches, not absences — e.g. `Guns N' Roses`,
`Jay-Z`, `Frédéric Chopin`, `Howlin' Wolf`, `"Weird Al" Yankovic`, `Blink-182` — the atlas stores
different surface forms. MEASURED consequence: exact-string resolution silently drops ~1 in 7
defining samples, biased toward exactly the famous exemplars whose names have stylised forms.
**Fix before any training use: resolve exemplars by MBID, not by name string.**

MEASURED (per-area, unit-normalised exemplar vectors, centroid = mean of unit vectors):

- Exemplar tightness is genuine: mean cosine of exemplars to their own centroid, median across areas
  **0.548** (range 0.414–0.795). RMS radius (spread): median **0.837** (range 0.606–0.910).
- But centroid–centroid cosines reach **0.61** (latin↔salsa), 0.59 (jazz↔bebop), 0.59
  (country↔outlaw-country) — the closest centroid pairs are as close to each other (Euclidean ≈ 0.88
  for cos 0.61) as exemplars are to their own centroid (RMS radius ≈ 0.84). **Separation ratio ≈ 1:
  the areas are not separated; they are 119 overlapping smears in one region of the sphere.**
- Leave-one-out nearest-centroid classification of exemplars: **8.6%** accuracy (chance ≈ 0.84%).
  Per-area: median accuracy **0.0**; 94 of 119 areas classify *none* of their held-out exemplars
  correctly; only 11 areas reach ≥ 0.5. The errors are mostly sensible (bebop→jazz, dub→reggae,
  bluegrass→country, classic-rock↔soft-rock both ways) — parent/umbrella areas swallow their
  subgenres, exactly as the centroid cosines predict.
- Tightest areas by exemplar cosine: chicago-blues 0.795, romantic-era 0.786, outlaw-country 0.741,
  bossa-nova 0.711, boom-bap 0.703 — note several rest on n = 2–3 resolved exemplars, so their
  tightness is partly small-sample luck. Most diffuse: progressive-rock 0.414, highlife 0.466,
  indie-pop / art-pop 0.468, post-punk 0.469, doom-metal 0.470.

**Implications for training.**
1. **Do not train grounding with nearest-centroid classification or hard area labels in this space.**
   At 8.6% LOO accuracy the supervision would be ~91% label noise at the granularity of 119 areas.
2. **Train areas as soft targets**: a phrase's target is a *distribution / weighted blend* over areas
   (which is what `groundsIn` already encodes) with a contrastive or KL loss — the geometry supports
   "more like this than that", not "this one".
3. **Umbrella areas are the reliable supervision level.** Parent areas (jazz, country, blues,
   reggae) absorb their children; family-level or umbrella-level targets will have far cleaner
   signal than leaf subgenres. Order the curriculum: families → umbrellas → leaves, and expect leaf
   supervision to stay noisy until a better space exists.
4. Small-n areas (2–3 exemplars) have unstable centroids by construction; their apparent tightness
   must not be read as trainability. Any area used as a training target needs its exemplar set
   completed first (the MBID fix above) and ideally enlarged.

## 5. Profile vs spectral — the two spaces barely share neighbours

MEASURED (top-10 NN overlap, 11 panel artists with saved spectral panels):

- Profile (W²) NN vs spectral-v2 NN: mean overlap **0.64 / 10** (Taylor Swift 0, Slayer 0, Beyoncé 0,
  Metallica 0, Pinkfong 0, Coltrane 0, Snoop 0; ABBA 2, Sean Carroll 1, Clare Perrott 1, Microdoser 3).
- Control: spectral-v1 (dim64) vs spectral-v2 (dim128) — *same method family* — mean overlap only
  **0.7 / 10** on the 10 shared panel queries. The spectral NN lists are not even stable across
  spectral runs: with cosines compressed into a narrow band (§1), top-10 membership is decided by
  near-ties, so the lists are close to arbitrary.

**Implication.** Any grounding evaluation that uses spectral NN lists as ground truth is measuring
noise. Conversely, the profile space's NN structure (which the project's algebra experiments found
musically coherent) shares almost nothing with the spectral lists — evidence the two spaces encode
different relations, and the spectral one is the weaker carrier. **All grounding training and
evaluation should be specified against the profile space** (or its learned successor in the
embeddings-CI pipeline), with spectral kept, at most, as a negative control. A profile-space
embedding matrix needs to be *saved as an artifact* before Lucero training begins — today it exists
only as recomputation.

## 6. Coverage of artists — rows are total; usable signal is not

MEASURED:

- **1,595,203 of 1,595,768 artists (99.96%) have a nonzero v2 vector.** The only zero rows are the
  **565 isolates** (in-degree = out-degree = 0) — exactly the singleton set from the graph census.
- Degree distribution of the embedded set = the graph's: total degree median **6** (out-degree
  median 3), mean 17.4 (out+in), max 6,706 (out+in; Hatsune Miku out-degree 3,353).
- But "has a vector" ≠ "has a usable vector": 41.8% of rows sit below norm 10⁻³ (§2), where float16
  degradation and near-tie cosines concentrate. Effective coverage — artists whose direction is
  estimated from enough graph evidence to be stable — is a degree question, and the degree median
  is 6: half the atlas is embedded from ≤ 6 edges.

**Implication.** Grounding training pairs anchored on low-degree artists inherit their instability.
Weight training pairs by anchor degree (or restrict the supervised anchor set to degree ≥ some
floor, e.g. ≥ 10, and let low-degree artists be reached by propagation rather than direct
supervision). Abstention at inference will concentrate exactly on phrases whose only anchors are
low-degree artists — that is predictable now, not a model failure later.

## 7. Threshold coverage — the cover test saturates and says almost nothing

MEASURED (every embedded artist; distance to nearest area centroid in units of that area's own RMS
radius, min over 119 areas):

- Min-ratio distribution: p1 **1.091**, p25 **1.148**, median **1.166**, p75 **1.182**, p99 **1.213**.
  The entire population lives in a ~10%-wide band.
- Covered within 1.0× spread: **0.058%**. Within 1.25×: **99.9997%**. Within 1.5× and 2×: **100%**.
  Threshold-residue at 2×: **zero artists**.

The test has no dynamic range in this space: because areas are diffuse (RMS radius ≈ 0.84 against a
typical artist–centroid distance ≈ 0.98), *everyone* is just outside 1× and just inside 1.25× of
some area. "Covered / not covered" at any single threshold is an artefact of where the threshold
falls in that narrow band, not a property of the artist. A second symptom: nearest-area assignment
is grotesquely imbalanced — **progressive-rock alone is the nearest area for 625,691 artists
(39.2%)**, then post-punk 70,321, doom-metal 65,024, blues-rock 57,689, while hard-rock gets 14
artists and grindcore 7. Centroids in the densest part of the smear vacuum up the population.

**Implication.** Do not use distance-to-centroid thresholds (in any units) as a coverage gate or an
abstention trigger for grounding. And never derive training labels from nearest-centroid assignment:
two areas would supply ~44% of all labels. The blend test (§8) is the meaningful cover measure.

## 8. Reconstruction coverage — the cover does not hold; the tears are the population

MEASURED (every embedded artist; non-negative least-squares blend of its ≤ 3 nearest centroid
directions, exact subset enumeration; reconstruction cosine between blend and artist vector):

| | median | p25 | p75 | ≥ 0.5 | ≥ 0.7 | ≥ 0.9 |
|---|---|---|---|---|---|---|
| k = 1 (nearest centroid) | 0.210 | 0.186 | 0.237 | 0.07% | 0.001% | 0% |
| k ≤ 3 blend | **0.331** | 0.300 | 0.362 | **0.31%** | 0.008% | 0% |
| null: random unit vectors, k ≤ 3 | **0.325** | — | — | 0.015% | — | — |

- Blending helps in relative terms (0.21 → 0.33) — the user's blend intuition is directionally right —
  but the absolute level is the story: **the 119 areas reconstruct the median artist no better than
  they reconstruct random noise** (0.331 vs 0.325). In energy terms the best 3-area blend captures
  ~11% of a typical artist vector (cos²), versus ~10.6% for noise. The areas carry almost no
  positional information about individual artists *in the spectral space*.
- The exception is the exemplars themselves: median reconstruction **0.599**, 91.2% ≥ 0.5. The areas
  are real *around their defining samples* — the signal exists but does not extend to the population.
  The full "covered" sliver (recon ≥ 0.5) is **4,908 artists (0.31%)**, median degree 24 (vs 6
  population-wide): coverage, such as it is, hugs the famous and the well-connected.
- Blend-vs-threshold comparison: the threshold test's "residue" was empty (§7), so there is no
  threshold-residue population for blends to rescue — instead the blend test inverts the picture:
  at the ≥ 0.5 standard, **99.69% of artists are not reconstructable from areas**, i.e. the
  "true-gap" population is effectively everyone. Edge-blend artists (poorly served by one area,
  well served by a blend) exist only inside the thin band between the k=1 and k≤3 curves
  (share ≥ 0.5 rises 0.07% → 0.31%): real, but a rounding error at population scale.

**Implication.** In this space, "areas as a soft cover" is falsified as a population claim and
confirmed only as a local one (near exemplars). For Lucero this is the single most consequential
measurement in this note: **a grounding model trained to place phrases at area centroids of the
spectral space would be trained toward targets that do not determine artist positions.** The
remedies, in order of leverage: (a) do area geometry in the profile space, where NN structure is
musically real (§5) — the same blend test should be re-run there before any grounding training, and
it is cheap; (b) if any spectral-space grounding is done, supervise with *relative* targets only
(phrase P is closer to area A than area B), which survive monotone distortions of the geometry;
(c) treat exemplar neighbourhoods as the only high-confidence supervision zone in spectral space.

## 9. The residue — diffuse, famous-inclusive, and not candidate new areas

Since the threshold residue is empty (§7), the residue was characterised on the blend test's tail:
artists with reconstruction cosine < 0.25 (the least area-explicable embedded artists).

MEASURED:

- Size: **49,140 artists (3.08% of embedded)**; deep tail (< 0.20): 1,179 (0.07%).
- Degree profile: median total degree **6** — identical to the population median; mean 14.3. The
  tail is *not* a low-degree underclass; it is a uniform slice of the population, and its
  highest-degree members are major artists (per-community top-degree examples include Ringo Starr,
  Vangelis, Jennifer Lopez, Rakim, Staatskapelle Dresden).
- Clustering: the tail distributes across label-propagation communities in proportion to community
  size (top-10 communities hold 29.9% of the tail; within-community tail share 2.6–3.5% ≈ the global
  3.1% everywhere). Mean pairwise cosine within the largest tail communities: **0.0096–0.0171**,
  vs **0.0106** for random tail pairs — **no coherence above baseline**. The tail does not cluster
  into candidate new areas; it is what an isotropic space's reconstruction tail looks like: noise,
  uniformly distributed, including hubs whose spectral vectors are averages of everything (the
  familiar hub-mush, now with a number: hubs are *in* the least-reconstructable tail).

**Implication.** Do not mine the spectral residue for new genre areas — there is no hidden genre
structure in it to find. New-area discovery, if wanted, belongs in the profile space / graph
community structure (where the LP communities themselves are the candidates), not in spectral
reconstruction failure. And expect Lucero's abstention load to be spread across the whole
popularity spectrum rather than concentrated in the obscure tail — in this space, famous artists
are among the hardest to place.

---

## 10. Consolidated advice for grounding training

1. **Space choice dominates every other decision.** Re-run the §8 blend test in profile space
   before training anything. If areas reconstruct artists there (they should, given profile NN
   coherence), ground there. The spectral numbers above are the control condition.
2. **Unit-normalise everything; ignore norms.** Norm is an inverse degree proxy (ρ = −0.23) and a
   float16 hazard at these magnitudes (median 0.0013; 41.8% of rows < 10⁻³).
3. **Relative losses only.** Contrastive/ranking with hard negatives drawn from *neighbouring*
   areas (the confusion pairs of §4: latin↔salsa, jazz↔bebop, country↔outlaw-country are the
   natural hard-negative generators) — not from NN lists, which §3 shows are lottery draws.
   Absolute cosine targets sit inside the noise band (±0.09).
4. **Soft, hierarchical area targets.** `groundsIn`-style weighted blends, curriculum
   family → umbrella → leaf. Hard 119-way classification supervision would be ~91% noise (§4).
5. **Fix the exemplar join (MBID, not name strings)** and enlarge small-n areas before using any
   area as a target; 64/471 exemplars currently drop out silently, biased toward stylised names.
6. **Degree-weight the anchors.** Supervised pairs from low-degree anchors are unstable; propagate
   to them instead. Predict abstention concentration on phrases anchored only by low-degree
   artists — and, per §9, on hub-anchored phrases too.
7. **No threshold gates.** Neither distance-to-centroid (§7) nor reconstruction cosine in spectral
   space separates covered from uncovered in any usable band; abstention must be learned
   (the corpus's abstention class) or based on profile-space margins, not spectral thresholds.
8. **Save a profile-space embedding artifact.** Grounding work is blocked on recompute until the
   W² space exists as a matrix next to these files.

## Method notes

- Hubness: exact brute-force top-10 over all embedded artists for 1,000 sampled queries (self
  excluded; 10,000 slots; the run was designed for 20K queries and cut at 1K — this VM's system
  BLAS benchmarks at ≈ 1.2 GFLOPS, and the completed sample already bounds any artist's top-10
  rate to ≲ 0.5%). Area geometry: centroids from unit-normalised exemplar vectors; LOO = leave-one-out
  centroid, cosine assignment. Coverage ratio: Euclidean distance from unit artist vector to the
  (unnormalised) centroid point, divided by the area's exemplar RMS radius around that point.
  Blend fit: NNLS over the 3 nearest centroid *directions*, solved exactly by enumerating all 7
  non-empty subsets; null = 20K Gaussian random unit vectors through the identical pipeline.
  Profile NN: exact A²-row cosines, candidates = top-400 by (pruned) A⁴ dot product, re-ranked
  exactly. Scripts: `/tmp/measure/*.py`; raw outputs: `/tmp/measure/*.json` (ephemeral — headline
  numbers are all in this note).
