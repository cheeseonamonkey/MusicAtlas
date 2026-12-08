# MusicAtlas — Big Context Dump

*Dumped 2026-11-28. This is a raw context document, not a finished paper: everything known, measured, sampled, or merely suspected about MusicAtlas and its dataset, in one place, for later writing. Status labels follow the house discipline: **MEASURED** (exact over the stated object), **SAMPLED** (computed over a stated sample), **BOUNDED** (a bound, not a measurement — never typeset as one), **PREDICTED**, **UNTESTED**.*

---

## 1. What MusicAtlas is

An open, evidence-backed music relationship atlas. Originally a musical "six degrees of separation" toy; it became a queryable graph of who is connected to whom in recorded music, where every connection carries evidence (a recording, a cover, a production credit, a membership) with a source link.

- Live site: https://cheeseonamonkey.github.io/MusicAtlas/
- Repo: cheeseonamonkey/MusicAtlas (GitHub)
- Tagline material (user's casual draft): "I made an interactive map of 1.6 million musicians and how they're connected… You can explore connections between artists through collaborations, band memberships, covers, production credits, etc., or find the shortest connection chains between seemingly unrelated musicians. It's free, open-source, and has over 7.7 million relationship records. I've probably spent more time playing with it than I care to admit lol."

### 1.1 The three numbers that get confused (read this first)

| Number | Unit | Source |
|---|---|---|
| 7,744,208 | **Facts** — canonical evidence records (a recording, cover, membership…) | manifest stats |
| 22,789,513 | **Participant relationships** — fact↔artist incidences (sum of participants over facts) | manifest stats |
| 13,894,408 | **Directed projected edges** — artist↔artist pairs after projection, stored in both directions, one best witness kept per (pair, category) | manifest `directed_edges`; independently reproduced by our loader (exact match) |

Undirected, the projected graph has 6,947,204 pair-category slots; unique artist pairs are fewer still, because one pair can hold several category slots (e.g. linked by both a recording and a cover). The site quotes facts (the honest evidence count). Analysis below runs on the projected topology (the graph you actually walk).

### 1.2 Scale (MEASURED, from the published manifest, snapshot 8d3d6e7909368e666749)

- Artists in graph: **1,595,768**
- Facts: **7,744,208**
- Participant relationships: **22,789,513**
- Directed projected edges: **13,894,408**
- People layer (separate, from README/manifest `people_stats`): 2,359,441 typed artist profiles in the source dump; 1,312,457 typed artists in the web index per manifest; 815,274 professional relationship assertions in the selected types, of which 737,790 have both endpoints in the graph; 665,912–665,920 band memberships, 164,661 with at least one date field.
- Sources: MusicBrainz (CC0 core data) and Wikidata (CC0), plus a small curated seed. Popularity/acquisition order from ListenBrainz (CC0), used as an ordering, never as an exclusion rule.

---

## 2. Architecture (why it works the way it does)

### 2.1 The pipeline

1. **Canonical corpus is JSONL facts.** Each row: a recording / performance / cover / tribute / membership with stable IDs, participant roles, and an https source URL. Re-importing a fact replaces its participants in one transaction.
2. **SQLite is a disposable projection** of the JSONL, built by the Go program (`degrees`): tables `artist`, `alias`, `fact`, `participant`. Used by the CLI (`find`, `neighbors`, `stats`, `fetch`, `serve`) and as the traversal reference implementation (bidirectional BFS, expanding the smaller frontier, max path 12 by default in the web product; CLI flag allows up to 32).
3. **Bulk corpus** is staged from the full MusicBrainz CC0 PostgreSQL export, one table at a time (scripted, resumable, checksum-verified). Only relationship evidence is emitted — no solo discographies. Placeholder artists and oversized recording credits are excluded. Repeated title/role/artist sets are collapsed. Marked song covers with a uniquely credited unflagged reference version are emitted as `cover-reference` — explicitly *not* a claim of original authorship; strict mode excludes them.
4. **Static range API for GitHub Pages.** The full graph is re-projected for the web: integer topology, interned strings, one witness per projected (pair, category) edge, a separate incidence index so the full evidence remains retrievable. Sections: `artist`, `search`, `topology`, `witness`, `fact`, `incidence`, `profile`, `timeline`. Files are packs of independent gzip members (packs capped at 16 MiB); a section index maps each block to (pack, byte offset, compressed length); the browser fetches only the needed byte ranges via HTTP Range (206), coalesces ranges within 8 KiB / 256 KiB, dedupes in-flight requests, runs 8 concurrent reads, keeps an 8 MiB compressed-weight LRU cache, and decompresses with `DecompressionStream` inside a Web Worker. Bidirectional BFS runs on topology first and hydrates names/evidence only for the result. The build round-trips every fact against the canonical release and verifies incidence before publication via GitHub CI.
5. **The user's build note:** compiling the full database took ~18 hours on a beefy cloud server. Analysis of the compiled projection (Section 4) took ~4.5 minutes on a small VM — the cost was paid once, at build time, by design.

### 2.2 Semantics are the product

`ontology/relations.json` is the single source of truth for relationship semantics. It drives Go validation, the Python bulk importer, and generated OWL types + SHACL shapes (`scripts/schema.py`).

Fact kinds in the core corpus, with role rules:

| Kind | Roles | Required | Strict? | Mode |
|---|---|---|---|---|
| recording | performer, featured, producer | performer or featured | yes | credit |
| performance | performer, featured, producer | performer or featured | yes | credit |
| cover | performer, original | both | no | cross |
| cover-reference | performer, reference | both | no | cross |
| tribute | performer, original | both | no | cross |
| membership | member, group | both, exactly one group | yes | cross |

Traversal classification (`classify`): producer↔producer pairs never form an edge; a producer paired with anyone else yields a `production` edge; a featured participant yields a `featured` edge; cover-family kinds only connect across the performer/original divide — **two artists who both covered the same song are NOT connected to each other**, only each to the original artist. Deliberate exclusions, stated in the README: no genre, playlist, label, or compilation shortcuts; recording credits are not claimed as proof of in-person interaction; membership does not assert two members played together at the same time.

### 2.3 Category system (web, `ontology/categories.json`, edge encoding `category-v1`)

Each projected edge's weight packs a witness index (weight >> 5) and a 5-bit category mask (weight & 31):

| Bit | Category | Kinds |
|---|---|---|
| 1 | Collaborations | recording, performance, featured, collaboration |
| 2 | Memberships | membership, member of band, founder, subgroup |
| 4 | Production | production |
| 8 | Covers & tributes | cover, cover-reference, tribute |
| 16 | Professional / other musical roles | is person, artist rename, teacher, conductor position, artistic director, supporting musician, instrumental supporting musician, vocal supporting musician, artist-in-residence, composer-in-residence |

Five independent UI switches filter traversal by these categories. Because the mask is stored per edge, category ablation (Section 4.4) is computable directly from the published topology with no other data.

### 2.4 The other implementations (polyglot on purpose)

- **Go**: CLI, SQLite projection, BFS, RDF export, static export.
- **Python**: bulk staging, static index builder, people/atlas/topology packers, schema generation. Leiden community detection (igraph) builds the global overview: the atlas view renders the 100 largest Leiden communities (explicitly *not* genre classifications).
- **JavaScript**: the range client (`graph-client.js`), graph algorithms (`graph.js`), worker (`graph-worker.js`), UI (`app.js`, `viewer.js`); Cytoscape.js for 2D, 3D Force Graph (Three.js) for 3D. A read-only MCP adapter (`mcp.mjs`, official SDK, stdio) exposes `music_stats`, `music_search`, `music_path`, `music_neighbors`, `music_evidence`, `music_profile` over the same lazy static client.
- **C# / .NET 10** (`semantic/`): a read-only semantic tool using dotNetRDF — SPARQL queries and SHACL validation against the ontology and RDF snapshots, opening the SQLite index read-only. Explicitly a migration slice, *not* a second ingestion/traversal engine.
- **OWL/RDF**: `ontology/music.ttl` plus relations/temporal/shapes TTL files; streaming N-Triples snapshots of MusicBrainz dumps; a portable single-file OWL release (`MusicAtlas.ttl.gz`). The original "SevenDegrees" RDF namespace is retained deliberately so the rename to MusicAtlas does not invalidate published data.

### 2.5 Known weaknesses / smells (from code reading + live use, 2026-11-27/28)

- **Search is prefix / word-prefix only** (`sorted-prefix-v1`), no arbitrary infix. Real-world bite #1: "Weird Al" Yankovic is not findable by typing `Weird Al` (autocomplete returns other acts); searching `Yankovic` works. Real-world bite #2: in the new UI on 2026-11-27, Yo-Yo Ma could not be found by autocomplete under Yo-Yo Ma / Yo Yo Ma / Yoyo Ma variants and path search returned "Artist not found", despite Yo-Yo Ma paths working in the older UI/screenshots — unresolved: hyphen tokenisation regression vs missing index shard. **UNTESTED** as to root cause.
- **One witness per (pair, category) in the topology projection**: great for BFS size/speed, but the witness ranking (recording 0, performance 1, else 2, then fact ID) is baked in at export; the projection is not the evidence — full evidence requires the incidence/fact sections.
- **UI chain multiplicity**: the current UI offers multiple chains per pair (e.g. Taylor Swift → Slayer has ≥2: via Richard Cheese and via Vitamin String Quartet). Any "the chain" claim must say which chain / how many were offered.
- **Dragging nodes does not work for an automated browser** (tested 2026-11-28): in 2D Cytoscape, drag gestures and hold-and-move on a node left it exactly in place; in 3D, dragging rotates/pans the camera. All browser-gathered map screenshots are natural layouts, made readable by shrinking maps via Advanced settings (Depth 1, Max per artist 6, Links per growth 10) + Fit. Human hand-arrangement remains the quality route for marketing shots.
- **Stale doc**: `corpus/README.md` still describes the seed-era graph ("Current graph: 773 artists, 685 facts") next to the main README's 1.59M/7.74M — drift that will confuse contributors.
- **Go server-side `neighbors()`** materialises every co-participant pair per artist before classification (a self-join over participants). Fine for the seed-scale SQLite tool; it is not the web path, by design.
- **Namesakes/ambiguity**: name resolution in the Go tool rejects ambiguous names outright (exact, case-insensitive name or MusicBrainz ID only). The web search ranks by exact match, then full-name match, then popularity rank.

---

## 3. The user experience that motivated the analysis

- The user has **yet to not find a chain** between any pair they have tried (statement 2026-11-28, recorded in memory; supersedes the same claim made 2026-11-27).
- The longest chain the user found manually was reported as 5 (2026-11-27, via Pinkfong starts), then corrected to **"I think six"** (2026-11-28).
- Baby Shark / Pinkfong starts produced the longest chains the user had seen, which felt paradoxical: a Korean kids'-education brand should be peripheral, but one featured credit ("Baby Shark", with Luis Fonsi) places it inside the main component, one hop from a hub.
- The questions the user posed, verbatim in spirit: *What are the longest chains? Which chains cannot exist, and why?* Section 4 answers both quantitatively over the published projection; Section 5 lists what remains open.

---

## 4. Quantitative analysis of the published topology (2026-11-28)

### 4.0 Method and provenance

- Data: **published static API only** — `https://cheeseonamonkey.github.io/MusicAtlas/api/v1/manifest.json`, snapshot `8d3d6e7909368e666749`. Topology section: 3,117 blocks × 512 artists; 6 packs, ~91 MB compressed total. Artist section: 12,467 blocks × 128; 4 packs, ~54 MB.
- Loader: our own Python (`analysis/build_graph.py`), written from the manifest format. Each block is an independent gzip member holding a JSON array of rows; a topology row is a flat `[dest, weight, …]` list. Built a CSR adjacency: `offsets` int64 (n+1), `dest` int32, `cat` uint8 (weight & 31). Output `analysis/topology_csr.npz` (45 MB) + `analysis/artists.tsv` (index, MusicBrainz ID, name; row order = CSR order).
- **Verification:** built graph contains exactly **1,595,768** nodes and **13,894,408** directed edges — identical to the manifest's declared counts. The loader is therefore not inventing or dropping edges (at count granularity).
- Analysis: our own Python (`analysis/analyze.py`), scipy sparse `connected_components` (undirected) and `shortest_path` (unweighted). Full run: **264.7 s** on this VM (1.5 shared CPUs, 6 GB RAM). Raw output: `analysis/results.json`, log `analysis/analyze.log`.
- Reciprocity: **SAMPLED** — 200,000 sampled directed edges, **200,000 reciprocated**. The projected topology is, as designed, symmetric; directed BFS distances below equal undirected distances on the sample's evidence. Rows are sorted by destination (verified on 2,000 sampled rows), which the loader/analysis relied on for membership checks only.
- Caveat that applies to everything in this section: this is the **traversal projection**, not the fact corpus. An "edge" here is a (pair, category) slot with one best witness. Multi-category pairs appear once per category in the directed count. Component/diameter results are about the projected graph a user actually traverses — which is the right object for "can a chain be found" questions — and are **not** automatically claims about the underlying fact hypergraph.

### 4.1 Degree distribution (MEASURED, exact)

- Min degree **1** (no degree-0 artists in the projection), median **3**, mean **8.71**, p90 **17**, p99 **98**, max **3,353**.
- Degree exactly 1: **516,242** artists (32.3%). Degree ≤ 2: **761,138** (47.7%). Nearly half the graph is leaves and near-leaves attached to the other half.
- Top 20 hubs by degree:

| # | Artist | Degree | Note |
|---|---|---|---|
| 1 | 初音ミク (Hatsune Miku) | 3,353 | Vocaloid — a software voicebank credited across an enormous fan/producer ecosystem |
| 2 | London Symphony Orchestra | 2,885 | orchestra |
| 3 | John Coltrane | 2,413 | |
| 4 | [theatre] | 2,340 | **NOT an artist — a generic credit string acting as a super-hub. See §4.6.** |
| 5 | Snoop Dogg | 2,099 | |
| 6 | Philharmonia Orchestra | 1,973 | orchestra |
| 7 | Paulinho da Costa | 1,953 | session percussionist |
| 8 | Royal Philharmonic Orchestra | 1,927 | orchestra |
| 9 | Lenny Castro | 1,745 | session percussionist |
| 10 | London Philharmonic Orchestra | 1,680 | orchestra |
| 11 | Jim Keltner | 1,545 | session drummer |
| 12 | Dean Parks | 1,501 | session guitarist |
| 13 | Ye | 1,498 | |
| 14 | 植松伸夫 (Nobuo Uematsu) | 1,472 | composer (Final Fantasy) |
| 15 | Berliner Philharmoniker | 1,416 | orchestra |
| 16 | Ron Carter | 1,414 | session/jazz bassist |
| 17 | David Walter Foster | 1,401 | producer |
| 18 | David Bowie | 1,368 | |
| 19 | Paul McCartney | 1,367 | |
| 20 | Vinnie Colaiuta | 1,362 | session drummer |

Hub taxonomy at a glance: orchestras (5 of top 20), session musicians (at least 6), a Vocaloid, a producer, jazz institutions, and a handful of genuinely famous performers. Fame is the minority explanation for degree.

### 4.2 Components — which chains do not exist (MEASURED, exact)

All-categories graph (mask 31):

- **76,502 connected components.**
- **Giant component: 1,369,657 artists = 85.83%** of the graph.
- Next largest components: **114, 82, 81, 77, 70, 70, 66, 60, 59** — a cliff, not a gradient.
- Singleton components: **0**. Every non-giant component has ≥ 2 artists.
- Outside the giant: **226,111 artists (14.17%)** spread across 76,501 components of size 2–114.

Interpretation: "no chain exists" has an exact, enumerated answer at the projection level. Any pair with one endpoint in the giant and the other outside it, or endpoints in two different small components, has **no path at any length** — not "not found within 12", not "not found by BFS", but disconnected. Conversely, the user's experience of never failing is expected if every artist a human would name sits in the giant: named/famous artists are overwhelmingly in it, and the islands are populated by artists with a single shared credit and no other links. (Island membership by name has not yet been dumped — see §5.)

Per-category and ablated censuses (MEASURED, exact; mask = category bits retained):

| Graph | Components | Giant | Giant % | Singletons created |
|---|---|---|---|---|
| All categories (31) | 76,502 | 1,369,657 | 85.8% | 0 |
| No covers (23) | 99,406 | 1,335,914 | 83.7% | 19,285 |
| No production (27) | 115,098 | 1,325,513 | 83.1% | 36,731 |
| No professional (15) | 79,722 | 1,360,297 | 85.2% | 0 |
| No memberships (29) | **349,356** | **1,135,899** | **71.2%** | **284,641** |
| Collaborations + memberships + production (7, "strict-ish") | 103,172 | 1,325,660 | 83.1% | 19,721 |
| Collaborations only (1) | 444,639 | 1,027,160 | 64.4% | 374,382 |
| Memberships only (2) | 1,068,957 | 283,813 | 17.8% | 990,861 |
| Production only (4) | 1,237,855 | 323,982 | 20.3% | 1,225,191 |
| Covers only (8) | 1,510,045 | 82,294 | 5.2% | 1,507,736 |

Readings:

- **Memberships are the load-bearing category for connectivity.** Removing them is the only single-category ablation that collapses the giant by double digits (−14.6 points) and the only one that creates hundreds of thousands of singletons. Mechanism (interpretation, not measured separately): membership edges stitch person↔group, and groups are shared by many members across eras; a band is a clique-generator that also bridges its members' other projects.
- **Covers are not the glue.** Removing covers costs only 2.1 giant points. Covers create specific, famous shortcuts (Section 6 chains lean on them heavily) but the graph's connectedness does not depend on them. This is the quantitative answer to "covers are cheating": at connectivity level, mostly no; at *specific pair* level, often yes.
- **No single category is a graph.** Each category alone leaves a minority giant (collaborations do best at 64.4%). Connectedness is an emergent property of the *union*, dominated by collaborations + memberships.
- **Professional roles are nearly free to remove** at connectivity level (85.8% → 85.2%) — but see §4.6: the category includes "is person" links, which are identity stitches, and its hubs include artifacts.

### 4.3 Distances — the longest shortest chain (BOUNDED + SAMPLED)

Terminology (user's phrasing, 2026-11-28, and it is the right one): every "chain" in MusicAtlas is already a *shortest* path between its endpoints (BFS). The interesting quantity is the **longest shortest chain** — formally the graph's **diameter**: max over all pairs of (shortest-path distance). The user's manual record (6) is the longest shortest chain over human-sampled pairs; §4.3 below is about the longest shortest chain over the whole projection.

- **Diameter lower bound: 38 links (BOUNDED).** Iterated double-sweep BFS (12 sweeps) on the giant component converged onto one pair from both directions, repeatedly:
  - **Clare Perrott ↔ Microdoser — distance 38.**
  - Full shortest path (39 artists, MEASURED as a path in the projection; each step is a projected edge with a witness in the full data):
    Clare Perrott → Joel Tane → Shorehaven → Isaac Aquilina → Akimbo → Ashton McLernon-Smith → Maple → Saskia Henderson → Oakabella Mae → Tex Holmes → Daisy Park → Vanessa Semones → Ethan Dixon → Intrusion → Liam Demb → Phoneline Valentine → Tim Schilperoort → Redcliffe → Christian Passalacqua → Anna Dabbs → Drapht → Complete → KXNG Crooked → Craig Owens → Mike Hranica → Lower Heaven → Juan Pardo → Aaron Rhodes → Unity Ticket → Cameron Birdsall → Young Bull → Jamakee Blackburn → Migrator → Michael Crayne → SeaKings → Collin Armfield → Roachblunt → Adam Stephens → Microdoser.
  - Structure (interpretation): a long, low-degree tendril — the path stays in obscure indie/regional acts for ~20 steps before touching recognisable names (Drapht, KXNG Crooked, Craig Owens), crosses scenes, and exits down another tendril. This is a *periphery-to-periphery* path through the core, exactly the shape predicted for a diameter candidate in a core+ tendril graph.
  - The first sweep, started from a random giant node (海狗, "Sea Dog"), reached Clare Perrott at distance 26 — i.e. even a random start is far from the periphery.
  - Status discipline: 38 is a **lower bound**. Double-sweep convergence on a repeated pair is strong evidence of being at/near the true diameter, but it is not a proof; other tendril pairs could be longer. Exact diameter would require eccentricity computation for all peripheral candidates (or all 1.37M giant nodes), which was not run.
  - **UI corroboration (2026-11-28, user screenshot):** the user pulled up the Clare Perrott end in the Explore map and it shows **11 artists · 10 links** — exactly the first 10 steps of the computed path, in the same order (Clare Perrott → Joel Tane → Shorehaven → Isaac Aquilina → Akimbo → Ashton McLernon-Smith → Maple → Saskia Henderson → Oakabella Mae → Tex Holmes → Daisy Park, with the evidence line "Tex Holmes was or is a member of Daisy Park"). The screenshot is a *local map segment*, not the full pair distance: the remaining 28 steps (Daisy Park → Vanessa Semones → … → Microdoser) are outside that grown map. Note also that the web Find-path search is bounded to **12 links**, so Clare Perrott → Microdoser is *unfindable in the product UI* even though the path exists in the data — the diameter of the graph and the diameter of the product are different numbers. The user verified this directly (screenshot, 2026-11-28): Find connections for Clare Perrott → Microdoser, all 5 relationship categories on, returns **"No connection found — No path within the search limit."** Credit where due: the UI wording is honest — it claims only that no path exists *within the limit*, not that no path exists. This pair is the canonical example of limit-induced "disconnection" as distinct from component disconnection (§4.2).
- **Sampled distances (SAMPLED, 60 random giant-component nodes, full BFS from each):**
  - Mean distance (averaged per source, then across sources): **6.38** — the typical pair is ~6 apart, matching human play experience (user's sampled max ~6 over famous pairs is *above* the mean because humans pick cross-genre pairs, not random pairs).
  - Eccentricity (max distance from the source): mean **25.0**, p90 **26.1**, max **28** in sample. Almost every artist is 20+ steps from *somewhere* — the tendrils are everywhere, just rarely at both ends of a human-chosen pair.
  - Effective-diameter reading: the graph's *experienced* diameter (~4–6 for named artists) and its *structural* diameter (≥38) differ by an order of magnitude, and both are true. The difference is endpoint selection: fame correlates with degree, degree collapses distance.

### 4.4 Category ablation — what was measured and what was not

Measured (§4.2): component census per ablated graph. **Not yet measured:** per-ablation diameter/distance distribution. Prediction (PREDICTED, UNTESTED): removing covers lengthens specific famous pairs (Taylor Swift → Slayer is 2 with covers, and both known chains use a cover step) far more than it lengthens the average pair; removing memberships both disconnects and lengthens, and is the ablation most likely to raise the diameter lower bound's *typical* scale while possibly *lowering* the max (tendrils may detach entirely, becoming separate components whose internal diameter is small).

### 4.5 Hub removal (MEASURED, with a method note)

Removing the top-K degree nodes entirely (all categories) and re-censusing:

| K removed | Kept nodes | Giant among kept |
|---|---|---|
| 10 | 1,595,758 | 1,368,004 |
| 100 | 1,595,668 | 1,365,160 |
| 1,000 | 1,594,768 | 1,355,852 |

Reading: deleting the **1,000 biggest hubs** — every orchestra, session legend, and Hatsune Miku — shrinks the giant by only ~13.8k artists (about 1% of the giant). The graph's connectivity is **not a hub illusion**; it is redundantly wired at medium degree. (Method note: "giant among kept" excludes removed nodes by construction; the figure counts the largest component within the induced subgraph on kept nodes. The implementation's label-exclusion step was approximate — see `analyze.py` — so treat the third digit with suspicion, the headline not at all.)

### 4.6 Data smells found during analysis (MEASURED unless noted)

- **`[theatre]` — degree 2,340, the #4 "artist" in the graph — is a bracketed generic credit string**, not a person or group. Any path routing through it is routing through a non-entity. How many shortest paths use it is UNTESTED (betweenness not computed); its existence at rank 4 is MEASURED. Similar placeholder-shaped entries should be enumerated (bracketed names, "Various Artists"-type entries) and their degree share quantified.
- **Hatsune Miku at #1 (3,353)** is a real graph fact but a special kind of node: a voicebank is a *platform* — thousands of producers credit the same "artist". Whether platform-nodes (Vocaloids, and arguably orchestras-as-institutions) should be typed differently from persons is a modelling question the data forces.
- **No degree-0 nodes and no singleton components in the full projection** — by construction (an artist enters the topology only via a projected edge), so "isolated artist" claims must be made against the profile layer (2.36M typed profiles vs 1.60M graph artists — ~764k profile-only entities), not against the topology.
- **Reciprocity is perfect on a 200k sample** — the projection is symmetric as designed; any asymmetry found later is a bug, not a feature.

---

## 5. Open questions / not yet done

1. **Exact diameter and the periphery census.** Lower bound 38 (Clare Perrott ↔ Microdoser). Needed: eccentricity for all degree-≤2 nodes / all tendril ends (feasible: tendril ends are a small subset), or a bounded eccentricity sweep (e.g. iFUB-style) on the giant. Also: are there *other* ≥38 pairs in different tendrils, and what is the second-longest *region*?
2. **Island census by name.** The 76,501 non-giant components (sizes 2–114) have not been dumped with names. Who is in the 114-artist island? Are islands genre/era/language-coherent (a regional scene with one shared credit) or random? This is the concrete form of "which chains do not exist".
3. **Per-ablation distances.** Diameter lower bound + sampled distances under no-covers, no-production, collaborations-only, strict mode. Especially: what is Taylor Swift → Slayer with covers off (all known 2-chains use covers)? What is the longest *strict-mode* chain?
4. **Betweenness / load-bearing facts.** Which single facts (witness recordings) carry the most shortest paths? Candidates observed anecdotally: "Baby Shark" (Luis Fonsi bridge for all Pinkfong chains), "The Unforgiven / Forever" (Metallica-side bridge for Ye, Eminem, Drake, Lil Wayne). A witness-level betweenness ranking over sampled pairs is computable from the witness section.
5. **Artifact audit.** Enumerate non-artist hubs ([theatre] class: bracketed strings, generic credits, "unknown" placeholders that survived the bulk filters), their degree, and the fraction of sampled shortest paths routing through them. Decide: exclude, type separately, or keep with a flag?
6. **Platform/institution nodes.** Hatsune Miku (#1), orchestras (5 of top 20), choirs. Sensitivity: recompute diameter/components with institution-type nodes removed or split by era (an orchestra in 1960 and 2020 is arguably not one node in the way a person is).
7. **Yo-Yo Ma search failure** in the new UI (2026-11-27): root-cause (tokenisation vs shard) and a regression check that the top-1,000 degree artists are all findable by their exact displayed name.
8. **Pigeon freeform analysis** — **ARRIVED 2026-11-28**, full text at `analysis/freeform-deep-analysis.md` (own numpy/scipy on the same published CSR; scripts + raw JSON in `analysis/pigeon_scratch/`). Headlines, all independently computed and agreeing with §4 where they overlap: (a) diameter ≥ 38 confirmed from *every* start it tried, same pair (Clare Perrott ↔ Microdoser); famous seeds (Beyoncé, Coltrane, Pinkfong, Morrissey) all have eccentricity 22–24 with the *same* farthest artist (Clare Perrott); famous-seed mean distances 4.1–4.6, Pinkfong worst at 5.59; sampled random-artist eccentricity median 25. (b) Islands are mostly *sparse trees, not single-fact cliques* — only 3.2% of the first 2,000 non-giant components are perfect cliques; the 114-artist second component has density 0.018 (a chain-world). (c) Bracket placeholders: **210 bracket nodes** total, incl. [theatre] (2,340) and [traditional] (1,198); removing them strands ~719 extra artists — they are load-bearing and need re-homing, not deletion. Coltrane's degree is 87% covers edges — he is a canon index, not a cover artist. Real cover mills are 100%-covers mid-degree acts (Candy Band 557/557, Studio Megaane 537/537). (d) Topology hygiene: 100% reciprocity on its checks, 0 self-loops, every edge carries exactly one category bit; the 1,101,978 duplicate pair-slots are multi-category pairs; **true unique undirected pairs = 6,396,215**. Hub removal by *stranding*: top-10 removal strands ~1,643 artists; removing all 60 degree-≥1000 hubs strands only ~3,750. (e) **Pinkfong has degree 2** (Mini Stars + Luis Fonsi) — every Pinkfong chain funnels through Fonsi. **Name collisions: 192,108 artists (12%) share a name with another artist** ("Indigo" ×86); the pigeon's own Taylor Swift seed first landed on a degree-2 namesake vs the real degree-794 node — a live demonstration of the disambiguation risk. (f) Oddity: Sean Carroll (the physicist) is a degree-365 podcast-guest silo welded into the graph. Its file ends with 10 questions for the main pipeline (incl. witness-level forensics on the 38-path and bridge-record betweenness).
9. **Last browser chain session** (genre-collision slice, pivoted to longest-chain / no-path hunting): **PENDING at dump time — merge on arrival.** Its UI-level finds serve as spot-checks against §4 (e.g. any UI no-path pair should correspond to a cross-component pair in §4.2, or a >12 / restricted-policy case).
10. **Temporal structure.** 164,661 dated memberships exist in the people layer; the topology is atemporal. A chain can route through a band via two members who were never in it simultaneously (the semantics explicitly do not assert contemporaneity). How many shortest paths are *temporally impossible*? UNTESTED, and probably the strongest validity caveat on the whole product.
11. **Hypergraph honesty check.** All §4 results are on the pair-projection. Re-running components/diameter on a fact-respecting model (e.g. bipartite artist↔fact) would quantify how much the projection itself (clique expansion of large credits) shortens distances. Oversized credits were excluded at ingest, which bounds but does not eliminate this.

---

## 6. Verified chains (for screenshots / marketing; all verified live, default filters)

Full working list with variants: `CHAINS.md` in this folder. User's own candidate screenshots stored in `candidates/user-screenshots/` with `INDEX.md`. Hero candidates:

### 6.1 Two links

- **Taylor Swift → Slayer** — via Vitamin String Quartet (cover / cover-reference "Disciple"); new UI Chain 1 via Richard Cheese ("Look What You Made Me Do" / "War Ensemble").
- **Metallica → ABBA** — via Therion (cover-references "Fight Fire With Fire" / "Summer Night City").
- **Billie Eilish → Willie Nelson** — via Beyoncé ("34+35 remix" / "SMOKE HOUR ★ WILLIE NELSON").
- **"Weird Al" Yankovic → Green Day** — via Brian Wilson. (Search "Yankovic".)
- **Vitamin String Quartet → Metallica** — 6 chains; cleanest via Queen ("Play the Game" / "Stone Cold Crazy").
- **Beyoncé → Metallica** — 6 chains; via Ye / Eminem / Drake / Lil Wayne (all "The Unforgiven / Forever"), Swizz Beatz, or Rick Rubin (producer, "Cyanide").
- **Morrissey → Metallica** — via Jeff Beck, or via Marianne Faithfull ("The Memory Remains").
- **Kylie Minogue → Iron Maiden** — via The Shrink (DJ mix / "Phantom of the Opera" cover).
- **Morrissey → Dolly Parton** — both produced by Peter Asher. That is the entire chain.
- **Billy Joel → Wiz Khalifa** — via Fall Out Boy (cover "We Didn't Start the Fire" / featured "Uma Thurman"), or via Nas ("New York State of Mind remix" / "We Dem Boyz remix").

### 6.2 Three links

- **Beyoncé → Beethoven** — 6 chains; cleanest: Beyoncé → Billie Eilish → London Symphony Orchestra ("What Was I Made For?") → Beethoven ("Ode to Joy"). Mechanism: orchestras covering pop is the bridge into classical.
- **BTS → The Wiggles** — BTS → Sia ("ON") → Kylie Minogue (production "Fine") → The Wiggles ("Monkey Man").
- **The Wiggles → Slayer** — two versions: via Kylie Minogue → Andy Wallace (production "Spirit in Black"); and via AC/DC → Deftones (covers chain, Spotify-evidence version in the new UI).
- **Pino Palladino → Pinkfong** — 4 chains (via Emma Bunton, Stefflon Don, Ryan Tedder, or Nick Ingman — the last touches "Air on a G String").
- **Avenged Sevenfold → deadmau5** — via Josefina Vergara → P!nk (mashup "What About Us vs. Strobe").
- **Hopsin → Green Day** — via Corey Taylor → Vitamin String Quartet.
- **deadmau5 → Willie Nelson** — via The Lonely Island → Beck.
- **Pinkfong → Bert McCracken** — via Luis Fonsi → Demi Lovato.

### 6.3 Four links

- **David Bowie → Pinkfong** — 6 chains; e.g. Bowie → Madonna (Live Aid) → Nicki Minaj → Luis Fonsi → Pinkfong ("Baby Shark").
- **Pinkfong → My Chemical Romance** — 6 chains in the new UI (via Nicki/8-Bit Arcade, Avril/Jamie Muhoberac, Avril/Rob Cavallo, Avril/ONE OK ROCK, Avril/Glee Cast, Avril/First to Eleven); the user's own screenshot version goes via Luis Fonsi → Demi Lovato → Bert McCracken.
- **Pinkfong → Gary Numan** — via Luis Fonsi → Ryan Tedder → Pino Palladino. All recording/featured credits, no covers.
- **Pinkfong → Slayer** — via Luis Fonsi → Avril Lavigne → Vitamin String Quartet.
- **Kendrick Lamar → Mormon Tabernacle Choir** — via Lenny Kravitz → David Bowie ("Peter and the Wolf") → The Philadelphia Orchestra ("Hallelujah Chorus").
- **The Smiths → Mormon Tabernacle Choir** — via Morrissey → David Bowie → The Philadelphia Orchestra.
- **Ozzy Osbourne → Mormon Tabernacle Choir** — via Andrew Watt → Yo-Yo Ma → The Philadelphia Orchestra.

### 6.4 Recurring bridges (anecdotal, SAMPLED by play)

- **Luis Fonsi** is the bridge in every Pinkfong chain ("Baby Shark" on one side).
- **Vitamin String Quartet** is the most dangerous cover node: it bridges pop, metal, and punk in 2 hops.
- **The Philadelphia Orchestra** (497 direct connections in the UI) and orchestras generally are the classical↔pop wormhole.
- **Session players** (Pino Palladino: 988 direct connections in the UI; Tedder as songwriter) are the dark matter: low fame, extreme betweenness in practice.
- **"The Unforgiven / Forever"** recurs as the Metallica-side bridge for four different rappers.

### 6.5 Map screenshots gathered by browser sessions (natural layouts only — see §2.5)

Session 1 keepers (16 maps): Taylor Swift 2D (79 artists) and 3D; The Wiggles large (79) and small (7: Blondie, Dropkick Murphys, Merle Haggard, Tame Impala, AC/DC, Kylie Minogue); Wiggles via AC/DC (13); Wiggles→Slayer map (19); Pinkfong (13); Pinkfong via Demi Lovato (28); My Chemical Romance small (7) and via Green Day (13, reaching Ozzy/Iggy/Pearl Jam); Morrissey (79); Philadelphia Orchestra (79, 497 direct); Pino Palladino small (7: Beyoncé, Elton John, Ed Sheeran, Nine Inch Nails, Taylor Swift, Queen); Vitamin String Quartet small (7); Billy Joel small (7) and via Fall Out Boy (13). JSON exports stored in `exports/`: `wiggles-to-slayer-path.json`, `billy-joel-fall-out-boy-map.json`. Session 3 (hub slice) additionally exported map JSON/PDFs for Beyoncé (2D/3D, and a 235-artist grown global), David Bowie, Morrissey, Kylie Minogue, Ryan Tedder (79) and Ryan Tedder expanded (94 artists, adding Paul McCartney, Queen, Pink Floyd, P!nk) in the browser download area.

---

## 7. Marketing notes (user's, 2026-11-28)

- Tone: keep it casual. "The project sells itself better than a marketing pitch."
- Draft post (user's text, §1) targets: **r/SideProject** (safest fit), **r/InternetIsBeautiful** (biggest potential; check their 90/10 self-promotion rule first), **r/dataisbeautiful** (graph screenshot, [OC] tag, data sources + tools in the first comment). Deprioritised: r/Spotify, r/Music; r/audiophile is equipment-focused and prohibits self-promotion.
- Hook screenshot: **The Wiggles → Slayer** — "considerably more intriguing than a generic network visualization."
- Marketing is the user's least favourite part; they have been focusing on it anyway. Screenshot division of labour (settled 2026-11-28): agents find verified chains, the user takes the screenshots (hand-arranges nodes better than the automated browser can).

---

## 8. File inventory (this working folder: `~/workspace/musicatlas-marketing/`)

- `MusicAtlas-Context-Dump.md` — this document.
- `CHAINS.md` — verified chains working list.
- `candidates/user-screenshots/` — 21 of the user's own screenshots, copied unchanged, + `INDEX.md` mapping them to chains.
- `exports/` — JSON map/path exports from browser sessions.
- `analysis/manifest.json` — published API manifest (snapshot 8d3d6e7909368e666749).
- `analysis/build_graph.py`, `analysis/topology_csr.npz`, `analysis/artists.tsv` — loader + built graph.
- `analysis/analyze.py`, `analysis/analyze.log`, `analysis/results.json` — quantitative pipeline + raw results (§4).
- `analysis/freeform-deep-analysis.md` — pigeon output (pending at dump time).
- `analysis/cache/` — downloaded published packs (topology + artist), ~145 MB.

## 9. One-paragraph version

MusicAtlas projects 7.74M evidence facts about 1.60M artists into a traversable graph of 13.89M directed edges. Its core is extraordinarily small-world (typical pair ≈ 6 links; famous pairs 2–4) because collaborations, memberships, production, covers, and professional roles union into a redundantly wired giant component holding 85.8% of all artists — a connectivity that survives deleting the top 1,000 hubs and does not depend on covers, but collapses measurably without memberships. Around that core, 76,501 tiny components (2–114 artists) make "no chain exists" an exact, enumerable property for 226k artists, and long low-degree tendrils stretch the true diameter to at least 38 links (Clare Perrott ↔ Microdoser) — an order of magnitude beyond anything a human finds by playing, because fame, degree, and shortness are all the same variable in this graph.

## 10. Last browser session merged (2026-11-28, genre-collision / longest-chain hunt)

UI-verified (Find connections), session ran 08:23–09:16 MST:

- **New UI record — longest shortest chain found in the product: 8-Bit Arcade → Mormon Tabernacle Choir, 7 links, with Covers & tributes OFF** (and identically under Collaborations only): 8-Bit Arcade → Slyleaf ("Radio") → sakuraburst ("Bespoken Islands (2022 live version)") → Anderson .Paak ("IT G MA (Remix)") → Paul McCartney ("When Winter Comes (Anderson.Paak remix)") → David Bowie (Live Aid "Let It Be") → The Philadelphia Orchestra ("Peter and the Wolf") → Mormon Tabernacle Choir ("Hallelujah Chorus"). Under default filters the same pair is only 4 — turning covers off *added* 3 links (covers are shortcuts; removing them forces the scenic route). Beats the user's manual record of 6.
- More long ones: **Slyleaf → Mormon Tabernacle Choir, 6, covers off**; **Anne Witzel → Vylet Pony, 6 covers off / 5 default** (default chain ends on a Swans cover by Vylet Pony); **Kazukii → Jakob Häglsperger, 5, default**.
- New short collisions (default): **The Wiggles → Metallica, 2** (via The Chats — two covers); **The Wiggles → Eminem, 2** (via AC/DC mashup credit, or via Barry Williams / "The Real Greg Brady"); **Billy Joel → Slayer, 2** (via Vitamin String Quartet); **Beethoven → Metallica, 2** (via LSO, "Nothing Else Matters"); **Beethoven → Taylor Swift, 3** (via LSO → Billie Eilish); **Bach → Slayer, 4** (via James Last → Queen → Metallica); **Philadelphia Orchestra → Metallica, 3**; **Mormon Tabernacle Choir → Metallica, 4**.
- **Pinkfong → Slayer with covers OFF is still 4** (via Luis Fonsi → Justin Bieber ("Despacito (remix)") → Josh Abraham, producer of Slayer's "Catatonic") — the scenic-route version needs no covers at all.
- **No-path hunt result: none.** All 16 default-filter pairs with both endpoints found returned a path, including obscure leaves (Anne Witzel, Jakob Häglsperger, Kazukii, Slyleaf, Vylet Pony); every restriction retest also still found a path (longer / fewer variants). Consistent with §4: UI-reachable no-paths require cross-component pairs or >12 distances, and human-picked endpoints are almost never either.
- **Search-integrity datapoint #2: CoComelon is not findable** — "CoComelon"/"Cocomelon" return "No matches" and the "Coco" prefix list contains no CoComelon entry. A major children's-music act missing from search, alongside the Yo-Yo Ma failure (§2.5). Whether CoComelon is absent from the graph or only from the search index is UNTESTED — exactly what the proposed search-index audit (§5.7) would answer.

## 11. The 12-link bound — bug? safe to remove? (discussion, 2026-11-28)

Context: Clare Perrott → Microdoser (true distance 38, §4.3) returns "No connection found — No path within the search limit" in the UI. The user asked: is that a bug, should the bound just be removed, and is removing it safe?

**Is it a bug?** Verdict recorded: *not an algorithm bug; a UX/product-semantics issue, cheap class.*
- The BFS is correct within its bound; the bound is deliberate and documented in the README ("paths are bounded to 12 links"), and the failure message hedges correctly ("within the search limit").
- Bug-adjacent aspects: (1) the limit's *value* is nowhere shown in the UI; (2) the headline "No connection found" is identical for provably-disconnected pairs and for limit-exceeded pairs — one is a fact about the world, the other about the search budget; (3) there is no escape hatch — the Go CLI also caps `-max` at 32, so the diameter pair is unreachable in *both* products at any user-reachable setting.

**Is unbounding safe?** Mostly yes, with one real cost case:
- *Termination:* safe. Visited sets only grow, graph is finite, loop ends on empty frontier or meeting. No hang risk from removing the cap.
- *Long successful searches:* manageable. Bidirectional BFS expands the smaller frontier; tendril sides are tiny. The expensive layers are core crossings.
- *No-path searches are CHEAP unbounded* (the surprise): if one endpoint is in a small component, that frontier exhausts within ≤114 nodes and the search stops. The 12 cap is not protecting against disconnected pairs at all.
- *The real cost:* a maximum-distance giant-component pair can touch most of the giant (~3,117 topology blocks, ~91 MB compressed) — and the client's LRU cache is only 8 MiB, so the working set thrashes and re-fetches. On desktop: seconds. On a phone: slow and warm. At audience scale: GitHub Pages bandwidth is what actually pays.
- *Recommended ship shape (if/when done):* remove the hard cap + add a per-artist **component-ID precheck** (one integer per artist block turns "no connection" into an instant proof, distinct from "no path within N links") + keep the existing progress indicator and worker cancellation so deep searches are visible and stoppable. Do NOT just raise the cap globally as a substitute — that taxes every ordinary search for the tendrils' sake.
- Status: **DISCUSSED, NOT DECIDED.** The user pivoted (2026-11-28) to database-integrity fixes surfaced by this analysis — bracket placeholder nodes (§4.6, §5.8c) and search-index completeness (Yo-Yo Ma §2.5, CoComelon §10) — before deciding on unbounding or on a second pigeon round.

## 12. REFRESH — fixes pushed + paper-thread context (2026-11-28, ~12:37 MST)

*Read this section first if you arrived from the zip. Everything in §1–§11 was measured/written against snapshot `8d3d6e7909368e666749`. The state of the world has since moved in three ways:*

### 12.1 Fixes pushed to the repo after the analysis (verified from the public repo + live manifest)

Newest commits on `main` (github.com/cheeseonamonkey/MusicAtlas):

1. **`cf63da8` "Tighten relationship descriptions and allow twenty-hop paths"** — the §11 bound discussion, acted on: the web path bound is now **20 links** (was 12). Note: 20 < 38, so Clare Perrott → Microdoser is *still* unfindable in the UI; the bound discussion's deeper recommendations (component-ID precheck, explicit limit in the message) remain open.
2. **`c7c0afb` "Default to connection search without covers"** — **the product default changed.** All UI chain verifications in §6 and §10 were made under the old covers-on default. Under the new default: 8-Bit Arcade → Mormon Tabernacle Choir is now a **7-link** default result (was 4 with covers); Pinkfong → Slayer stays 4 but via the Bieber/Josh Abraham route; Taylor Swift → Slayer's 2-link cover chains no longer appear unless covers are switched on. Any paper sentence about "default" behaviour must state which default, with dates.
3. **`478f1ce` "Exclude verified generic credits and normalize artist search"** — the §5/§10 integrity items, acted on: generic credits excluded, and search normalisation is now declared in the manifest as **`dash-v1`** (the hyphen/tokenisation class of bug behind the Yo-Yo Ma failure, §2.5). Whether Yo-Yo Ma and CoComelon are now findable is **UNTESTED** — a 2-minute UI check, not yet done.

**New live snapshot: `834dc70ca1852cf5fd6b`** (fetched 2026-11-28 12:37 MST). Manifest deltas vs the analysed snapshot: artists **1,595,768 (unchanged)**, facts **7,744,208 (unchanged)**, participants **22,789,513 (unchanged)**, directed edges **13,894,408 → 13,884,578 (−9,830, −0.07%)**; manifest now declares **`excluded_artists`: 7 MusicBrainz IDs** (the verified generic credits) and `search_normalization: dash-v1`.

**Staleness discipline for the paper:** every number in §4/§5.8 stands as measured *on the old snapshot*. The edge delta is 0.07%, so the qualitative conclusions (component structure, ablation ordering, hub taxonomy, diameter bound) are expected to be stable — but "expected" is PREDICTED, not MEASURED. A re-run of `analyze.py` against the new snapshot is cheap (~5 min) and is the correct move before any number is typeset. In particular: is [theatre] one of the 7 excluded IDs, and what is its degree in the new snapshot? UNTESTED.

### 12.2 Paper-thread context (from the "Review Music Atlas repository" chat; full text in `musicatlas-paper/` in the zip)

- **Merged brief:** `musicatlas-paper/MERGED-BRIEF.md`, merged 2026-11-28 from three independent research memos (graph/network-science, literature, methodology — all three included in the zip as `research-agent1/2/3-*.md`).
- **Defensible claims (brief's synthesis):** (1) scale + mechanism + periphery characterised together, connectivity attributed by layer ablation; (2) **modes of disconnection** — a six-mode taxonomy of why a pair has no chain; (3) **checkability** — first million-plus-artist music graph built entirely from CC0 sources *with the corpus published* (South et al.'s Spotify graph cannot be redistributed).
- **Six modes of disconnection (Agent 3, with counts):** A) absent from graph — **763,673 profile-only entities** (2,359,441 profiles − 1,595,768 in-graph) and **77,484 professional assertions** whose endpoints are not both in-graph; B) separate component (this chat's §4.2: 226,111 artists, 76,501 islands — MEASURED); C) policy/strict-induced (§4.2 ablations); D) distance > product bound (was 12, now 20 — §11, §12.1); E) search/access-layer false negatives (Yo-Yo Ma, "Weird Al", CoComelon — §2.5, §10; fix pushed, retest pending); F) temporally/semantically impossible — only **24.7% of 665,920 memberships are dated**, so most membership-mediated paths are temporally *unknown* (three-valued), not valid.
- **Voice (author-supplied exemplars):** 'Too Big to Flush' deadpan-formal spine; SalkWorm status discipline (which became the MEASURED/SAMPLED/BOUNDED/PREDICTED/UNTESTED labels used throughout this dump); 'Believing Absurdly' register confined to intro/conclusion. Journal versions convert the labels into a claims/evidence-status annex table; the full register lives on arXiv.
- **Citations (author decision, 2026-11-28):** formal but few — Park 2007, South 2020, Ortega 2021, Watts-Strogatz 1998, Clauset-Shalizi-Newman 2009 / Broido-Clauset 2019, at most a line or two of Gleiser & Danon 2003 / Cano 2006. The paper's weight is the analysis of this database, not a literature survey.
- **Venue sequence (brief):** arXiv (cs.SI) → *Scientific Data* descriptor or ISMIR → NetSci → *Applied Network Science* / *J. Complex Networks* / *PLoS ONE*.
- **Title candidates:** (1) *No Path Found Is Not One Thing* (taxonomy lead — the strongest differentiator); (2) *Homage as a Wormhole* (mechanism lead — only if ablation supports it; see §12.3, it mostly does not); (3) *Six Degrees of Everything* (accessible, weakest novelty). Project renaming was explored in that chat and dropped — MusicAtlas stays.

### 12.3 How this chat's measurements change the brief's open tensions

- **Brief Tension 1 (diameter): RESOLVED, against the prediction.** Agent 1 PREDICTED diameter 8–12 (D90 ≈ 5–6). Measured: **diameter ≥ 38 (BOUNDED)**, sampled eccentricity median ~25. The comparison to Park 2007 inverts the expected story: Park's n=34,724 graph had diameter 23; this graph is 46× larger and its diameter is *larger*, not smaller — because diameter here is a periphery property (low-degree tendrils), and a bigger, unfiltered graph grows longer tendrils faster than its core shrinks distances. The "experienced diameter" (~4–6 for named artists) and the structural diameter (≥38) are both real; the gap between them is itself a headline result.
- **Brief Tension 2 (covers as wormholes): MOSTLY RESOLVED, against the wormhole thesis at connectivity level.** Ablation (§4.2): removing covers costs the giant only 2.1 points; removing **memberships** costs 14.6 points and creates 284,641 singletons. Covers are *pair-level shortcuts* (Taylor Swift → Slayer in 2; the new covers-off default lengthens specific famous pairs, §12.1) and Ortega's "covers are mostly genre-local" is consistent with that — but the graph's connectedness is carried by collaborations + memberships. Title candidate 2 (*Homage as a Wormhole*) is therefore weakened as a lead claim; the taxonomy lead (candidate 1) is strengthened, since Modes B–F are now all measured, not just framed.
- **Brief's pre-registered falsification condition** ("if strict-only barely changes connectivity, the covers thesis dies") — the strict-ish census (mask 7) keeps the giant at 83.1%, i.e. close to full. By the brief's own condition, the strong covers thesis is dead; the scoped version (covers shorten, memberships connect) is what survives.
- **Brief's measurement list vs. done:** projection audit ✓ (§4.0, loader reproduced manifest counts exactly), component census ✓ (§4.2), degree distribution ✓ (§4.1; Clauset tail fit NOT done), sampled paths ✓ but small (60 sources, §4.3 — brief asked ≥100k pairs; still open at scale), diameter bounds ✓ lower bound (upper bound / iFUB open), clustering raw-vs-fact-aware ✗ (open), null-model small-world test ✗ (open), ablation suite ✓ component-level (distance-level ablation open), hub taxonomy ✓ (§4.1, §5.8), targeted-removal fragility — partial (hub removal §4.5; the named "Strict, Silent, and Beheaded" joint scenario NOT run).

## 13. ADDENDUM — new snapshot re-measured (2026-12-05)

*§12 said the §4 numbers should be re-run on snapshot `834dc70ca1852cf5fd6b` before typesetting. That re-run is now DONE (same loader + pipeline, own code, published API only; working files in `analysis/snap2/`). Everything below is MEASURED on the new snapshot unless labelled.*

### 13.1 Headline: nothing structural moved

| Quantity | Old snapshot (8d3d6e79) | New snapshot (834dc70c) |
|---|---|---|
| Directed edges | 13,894,408 | 13,884,578 (−9,830) |
| Components | 76,502 | 77,173 |
| Giant | 1,369,657 (85.83%) | 1,368,743 (85.77%) |
| Singleton components | 0 | **565** |
| Diameter lower bound | 38 | **38 — same pair** |
| Reciprocity (200k sample) | 200,000/200,000 | 200,000/200,000 |

Full ablation census, old → new (giant): no-covers 1,335,914 → 1,334,991 (83.66%); no-production 1,325,513 → 1,324,599; **no-memberships 1,135,899 → 1,134,989 (71.12%)**; no-professional 1,360,297 → 1,359,386; strict-ish (mask 7) 1,325,660 → 1,324,740 (83.02%); collaborations-only 1,027,160 → 1,026,230 (64.31%); memberships-only giant unchanged at 283,813; covers-only 82,294 → 82,274. **Every qualitative conclusion in §4 survives verbatim: memberships are still the glue, covers still aren't, hub removal still barely dents the giant** (top-1000 removal: giant-of-kept 1,355,852 → 1,355,540). Sampled distances (fresh 60-source sample): mean distance 6.70 (was 6.38 — treat the difference as sampling variation between two SAMPLED estimates, not drift), eccentricity mean 25.3, p90 27, max 30.

### 13.2 What the generic-credit exclusion actually did (the [theatre] question, answered)

- **[theatre] and [traditional] now have degree 0** in the topology (were 2,340 and 1,198). Their MusicBrainz IDs are 2 of the 7 in the manifest's `excluded_artists`. They have **zero rows in the search index** (full scan of all 3,104,852 search rows). But the nodes are *retained* in the artist table as isolates — which is why the new graph has **565 degree-0 artists / singleton components** where the old one had none by construction. (§4.6's "no singletons" observation is now snapshot-history.)
- Cost of the exclusion, measured: the giant shrank by **914 artists** (1,369,657 → 1,368,743) — the same order as the pigeon's ~719 stranding estimate (§5.8). The excluded hubs were load-bearing for roughly nine hundred peripheral artists, who are now in small components or isolated. For the paper: the fix traded a fake super-hub for ~914 newly-disconnected artists; both sides of that trade are now quantified.
- New top-20 change: [theatre] is out; Snoop Dogg is #4 (2,099); Randy Brecker enters at #20 (1,335); LSO 2,885 → 2,884. Hatsune Miku still #1 at 3,353.

### 13.3 The diameter path rerouted its tail

Still **Clare Perrott ↔ Microdoser, 38**, double-sweep converged — but the shortest path's second tendril changed with the graph: … → Young Bull → **Brian Denman → The Cast Pattern → Will Boyer → SavageLand → Trevor Burk → Canyons** → Adam Stephens → Microdoser (old tail went via Jamakee Blackburn → Migrator → Michael Crayne → SeaKings → Collin Armfield → Roachblunt). The first 29 steps are identical. Diameter is robust; the specific witness path is not — worth one sentence in the paper, because it shows the periphery rewires under small data changes while the distance structure persists.

### 13.4 Yo-Yo Ma: root cause FOUND (and it's a Unicode story)

- His stored name is **"Yo‐Yo Ma" with U+2010 HYPHEN characters**, not ASCII "-". He was in the graph all along (index 617276, MBID 62fe877d-b7a5-43e8-952e-2610d7614bff, **degree 430** in the new snapshot) — in *both* snapshots. The 2026-11-27 UI failure was a normalisation mismatch between the stored U+2010 form and typed ASCII queries.
- The new search index (dash-v1) contains him under folded keys: `"ma"`, `"yo ma"`, `"yo yo ma"`, `"yoyo ma"` — all pointing at the U+2010 display name (verified by full search-index scan). At index level the fix is MEASURED present; a live UI retest has still not been performed (UNTESTED at the UI layer, expected to pass).
- Paper framing: Mode E (search false negatives) now has a *named mechanism* — non-ASCII punctuation in canonical names vs ASCII-folded queries — not just anecdotes.

### 13.5 CoComelon: correction — it was never a search bug

CoComelon has **zero rows in the new search index AND is absent from the artist table in both snapshots** (full scans). It is not in the graph at all: this is **Mode A (absent)**, not Mode E. §10's framing ("search-integrity datapoint #2") is corrected here: the browser session's "No matches" was the search layer honestly reporting a graph absence. Why a major children's act is absent from the MusicBrainz-derived corpus is a coverage question (UNTESTED), separate from Pinkfong, who *is* in the graph (degree 2, §5.8).

## 14. ADDENDUM — metrics round 2 (2026-12-05, snapshot 834dc70c)

*Second measurement pass aimed at the brief's open list (§12.3): tail fit, clustering, k-core, null-model ingredients, island census by name, bigger distance sample, hub decomposition. Own code (`analysis/snap2/metrics2.py`, raw output `metrics2.json`), published topology only. Labels per claim.*

### 14.1 Degree tail: power law wins the comparison, with Clauset discipline (MEASURED fit, no bootstrap)

Clauset-style MLE with KS-minimising xmin, on all degrees (giant-only is identical to 3 decimals): **xmin = 50, α = 2.566, KS = 0.026, tail n = 43,420**. AIC comparison on the same tail: **power law 442,185 < exponential 448,863 < lognormal 467,033** — the power law is the best of the three candidates by a wide margin. Discipline (§12.2, Broido & Clauset): no bootstrap goodness-of-fit p-value was computed, and KS = 0.026 is not tiny, so the paper's wording should be "the tail is best described by a power law among standard candidates, α ≈ 2.57 above degree 50" — *not* "the graph is scale-free." Only 43k of 1.6M artists are even in the fitted tail; the bulk of the distribution (median degree 3) is not power-law territory.

### 14.2 The deep core: a 74-core of 662 artists (MEASURED)

k-core decomposition of the giant: **maximum core number 74, containing 662 artists**; 214,633 artists have coreness ≥ 10; 404,425 have coreness 1 (pure periphery). Sample of the 74-core reads like a session/jazz elite: Dann Huff, Curtis Fuller, David Sanborn, Gene Ammons, Hank Mobley, Herbie Mann, Whitney Houston, Paul Simon, David Walter Foster, The Manhattan Transfer. The graph's centre is not a pop star cluster — it is the professional session-musician class, mutually credited so densely that you must peel 74 layers to remove them. This is the structural version of §4.1's hub taxonomy.

### 14.3 Clustering: two numbers, and the gap is the story (SAMPLED)

- **Mean local clustering coefficient: 0.493** (20k sampled giant nodes, degree ≥ 2).
- **Wedge transitivity estimate: 0.101** (same sample's triangles/wedges).

A random artist's collaborators are ~50% likely to be connected to each other (local credit cliques — everyone on the same session), but only ~10% of all wedges close. This is exactly the brief's Tension 4 (§12.2): clique projection of multi-participant facts manufactures local triangles. Reporting both numbers, with the projection caveat, is the honest form; reporting either alone would mislead in opposite directions. A fully fact-aware clustering (counting a fact's clique once) remains UNTESTED — it needs the incidence section, not just topology.

### 14.4 Small-world check against the configuration-model expectation (MEASURED ingredients, APPROXIMATE comparison)

- Observed (below, §14.5): pooled mean distance **6.30**, median 6.
- Configuration-model branching expectation from the giant's degree moments (⟨k⟩ = 9.84, ⟨k²⟩ = 874.3, branching factor ⟨k²⟩/⟨k⟩ − 1 ≈ 87.8): ln N / ln(87.8) ≈ **3.2** — the naive tree-like null predicts *shorter* distances than observed. The real graph's paths are ~2× the null's, because clustering and community structure spend edges locally instead of on shortcuts. (First draft of this section said "same order ≈5–6" — wrong; corrected from the computed moments.)
- Observed clustering (0.49 local / 0.10 transitivity) is **orders of magnitude above** the configuration model's near-zero clustering.
- Verdict in Watts–Strogatz terms: small-world by the *clustering* criterion decisively; distances are small in absolute terms (median 6 at N = 1.37M) and logarithmic, but *longer* than the degree-matched tree null — the honest summary is "a clustered, community-structured graph whose heavy tail keeps distances low despite local wiring," not "shorter than random." Label: APPROXIMATE — branching approximation, not a rewired-graph simulation (a full degree-preserving rewiring run remains UNTESTED).

### 14.5 Distances, bigger and stratified (SAMPLED, 84 sources stratified by degree decile)

Pooled over all reached pairs from 84 degree-stratified giant sources: **mean 6.30, median 6, D75 = 7, D90 = 8, D95 = 9, D99 = 11**; **59.8% of pairs are within 6 links; 9.1% within 4.** Per-source mean distance ranges 5.00 (high-degree sources) to 9.35 (low-degree sources) — your distance to the world is largely a function of your own degree, which is the quantitative form of "fame collapses distance" (§4.3). Note the pooled mean (6.30) sits between the earlier uniform samples (6.38 old snapshot, 6.70 new) — three SAMPLED estimates now agree the typical distance is ≈6.3–6.7.

### 14.6 Category composition and multi-type pairs (MEASURED)

Directed edges by category: **collaborations 10,342,364 (74.5%), production 1,868,882 (13.5%), memberships 1,227,380 (8.8%), covers 331,614 (2.4%), professional 114,338 (0.8%)** — sums exactly to 13,884,578. Every projected edge carries exactly one category (no mixed masks in the encoding). Unique undirected pairs: **6,391,353**, of which **522,248 (8.2%) are multi-category** — linked by two or more distinct relationship types via separate edges. Paper-relevant contrast: memberships are only 8.8% of edges but carry the connectivity (§4.2 ablation); covers are 2.4% of edges and carry the anecdotes. Edge share and structural importance are nearly inverted.

### 14.7 Rich club and assortativity (MEASURED / SAMPLED)

- Rich-club densities: degree > 1000 → **57 nodes, density 0.382**; degree > 500 → 567 nodes, 0.108; degree > 100 → 15,355 nodes, 0.0051. The very top hubs are densely interconnected (a real rich club), dissolving quickly below the top few hundred.
- Degree assortativity (500k sampled edges): **r = +0.153** — mildly assortative; high-degree artists connect to each other somewhat more than chance, consistent with the rich club, but the graph is no caste system.

### 14.8 Hub decomposition highlights (MEASURED, top 30 computed; full table in metrics2.json)

- Hatsune Miku 3,353 = 2,846 collab + 372 covers + 131 production + 4 membership.
- London Symphony Orchestra 2,884 = 2,275 collab + 323 membership + 227 production + 36 covers + 23 professional.
- John Coltrane 2,413 = **2,098 covers (87%)** + 259 collab + rest small — the canon-index effect, quantified (§5.8c).
- Snoop Dogg 2,099 = 1,804 collab + 270 production + only 3 covers — a genuinely collaborative hub, the opposite profile from Coltrane at similar degree.

### 14.9 Islands by name (MEASURED census; names sampled)

Size histogram: **47,615 islands of size 2**; 13,547 of size 3; 5,741 of size 4; then a long tail to the 114 maximum. Largest island (114): Anita Dillon, Kool Derek, Martha Monk, "The Bovine Massive", "Toby Fucking Toby", … — a sparse chain-world (§5.8b). Third-largest island (81) contains an artist literally named **"NAME OF PARTICIPANT"** — another placeholder-string leak, this time harmless (island-bound, degree small) but quotable as a data-quality specimen. Random small islands are mundane: trios and quartets of obscure acts sharing one credit (e.g. Pepe Perlin / Gustavo Lagos / Mambo Negro / El Indio Toba).

### 14.10 Bridge candidates — with a health warning (EXPLORATORY)

A single-parent BFS-tree betweenness proxy over 40 sources ranks some mid/low-degree nodes implausibly high (e.g. Balaam and the Angel, degree 11; And Then There Were None, degree 5) alongside plausible ones (Weezer 350, Asha Bhosle 363, Imogen Heap 331). Scores cluster near the giant's size, so the *ranking* is unstable and must not be typeset as betweenness. The defensible claim is narrow: low-degree gatekeeper candidates exist and are identifiable; pricing them properly needs sampled Brandes betweenness on the pair-projection (UNTESTED). Treat this section as a pointer for future work, not a result.

### 14.11 Still open after round 2

Bootstrap p-value for the tail fit; degree-preserving rewiring simulation for the null model; fact-aware clustering via the incidence section; sampled Brandes betweenness; distance-level (not just component-level) ablation; the brief's "Strict, Silent, and Beheaded" joint stress scenario; temporal validity census (Mode F) using the dated-membership share.

## 15. ADDENDUM — embeddings, groupings, and vector algebra (2026-12-05, exploratory)

*Exploratory, not paper-grade: three ways of turning the topology into geometry/groups, tried on this VM (single-thread BLAS; one OOM and one QR stall en route — method notes in `analysis/snap2/embed.py`). Files: `analysis/snap2/embed/` (embeddings_dim64.npy float16, lp_labels.npy, kmeans_assign.npy, nn_panel.json, communities_lp.json, clusters_kmeans.json, algebra_results.json).*

### 15.1 Label-propagation communities: the grouping that works (MEASURED as computed)

249,471 communities; 534 with ≥100 members; 134,019 singletons (islands/leaves). The three largest are instantly recognisable worlds, by top-degree members:
- **216,400** — the session/jazz/pop recording class (Paulinho da Costa, Lenny Castro, Jim Keltner, Dean Parks, David Foster, Bowie, McCartney).
- **118,899** — hip-hop/R&B (Snoop Dogg, Ye, Lil Wayne, Beyoncé, Drake, Gucci Mane).
- **65,585** — classical orchestras (LSO, Philharmonia, RPO, LPO, Berliner/Wiener Philharmoniker).
Label propagation (a cheap stand-in for the Leiden the product itself uses) recovers genre/institution structure from credits alone. This is the grouping result worth building on.

### 15.2 Spectral embedding (64-dim, normalized adjacency): leaves yes, hubs no (SAMPLED panel)

Nearest-neighbour panel verdict: **peripheral artists embed sensibly** (Sean Carroll → Carlo Rovelli, David Wallace — the podcast-physics world; Clare Perrott → Shorehaven and her actual tendril neighbours; Microdoser → Canyons, Roachblunt — members of its own diameter path), but **hub nearest neighbours are mush** (Taylor Swift's top neighbours are obscure non-entities). Mechanism: top-64 eigenvectors of the normalized adjacency encode global/community structure; hub geometry washes out, leaf geometry is dominated by their one neighbourhood. K-means (k=128) on this embedding produced suspiciously uniform clusters (11.3k–13.4k each) with incoherent membership — **do not use**; LP (§15.1) is strictly better here. A random-walk embedding (node2vec-class) is the known fix for hub geometry; UNTESTED here.

### 15.3 Vector algebra: profile arithmetic works, embedding arithmetic doesn't (EXPLORATORY)

Method that worked: profiles = A² rows (shared-neighbour counts, truncated, normalized); blend/analogy = weighted sums; artists ranked by mass in the result vector. Showcase results:
- **Slayer − Metallica + ABBA** → Benny Andersson (0.346), Björn Ulvaeus (0.289), then ABBA's session band (Janne Schaffer, Lasse Wellander, Per Lindvall, Rutger Gunnarsson, Roger Palm). Subtracting the shared metal component and adding ABBA lands exactly on ABBA's inner circle.
- **LSO − Beethoven + Beyoncé** → a genuine mix: JAŸ-Z, London Symphony Chorus, Ye, Philharmonia/RPO/LPO.
- **Blends return inner circles, not fusions:** Wiggles + Metallica → Wiggles members + Metallica members + Iron Maiden; Miku + Metallica → the other Vocaloids, then Metallica's members. The blend of two worlds is their union's core, which is honest geometry if not the fantasy answer.
- **Blends are dominated by the denser side:** Taylor Swift + Slayer → Antonoff, Dessner, Katy Perry, Ariana Grande (Slayer invisible); Coltrane + Snoop → Snoop's world plus Ron Carter as the lone jazz bridge.
- **Failure mode, explained:** Pinkfong − Luis Fonsi + Slayer → noise ties. Pinkfong has degree 2; subtracting Fonsi deletes half its existence. Profile algebra needs profile mass.
- **Charming specimen:** Beatles − Lennon + Metallica → a tie-pile of obscure Beatles tribute acts (The Revolvers, The Zeppers, The Contenders) — cover bands live exactly at that vector address.
- The dense spectral embedding under the same algebra returns mush (consistent with §15.2) — algebra quality is a property of the representation, not the operation.

## 16. ADDENDUM — design discussion outcomes (2026-12-05, discussion only at the time)

BUILD STATUS (2026-12-06): the arithmetic tab v1 is BUILT on branch `feat/arithmetic-tab` (9 commits, tip a766e2c): web/arithmetic.js (parser chain ModelParser→RuleParser behind one contract — the user's future tiny model registers via ArithmeticParsers.registerModel with zero UI changes; RuleParser dictionary-guided, PEMDAS, NL surface, intensifier table; 14/14 standalone node fixture tests pass incl. the Killers sentence and "Katy Perry but more like a fart" failing on exactly the `a fart` span), web/directions.json (13 directions, seed names + aliases, popularity axis), evaluator as graph.js arithmetic() over profile_embedding/signals with neighbors-pool exact cosine, tab UI (chips, red wavy underlines via mirror overlay, ♻️ semantic suggestion cards, 2D-projection placeholder panel), pages.sh/publish-range.sh asset lists updated. Parser/UI work on any snapshot NOW; evaluation lights up when the embeddings sections publish (explicit not-published state until then).

TWO-GRAPHS DOCTRINE (user, 2026-12-06): the arithmetic geometry is a DIFFERENT graph from the connection graph — the connection graph answers provenance (evidence of relation; covers are gold there), the geometry answers position/resemblance (features/co-presence are the strong signal; covers are weak — a cover evidences regard, not resemblance). embeddings.py currently inherits the ranker's weights (covers 1.0) — flagged for its own geometry weight table (featured-role split of collaborations highest, covers low); change is prepared, awaiting the user's go, and must land before the first embeddings run. Disclosure settled: the distinction is documented fully in the PAPER (it is a whole section — "one corpus, two graphs"), and NOT surfaced in the product UI; paper and product stand independently. Related parser-architecture evolution (same day): the model's output is vectors all the way down (directions with coefficients; entity references ARE directions — entity differentials; grounding/selection happens AFTER the fact as retrieval, not as a parse-time gate); the AST survives only as an explanation/rendering layer (chips) over a computation graph of vector ops.

UNIFIED SEMANTIC SPACE — FORMAL SPEC (user, 2026-12-06, canonical): NO independent direction ontology whatsoever. Artists, songs, genres, words and phrases all inhabit ONE space, as points or distributions. Every operation reduces to A' = A + α(B − A), where B is a point or a distribution (the evaluator determines the representative point / region-relative displacement) and α — the DISPLACEMENT COEFFICIENT (user's term; not velocity, no time dimension) — is the only learned arithmetic variable: −0.30 move away from B, 0 remain at A, +0.30 move 30% toward B, 1.00 arrive at B, 1.50 move beyond B. Training splits into two learned problems: (1) SEMANTIC GROUNDING — learn where words and phrases belong in MusicAtlas's existing space (synonyms occupy similar regions, not identical points); (2) SEMANTIC COMPILATION — learn operand relationships and signed α values. NO genre classifier, NO direction classifier, NO artist-vs-descriptive operand distinction at the arithmetic layer. Framing (user): "we're no longer teaching a model musical arithmetic — we're teaching it to translate language into relative movement through a unified semantic space."

Settled in discussion:
- **Embeddings tab**: endorsed (NN + arithmetic playground, precomputed top-N NN shipped as packs; full matrix as optional load). Arithmetic UX (user, 2026-12-05): ONE free-text input, parsed between operators — no per-operand form fields. Parser must be dictionary-guided, NOT a naive split on '-': artist names contain hyphens (Jay-Z, Blink-182, Yo-Yo Ma — whose stored form even uses U+2010). Longest-match names from the search index, operators recognised around them, and the parsed expression echoed back as chips so a misparse is visible and fixable.
- **Title-echo / simhash** (track titles): EMBEDDINGS ONLY, no exceptions (user, final word 2026-12-05: "we shouldn't be making up relationships from any of it"). Not a graph layer, not switchable on — the graph contains only real evidence relationships; fuzzy signals (title sim, genre, album) influence embedding geometry and nothing else. One further permitted influence (user, 2026-12-05): RANKING — fuzzy/metadata signals may affect the order in which real relationships and chains are surfaced, i.e. what the ranker considers "interesting". They order and highlight what exists; they never create, remove, or alter a relationship. (Earlier "explicitly enable as a layer" idea withdrawn. Separately: there is no "strict mode" in the product — real categories are just on/off with a default.) VERY strict matching (user: barely worth doing at all): rarity-gated, generic titles never match; accumulation across multiple shared titles is near-flat (~×1.05 per extra hit). Governing principle for the remaining fuzzy/metadata weights (title sim, genre, album): VERY LOW, so the real evidence relationships do almost all of the work — and NOT hand-picked percentages (user, 2026-12-05: derive them statistically instead). Agreed scheme: (1) per-title weight from rarity (IDF/PMI against the corpus) — common titles trend to zero automatically, no hand threshold; (2) accumulation across multiple hits through a saturating function with a hard ceiling (replaces the ×1.05 idea — bounded by construction, however many hits); (3) the whole fuzzy channel calibrated against the graph's own measured distribution of real-evidence strengths, scaled so the maximum achievable fuzzy contribution sits at/below the weakest tier of real relationship signal. One interpretable knob (which percentile of real evidence the fuzzy ceiling equals) instead of arbitrary 15%/10%/5% figures. NOTE: artist-NAME similarity (the "50%" in the original prompt) is CANCELLED outright, not merely low-weighted (user, 2026-12-05): the duplicates that motivated it turned out to be entity-vs-member (person/entity name overlap) confusion, which the typing fix addresses; name similarity has no remaining job.
- **Name similarity**: NOT a traversal edge (192k artists share names; false bridges win shortest paths). Not for merging either — see typing below.
- **Duplicates: DO NOT MERGE (user decision).** The 12% same-name pool is post-merge residue (biased toward strangers; the pre-merge feed was duplicate-heavy per the user). Instead fix TYPING: an entity can be both a person and a performable act (the person-vs-DJ case) — type as facets / clearer type display rather than a forced single distinction, and membership attaches to the entity. Details still open (facet model vs display-only clarification).
- **Ranker**: prefer covers, features, single-track relationships over album-level credits ("vaguely both credited on some album" is the weakest evidence class); rank chains by weakest link among near-shortest paths. Feasibility hinges on whether track-vs-release-level credit survived the importer.
- **Embedding metadata**: relationship-type weighting in the embedding adjacency (same preference order as the ranker), genre as a small (~10%) side-vector where it exists; typed-channel arithmetic as the proto-semantic direction. Semantic arithmetic proper: parked by the user. Expression-language extensions sketched in discussion (user, 2026-12-05): `*` between artists = elementwise (Hadamard) product — the intersection of their traits; scalar `*` and `/` = blend weight up / down; `%` = dosage syntax — `+ 10% metal` moves along a precomputed direction (seed-set centroid minus global mean), and `%` of an artist = its blend coefficient. Syntax can be specced now; direction words are the semantic layer and ship after artist-only ops. Discoverability (user, 2026-12-06): the arithmetic input must SUGGEST as you type — artist completions and the available direction words — because users cannot be expected to know which directions exist; a browsable direction list / example chips ("Taylor Swift + 10% metal") teaches the vocabulary in place. Example suggestions (user, 2026-12-06): a rotating set of example expressions under the input that users can click to fill the box, with a regenerate (♻️) control that deals a fresh set. NOT operator demos (user correction, same day): the suggestions are SEMANTIC arithmetic sentences — "Taylor Swift but a bit more metal", "The Beatles but less popular", "The Killers but more funky, less like The Smiths" — composed from real artists × real directions with interesting (often cross-genre) pairings; each one is a small provocation that teaches the grammar by osmosis while promising an intriguing result. Two refinements (user, same day): when the current operand slot (the segment between operators) is EMPTY, suggestions show ALL options rather than nothing; and invalid/unmatched segments get a red spellcheck-style underline in place, so the user sees exactly which part of the expression is bad while typing. Natural-language surface (user, 2026-12-06): phrases like "Taylor Swift but a bit more metal", "The Beatles but less popular", "The Killers but more funky, less like The Smiths, and a lot more similar to Church music" compile onto the same algebra — intensifiers map to dosage magnitudes, "more/less X" = ± a direction, "less like A" = −A (artist), "similar to X" = strong pull toward X's direction/seed centroid. The intensifier magnitudes are NOT invented (user, 2026-12-06): there is a real psycholinguistics literature quantifying vague magnitude words ("slightly", "a tiny bit", "a wee bit", "a bit", "somewhat", "very", "a lot") with strong population consensus — the table is seeded from published consensus values (same tradition as calibrated verbal-probability language), and the parse chips display the interpreted percentage so the mapping is transparent. Watch the known dialect trap: "quite" reads weaker in BrE than AmE. The NL form is a FIRST-CLASS input syntax (user, same day: "it should literally be able to parse that too") — the same dictionary-guided parser accepts both the symbolic form and the NL form ("but" as pivot, clauses split on commas/"and", artists matched from the search index, directions from the direction dictionary), compiling both to one internal expression; suggestions/underlines/parse-chips apply identically to NL input. The popularity direction comes free from the signals vector. [Superseded 2026-12-07] Areas have seed-set centroids; every free-typed semantic target is independently embedded and projected into the musical geometry. Suggestions are nonbinding guidance, not the vocabulary. Companion visualisation (user, same day): a 2D (or 3D) projection of the profile-embedding space as the tab's map — artists as points, an expression's result shown as a located point with its neighbourhood; PCA-2D is the cheap projection, UMAP the better-clustered but heavier/stochastic one, computed per snapshot in the same CI job if adopted.

*End of dump (2026-11-28, refreshed 12:37 MST; addenda §13–§16 2026-12-05). Merges: main pipeline (§4), pigeon (§5.8), last browser session (§10), bound discussion (§11), fixes + paper-thread context (§12), new-snapshot re-measurement (§13), metrics round 2 (§14), embeddings/algebra (§15), design discussion (§16).*
