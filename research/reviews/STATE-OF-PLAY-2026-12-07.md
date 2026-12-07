# State of Play — MusicAtlas / Lucero, consolidated 2026-12-07

Consolidation review of the full 2026-12-06 result set: EMBEDDINGS-TRAINING-NOTES,
GEOMETRY-VALIDATION, PERSON-GENRE-TEST1, PAPER-TRAINING-ADVICE, grounding/WORDS,
lucero-corpus (SPLITS + README), lexicon/LEXICON-DESIGN, PERSON-GENRE-HYPOTHESIS,
INTENSIFIER-AND-ACTIONS-NOTES — plus two live verifications against the repo on
`main` run for this review (shipped `scripts/embeddings.py` weights; shipped
`web/arithmetic.js` intensifier comment; `embeddings.yml` defaults).

---

## 0. The one contradiction that changes a decision

**The "shipped embeddings.py carries stale weights" flag is itself stale.**
GEOMETRY-VALIDATION §4 and PAPER-TRAINING-ADVICE §1.2 both warn that the shipped
script still carries the old inherited table (covers 1.0 / memberships 0.7) and
that any workflow artifact would encode it. Verified today via the Contents API
on `main`: `GEOMETRY_WEIGHTS` in `scripts/embeddings.py` **is the doctrine table** —
collaborations 1.0, production 0.8, memberships 0.6, professional 0.4, covers 0.25 —
with the two-graphs doctrine stated in the code comment ("this geometry weights
resemblance… a cover evidences regard, not resemblance") and recorded in the run
manifest. The pre-run blocker "confirm the weights table before firing" is
**cleared**. (What remains true: the *local* `embeddings_v2` artifact was built
with the old weights — that is a property of the local file, not of the shipped
script.)

Runner-up, also decision-relevant: **the compression that was validated is not
the compression the workflow computes** (see §3.2).

---

## 1. What is now VERIFIED (headline numbers)

### Geometry (GEOMETRY-VALIDATION, exact W² profile space, doctrine weights)
- **Compressed top-128 truncated-row profiles are a faithful deployment
  geometry**: RV **0.863**, off-diag Pearson 0.872, NN@10 overlap **7.27/10**
  (median 8) against exact shared-neighbour profiles.
- **Spectral is a true negative control, by direct comparison**: RV **0.183**,
  NN@10 overlap **0.95/10** (median 0) against exact.
- The two "profile" conventions are distinct geometries: neighbour rows (W) vs
  shared-neighbour rows (W²) agree only at RV 0.547 / NN@10 4.87 — W² rows are
  the validated convention.
- **Areas are real in exact space**: within-area cosine **0.210** vs between-area
  **0.045** (4.7×); exemplar→own-centroid median **0.629**; leave-one-out
  nearest-centroid accuracy **32.0%** (chance 0.84%; spectral 8.6%); 50/119 areas
  at ≥50% per-area LOO (spectral: 11).
- **Blend/coverage test in exact space**: reconstruction beats the permuted
  control **≈17.6×** (artists median 0.077 vs control 0.0044; exemplars 0.662).
  Coverage is **evidence-gated**: degree 201+ artists reconstruct at median
  **0.627** (70.6% ≥ 0.5); degree 1–2 at ≈0. The cover holds where evidence
  exists; it is not a population cover.
- **Word→artist retrieval works in exact space**: grounding LOO median rank
  **1,976 of 1.6M** (top 0.12%), recall@50 **12.4%**, recall@200 22.9%
  (spectral: median rank 356,656, recall@50 1.1%). Folk-word anchor-averaging
  baseline: recall@50 18.6% in its candidate universe (≈34× chance) — the blunt
  baseline learned grounding must beat.
- **Deployment constraint**: raw-dot candidate generation is disqualified —
  the inherited top-200 dot-product prefilter missed the held-out exemplar in
  **81.7%** of queries (profile norms grow with degree). Retrieval must be
  norm-aware.

### PERSON × GENRE (PERSON-GENRE-TEST1, no-fit 2×2)
- **Not falsified.** Main test (90,000 degree-stratified pairs, profile-space R):
  pooled superadditivity **S = +0.276 [0.267, 0.286]**.
- **Split-half control is the quotable number**: P measured on one disjoint edge
  half, R computed from the other — **S = +0.362 [0.353, 0.371]**, near-constant
  across degree bands. The P↔R construction overlap is fully severed.
- **Genre-only cell ≈ 0.000** in profile space: shared dominant area alone buys
  no resemblance. People-only is degree-graded; the both-cell exceeds the
  additive prediction everywhere. Membership-restricted P (P_mem): S = +0.307.

### Corpus and words (lucero-corpus, grounding)
- **Corpus v1 built and independently re-verified**: 150,000 train / 15,000 dev
  / 15,000 test + 846 grounding records; holdout re-scan found **0 leaks in
  train, 0 span errors in 180,000 records**, all paraphrase groups
  graph-identical, all minimal pairs differing in exactly one move. Three
  structural holdouts: blues+country concept families (8 concepts), ~8% of
  artist identities + 6 named famous artists, `whatif`/`version` template
  families.
- **Word harvest**: **10,258,016 phrase→anchor records, 665,311 distinct
  phrases**, every record carrying source/license/fence — ship 891,740 ·
  research 9,116,417 · reference 249,859. Track-derived weights stored with
  full components (attribution × popularity × 0.85 sampling) for re-weighting
  without re-harvesting.

### Shipped state (verified live for this review)
- `scripts/embeddings.py` on `main` carries the **doctrine** GEOMETRY_WEIGHTS
  (see §0). The manifest records the weights and their provenance.
- `embeddings.yml` on `main`: Annoy `trees` default **'8'**, `runs-on:
  ubuntu-latest`, Python 3.12 via uv — the round-2 run-safety fixes are in the
  shipped workflow.
- **Actions quota is not a blocker**: public repo + standard runner = free,
  $0 of included minutes. The 90%-used warning is the private-repo (FML) pool.
  Artifact/cache storage footprint remains unquantified (separate meter).
- **Intensifier ordering is literature-supported**: Bass, Cascio & O'Connor
  (1974) Table 4 ordering checks out against the shipped table ("a little bit"
  < "a little"; "somewhat" below "pretty much"; single fixed table
  methodologically sound, N=175).

---

## 2. What is PROVISIONAL or scoped

- **Everything in EMBEDDINGS-TRAINING-NOTES is spectral-only** (its own scope
  warning): blend 0.331 ≈ random control, LOO 8.6%, threshold-coverage
  saturation (everyone in a 1.09–1.21 band), hubness-absent / NN-as-lottery,
  norm-as-anti-signal (ρ = −0.23), float16 tail degradation. These describe the
  spectral artifact. Do not transfer any of them to the profile space; the
  coverage and separability ones are superseded (§3.7).
- **Test 1 is a hybrid-space measurement**: R is exact profile cosine, but G
  (dominant area) was assigned from centroids built in *spectral* space, and
  dominant-area assignment is weak (median artist→own-centroid cosine 0.224).
  Plausibly conservative (a weak G), but a fully profile-native rerun is owed.
  Bootstrap CIs are somewhat optimistic (artists recur across pairs). The
  fitted test — exponents, κ, pool coefficients, the W fork — has not run.
- **Geometry validation is local**: snap2 artifacts, stratified samples (the
  pooled blend median 0.077 is over a degree-stratified sample;
  population-weighted coverage would be far lower), doctrine weights, raw
  on-demand profiles. The production snapshot's published sections do not exist
  yet, so nothing here is a measurement of the production space.
- **The production profile embedding is unmeasured**: `embeddings.py`'s profile
  block is top-128 *eigenvectors* of W² — a different compression from the
  validated top-128 *truncated rows* (§3.2). Also standing: E9 (spectral dim 0
  is the trivial √degree eigenvector, undisclosed in the manifest) and E10 (no
  Ritz convergence measurement).
- **Popularity is absent from workflow-produced signals** (as documented in
  REVIEW2, cited in PAPER-TRAINING-ADVICE §4.2; not re-verified in this
  review): the ListenBrainz rank files land in the installed root after the
  tar the workflow extracts, so `build_signals` records a skip on that path.
  No v1 target may depend on the popularity coordinate.
- **The lexicon ontology is design-only**: LEXICON-DESIGN v1.1 specifies the
  five arithmetic relation kinds (definingSample, hasPhraseForm, groundsIn,
  contrastWith, broader) in the one-ontology registry idiom; they are not yet
  entries in the repo's `relations.json`, and no `concept_areas` index section
  exists. Membership remains embedder-measured, never stored — by design.
- **Intensifier decimals are seeds, not published values**: the exact Bass
  geometric means are *unrecovered* (public TR-61 scan's mean column is
  OCR-destroyed; journal paywalled) — unrecovered, not zero. "A wee bit" /
  "a tiny bit" are not among Bass's 44 items; "slightly" is not in Bass's
  amount list, and Cliff (1959)'s slightly = .538 is an intensity multiplier,
  a different quantity — it must not be cited for the parser's .10.
- **Distribution representation is still undecided** (single centroid vs
  centroid+dispersion vs sparse mixture). GEOMETRY-VALIDATION §2b informs it:
  sparse mixtures are viable for well-evidenced artists; dispersion/degree
  gating for the rest. Undecided, not blocked.
- **Data-quality debts that training inherits**: pipeline P1 (Wikidata seed
  SPARQL unordered + adjacent-only `group_by` → participants silently
  vanish — poison aimed at the people factor), P8 (one placeholder credit
  deletes a whole bulk-door recording), P3 (rank-index reads the repo's
  current priority.json, not the snapshot's frozen copy). All documented,
  none fixed; the consolidated fix wave is awaiting the user's go.

...[truncated 10252 chars]
---

## 3. Contradictions and stale items across documents

1. **DECISION-CHANGING — the stale-weights flag is stale.** Covered in §0:
   GEOMETRY-VALIDATION §4 ("embeddings.py still carries covers 1.0 /
   memberships 0.7") and PAPER-TRAINING-ADVICE §1.2's verification flag
   describe a pre-fix state. On `main` today the doctrine table ships. Any
   pre-run checklist item that says "confirm weights before firing" can be
   struck. (The *local* embeddings_v2 matrix genuinely was built with old
   weights — TEST1 §4.4/§5.4 — so local-artifact numbers keep that caveat;
   the shipped script does not.)
2. **Validated compression ≠ shipped compression.** GEOMETRY-VALIDATION
   validated top-128 *truncated profile rows* (RV 0.863). `embeddings.py`
   computes its profile section as top-128 *eigenvectors* of W²
   (GEOMETRY-VALIDATION §4 states this itself). Firing the workflow therefore
   publishes a representation that has never been measured against exact W².
   "Deployment geometry validated" must not be quoted as covering the first
   run's profile section.
3. **PAPER-TRAINING-ADVICE §3 is stale twice over.** It labels PERSON × GENRE
   "UNTESTED" — superseded by Test 1 (survived; decoupled S = +0.362). And its
   training implication — the interaction "is an architecture constraint to
   settle before the compression waves" — is superseded by the hypothesis
   file's layer-assignment addendum: the hypothesis belongs to the geometry
   layer and does NOT dictate the compiler's architecture (the model consumes
   a frozen geometry; no cross-attention is implied). Advice item #8 ("treat
   the fit as a pre-training experiment" that "decides an architectural
   question") inherits both errors. Anyone working from PAPER-TRAINING-ADVICE
   alone gets the hypothesis's status and its architectural reach wrong.
4. **Hypothesis status line vs geometry validation.** PERSON-GENRE-HYPOTHESIS
   says "the geometry-validation gate still stands"; GEOMETRY-VALIDATION
   completed the same day and declares fitting "now unblocked" (§4). The gate
   that actually remains is the *production-space* rerun, not local geometry
   validation. Minor stale wording, but it misstates what is blocking.
5. **Two unreconciled formulas in one file.** The hypothesis file's Claim
   section gives R ≈ (P × G)² × (κ + a + b + c) with a/b/c = era/place/texture
   (pair attributes); its Working form gives R̂ = (M × G)² × (κ + F/15 + C/35
   + W/80) with F/C/W = feature/cover/word link channels. The pool contents
   differ and the file never says whether these are rivals, successive
   refinements, or one larger pool. The fit cannot start until this is
   reconciled — it changes what gets measured per pair.
6. **Exemplar counts: 407 vs 444.** EMBEDDINGS-TRAINING-NOTES resolved
   **407/471** exemplars by exact name match (against the older snap2
   embedded-artist table); GEOMETRY-VALIDATION and PERSON-GENRE-TEST1 resolved
   **444/471 (94.3%)** against the current snapshot table. GEOMETRY-VALIDATION
   states the reason (older table), so this is explained, not contradictory —
   but the operative figures now are: 444 resolved, **27 missed by name**, and
   (per TEST1) 86 names ambiguous, resolved to the highest-degree bearer.
   MBID-based resolution is still owed under either count.
7. **The spectral coverage verdict is superseded.** EMBEDDINGS-TRAINING-NOTES
   §8's headline — "areas as a soft cover is falsified as a population claim"
   (blend 0.331 vs 0.325 random) — is a spectral-space result. In exact profile
   space the same test returns ≈17.6× control with degree-gated coverage
   (GEOMETRY-VALIDATION §2b). Quoting the spectral blend number as a coverage
   verdict on the operative space would be a decision error; the notes' own
   advice #1 anticipated the rerun, and the rerun reverses the conclusion.
8. **Ablation percentages drift between documents.** Membership removal:
   giant 85.77% → **71.12%** (PAPER-TRAINING-ADVICE §2.2) vs → **71.18%**
   (hypothesis file). Covers removal: **83.66%** vs **83.72%**.
   Collaborations-only: **64.31%** vs **64.37%**. All ≤0.06 pp — rounding /
   snapshot drift — but the documents disagree; quote one source consistently
   (the hypothesis file / dump §13 re-measurement).
9. **Degree statistics that only *look* contradictory.** Median degree 3,
   mean 8.707, max 3,353 (directed/out-degree convention, PAPER-TRAINING-ADVICE
   §2.4) vs median total degree 6, mean 17.4, max 6,706 (out+in,
   EMBEDDINGS-TRAINING-NOTES §6). Reconciled by convention; unlabelled
   quotation invites a false contradiction. Same for centroid cosines:
   TEST1's "median artist→own dominant centroid 0.224" (all artists, spectral
   centroids, argmax assignment) vs GEOMETRY-VALIDATION's exemplar→own-centroid
   0.629 (exemplars only, exact profiles). Different populations; do not
   cross-quote.
10. **Intensifier note's branch framing is stale.** INTENSIFIER-AND-ACTIONS-
    NOTES quotes the comment from `feat/arithmetic-tab` ("consensus medians,
    not inventions"). Verified on `main` today: the comment no longer contains
    that phrase — it now claims ordering-from-consensus, points at the
    quantity lexicon, and notes the 15 frozen anchors. The note's recommended
    reword is substantially in effect post-merge; the one piece still missing
    is an explicit Bass et al. (1974) citation in the comment. The note's core
    finding (decimals unrecovered; ordering verified) stands.
11. **words.jsonl totals: two numbers, one subset relationship.**
    WORDS.md: 10,258,016 records / 665,311 phrases (full harvest).
    GEOMETRY-VALIDATION header: 9,940,373 records / 486,053 phrases — the
    *artist-anchored subset only*, labelled as such there. Reconciled; quote
    with the subset label attached.
12. **The actions note's merge framing is stale.**
    INTENSIFIER-AND-ACTIONS-NOTES §2 concludes "nothing blocks merging PR #1
    and firing the workflow." The PR sequence has since merged; the single
    remaining step in that sequence is firing the workflow itself.

---

## 4. Prioritised queue of next actions

### P0 — decision gates
1. **Fire the Embeddings workflow on `main`.** [needs-user-action]
   Weights verified doctrine today, trees default 8, quota not a blocker,
   45–75 min, $0 of included minutes. This is the single unblock for the
   published sections, the arithmetic tab's Compute, and every
   production-space rerun. (His call — not fired by this review.)
2. **Settle the profile-representation question before treating run output as
   the validated geometry.** [can-do-now-here: the measurement ·
   needs-user-action: any script change]
   Measure `embeddings.py`'s eigenvector-of-W² profile against exact W² with
   the same RV/NN protocol used for truncated rows — runnable locally now.
   If it fails to preserve the kernel, switching the script to the validated
   truncated-row construction is a repo change and the user's call.
3. **Run the fitted PERSON × GENRE test with profile-native G.**
   [can-do-now-here]
   The protocol's step 4 (freed exponents, additive rival on held-out pairs,
   W-pathway fork, residual diagnostics) on local exact profiles, with area
   centroids computed from exact profile exemplar rows instead of spectral
   vectors — removing Test 1's hybrid-G caveat and pricing the exponents.
   Requires §3.5's formula reconciliation first (which pool is being fit).

### P1 — data and document hygiene
4. **Resolve exemplars by MBID.** [can-do-now-here]
   27 exemplars currently dropped by name matching, 86 resolved by a
   fame-weighted tiebreak. Every area measurement downstream inherits this.
5. **Reconcile the hypothesis file and refresh the stale statuses.**
   [can-do-now-here]
   One pool or two (§3.5); hypothesis status line (§3.4); PAPER-TRAINING-
   ADVICE §3 UNTESTED label and architecture implication (§3.3). Cheap, and
   prevents the next reader from acting on superseded claims.
6. **Save a local profile-space embedding artifact.** [can-do-now-here]
   A truncated-row profile matrix beside the spectral files, so grounding
   work stops recomputing on demand (both measurement studies flag this).
7. **Add the Bass et al. (1974) citation to the arithmetic.js comment.**
   [needs-user-action]
   The only remaining piece of the intensifier fix; comment-only, no value
   changes. (The reword itself is already in effect on `main` — §3.10.)

### P2 — campaigns and heavier lifts
8. **Lucero compression waves (IDIOTO) against corpus v1.**
   [needs-VPS]
   Compilation, magnitude/polarity, paraphrase consistency, and vocabulary
   compression can start against provisional geometry per the layer split;
   final musical grounding waits on verified production sections (item 1).
9. **Consolidated pipeline fix wave (P1 first) + corpus rebuild.**
   [needs-user-action]
   P1's sort-before-group is one word, but the wave (P1–P10, C-fixes,
   refactor) is a prepared repo change awaiting the user's go; the rebuild
   after it changes seed-fact participant lists, so it should land before
   any training data is derived from seed facts.
10. **AcousticBrainz full-dump harvest.** [needs-VPS]
    ~60M additional CC0 ship-fence records by the recipe in WORDS.md
    (30-part archive.org dump, same join/weighting as the sample build).
11. **Frozen-words lexical-coherence evaluation harness.**
    [can-do-now-here]
    The experiment ladder's step-2 instrument: score any refined geometry on
    synonym proximity / neighbourhood coherence / unrelated-concept
    separation using frozen word→exemplar associations, excluding words
    anchored only via exemplar artists for strictness.
