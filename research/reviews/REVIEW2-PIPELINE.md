# MusicAtlas — review round 2, slice B: data pipeline & deploy scripts (2026-12-06)

Scope: `main` branch, read read-only via `gh api` (plain-text only; nothing
executed, no clone). Covered: `scripts/install-index.py`, `scripts/people.py`
(main version; H5 interactions flagged), `scripts/owl-people.py`,
`scripts/owl-release.py`, `scripts/static-index.py` and `scripts/topology.py`
beyond the round-1 items, `scripts/bulk_relationships.py`,
`scripts/search-index.py`, `scripts/rank-index.py`, `scripts/corpus.py`,
`scripts/pages-release.py`, and the shell layer (`pages.sh`,
`publish-range.sh`, `bulk.sh`, `snapshot.sh`, `priority.sh`, `wikidata.sh`,
`publish-owl.sh`, `chart-collaborations.sh`) plus `.github/workflows/pages.yml`.
`scripts/embeddings.py` excluded (another slice). Findings B1–B11 / H1–H7 /
R1–R8 from `REVIEW.md` / `BUGHUNT.md` are **not** repeated; numbering here is
P1… so the two rounds can be merged without collisions.

---

## P1 — `wikidata.sh` groups SPARQL results that are not sorted — silent participant loss in seed recordings — medium, proven mechanism

`scripts/wikidata.sh:18-19`. The recordings query has **no `ORDER BY`**, and
the jq post-processing does:

```jq
.results.bindings | group_by(.track.value)[] | {id:("wd:recording:"+...), participants:(map(...)|unique_by([.id,.role]))} | select(...)
```

jq's `group_by` groups only *adjacent* equal keys; it does not sort (unlike
`unique_by`, used correctly at lines 12/15, which sorts internally). SPARQL
result order is implementation-defined, so rows for one track can arrive in
several runs. Each run becomes a separate fact object carrying the **same**
fact id (`wd:recording:<track>`) but only that run's subset of participants.
Downstream, every consumer dedupes by id — `corpus.py`'s seed dict (last one
wins, in file order) and Go `ingest` (full replace per id) — so exactly one
arbitrary participant subset survives and the rest of the track's
performers/producers silently vanish from the corpus. No count anywhere
detects it: the surviving fact is well-formed, and the stats reconcile
against whatever was imported.

Fix: sort before grouping — `.results.bindings | sort_by(.track.value) |
group_by(.track.value)[] | …` (one word), or add `ORDER BY ?track` to the
query. Belt-and-braces: after the jq pass, assert no duplicate ids in the
output (`jq -e` over a `group_by(.id)` length check) for all three seed
files this script writes.

## P2 — Post-processing steps rebuild sections in place, manifest last; `publish-range.sh` then tars the directory uncritically — partial-build corruption can be packaged — medium, proven control flow

The index directory is mutated in place by three successive scripts, each of
which **deletes the old section packs first and writes `manifest.json` only
at the very end**:

- `people.py` pack: deletes `profile-*.bin`/`timeline-*.bin` (lines 73–74),
  then builds profiles/timeline — the timeline pass (lines 79–87, iterating
  `tenures.jsonl.gz`) runs *after* the deletion; manifest written at line 88.
- `topology.py`: deletes `topology-*.bin`/`witness-*.bin` (lines 40–41)
  before the rebuild loop; manifest written at line 65.
- `search-index.py`: deletes `search-*.bin`/`search-directory-*.json.gz`
  (lines 62–63), writes the new pack index at `finish()` (line 75), runs its
  (strong) self-verify at line 79, and only then writes the manifest
  (line 83). A verify failure therefore leaves the on-disk manifest pointing
  at a search section whose packs were already replaced.
- `static-index.py` itself has the milder form: the size-budget assert
  (line 139) runs *after* the manifest is written (line 135), and `build()`
  never cleans the output root, so pack files from a previous, larger or
  aborted build linger in the directory.

Any crash, OOM, or failed assert mid-sequence leaves a directory whose
manifest references deleted packs (or omits new ones) — and nothing
downstream re-checks internal consistency of the directory as a whole
(`static-index.py --verify` round-trips facts/incidence only; it does not
check profile/timeline/search/topology sections against the manifest).
`publish-range.sh:20` then does `tar -C "$src" -cf … .` — the whole
directory, stale and stray files included — and its pre-publish asserts
(lines 8–15) check stats and `people_stats`, not file inventory or section
integrity. The failure mode is a release tar that installs cleanly and
serves a site with a broken section, produced by a pipeline in which every
individual step either passed or was rerun "from the step that failed"
against a half-mutated directory.

Fix: make each post-processing step build its section under fresh file
names and swap the manifest entry atomically (the manifest write is already
last — keep it, but stop deleting the old packs until the new manifest is
on disk), or snapshot the index directory before the post-processing
sequence and restore on failure. Add to `publish-range.sh` a pre-tar
inventory check: every file named in the manifest exists, and no
`*.bin`/`*.json.gz` file in the directory is unreferenced by it. Also move
`static-index.py`'s size assert before the manifest write and have
`build()` refuse a non-empty output root (mirroring
`bulk_relationships.py:283`'s "output must be fresh" guard).

## P3 — Ranking data is sourced from the repo's current `corpus/priority.json` at install/deploy time, not from the corpus the index was built from — release plumbing, medium-low, proven

`scripts/rank-index.py:30` builds the `popular` ranks from
`Path(__file__).resolve().parents[1]/"corpus/priority.json"` — the file in
whatever checkout runs the install. But the index being installed was built
against a *frozen* seed: `bulk.sh:20` copies `corpus/priority.json` into
`bulk/<version>/seed/`, and `static-index.py:61` / `search-index.py:42` read
their ranks from that seed directory. `install-index.py:29` invokes
`rank-index.build()` in three contexts — the real Pages deploy
(`pages.yml` → `pages.sh`, against the current `main` checkout),
`publish-range.sh:23`'s test site, and local test installs. Consequences:

- If `corpus/priority.json` is refreshed on `main` after a corpus release
  is cut, the next code-only redeploy silently re-ranks the deployed site
  against a chart snapshot that does not correspond to the frozen data —
  search ranks (seed-frozen) and generation ranks (repo-current) now come
  from two different chart snapshots inside one manifest.
- `publish-range.sh`'s test site is not tested with the ranks the release
  was built with, so the pre-publish browser test can pass on ranking
  behaviour that differs from what the data implies.

Fix: `rank-index.build()` should read the priority file that travels with
the index — `static-index.py` already loads `seed/priority.json` at build
time; have it record the chart (or its hash) in the manifest/stats, and
have `rank-index.py` consume that (falling back to the repo file only for
the seed-only local path in `pages.sh`, where seed *is* `corpus/`).

## P4 — The OWL export is hard-wired to one snapshot's counts — medium-low, proven

- `scripts/owl-people.py:42`:
  `assert counts["professional_assertions"]==815274 and counts["typed_artists"]==2359441`
  — literal expected counts for the 2026-11-25 corpus. Any future corpus
  fails the export outright (loud, but it makes the script single-use and
  invites "just update the constants" edits that defeat the check's
  purpose).
- `scripts/publish-owl.sh:6` greps the build log for the same magic number
  (`professional_assertions.*815274`), line 5 hardcodes the tag
  `owl-mb-20261125-002239` (a fifth hand-copied release string, extending
  REVIEW B5/R6), and line 9 writes release notes with **literal** counts
  (7,744,208 facts; 2,359,441 typed profiles; 665,920 memberships) — of
  which the grep guard checks only one, and indirectly (via the log, not
  the artifact). A future run with edited constants publishes notes whose
  other numbers are silently wrong.

Fix: derive the expected counts from the corpus manifest/stats at runtime
(the way `owl-release.py:55-56` already asserts `stats==expected` against
`stats.txt` — that pattern is the model), generate the release-notes
numbers from the same source, and take the tag from the same single
release constant proposed in R6.

## P5 — `people.py` extract joins two data sources by dump-local row IDs with no provenance check — medium-low, proven mechanism

`scripts/people.py` extract takes `--stage` (SQLite) and `--archive` (the
MB tar) as independent arguments. Link selection, relationship kinds and
artist GIDs come from the stage (lines 22–29); begin/end dates and the
`ended` flag come from the **tar's** `link` table, matched by
`row in links` (line 49) — i.e. by MusicBrainz dump-local integer link IDs,
which are not stable across dumps. Nothing records or compares which dump
either input came from. In the intended flow both come from the same dump
(`bulk.sh`'s per-version stage), but the script's interface does not
enforce it: point `--stage` at last month's stage and `--archive` at this
month's tar and the run completes, attaching one dump's dates to another
dump's relationships wherever IDs happen to collide, with counts that look
plausible. (The related type lookup in pack, `types[str(a["type"])]` at
line 72, at least fails loudly on a missing ID.)

Fix: stamp the stage with its source dump version at load time
(`bulk_relationships.load()` knows the archive), and have extract assert
that the archive's version (from its path or the dump's own metadata)
matches before joining; failing that, emit both input paths + the stage's
archive hash into `types.json` so a mismatch is discoverable after the
fact.

## P6 — `install-index.py` writes manifest pointers to files it may not have written — low, proven

`scripts/install-index.py:34-38`:

```python
for key in ("artist_starts","search_directory"):
    name=key+".json.gz"
    if key in m:
        (dest/name).write_bytes(...)
    m[key]=prefix+name
```

`m[key]=prefix+name` is outside the `if`: a manifest lacking
`artist_starts` (any builder other than the current `static-index.py`,
which does emit it at line 132) is published with `artist_starts`
advertising a file that was never written — the client's first fetch 404s
instead of the install failing. Same function, line 32–33: the legacy
`atlas` entry is popped and `(dest/old).unlink(missing_ok=True)` trusts a
manifest-supplied relative path with no containment check (internal
pipeline only, but the tar it extracts at line 17 is a release asset).

Fix: only set `m[key]` inside the `if key in m` branch (and decide
explicitly whether a missing `artist_starts` should be a hard install
error — it should), and resolve-and-contain the `atlas` path under
`dest` before unlinking.

## P7 — Two hand-maintained web-asset lists have already drifted; neither is derived from what the page actually loads — low, proven

`scripts/pages.sh:23` (the deployed site) and
`scripts/publish-range.sh:25` (the browser-tested site) each carry a
literal `cp web/{…}` file list. They already differ:
`cytoscape.LICENSE` and `force-graph-3d.LICENSE` are deployed but absent
from the tested site. The drift so far is cosmetic, but the mechanism is
the finding: the pre-publish browser test certifies a file set that is
*not* the deployed file set, and neither list is checked against the
assets `web/index.html` / the app modules actually reference. The next
asset added to one list only either ships untested or is tested but never
deployed — and a missing-file 404 in production would still show a green
browser test, because the test's copy step makes the same omission
invisible (it tests the list, not the page's needs).

Fix: one shared list (a `web-assets.txt` or a shell variable in one
place) consumed by both scripts, plus a cheap completeness check: every
local `src=`/`href=` referenced by `index.html` and every module the app
loads by name appears in the list.

## P8 — One placeholder credit poisons an entire recording fact in the bulk door — low-medium, proven

`scripts/bulk_relationships.py`: `actor()` returns `None` for excluded,
placeholder and malformed credits (lines 52–56); `recording_facts()`
appends that `None` into the participants list (line 152); and
`normalize_fact()` rejects the whole fact if *any* participant is `None`
(line 60). So a recording credited to a real artist **and** one generic
credit (a `[theatre]`-style excluded ID, a "Various Artists" credit line)
loses *all* of its edges through the bulk door — the exclusion, whose
intent is "this credit is not an artist", silently becomes "this recording
does not exist". This is a third door-divergence mechanism alongside
REVIEW B8/H4 (which covered caps and prefix/name normalisation, not this
poisoning), and it preferentially removes exactly the compilation/session
recordings where generic credits cluster.

Fix: drop `None` participants in `recording_facts()` before
`normalize_fact()` (the `<2 distinct artists` check at line 63 already
rejects facts that become singletons), keeping `None`-rejection as the
rule for the hand-curated seed path if that strictness is wanted there.

## P9 — `topology.py` silently collapses duplicate same-category witnesses from the base export — low, proven mechanism

`scripts/topology.py:47`:

```python
pairs={(row[j],evidence[row[j+1]][3]):row[j+1] for j in range(0,len(row),2)}
```

A dict comprehension: if the base adjacency ever contains two entries for
the same (destination, category bit) with different witnesses — e.g. a
recording witness and a performance witness, both category bit 1 — the
later row silently overwrites the earlier, and which one survives depends
on adjacency row order. Today this is safe only because `static.go`'s
export maintains one witness per (pair, category) (see REVIEW R8); that
invariant is neither stated nor asserted at this consumption point, so a
future exporter change degrades witness choice silently instead of
failing.

Fix: build `pairs` with an explicit collision rule (keep the existing
witness, or assert): replace the comprehension with a loop that asserts
`(dest,bit)` is unseen, so an invariant break is a build error.

## P10 — `owl-release.py`'s "self-contained" header relies on a silent-no-op string replace — low, proven

`scripts/owl-release.py:21` strips the `owl:imports` of the external
relationship-types file from `music.ttl` by exact string replacement so
the declarations can be embedded instead. If the `.ttl` source formatting
changes by so much as a line break, `str.replace` no-ops silently and the
published "self-contained, no network required" graph (the docstring's
promise) still imports from a raw.githubusercontent URL — the same
failure class as REVIEW B6's sed, in the artifact whose entire selling
point is self-containment.

Fix: assert the replacement happened (`assert stripped != schema or
"owl:imports" not in schema`) before writing the header.

## Minor nits (one line each)

- `scripts/static-index.py:61-62` — a seed directory without
  `priority.json` is silently accepted (`else {"artists":[]}`), stamping
  every search row with the default rank 1,000,000; search ordering
  degrades with no signal. Make it a hard error outside the seed-only
  local path.
- `scripts/static-index.py:111` — `ids[a["id"]]` raises a bare `KeyError`
  (an MBID, no fact id) if a source fact references an artist the graph
  export lacks; after hours of build time this is an expensive riddle.
  Wrap with the fact id.
- `scripts/bulk_relationships.py:235` and `scripts/people.py:34` — shard /
  people gzip streams are written with the default (current-time) mtime,
  so identical data produces different bytes per run and the shard
  manifest's sha256s (bulk_relationships.py:268-271) can never verify a
  rebuild. `mtime=0` (as `Pack` already does) closes it.
- `scripts/pages.sh` — `$output` is never cleaned before assembly;
  harmless in CI (fresh runner) but local runs accumulate stale
  `api/v1/data/<version>` directories that `upload-pages-artifact` would
  happily ship if run by hand.

## H5 interaction notes (fix branch `fix/review-bughunt-cleanup` vs this slice)

H5 changed `people.py` on the fix branch (extract also streams
`names.jsonl.gz`; pack rewrites the **artist** section with canonical
MusicBrainz names). Against the main-branch pipeline reviewed here:

1. **Ordering becomes load-bearing.** `search-index.py` builds terms and
   display names from the artist section (lines 40, 51–59), and
   `topology.py:16` asserts artist-ID alignment with the graph export.
   IDs are untouched by H5, so topology is safe; but search must run
   *after* `people.py pack` or the search section keeps credited-name
   display strings while the artist section shows canonical names (and
   vice versa on a rerun). The canonical sequence (people → topology →
   search) already satisfies this — but per REVIEW R5 nothing enforces
   the sequence, and H5 widens what a wrong order costs.
2. **Stale artist packs.** Main's pack deletes only `profile-*.bin` /
   `timeline-*.bin` before rebuilding (lines 73–74). The H5 artist-section
   rewrite must likewise glob-delete `artist-*.bin` first, or a rebuild
   with fewer artist packs leaves stale higher-numbered packs in the
   directory — which P2's uncritical tar then ships (bloat at best; in
   directory-mode installs they also feed `install-index.py`'s version
   digest, changing the snapshot identity for identical content).
3. **No OWL interaction.** `owl-people.py` takes its names from the stage
   DB's `artist.name` (line 15), i.e. already canonical — H5 brings the
   site in line with the OWL release, not the reverse.

## Verified clean (checked, no bug)

- **`graph.go` ingest vs `bulk.sh` import order** — the suspected
  seed/bulk divergence does not exist: `ingest` deletes a fact's
  participants before re-adding them (`graph.go:64,101`), so
  `bulk.sh:56-63`'s seed → priority → longtail order fully implements
  corpus.py's "bulk supersedes seed", matching `source_facts`. (Artist
  *names* remain last-writer-wins — that is H5, settled.)
- **`bulk.sh`** — `flock` guard; archive checksum verified on *every* run
  (line 31), including resumed ones; shards built in a fresh `mktemp`
  dir and moved into place only on success (lines 33–49); the stage DB
  lives inside the per-version root, so `bulk_relationships.load()`'s
  early-return on a complete stage cannot mix dumps in the scripted
  flow; graph built as `graph.sqlite.build`, `PRAGMA quick_check`ed,
  then renamed (lines 54–65); release created as draft, assets uploaded,
  then undrafted (lines 71–79) — a failed upload never publishes.
- **`pages-release.py`** — strict tag regex (line 9), the `.sha256` is
  downloaded and the tar's digest verified *before* install (lines
  17–20); a corrupt release asset fails `pages.sh` loudly in CI (the
  healthy counterpart to REVIEW B5's silent-green missing release).
- **`snapshot.sh`** — `set -euo pipefail` covers the
  tar → `rdf-dump` → zstd pipeline; checksum before use; shard written
  to a temp name and renamed.
- **`static-index.py verify()`** — `zip_longest` fact-count check, exact
  per-fact equality against `source_facts`, and full incidence
  recomputation (lines 164–183). The strongest check in the pipeline.
- **`topology.py:15-16`** — artist counts *and* per-artist IDs are
  asserted against the graph export before any merging (the asserted
  counterpart to B4's unasserted timeline consumption).
- **`search-index.py verify()`** — directory/block boundary assertions
  plus exact-name coverage of every non-excluded artist (lines 16–36),
  run at build time.
- **`rank-index.py:28`** — topology row count asserted against the
  manifest artist count before degrees are used.
- **`people.py` extract:58** — asserts all three required dump tables
  were seen before writing `types.json`.
- **`bulk_relationships.py load()`** — per-table transactions with a
  `loaded` marker table make stage loading resumable, and missing
  tables raise (lines 92–106); `build()` refuses a non-fresh output
  directory (line 283).
- **`install-index.py` tar path** — extraction uses `filter="data"`
  (line 17), and the published `api/manifest.json` is written last
  (line 45), after all section paths are rewritten.

---

*Basis: all files listed in the scope note, at `main` HEAD as fetched
2026-12-06, plus `graph.go` (ingest only, for the bulk.sh cross-check)
and `scripts/search-index.py`. Nothing was executed; every mechanism
above is established from the code as written.*
