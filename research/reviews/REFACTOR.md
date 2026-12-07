# MusicAtlas — refactoring & elegance pass (2026-12-06)

Scope: `cheeseonamonkey/MusicAtlas` **main** @ `cf63da84`, read read-only via
`gh api` (plain text; nothing executed, nothing pushed). This is a design
pass: proposals only. Items already covered by `REVIEW.md` (R1–R8, B1–B11)
and `BUGHUNT.md` (H1–H7) are **not** re-reported; where a proposal below is
the structural completion of one of those, it says so. Several proposals
touch files that the unmerged fix branch (`fix/review-bughunt-cleanup`,
PR #2) also touches — sequence those after PR #2 merges.

Guiding principle (user, standing): composition/refactoring/abstraction over
accretion; one mechanism, one source of truth; honest net-LOC accounting.
Estimates are net (helpers added count against lines removed). Risk:
**safe** = behaviour identical by construction; **moderate** = identical by
intent, worth a test pass; **deep** = changes a contract.

---

## P1 — Finish making `static-index.py` the pipeline's shared toolkit — safe, ≈ −70

`topology.py`, `search-index.py` and `people.py` already import
`static-index` as `index` and reuse `Pack`/`read_blocks`/`chunks` — good.
But each still hand-rolls the same surrounding rituals:

- **Manifest load**: `orjson.loads((root/"manifest.json").read_bytes())` —
  verbatim in `topology.py:11`, `search-index.py:39`, `people.py:67`,
  `static-index.py:157` (verify). → `index.load_manifest(root)`.
- **Artist flatten**: `[a for block in index.read_blocks(root,m,"artist")
  for a in block]` — verbatim in `people.py:68`, `search-index.py:40`,
  `static-index.py:159`, and a generator variant in `topology.py:16`.
  → `index.read_artists(root, m)`.
- **Section replacement ritual**: delete old `name-*.bin`, `Pack`, add
  blocks, `{**p.finish(), "block_size": N}`, assign into `m["sections"]` —
  performed independently by `people.py` pack (profile ×256, timeline
  ×128), `topology.py` (topology, witness), `search-index.py` (search).
  → one `index.replace_section(root, m, name, blocks, block_size)`.
  `people.py` also loops `range(0,len(meta),256)` by hand instead of
  `index.chunks(meta,256)` — same fix.
- **`rank-index.py` doesn't import the toolkit at all**: its `blocks()`
  generator (rank-index.py:9–24) is a near-verbatim reimplementation of
  `index.read_blocks` (only `json` vs `orjson` differs). → delete it, use
  `index.read_blocks`. ≈ −15 on its own.
- **stats.txt parsing**: `{k:int(v) for k,v in (l.split(": ") for l in
  ...read_text().splitlines())}` — verbatim in `static-index.py:194` and
  `owl-release.py:55`, and a third copy inline in `publish-range.sh:11`.
  The format is Go `stats`'s output; the parser belongs next to the other
  corpus helpers. → `corpus.read_stats(path)` (shell copy can stay, or
  call the helper).
- **Bulk shard enumeration**: `sorted(glob("priority-*.jsonl.gz")) +
  sorted(glob("longtail-*.jsonl.gz"))` — verbatim in `static-index.py:195`
  and `owl-release.py:41`. → `corpus.bulk_shards(dir)`.

Net ≈ −70 across six files, and the pipeline gains exactly one place where
"how you read an index" lives — which is also where the next section type
(embeddings) will plug in.

## P2 — One priority-rank source, one named "unranked" sentinel — safe/moderate, ≈ −15

The ListenBrainz rank map is built four times, in two idioms:

- `static-index.py:62` `ranks={a.get("artist_mbid"):i …}` (no missing-key
  guard), `search-index.py:43` and `rank-index.py:31` (with the guard) —
  three copies of the same comprehension over `priority.json`, read from
  two different paths (`seed/"priority.json"` vs `parents[1]/"corpus/
  priority.json"` in rank-index.py:30).
- The **unranked sentinel `1000000`** is written in `static-index.py:76`
  and `search-index.py:59` (`ranks.get(a["id"],1000000)`) and then
  *detected* in a third language: `web/graph.js:50`
  `a.rank>=1000000`. If the chart ever exceeds a million entries, or the
  sentinel changes, three files in two languages must move together,
  silently.

Fix: `corpus.priority_ranks(seed)` returning the map, one
`UNRANKED = 1_000_000` constant beside it, and the value stamped into the
manifest (`manifest.rank_unranked`) so `graph.js` compares against the
snapshot's own constant instead of a literal. Behaviour identical today;
the drift class disappears.

## P3 — Derive the mask constants from `categories.json` everywhere — moderate, ≈ −20

The full mask `31` and the covers bit `8` are magic literals in every
runtime (this is the remaining residue of REVIEW B3: `strictEdge` is gone,
but "strict ≡ clear bit 8" is still expressed as arithmetic in five
places):

- Go: `graph.go:149–151` (`mask := 31; mask &^= 8`) and `web.go:31–37`
  (same, plus a `v > 31` range check).
- JS: `web/relationships.js:63` (`params.strict?23:31`),
  `web/graph.js:73` (`filter?23:31` inside `allowed()`), `graph.js:353`
  (`mask=31` default), `graph.js` path ranking `edgeValue` tests literal
  bits `(w&2)/(w&1)/(w&4)`, and `web/viewer.js` layout tweaks test
  `bit===2`/`bit===8`.

`topology.py:15` already shows the intended pattern — it *derives* its bit
map from `categories.json`. Do the same at both runtimes:

- Go: parse `categories.json` **once** into a single value exposing both
  views the code needs — kind→bit (today's `categoryBits`, relation.go)
  and category-name→bit (today re-parsed per request in `web.go
  queryMask`, REVIEW R7) — plus computed `fullMask` (OR of all bits) and
  `strictMask` (full minus the bit of the category named `covers`).
  `neighbors()` and `queryMask()` consume the constants. This completes
  R7 structurally instead of just caching the parse.
- JS: `relationships.js` already *is* the generated categories table —
  compute and export `FULL_MASK`/`STRICT_MASK` from `relationshipTypes`
  there; `graph.js` and `graph-client.js` import instead of literalising.
  `edgeValue` becomes a small table keyed by category name (same values:
  memberships .24, collaborations .18, production .12), looked up via the
  existing `category()`-style mapping rather than bit tests.

Values are identical by construction (the bits come from the same JSON
that generates the JS table); the Go web tests + pages tests cover the
mask paths. Moderate only because it touches traversal defaults in five
places at once.

## P4 — Derive `people.py`'s `MUSICAL` set from `categories.json` — safe, ≈ −12

`scripts/people.py:13` hand-maintains a 14-name set of MusicBrainz link
types for the timeline. Compare `ontology/categories.json`: MUSICAL is
exactly *(memberships kinds ∪ professional kinds ∪ {collaboration}) −
{membership}* — i.e. a projection of the categories file with two
explainable deltas ("membership" is the fact kind, not an MB link type;
"collaboration" timeline assertions are wanted even though the kind sits
in the collaborations category). Today, adding a professional kind to
`categories.json` silently leaves it out of the timeline forever.

Fix: build the set from `categories.json` at import, with the two deltas
as named constants and a comment saying why. Add one assertion to
`bulk_test.py`-style coverage (or a `--check` in CI alongside the existing
schema checks) that the derived set equals the historical literal, so the
refactor itself is proven behaviour-identical on day one.

## P5 — Extract the shared dump primitives out of `bulk_relationships.py` — safe, ≈ −10

`bulk_relationships.py` is a 400-line builder that also moonlights as a
library: `people.py` imports `decode` from it, `topology.py` imports
`EXCLUDED` from it. Importing it runs its module-level ontology loads
(`RULES`, `POLICY` read from disk) — so the topology rebuild depends on
the bulk builder's import-time side effects to obtain a set that is
literally `set(json.load(exclusions.json)["artists"])`. Meanwhile
`owl-release.py` hand-rolls its own UUID test
(`len(id)==36 and all(c in "0123456789abcdef-")`) instead of the `UUID`
regex `bulk_relationships.py:32` already defines.

Fix: a small `scripts/mbdump.py` (or extend `corpus.py`) holding `decode`,
`key`, `UUID`, `EXCLUDED`/policy loading — the primitives of the MB dump
domain. `bulk_relationships.py`, `people.py`, `topology.py`,
`owl-release.py` all import from it. Net LOC is small; the win is that
three pipeline stages stop depending on a fourth stage's module.

## P6 — Go: one JSONL reader, one prepare helper — safe, ≈ −27

- `rdf.go streamJSON()` is a generic line-scanner with line-numbered
  errors. `graph.go ingest()` hand-rolls the same scan (different buffer:
  4 MiB vs 64 MiB; different blank-line rule: whitespace-only vs empty).
  Route `ingest` through a `streamJSON`-shaped helper with the fact
  callback; the only visible change is error line numbers counting blank
  lines too — arguably more correct. ≈ −12.
- `ingest()` repeats the same 5-line prepare-or-return block five times
  (putFact, clearParticipants, putArtist, putAlias, putParticipant).
  A `mustPrepare(tx, query)` local helper halves it. ≈ −15.
- (Micro, same file family) `relation.go`'s exclusions var declares the
  same anonymous struct twice within 15 lines (the func's return type and
  the local `p`). Name it `exclusionPolicy` once. ≈ −6. Note: PR #2's H4
  already restructures this area — do this one as part of, or after,
  that merge.

## P7 — Go: one table-count helper for CLI + server — safe, ≈ −8

`main.go:108` (stats command) and `web.go:173` (/api/stats) contain the
same loop over `[]string{"artist","fact","participant"}` with a count
query. Extract `tableCounts(db) (map[string]int, error)`; both call it.
(`semantic/Program.cs:51` has the same trio in C# — a genuinely separate
runtime; leave it, it's the accepted parallel-implementation price, and
its list agreeing is a fact about the schema, not shared code.)

## P8 — `musicbrainz.go`: shared emit loop; Various Artists from policy — moderate, ≈ −15

- `normalize()` and `fetch()` each contain the same
  seen-check → `recordingFact` → encode block (~12 lines each), differing
  only in that `normalize` also calls `valid()`. One
  `emit(enc, seen, r, validate bool)` helper. ≈ −12.
- `recordingFact()` hardcodes the Various Artists MBID
  (`89ad4ac3-…`) with a trailing comment — the same ID is a key of
  `ontology/exclusions.json`, which the Go runtime already embeds, and
  `bulk_relationships.py`'s `actor()` consults that set for the same
  purpose. The Go door should read the ID from the policy it already
  carries. Caveat, stated plainly: the conservative version keeps
  today's semantics (reject the whole fact only for Various Artists)
  and just sources the ID from `exclusions.json`; rejecting facts that
  credit *any* excluded artist is a behaviour change and a separate
  decision. ≈ −3, and one fewer place where a policy ID lives as a
  string literal in code.

## P9 — JS client: dedupe the resolve/batch machinery — safe, ≈ −18

`web/graph.js` implements the same chunked parallel resolve twice:
`generate()`'s `resolveList` (128-batches of `resolve`) and the inline
loop at the top of `mapLinks()`. One `resolveAll(list, max)` used by
both. ≈ −8.

`resolve()` also hand-rolls a binary search over `artist_starts` while
`lowerBound(list, match)` — a perfectly good helper — sits 20 lines
above it in the same file. Reuse it. ≈ −5.

`web/graph-client.js` builds the same memoised-schedule loader twice
(`resource()` and `index()`: map check → schedule → catch-and-delete).
One `memoised(loader)` combinator. ≈ −6.

## P10 — One artist-qualifier formatter for the three display sites — safe*, ≈ −8

The "name + type/disambiguation" display policy is written three times
with three different precedences (REVIEW §4.3 documented the divergence
as behaviour): `app.js selectNode()` (type and disambiguation joined),
`app.js` autocomplete `display()` (disambiguation, else type), and
`viewer.js hoverText()` (name, disambiguation, type-if-not-Unknown).
`relationships.js` bills itself as "Shared display and query policy" —
this policy belongs there: one `artistQualifier(a)` returning the
ordered qualifier parts, consumed by all three sites. The * is the one
deliberate choice in this whole list: pick autocomplete's precedence
(disambiguation first — it's the surface where same-name confusion
actually bites) and let the other two sites inherit it. Everything else
in this document is behaviour-identical; this one is behaviour-*unifying*.

## P11 — One web-asset list for both site assemblies — safe, ≈ −8

`scripts/pages.sh` and `scripts/publish-range.sh` each carry a long
`cp web/{…}` brace list of the site assets — and they have already
drifted: pages.sh ships `cytoscape.LICENSE` and
`force-graph-3d.LICENSE`; publish-range.sh's test-site copy omits both
license files (so the tested site is not quite the shipped site). One
`scripts/web-assets.txt`, consumed by both (`cp` via the list), ends
the drift class that REVIEW B6 found in the neighbouring sed line.
(The sed itself is B6 — not repeated here.)

## P12 — Consolidate the Python normalisers into one named module — moderate, ≈ −8

Three fold functions live in the pipeline: `bulk_relationships.key()`
(NFKC + casefold + whitespace-collapse), `static-index.norm()` (NFKC +
lower + strip — no collapse, no casefold), and `search-index.normalize()`
(norm + dash handling + collapse). They are *not* all the same function
and shouldn't become one — search folding and policy folding have
different jobs — but today the difference is accidental-looking and
unnamed, and BUGHUNT's audit had to reverse-engineer which was which
(including the ß/ς divergence between `lower` and `casefold`, mirrored
on the JS side by `toLowerCase`).

Fix: one `scripts/textnorm.py` exporting `policy_key(s)` (= today's
`key()`) and `search_fold(s)` (= today's `index.norm()`), each with a
one-line contract, and `search-index.normalize` built on `search_fold`
as today. No semantics change; the ß divergence becomes a documented,
named property of `search_fold` instead of a latent difference between
two files — and it's the natural home for the shared builder/client
test vectors BUGHUNT proposed.

## P13 — `mcp.mjs`: derive the category flags from the ontology — safe, ≈ −3

`mcp.mjs:16` hardcodes `['collaborations','memberships','production',
'covers','professional']` to build its zod flag schema — a fifth copy
of the category key set (after categories.json, generated
relationships.js, Go's parse, and the manifest copy). The MCP server
runs from the repo root; it can read `ontology/categories.json` at
startup and build the flags from its keys. Three lines net; removes the
"add a category, forget the MCP tools" failure mode.

## P14 — The fact-ID grammar is parsed in two languages, specified in none — deep-ish, +20 (tests)

The `mb:<type>:<mbid>[:<mbid>]` ID grammar is *produced* by
`bulk_relationships.py` (`mb:recording:`, `mb:member:`,
`mb:album-cover:`, `mb:cover-reference:`) and `musicbrainz.go`
(`mb:recording:`), and *parsed* independently by `rdf.go factsRDF()`
(split-and-switch) and `owl-release.py` (the same three cases, in
Python, with length checks `len(pieces)==3/4`). Neither parser references
the other; a new ID shape would be silently unhandled by both RDF
exporters (no error — the `describes` triples just never appear).

Cross-language code can't be shared, so the refactor is a contract:
document the grammar once (corpus/README.md or a comment block both
files point at) and add the same test vectors to `graph_test.go` /
`rdf_test.go` and a Python test asserting both parsers agree on every
shape. Net LOC is *positive* (~+20 of tests) — included because it's
the one place in the repo where two implementations can drift with zero
signal, and the fix is cheap insurance, not machinery.

## P15 — Snapshot-pinned counts in the OWL path — safe, ≈ −4

`owl-people.py` ends with `assert counts["professional_assertions"]==
815274 and counts["typed_artists"]==2359441`, and `publish-owl.sh`
greps its log for `815274` — the same snapshot's magic numbers in two
files, guaranteed to be edited by hand (and only by hand) every
snapshot. Read the expected counts from the build's own stats/manifest
(the data P1's `read_stats` exposes) and assert against those. Small,
but it's the same disease as P2's sentinel in a second organ.

---

## Considered and left alone

- **`static.go` vs SQL witness ranking** — REVIEW R8; already on record.
- **`Pack`, `corpus.source_facts`, generated `relationships.js`,
  `dictionary[T]`** — the good patterns; P1/P5 extend them rather than
  replace them.
- **`viewer.js` golden angle** `2.3999632297` appears twice (layoutData
  and MapViewer.update sibling placement) — a named `GOLDEN_ANGLE`
  constant is ≈ −1 line; fold it into any viewer edit that happens
  anyway, not worth its own commit.
- **`web.go label()` N+1** (one query per step in /api/path and
  /api/neighbors) — a batched `labels(db, ids)` is a performance fix
  wearing a refactor's clothes; the code shape is fine. Do it when the
  dev server's latency next matters, not for elegance.
- **C# stats trio** — see P7; separate runtime, accepted.

## Totals

| | est. net LOC |
|---|---|
| P1 pipeline toolkit | −70 |
| P2 priority ranks + sentinel | −15 |
| P3 mask constants from categories | −20 |
| P4 MUSICAL derivation | −12 |
| P5 dump primitives module | −10 |
| P6 Go JSONL + prepare helpers | −27 |
| P7 Go table counts | −8 |
| P8 musicbrainz emit + policy ID | −15 |
| P9 JS resolve/batch dedupe | −18 |
| P10 qualifier formatter | −8 |
| P11 web-asset list | −8 |
| P12 normaliser module | −8 |
| P13 MCP category flags | −3 |
| P14 fact-ID grammar tests | +20 |
| P15 OWL counts from stats | −4 |
| **Total** | **≈ −206** |

Suggested order (value per risk): **P1 → P4 → P5 → P9 → P7 → P11 → P2 →
P3 → P6 → P12 → P8 → P10 → P13 → P15 → P14**. The first six are pure
deletion-by-extraction with existing tests (bulk_test, Go tests,
pages-test) covering the ground they stand on. P3 is the highest-value
structural fix — it retires the last place where category policy is
arithmetic instead of data — and should land with the Go web tests and
a pages-test run as its evidence.
