# MusicAtlas — deep bug hunt (2026-12-06)

Second pass, current remote code of `cheeseonamonkey/MusicAtlas` at HEAD
`cf63da84`, read read-only via the GitHub connector. Nothing executed,
nothing modified. Findings B1–B11 and R1–R8 of `REVIEW.md` are **not**
repeated here; everything below is new. "Proven" = the failure follows from
the code as written; "suspected" = mechanism proven, trigger depends on
data/deployment facts outside the code.

---

## H1 — `allowed()` legacy branch ignores the edge entirely for numeric filters — correctness, medium, proven

`web/graph.js` (line 73):

```js
const allowed=(w,filter)=>categorical
  ? !!(w&(typeof filter==='number'?filter:filter?23:31))
  : (typeof filter==="number"?!!(filter&8):!filter)||!!(w&1);
```

In the non-`category-v1` branch, when `filter` is a number the predicate is
`!!(filter&8) || !!(w&1)` — a constant derived from the *filter*, OR'd with
bit 1 of the weight. Concretely:

- mask with bit 8 set (e.g. the default 31, or 23): **every** edge is
  allowed, whatever its category — the category filter silently does
  nothing in `path()`, `neighbors()`, `generate()` and `mapLinks()`.
- mask without bit 8 (e.g. strict 23 is *with*… no: 23 = 10111b has bit 8
  clear — 23&8=0): predicate reduces to `!!(w&1)`, i.e. only legacy
  bit-1 (non-cover) edges, again regardless of which other categories the
  user selected.

This is reachable, not just dead text: `scripts/static-index.py` still
emits `edge_encoding:"strict-v1"` for any version≠3 export, and
`graph.js`'s `categorical` flag + `witness=w>>>1` branch exist precisely
to serve such manifests. Anyone deploying a v2 export (or a future
encoding rename that misses this flag) gets a client whose category
toggles lie. The boolean-filter sub-branch (`!filter`) is also inverted
relative to the categorical branch's convention (there `true`→strict 23,
here `!filter`→allow-derived-from-nothing). Fix: the legacy branch should
mirror the categorical one — `!!(w & (typeof filter==='number'?filter:filter?0:1))`
with whatever the legacy bit semantics actually are — or the legacy path
should be deleted outright (extending REVIEW R4) so a non-category-v1
manifest fails loudly instead of filtering wrongly.

## H2 — Topology weights have a hard 32-bit ceiling in the client; no builder asserts it — latent correctness, medium, proven mechanism

Weights are manufactured in Python with unbounded ints
(`scripts/topology.py`: `(w<<5)|bit`, where `w` is a witness-table index)
and stored as JSON numbers. The client recovers the parts with 32-bit
bitwise operators (`web/graph.js` line 74 and `allowed()`):

```js
const witness=w=>w>>>(categorical?5:1);   // and w&31 in allowed()
```

`>>>`/`&` first coerce the operand with ToUint32. The encoding is safe
only while `witnessIndex < 2^26` (67,108,864): at that point
`(w<<5)|bit` reaches 2^31 and the coercion starts wrapping — witness
lookups resolve to the wrong evidence rows and category tests read the
wrong bits, **silently**, for exactly the highest-witness (most prolific)
artists' edges first… in fact for whichever edges carry large witness
indices. No stage of the pipeline asserts the bound: not `static.go`
(evidence interning), not `static-index.py`, not `topology.py` (which
*extends* the witness table with temporal witnesses, growing the index
space further). Today's distinct (kind, title, source, category) tuples
are presumably in the low tens of millions, so this is headroom, not a
live fire — but it is a cliff edge with no fence and no gauge. One
`assert max_witness < 2**26` in `topology.py` converts it from a silent
corruption mode into a build error.

## H3 — Cache API range entries are trusted on byte-length alone and never invalidated on decompression failure — client cache, low–medium, proven control flow

`web/graph-client.js`, `blocks()` group request (lines 62–72):

```js
const hit=await disk.match(key);
if(hit){const bytes=await hit.arrayBuffer();
  if(bytes.byteLength===g.end-g.start)return bytes;   // served, no other check
  await disk.delete(key)}
```

and after a network fetch:

```js
if(disk&&bytes.byteLength<=262144){await disk.put(key,new Response(bytes)); …}
```

Two consequences:

1. **Validation bypass on hits.** The network path validates status 206,
   exact length, *and* the `Content-Range` header, with a 2-attempt
   retry. The disk path validates length only and returns before any of
   that. The key is the pack URL + `?range=…`; correctness therefore
   rests entirely on the assumption that bytes at a versioned pack URL
   never change. That assumption is exactly what a re-uploaded release
   asset under the same tag, or a `publish-range.sh` rerun against a
   rebuilt index whose install digest didn't change the path for an
   unchanged-prefix file, would violate — and length will usually still
   match, because block layout is stable. The result is not an error:
   the wrong block JSON parses fine and the graph silently serves wrong
   neighbours/witnesses for those blocks.
2. **Sticky poison.** If cached bytes are length-correct but corrupt
   (truncated gzip member from a mid-deploy read, storage corruption),
   `unzip()` throws in the member job, the operation fails — and the
   disk entry is *not* deleted (deletion happens only on the
   length-mismatch branch). Every subsequent visit re-reads the same bad
   entry and fails the same way until the entry ages out of the 64-key
   FIFO or the snapshot rotates. The retry loop can't help; it lives in
   the network path the hit bypassed.

Fix sketch: on any `unzip`/parse failure of a block, delete the
corresponding disk key(s); and/or store a cheap checksum (e.g. first-4-bytes
+ length is already there — a CRC of the member in the index would be
stronger) — minimally, treat a decompression failure as a cache miss and
fall through to the network path once.

## H4 — Exclusion policy is normalised differently in the Python and Go ingestion doors — data consistency, medium–low, proven

The recording-prefix exclusion and the junk-name exclusion are applied
twice, with different normalisation:

- `scripts/bulk_relationships.py`: `key(s)` =
  `" ".join(NFKC(s).casefold().split())`, and `normalize_fact()` tests
  `key(title).startswith(recording_prefixes)`; `actor()` additionally
  drops participants whose `key(name)` is in
  `{"[unknown]", "[anonymous]", "[no artist]", "various artists", …}`.
- `relation.go`: `excludedRecording()` tests
  `strings.HasPrefix(strings.ToLower(strings.TrimSpace(title)), prefix)`
  — no NFKC, no casefold (ß never becomes ss, full-width characters never
  fold), no internal-whitespace collapse. Go has **no equivalent of the
  `actor()` name blocklist at all** (`valid()` checks roles/ids only;
  `excludedArtist()` consults only the `exclusions.json` artist map).

So a fact whose title begins with a prefix in a compatibility/full-width
form, or with doubled internal spaces before the prefix word, or a seed
fact crediting "[unknown]"/"Various Artists" as a participant, is dropped
by the bulk door and admitted by the Go door (seed/Wikidata facts are
ingested through Go `ingest` — and, per `corpus.py`, seed facts are part
of the canonical corpus). REVIEW R2 noted the policy is duplicated; this
is the concrete divergence: the two implementations do not decide the
same facts. It also compounds REVIEW B8 (different clique caps): door
choice currently changes prefix exclusion, name exclusion, *and* clique
caps. Moving the prefix list *and* the name blocklist into
`exclusions.json` with one specified normalisation (NFKC + casefold +
whitespace-collapse, named in the file) and having Go implement exactly
that is the durable fix.

## H5 — Artist display name is last-writer-wins across ingestion order — data quality, low–medium, proven mechanism

`graph.go` `ingest()`:

```sql
INSERT INTO artist VALUES(?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name
```

executed for **every participant of every fact**. An artist's stored
name is therefore the spelling used by whichever fact was ingested
*last* — and `scripts/corpus.py` fixes that order as: bulk priority
shards, bulk longtail shards, then seed facts. A seed fact that credits
an artist under a variant spelling (transliteration, "feat."-era
stylisation, a former name) renames the artist for the whole atlas:
`static.go` exports that string as `artists[].name`, `search-index.py`
builds the primary term and the display name from it, and the UI shows
it everywhere. Findability survives (all credited spellings are in the
alias table and become search terms), so the failure mode is purely
presentational — the atlas can end up titling a well-known artist by an
obscure credited variant, and the choice changes if shard order changes.
Nothing in the pipeline ever consults a canonical name source (the
MusicBrainz artist table's `name` is available to both bulk loaders but
is never written to the artist table as authoritative). Fix: only set
the name on first insert (`ON CONFLICT(id) DO NOTHING` for the name, or
upsert from a dedicated artist-name pass), letting facts contribute
aliases only.

## H6 — The two directions of a timeline relationship can carry different witnesses — projection consistency, low, proven

`scripts/topology.py` merges timeline witnesses with

```python
for dest,_,rid,kind,*_ in next(timeline,[]):
    if bit:pairs.setdefault((dest,bit),extra[rid])
```

per artist row, independently for each endpoint. `people.py` stores each
relationship in *both* endpoints' timeline rows (as "out" and "in"), and
an artist's row lists repeated tenures of the same relationship (the
extract deliberately preserves repeated tenures) in file order. For a
pair with two tenures — member leaves and rejoins — artist A's row may
list tenure 1 first while artist B's row lists tenure 2 first (the rows
are built from independent passes over the assertions file), so
`setdefault` installs tenure 1 as the A→B witness and tenure 2 as the
B→A witness. Both are genuine assertions, so no edge is *wrong*; but the
projection's stated invariant — one witness per (pair, category) — is
quietly violated in spirit: the two directions of the same connection
cite different evidence records, and `describePath`/evidence display will
show different dates/sources depending on the direction the user
searched. Deterministic per build, arbitrary per data order. A
canonical choice (e.g. lowest rid, or earliest begin) applied in
`people.py pack` when emitting rows, or a `pairs` update rule in
`topology.py` that takes `min` by rid instead of first-wins, closes it.

## H7 — Partially built indexes fail as `NaN` block ids instead of a clear error — pipeline fragility, low, proven

`web/graph.js` `rows()`:

```js
const n=manifest.sections[section].block_size;
const keys=ids.map(i=>Math.floor(i/n)),data=await blocks(section,keys);
```

`block_size` is stamped onto sections by the *post-processing* scripts
(`people.py` for profile/timeline, `topology.py` for topology/witness),
not by `static-index.py` itself — its own `finish()` calls for witness
omit it. An index directory produced by `static-index.py` alone (a
natural thing to do when testing, and the pipeline has no single driver
that enforces the full sequence — REVIEW R5) yields a manifest whose
witness section has `block_size: undefined`; every `rows('witness', …)`
then computes `Math.floor(i/undefined) = NaN`, and `blocks()` throws
`Invalid graph block witness:NaN` on the first hydrate — a confusing
runtime failure far from its cause. Either `static-index.py` should
stamp `block_size` for every section it finishes (it knows the chunk
sizes: WITNESSES=128 etc.), or `rows()` should throw a named error when
`block_size` is missing.

---

## Search-normalisation audit (the Yo-Yo Ma class), item by item

Builder (`scripts/static-index.py` `norm()` + `scripts/search-index.py`
`normalize()`) vs client (`web/graph.js` `norm()`/`rawNorm()`):

- **NFKC**: both apply it (Python `unicodedata.normalize`, JS
  `String.prototype.normalize`). Same.
- **Case**: Python `.lower()` vs JS `toLowerCase()`. Both are the
  Unicode default (context-sensitive final-sigma in both). No divergence
  found for Latin/Greek/Cyrillic repertoires.
- **Dash set**: identical character class on both sides
  (`[-\u2010-\u2015\u2212]`), applied to the same two variants (spaced and
  compact) — the builder indexes both, the client queries the spaced
  form and reaches compact terms when the user types the compact string.
  Symmetric.
- **Empty-after-dashing fallback**: both fall back to the undashed
  normalised string. Symmetric.
- **Whitespace collapsing — one real, if exotic, divergence (suspected,
  very low):** the builder collapses with Python `str.split()`, which
  splits on U+0085 (NEL) and U+001C–U+001F in addition to the usual set;
  the client collapses with JS `\s+`, which does *not* include those,
  but *does* include U+FEFF, which Python's `split()` does not treat as
  whitespace. A name containing NEL, a file/group separator, or a BOM in
  the middle would normalise to different terms on the two sides and be
  unfindable by its own name. Population in a music corpus: vanishingly
  small, but it is exactly the Yo-Yo Ma failure *shape* (builder/client
  asymmetry), and `search-index.py`'s self-verify cannot catch it
  because it verifies with the builder's own normaliser. A shared test
  vector file (name → expected term) consumed by both the Python verify
  and a JS test would close the whole class, not just this instance.
- **Directory keying**: builder files are keyed by the first code point's
  UTF-8 hex (`search-index.py`); the client computes the same via
  `key()` on the first code point. UTF-16BE sort order is
  code-point-order-preserving (including astral characters), so the
  builder's `groupby` on first code point and the client's binary search
  over `[lo, hi]` block boundaries are consistent. Verified, no bug.
- **Diacritics**: neither side folds accents. Symmetric by design — but
  note the compounding data fact: the export's alias table contains only
  names *as credited in facts* (`graph.go` `ingest` inserts participant
  names as aliases; the MusicBrainz alias/search-hint table is never
  imported). An accented artist is therefore findable unaccented only if
  some fact happens to credit them unaccented. Not an asymmetry bug; a
  coverage property worth knowing when the next "unfindable artist"
  report arrives.

## Verified clean (checked, no bug)

- **Bidirectional BFS, `limit > 1`** (`web/graph.js` `path()`): the
  first layer in which a meeting is detected yields the true shortest
  distance (any meeting detected in a layer has total ≤
  `depthA+1+depthB`, and a shorter undiscovered path would have produced
  a meeting in an earlier layer), the scan takes the layer minimum, and
  route reconstruction via `prefixes()` is correct in both halves —
  including the `[y.ids[i], p[1]]` re-expression of right-half pairs.
  Routes are unique (a shortest route has exactly one node at the
  meeting layer's depth, so it is generated at exactly one meet node)
  and simple (a repeated node would imply a shorter walk than the
  distance). Beam truncation in `prefixes()` only prunes *alternatives*,
  never the shortest length.
- **Go `shortest()` reconstruction** under frontier swapping: parent
  pointers are read from `left.seen`/`right.seen` explicitly, not from
  the swapped `a`/`b`, and the right half's From/To swap is correct.
- **Pack format agreement**: `static-index.py` `Pack` index records
  `[pack, offset, size]`, gzip members with `mtime=0`, chunk constants
  matching the client's `block_size` use; Go `exportStatic` output is
  deterministic (sorted keys, interning in artist order, fact-id
  tie-breaks) and pack bytes are reproducible given identical inputs.
- **Worker protocol**: `web/graph-worker.js` message shapes
  (`{id,progress}` / `{id,value}` / `{id,error}`, cancel via
  `{cancel:id}`) match `web/app.js`'s expectations exactly; cancellation
  is honoured at progress checkpoints and late messages for dead ids are
  ignored on both sides.
- **`mapLinks()` existing-pairs handling**: `app.js` passes MBID strings
  for both `artists` and `existing`; `graph.js` treats the passed
  strings uniformly as identities on both sides of the comparison, so
  the (misleadingly named) `namesByID`/`idByName` maps are in fact
  consistent. Works, though the naming invites a future caller to pass
  real names for one side and MBIDs for the other, at which point the
  existing-link filter silently matches nothing.
- **Client LRU/pending machinery**: in-flight dedupe is race-free
  (pending entries are installed synchronously after the index await),
  unzip failures do not poison the in-memory cache (`remember` runs only
  on success, `pending` is cleared in `finally`), and coalescing is safe
  because pack records are disjoint and start-ordered by construction.

---

*Basis: `web/graph.js`, `web/graph-client.js`, `web/graph-worker.js`,
`web/app.js`, `web/relationships.js`, `graph.go`, `static.go`, `web.go`,
`relation.go`, `mcp.mjs`, `scripts/static-index.py`,
`scripts/search-index.py`, `scripts/topology.py`, `scripts/people.py`,
`scripts/install-index.py`, `scripts/rank-index.py`,
`scripts/bulk_relationships.py`, `scripts/corpus.py`,
`ontology/relations.json`, `ontology/categories.json` — all at HEAD
`cf63da84`.*
