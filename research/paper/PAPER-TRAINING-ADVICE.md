# Training advice for Lucero, mined from the MusicAtlas paper & design records

*Compiled 2026-12-06 from: the paper merged brief (`~/workspace/musicatlas-paper/MERGED-BRIEF.md`),
the PERSON × GENRE hypothesis (`~/workspace/musicatlas-paper/PERSON-GENRE-HYPOTHESIS.md`),
the context dump §§13–16 (`MusicAtlas-Context-Dump.md`), the round-2 reviews
(`REVIEW2-EMBEDDINGS.md`, `REVIEW2-CLIENT.md`, `REVIEW2-PIPELINE.md`), `REFACTOR.md`,
and the lexicon design (`lexicon/LEXICON-DESIGN.md`). Every item names its source.
Status labels follow the project's discipline: MEASURED / SAMPLED / UNTESTED / doctrine.*

---

## 1. Settled doctrines training MUST respect

### 1.1 Two graphs, two jobs — never train resemblance on provenance weights
The connection graph answers *provenance* (covers are gold-standard evidence there);
the arithmetic geometry answers *position/resemblance* (features/co-presence dominate;
**"a cover evidences regard, not resemblance"**). Any training signal, target, or
evaluation derived from graph structure must state which graph it belongs to. Mixing
them — e.g. treating cover edges as resemblance evidence at full weight — violates the
doctrine the whole arithmetic layer is built on.
*(Source: dump §16 "TWO-GRAPHS DOCTRINE"; PERSON-GENRE-HYPOTHESIS.md, "Related standing results".)*

### 1.2 Geometry weights are their own table — not the ranker's
The embedding adjacency uses **GEOMETRY_WEIGHTS: collaborations 1.0, production 0.8,
memberships 0.6, professional 0.4, covers 0.25** — deliberately different from the
ranker/path weights (where covers score 0 and memberships lead). Training targets
computed from the space inherit these weights; do not "correct" them toward the
ranker's order.
*(Source: dump §16 — embeddings.py originally inherited the ranker's weights (covers 1.0),
"flagged for its own geometry weight table"; settled geometry table as recorded in the
2026-12-06 embeddings work.)*
**⚠ Verification flag:** `REVIEW2-EMBEDDINGS.md`'s "verified clean" section confirms the
builder's bit conventions against the OLD inherited order (collaborations 1.0, **covers
1.0**, production 0.8, **memberships 0.7**, professional 0.4). That review predates the
geometry-weights change. Before the first embeddings run, confirm by reading the shipped
`embeddings.py` that the geometry table (covers 0.25, memberships 0.6) is what actually
executes — the corpus, the evaluator, and any distilled targets all assume the new geometry.
*(Source: REVIEW2-EMBEDDINGS.md, "Verified clean — Category bit convention", vs dump §16.)*

### 1.3 Signals side-vector: exactly 10% of profile norm, semantic signals only
The signals block (category mix, role mix, type facets, popularity, script bit) is
scaled so its mean norm is **exactly 0.10× the profile norm by construction** (live
profile rows are L2-normalised to mean norm 1.0; the self-check band 0.09–0.11 cannot
flake). Signals are *semantic* observations about the artist, never structural/meta
features: **coreness and log-degree were explicitly rejected** as side-vector inputs.
A grounding/compiler model consuming the joint vector must respect the same ratio —
if it re-derives features, structural hub/geometry statistics stay out.
*(Source: REVIEW2-EMBEDDINGS.md, "Verified clean — The 10% signals scaling is exact";
dump §16 design outcomes on semantic signals.)*

### 1.4 Era and country are excluded — for data reasons, not taste
- **Era:** only **24.7% of 665,920 memberships carry any date** (164,661 dated), so an
  era feature would be ~75% missing and the missingness is not random. Era enters the
  PERSON × GENRE model only as pool term *a*, computed where dates exist.
- **Country/area:** not present in the current index at all — it needs an importer
  change (people.py could emit area alongside type). Until that lands, no training
  feature may pretend to encode nationality/region.
*(Source: MERGED-BRIEF.md, disconnection Mode F; dump §13/§16; PERSON-GENRE-HYPOTHESIS.md pool terms.)*

### 1.5 The featured split is NOT implementable from current projection inputs
The ranker/geometry preference "featured-role collaborations highest" cannot be
realised from the topology projection: it retains exactly **one witness per
(pair, category)** and carries **no roles**; roles exist in the fact section but there
is no join key, and per-pair role attribution is collapsed at projection time.
Training must therefore not use featured-vs-plain collaboration distinctions as
labels or features until a producer-side fix ships (a categories bit or a parallel
role mask in the projection). Any dataset field claiming per-pair roles is fiction.
*(Source: dump §16; REVIEW2-PIPELINE.md P9 — topology.py's dict comprehension silently
collapses duplicate same-category witnesses, so even the surviving witness choice is
an unasserted invariant of the exporter.)*

### 1.6 No genre classifier, no direction classifier, no artist-vs-descriptive distinction
The unified-space spec is canonical: artists, songs, genres, words and phrases are all
points or distributions in ONE space; every operation is **A′ = A + α(B − A)** with α
the signed *displacement coefficient* (never "velocity"). Training splits into exactly
two problems — **semantic grounding** (where words/phrases live; synonyms occupy
similar regions, not identical points) and **semantic compilation** (operand
relationships + signed α). A model head that classifies genre, classifies direction
type, or branches on artist-vs-word operand type contradicts the spec.
*(Source: dump §16, "UNIFIED SEMANTIC SPACE — FORMAL SPEC".)*

### 1.7 Membership is measured, never stored; areas are samples, never vectors
The lexicon stores **defining samples** (exemplar artists) and phrase forms; centroids
and spreads are *computed at index-build time* and never stored in the ontology, and
there is **no stored artist→concept membership** for the 1.6M artists — membership is
the embedder's measurement of a profile vector against an area's centroid/spread.
Grounding training targets must be built the same way: derive an artist's area
memberships from the current snapshot's geometry, never from an imported assignment
table. `groundsIn` is one-to-many and weighted — **polysemy is first-class**; a phrase
blends its areas by weight, and selection is deferred to retrieval, never a silent
top-1 grab.
*(Source: LEXICON-DESIGN.md §1, §2.1 kinds 1–3, §4.)*

### 1.8 Licensing is a training-data boundary, not a publishing detail
Per-entity assignments from NC/NC-SA sources (MusicBrainz tag/genre *assignments*,
AcousticBrainz genre dataset, MTG-Jamendo assignments, tagtraum/MSD, EveryNoise) may
be used for **evaluation and design reference only — nothing trained or derived from
them ships**. The MB genre *vocabulary* (CC0), Discogs vocabulary (CC0), Wikidata
(CC0), and FMA hierarchy (CC BY, attributed) are ingestible. Grounding data provenance
must be recorded per source so a contaminated run can be identified and discarded.
*(Source: LEXICON-DESIGN.md §4.)*

### 1.9 Fuzzy signals order and highlight — they never create relationships
Title-echo/simhash and other fuzzy/metadata signals may influence **embedding
geometry and ranking only**. They never create, remove, or alter a graph relationship.
Artist-**name similarity is cancelled outright** (not merely down-weighted): the
"duplicates" that motivated it were person/entity name-overlap splits. Duplicates are
**not merged** — the fix is typing (person/act facets), and membership attaches to the
named entity.
*(Source: dump §16, title-echo and duplicates settlements.)*

---

## 2. Measured facts that should shape training data and evaluation

### 2.1 Same-name census: namesakes are strangers (MEASURED, 2026-12-05)
**192,108 artists (12%) share a name** with another artist ("Indigo" ×86). Of
614,161 same-normalised-name pairs, **97.4% share zero neighbours**; pairs that are
both membership-linked AND have neighbourhood Jaccard ≥ 0.3 are **0.028% (~170)**.
Consequences for training: (a) name match is near-zero evidence of identity — the
compiler's entity resolution must lean on neighbourhood/context, and gold labels
built by name-joining are suspect by default; (b) same-name/different-artist pairs
are a rich, *real* hard-negative source; (c) the pigeon's own Taylor Swift seed
first landed on a degree-2 namesake vs the real degree-794 node — expect this
failure mode in evaluation and score it explicitly.
*(Source: dump §5.8/§13 addenda and the 2026-12-05 same-name census; dump §16 typing settlement.)*

### 2.2 Memberships are the connectivity glue (MEASURED, both snapshots)
Removing memberships collapses the giant component **85.77% → 71.12%**; removing
covers barely moves it (→ 83.66%); collaborations-only leaves 64.31%. Memberships
are only **8.8% of directed edges** (1,227,380 of 13,884,578) while collaborations
are 74.5% — **edge share and structural importance are nearly inverted**. Training
data sampled proportional to edge counts will under-represent the load-bearing
relation by an order of magnitude; sample by structural role, not by frequency.
*(Source: dump §13.1 ablation census, §14.6 category composition.)*

### 2.3 Distances: mean 6.30, and distance is a function of the source's degree (SAMPLED)
84 degree-stratified sources: **pooled mean distance 6.30, median 6, D90 8, D99 11**;
per-source means run 5.00 (high-degree) to 9.35 (low-degree). The configuration-model
null predicts ~3.2 — the real graph's paths are ~2× the tree null because clustering
spends edges locally. For training: path-length or neighbourhood-overlap targets
must be stratified by degree decile, or hub pairs (short distances, dense overlap)
will dominate the loss and the model will learn "everything is close."
*(Source: dump §14.4, §14.5.)*

### 2.4 Hub structure is extreme and heterogeneous (MEASURED)
Median degree **3**, mean 8.707, max **3,353 (Hatsune Miku** — a voicebank/platform
node: 2,846 collab + 372 covers + 131 production + 4 membership). The 74-core holds
662 artists and reads as a *session/jazz professional class*, not pop stars.
Category mixes at similar degree can be opposite profiles: John Coltrane 2,413 =
**87% covers** (a canon index, not a cover artist) vs Snoop Dogg 2,099 = mostly
collaborations + production, 3 covers. Degree alone is a meaningless training
feature; category mix is the informative one (and is already a signals component).
Rich club: 57 nodes with degree >1000 at density 0.382; assortativity +0.153.
*(Source: dump §14.2, §14.7, §14.8; §4 hub taxonomy.)*

### 2.5 Representation verdicts from the embedding experiments (EXPLORATORY but consistent)
- **Profile (W² shared-neighbour) algebra works; dense spectral algebra is mush.**
  Slayer − Metallica + ABBA → ABBA's inner circle in profile space; the 64-dim
  spectral embedding under the same algebra returns noise. Train and evaluate the
  compiler against the **profile** representation.
- **Spectral nearest neighbours: leaves good, hubs mush** (Taylor Swift's spectral
  NNs are non-entities; Sean Carroll → Rovelli/Wallace is genuinely good). Any
  NN-based evaluation must report hub and leaf performance separately.
- **Label-propagation communities (249,471) recover real worlds** (session/jazz/pop
  216,400; hip-hop/R&B 118,899; classical 65,585) — usable as weak area/co-membership
  supervision. **K-means k=128 on the spectral embedding is incoherent — do not use**
  as labels for anything.
- **Blends are dominated by the denser side** and return inner circles, not fusions;
  degree-2 profiles (Pinkfong) under arithmetic are pure noise. The compiler's
  training set needs low-mass-operand cases labelled as such (abstain/degrade),
  not silently noisy targets.
*(Source: dump §15.1–15.3.)*

### 2.6 The periphery is real data, not noise (MEASURED)
565 singleton components now exist (degree-0 placeholders retained as isolates);
47,615 two-artist islands; diameter lower bound **38** (Clare Perrott ↔ Microdoser,
same pair across snapshots, tail rerouted). The generic-credit exclusion stranded
~914 artists out of the giant. Training corpora drawn only from the giant component
silently delete the population where grounding is hardest and most needed.
*(Source: dump §13.1–13.3, §14.9.)*

### 2.7 Temporal validity is three-valued (MEASURED share, UNTESTED census)
With only 24.7% of memberships dated, most membership-mediated relationships are
temporally *unknown*, not valid: the graph does not assert contemporaneity.
Compilation training must not present membership-derived facts as time-consistent
(e.g. do not generate "X with Y in the 90s" style supervision from undated
memberships), and era-conditioned examples may only be built from the dated subset.
*(Source: MERGED-BRIEF.md Mode F; dump §5 open question 10, §14.11.)*

---

## 3. PERSON × GENRE — the training-relevant hypothesis

**Claim (UNTESTED, formulated 2026-12-06):** resemblance decomposes as
**R ≈ (P × G)² × (κ + a + b + c)** — people-overlap × genre-overlap, squared, times a
pooled correction (era/place/texture) with floor κ. Neither factor signifies alone:
shared people across genres is session-musician noise; shared genre without shared
people is label coincidence. The pool can only amplify, never create (P or G = 0 ⇒
R = 0). Falsification is pre-registered: the 2×2 both-cell must beat the *sum* of the
single-factor cells; the additive rival must lose on held-out pairs; pool terms
fitting large with κ ≈ 0 kills the doctrine.
*(Source: PERSON-GENRE-HYPOTHESIS.md, full text.)*

**Attention refinement (user, 2026-12-06, post-dates the hypothesis file):** the ×
may be *attention* between person/member links and genre — i.e. a shared person
counts toward a pair's resemblance **in proportion to that person's affinity to the
genre area in question**, not at a flat weight. The session player who appears in
every genre contributes ~nothing per genre; the person whose work concentrates in
one area is strong evidence for pairs in that area.

**Training implications, either way:**
- If the interaction is real, a grounding/compiler model with **separate additive
  people and genre channels is structurally wrong** — the architecture needs a
  multiplicative (or attention) coupling between the personnel pathway and the
  area pathway. This is an architecture constraint to settle *before* the
  compression waves, not a hyperparameter.
- The hypothesis's own fitting protocol doubles as an evaluation harness: sample
  pairs stratified (including zero-overlap pairs), measure R/P/G/a/b/c from the
  snapshot, run the 2×2, then the log-form fit with **freed exponents** (the 2s are
  the hypothesis, not a constraint). Run it before training locks the inductive
  bias; every falsification outcome is itself usable (it tells you which bias to
  build in instead).
- Residuals are a data product: pairs with measured R ≫ prediction are candidate
  missing-factor cases (or the atlas's most interesting pairs); R ≪ prediction
  flags suspected space/area errors — both are high-value evaluation slices.
*(Source: PERSON-GENRE-HYPOTHESIS.md, fitting protocol + falsification sections.)*

---

## 4. Open measurements and risks that training depends on

### 4.1 The embeddings workflow has NEVER been run — the space itself is unverified
`scripts/embeddings.py` + `.github/workflows/embeddings.yml` were reviewed by reading
only; the first execution is a 45–75 min CI job. Everything downstream (corpus
targets, area centroids, NN packs, the arithmetic tab's Compute) assumes sections
that do not yet exist in published form. Round-2 review fixes E1–E8 (Annoy trees
default, cache-key busting, float64 Gram + jitter escalation, categories from the
snapshot manifest, Ritz assert demoted, manifest-after-check, vacuous-check guard,
Python 3.12 pin) must be confirmed present in the shipped code before the run whose
outputs become training ground truth.
*(Source: REVIEW2-EMBEDDINGS.md, scope note + E1–E8.)*

### 4.2 Popularity is skipped in the real workflow (known, recorded — but plan around it)
The ListenBrainz rank files are generated into the *installed* root at deploy time,
after the tar the embeddings workflow extracts — so `build_signals` records a
popularity **skip** on the workflow path even though the code implements it. The
published signals vector will therefore lack the popularity coordinate the design
approved. Training must either (a) treat popularity as absent in v1 targets, or
(b) join it post-hoc from the installed root's rank section — and must not train
against a manifest that claims a popularity signal the vectors don't contain.
*(Source: REVIEW2-EMBEDDINGS.md, "Verified clean — Signals contracts".)*

### 4.3 E9 — spectral dimension 0 is the trivial eigenvector (≈ √degree)
Column 0 of the shipped `embedding` section is essentially √degree — exactly the
kind of structural meta-feature §1.3 excludes from signals — and nothing in the
manifest discloses it. Neighbours are unaffected (they come from the profile
embedding), but **any consumer doing cosine NN or arithmetic over the spectral
`embedding` section gets degree-dominated results with no warning**. Training must
use the profile embedding as the operative space, and if the spectral section is
used at all, drop or disclose dim 0.
*(Source: REVIEW2-EMBEDDINGS.md E9.)*

### 4.4 E10 — no convergence measurement on the spectral solve
ITERATIONS=3 is taken on faith; no Ritz residuals are logged and the manifest
presents Ritz values as "eigenvalues" without an approximation caveat. Until the
first run reports residuals, treat the spectral section's tail dimensions as
unmeasured quality — another reason the profile space is the training substrate.
*(Source: REVIEW2-EMBEDDINGS.md E10.)*

### 4.5 P1 — Wikidata seed facts silently lose participants (data-quality, proven mechanism)
The seed SPARQL has no ORDER BY and jq `group_by` only groups *adjacent* rows, so a
track's rows can split into multiple facts with the same ID; dedupe keeps one
arbitrary subset and the remaining performers/producers **silently vanish** from
the corpus. Any training data derived from seed (Wikidata-door) facts inherits
randomly thinned participant lists — particularly poisonous for PERSON × GENRE
work, where the missing data is precisely people. Fix (sort before grouping) is
one word; until it lands and the corpus is rebuilt, treat seed-fact participant
lists as lower bounds.
*(Source: REVIEW2-PIPELINE.md P1.)*

### 4.6 P8 — one placeholder credit poisons a whole recording fact in the bulk door
A recording credited to a real artist **and** any generic/placeholder credit loses
*all* its edges through the bulk door (the `None` participant rejects the whole
fact). This preferentially removes compilation/session recordings — exactly the
recordings richest in cross-artist people links. Grounding corpora built from
bulk-door facts are biased against session/compilation vocabulary.
*(Source: REVIEW2-PIPELINE.md P8.)*

### 4.7 P3 + REFACTOR P2 — ranking/popularity provenance can silently shift
`rank-index.py` reads the repo's *current* `corpus/priority.json` at install time,
not the frozen copy the index was built from — a code-only redeploy silently
re-ranks against a different chart snapshot, and the unranked sentinel (1,000,000)
is a magic literal duplicated across Python and JS. If popularity enters training
(as prior, feature, or sampling weight), pin it to the snapshot's frozen priority
file and record which one was used; a mid-campaign refresh changes the target
distribution without changing any code.
*(Source: REVIEW2-PIPELINE.md P3; REFACTOR.md P2.)*

### 4.8 P5 — people.py joins two dumps by unstable row IDs with no provenance check
Stage-SQLite relationships can be joined to a *different* dump's tar link table
(dates/ended flags) with no version check; the scripted flow is safe, the
interface is not. Any timeline/era data used in training should carry its dump
version, or era labels may be silently attached to the wrong relationships.
*(Source: REVIEW2-PIPELINE.md P5.)*

### 4.9 P2/P4/P6/P7/P10 — pipeline integrity items with training blast radius
- **P2:** sections are rebuilt in place (packs deleted before the manifest is
  rewritten) and `publish-range.sh` tars the directory uncritically — a partial
  build can ship as an all-green release. Training snapshots must be taken from
  *verified* releases, and the manifest-vs-files inventory check proposed there
  is a precondition for trusting any published section as ground truth.
- **P4:** the OWL export asserts one snapshot's magic counts (815,274 /
  2,359,441) and release notes hardcode others — counts quoted from OWL
  artifacts may be stale-by-construction on any future snapshot.
- **P6:** install can advertise files it never wrote (manifest pointers set
  outside the existence branch) — a section can 404 in production while
  "existing" in the manifest; verify section payloads, not manifest entries.
- **P7:** the tested site and the deployed site are assembled from two drifting
  hand-maintained asset lists — browser-test green does not certify the deployed
  file set (matters when the arithmetic tab's published-state behaviour is the
  evaluation surface).
- **P10:** the OWL release's "self-contained" header depends on a silent-no-op
  string replace — a published graph may still import from the network,
  contradicting its own selling point.
*(Source: REVIEW2-PIPELINE.md P2, P4, P6, P7, P10.)*

### 4.10 C4/C9 — the client's name handling will contaminate interactive evaluation
- **C4:** `picked()` silently takes the top-ranked artist on an exact same-name
  lookup, bypassing `resolve()`'s ambiguity guard (one-line fix: require
  `exact.matches === 1`). Any human-in-the-loop or UI-driven evaluation of the
  compiler will silently score the wrong entity for same-name inputs until fixed.
- **C9:** search grouping uses unfolded `rawNorm` while matching uses dash-v1
  folding, so dash-variant names (the Yo-Yo Ma U+2010 class) appear as duplicate
  suggestion groups — the UI recreates the "are these duplicates?" confusion one
  layer up. Evaluation harnesses driving the real UI inherit both behaviours.
*(Source: REVIEW2-CLIENT.md C4, C9; §1 B2/H3 partial-fix verdicts are also relevant —
the honest "disconnected" message is unreachable in the default UI because
covers-off-by-default always trips the filter-blame branch, so UI-reported
"no path" outcomes are not usable as disconnection labels.)*

### 4.11 Paper-side open measurements the brief still owes (UNTESTED)
Bootstrap p-value for the degree tail fit (α = 2.566, xmin = 50, KS = 0.026 —
wording discipline: "best described by a power law among standard candidates",
never "scale-free"); degree-preserving rewiring null (the ~3.2 branching estimate
is APPROXIMATE, not a simulation); fact-aware clustering (raw local 0.493 vs
transitivity 0.101 — the gap is a clique-projection artefact until the
incidence-based number exists); sampled Brandes betweenness (the BFS-tree proxy
in §14.10 is explicitly unstable — **do not train or evaluate on it**); the
"Strict, Silent, and Beheaded" joint stress scenario; the Mode F temporal
validity census.
*(Source: dump §14.1, §14.3, §14.4, §14.10, §14.11; MERGED-BRIEF.md, "What must be MEASURED".)*

### 4.12 REFACTOR items that change training-relevant contracts
- **P3 (REFACTOR):** category mask constants (31, covers bit 8) are magic literals
  in five places across Go and JS; deriving them from `categories.json` is the
  structural fix. Until then, any new category or bit change risks runtimes
  disagreeing about the mask — a silent train/serve skew for category-conditioned
  data.
- **P12 (REFACTOR):** three different text normalisers (policy key, index norm,
  search fold) differ *accidentally* (incl. a ß/ς casefold-vs-lower divergence
  mirrored in JS). Grounding data tokenised/normalised by one folder and served
  by another will mismatch on exactly the hard names; the proposed `textnorm.py`
  with named contracts + shared test vectors is the fix to land before corpus
  generation is treated as final.
- **P14 (REFACTOR):** the fact-ID grammar is parsed independently in Go and
  Python with no shared spec — a new ID shape is *silently* unhandled by both
  RDF exporters. Fact-type-conditioned training data extracted via the OWL/RDF
  path can lose whole fact classes without an error.
*(Source: REFACTOR.md P3, P12, P14.)*

---

## 5. Direct advice the documents imply for the training runs

1. **Hold out structure, not rows.** The corpus discipline already settled —
   entire synonym families, artist identities, and template families held out —
   is reinforced by every measurement above: with 97.4% of namesakes sharing no
   neighbours and LP communities recovering real worlds, row-level random splits
   leak identity and community. Add *community* (LP label) to the holdout axes:
   a model that has seen 216k of the session/jazz world has not generalised to it.
   *(Sources: §2.1, §2.5; corpus SPLITS discipline as recorded in the Lucero campaign.)*
2. **Abstention is a scored behaviour, not a failure mode.** The client/parser
   contract already embodies it (unresolvable spans underlined, never silently
   mapped to the nearest area — LEXICON-DESIGN.md §5; C4's ambiguity guard).
   Training data must include the negative classes (unknown anchor, invented
   direction, garbled input) with labelled failing spans, and evaluation must
   reward a calibrated refusal over a confident wrong placement — especially for
   low-mass operands (§2.5: degree-2 profile arithmetic is noise).
3. **Calibrate magnitudes against the literature, not intuition.** The quantity
   lexicon's values are anchored to the published verbal-quantifier consensus
   with the original 15 values frozen as anchors — keep that provenance in the
   training targets, and keep the dialect trap in view ("quite" is a downtoner
   in BrE, an intensifier in AmE; the lexicon excludes the family for exactly
   this reason). α targets sampled from any other distribution silently retrain
   the dosage semantics.
   *(Source: dump §16 NL-surface settlement; quantity lexicon design.)*
4. **Stratify everything by degree.** Distances, NN quality, algebra quality, and
   hub behaviour all flip between leaves and hubs (§§2.3–2.5). Report every
   training metric split by degree decile (and by hub/leaf at minimum); a single
   pooled number will look good precisely because hubs are easy to place and
   leaves are most of the graph (median degree 3).
5. **Freeze the substrate before fitting to it.** Training targets derive from a
   specific snapshot + a specific embeddings run. Given §4.1 (never run), §4.7
   (popularity provenance), and P2 (partial builds can ship), the run protocol
   should be: embeddings workflow runs → sections verified against the manifest
   (payloads, not entries) → geometry-weights table confirmed in the executed
   code (§1.2 flag) → *then* corpus targets computed and frozen with the snapshot
   ID recorded. Retraining against a silently re-ranked or re-weighted substrate
   invalidates comparisons between waves.
6. **Use the paper's own status discipline on training claims.** The brief's rule
   — no PREDICTED value in results prose; diameter BOUNDED unless the bounds
   close; "best described by a power law among standard candidates" — applies
   verbatim to model claims: report MRR/fidelity numbers with their measurement
   basis (which snapshot, which representation, hub/leaf split), and never let
   an exploratory number (§15's algebra panels, §14.10's betweenness proxy)
   graduate into a training target.
   *(Source: MERGED-BRIEF.md, status-label agreements.)*
7. **Exploit the two-graphs split in evaluation design.** Score the compiler on
   resemblance tasks against the *geometry* (profile-space neighbours, area
   membership) and on provenance tasks against the *connection graph* (evidence
   chains) — separately. A single blended score would let cover-heavy provenance
   success mask resemblance failure, which is the exact confusion the doctrine
   exists to prevent.
   *(Source: §1.1; dump §16.)*
8. **Treat the PERSON × GENRE fit as a pre-training experiment.** It is cheap
   (pair sampling over the existing snapshot), pre-registered, and its outcome
   decides an architectural question (additive channels vs multiplicative/
   attention coupling) that the compression waves will otherwise bake in
   untested. Its residual pairs are also a ready-made hard-evaluation slice.
   *(Source: §3.)*
