# MusicAtlas — review round 2, slice C: web client + MCP surface (2026-12-06)

Scope: `web/app.js`, `web/graph-client.js`, `web/graph.js`, `web/graph-worker.js`,
`web/relationships.js`, `mcp.mjs`, `semantic/Program.cs` — all read at `main`
HEAD via `gh api`, plain text only, nothing executed, nothing modified.
Round-1 findings B1–B11 / H1–H7 are **not** re-reported. Where a round-1 fix
exists on branch `fix/review-bughunt-cleanup` (PR #2), the fix text was diffed
against `main` and its completeness assessed (§1). New findings are C1–C11.

---

## 1. Round-1 fix completeness (branch `fix/review-bughunt-cleanup` vs `main`)

### B1 fix — COMPLETE
The `if(limit===1)break scan` and the `scan:` label are gone; the layer now
completes and the minimum meeting distance wins, exactly as designed. For
`limit===1` each node still keeps only its first parent, so `prefixes()`
reconstructs one route per meet node — but every parent chain has correct
depths, so the returned route is a true shortest path. No residual issue.

### H1 fix — COMPLETE for the stated finding, with an accepted-granularity note
New legacy branch:
`typeof filter==="number" ? !!(filter & ((w&1) ? 23 : 8)) : !filter || !!(w&1)`.
The numeric case now tests the *edge's own* legacy bit against the mask
(non-cover edges against the mask's non-cover bits 23, cover edges against
bit 8) instead of deriving a constant from the filter alone; the boolean
sub-branch is byte-for-byte the old semantics (`true`→non-cover only,
`false`→all), matching the categorical branch's convention. Residual, by
design (stated in the fix's own comment): on a legacy manifest, mask bits
2/4/16 collapse into a single "non-cover" bucket, so per-category toggles
degrade silently rather than failing loudly. That is a policy choice, not a
defect — but it means the R4 legacy-branch deletion remains the only version
of this code that cannot lie at reduced granularity.

### B2 fix — PARTIAL: the honest "disconnected" message is unreachable in the default UI state
`web/graph.js` (fix branch) now returns `{reason, limit:20}` with
`reason = left.nodes.length && right.nodes.length ? 'limit' : 'disconnected'`
— that part is correct. The problem is the consumer, `web/app.js` (fix
branch) `findPath()`:

```js
if(p.reason==='limit') heading('No connection found','No path within the '+(p.limit??20)+' link search limit. A longer connection may exist.');
else if(Object.values(policy()).some(v=>!v)) heading('No connection found','No path between these artists with the current category filters.');
else heading('No connection found','No path exists between these artists in this corpus.');
```

`policy()` reads the category checkboxes, and **covers is OFF by default**
(`filters()`: `input.defaultChecked = key !== 'covers'`). So in the default
configuration `some(v=>!v)` is *always* true, and every genuinely
disconnected pair (different components — no path at any length, with any
toggles except covers-on) is reported as "No path … with the current
category filters", implying the toggles are the cause. The fully honest
third message only appears in the one configuration the UI never starts in
(all five categories on). The fix also never checks `p.reason` in the
second branch: any non-`'limit'` outcome (including a missing `reason`
field) falls into the filters message.

Prepared fix: test the reason first and make the filters message
conditional on the filters actually being restrictive *relative to the
graph the BFS ran on* — i.e. branch on `p.reason==='disconnected'` for the
corpus message, and reserve the filters wording for the case where the
user has turned categories off *beyond the product default* (or drop the
middle message entirely: with `reason` known, "disconnected under the
current filters" vs "no path exists" is only distinguishable by re-running
with mask 31 — the two-message version shipped for JS is the honest one).

### H3 fix — PARTIAL: eviction without in-request recovery, and the length-only trust is untouched
The fix branch attaches a `.catch` to each member job that deletes the
disk-cache key when `unzip()` fails, then rethrows. Two gaps remain:

1. **The current request still fails.** The BUGHUNT fix sketch asked for
   decompression failure to be treated as a cache miss with one fallthrough
   to the network path. As shipped, the user's in-flight operation errors
   out; only the *next* visit self-heals. For a path search that means a
   full failed search, not a retried block.
2. **H3 part 1 is unaddressed.** A disk hit is still validated on
   `bytes.byteLength === g.end-g.start` alone (graph-client.js:64 on
   `main`; the fix does not touch that branch). Length-correct but wrong
   bytes — the re-uploaded-asset / stable-layout scenario — are still
   served silently, and since they decompress fine, the new eviction never
   fires either.

Prepared fix (incremental to the branch): in the member job's catch,
distinguish "bytes came from disk" from "bytes came from network" (the
group request can tag its resolution); on a disk-sourced unzip failure,
delete the key **and** retry the group request once via the network path
before propagating the error. The length-only trust is only fully closable
with a per-member checksum in the index (a build-side change); at minimum
it should be recorded as accepted risk next to the eviction code.

---

## 2. New findings

### C1 — Disk-cache keys are coalesced group ranges, so persistence (and H3 eviction) is grouping-dependent — cache correctness/efficiency, low
`web/graph-client.js:58–72` (main). The Cache API key is
`packURL?range=bytes=<groupStart>-<groupEnd>` where the group is formed
dynamically by the coalescing pass (≤8 KB gap / ≤256 KB span) from
whichever blocks happen to be requested together. The same block therefore
lives under different keys on different visits — a block first fetched in a
24-block BFS batch is cached under that batch's span; a later single-block
request for it computes a different key, misses the disk cache, and stores
a second copy. Consequences: (a) the persistent cache's hit rate is far
below what the 64-entry FIFO design intends; (b) it compounds §1/H3 — the
fix branch's eviction deletes only the exact group-range key whose bytes
failed to decompress, while the same block may sit under sibling group
keys from other groupings and serve the same corrupt bytes again on a
later visit. Prepared fix: key disk entries per member block
(`pack?block=<i>`), storing the member slice rather than the group bytes —
the slice is already computed in the member job; group fetches then become
a pure network optimisation and the disk layer becomes grouping-invariant
(and H3 eviction becomes exact).

### C2 — The 8 MiB LRU bound counts compressed bytes, not the memory it claims to bound — client memory, low
`web/graph-client.js:36–40,79` (main). `remember(f.key, data, f.size)` is
called with `f.size` — the *compressed* member size from the index record —
while `data` is the decompressed, parsed JSON object the cache actually
retains. Parsed row arrays routinely run several times their gzip size, so
the "8 MiB LRU" can hold a multiple of 8 MiB of live objects; and a single
block (members may be up to 16 MiB compressed) is never evictable below
`cache.size > 1`. On a phone — the form factor the static site targets —
a few hub-heavy searches can grow the worker's heap well past the stated
budget with no signal. Prepared fix: account with an estimate of the
retained size (e.g. `JSON.stringify(data).length` is too slow per block;
a cheap proxy is the *decompressed byte length*, available before parsing
if `unzip` reports it — `bytes.slice(...).byteLength` is already the
decompressed member length only if members store raw JSON… they store
gzip, so: measure `data` structurally — sum of row counts × per-section
constant — or simply lower the compressed-byte budget to ~2 MiB and
document it as a proxy). Minimum viable: rename the constant's comment to
say it bounds compressed bytes, so the next reader doesn't trust it as a
memory bound.

### C3 — Single-character searches silently become exact-only — search semantics, low
`web/graph.js:48` (main): `candidates(q, progress, q.length===1)` passes
`exact=true` for any one-character normalized query. In the sorted-prefix
branch the row filter then keeps only rows with `term === q && full`. The
UI never sends one character (autocomplete waits for 2), but the MCP
surface does: `music_search` accepts `q` of length 1 (`z.string().min(1)`),
and `music_search("a")` returns only artists literally named "A" instead of
the prefix flood the caller expects — an empty-looking result with no
indication the semantics changed. The guard is understandable (a 1-char
prefix scan walks every directory block under that letter), but it should
be a stated behaviour, not a silent one. Prepared fix: in `search()`,
return the exact-only result *plus* a marker (e.g. `{truncated:'prefix'}`
is the wrong shape for the array return — instead have MCP reject
`q.length<2` with a clear message, matching the UI's own minimum, and drop
the `q.length===1` special case so the client library has one semantics).

### C4 — `picked()` defeats `resolve()`'s ambiguity guard for exact same-name lookups — correctness/UX, low–medium
`web/app.js:256–260` (main). When the user types a name and submits without
clicking a suggestion, `picked()` searches and returns the first result
whose name case-insensitively equals the typed text:

```js
const exact=found.find(a=>a.name.toLowerCase()===value.toLowerCase());
return exact?.id||value
```

`found` contains one representative per name group. For a name shared by
several artists (the group carries `matches > 1` — the very case the
autocomplete's "+N" expander exists for), this silently selects the
top-ranked representative and runs the search with it. `graph.js`
`resolve()` was written to refuse exactly this situation ("Ambiguous
artist; choose a search result."), but the exact-match shortcut bypasses
it: type "John Williams", press Find, get the composer's chains with no
hint another John Williams exists. Prepared fix: only take the shortcut
when `exact.matches === 1`; otherwise return the raw value and let
`resolve()` raise the ambiguity error (or surface the expander). One-line
change, restores one semantics across typed and clicked paths.

### C5 — Cancellation is only observed at progress checkpoints, and three operations never checkpoint — worker protocol, low
`web/graph-worker.js:11–13` (main) implements cancel by setting a flag the
progress callback checks. But in `web/graph.js`, `evidence()` and
`profile()` accept a `progress` parameter and never call it, `neighbors()`
never calls it either, and `generate()` calls it only while loading
frontier rows — its ranking/rounds/hydrate phase (the expensive part for
large maps) has no checkpoint. A cancelled evidence/profile/generate
operation therefore runs to completion inside the worker: the app-side
promise rejects immediately and the reply is suppressed, but the worker
keeps fetching and parsing, and queued user operations wait behind its
synchronous stretches. Prepared fix: thread the existing progress callback
through `evidence()`'s page loop and `generate()`'s per-depth loop (one
call per depth / per page is enough — the throw is the mechanism), and
note in `graph-worker.js` that cancellation is cooperative at progress
points. (App-side corollary, very minor: `app.js` `api()`'s abort handler
calls `worker.postMessage` before `reject()`; if `worker.onerror` has
nulled `worker` in between, the handler throws and the promise never
settles — reorder to reject first, or capture the worker in a local.)

### C6 — MCP `music_generate` list arguments fail wholesale with no per-entry context; all tool errors are bare strings — MCP surface, low
`mcp.mjs:27` (main). `known`, `frontier`, `exclude` are arrays of artist
strings resolved inside `generate()`'s `resolveList()`; one ambiguous or
unknown name rejects the entire call with e.g. "Ambiguous artist; choose a
search result." — the caller cannot tell *which* entry failed, and there
is no structured alternative (the error shape for every tool is
`{isError:true, content:[{type:'text', text:e.message}]}`). For an
LLM-facing surface this is the difference between a recoverable and a
terminal error: the model could retry with the offending entry replaced
by an MBID from `music_search` if the error named it. Also, `known`/
`exclude` carry no zod length cap (only `frontier` is capped at 64,
matching `resolveList`'s explicit max); the effective bound is
`manifest.stats.artist` (~1.6 M sequential resolutions in chunks of 128 —
a caller can make the server chew through an enormous list). Prepared
fix: cap `known`/`exclude` in the zod schema (e.g. `.max(4096)`), and in
`resolveList()` wrap per-entry failures with the entry value
(`throw Error('Unknown or ambiguous artist in list: '+id)`), which
propagates through the existing error shape with no protocol change.

### C7 — The MCP server works only because `package.json` has no `"type"` field — latent breakage, low
`mcp.mjs:4` does `import client from './web/graph-client.js'`.
`graph-client.js` (and `graph.js`, `relationships.js`) wire themselves up
through the `typeof module!=='undefined'` guard at the file tail:
`globalThis.createGraph = require('./graph.js').createGraph; …;
module.exports = {graphClient}`. That works today because the package is
CommonJS-by-default. If anyone adds `"type":"module"` — a plausible
"modernisation" — the guard silently skips both the exports *and* the
`require()`s, the import yields an empty module namespace, and the server
starts cleanly, failing only on the first tool call with
`client.graphClient is not a function`. Nothing at startup validates the
wiring. Prepared fix: resolve it in `mcp.mjs` with `createRequire`
(`const require=createRequire(import.meta.url)`) and explicit imports of
`createGraph`/`relationships.js` passed into a small factory, or add a
startup self-check in `call()`'s lazy init that throws a named error if
`client.graphClient` isn't a function. Either converts a silent landmine
into a loud failure; the self-check is three lines.

### C8 — Shared-link landing puts a raw MBID in the From box — UX, low
`web/app.js:325` (main): on load with `?artist=<mbid>`,
`$('from').value = initial` sets the input's *visible text* to the MBID
itself (the permalink parameter is `p.root.id`, an MBID — see
`permalink()`/`openArtist()`). The explore view then opens correctly, but
the user is left staring at a UUID in the search box on every shared link.
Prepared fix: in `openArtist()`, after `rootID` is set, write
`$('from').value = p.root.name` when the current input value equals the
requested id (or unconditionally in explore mode — `searchArtist()` already
sets the name before submitting, so overwriting with the same name is
harmless).

### C9 — Search grouping and name resolution disagree about what "the same name" means — search consistency, low–medium
`web/graph.js:52–54` (main). `search()` groups results by `rawNorm(name)`
— NFKC + lowercase + trim, with **no dash folding and no internal
whitespace collapse** — while `resolve()`/`candidates()` match on
`norm()`, which under `dash-v1` folds all dash variants to a space and
collapses whitespace. Artists whose credited names differ only by dash
variant (ASCII `-` vs U+2010 `‐`, the Yo-Yo Ma class) or by a doubled
internal space therefore appear as *separate* suggestion groups with
visually identical names, each showing `matches = 1` and no "+N"
expander — the search layer recreating, on its own, the "are these
duplicates?" confusion the rest of the pipeline works to avoid.
`expand` has the mirror-image fragility: it looks the group up by
`groups.get(display)` with `display = rawNorm(q)`, which succeeds only
because the app feeds it the artist's canonical name verbatim. Prepared
fix: key the groups by `norm(r.name)` and look expand up by `norm(q)` —
one definition of same-name across search, grouping, and resolution; the
representative's display name is unaffected (it comes from the row).

### C10 — `rows()` returns undefined entries silently; failures surface as distant TypeErrors — robustness, very low
`web/graph-client.js:86–90` (main): `ids.map((i,j)=>data[j][i%n])` never
checks the entry exists. A short or sparse block yields `undefined` rows
that explode later inside `artists()`/`hydrate()` destructuring with
messages that name neither the section nor the block. Distinct from H7
(missing `block_size` ⇒ NaN keys, settled): this is missing *entries* in a
well-formed manifest. Prepared fix: in `rows()`, throw
`Error('Missing '+section+' row '+i)` on an undefined entry — one line,
turns a data corruption into a locatable error.

### C11 — Non-static `api()` parses the body before checking the status — error handling, very low
`web/app.js:17` (main): `const v = await r.json(); if(!r.ok) throw
Error(v.error||'Request failed')`. Against the Go dev server this is fine,
but any non-JSON error body (a proxy 404 page, a static-host fallback if
the meta tag is ever missed — cf. B6) makes `r.json()` throw a
`SyntaxError` whose message ("Unexpected token <…") replaces the actual
HTTP status. Prepared fix: `const v = await r.json().catch(()=>({}))` —
one clause, keeps the status path authoritative.

---

## 3. C#/.NET tool (`semantic/Program.cs`) — reviewed, essentially clean

66 lines, three subcommands (`query`, `validate`, `stats`), all read-only
in effect: the SPARQL command runs a caller-supplied query file against a
locally loaded graph, `validate` returns exit 1 on SHACL
non-conformance, `stats` opens SQLite with `Mode=ReadOnly` and counts
three tables from a hardcoded name list (the string interpolation into
`CommandText` iterates that constant array — no injection surface).
Minor notes only: (a) all failures are unhandled exceptions with stack
traces — acceptable for a CI tool, unfriendly for a human one; (b) the
`query` command will execute whatever SPARQL it is handed, including
`SERVICE` clauses that make network calls — by design for a local tool,
worth one line in its README if it ever gets one; (c) results are written
to stdout unpaginated, so a `CONSTRUCT` over a large graph is a memory
event — the CI seed graph makes this theoretical today.

---

## 4. Verified clean (checked this round, no bug)

- **Autocomplete race discipline** (`app.js:238–253`): the per-instance
  `sequence` counter + `AbortController` + version checks on both the
  search and the "+N" expand paths are correct — stale results are
  dropped on every interleaving traced (type-during-search,
  type-during-expand, pick-during-expand). The expand request carries no
  signal, but its result is version-gated, so the worst case is a wasted
  fetch.
- **Dimension-switch cancellation** (`app.js:289–298`): incrementing
  `dimensionRequest` *before* the same-dimension early return is the
  cancellation mechanism for an in-flight 3D bundle load, and it works —
  a superseded continuation observes the bumped counter and bails.
- **Scheduler deadlock-freedom** (`graph-client.js:20–26,44–83`):
  `blocks()` awaits `index()` *outside* any scheduled function, and no
  scheduled function awaits another scheduled promise, so the 8-slot pool
  cannot deadlock; FIFO order keeps index/directory loads from starving.
- **Coalescing slice math** (`graph-client.js:52–83`): members are sliced
  from group bytes by exact `[start-g.start, +size)` offsets; group
  formation respects pack boundaries and the span/gap caps; duplicate
  block ids are deduped before grouping and re-expanded in order on
  return.
- **Content-Range validation** (`graph-client.js:69`): the check
  `header.startsWith('bytes <start>-<end>/')` is the correct prefix form
  of the `Content-Range` grammar, and status/length are both verified on
  the network path with one retry.
- **`neighbors()` paging arithmetic** (`graph.js:181–191`): `total`
  counts only filter-passing unique destinations, and
  `next = offset+steps.length < seen.size ? … : null` terminates exactly
  at the end of the list, including when `offset` overshoots.
- **`path()` route assembly for `limit>1`** (re-verified against round 1):
  meet-node score double-count is corrected (`x.score + y.score −
  value(m)`), and the right-half pair re-expression
  `[y.ids[i], p[1]]` reversed is correct.
- **`describePath()` paging loop** (`graph.js:196–220`): `offset =
  page.next` strictly increases (a non-final page always returns ≥1
  record), so the B11 100-record cap cannot spin.
- **MCP argument schemas** (`mcp.mjs:14–27`): zod bounds match the
  client's own validators everywhere checked (`limit` 1–10, `depth`
  1–8, `maxBranch` 1–250, `maxConnections` 0–1000, `seed` uint32,
  `frontier` ≤64); `relationshipMask()` applies `strict` first and lets
  explicit category flags override it, which is the least surprising
  order. The lazy-init in `call()` shares one in-flight `graphClient()`
  promise across concurrent first calls and resets on failure.
- **XSS surface in `app.js`**: all dynamic text goes through
  `textContent` (`el()`), and the one URL sink (`link()`) validates
  `https:` before assigning `href`. No `innerHTML` anywhere in the file.
- **Reset flow** (`app.js:284–287`): the programmatic
  `$('filter-options').onchange()` after a reset cannot stomp the status
  line — its handler is guarded by `model.nodes.size ||
  $('submit').disabled`, both false at that point.

---

*Basis: `web/app.js` (327 lines), `web/graph-client.js` (107),
`web/graph.js` (370), `web/graph-worker.js` (16), `web/relationships.js`
(88), `web/index.html` (id inventory), `mcp.mjs` (28), `package.json`,
`semantic/Program.cs` (66) — all at `main`; plus the
`fix/review-bughunt-cleanup` versions of `web/graph.js`, `web/app.js`,
`web/graph-client.js` for the §1 fix-completeness diffs. Nothing was
executed; all mechanisms were verified by reading.*
