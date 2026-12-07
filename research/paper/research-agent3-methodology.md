# MusicAtlas — Research Agent 3 Memo
## Methodology, provenance, validity threats, and paper structure

*Status labels used throughout, per the paper's voice rules: **MEASURED** = derived in prior verified work on the live corpus as reported in the README/repo text; **SAMPLED** = observed in manual/ad-hoc exploration; **PREDICTED** = hypothesis to be tested; **UNTESTED** = proposed measurement, not yet run. No number in this memo should be quoted in the paper without its label.*

---

## Voice (applies to the whole paper — read first)

The paper is built in three registers, kept separate:

1. **Main paper — 'Too Big to Flush' spine.** Deadpan formal: abstract + keywords, numbered sections, precise definitions stated *before* any claim that uses them, formulas where a quantity is defined, fully worked examples, a named joint stress scenario, and a limitations section that decides the central questions explicitly and states what is **not** asserted.
2. **Technical annex — 'SalkWorm' style.** Terse bullets, probe/test tables, every result labelled **VERIFIED / UNVERIFIED / INERT / REPRODUCED** (adapted here as measured/sampled/predicted/untested), honest-correction callouts of the form "KEY FINDING — the commonly assumed mitigation is insufficient," caveats scoped to exactly the tested configuration (this corpus snapshot, these category policies, this topology build).
3. **Essay register — 'Believing Absurdly' style, confined to Introduction and Conclusion only.** One-line declarative paragraphs, bold punchline headings, contrast triads, and a recursive closing move are permitted *only* there. No empirical claim may rest on essay-register phrasing; anything asserted in intro/conclusion must be proved, with a status label, in the body or annex.

Binding rules for all registers:

- **Definitions before claims.** "Chain," "link," "connected," "strict," "witness," and "no chain" are defined in §2 before any result uses them. In particular, *no chain found*, *no chain exists in the graph*, and *no chain can exist under an interpretation* are three different predicates and are never interchanged.
- **Every empirical statement is status-labelled** (measured / sampled / predicted / untested) at first use.
- **Worked examples are real, verified chains with full evidence** — each step cites its fact type, role, and witness recording/work, in the manner of the already-verified examples (e.g. Taylor Swift → Slayer in 2 links via Vitamin String Quartet, cover then cover-reference "Disciple" — SAMPLED/live-checked 2026-11-27). No illustrative invented paths.
- **The limitations section must state what the paper does NOT assert** (see §7 of the outline): it does not assert social acquaintance, co-presence, influence, quality, or completeness of music history.
- **Asserted vs. not asserted** is separated repeatedly, not once: each results section ends with a short "Asserted / Not asserted" pair.

---

## 1. Taxonomy of "no chain can exist"

Preliminary definitions. Let G = (V, E) be the undirected traversal projection: V is the 1,595,768 artists (MEASURED, README) occurring in at least one retained fact; an edge exists when two artists co-occur in a fact under the projection rules in `ontology/relations.json`. A *chain* between a and b is a path in a specified subgraph. Every "no chain" claim is therefore relative to (i) a subgraph/policy, (ii) a search bound, (iii) an access layer, and (iv) an interpretation. The taxonomy enumerates the ways the claim can be true — or merely appear true.

### Mode A — Artist absent from the graph
- **Definition.** a ∉ V. Two sub-cases: (A1) the artist exists in the people layer but in no retained traversal fact; (A2) the artist is absent from the corpus entirely.
- **Scale (MEASURED arithmetic on README figures).** People layer: 2,359,441 typed artist profiles; traversal graph: 1,595,768 artists. Difference: **763,673 profile-only entities (A1)**. Relatedly, of 815,274 professional relationship assertions, 737,790 have both endpoints in the graph, leaving **77,484 assertions** that cannot contribute a traversal edge as projected. A2 is by definition uncountable from inside the data (see §2, notability bias).
- **How to measure.** Set difference between people-layer IDs and topology IDs for A1, reported by artist type (person/group/other), and the assertion-endpoint audit above. A2 can only be bounded externally (e.g. against a later MusicBrainz dump).
- **Kind.** **Data property** (corpus/projection property). Not a fact about music.

### Mode B — Separate component / island
- **Definition.** a, b ∈ V but in distinct connected components of G. No policy, bound, or interface can produce a chain.
- **How to measure.** Full component census on the topology snapshot (union-find / BFS labelling): number of components, size distribution, share of V in the largest component, and a characterisation of non-giant components (size, internal fact types, era/region proxies). PREDICTED: the giant component holds the overwhelming majority and islands are small, self-contained recording units (a duo that only ever recorded together, an isolated local scene). UNTESTED until the census is run.
- **Kind.** **Data property** of the projection. Caveat to state in the paper: component membership is a property of *this snapshot's evidence*, not proof the artists were unconnected in reality — absence of evidence is recorded as such in the corpus design ("No missing relationship is interpreted as proof of absence").

### Mode C — Filter/strict-induced disconnection
- **Definition.** a and b are connected in G but disconnected in a policy subgraph G_P: e.g. strict mode (which, per the ontology, retains only fact types marked strict — recording, performance, membership — and excludes cover, cover-reference, tribute), any of the five UI category switches turned off, or any single-category ablation.
- **How to measure.** For each policy P in a declared policy lattice (full, strict, no-covers, credits-only, membership-only, each single category alone): recompute components and sampled pairwise distances in G_P; report (i) giant-component share per policy, (ii) fraction of sampled full-graph-connected pairs that disconnect under P, (iii) distance inflation distribution for pairs that survive. This mode is the paper's main experimental lever: it converts "covers are wormholes" from an anecdote into an ablation.
- **Kind.** **Product/policy property** — a property of a chosen subgraph, jointly a data property of that subgraph. Must never be reported as a property of G.

### Mode D — Path exists but exceeds the product's 12-link bound
- **Definition.** dist_G(a,b) > 12. The website/CLI search is bounded at 12 links (MEASURED, README), so the product reports "no chain" for a pair the data connects.
- **How to measure.** Unbounded BFS on the topology snapshot for (i) all diameter-candidate pairs found by eccentricity sweeps, and (ii) a stratified random pair sample. Report the empirical distance distribution's tail and whether any mass lies beyond 12. PREDICTED: effective diameter ≈ 5–6 (SAMPLED: the user's manual exploration has never exceeded ~6, and has never failed to find a chain); true diameter plausibly 8–12 in obscure leaf-to-leaf pairs; mass beyond 12 predicted near zero but UNTESTED.
- **Kind.** **Product property** (search bound) interacting with a data property (true distance). The paper must report distances from unbounded computation, and treat the bound as a UI censoring mechanism, explicitly.

### Mode E — Search/access-layer false negatives
- **Definition.** a ∈ V, a chain exists within bound, but the artist cannot be selected through the product's search: search matches name and word prefixes, not arbitrary infixes (MEASURED, README), and tokenisation mishandles some names.
- **Known instances (SAMPLED/live-checked 2026-11-27).** "Yo-Yo Ma" — hyphenated name returned no autocomplete matches under several spellings, and Eminem → Yo-Yo Ma returned "Artist not found," despite paths existing in the earlier UI. `"Weird Al" Yankovic` — unfindable by "Weird Al" / "Weird Al Yankovic"; findable via "Yankovic" and selecting the curly-quoted entry.
- **How to measure.** Build a probe set: all artists whose canonical names contain hyphens, internal quotation marks, diacritics, leading articles, or multi-token punctuation; test (i) exact-name search, (ii) search by MusicBrainz ID / direct topology lookup. The discrepancy rate between (i) and (ii) is the false-negative rate, reported by name-feature class. Any pair-sampling study that recruits endpoints *through the UI* must correct for, or disclose, this selection effect.
- **Kind.** **Product property** (access layer). Categorically not a data absence — the paper's worked examples and any "never failed to find a chain" claim (SAMPLED, user exploration) must be footnoted as conditioned on findability.

### Mode F — Temporally/semantically impossible chains
- **Definition.** A path exists in G (and possibly in G_P) but cannot be realised under a stated interpretation — typically the interpretation "each link represents people who could have interacted."
  - **F1, non-overlapping membership.** Membership facts connect member–group; two members of the same group whose dated membership intervals do not overlap are 2-linked through the group without ever having been members simultaneously. The corpus design states this explicitly: membership does not assert that two members played together at the same time. Only 164,661 of 665,920 memberships (24.7%, MEASURED arithmetic) carry at least one date field, so most membership-mediated links are temporally *unverifiable*, not temporally valid.
  - **F2, non-overlapping lifetimes / eras.** A credit- or membership-mediated path may join artists with no overlapping active period. Such a path cannot be a chain of interactions.
  - **F3, the legitimate counter-case — covers bridge time.** A cover fact (performer → original artist) is *defined* to cross time: a living performer covering a deceased artist's work is a real, evidence-bearing relation, not an interaction claim. Cover-mediated temporal "impossibility" is therefore a category error if the interpretation is influence/transmission, and a genuine impossibility only under the interaction interpretation.
  - **F4, credits imply no meeting.** Recording credits are not proof of in-person interaction (README, corpus notes): a featured credit, a producer credit, and a posthumous sample/credit can all generate edges with no co-presence. Conversely, cover facts link performer to original artist and *never* link two unrelated cover performers to each other — an explicit anti-shortcut in the projection.
- **How to measure.** Three-valued temporal logic, because dates are partial: for each link/path, classify **temporally possible / temporally impossible / temporally unknown**, using interval arithmetic over partial dates (unknown endpoints widen, never narrow, the interval). Report, on a sampled set of shortest paths: the share in each class, by mediating fact type; and the share of all membership-mediated 2-paths whose dated intervals provably do not overlap. PREDICTED: most paths are "unknown" rather than "possible" — itself a finding about what the graph can and cannot claim.
- **Kind.** **Interpretation property.** The graph is not wrong; a reading of it is. This mode is the paper's guardrail against over-claiming "six degrees of collaboration."

### Summary table (for the paper, Table 2)

| Mode | One-line definition | Measured by | Property of |
|---|---|---|---|
| A Absent | Endpoint not in V (≈763,673 profile-only entities) | People-layer vs topology set difference | Data |
| B Island | Endpoints in distinct components | Component census | Data (snapshot) |
| C Filtered | Connected in G, disconnected in G_P | Policy-lattice ablation | Product/policy |
| D Over bound | dist > 12, product reports none | Unbounded BFS, tail of distance distribution | Product × data |
| E Unfindable | In V, chain exists, search fails (Yo-Yo Ma; "Weird Al") | Name-feature probe set, search vs ID lookup | Product (access) |
| F Impossible-as-read | Path exists, interpretation cannot | Three-valued temporal audit | Interpretation |

The taxonomy's payoff sentence: *most systems can only report "no path found"; this corpus can usually say which mode of "no" it is.*

---

## 2. Coverage and bias — threats, each with an in-data quantification

General principle for the paper: every bias below is stated as a threat **and** paired with a measurement performable on the corpus/topology itself. Unquantified bias caveats go to the annex as UNVERIFIED, not to the main text as rhetoric.

1. **MusicBrainz/Wikidata editorial skew (language / region / era / notability).**
   Threat: community-edited sources over-represent Anglophone/Western, post-1950, commercially released, Wikipedia-notable music; oral, regional, pre-recording-era, and non-Latin-script traditions are structurally under-entered, so their artists will appear as leaves, islands (Mode B), or absences (Mode A2) for editorial rather than musical reasons.
   Quantify: join graph artists back to people-layer/MusicBrainz attributes (artist type, area/country where present, begin-date decade, script of canonical name where derivable) and report (i) degree, giant-component membership, and mean distance-to-hub *stratified by* region/decade/type; (ii) the same strata's share of V vs their share of the raw 2,359,441 profiles — separating "entered but unconnected" from "never entered." Missing-attribute rates must be reported per stratum, since attribute absence is itself skewed.

2. **Popularity-first ingestion order.**
   Threat: ListenBrainz popularity set the acquisition *order* for the curated/API layers, explicitly not an exclusion criterion, and the bulk layer is a full-dump projection — but any analysis of the smaller/seed layers, and the search ranking (exact match + popularity), inherits a fame gradient. Manual chain-hunting (including the user's) samples from the famous end, biasing experienced diameter downward.
   Quantify: (i) state layer-by-layer which parts of the corpus were popularity-ordered (seed/curated/API shards) vs dump-complete (bulk); (ii) correlate ListenBrainz rank (where present) with degree and with pairwise distance in a stratified sample — report distance distributions *within popularity deciles*, including the bottom decile and rank-absent artists; (iii) for the headline diameter/connectivity claims, use degree- and popularity-stratified pair sampling, never UI-recruited pairs alone.

3. **Placeholder and oversized-credit exclusions.**
   Threat: placeholder artists and oversized recording credits are excluded by design (MEASURED, README). This removes noise (e.g. "[unknown]", various-artists artefacts, giant compilation/charity-single cliques) but also removes some genuine mass-collaboration events, and — importantly — removes what would otherwise be artificial super-hubs and clique shortcuts. Reported connectivity is therefore *conservative* in one direction (fewer shortcuts) and *lossy* in another (real events dropped).
   Quantify: from the bulk pipeline's staging/manifest records, count excluded facts/artists by exclusion reason; sensitivity check in the annex: what fraction of sampled pairs' shortest paths in a *with-exclusions-relaxed* test projection (if rebuildable for a shard) change length. If the sensitivity run is not performed, label the effect UNTESTED and bound the claim accordingly.

4. **Ambiguous crosswalk exclusions.**
   Threat: Wikidata→MusicBrainz mapping via P434 excludes ambiguous multi-ID crosswalks rather than risking duplicate identities (MEASURED, corpus notes). This protects entity resolution at the cost of dropping facts for precisely the artists with messy identities — often older, transliterated, or multiply-credited artists — compounding threat 1.
   Quantify: count excluded crosswalks and the facts they would have carried, by source shard; report the identity-resolution policy's precision rationale and the recall cost as a number, not an adjective.

5. **Cover-reference asymmetry (validity threat specific to this ontology).**
   Threat: `cover-reference` facts (performer → uniquely credited unflagged reference version) are *not* claims of original authorship, yet they create traversal edges. Paths leaning on cover-reference edges are evidentially weaker than paths of confirmed covers/credits.
   Quantify: for every sampled/reported shortest path, report its edge-type composition; headline results are reported twice — with all edges, and with cover-reference edges removed (a Mode C ablation) — so the reader can see how much connectivity the weakest edge type carries. PREDICTED: a non-trivial share of the most surprising 2-link paths (e.g. Metallica → ABBA via Therion) are cover-reference-mediated; that dependence must be disclosed, not hidden.

6. **Temporal sparsity.**
   Threat: only 24.7% of memberships carry any date; begin/end dates elsewhere are partial. Any temporal claim (Mode F) is built on sparse intervals.
   Quantify: date-presence rates by fact type and era; all temporal results reported in the three-valued scheme (possible/impossible/unknown) with the unknown share headline-visible.

7. **Snapshot / survivorship threat.**
   Threat: the corpus is a dated snapshot (bulk version 20261125-002239; instrument snapshot 20261125-001001, per README). MusicBrainz is living; results are claims about the snapshot, and links that exist only in later edits are Modes A/B *for this snapshot*.
   Quantify: pin every result to the bulk version + static manifest digest (see §3); optionally, in the annex, re-run the component census headline numbers on a later snapshot as a REPRODUCED/UNVERIFIED stability probe.

---

## 3. Reproducibility

**What a full rebuild requires (to be disclosed, not assumed):**
- Source dumps: the MusicBrainz CC0 PostgreSQL export (checksum-verified archive; bulk version 20261125-002239) and Wikidata CC0 structured data for the curated shards, plus the ListenBrainz (CC0) popularity snapshot used for ingestion order in the seed layers, and the frozen seed corpus committed in-repo (`corpus/*.jsonl`).
- The pipeline: canonical JSONL facts as source of truth; SQLite as a *disposable* projection (rebuild fresh after shard replacement so removed facts do not remain indexed); relation rules in `ontology/relations.json` as the single source of truth driving Go validation, the Python bulk importer, and generated OWL/SHACL (`scripts/schema.py`); the C# dotNetRDF semantic tool is read-only SPARQL/SHACL over the existing index, not a second ingestion/traversal engine — a replicator must not treat it as one.
- Compute: the user reports the full database compile took ~18 hours on a high-spec cloud server (SAMPLED — author's report; the paper should state hardware class, wall time, and peak storage for the *analysis* runs separately from the *build*). Toolchain pins from the README (Go 1.24+ with CGO/SQLite; .NET 10 for the semantic tool; pinned Python deps, e.g. orjson 3.11.4, igraph 1.0.0 where used).
- Publication chain: build verifies exact round-trip of every fact against the canonical release and verifies incidence before upload; GitHub Actions verifies the archive digest and deploys immutable, versioned files to GitHub Pages; the static manifest (`api/v1/manifest.json`) describes the immutable files with SHA256. Deployment-via-CI is part of the provenance story: the analysed artefact is the digest-verified release, not a local working copy.

**What the paper must publish so the *analysis* is reproducible without the 18-hour rebuild:**
1. The **topology snapshot** actually analysed: the integer adjacency + policy bits (the `topology` section format already exists in the static API), as a versioned, checksummed download (release asset + ideally an archival DOI, e.g. Zenodo), with the artist-ID ↔ MusicBrainz-ID mapping needed to interpret it.
2. The **policy definitions** as data: `relations.json` at the analysed commit, plus the exact category/strict definitions used for every ablation.
3. **Analysis code + seeds**: component census, BFS/eccentricity sampling code, pair-sampling strata and random seeds, temporal-audit code — so sampled results are exactly regenerable.
4. A **provenance table** (paper Table 1): source, dump version/date, licence, artefact, SHA256, and role (canonical / projection / access layer) for every input.
5. **Worked-example evidence packs**: for each named chain in the text, the fact IDs and witness citations, so a reader can verify a chain through the public static API (or MCP tools) in minutes without any rebuild.
6. An explicit statement of what is *not* currently reproducible end-to-end: bulk RDF shard publication and source-specific licence manifests are listed as open items in the repo plan — the paper must not imply otherwise.

---

## 4. Ethics and licensing — what the paper must state

- **Sources are CC0.** MusicBrainz core metadata is CC0; Wikidata structured data is CC0; ListenBrainz listen data is CC0. The corpus redistributes factual metadata under those terms; the paper and the topology snapshot release should carry the same attribution-by-courtesy and source links, and state the licence of the *derived* artefacts explicitly.
- **Factual metadata only.** The corpus contains stable IDs, names, roles, dates, and source URLs for recordings/performances/covers/memberships. It does **not** redistribute audio, lyrics, or copied descriptive text; curated factual assertions carry individual citations. Source text/audio is not redistributed (README).
- **No personal data beyond public professional facts.** Artists appear as public professional entities (the people layer is typed artist profiles and professional relationship assertions); no listener histories are collected — ListenBrainz data is used as aggregate popularity ranking, not user data.
- **Interpretive ethics (tie to Mode F).** A chain is evidence of documented professional/creative relations, not of acquaintance, endorsement, influence, or quality. The paper must not rank artists by "importance" from degree alone without the §2 bias caveats, and must present disconnection (Modes A/B) as a property of the record, never as a judgement on an artist or tradition.
- **Misuse note (one paragraph, annex).** The same topology could be misread as a social graph of living persons; the paper pre-empts this with the Mode F definitions and the "does not assert" list.

---

## 5. Proposed paper outline

### Title options
1. *Six Degrees of Everything: Small-World Connectivity in a 1.6-Million-Artist Evidence Graph of Covers, Features, and Memberships*
2. *Homage as a Wormhole: How Covers and Featured Credits Collapse the Diameter of Recorded Music*
3. *No Path Found Is Not One Thing: Connectivity and Modes of Disconnection in the MusicAtlas Corpus*
4. (Annex) *MusicAtlas Technical Annex: Probes, Ablations, and Claim Status*

### Abstract sketch (draft — all numbers to be status-checked before submission)
> We construct and analyse an evidence-bearing graph of 1,595,768 artists and 7,744,208 source-cited facts (22,789,513 participant relationships) from the CC0 MusicBrainz and Wikidata corpora, in which edges arise only from documented recording/performance credits, covers and tributes, and group memberships — with no genre, label, or playlist shortcuts. We find (PREDICTED, to be replaced by MEASURED values) that the graph's largest component contains the overwhelming majority of artists and that sampled shortest paths concentrate at 4–6 links, a small world we attribute, via category ablation, to the interaction of locally clustered credit edges with long-range cover edges. We characterise the periphery (diameter-candidate pairs), test the fragility of connectivity under removal of high-betweenness cover hubs, and give a six-mode taxonomy of disconnection — absence, insularity, policy filtering, search bounds, access-layer failure, and temporal impossibility — each with a counting method. All results are reported relative to a versioned, checksummed topology snapshot published with the paper, and every empirical claim is labelled by evidential status.

### Voice
As §"Voice" above: Too Big spine for the body (definitions before claims, formulas, worked examples, a named joint stress scenario — proposed: **"Strict, Silent, and Beheaded": strict mode ON + covers/tributes OFF + top-k cover hubs removed, applied jointly**, with feasibility of the connectivity claims decided against three explicit questions in Limitations); SalkWorm annex (probe tables, VERIFIED/UNVERIFIED/INERT/REPRODUCED, KEY FINDING callouts — candidate: *the commonly assumed mitigation — raising the 12-link search bound — is insufficient, because observed disconnection is dominated by Modes A/C/E, not D* — to be asserted only if MEASURED); essay register confined to §1 and §8, including a closing recursive move in which the paper's own citation/reference chain is shown to be a chain in the same sense (authors connected via the works they cover/cite), explicitly flagged as rhetoric, not evidence.

### Sections (numbered, 1-line purpose each)
1. **Introduction** (essay register permitted) — The surprise: for artists connected only by covering and featuring on each other's work, universal short chains were not inevitable; statement of the three research questions.
2. **Definitions and the evidence model** — Fact, role, witness, projection, chain, strict; the six fact types in `relations.json`; what an edge asserts and does not assert.
3. **Corpus and construction** — Sources, bulk pipeline, exclusions (placeholder/oversized/ambiguous crosswalk), people layer vs traversal graph, provenance table; snapshot pinning.
4. **Connectivity and the small world** — Component census, distance distribution, effective diameter; comparison to degree-preserving null models.
5. **Mechanism: local credits, long-range covers** — Category ablations (Mode C lattice); betweenness by fact type; the Watts–Strogatz reading, tested rather than asserted.
6. **Periphery and the longest chains** — Eccentricity/diameter estimation method, diameter-candidate pairs with full evidence packs, characterisation of peripheral artists.
7. **Modes of disconnection** — The §1 taxonomy, each mode counted; the joint stress scenario applied here.
8. **Hub fragility** — Targeted removal of top cover/session/orchestra hubs; fragmentation and diameter inflation vs random removal.
9. **Threats to validity** — §2 of this memo, each threat paired with its quantification or explicitly labelled UNTESTED.
10. **Limitations — what this paper does not assert** — Decides three explicit questions (Is the small world a property of music or of the record? Does a chain imply interaction? Is disconnection evidence of absence?) and lists non-assertions: no acquaintance, no co-presence, no influence, no completeness, no quality ranking.
11. **Conclusion** (essay register permitted) — Restatement in one declarative line per finding; recursive closing move (flagged as rhetoric).
- **Technical Annex A (SalkWorm style)** — Probe tables: search false-negative probes (Mode E), temporal audit probes (Mode F), exclusion counts, snapshot-stability re-runs; every row status-labelled; caveats scoped to the tested configuration.
- **Annex B** — Reproducibility checklist (§3 of this memo) and evidence packs for all worked examples.

### Figures
- Fig. 1 — Construction schematic: canonical JSONL → SQLite projection → topology/witness/incidence; people layer vs graph (the 763,673 gap made visual).
- Fig. 2 — Component size distribution (log–log) with giant-component share.
- Fig. 3 — Pairwise distance distribution (stratified sample), with effective-diameter markers and the 12-link product bound drawn as a censoring line.
- Fig. 4 — Ablation panel: giant-component share and mean distance by policy (full / strict / no-covers / credits-only / …).
- Fig. 5 — Periphery map: diameter-candidate chain drawn with per-step witnesses.
- Fig. 6 — Hub-removal fragility curves (targeted vs random removal).
- Fig. 7 — Mode-of-disconnection stacked breakdown for sampled unconnected/failed pairs.

### Tables
- Table 1 — Provenance: source, version, licence, SHA256, role.
- Table 2 — The six modes of disconnection: definition, counting method, property kind (this memo §1).
- Table 3 — Corpus headline counts, each row status-labelled (artists, facts, participant relationships, profiles, assertions, dated memberships).
- Table 4 — Worked examples: verified chains with edge types and witnesses.
- Table 5 — Bias quantifications: strata (region/decade/type/popularity decile) × degree/component/distance summaries.
- Table 6 (Annex) — Probe results with VERIFIED / UNVERIFIED / INERT / REPRODUCED status per row.

---

## Open items this memo flags for the other agents / author
- Component census, distance distribution, diameter estimate, ablations, hub-removal: all UNTESTED at memo time; every PREDICTED value above must be replaced or deleted before drafting results prose.
- The "~6 links, never failed" observation is SAMPLED (author's manual exploration, conditioned on UI findability — Mode E) and may be used only as motivation in §1, never as a result.
- Hardware/wall-time disclosure for the ~18 h build and for analysis runs needs the author's exact figures.
