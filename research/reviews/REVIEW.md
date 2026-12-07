# MusicAtlas — code review (2026-12-06)

Scope: current remote code of `cheeseonamonkey/MusicAtlas` at HEAD `cf63da84`
("Tighten relationship descriptions and allow twenty-hop paths", 2026-11-28),
read read-only via the GitHub connector. Nothing was executed and nothing in
the repo was modified. `corpus/` and `snapshots/` data dirs were noted, not
audited. Line references are to the files as read.

---

## 1. Architecture map

### 1.1 Pieces

| Piece | What it does |
|---|---|
| `graph.go` (Go) | SQLite graph store: schema (artist/alias/fact/participant), JSONL `ingest`, name `resolve`, `neighbors`/`neighborsAllowed` (participant self-join), bidirectional-BFS `shortest`, `find`. |
| `relation.go` (Go) | Validation + classification driven by embedded `ontology/relations.json` (roles/required/single/strict per fact kind), `classify()` (credit facts → recording/performance/featured/production; cross facts pass through), category map from embedded `ontology/categories.json`, exclusions from embedded `ontology/exclusions.json`. |
| `static.go` (Go) | `export-static`: one pass over facts → version-3 JSON graph (artists+aliases, interned strings/evidence, CSR offsets/adjacency, one best witness per (pair, category), rank recording 0 < performance 1 < other 2, tie-break fact id). |
| `web.go` (Go) | Local/dev HTTP server: `/api/artists`, `/api/path`, `/api/neighbors`, `/api/categories`, `/api/stats` over the SQLite graph + embedded `web/` assets. Not the production path. |
| `main.go` (Go) | CLI `degrees`: import / find / neighbors / stats / fetch / normalize / rdf / rdf-dump / serve / export-static. |
| `musicbrainz.go` (Go) | MusicBrainz recording → fact conversion (joinphrase-based featured detection), `fetch` (API, 1.1 s pacing), `normalize` (archived search responses). |
| `rdf.go` (Go) | Facts/dump → N-Triples with reified participations; `priority.go` selects ranked subsets for partial dumps. |
| `semantic/` (C#/.NET) | Read-only dotNetRDF SHACL validation + SPARQL over `snapshots/seed.nt`; exercised in CI only. |
| `scripts/bulk_relationships.py` | MusicBrainz full-export (PostgreSQL COPY dump) → relationship facts (recordings via artist credits + recording relationships, memberships, album-cover and work cover-reference facts), fingerprint-deduped, sharded priority/longtail JSONL. |
| `scripts/people.py` | From the same dump: artist types + disambiguations (`profile` section) and dated artist↔artist assertions (`timeline` section: memberships, founders, teachers, etc.). |
| `scripts/static-index.py` | Canonical corpus → range-addressable pack format (`range-v1`): independently gzipped blocks ≤16 MiB, index = [pack, offset, size]; sections artist/search/topology/witness/fact/incidence; full round-trip `--verify`. |
| `scripts/topology.py` | Rebuilds the topology section as `category-v1`: merges timeline witnesses into adjacency (one witness per (pair, category bit), weight = `witness<<5 \| bit`), applies exclusions, writes `excluded_artists`/`excluded_ordinals` + projection stats into the manifest. |
| `scripts/search-index.py` | `sorted-prefix-v1` search: normalized name + word-suffix terms (dash-v1: dashes → space, plus a compact dash-removed variant), UTF-16 sort order to match JS string comparison, per-first-codepoint directory files; self-verifies exact-name coverage of every non-excluded artist. |
| `scripts/rank-index.py` | At install time: `{degree, popular}` — degree from the topology section, `popular` = ListenBrainz chart position from `corpus/priority.json`. |
| `scripts/install-index.py` | Publishes an index under `api/v1/data/<sha256[:20]>/`, rewrites all manifest paths with the version prefix, wires `manifest.ranking`, `snapshot`, `relations`, `ontology`. |
| `web/graph-client.js` | Range-fetch client: manifest load, section indexes, byte-range requests with coalescing (≤8 KB gap / ≤256 KB span), ≤8 concurrent, in-flight dedupe, 8 MiB LRU + Cache API persistence keyed by snapshot. Runs in `web/graph-worker.js` (Web Worker, cancellable requests). |
| `web/graph.js` | All graph algorithms over the pack adapter: search, MBID/name `resolve`, `neighbors`, `path` (bidirectional BFS over the shortest-path DAG + ranked route selection), `evidence` (sorted-incidence intersection), `profile` (timeline), `generate`/`mapLinks` (ranked map growth). |
| `web/relationships.js` | Category vocabulary + display text (`connectionText`, Spotify search links). The `relationshipTypes` literal is **generated** from `ontology/categories.json` by `scripts/relationship-schema.py` and CI-checked for drift. |
| `web/app.js` | UI state: modes, filters, autocomplete, route rendering, map growth controls, evidence/timeline panels. |
| `web/viewer.js` | Cytoscape 2D + force-graph 3D renderers over a shared `AtlasMap` model; layout worker for large maps. |
| `mcp.mjs` | MCP server exposing the same client API (`music_path`, `music_search`, …) against the live manifest. |

### 1.2 Data flow to the deployed site

1. **Acquire**: `scripts/bulk.sh` downloads a MusicBrainz full export
   (checksum-verified), runs `bulk_relationships.py`, imports seed + shards
   into SQLite via the Go CLI, and publishes a **draft GitHub Release**
   `corpus-mb-<version>` with the shards. Seed facts come from `corpus/*.jsonl`
   (curated + Wikidata SPARQL extracts via `scripts/wikidata.sh`); popularity
   ranks from ListenBrainz via `scripts/priority.sh` → `corpus/priority.json`.
2. **Build the index** (local, manual sequence): Go `export-static` →
   `static-index.py` packs → `people.py pack` (profile/timeline) →
   `topology.py` (category-v1) → `search-index.py` (sorted-prefix) →
   tarred as `web-atlas-index.tar` + sha256.
3. **Publish**: `scripts/publish-range.sh` verifies the full fact round-trip,
   builds a test site, runs `pages-test.js` + `browser-test.js`, uploads the
   tar to the corpus release, and triggers the Pages workflow.
4. **Deploy**: `.github/workflows/pages.yml` (on push to `main`) checks the
   **pinned** release `corpus-mb-20261125-002239` for the index assets, runs
   `go test ./...`, assembles `.cache/pages` via `scripts/pages.sh` (repo
   `web/` + release data under `api/v1/`, injects
   `<meta name="static-graph">` into index.html with sed), runs
   `node scripts/pages-test.js`, and deploys with `actions/deploy-pages`.
   Code pushes redeploy against the same data; data changes require a new
   release **and** updating the pinned tag.
5. **Serve**: pure GitHub Pages static hosting. The browser app talks only to
   the pack API through the worker; there is no production server. The Go
   `serve` mode is a local mirror of the same UI against SQLite.

CI (`.github/workflows/ci.yml`) additionally runs `go vet`, the Python schema
generators in `--check` mode, the .NET SHACL/SPARQL validation, a full local
`pages.sh` build, Playwright browser tests, and a CLI smoke test
(`degrees find "Tom Morello" "David Bowie"`).

---

## 2. Bugs found

### B1 — `path()` with `limit === 1` can return a path longer than the shortest path — correctness, medium

`web/graph.js`, in `path()`'s scan loop:

```js
const other=b.prev.get(dest);
if(other){const d=depth+other.depth;if(d<distance){distance=d;meet.clear()}if(d===distance)meet.add(dest);if(limit===1)break scan}
```

For `limit > 1` the whole frontier layer is scanned and the minimum meeting
distance wins — correct. For `limit === 1` the scan **breaks at the first
meeting found in block-scan order**. Meeting nodes in the other frontier sit
at different depths (`other.depth` ranges over `0..b.depth`), so a later
candidate in the same layer can give a strictly smaller
`depth + other.depth`. The returned route is then a valid path, but not a
shortest one, and `degrees` overstates the separation.

Reachability: the deployed UI passes `limit: 6`
(`web/app.js`: `limit:staticMode?6:1` — and non-static mode doesn't use this
code at all), so the product UI is unaffected. But `web/graph-client.js`
defaults `params.limit??1`, and `mcp.mjs` exposes `music_path` with `limit`
optional — **an MCP caller who omits `limit` gets the buggy path**. Fix:
finish the layer and take the minimum even for `limit === 1` (the `break`
saves at most one layer scan), or drop the special case.

For contrast, the Go `shortest()` in `graph.go` was verified correct:
meetings are checked on every insertion into either frontier, the full layer
completes before returning, and path reconstruction (including the
From/To swap on the right half) is right. `scripts/pages-test.js` asserts all
alternative chains have equal `degrees`, which holds for `limit > 1`.

### B2 — "No connection found" conflates *disconnected* with *over the limit* — UX honesty, medium

`web/app.js`, `findPath()`:

```js
if(!p.found){heading('No connection found','No path within the search limit.');finish(opt);return}
```

Every `found:false` gets the same text. But `found:false` has three distinct
causes the product itself distinguishes elsewhere: the artists are in
different components (no path at *any* length — measured: ~14% of artists),
the shortest path exceeds the 20-hop bound (the diameter is ≥38, so such
pairs exist and are exactly the interesting failures), or the category
toggles disconnect them. Neither API can express the difference:
`web/graph.js` `path()` returns `{found:false, steps:[], degrees:0}` with no
reason, and Go `web.go` `/api/path` returns the same bare `found` bool from
`shortest()`, whose `(nil, false, nil)` return is identical for "frontier
exhausted" and "limit reached". The CLI has the same conflation in words:
`no path within %d links in this corpus` (`main.go`). The bound value (20)
also appears nowhere in the UI text. Fix sketch: have the BFS report
*why* it stopped (frontiers exhausted vs. depth cap hit) — cheap, since the
loop already knows — and, longer-term, the component-id precheck discussed in
the paper context turns case 1 into a proof.

### B3 — Go "strict" is a mask hack; the ontology's per-kind strict flags are dead in the runtime — policy divergence, low-medium

`ontology/relations.json` marks kinds strict/non-strict individually
(recording/performance/membership strict; cover/cover-reference/tribute not),
and `relation.go` provides both `classify(kind, a, b, strict)` and:

```go
func strictEdge(kind string) bool { ... }   // relation.go:90
```

`strictEdge` is **never called** (verified by grep across all Go files), and
`neighborsAllowed` always calls `classify(s.Kind, a, b, false)`. Strict in
the Go runtime is implemented purely as `mask &^= 8` (`graph.go` `neighbors`,
`web.go` `queryMask`) — i.e. "remove the covers category". That happens to
match the ontology today only because the non-strict kinds are exactly the
bit-8 kinds. If a non-strict kind is ever added outside bit 8 (or a strict
kind inside it), Go strict, JS `allowed()` (which does the same mask trick
via `relationshipMask`), and the ontology silently diverge. Either wire
`classify(..., strict)`/`strictEdge` into the traversal filter or delete
`strictEdge` and document that strict ≡ mask 23 by definition.

### B4 — `topology.py` consumes the timeline in lockstep with no alignment check — pipeline fragility, medium

`scripts/topology.py`:

```python
timeline=(row for block in index.read_blocks(root,m,"timeline") for row in block) if "timeline" in m["sections"] else iter(())
...
for dest,_,rid,kind,*_ in next(timeline,[]):
```

Exactly one timeline row is consumed per artist, in ordinal order, with the
default `[]` silently absorbing a shortfall. This is correct only while the
timeline section contains exactly one row per artist in artist order (true
for `people.py pack` today). Unlike `static-index.py`, which asserts counts
and round-trips everywhere, there is **no assertion** here: a stale or
rebuilt timeline section would attribute temporal (membership/professional)
edges to the wrong artists with no error, and the error would ship inside
the topology packs. Add `assert` on row count / a final exhaustion check.

### B5 — Pages workflow deploys nothing, silently, if the pinned release is missing — deploy, low-medium

`.github/workflows/pages.yml`: when the release check fails it sets
`available=false`, every subsequent step is `if:`-skipped, the deploy job is
skipped, and the workflow is **green**. A renamed/deleted release or a tag
typo therefore leaves the site stale with no signal. Compounding this, the
release tag is hand-copied in at least four places:
`pages.yml` (release name + `PAGES_RELEASE` env), `scripts/publish-range.sh`
(default `release=corpus-mb-20261125-002239`), `scripts/static-index.py`
(`full_corpus` URL), and `web/app.js`'s footer OWL link
(`owl-mb-20261125-002239`). One constant, four strings, no check.

### B6 — The `static-graph` meta injection is an unverified sed — deploy, low

`scripts/pages.sh` and `scripts/publish-range.sh` both do:

```bash
sed -i 's/<head>/<head><meta name="static-graph" content="true">/' "$output/index.html"
```

`web/app.js` decides the entire data path from this meta tag
(`const staticMode=!!document.querySelector('meta[name="static-graph"]')`).
If `index.html`'s `<head>` formatting ever changes, sed no-ops **silently**
and the deployed site boots in API mode against a static host — every query
fails. The Pages workflow runs `pages-test.js` but not `browser-test.js`,
and nothing asserts the meta tag exists in the assembled output. A one-line
`grep -q` guard in `pages.sh` closes it.

### B7 — Go server (`web.go`) nits — low

- `/api/path` hardcodes `shortest(a, b, 20, ...)` and ignores any limit
  parameter, while the CLI accepts `-max` up to 32 (`main.go`). The hop bound
  now lives in three places (see R1).
- `/api/artists` searches raw aliases with `instr(lower(...))` — no dash-v1
  / NFKC normalization, so in Go-server mode an ASCII `yo-yo ma` query does
  not match the U+2010 alias that the static search handles. Empty `q`
  matches everything and returns the 20 shortest names.
- `queryMask` re-unmarshals `ontology/categories.json` on **every request**
  (the data is already parsed at package init in `relation.go`, albeit in a
  different shape).
- `openGraph` sets `SetMaxOpenConns(1)`: all API requests serialize on one
  SQLite connection, so one long BFS blocks searches. Acceptable for a dev
  mirror; worth knowing before anyone demos with it.

### B8 — Two recording-ingestion paths apply different clique caps — data consistency, low

`musicbrainz.go` `recordingFact` rejects recordings with more than 12
participants (`len(f.Participants) <= 12`); `scripts/bulk_relationships.py`
`normalize_fact` allows up to 16 (`if len(f["participants"])>16 ... return
None`); `scripts/wikidata.sh` caps at 12 again, inline in jq. A 13–16-credit
recording therefore exists or not depending on which door it came through.
Same file, smaller wart: in `recordingFact` the second conditional is dead —

```go
if i > 0 && r.Credits[i-1].Joinphrase == "" { role = "performer" }
```

`role` is already `"performer"` unless the featured branch fired (and the
featured regex can't match an empty joinphrase), so this only confuses the
reader. Also `fetch()` sleeps 1.1 s after the final page of every artist.

### B9 — Published RDF namespace still points at the predecessor project — low

`rdf.go`: `const vocab = "https://github.com/cheeseonamonkey/SevenDegrees/blob/main/ontology/music.ttl#"`,
and `scripts/schema.py` generates the OWL/SHACL with the same `sd:` prefix.
Every published triple's predicate IRIs live under a different repo's file;
if that repo is renamed or deleted the namespace dangles. `mcp.mjs` likewise
still honors a `SEVENDEGREES_MANIFEST` env var. Cosmetic until it isn't —
semantic-web consumers treat these IRIs as permanent.

### B10 — Neighbour lists are in MBID order in both engines — UX, low

Go `neighborsAllowed` orders by `ORDER BY b.artist, ...` where `b.artist`
is the destination **MBID**; the static topology rows are ordered by
destination ordinal, and ordinals follow `ORDER BY a.id` in `static.go` —
also MBID order. Both UIs therefore page through neighbours (40 at a time)
in effectively random order rather than by name or by evidence strength.
Deterministic, but it makes "Explore" feel arbitrary and hides the best
witnesses below the fold.

### B11 — `describePath` role hydration silently gives up after 100 shared facts — low

`web/graph.js` `describePath()` pages `evidence()` with
`for(let offset=0;offset<100;)` — at most 5 pages × 20 records. For pairs
sharing more than 100 facts (orchestras, top session players — precisely
the hub pairs users look up), the matching record may never be seen; the
step keeps generic text and no performer/producer/original roles. No error,
no marker that hydration was truncated.

---

## 3. Refactoring opportunities

- **R1 — One hop-bound constant.** The 20-hop bound is a literal in
  `web.go` (`shortest(a, b, 20, ...)`), a literal in `web/graph.js`
  (`left.depth+right.depth<20`), and a flag default + range check in
  `main.go` (default 20, allowed 0–32 — already drifted from the web's hard
  20). Put it in the manifest for JS (like `search_normalization`) and in
  one Go constant. ~10 lines moved, one whole class of drift removed.
- **R2 — Fact validation is implemented twice, with drift.** Go
  `relation.go valid()` and Python `bulk_relationships.normalize_fact()`
  both enforce `ontology/relations.json`, but the participant caps (B8),
  the name-based exclusions (Python `actor()` hardcodes
  `"[unknown]", "[anonymous]", "various artists", …` on top of
  `exclusions.json`), and the recording-prefix policy are re-expressed per
  implementation. The rules file is shared; the *policy numbers* should be
  fields in it, read by both. Est. −40 lines of duplicated policy across
  Go/Python/jq, and B8 disappears.
- **R3 — Featured-detection is implemented three times.** The joinphrase
  rule + `feat.|featuring|ft.` regex exist in `musicbrainz.go`
  (`featurePattern`, tested by `TestFeatureJoinPhrase`), in
  `bulk_relationships.py` (`FEATURE`), and implicitly in `wikidata.sh`'s
  participant cap. Can't fully unify shell/jq, but the two real
  implementations should at least share test vectors.
- **R4 — Dead code.** `relation.go strictEdge()` (never called, B3);
  the dead branch in `recordingFact` (B8); the legacy branches in
  `web/graph.js` — `allowed()`'s non-`category-v1` path and `candidates()`'
  legacy token-prefix branch (~20 lines) — plus `static-index.py` still
  *building* the legacy token-prefix search buckets for 1.6 M artists on
  every run only for `search-index.py` to replace the section wholesale.
  Removing the legacy search build is the single biggest build-time saving
  available; removing the JS legacy branches is ~25 lines.
- **R5 — No single driver for the production build.** `bulk.sh` ends at the
  corpus release; `publish-range.sh` starts by *verifying* an index it does
  not build. The middle sequence (export-static → static-index → people pack
  → topology → search-index → tar) exists only as tribal knowledge across
  docstrings. One `build-index.sh` that runs the sequence with the existing
  asserts would make the pipeline reproducible by anyone but its author —
  and would have caught B4-class mistakes at build time.
- **R6 — Release-tag constant.** See B5: four hand-copied strings → one
  source (e.g. a `RELEASE` file read by the workflow and scripts).
- **R7 — `web.go queryMask` per-request JSON parse** (B7): parse once into
  a package-level `map[string]int`. ~5 lines.
- **R8 — `static.go` vs `graph.go` witness choice is duplicated logic.**
  The Go runtime picks a pair's witness by SQL `ORDER BY` (fact kind,
  fact id, roles); the exporter picks by (rank, fact id) in Go code. They
  agree today, but the policy ("best witness per pair/category") is stated
  in two formalisms. A comment cross-referencing them, or a shared rank
  function used by the SQL `CASE`, would keep them from drifting. Small.

What is *not* duplicated, credit where due: `ontology/categories.json` →
`web/relationships.js` is generated + CI-checked (`relationship-schema.py`),
`ontology/relations.json` genuinely drives Go validation, the Python
importer, and the generated OWL/SHACL (`schema.py --check` in CI), and
`static-index.py --verify` round-trips every fact. The ontology-as-source-of
-truth design is real, not aspirational.

---

## 4. Plan-relevant notes

### 4.1 Where connection-search ranking lives

Entirely in `web/graph.js` `path()` (the Go server returns a single
unranked shortest path). Mechanics:

- The bidirectional BFS builds the **shortest-path DAG** (all parents at the
  shortest depth, when `limit > 1`), so every candidate route has the same
  length — ranking chooses *among shortest routes only*
  (`scripts/pages-test.js` asserts `chains.every(p => p.degrees ===
  original.degrees)`).
- `prefixes()` dynamic-programs over the DAG scoring each partial route by
  **node popularity** + **edge bonus**:
  - node value = `score(id, rank, 'popular')` from `web/graph.js`:
    `popularity*3 - degree*0.035`, where `popularity =
    log1p(1000/(chart+1))` for ListenBrainz-charted artists, **0 for
    everyone uncharted** (the overwhelming majority), and `degree` is
    log-degree from the rank index (`scripts/rank-index.py`, wired in by
    `install-index.py` as `manifest.ranking`).
  - edge bonus by category bit, with the comment "Small bonus for direct
    musical involvement over covers or generic roles":
    membership (bit 2) **0.24** > collaborations (bit 1) **0.18** >
    production (bit 4) **0.12** > covers/professional **0**.
- Route combinations are beam-truncated (`pool = limit*4`), sorted by
  score, then a **diversity pass** subtracts `0.35 * log1p(times an
  intermediary was already used)` so the up-to-6 chains don't all run
  through the same hub.
- Caveats for the planned evidence-quality ranker: (a) the score rewards
  *famous intermediaries*, not strong evidence — an album-credit edge and a
  featured-spot edge in the same category score identically, because the
  topology weight carries only (witness, category); distinguishing
  track-level from album-level evidence needs the witness's fact kind,
  which *is* available one level down (`witness` section rows carry
  kind/title/source, and `describePath` already re-reads evidence for
  cover/production/featured steps). (b) One witness per (pair, category)
  is chosen at build time, and `uniqueNeighbors()` keeps the **first**
  entry per destination in row order — rows are sorted by (destination,
  category bit) in `topology.py`, so for a pair with both a recording and
  a membership edge, traversal and its edge bonus always see the
  *collaborations* witness, never the membership one. Any per-kind ranking
  must reckon with that shadowing.

### 4.2 Where category on/off defaults are defined

- **Deployed UI default**: `web/app.js` `filters()` —
  `input.defaultChecked = key !== 'covers'` (covers OFF, the other four
  ON; commit `c7c0afb`). The checkboxes are the policy: `policy()` reads
  them into every API call.
- **API default when no category params are passed**:
  `web/relationships.js` `relationshipMask()` — mask 31, or 23 if
  `strict` (strict ≡ clear bit 8 everywhere: also Go `neighbors()` /
  `queryMask()`).
- Category definitions (bits, kinds, labels, colours): single source
  `ontology/categories.json`, propagated to the manifest by
  `static-index.py`/`topology.py` and to the bundled JS by
  `relationship-schema.py`.

### 4.3 Where artist type is displayed

- **Data**: `scripts/people.py` — MusicBrainz `artist_type` →
  `profile` section rows `[typeName, disambiguation]` per artist ordinal
  (artists without an MB type get `["Unknown", ""]` at pack time).
  `web/graph.js` `artists()` merges these into every artist object as
  `type` / `disambiguation`.
- **Display sites**: (1) `web/app.js` `selectNode()` detail panel —
  `[n.type, n.disambiguation].filter(x => x && x !== 'Unknown').join(' · ')`;
  (2) `web/app.js` autocomplete `display()` — shows disambiguation if
  present, else `· type` (type is the *fallback*, so typed-but-ambiguous
  artists hide their type exactly when it would help); the expanded
  same-name list falls back further to an 8-char MBID prefix;
  (3) `web/viewer.js` — node colour palette is keyed by type
  (`Person`/`Group`/`Orchestra`/`Choir`/`Unknown`) and `hoverText()`
  includes type.
- For the planned facet model (person + act + collective as facets, not one
  enum): the change surface is `people.py` (profile row shape — currently
  a 2-array), `graph.js artists()` (row decoding), and the three display
  sites above. The type is a single MusicBrainz string today; nothing in
  the pipeline derives additional facets.

### 4.4 What a new "Embeddings" tab would hook into

- **Mode structure**: `web/index.html` has
  `<nav aria-label="Tools">` with two `data-mode` buttons (`path`,
  `explore`) + Reset; `web/app.js` `setMode()` switches the destination
  field, submit label, and settings visibility off that attribute, and the
  click handler is a generic `document.querySelectorAll('[data-mode]')`
  loop — a third button is nearly free. Panels are plain `<section>`s
  (`#result`, `#detail`, `#records`) shown/hidden by mode.
- **Data path**: everything goes through `api(path, params)` → worker →
  `graph-client.js`'s switch → a method on the `createGraph` object in
  `web/graph.js`. A new operation needs: a `case` in `graph-client.js`,
  a method in `graph.js`, and (for the expression UI) parsing in `app.js`.
- **Data packs**: sections are fully generic — `graph-client.js`
  `blocks()`/`rows()` address any `manifest.sections[name]` with a
  `block_size`, and `install-index.py` rewrites *all* sections
  generically. An embeddings/NN section needs a builder script in the
  `static-index.py` `Pack` pattern (independent gzip members ≤16 MiB +
  `[pack, offset, size]` index), a manifest entry, and room in the
  950 MB Pages budget asserted in `static-index.py`. No client transport
  changes are required — the range/coalescing/LRU machinery is
  section-agnostic.
- **Static-mode gate**: the tab would work in the deployed (static) mode
  automatically; the Go-server mode would return "Unknown graph operation"
  equivalents only if called there — mirror of how `/api/generate` is
  static-only today (`$('grow').hidden = !staticMode` pattern in `app.js`).

---

*Review basis: files read at HEAD `cf63da84` — all root Go sources and
tests, `web/` (app.js, graph.js, graph-client.js, graph-worker.js,
relationships.js, viewer.js, index.html), `scripts/` (bulk_relationships.py,
static-index.py, topology.py, search-index.py, rank-index.py,
install-index.py, people.py, schema.py, relationship-schema.py, corpus.py,
pages-release.py, bulk.sh, pages.sh, publish-range.sh, snapshot.sh,
priority.sh, wikidata.sh, pages-test.js, browser-test.js, bulk_test.py),
`ontology/` JSON, `semantic/Program.cs` (skim), both workflows, `mcp.mjs`,
`package.json`. Vendored minified libraries (cytoscape, force-graph-3d,
layout-worker) were not audited.*
