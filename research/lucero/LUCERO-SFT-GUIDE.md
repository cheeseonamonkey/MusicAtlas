# Lucero — Initial Training / SFT Guide (Campaign 1)

*Written 2026-12-07. Executable today on the VPS against corpus v1.
Companion sources: `lucero-corpus/README.md` + `SPLITS.md` + `stats.json`,
`PAPER-TRAINING-ADVICE.md`, `lexicon/LEXICON-DESIGN.md` + `genres.json`,
`grounding/WORDS.md` + `EXPANSIONS.md` + `WORDNET.md`,
`quantity-lexicon.json`, `STATE-OF-PLAY-2026-12-07.md`.
Where this guide and an older source disagree, this guide follows the
settled decisions recorded in the state-of-play review (see §8).*

---

## 0. What this campaign is — and is not

**Lucero** is the compressed semantic compiler for MusicAtlas arithmetic:
it turns a sentence ("The Killers but more funky, less like The Smiths")
into a sequence of moves in the unified semantic space,

```
A′ = A + α · (B − A)        α = signed displacement coefficient
```

where the base and every target are carried as **indexed placeholders**
(the compiler resolves *which span plays which role* and *how far to
move*; grounding/selection of the actual referent happens after the fact,
by retrieval — never inside the compiler).

**Campaign 1 (this guide) covers the START-NOW scope only:**

1. **Placeholder-based compilation** — sentence → move sequence over
   placeholder operands (structure, targets-as-spans, blend weights).
2. **Magnitude / polarity regression** — signed α per move, unrestricted
   in range (overshoot α ∈ [1.1, 1.8] and negative overshoot to −1.8 are
   in the data and in scope).
3. **Synonym / paraphrase consistency** — paraphrases map to identical
   graphs; near-synonyms land near, never coincident.
4. **Vocabulary compression** — the actual research question: how far can
   the starting model's vocabulary be compressed toward **~700K deployed
   parameters (including heads)** before compilation fidelity breaks?

**Explicitly FENCED in this campaign:**

- **Final musical grounding** — placing words/artists in the *production*
  profile geometry — waits until the Embeddings workflow publishes the
  verified sparse sections and the substrate is frozen (snapshot ID +
  sections verified). Grounding-flavoured losses in this campaign operate
  over a **learned concept-id embedding table** (123 concepts), not over
  profile-space coordinates. Anything that touches the provisional local
  geometry is **exploratory only** and must be labelled as such in every
  result table.
- **PERSON × GENRE as architecture.** The hypothesis lives in the
  *geometry* layer (Tests 1–5: the interaction survives only as a soft
  low-G gating; the cliff and the squared form were construction
  artefacts). The compiler consumes a frozen geometry through a narrow
  interface. **No cross-attention, no multiplicative people×genre coupling
  inside Lucero.** (This supersedes PAPER-TRAINING-ADVICE §3 — see §8.)
- **Hadamard / area-intersection** (`A * B`) — framed as area
  intersection, excluded from corpus v1 move sequences, out of scope.
- **Featured-vs-plain collaboration distinctions** — not implementable
  from the projection (no per-pair roles survive); no label or feature
  may claim them (PAPER-TRAINING-ADVICE §1.5).
- **Era and country features** — era is 75% missing (non-randomly);
  country is not in the index at all (§1.4 of the advice). Neither may be
  a feature, a target, or a sampling axis in this campaign.

**The arms** (IDIOTO is the comparative fidelity instrument, not an
optimiser — Lucero owns the configs, IDIOTO compares them):

| Arm | What it is | Deployed params |
|---|---|---|
| **Control** | Uncompressed Potion Base 2M + heads | ~1.89M + heads (as published; verify at load, §3.1) |
| **A** | ~700K, **conventional** vocabulary compression (prune/retie the token table, full width kept) | ≤ 700K incl. heads |
| **B** | ~700K, **stacked sparse/dense hashed** vocabulary (protected exact tokens + dense semantics + sparse expansion + character hashing) | ≤ 700K incl. heads |
| **Reference** | The existing 663K Atto run (2-layer recovery) — direction MRR **.610** vs its teacher's **.667** | 663,424 (already run; comparison point only) |

The Atto numbers are a *campaign comparison*, not a baseline for this
guide's metrics: different starting model, different probe (direction
retrieval, no AST heads trained). Campaign 1 establishes Potion's own
control baseline in Session 1 (§6); all fidelity claims are relative to
that.

**Starting model — verified 2026-12-07:** `minishlab/potion-base-2M` on
Hugging Face (MinishLab Model2Vec; ~1.89M parameters as published;
distilled from `baai/bge-base-en-v1.5`; MIT licence; loads via
`model2vec`'s `StaticModel.from_pretrained("minishlab/potion-base-2M")`
or as a plain safetensors token-embedding table).

> ⚠ **Architectural fact the guide is built around:** Potion is a
> **Model2Vec static-embedding model** — a token embedding table plus
> pooling. There is no transformer, no attention, no contextual backbone
> to fine-tune. "Shared lexical backbone" in the settled design therefore
> means **the token table itself**, and "vocabulary compression" means
> surgery on that table (pruning, tying, hashing) — which is precisely
> the campaign's research question, so the design survives the fact.
> What it changes is where sequence structure lives: **the two task
> heads and the placeholder scheme carry all compositional burden**
> (§3.2). If Session 1 shows the pooled-static representation cannot
> carry clause structure at control fidelity, that is a campaign-level
> finding to report, not a problem to engineer around silently.
> Secondary sources disagree on the table's exact shape (dimension
> figures of both 64 and 384 circulate) — **do not trust either; read
> the real vocab size V and width d off the loaded model in Step 3 of
> Session 1 and do all parameter accounting from those numbers.**

---

## 1. VPS prep

### 1.1 Files to copy

From this machine's `~/workspace/musicatlas-marketing/` to the VPS
(suggested target: `/root/Proj/SevenDegrees/lucero/` — alongside the
existing Atto run cache at `/root/Proj/SevenDegrees/.cache/lucero/`):

**Required for Campaign 1:**

| File | Why |
|---|---|
| `lucero-corpus/train.jsonl` (150K) | training records |
| `lucero-corpus/dev.jsonl` (15K) | model selection / screens |
| `lucero-corpus/test.jsonl` (15K) | final numbers only — do not tune on it |
| `lucero-corpus/grounding.jsonl` (846) | area/blend supervision (§2.4) |
| `lucero-corpus/README.md`, `SPLITS.md`, `stats.json` | format + holdout law + counts |
| `quantity-lexicon.json` (242 phrases, v2.0) | magnitude vocabulary: protected tokens + α band definitions |
| `lexicon/genres.json` (119 concepts, 15 families) | concept inventory, altLabels, descriptors, exemplars, contrasts |
| `grounding/expansions.jsonl` (743 phrases) | SPLADE expansion profiles — Arm B tying signal + consistency supervision |
| `grounding/wordnet.jsonl` (5,436 phrases) | polysemy-protect list + differentiation pairs |
| `PAPER-TRAINING-ADVICE.md`, this guide | doctrine at the elbow |

**Not needed yet (do not copy in Session 1):** `grounding/words.jsonl`
(3.19 GB, 10.26M records) — it feeds grounding at scale, which is fenced;
`splade_raw.jsonl` (audit trail); the local embedding matrices (provisional
geometry, exploratory only).

Copy with checksums and verify counts on arrival:

```bash
# on the VPS, in the lucero/ directory
wc -l lucero-corpus/*.jsonl
# expect: train 150000 · dev 15000 · test 15000 · grounding 846
python3 -c "import json; s=json.load(open('lucero-corpus/stats.json')); print(s['train']['records'], s['dev']['records'], s['test']['records'])"
```

### 1.2 Environment checks

PyTorch and Transformers are already installed on the VPS (settled fact
from the Atto campaign). Verify, and add the one new dependency:

```bash
python3 -c "import torch, transformers; print(torch.__version__, transformers.__version__)"
python3 -c "import torch; print(torch.get_num_threads())"   # expect ≤ 6
pip install model2vec        # for loading Potion; pin the version in the run log
nproc; free -g               # expect 6 CPUs, ~7.6 GiB total
```

**Hardware-shaped defaults (6 CPU / ~7.6 GiB, no GPU):**

- fp32 throughout (models are tiny; fp16 on CPU buys nothing and costs
  numerics).
- Batch size **32** to start (DECIDE-AT-RUNTIME; 64 is safe memory-wise
  for the control, but keep one batch size across arms so screen results
  are comparable).
- Sequence length: corpus sentences are short. Cap at **64 tokens**
  (DECIDE-AT-RUNTIME default; measure the tokenised length distribution
  in data prep and set the cap at the 99.9th percentile, minimum 48).
- `torch.set_num_threads(6)`; DataLoader `num_workers` 0–2 (more workers
  than that just contends for the same cores).
- Everything in Campaign 1 is sized for the **small-recovery-update
  regime** (§4.3): screens run in minutes, not hours. If a single screen
  run projects past ~30 min of wall time, the fidelity setting is wrong,
  not the hardware.

### 1.3 Holdout law (binding, from SPLITS.md — read it before touching data)

Three structural holdouts, **none of which appears anywhere in train** —
not as a target, not as a base, not inside a scene mixture:

1. **Concept families:** `blues` + `country` entire (8 concepts of the
   123-concept pool). ~40% of dev/test concept draws use them.
2. **Artist identities:** MBID md5 % 97 < 8 (≈8%) plus six named artists
   (Pinkfong, Hatsune Miku, Sean Carroll, Clare Perrott, Microdoser,
   The Wiggles). ~45% of dev/test records use them.
3. **Template families:** `whatif` and `version` frames — eval only.

Consequences for the campaign:

- **Never** fine-tune, early-stop, or select checkpoints on test; dev is
  the selection split, and dev itself must be reported sliced by
  holdout-vs-seen (§5.2) or the generalisation claim is empty.
- **Grounding exemption, handled explicitly:** `grounding.jsonl` covers
  all areas including blues/country (it teaches vocabulary, not
  composition). For Campaign 1's consistency training this is fine *as
  designed*; if any experiment wants a pure holdout, filter grounding
  rows whose `area_id`/`blend` keys fall in the held-out families and
  say so in the run log.
- Row-level random re-splitting of train/dev/test is **forbidden** — it
  leaks identity, family, and template structure (advice §5.1). If a
  custom subsample is needed (screens), subsample *within* train only.

---

## 2. Data prep — from corpus records to training examples

All mapping below uses the record format exactly as documented in
`lucero-corpus/README.md`. Build one preprocessing script
(`prep.py`, DECIDE-AT-RUNTIME name) that emits, per split, a single
processed file the trainer consumes; log every count it produces and
check them against `stats.json` before training anything.

### 2.1 The placeholder scheme (the core contract)

For each record, walk `clauses[]` (character spans into `text`, each with
`role`: `base` | `op`, and `ok`: true/false):

1. Replace the **base span** with placeholder `[ENT0]`.
2. Replace each **op clause's operand span** (the artist name or concept
   phrase inside the clause) with `[ENT1]`, `[ENT2]`, … in clause order.
   Quantity phrases, connectives ("but", "less like", "more … than"),
   and all other surface text stay literal — they are the signal the
   magnitude head reads.
3. The **target** for the structural head is the record's `graph`,
   rewritten over placeholders:
   - `base` → `[ENT0]` (or the abstention label when `graph.base` is
     null / the base clause has `ok:false`);
   - each move → (target placeholder index, blend weights over that
     clause's `target.points[]`, signed `alpha`).
   For single-target moves the blend weight is 1.0; scene/mixture moves
   carry several concept points whose weights sum to 1 — predict the
   weight vector, not just the argmax.
4. **Operand identity is never a target.** `graph.base.mbid`,
   `target.points[].ref`, and `kind` (`artist`|`concept`) are recorded
   for analysis/eval slicing only. The model must not branch on
   artist-vs-concept operand type (unified-space spec; advice §1.6) —
   `kind` may be used to *slice metrics*, never as an input feature or
   a separate head.
5. Clauses with `ok:false` produce **no move** (the corpus already omits
   them from `graph.moves`) and instead supervise the abstention output
   (§2.5) with their `fail_span` and `reason`.

Sanity checks the prep script must assert (all verified properties of
the corpus — a failure means the prep code is wrong, not the data):
0 span errors; every paraphrase group's graphs identical; every minimal
pair differing in exactly one move; no held-out family/artist/template
in the train output (re-run the SPLITS.md re-scan logic on the
*processed* train file, not just the raw one).

### 2.2 Compilation examples (the main stream)

One example per train/dev/test record: input = placeholder-substituted
text; targets = move sequence (§2.1), per-move α (§2.3), per-clause
abstention (§2.5). Per-phenomenon mix (train): single_entity 27,000 ·
single_concept 27,000 · multi_clause 25,500 · mixture 15,000 ·
paraphrase 15,000 · minimal_pair 12,000 · abstention 12,000 ·
symbolic 9,000 · overshoot 4,500 · negative_overshoot 3,000. Do **not**
rebalance this mix in Campaign 1 — the screens compare arms, and a
shared mix is what makes the comparison mean anything. (Thin spot to
note, not fix: elongation appears in only 878 train records. If the
Session-1 breakdown shows elongation failing across all arms equally,
oversampling it is a Campaign-2 data decision, recorded as such.)

Symbolic records (`template: "sym"`, 9,000) are ordinary examples with
exact α semantics: `+ B` → α = +1.00, `− B` → α = −1.00, `± pct%` →
α = ±pct/100. Keep them in the main stream; slice them in eval.

### 2.3 Magnitude targets

- Target per move: `moves[].alpha`, **signed, unrestricted** (train
  range −1.8…+1.8; buckets: (0,1] 103,327 · [−1,0) 70,494 · >1 4,500 ·
  <−1 3,000 moves). Never clip α to [−1, 1] in the loss or the head —
  overshoot is a real behaviour ("more metal than Metallica itself").
- The gold |α| for quantity-phrase clauses comes from
  `quantity-lexicon.json` (242 phrases; bands minimizer .01–.09 / small
  .10–.29 / medium .30–.49 / large .50–.79 / extreme .80–.99; unmarked
  default 0.30; unmarked "more similar to" 0.60). The ordinal head (§3.2)
  predicts the **band × sign**; band boundaries are the lexicon's, not
  invented bins. Keep the lexicon's provenance in view: the 15 original
  values are frozen anchors, ordering is literature-supported (Bass et
  al. 1974), exact decimals are seeds (advice §5.3) — train on them as
  given; do not re-derive α targets from any other distribution.
- Postposed forms ("metal af", "more metal by a mile") and elongation
  (+0.04/extra letter, cap 0.97) are already baked into the corpus's
  gold α. No special handling; they are sliced phenomena in eval.

### 2.4 Consistency batches (paraphrase + sensitivity + grounding)

Three auxiliary batch types, drawn alongside the main stream:

1. **Paraphrase consistency batches.** Group train records by
   `group_id` (5,000 groups × 3 surface forms, graphs identical).
   Batch whole groups together; the consistency loss (§4.1) pulls the
   three predicted graphs together. Sampling rule: DECIDE-AT-RUNTIME
   default — one group batch per 8 main batches.
2. **Minimal-pair sensitivity batches.** Pair records by `pair_id`
   (6,000 pairs; mutation types: sign 3,990 · target 4,140 · dose
   3,870). The pair must produce *different* predicted graphs, differing
   in the mutated component — the margin loss (§4.1) is defined on
   exactly that component (α sign, target index, or α band).
3. **Grounding-consistency batches (concept-id space only).** From
   `grounding.jsonl` (846 rows: `phrase` → `area_id`, `blend` =
   weighted concept blend, `exemplars`): the phrase's predicted
   distribution over the 123-concept table is trained toward `blend`
   (distribution matching, §4.1). Mood/occasion phrases are composed
   blends (GEMS/MIREX vocabulary) — same treatment. This teaches
   *vocabulary* (which concepts a phrase leans toward), not geometry.
   **Fence reminder:** no profile-space coordinates are involved;
   exemplar names are text inputs here, not points.

### 2.5 Abstention examples

12,000 train records (subtypes: unknown anchor 2,641 · truncated 2,467 ·
nonsense target 2,157 · garbled 1,682 · unknown base 1,612 · invented
direction 1,441). Each carries `clauses[]` with `ok:false`, a
`fail_span`, and a `reason` (`unresolvable_target` | `unknown_artist` |
`base_unresolved` | `truncated` | `garbled`). Training target: per-clause
abstain flag + fail-span localisation. Abstention is a **scored
behaviour**, not a failure mode (advice §5.2): the eval rewards a
calibrated refusal over a confident wrong placement, and the loss (§4.1)
must never push the model to emit a move for an `ok:false` clause.
Invented-direction and nonsense-target cases are the direct analogue of
the product's red-underline contract — the model is learning the same
refusal the UI shows.

### 2.6 Vocabulary inputs (for §3.3 compression, assembled in prep)

Build one `vocab_inputs.json` in prep; both arms consume it:

- **Protected exact tokens** (never collapsed, never hash-merged):
  operators/negation/comparatives from the corpus's clause grammar
  (more/less/like/than/but/with/without family — enumerate from the
  templates in `generate.py`'s frames and the product parser's lexicon),
  all **242 quantity-lexicon phrases' tokens**, numbers/percent tokens
  from the symbolic surface, and the placeholder tokens themselves.
  Rationale: the Atto campaign's settled rule — never collapse
  more/less, with/without, slightly/extremely.
- **Polysemy-protect list:** from `grounding/wordnet.jsonl`, every
  record with `polysemy_protect: true` (2,533 phrases; the **584
  single-token core** — `breaks`, `light`, `cover`, `beat`, `heavy`,
  `dark`, `house`, `rock`… — is the hard core). Protected phrases keep
  distinct parameters in both arms; in Arm B they are excluded from
  destructive hash collisions by construction.
- **SPLADE expansion profiles:** `grounding/expansions.jsonl` — 743
  phrases × ≤20 terms, L1-normalised, `route: "splade"` for all. These
  are *fingerprints* (gospel vs church music cosine 0.315 despite
  sharing an area): Arm B uses them as the association signal for
  cluster tying (§3.3); both arms may use them as auxiliary consistency
  supervision (a phrase's representation should predict its expansion
  profile). SPLADE is a teacher prior, not ground truth (EXPANSIONS.md).
- **Differentiation pairs:** `wordnet.jsonl`'s `differentiation`
  entries (3,804 phrases carry them) — ready-made near-synonym
  contrasts for the neighbourhood-contrastive loss's hard negatives:
  pairs that must be *near but not coincident*. Also mine: lexicon
  `contrasts[]` (146 concept pairs in `genres.json`) and same-name
  artist collisions from the corpus's hard-case pools (namesakes share
  zero neighbours 97.4% of the time — advice §2.1 — so a shared name is
  a hard negative, never a merge signal).
- **Concept inventory:** `genres.json` — 119 genre concepts (15
  families) + the product's 13 directions + popularity axis = the
  corpus's 123-concept pool. Concept ids are the grounding table's rows
  (§3.2); altLabels/descriptors are phrase forms of the same concept
  (`groundsIn`, weighted, polysemy first-class — never a silent top-1).

---

## 3. Model + heads

### 3.1 Load the control and read its real shape

```python
from model2vec import StaticModel
m = StaticModel.from_pretrained("minishlab/potion-base-2M")
# LOG THESE — all accounting below uses the measured values, not the card:
#   token table shape (V, d) · tokenizer vocab · total parameter count
```

Published figures (~1.89M total params) are the expectation, not the
input. If the loaded total differs materially, the guide's budgets are
computed from the *loaded* numbers and the discrepancy goes in the run
log and the campaign report (secondary sources already disagree on d).

### 3.2 Architecture (settled — do not relitigate in Campaign 1)

```
placeholder-substituted text
        │
  token table (the "backbone": Potion's, compressed per arm)
        │  pooled sequence representation (Potion pooling)
        ├── Head 1 — STRUCTURAL: clause role/span prediction (span CE),
        │            per-move target-placeholder distribution,
        │            per-move blend-weight vector (mixture moves)
        ├── Head 2 — MAGNITUDE: signed α per move
        │            (regression output, unrestricted) + ordinal
        │            band×sign prediction (lexicon bands, §2.3)
        └── Output 3 — ABSTENTION: per-clause abstain probability
                     (+ fail-span pointer), trained on §2.5
```

- **One shared table, two lightweight heads** (+ the abstention output,
  which may ride on Head 1 — DECIDE-AT-RUNTIME; default: a third small
  linear output on the structural head's clause representations).
- **No genre classifier, no direction classifier, no artist-vs-word
  branch** (advice §1.6). Concept identity enters only as *targets*
  (blend distributions over the 123-concept table), never as an input
  routing decision.
- A learned **concept embedding table** (123 rows × head width) serves
  the distribution-matching and contrastive losses. It is part of the
  deployed parameter count.
- Because the backbone is static (§0), clause structure must be
  recoverable from the pooled representation + heads. If it is not —
  Session 1, Step 5 is where that shows — the fallback within the
  settled design is a **lightweight sequence mixer over the token
  embeddings owned by Lucero** (e.g. a small depthwise convolution or
  single-layer attention block counted against the budget), added as a
  *new arm*, not a silent control change. DECIDE-AT-RUNTIME; the
  control stays pure so the comparison stays honest.

### 3.3 The two compression arms

Budget: **≤ 700,000 deployed parameters including heads and the concept
table.** Worked accounting (fill in from §3.1's measured V, d):

```
control_total      = V·d  (+ any Potion-side extras, as loaded)
head_budget        = Head1 + Head2 + abstention + concept table (123 × width)
table_budget(700K) = 700,000 − head_budget
```

- **Arm A — conventional compression.** Prune the token table to the
  tokens the task actually uses (corpus vocabulary ∪ quantity lexicon ∪
  lexicon phrase forms ∪ grounding phrases ∪ a general-English reserve),
  keep full width d per retained token, retie nothing. If pruning alone
  overshoots the table budget, reduce width by projection (fit the
  projection on the retained table, distillation-style, during the
  recovery updates). Protected tokens (§2.6) are retained first, by
  construction, before any frequency ranking.
- **Arm B — stacked sparse/dense hashed vocabulary.** Four layers,
  per the settled stacking design:
  1. **Protected exact tokens** — §2.6's list, full rows, never hashed.
  2. **Dense semantics** — tokens clustered by lexical similarity
     (Potion's own table geometry) share tied rows within clusters.
  3. **Sparse expansion** — phrases/tokens tied by **SPLADE expansion
     profile** similarity (association, not spelling): this is the
     layer that knows gospel ≈ church music but ≠ identical.
  4. **Character hashing** — everything else (OOV, misspellings, folk
     forms) falls to hashed char n-gram buckets (two-hash scheme;
     size the tables so the collision census on the *real* vocabulary
     is reportable, as in the Atto analysis — and the §2.6 protect
     list is excluded from destructive collisions by layers 1–2
     construction).
  Sharing decisions weigh all four similarity criteria — lexical
  (Potion), morphological (char n-grams), associative (SPLADE),
  musical (concept/blend co-membership from `grounding.jsonl` +
  `genres.json`) — per the settled space-aware compression rule.
- Both arms get **identical heads, identical data, identical update
  budgets**. The only difference is the table. That is the experiment.

### 3.4 What "recovery" means here

Potion is already distilled; there is no separate teacher in Campaign 1
beyond (a) the control model itself (its representations are the
fidelity reference for neighbourhood preservation, §5.2) and (b) the
corpus's gold graphs. "Recovery updates" = the small SFT runs that
restore task performance after table surgery. Distillation from the
control's *outputs on corpus inputs* (soft structural distributions,
α predictions) is an allowed recovery ingredient — DECIDE-AT-RUNTIME,
default ON for arms A/B (it is the cheapest fidelity available), OFF
for the control (it is its own reference).

---

## 4. Training loop

### 4.1 Losses (the settled starting set — small, experimentally separable)

| Loss | Applies to | Definition sketch |
|---|---|---|
| **Structural (span CE)** | Head 1 | CE over clause roles/spans + target-placeholder CE per move + blend-weight KL/CE on mixture moves |
| **Signed Huber** | Head 2 | Huber on (α̂ − α), δ = 0.1 (DECIDE-AT-RUNTIME default); sign errors are the expensive ones — never fold α to \|α\| |
| **Ordinal** | Head 2 (aux) | CE over band×sign classes (5 lexicon bands × 2 signs + overshoot classes both sides); keeps dosage *ordering* honest even where Huber is flat |
| **Paraphrase consistency** | both heads | distance between predicted graphs of same-`group_id` records (graph-space: target distributions + α), → 0 |
| **Minimal-pair sensitivity** | both heads | margin: predicted graphs of a `pair_id` pair must differ in the mutated component by ≥ the gold difference's direction (sign flip / target change / band step) |
| **Distribution matching** | grounding batches | KL(predicted concept distribution ‖ gold `blend`) on `grounding.jsonl` rows |
| **Geometric cosine** | grounding reps | 1 − cos(phrase rep, target concept-table rows weighted by blend) — in the learned concept space (§0 fence) |
| **Neighbourhood contrastive** | grounding reps | InfoNCE-style: positives = same-area phrases / SPLADE-profile neighbours; hard negatives = WordNet differentiation pairs, `contrastWith` pairs, same-name collisions (§2.6) |
| **Abstention BCE** | Output 3 | BCE on per-clause abstain + span loss on `fail_span`; positive weight so refusal is learned, not defaulted away |

**Initial weights** (DECIDE-AT-RUNTIME defaults — the point is that all
arms share them, not that they are optimal):

```
structural 1.0 · huber 1.0 · ordinal 0.3 · abstention 0.5
consistency 0.3 (group batches only) · sensitivity 0.3 (pair batches only)
distribution-matching 0.5 · cosine 0.5 · contrastive 0.5 (grounding batches only)
```

Ablating one loss at a time is a Campaign-2 activity; Campaign 1 changes
*the table*, holding the loss cocktail fixed.

### 4.2 Optimiser and schedule

- AdamW, lr **2e-3** for heads + concept table, **5e-4** for table rows
  (DECIDE-AT-RUNTIME defaults; the table is pretrained, the heads are
  not — one lr for both is the classic way to destroy the table in the
  first epoch).
- Cosine decay to 10% over the run; warmup 3% of steps; weight decay
  0.01 on heads, 0.0 on table rows; grad clip 1.0.
- Batch composition per §2.4's cadence (group batch every 8, pair batch
  every 8, grounding batch every 4 — defaults, shared across arms).

### 4.3 The fidelity regime (IDIOTO discipline)

IDIOTO compares configurations at reduced fidelity to screen cheaply —
in the user's other campaign a **5% fidelity screen preserved the
config ordering exactly**. Campaign 1 adopts the same discipline, in
this order:

1. **Screen fidelity** (default): a fixed small recovery budget —
   **400 training steps** on a fixed within-train subsample
   (DECIDE-AT-RUNTIME; calibrate once so a screen run is ~2–5 min).
2. **Establish the screen's honesty first** (Session 1, Step 7): run
   control, A, B at screen fidelity AND at 4× screen fidelity; require
   the arm ordering to agree (report Spearman of the two rankings).
   If reduced fidelity does *not* predict fuller fidelity on these
   known points, screens are invalid for this task — say so and run
   everything at the higher fidelity instead of scaling a broken
   screen.
3. Only then scale the config count (more cluster counts for B, more
   prune levels for A, width variants) at screen fidelity, promoting
   the top few to full runs.

**Full-run budget** (for promotions): DECIDE-AT-RUNTIME default —
3 epochs over train (150K) at batch 32 ≈ 14K steps; early stop on dev
composite (§5.2), checkpoint on dev, never on test.

---

## 5. Evaluation harness

One harness, run identically for every arm and every fidelity level.
Dev for selection; test touched once per promoted config, at the end.

### 5.1 The IDIOTO screen protocol

For each config: train at screen fidelity (§4.3) → run §5.2's battery
on a **fixed dev subsample** (2,000 records, stratified by phenomenon —
DECIDE-AT-RUNTIME default; the same subsample for every config, drawn
once, seeded, and recorded) → log the composite + every component.
IDIOTO's job is the *comparison table*, nothing else: no config is
"good" at screen fidelity, only better or worse than another config at
the same fidelity.

### 5.2 Metric battery

**Compilation (primary):**

- **Exact graph match** — predicted move sequence identical to gold
  (targets, blend argmax, α within ±0.05 — DECIDE-AT-RUNTIME tolerance).
- **Move-level target accuracy** — per move, correct placeholder
  (and, for mixtures, blend-weight L1 error).
- **Clause span F1** — structural head's segmentation/roles vs
  `clauses[]`.
- **α error** — MAE and RMSE overall; **sign accuracy** separately
  (a sign flip is a semantic reversal, not a small error); **band
  accuracy** (lexicon band × sign).
- **Per-phenomenon breakdown** — every metric above sliced by the
  record's `phenomena` tags (single_entity / single_concept /
  multi_clause / mixture / symbolic / overshoot / negative_overshoot /
  postposed / alias / elongation) and by template. A pooled number
  without the breakdown is not a result (advice §5.4's stratification
  rule, applied to phenomena instead of degree).

**Abstention:**

- Precision / recall on `ok:false` clauses, sliced by `reason`
  (unknown anchor / truncated / nonsense target / garbled / unknown
  base / invented direction).
- **False-move rate** — how often the model emits a move for a clause
  it should refuse. This is the campaign's safety metric; a config
  that wins compilation by guessing on refusals loses.

**Consistency / sensitivity:**

- **Paraphrase invariance rate** — fraction of dev groups whose three
  surface forms yield identical graphs.
- **Minimal-pair sensitivity rate** — fraction of dev pairs whose
  predicted graphs differ in the mutated component (by mutation type:
  sign / target / dose).

**Representation (the fidelity instrument):**

- **Local neighbourhood preservation** — for a fixed probe set of
  phrases (grounding phrases + lexicon forms + quantity phrases),
  kNN overlap (k = 10, DECIDE-AT-RUNTIME) between the arm's phrase
  representations and the **control's**, plus MRR of the gold area's
  exemplars under each arm's grounding reps. Two vectors can share a
  cosine and retrieve different neighbours in crowded regions — this
  metric, not cosine, is the fidelity number IDIOTO ranks by
  (composite below).

**Holdout slicing (mandatory):** every headline metric reported three
ways — seen / held-out-concept (blues+country records) / held-out-artist
/ held-out-template slices of dev. The gaps between seen and held-out
*are* the generalisation result.

**Composite (for ranking configs):** DECIDE-AT-RUNTIME default —
`0.4·exact-match + 0.3·(1 − α MAE / 1.8) + 0.2·neighbourhood-preservation
+ 0.1·abstention F1`, computed on the screen subsample. The weights are
a stated convention, not a finding; report all components alongside so
any reader can re-rank.

### 5.3 Promotion rule

A compressed arm is **promoted** from screen to full run if, at screen
fidelity, its composite is within **5% relative** of the control's
screen composite (DECIDE-AT-RUNTIME threshold) — or, if none is, the
best arm is promoted anyway and the gap is the headline. A config is a
**campaign result** (reportable as "700K works / doesn't") only after a
full run whose test-set battery (§5.2, all slices) lands within the
same 5% relative band of the control's full run — with neighbourhood
preservation reported separately and never averaged away. Anything
short of that is a screen result and must be labelled one.

---

## 6. Session 1 — step by step

The first sitting. Goal: control baseline + both arms screened +
the screen itself validated. Nothing here needs the embeddings
workflow, the production geometry, or any repo change.

| # | Step | Expect | Stop / go |
|---|---|---|---|
| 1 | Copy files (§1.1); verify line counts + stats | counts match §1.1 exactly | Mismatch → re-copy; do not proceed on a short file |
| 2 | Env checks (§1.2); install `model2vec`; log versions | torch/transformers import; 6 threads visible | — |
| 3 | Load Potion (§3.1); **log V, d, total params**; tokenise 100 corpus sentences, log length distribution; set seq cap | total ≈ 1.89M (investigate if wildly off); lengths ≪ 64 | If the table shape makes 700K arithmetically impossible without width cuts in *both* arms, note it now — Arm A's plan changes, the campaign doesn't |
| 4 | Run `prep.py` (§2); assert the §2.1 sanity checks incl. the processed-train holdout re-scan | all assertions pass; counts reconcile with `stats.json` | Any holdout leak in processed train → prep bug; fix before any training |
| 5 | **Control smoke run**: screen fidelity (400 steps) on the main stream only; eval §5.2 battery on the screen subsample | a *learning* model: exact-match well above the majority-class floor, α sign accuracy > 80%, abstention recall > 0. Numbers will be poor — poor is fine | If structure does not learn at all (span F1 ≈ chance), the static-backbone concern (§3.2) is live: STOP, report, and decide the sequence-mixer arm before spending on A/B |
| 6 | Build Arm A and Arm B tables (§3.3); **print the parameter ledger** for all three configs (table + heads + concept table = deployed total) | A and B ≤ 700,000 deployed; control as loaded | Over budget → shrink before training, not after; an over-budget "700K arm" invalidates the campaign question |
| 7 | Screen all three arms at screen fidelity; then re-run all three at **4× screen fidelity**; compare orderings (§4.3.2) | ordering agreement (report the rank correlation) | Disagreement → screens are invalid here: promote everything to the higher fidelity and re-baseline the campaign plan on that cost |
| 8 | Full battery (§5.2, all slices) for the three screen models on **full dev** | the campaign's first real table: compilation + abstention + consistency + neighbourhood preservation, seen vs held-out | — |
| 9 | Apply the promotion rule (§5.3); write the Session-1 log (configs, ledgers, all tables, screen-validity verdict) | a named next step: full runs of the promoted configs, or a redesigned screen | — |

**What "good" looks like after Session 1** (expectations, not targets):
the control is a functioning compiler at screen fidelity; at least one
arm is within sight of it; the screen is certified honest or known
dishonest; every number carries its slice labels. The Atto reference
(663K at 91.5% of its teacher on its probe) says a ~700K result in that
neighbourhood is plausible — it does not promise one on this task.

---

## 7. What comes back later (fenced — do not start in Campaign 1)

1. **Final musical grounding.** When the Embeddings workflow publishes
   the sparse profile sections and the substrate is frozen (snapshot ID
   recorded; sections verified as payloads, not manifest entries;
   doctrine GEOMETRY_WEIGHTS confirmed in the executed run —
   collaborations 1.0 / production 0.8 / memberships 0.6 / professional
   0.4 / covers 0.25): grounding retrains against the real space —
   phrase points from the 10.26M-record harvest (`words.jsonl`, fences
   enforced: `ship` trains freely, `research` trains research builds
   only, `reference` never trains), area centroids/spreads computed
   from defining samples, retrieval norm-aware (the raw-dot prefilter
   is disqualified — it missed the held-out exemplar in 81.7% of
   queries in validation). The folk-word anchor-averaging baseline
   (recall@50 18.6% in its universe) is the number learned grounding
   must beat.
2. **The membership/belonging space**, when fitted: a second geometry
   whose native operation is belonging rather than resemblance. The
   compiler's interface doesn't change (frozen geometry in, moves out)
   — targets resolve in whichever space the operand natively lives in.
3. **PERSON × GENRE Tests 1–5 residuals** as a hard evaluation slice
   for any future geometry the compiler consumes — geometry-layer
   material, still not compiler architecture.
4. **Corpus v2 candidates** (only via a new guide, not drift):
   elongation oversampling (§2.2), LP-community holdout axis
   (advice §5.1), role-mask features *if* the producer-side projection
   fix ships (§1.5 fence lifts only then).

---

## 8. Source inconsistencies this guide had to resolve

1. **Potion's architecture.** The settled design says "starting model
   Potion Base 2M" without noting it is a **Model2Vec static** model
   (verified on HF: `minishlab/potion-base-2M`, ~1.89M params, MIT,
   distilled from bge-base-en-v1.5). The guide keeps the settled design
   (shared lexical backbone + two heads) and maps "backbone" onto the
   token table; §3.2 names the compositional-burden consequence and the
   in-design fallback. Secondary sources conflict on the table width
   (64 vs 384) — §3.1 resolves it by measurement at load.
2. **PAPER-TRAINING-ADVICE §3 is stale twice** (per STATE-OF-PLAY
   §3.3): PERSON × GENRE is no longer UNTESTED (Tests 1–5 ran; what
   survives is a soft low-G gating, people dominant), and its
   "architecture constraint to settle before the compression waves"
   implication is superseded by the layer-assignment addendum — the
   guide therefore keeps the hypothesis **out** of Lucero's
   architecture entirely (§0, §7.3). Advice item #8 inherits both
   errors and is not followed.
3. **PAPER-TRAINING-ADVICE §1.2's weights flag is resolved**
   (STATE-OF-PLAY §0): the shipped `embeddings.py` *does* carry the
   doctrine GEOMETRY_WEIGHTS. The guide repeats the table in §7.1 as a
   freeze-check item only, not a blocker.
4. **Concept counts.** `genres.json` holds 119 genre concepts;
   corpus/SPLITS text speaks of a 123-concept pool (119 + the product's
   directions/axes, per the corpus README) and 8 held-out concepts in
   2 families. Both are used as written — the concept table is sized
   123, the family holdout is the 8.
5. **Atto reference numbers** (MRR .610 vs .667) come from a different
   starting model and a direction-retrieval probe with no AST heads —
   the guide uses them as a campaign comparison point only, never as
   this campaign's baseline (§0).

*End of guide. Session 1 (§6) is the next action.*


## Scope-link pilot — 2026-12-07

Reproduce from repository root: `python3 research/lucero/scope_experiment.py`
(PyTorch, NumPy, NLTK, averaged_perceptron_tagger_eng). The standalone pilot
uses 2,400 synthetic training records, 600 validation records, and 800
per diagnostic slice. One seed, 400 updates, best validation edge F1
checkpoint. Gold modifier/candidate spans and candidate types are supplied;
the model predicts zero, one or multiple links via independent sigmoid
scores. Hashed surface windows, position, NLTK POS and original token
shape are features. This is not Potion SFT or a full parser benchmark.

| Method | Test F1 | Explicit-cue diagnostic F1 | Displaced/implicit diagnostic F1 |
|---|---:|---:|---:|
| Nearest | .548 | .368 | .305 |
| Fixed structural cues | 1.000 | 1.000 | .305 |
| Pair scorer, no POS/case | .445 | .398 | .358 |
| Pair scorer, POS/case | .524 | .408 | .434 |
| Plain attention, POS/case | .405 | .150 | .013 |
| Residual attention, no POS/case | .651 | .735 | .271 |
| Residual attention, POS/case | .620 | .685 | .251 |
| Residual attention, POS/case 50% channel dropout | .603 | .765 | .245 |

Rules exploit explicit typed, collective and ordinal cues and attain perfect
results on the regular synthetic templates, but collapse on deliberately
displaced/implicit links. The hard set is diagnostic (designed after the
initial pilot), not an independent production test. Neither attention nor
POS/case is established as superior; the strongest hard-set edge F1 is
the pair scorer with auxiliaries, but exact graph accuracy is only .156.
The residual attention variants have 12,705–15,393 parameters.
Do not promote any model on these results. Use reliable explicit rules as
high-precision hints and collect ambiguous reference examples that require
actual contextual reasoning, then compare gated residual scoring against the
rule baseline on a locked natural-language evaluation. Include missing hints,
case perturbation, POS ablation and entity extraction as separate evaluations.
Actual three-head training and raw-token/markup ablations remain future work.

## Training supplement and generalization gate — 2026-12-07

This update extends corpus v1 rather than replacing it. The full v1 JSONL,
SPLADE vectors and 10.26M raw word associations are not available in this
checkout/VPS search. Do not confuse the documentation with the actual data.

From repository root:
```sh
python3 research/lucero/build_supplement.py /path/to/supplement
```
The manifest records the seed, counts and SHA-256 digests. 12,000 generated
compilation examples + 3,600 single-perturbation children (1.3x), with 280
unambiguous artist exemplars and 111 allowed genre areas. 2,542 lexical rows
are separate tasks: 713 area word associations, 306 artist-area exemplars,
343 recording-credit relations, 242 quantity anchors, 98 weak intervals,
26 WordNet sense links and 814 candidate modifier senses. Recording titles
are NOT sound/lyric descriptor labels. Never transfer genre descriptors to
every exemplar artist or track as facts. Preserve source/fence and mask
unresolved transforms; the raw word harvest must be recovered before any
full word-to-space experiment.

The supplement schema is typed spans and move references, not a drop-in
replacement for corpus v1 clauses. A training adapter must strip gold
identity, sense, reference and graph labels from model inputs. Candidate
spans/markup must be predicted or independently available at inference.
Unresolved operand transforms cannot supervise resolved geometry.
Approximation is a prior, not an exact target. Candidate lexical sense
rows are weak, potentially multi-label; absence is not a negative.
The dataset is research-fenced. The original split policy filters known
artist IDs, named holdouts, families and reserved template frames, but
exact cross-corpus leakage cannot be checked until v1 files are recovered.
Synthetic grammatical and semantic correctness beyond the audited samples
is not guaranteed. Keep parent/child groups together.

Positional priors use UD English-EWT r2.17, CC BY-SA 4.0, in the research
fence. Obtain train/dev/test CoNLL-U from its tagged repository; run
`python3 research/lucero/positional_priors.py /path/to/ud-ewt /path/to/priors.json`.
Train-only counts, separate dev/test evaluation; 138,081 selected train
dependency edges, 83.7% test head-side prediction vs 69.5% global baseline,
conditional on supplied POS of both tokens and a true dependency edge.
It is not a full dependency parser result. Use smoothed signed-distance
log priors with bounded learned strength. A temporary dependency arc/label
head can learn from real treebank labels; discard at export. Gold POS/arc
labels are supervision, not deployment features.

### Generalization protocol (proposed; not yet trained)

- Target ~550K deployed parameters, including frozen compressed token table,
  origin/target split, magnitude and scope heads. Exclude disposable head
  from deployed count; report memory including tokenizer/map.
- Compare baseline, 1.0x and 1.3x training-only perturbation with matched
  optimizer-update budgets, and separately with matched epochs. Parent
  groups never straddle splits. Preserve rare patterns, long-range scopes,
  non-left origins, and signed overshoot.
- Shared trunk dropout {0.2,0.35,0.5}; head dropout {0.1,0.2,0.3};
  AdamW decay {0.001,0.01,0.03}; trunk LR {0.1,0.3,1} times head LR.
  Channel dropout on POS/case/raw sketches/markup (0.1–0.5), not labels.
  Freeze other heads in two specialization rounds versus joint training
  with matched per-head update exposure; final joint calibration arm.
- Compare relative/typed attention with pairwise and no-global-attention
  baselines; auxiliary dependency loss {0,0.05,0.15,0.3}. Keep temporary
  head entirely separate from inference. Gradient clipping and early
  stopping on validation only. Train-only weak interval loss; never
  replace an established anchor with a synonym's guessed dosage.
- IDIOTO multi-fidelity screens, promote on validation only; repeat best
  configs across >=3 seeds. Report per-head metrics, joint exact graph,
  reference-edge F1, multi-reference exact, abstention, signed magnitude
  MAE, and performance on unmarked/case-perturbed/held-out templates.
  Lock a human-reviewed natural-query test set before tuning; avoid
  selecting on synthetic-only exact scores. No promotion without
  independent evaluation and a verified export without auxiliary head.

## Quantity and dependency campaign — 2026-12-07

Additional independent training tasks, generated with
`python3 research/lucero/build_quantity_tasks.py OUT --ud UD_DIRECTORY`
(NLTK WordNet 3.0 installed; UD English-EWT r2.17 train/dev/test CoNLL-U).
Keep these tasks distinct from corpus v1 and the 15,600-row supplement.
The generator and `quantity-tasks-manifest.json` describe exactly what
was produced; generated JSONL lives on the VPS, not in Git.

| Training stream | Records |
|---|---:|
| Exact scalar expressions | 40,000 |
| Additional paraphrase families | 8,000 |
| Real UD sentences | 12,544 |
| Explicit movement/reference examples | 6,000 |
| Descriptor co-area pairs | 939 |
| Word-to-area support sets | 431 |
| WordNet candidate senses | 682 |
| Authored area contrasts | 130 |
| Compound quantity candidates | 46 |
| Total | 68,772 |

The 6,400 numeric diagnostic rows and 4,078 UD dev/test sentences are
not training records. Numeric operands are disjoint between train and
held-out splits; familiar wording and novel wording are evaluated
separately. Exact rational arithmetic provides programmatic supervision,
not evidence that subjective degree words have an exact measured value.

Each movement row retains original entity names and a placeholder view,
with reference IDs and offsets in the original text. Sample either view
during training, but do not count both as independent evidence. For
sequential moves, B can be the same or a different target. Two successive
moves toward the same B with coefficients a and b have effective
coefficient a+b-ab. Common-origin additive displacement is an explicitly
marked exploratory operation, not current product semantics. Do not
infer simultaneous movement from a bare conjunction. Reference expressions
("half that amount", "the same target") have explicit antecedent labels.
No final coordinates or unresolved cultural/temporal transformations are
invented. Known v1 identity and family holdouts are respected for these
movement records; exact cross-corpus duplication remains unverified.

WordNet full-form candidate senses preserve glosses, related forms, and
antonyms without choosing a musical sense automatically. Co-area pairs
are related evidence, not synonym identity. Area contrasts preserve the
original authored notes. Missing associations are unknown, not negatives.
None of this establishes artist- or track-level descriptors without the
missing raw harvest and frozen geometry.

### Measured pilot results

The two standalone pilot scripts consume the existing frozen 12D Potion
table from the compressed checkpoint. They train fresh heads; no existing
operand/magnitude/scope weights were modified. Set POTION_SNAPSHOT,
LUCERO_CHECKPOINT, LUCERO_TASKS and optionally IDIOTO_PATH, then execute
quantity_pilot.py screen / confirm / paraphrase or dependency_pilot.py
screen / confirm from an experiment output directory. Use IDIOTO 1.3.0
and the actual checkpoint identified in the results file.

- Quantity: six 48-update screens, followed by three 300-update seeds.
  The winning 22,923-parameter head predicts soft weights over a fixed
  bank of arithmetic functions using parsed input numbers. Mean familiar
  frame held-out MAE .00364, sign accuracy 1.0; novel wording MAE .954.
  This is a function selector, not full language understanding, and
  explicit arithmetic parsing remains a necessary deterministic baseline.
  A matched 300-update seed-17 paraphrase ablation worsened novel MAE
  .935 -> 1.566 and fresh challenge MAE 1.001 -> 2.112. More generated
  examples are not automatically better. Dropout .5 also lost at short
  fidelity; longer matched-update/epoch experiments are needed.
- Dependency: four 48-update screens, then one 240-update selected run.
  Attention (49,073 parameters, .25 dropout) beat local context alone
  on dev labeled attachment .200 vs .189 at short fidelity. Selected
  test UAS .456, coarse LAS .362 on 6,967 tokens. The model predicts
  heads and labels using original tokens, no gold POS or arcs at inference.
  Relation labels are coarsened; subject/object/root are syntax, not
  semantic role labels. Gold heads are used for label training, predicted
  heads at evaluation. Longer sentences were excluded. This is not a
  production parser, and no demonstrated transfer to Lucero yet.

Next comparative campaign: pretrain a disposable dependency arc/label
head sharing the actual Lucero trunk; freeze the other heads for exact
scalar pretraining; compare joint vs alternating updates; retain an
explicit numeric parser and weak interval/ordinal loss for lexical
quantities, including abstention for unsupported scope. Test raw and
placeholder views with matched sampling and musical grounding separately.
Do not tune on the already-inspected novel/challenge sets; create a new
locked natural-language benchmark. Separate candidate span supervision
from actual span extraction and evaluate both. The prior 550K deployment
budget remains the target; these standalone pilot sizes are not additive
production parameter commitments.

## Compact compiler: span extraction and profile bridge

Research measurements: [compact-compiler-results.json](compact-compiler-results.json).
The existing 107,818-parameter compiler (3D factorized lexical table
included, tokenizer/map excluded) is now preceded by a 4,418-parameter
relative-attention BIO tagger. It predicts origin, target, magnitude and
modifier spans directly, using fixed lexical sketches, external predicted
POS, position, and overlapping exact lexicon hints. It is not a literal
S/P/O parser. The POS tagger and dictionary have separate runtime costs.

- IDIOTO 1.3.0: five 48-update screens, then 360 updates on selected tagger.
  Exact spans: .99125 dev, .77875 origin-middle diagnostic; span F1
  .99684/.93584. Same 6,500/800/800 group-disjoint, masked-string-deduped
  compiler dataset; familiar templates are still synthetic. The diagnostic
  has already been inspected and is not a locked final test.
- All 15 nonempty combinations of derived/fusion, operand, magnitude and
  modifier parameter groups screened (24 updates), plus all+trunk.
  Output heads together selected by dev joint score, 120 recovery updates.
  End-to-end joint score at .1 alpha tolerance .5025 dev, .12625 diagnostic.
  No gold candidate spans in inference; incomplete candidate sets count
  as failures. Generalization remains inadequate.
- Slot-local explicit magnitude/direction evidence reduces exact-dose MAE
  from .15861/.52125 to .0000125/.00611 among completely extracted graphs.
  Two derived projections and learned gate (233 parameters) are worse:
  .000885/.00940. Prefer deterministic evidence for supported syntax;
  those synthetic targets inherit the same lexical anchor values. This
  does not establish human-calibrated subjective magnitude. Unknown,
  contextual, negated and constraint cases need distinct semantics.
- SimHash 64-bit character 2/3-grams (Hamming <=12, runner-up margin >=4)
  covers .408 of 3,619 synthetic typos, precision .991. The guarded
  single-edit index covers .950 with no synthetic errors; 4/244
  challenging held-out real words falsely corrected. Keep spelling
  suggestions slot-local, never silently rewrite artist identity.
- The atlas `profile` range section contains metadata, not W² coordinates.
  Reconstructed normalized W² artist rows from the union of the previous
  doctrine-weighted topology halves. Of 800 diagnostic queries, 138
  qualified for exact-name-resolved explicit artist movement without
  predicted modifiers or areas. 80 randomly sampled qualified queries
  were projected; all 80 had matching origin/target MBIDs and signed
  alphas, and none omitted gold modifier bindings. Sequential affine
  arithmetic, no nearest-neighbor search or fitted word/area geometry.
  This is restricted-subset feasibility, not whole-query accuracy.

The combined learned parameter budget is 112,236 including lexical
factors and front end (no learned magnitude gate). Source scripts,
weights, generated data and complete outputs are preserved in the VPS
research cache, `lucero/potion-400k`; hashes in the results file. The
bridge is not integrated into the web parser. Before deployment: recover
the raw word harvest; implement a portable feature/resolver path;
evaluate a new natural-query holdout, modifier transforms, reference
resolution and out-of-vocabulary entities; measure real resource cost;
do not silently execute incomplete or unresolved graphs.

### Runtime integration

The selected checkpoints and standalone raw-query inference now live
in `semantic/lucero` (see its README). The learned model returns
unresolved proposals rather than executing uncertain operations.
The canonical web parser supports explicit sequential movement and
preceding-dose/target references, preserving the existing AST contract.
The runtime area dictionary is generated from 119 authored concepts
and 470 resolved exemplar records; CI checks generation parity.
Corpus replay with fixture identity lookup: 5,046/5,046 supported
sequential graphs exact; 954/954 unsupported common-origin sums
abstained. This is a synthetic corpus check, not independent validation.
The full word harvest and production profile_embedding snapshot are
still unavailable locally. Browser inference integration is not yet
implemented.
