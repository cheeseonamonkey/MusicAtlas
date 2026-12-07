# Sparse Migration Design — profile_embedding goes sparse

Design only, 2026-12-07. No repo edits. Sources read for this design:
`scripts/embeddings.py` and `web/graph.js` on `main` (read-only via the
Contents API), EIGENVECTOR-PROFILE-CHECK.md, DENSE-FIX-CHECK.md,
GEOMETRY-VALIDATION.md. Status labels follow the house discipline:
MEASURED numbers are cited from those documents; everything about the
new construction is PREDICTED or ESTIMATE and labelled as such.

## 0. Why, in one paragraph

Every dense route to the profile geometry has now failed measurement.
At width 96 against exact W² rows (MEASURED, DENSE-FIX-CHECK): shipped
U·√λ eigenvectors RV 0.451 / NN@10 4.13; U·λ under the shipped basis
RV 0.675; U·λ fully converged RV 0.600 — *worse* than the sloppy basis,
which convicts the method, not the numerics. The validated geometry is
the **sparse top-96 truncated W² profile row** (RV 0.833 / NN@10 6.98 /
LOO 34.9% at 96; 0.863 / 7.27 at 128): each artist keeps their own 96
largest shared-neighbour entries, and the information lives in *which*
artist-columns those entries sit on. A sparse row cannot be encoded in
the published dense `profile_embedding` section (a shared 96-coordinate
basis), and `web/graph.js` `arithmetic()` consumes that section as a
dense coordinate vector. This document designs the coordinated change:
sparse payload, exact build-time neighbour extraction without Annoy,
hybrid sparse/dense client algebra, and the signals combination that
replaces concatenation — with the evaluator's semantics preserved
exactly wherever preservation is well-defined, and the one place it is
not (division, §3.5) named and fenced.

## 1. Payload schema for sparse profile rows

### 1.1 Idiom reuse

The repo already has a sparse section: `neighbors`, written by
`write_neighbors` in the static-index Pack format — blocks of 512 rows,
each block one JSON object whose variable-length payloads ride as
base64 byte strings next to a per-row `counts` array:

```
{"counts":[c,...], "indices":"<base64 int32 LE>", "scores":"<base64 int8>"}
```

The sparse profile section copies this shape exactly, with `values`
for `scores` and a per-row quantisation `scales` array borrowed from
`write_embedding`:

```
profile_embedding block (block_size 512):
{"width": 96,
 "counts":  [c_0..c_511],              // support size per row, 0..96
 "indices": "<base64 int32 LE>",       // concatenated column ids
 "values":  "<base64 int8>",           // concatenated quantised values
 "scales":  [s_0..s_511]}              // per-row scale, as write_embedding
```

Row r's entries are `indices[off_r : off_r + c_r]` with
`off_r = sum(counts[:r])`, values `values[off_r + k] * scales[r]`,
where `scale = max|row| / 127` (0 for empty rows) — the same
quantisation contract as the dense sections, whose measured cost is
nil (RV identical to 3 decimals before/after, both checks). Profile
values are W² entries, hence non-negative; quantised values land in
0..127.

Two ordering rules, both load-bearing:

- **Indices ascending within each row.** This is what makes the
  client's two-pointer merge intersection (§3) and binary search
  possible, and it makes the payload delta-friendly for the gzip pack
  layer. (The dense writer's row-major order has no analogue here;
  magnitude order is a build-time concern only — top-96 selection
  happens before sorting for storage.)
- **Rows are the exact validated construction**: the artist's W² row
  over the doctrine-weighted symmetrised adjacency (GEOMETRY_WEIGHTS
  as shipped: collaborations 1.0 / production 0.8 / memberships 0.6 /
  professional 0.4 / covers 0.25), truncated to its 96 largest entries,
  then L2-renormalised — the `topk_rows` construction
  GEOMETRY-VALIDATION and both checks measured. No thresholding, no
  approximation: the stored row *is* the validated row, up to int8.

Section registration: same section name `profile_embedding`, manifest
`encoding` becomes `"sparse-topk-b64"`, the `dim` field is replaced by
`"width": 96` (a support cap, not a coordinate count). The client gates
on `encoding` (§5.3). Isolate / zero-evidence artists have count 0 —
the sparse spelling of today's zero row, and the client's
"no embedding in this snapshot" path keys off it unchanged.

### 1.2 Byte-size estimate (ESTIMATE)

Per stored entry: 4 bytes index + 1 byte value = 5 bytes. Per row:
one float in `scales` (~8–10 bytes as JSON text) + one int in
`counts` (~2–4 bytes). Total is governed by the population support
distribution, which is currently UNMEASURED at population scale (the
validation's "exact rows average 4,717 nonzeros" is over a
degree-stratified sample and does not transfer). Scenarios over
1,595,768 rows:

| Mean support after top-96 | Total entries | Payload | + scales/counts JSON |
|---|---|---|---|
| 20 | 31.9M | 160 MB | ~185 MB |
| 35 | 55.9M | 279 MB | ~305 MB |
| 96 (every row saturated) | 153.2M | 766 MB | ~790 MB |

Central expectation ~200–300 MB raw. The saturation row is a bound,
not a forecast: median artist degree is 3, and a row's support is
bounded by its exact W² support, so the low-degree majority cannot
saturate; saturation concentrates in hub-connected rows. For scale,
the dense width-96 section it replaces is 153 MB (1,595,768 × 96 ×
1 B) and the dense width-128 section was 204 MB. The gzip pack layer
compresses clustered int32 index streams well; the shipped size is
expected at or below the raw figure, plausibly ~120–200 MB
(ESTIMATE). Either way this is parity-or-better against the dense
section in the Pages budget, not a blow-up — and unlike the dense
section it shrinks automatically if a future width decision lowers
the cap.

The build should log the realised total nnz and mean support (one
line in the manifest, §5.1) so the next size conversation is MEASURED.

### 1.3 Range-request behaviour

Unchanged in shape. The client's store adapter already fetches whole
512-row blocks via `blocks(section, [blockIdx])` against the
range-addressable gzip packs, and `embeddingRow` slices one row out of
a fetched block. The sparse reader does the same: fetch the block,
prefix-sum `counts` to the row's offset, slice `indices`/`values`.
Block payload at the central estimate is ~55 KB (512 rows × ~21
entries × 5 B) versus 49 KB for a dense width-96 block — the same
request granularity, the same coalescing/LRU behaviour, no new
transport surface. The arithmetic scorer fetches candidate rows
exactly as today (one block fetch per candidate block, cached by the
store), so a ~50–100-candidate scoring pass touches the same number
of blocks as now.

## 2. Neighbour extraction without Annoy

### 2.1 What is being computed

The `neighbors` section's contract does not change: per artist, up to
50 neighbours best-first, int8 scores = round(cosine × 127), no self,
count 0 for isolates. What changes is the cosine: today it is the
joint profile+signals cosine extracted approximately by an Annoy
angular index over dense joint vectors; under this design it is the
**same joint cosine, computed exactly** from the sparse profile rows
and the dense signals rows via the decomposition in §4.1. Annoy is
retired entirely — it indexed only the joint vector, and nothing else
in the script uses it (the spectral `embedding` section is written
but never Annoy-indexed).

### 2.2 Algorithm: inverted-index accumulation, norm-aware by construction

Build the truncated profile matrix P (CSR, rows unit-norm) once, then:

1. **Transpose once** (counting sort, O(nnz)): for each column k, the
   posting list of (row, value) pairs whose top-96 contains k.
2. **Accumulate**: for each query row q, candidates are the union of
   the posting lists of q's ≤96 support columns; accumulate partial
   dots `acc[j] += P[q,k] · P[j,k]` over shared columns only.
3. **Combine and rank**: joint score from the §4.1 formula (sparse dot
   plus the signals term, divided by the two joint norms), keep
   top-50, quantise, write in the existing `neighbors` schema.

Why this satisfies the norm-awareness requirement: GEOMETRY-VALIDATION
§2c disqualified the raw-dot prefilter because in *exact* space
profile norms grow with degree, so unnormalised dots are a hub
lottery (81.7% of held-out exemplars missed). Here there is no
prefilter to be fooled: rows are renormalised at truncation time, so
the accumulated dot over shared support **is** the profile cosine,
and the candidate set is *complete* — any artist sharing no support
column with q has cosine exactly 0 and cannot belong in a top-50
unless q's whole component scores 0. The result is exact top-N over
the published representation, which is strictly stronger than what
Annoy delivered (approximate, forest-parameter-dependent). The
self-check's recall test upgrades accordingly (§5.1).

### 2.3 Cost (ESTIMATE, with the cost model stated)

The accumulation cost is `Σ_k |posting(k)|²` — each column's posting
list is touched once per query row that contains it. This is
hub-dominated: a column like Hatsune Miku (degree 3,353) sits in many
rows' top-96, and its term is quadratic in that count. The design
therefore splits columns at a posting-length threshold T
(recommended T = 20,000, a build-time constant):

- **Light columns** (|posting| ≤ T): straightforward accumulation.
  Cost ≤ T × nnz(P); at the central nnz estimate (~50M) that bound is
  loose — the realised cost is set by the actual posting distribution,
  whose median is tiny (most artists appear in few rows' top-96).
- **Heavy columns** (|posting| > T): there can only be few (each
  consumes > T of the ≤153M entry budget; realistically dozens). A
  pair whose *only* shared columns are heavy has its dot bounded by
  `Σ_{heavy k ∈ supp(q)} P[q,k] · max_j P[j,k]`, computable per query
  in O(|supp q|). If that bound cannot reach q's current 50th-best
  score from light accumulation, heavy-only pairs are pruned with
  exactness intact (a MaxScore-style bound); surviving pairs get
  their heavy contributions added exactly from the posting lists.

Expected wall-clock: the same order as one sparse Gram pass over P —
minutes to tens of minutes on the workflow runner, replacing both the
Annoy build (1.6M items × 8 trees) and its per-item queries, and the
profile range finder disappears entirely (§5.1), so the embeddings
run gets *shorter* overall (PREDICTED). Memory: postings are P's own
nnz in transposed order (~50M × 8 B ≈ 400 MB) plus a sparse
accumulator per query block — comfortably inside the script's
existing "a few GB" envelope.

**Pre-flight instrumentation (recommended, cheap):** before the full
pass, the script computes and logs nnz(P), the heavy-column count at
T, and `Σ|posting|²` for light columns from the transposed index
alone. If those numbers ever come back pathological on a future
snapshot, the run aborts *before* the expensive pass with the
diagnosis in the log, rather than burning the run.

### 2.4 Does Annoy survive on a derived dense sketch? No.

A sketch (e.g. the converged U·λ factor, or a random projection of
the sparse rows) used only for candidate generation, with exact
sparse re-ranking, would reintroduce exactly the failure mode §2c
measured: any approximate candidate funnel can miss the true
neighbours, and the miss rate concentrates on the sparse majority.
DENSE-FIX-CHECK already supplies the fidelity evidence such a sketch
would have to beat and doesn't: the best dense factor of this
operator sits at RV 0.600–0.675 against the ship bar of ~0.80. Since
exact extraction (§2.2) is feasible at acceptable cost, a sketch
would need to demonstrate, on the GEOMETRY-VALIDATION battery,
candidate recall@200 ≥ 99% against exact sparse top-50s across
degree strata — evidence no measured dense representation is close
to providing. Recommendation: no sketch, no Annoy, exact only. If a
future snapshot makes exact extraction genuinely infeasible, that
recall bar is the admission price, stated in advance.

## 3. Client algebra over sparse vectors (web/graph.js)

### 3.1 Representation

A profile row decodes to `{idx: Uint32Array, val: Float32Array}`,
indices ascending, values already dequantised and unit-norm as
stored. But the running vector of an expression is **not** purely
sparse: today's evaluator operates on the joint vector (profile ++
scaled signals), and ops act on the signals coordinates too
(differentials move them, Hadamard multiplies them, the popularity
axis pushes one of them). The faithful sparse-era representation is
therefore a **hybrid vector**:

```
{ idx, val,          // sparse profile part (support grows under ops)
  sig: Float32Array  // dense signals part, length sigDim, pre-scaled
                     // by nn_scale exactly as today's joint() does
}
```

`joint(id)` becomes: sparse profile row + `signals row × nn_scale`
in the `sig` slot. Every operation below is defined per part; the
profile part is sparse, the signals part is the same dense arithmetic
the client does today, coordinate for coordinate. Norms combine as
`‖v‖² = ‖v.val‖² + ‖v.sig‖²`, which is exactly today's joint norm.

Support growth is bounded and small: a stored row has ≤96 entries; a
seed centroid's support is the union of its seeds' supports (seeds
per direction ≈ 4 — 471 exemplars over 119 areas — so ≤ ~384,
typically far less after overlap); each artist op adds ≤96, each
direction op ≤ the centroid's support. Expression lengths are a
handful of ops, so a running vector's support stays in the low
thousands worst case. All costs below are trivially in the
microsecond–millisecond range; the current dense code loops over
width ≈ 110 per op, so this is parity, not a performance project.
The win is exactness and fetch size, not speed.

### 3.2 The operations

Let S(v) denote support, and all merges are two-pointer over
ascending indices, O(|S(a)| + |S(b)|).

- **Cosine / dot** `⟨a, b⟩`: merge-intersect the profile parts, sum
  products over shared indices; add the dense signals dot
  `⟨a.sig, b.sig⟩`. Cosine divides by the combined norms. For two
  stored rows this reproduces §4.1's formula exactly.
- **Centroid of seeds** (area point): union-merge the seeds' sparse
  parts, summing values, divide by the seed count (missing = 0, as
  today's dense mean over zero-padded coordinates); signals part is
  the ordinary dense mean. Untruncated (see open question Q4).
- **Relative displacement** `A' = A + α(B − A)`: per part,
  `v += f · (target − v)` with f and sign exactly as `applyOps`
  computes them today (toward: f = magnitude; away: negated; artist
  and direction ops share the code path, as now). Sparse part:
  union-merge, entries only in the target enter with value
  `f · target`, entries only in v scale by `(1 − f)`. Support after:
  |S(v) ∪ S(target)|. Toward at magnitude 1 lands exactly on the
  target — the stored row or centroid, bit for bit up to float
  rounding — preserving the semantics the areas-unification rewrite
  established.
- **Scale combine** (`*` scalar / dosage): multiply both parts. No
  support change.
- **Add / subtract** (raw artist `+` / `−`): union-merge with
  `sign × magnitude × p`, as today.
- **Hadamard** (artist × artist): profile part = **intersection** of
  supports, values multiplied (an index absent from either side is a
  zero coordinate, and the product is zero — dropping it *is* the
  dense result); signals part = elementwise product, as today. Then
  renormalise the hybrid to the entry scale, exactly as today's
  `renorm(v, scale)` where `scale` is the running vector's norm on
  entry to `applyOps`.
- **Divide**: see §3.5.
- **Popularity axis**: signals part only — a push along the
  popularity coordinate, scaled by the entry norm, as today. The
  documented exception survives untouched because the signals block
  survives untouched.

### 3.3 Scoring

The result-ranking pass keeps its current shape: exact cosine over
the union of the operands' precomputed neighbourhoods (the pool from
the `neighbors` section, whose schema is unchanged), operands and
direction seeds excluded, top 20 returned. Only the per-candidate
scoring changes: fetch the candidate's hybrid vector, compute the
§3.2 cosine against the unit-normalised running vector. The comment
in today's code — "Blends are dominated by their denser side; that
is the geometry, not a bug" — remains true verbatim.

### 3.4 What the numbers will look like

One visible difference, worth stating before anyone files it as a
bug: exact profile rows are non-negative, and every signals field is
non-negative (shares, one-hots, popularity, script bit), so sparse
joint cosines live in [0, 1]. The dense eigenvector space
*manufactured* negative similarities (pairwise min −0.63 MEASURED;
the converged λ space contains a pair at −1.000). After migration,
arithmetic scores are all ≥ 0 and "opposite" results stop appearing —
because in the validated geometry antipodes do not exist.

### 3.5 Division — the one place "preserve exactly" needs a ruling

Today's divide divides coordinate-wise by p with a clamp: coordinates
where |p[k]| ≤ 1e-6 divide by ±1e-6 instead, then renormalise to the
entry scale. In dense eigenvector coordinates p[k] is essentially
never near zero, so the clamp is dormant and divide behaves as a
smooth ratio. In sparse space, p has exact zeros on ~99.994% of
coordinates *by construction*. The literal formula still computes —
on the sparse representation it touches only S(v) (coordinates where
v is zero stay zero), dividing shared-support entries by p[k] and
multiplying unshared entries by 1e6, then renormalising — but its
*character* changes: after renormalisation the unshared mass
dominates, and sparse divide behaves approximately as "v with p's
support relatively suppressed," not as a ratio. No implementation
choice avoids this; it is a property of exact zeros, not of the
encoding.

Design position: implement the **literal formula** (same clamp, same
renormalisation, restricted to S(v) — which is the dense formula,
since dense coordinates outside S(v) contribute 0/d = 0). The
formula is preserved exactly; the emergent behaviour difference is
documented here and in the code comment, and a parser/evaluator
fixture pins a divide expression's sparse result so the behaviour is
a tested decision, not a surprise. Whether divide *should* be
redefined over the intersection only is open question Q1 — it is a
semantics change and belongs to the user, not to this migration.

## 4. The signals problem

### 4.1 The replacement: metric-level combination, algebraically exact

Today: neighbours and arithmetic use the joint vector
`[profile, s · signals]` with profile rows unit-norm and s =
`nn_scale` derived per snapshot so the signals block's average
row-norm over live artists is 10% of the profile block's. Concatenation
needs fixed coordinate offsets, which sparse rows do not have.

Replacement: keep the `signals` section **completely unchanged**
(dense, small — sigDim ≈ 15–20 — same writer, same manifest fields,
same `nn_scale` derivation in the build), and define similarity
directly as the formula the concatenation computes:

```
joint_cos(a, b) = ( ⟨p_a, p_b⟩_sparse + s² · ⟨σ_a, σ_b⟩ )
                  / ( sqrt(1 + s²‖σ_a‖²) · sqrt(1 + s²‖σ_b‖²) )
```

This is not an approximation of the joint cosine — it *is* the joint
cosine, expanded: ‖p‖ = 1 for live rows gives
‖joint‖² = 1 + s²‖σ‖², and the cross term splits by blocks. The
"signals at 10% of profile norm" doctrine is preserved in exactly
its current sense: s is derived the same way, published in the
manifest the same way (`embeddings.signals.nn_scale`), and realised
through the same norm-share in the combined metric. At build time
§2.2's step 3 uses this formula; in the client, the hybrid vector
(§3.1) computes the identical quantity as a two-part dot. One
formula, two spellings, no drift.

### 4.2 Precisely what changes and what does not

Does **not** change:

- The signals fields, their construction (`build_signals` untouched),
  their per-snapshot coverage/skip behaviour, or the 10% norm-share
  target and its derivation.
- The joint cosine value for any pair of artists, up to the change
  of profile representation itself (eigenvector → truncated row) and
  int8 quantisation (measured free). Given the same profile rows,
  the metric is bit-comparable to today's definition.
- The popularity-axis exception in the evaluator (it lives entirely
  in the signals part of the hybrid vector).
- The `neighbors` section schema, score quantisation, and count
  semantics.
- Any artist with an empty profile row: joint cosine still reduces
  to the signals-only cosine scaled by the norms, exactly as a zero
  profile row behaves today. (Isolates still get count 0 in
  `neighbors` because extraction only indexes live rows — also as
  today.)

Does change:

- Neighbour *lists* become exact top-50s of the defined metric
  instead of Annoy approximations of it. No published baseline
  exists (the workflow has never run), so nothing user-facing
  regresses; the first published lists are simply the true ones.
- The realised-share self-check can no longer measure a joint
  vector's block norms (there is no joint vector); it is
  re-expressed in §5.1.
- Client code: `joint()` and the scoring loop manipulate the hybrid
  representation instead of one Float32Array. User-visible
  arithmetic behaviour is unchanged except §3.4's non-negativity
  and §3.5's divide character.

## 5. Migration surface

### 5.1 scripts/embeddings.py

- `embed_profile` is replaced by a truncated-row builder: form W²
  row-block-wise from the CSR adjacency (two sparse matvecs per
  block, W² never materialised — the same application pattern
  `embed_profile` uses today), take each row's top-96 by magnitude,
  renormalise. The range finder (`range_eig`) survives for the
  spectral embedding only; `OVERSAMPLE`/`ITERATIONS` remain its
  parameters. The PSD/eigenvalue assertions tied to the profile
  factor go away; in their place, truncation statistics (total nnz,
  mean support, saturated-row count) are logged and recorded.
- New writer `write_sparse_rows` beside `write_neighbors`, emitting
  §1.1's block schema; `write_embedding` continues to serve
  `embedding` and `signals`.
- `nearest_annoy` is deleted and replaced by §2.2's exact
  extraction (transpose, light/heavy accumulation, §4.1 combine,
  existing `write_neighbors` unchanged). The `annoy` import and the
  on-disk index lifecycle go with it. `--trees` stays accepted and
  is ignored with a log line (the workflow passes it; removing the
  flag is a separate tidy, Q6). `--dim` default becomes 96 and now
  means the support cap.
- `check()` updates: the section loop's payload assertions for
  `profile_embedding` become sparse assertions (block `width` ==
  cap; counts sum == indices/values payload lengths; indices
  strictly ascending and < n per row; scales finite; row count ==
  n). The norm-ratio check is re-expressed: with no joint vector,
  verify the *derivation* — recompute s from the stored signals and
  confirm the realised mean of s²‖σ‖² over live artists sits in the
  0.09²–0.11² band relative to unit profile norms (the squared form
  of the same 10% norm share). The written-top-1 recomputation uses
  §4.1's formula. The Annoy recall check is replaced by an
  *exactness* check: for a sample of live artists, recompute the
  exact top-50 from the in-memory P and signals and require the
  written rows to match (indices equal up to score ties, scores
  within int8 rounding) — a strictly stronger check than the one it
  replaces, possible only because extraction is now exact.
- Manifest: `sections.profile_embedding.encoding` →
  `"sparse-topk-b64"`, `dim` → `width: 96`;
  `embeddings.methods.profile_embedding` rewritten to describe
  truncated rows; `profile_eigenvalues_top` replaced by the
  truncation statistics; `neighbors.extraction` rewritten (exact
  inverted-index accumulation; no `n_trees`/`search_k`);
  `neighbors.source` wording updated to name the §4.1 combination.
  The docstring's section catalogue is updated to match — this file
  has a history of docstrings drifting from behaviour, and this
  change must not add to it.

### 5.2 web/graph.js

- New `sparseRow(section, id)` reader beside `embeddingRow`
  (which continues to serve `signals` and any dense section).
- `arithmetic()`: gate on `profile_embedding` presence **and**
  `encoding === 'sparse-topk-b64'`; a snapshot carrying the old
  dense encoding reports the not-published state rather than
  decoding garbage (see Q2). `joint()` returns the §3.1 hybrid;
  `applyOps`, `seedCentroid`, `axisVector`, and the scoring loop are
  rewritten over it per §3.2–3.3. The section header comment is
  updated: the points-and-areas doctrine text stands; the
  popularity-exception paragraph stands; a new paragraph records the
  sparse representation and §3.5's divide note.
- Nothing else in graph.js changes: search, path, neighbours,
  evidence, profile, mapLinks, generate are untouched — they never
  read the embedding sections.

### 5.3 web/arithmetic.js and the tab UI

No changes expected. The parser, AST shape, clause/chip rendering,
and suggestion machinery are representation-blind; the AST contract
(`parse(text) → {ast, clauses}`) is untouched, and every op the
parser emits maps to a §3.2 definition. This is a claim to verify in
staging (§5.5), not an assumption: the existing parser fixtures plus
a small set of evaluator fixtures (including the §3.5 divide pin)
run against the new `arithmetic()`.

### 5.4 Publish path

Per the embeddings.py docstring, sections register in the manifest
and `install-index.py` rewrites all sections generically, so a new
encoding under an existing section name needs no publish wiring.
**Step-0 verification, not assumption:** confirm `pages.sh` /
`publish-range.sh` do not enumerate section names or encodings
anywhere (the arithmetic tab's asset-list update touched file lists,
not section lists, but this design has not re-read those scripts);
if either does, it joins the change list with a one-line entry.
The embeddings workflow itself needs no changes (same entry point,
same inputs; `--trees` becomes a logged no-op per §5.1).

### 5.5 Staging, with CI verification at each step

1. **embeddings.py only** (sparse builder, writer, exact extraction,
   check, manifest). Verification: the script's own `check()` on a
   workflow run against the current snapshot — it now asserts the
   sparse payload shape and exact neighbour recomputation — plus a
   battery re-run on the *published artifact*: decode the written
   section and re-measure RV / NN@10 / LOO against exact W² on the
   geomval footing. Expected: the truncated-96 line (0.833 / 6.98 /
   34.9%) up to int8. This is the step that converts "validated
   construction" into "validated artifact."
2. **graph.js hybrid algebra**. Verification: `node --check`; the
   parser fixture suite (37 fixtures) and evaluator fixtures —
   including toward-at-1.0 lands on target, Hadamard support
   behaviour, the divide pin — run in the repo's test CI; the
   browser test (390×844, no horizontal overflow) is unaffected in
   layout but must stay green.
3. **Publish**: fire the embeddings workflow (user's step, as
   before), publish the new sections into the live index through the
   normal snapshot route. Until step 3 lands, the live snapshot has
   no embedding sections at all, so the tab's state does not change
   during staging.

### 5.6 The arithmetic tab, before and after

Before (today, live): sections unpublished → the tab shows its
explicit "Embeddings not published yet" state; parser, chips,
suggestions, and underlines all work. After: the same UI, unchanged
in every particular, with Compute returning results scored in the
validated geometry — non-negative scores (§3.4), blends and
differentials computed over the artists' actual shared-neighbour
entries, and neighbour pools drawn from exact top-50 lists. No
layout change, no new controls, nothing for the browser test to
re-learn.

## 6. Risks and open questions (recommended default on each)

**Q1 — Divide semantics.** The literal formula's character changes
under exact zeros (§3.5). *Default: ship the literal formula with
the fixture pin; redefine divide (intersection-only) only as a
separate, user-approved semantics change.* Risk if ignored: users
read a set-difference-flavoured result as a ratio. The code comment
and this document are the mitigation.

**Q2 — Section name vs new name.** Reusing `profile_embedding` with
a new encoding risks an old cached client decoding a sparse block as
dense. *Default: same name, encoding bump, client asserts encoding
and falls back to the not-published state on mismatch.* The site and
index deploy together per snapshot, so the window is a stale-cache
edge, and the assertion converts it from silent garbage to an honest
unavailable state.

**Q3 — Fixed cap 96 vs degree-adaptive support.** The validation
covers fixed top-k (96 and 128); an adaptive cap (e.g. support
proportional to evidence) is unmeasured. *Default: fixed 96, the
validated construction, no improvisation.*

**Q4 — Centroid support growth.** Seed centroids are stored nowhere
(client-computed per expression), so growth costs only per-op merge
time; with ≈4 seeds/area it is a non-issue today. If directions
ever carry dozens of seeds, centroids could reach thousands of
entries. *Default: no cap now; add a top-256-by-magnitude centroid
truncation only if seed counts grow, and measure before adopting.*

**Q5 — Extraction cost on a future, denser snapshot.** §2.3's cost
is quadratic in hub posting lengths; a denser snapshot could make
the light/heavy split work harder. *Default: ship the pre-flight
instrumentation (§2.3) from day one, so the first sign of trouble
is a log line with the diagnosis, not a timed-out run.*

**Q6 — The `--trees` workflow input becomes vestigial.** *Default:
keep the flag accepted-and-ignored in the script (zero workflow
change in this migration); remove the workflow input in a later
tidy if desired.* Risk of the alternative (removing both at once):
two more files in the blast radius of a geometry change.

**Q7 — int8 vs uint8 values.** Profile values are non-negative, so
uint8 would double quantisation resolution for free. *Default:
int8, the repo idiom* — both checks measured int8 quantisation as
cost-free at this width, and idiom consistency with `neighbors`
scores and `write_embedding` is worth more than resolution nobody
measured a need for.

**Q8 — Hutchinson-style norms are no longer needed anywhere.**
GEOMETRY-VALIDATION §2c estimated exact-row norms because exact
rows were never stored; truncated rows are stored with their true
norms (1.0 by construction). No question, recorded here so the
estimate machinery is not carried into the new code by habit.

**Residual risks, stated plainly.** (i) The population support
distribution is unmeasured, so §1.2's size and §2.3's cost are
estimates with stated models until the first run logs the truth;
both have headroom (Pages budget parity at the central estimate;
extraction abort-before-burn instrumentation). (ii) The battery
validates the *construction*; the artifact-level re-measurement is
staging step 1's job, and until it runs, "the workflow publishes
the validated geometry" remains PREDICTED, not MEASURED. (iii) The
sparse space is a *different geometry* from the dense one the tab
was originally built against — every number the tab shows will
differ from what a dense run would have shown. That is the point
of the migration, but it means there is no meaningful before/after
score comparison to sanity-check against; the battery is the only
arbiter, which is why step 1's artifact re-measurement is a gate,
not a formality.
