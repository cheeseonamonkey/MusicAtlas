# MusicAtlas Paper — Research Agent 1: Graph / Network-Science Analysis Design

Status labels used throughout:
- **[ESTABLISHED]** — given from the repo/README/user experience; relied on, not re-verified here.
- **[PREDICTION]** — a hypothesis the analysis should test; not a result.
- **[NEEDS BULK]** — cannot be computed from the repo as committed; requires the bulk graph / static topology release asset (not in git) or its SQLite projection.

## 0. Established starting point

- [ESTABLISHED] 1,595,768 artists (nodes in the traversal graph), 7,744,208 evidence-bearing facts, 22,789,513 participant relationships, from MusicBrainz/Wikidata (CC0).
- [ESTABLISHED] Only 6 fact types: recording, performance, cover, cover-reference, tribute, membership. `ontology/relations.json` is the source of truth; recording/performance/membership are strict, cover/cover-reference/tribute are non-strict.
- [ESTABLISHED] No genre, label, playlist, or compilation shortcut edges. Solo recordings are dropped unless they establish a relationship.
- [ESTABLISHED] Architecture: canonical JSONL facts → disposable SQLite projection → range-addressable static API (integer topology kept separate from witness/incidence; bidirectional BFS; product paths capped at 12 links).
- [ESTABLISHED] User's lived sampling: never failed to find a chain; longest found ≈ 6 links.
- [NEEDS BULK] The exact projected topology edge count E is **not** the same number as 22,789,513 participant relationships. Facts are hyperedges (k participants per fact); the topology is a projection of them. The first analysis task is to measure E (undirected distinct artist–artist pairs, and directed arcs = 2E), the multi-edge/witness multiplicity distribution, and how the projection treats a k-participant fact (clique vs. star vs. other). Every downstream number depends on this definition being stated exactly in the paper.
- [NEEDS BULK] The people layer (2,359,441 typed profiles per README) is larger than the traversal graph. The ~764k-entity difference is itself a census item, not an assumption: which of those entities have zero qualifying relationship facts, which were excluded (placeholder, ambiguous crosswalk, oversized credit), and which are retained only for the OWL export.

## 1. Precise questions

### Q1. Giant component fraction and component census
- What fraction of the 1,595,768 graph artists lie in the largest weakly connected component (GCC)? What fraction of *all pairs* are therefore reachable at all?
- Component census: number of components, size distribution (how many size-2, size-3, …, second-largest size), and characterisation of non-GCC components (isolated duos/trios? coherent local scenes? data artefacts?).
- Same census repeated on: the strict subgraph, each category ablation (§4), and — if entity metadata is available — on era/geography slices.
- Why it matters: the user's "never failed" experience is a claim that the GCC fraction is near 1 **for artists a user would search for**. The census separates "the graph is connected" from "searched-for artists are connected" (sampling/popularity bias).

### Q2. Degree distribution
- Degree here = distinct neighbours in the projected topology (state directed/undirected convention once). Report: mean, median, variance, max, degree-1 fraction, and the full complementary CDF.
- Fit properly: estimate a power-law tail exponent and x_min by maximum likelihood with a goodness-of-fit test (Clauset–Shalizi–Newman), and compare against log-normal and stretched-exponential alternatives. Do **not** claim scale-freeness from a log–log straight line.
- Report degree by node type where known (person vs. group vs. orchestra/choir) and by dominant relation type (§3), because the hub classes are expected to have different degree regimes.

### Q3. Path-length distribution
- Distribution of shortest-path lengths over reachable pairs: mean L, median, mode, percentiles (50/75/90/95/99/99.9), and the maximum observed in sampling.
- Stratified versions (this is where the paper lives): by endpoint popularity/degree decile, by endpoint type, by whether the shortest path uses a cover/tribute edge, by strict vs. non-strict paths, and by community-pair (within-Leiden-community vs. between-community, using the published 100-community overview as a coarse partition).
- Every sampled estimate needs a confidence interval and a stated sampling design; naive uniform pair sampling under-weights the periphery, so pair it with endpoint-stratified sampling (Q4).

### Q4. Effective diameter vs. true diameter; eccentricity and periphery
- Definitions: eccentricity ecc(v) = max distance from v to any reachable node; diameter D = max_v ecc(v); radius = min_v ecc(v); effective diameter D90/D99 = smallest d such that 90%/99% of reachable pairs are within d.
- Questions: Is D90 ≈ 5–6 (matching user experience) while D is materially larger (prediction: 8–12)? Who are the peripheral nodes — low degree? particular eras/regions/types? Are diameter-achieving pairs leaf-to-leaf, as predicted?
- Deliverable is **bounds, not a single claimed-exact number**, unless iFUB-style computation closes the gap (§2).

### Q5. Clustering
- Global transitivity (3 × triangles / connected triples) and mean local clustering coefficient, overall and by degree band (clustering usually collapses for hubs; the C(k) curve is more informative than one number).
- Clustering within relation-type subgraphs (credit-only graph is expected to cluster strongly; cover graph is expected to cluster weakly — that contrast is the Watts–Strogatz mechanism in §5).
- Witness-aware caveat: a k-participant recording fact projected as a clique manufactures triangles that are one event, not three independent ties. Report clustering both on the raw projection and on a fact-aware variant (e.g. counting a fact-clique once, or using a hypergraph/bipartite artist–fact clustering measure). This methodological point is a genuine contribution, not a footnote.

### Q6. Assortativity (feasible, with caveats)
- Degree assortativity r (Pearson correlation of degrees across edges): O(E), trivially feasible. Prediction: mildly negative/disassortative if hubs mostly connect to leaves (cover factories, orchestras), positive within credit scenes — report overall and per relation type.
- Attribute assortativity (era, geography, person/group type): feasible **only** where metadata coverage is adequate; MusicBrainz coverage is uneven, so report coverage fractions alongside any coefficient and treat missingness as a bias risk, not as a category.
- Community assortativity / mixing matrix between the coarse Leiden communities: feasible from topology + community assignment; directly quantifies which "worlds" the bridges join.

## 2. Feasible computation at N ≈ 1.6M, E ≈ tens of millions

Assumed working representation: CSR/CSC integer adjacency (the static API already stores integer topology, so this is the natural export). At E ≈ 20–40M undirected edges (40–80M arcs), CSR is roughly 160–320 MB of neighbour IDs (4-byte ints) plus ~13 MB of offsets — **the whole graph fits in RAM on a single workstation**. Almost everything below is single-machine work; none of it needs a cluster. Language matters: figures below assume a compiled implementation (Go/Rust/C++, or Python driving igraph/networkit/scipy sparse). Pure-Python NetworkX would be 10–100× slower and is the wrong tool at this scale.

| Task | Algorithm | Complexity | Time class (single workstation) |
|---|---|---|---|
| Component census | Union-Find or one multi-source BFS/DFS labelling | O(N + E) | Seconds–minutes. Trivial. |
| Degree stats | One pass over adjacency | O(N + E) | Seconds. |
| Single-source distances | BFS on CSR | O(N + E) per source (≈ tens of millions of edge visits; ~0.02–1 s compiled, implementation-dependent) | Sub-second to seconds. |
| All-pairs shortest paths | BFS from every node | O(N·(N+E)) ≈ 10^13–10^14 edge visits, and N² ≈ 2.55×10^12 pair distances to store (≈2.5 TB even at 1 byte/pair) | **Impossible / pointless.** Never propose it. |
| Sampled path distribution | Bidirectional BFS per sampled pair (the product already does this) + ordinary BFS for hard/disconnected pairs | Per pair: tiny for close pairs, up to O(N+E) for peripheral/disconnected pairs | 10^5–10^6 pairs feasible in hours; disconnected pairs are the expensive tail (must exhaust a component to prove separation within the sampled subgraph — but see component labels: precomputed component IDs make "unreachable" an O(1) lookup, so sample *within* the GCC for distances and use the census for reachability). |
| Diameter bounds | Double-sweep (BFS from a node, BFS from its farthest node, repeat) for a lower bound; sampled eccentricities for a better lower bound | O(k·(N+E)) for k sweeps | Minutes–hours for k = 100–1,000. |
| Diameter, tighter | iFUB-style: eccentricity bounds from BFS trees, pruning nodes whose bounds cannot beat the current diameter | Worst case still large, but on small-world graphs typically closes with far fewer than N BFS runs | Hours–days worst case; report as lower/upper bound interval if it does not close. Honest reporting: "D ∈ [a, b]" is a publishable result. |
| Eccentricity / periphery | Sampled BFS sources stratified by degree, type, community, geography; take per-source farthest nodes as diameter candidates and cross-check them pairwise | O(k·(N+E)) | Hours for k in the thousands. |
| Global clustering | Triangle counting with degree-ordered orientation | O(Σ min-deg orientation work), practically ~O(E^1.5) worst case but fast on real graphs | Minutes–hours compiled. |
| Mean local clustering | Exact per-node is the expensive version; sample nodes stratified by degree for an estimate with CIs | O(sample × local neighbourhood) | Minutes–hours. |
| Degree assortativity | One pass over edges | O(E) | Seconds. |
| Approx. betweenness (hub ranking) | Brandes with k sampled pivots | O(k·(N+E)) | k = 1,000–10,000 pivots: hours. Exact betweenness is O(N·E) — impossible; never propose exact. |
| Null-model comparison | Maslov–Sneppen degree-preserving rewiring (≥10E accepted swaps per replicate), recompute L (sampled) and C per replicate | O(E) per replicate + measurement cost | Hours per replicate set; 10–30 replicates is a realistic target. |

Key methodological shortcuts to state in the paper:
1. **Precompute component labels once.** Reachability questions become lookups; all distance sampling is then conditioned on "both endpoints in the GCC" and that conditioning is reported, not hidden.
2. **Sample pairs, bound the diameter.** The path distribution comes from sampling; the diameter comes from bounds + candidate-pair verification. Claiming an exact diameter without closing iFUB bounds would be an overclaim.
3. **Stratify or lie.** Uniform random pairs mostly sample the well-connected core (and mostly high-degree endpoints, because most nodes a user/search surfaces are not leaves). Endpoint sampling must be stratified by degree decile and by community, with design weights reported.

## 3. Hub taxonomy and fragility

### Defining hubs — by mechanism, not just by degree
Degree alone conflates at least four [PREDICTION] distinct hub classes:
1. **Cover factories** — artists whose degree/betweenness is dominated by cover/tribute witness facts (the Vitamin String Quartet pattern: one act covering many unrelated originals, and being a shortest-path bridge between genres).
2. **Credit/session hubs** — individuals (session players, producers) whose edges come from recording/performance credits across many unrelated acts (the Pino Palladino / Ryan Tedder pattern).
3. **Collectives** — orchestras, choirs, and large ensembles whose membership + performance facts connect classical institutions to popular acts (the Philadelphia Orchestra pattern).
4. **Star collaborators** — high-degree lead artists whose edges are mostly features with other stars (dense core, high degree, but [PREDICTION] low *bridging* value because their neighbours are already interconnected).

### Measurements
- For each node: degree; approx. betweenness (sampled Brandes); **relation-decomposed degree** (share of incident witness facts of each of the 6 types); **bridge score** = fraction of sampled shortest paths through the node whose endpoints lie in different coarse communities; **removal impact** (below).
- Edge-level analogue: for each relation type, the fraction of sampled shortest paths that use ≥1 edge of that type, and the distribution of "first bridge edge" types on between-community paths. This directly prices covers vs. credits as the graph's wormholes.
- Classification: cluster hubs in (degree, betweenness, cover-share, credit-share, community-entropy of neighbours) space rather than hand-labelling; then name the clusters post hoc and check the four predicted classes appear.

### Fragility / targeted-removal experiments
- Removal schedules: (a) top-k by degree, (b) top-k by approx. betweenness, (c) top-k cover-hubs only, (d) top-k credit-hubs only, (e) random removal of the same k (control), for k spanning 10 → 100,000 (log-spaced).
- After each removal step, recompute: GCC fraction, number of components, D90 (sampled), mean path length L (sampled), and pairwise reachability on a fixed pre-registered panel of sampled pairs (same pairs every time, so changes are attributable to removal, not resampling).
- Percolation view: plot GCC fraction vs. fraction removed for targeted vs. random schedules. The gap between the curves is the fragility result. [PREDICTION] Targeted cover-hub removal lengthens between-community paths and raises D90 measurably before it fragments the GCC; fragmentation, if it happens at modest k, would be the headline fragility finding.
- Also do **edge-type percolation**: remove all edges of one witness type (equivalent to §4 ablations) and remove random edges at the same count as a control — separating "covers matter because of where they are" from "covers matter because there are many of them".

## 4. Category ablation as experiment

Graphs to build (all [NEEDS BULK], all cheap once the topology + witness type per edge is exported):
- **G_full** — all 6 fact types.
- **G_strict** — recording + performance + membership only (the ontology's strict types).
- **G_no-covers** — G_full minus cover, cover-reference, and tribute.
- **G_no-coverref** — G_full minus cover-reference only (isolates the weakest-evidence type: a cover-reference is explicitly *not* a claim of original authorship).
- **G_credits-only** — recording + performance (no membership), and **G_membership-only** as a structural skeleton check, if cheap.

For each: GCC fraction, component count, degree stats, sampled L and D90, diameter lower bound, clustering, and the fixed pair panel's reachability + path lengths.

[PREDICTION] Expected pattern (to be falsified, not assumed):
- G_no-coverref: small effect on GCC, small L increase — cover-reference edges are numerous but largely redundant with stronger evidence.
- G_no-covers / G_strict: the large effect — GCC shrinks (peripheral genre islands detach), D90 and L rise, between-community paths lengthen disproportionately vs. within-community paths. If instead strict-only barely changes anything, the "covers as wormholes" thesis dies and the paper becomes a credits-network paper. Either outcome is a result; the design must say so in advance.
- Membership-only: highly fragmented (membership is a star topology around groups); useful only as a contrast baseline.

Pre-registration note: write the predicted direction + the "what would change our mind" condition into the analysis plan before running; the ablations are the closest thing this observational dataset offers to a causal intervention, and they should be treated with that discipline.

## 5. Null models — what would actually prove a small-world claim

A small-world claim (Watts–Strogatz) requires **both**: L ≈ L_random (path length comparable to a random graph with the same size/degree) **and** C ≫ C_random (clustering far above random). Showing only short paths proves nothing — any hub-heavy graph has short paths.

Nulls, in order of strength:
1. **Erdős–Rényi G(N, E)** — weakest baseline; useful only for the textbook σ computation. Its Poisson degree distribution makes it a straw man for a heavy-tailed graph; report it, don't rest on it.
2. **Configuration model (degree-preserving)** — random graphs with exactly the observed degree sequence (stub-matching, with multi-edge/self-loop handling stated, or Maslov–Sneppen rewiring of the observed graph with ≥10E accepted swaps, which preserves degrees exactly and destroys other structure asymptotically). This is the load-bearing null: if L_obs ≈ L_config and C_obs ≫ C_config, the small-world structure is a property of *who connects to whom*, not of the degree sequence alone.
3. **Relation-type shuffle** — keep the topology exactly, permute witness-type labels across edges (preserving type counts). Tests whether covers sit on bridge positions more than chance: if shuffled "covers" do the same bridging work, position doesn't matter and the wormhole story is just a counting story.
4. **Community-preserving rewiring** (optional, stronger) — rewire within/between communities preserving the mixing matrix; tests whether bridge *placement* beyond community structure matters.

Statistics to report: small-world coefficient σ = (C/C_rand)/(L/L_rand) against both ER and configuration nulls (σ > 1 is the conventional threshold, but report the components, not just σ), and Humphries' ω as a robustness check if space allows. L_rand and C_rand as distributions over ≥10–30 replicates, with the observed value placed against them (z-score / empirical p), not compared to a single replicate.

[PREDICTION] Expected result: C_obs ≫ C_config (credit cliques and scenes) with L_obs slightly above L_config (random graphs with this degree sequence are *extremely* short-pathed, so L_obs ≈ L_config within ~10–30% would already be striking). If L_obs ≫ L_config, the honest conclusion is "clustered with short paths for a structured graph", not classic small-world — and the paper should say which one it found.

## 6. Ranked first 10 concrete analyses

Each entry: metric definition — input needed — interesting vs. null result.

1. **Projection audit & basic census.** E, arc count, multiplicity distribution, degree summary, per-type edge counts. Input: topology + witness type per edge. Interesting: E and degree shape diverge sharply from naive "22.8M relationships" reading. Null: projection ≈ participant count with near-uniform multiplicity — still must be reported, everything depends on it.
2. **Component census (G_full).** Component count, GCC fraction, size distribution, characterisation of the largest non-GCC components. Input: topology only. Interesting: GCC ≥ 99% of artists, second-largest component tiny — "never failed" is structural. Null: GCC ≈ 80–90% with substantial islands — then "never failed" is a sampling artefact and the paper's framing changes.
3. **Degree distribution & tail fit.** MLE power-law vs. log-normal comparison (Clauset et al.), degree-1 fraction, top-100 degree table annotated by type. Input: topology only (+ artist type for annotation). Interesting: heavy tail with identifiable mechanistic hub classes at the top. Null: log-normal wins and top hubs are homogeneous — taxonomy section shrinks.
4. **Sampled path-length distribution (uniform + stratified).** ≥100k pairs within GCC, bidirectional BFS, full percentile table with CIs. Input: topology only. Interesting: median 3–4, D99 ≈ 6–7. Null: median 5+ with a fat tail — user experience was popularity bias.
5. **Diameter bounds & periphery hunt.** Double-sweep + stratified eccentricity sampling (≥1,000 sources, over-sampling leaves/peripheral communities), candidate diameter pairs verified, iFUB if tractable. Input: topology only. Interesting: D ∈ [8, 12] achieved leaf-to-leaf by obscure artists, while D90 ≈ 6. Null: D = 6–7 exactly — the experienced diameter *is* the diameter; that is arguably the bigger headline.
6. **Clustering, raw vs. fact-aware.** Global transitivity + C(k), computed on the clique projection and on a fact-aware/bipartite variant. Input: topology + fact incidence (which edges came from the same fact). Interesting: large gap between the two — published music-graph clustering figures are projection artefacts. Null: small gap — projection is benign here.
7. **Null-model small-world test.** σ and component ratios vs. ER and configuration model (≥10 replicates), sampled L, exact C per replicate. Input: topology only. Interesting: C/C_config ≫ 1 with L/L_config ≈ 1.0–1.3 — textbook small world beyond degree effects. Null: σ ≈ 1 vs. configuration model — short paths are fully explained by the degree sequence.
8. **Category ablation suite (§4).** GCC, L, D90, pair-panel reachability for G_strict, G_no-covers, G_no-coverref vs. G_full, with equal-edge-count random-removal controls. Input: topology + witness type per edge. Interesting: covers removal is the only ablation that moves D90/GCC materially. Null: all ablations ≈ their random controls — relation types are interchangeable glue.
9. **Hub taxonomy & bridge pricing.** Approx. betweenness (≥1,000 pivots), relation-decomposed degree, community-entropy of neighbours; cluster hubs; price each relation type's share of between-community shortest paths. Input: topology + witness types + community assignment. Interesting: a small cover-hub class carries a disproportionate share of between-community paths. Null: bridging is spread evenly across hub types.
10. **Targeted-removal fragility curves (§3).** GCC fraction and D90 vs. k removed, for degree/betweenness/cover-hub/credit-hub schedules vs. random control, on the fixed pair panel. Input: topology + witness types + hub rankings from #9. Interesting: removing ≤1% of nodes in one class fragments or stretches the graph while random removal does nothing. Null: graceful degradation under all schedules — connectivity is redundant, not hub-dependent; also a clean result.

## 7. What needs the bulk graph — explicit list

[NEEDS BULK] Everything in §6 except the design itself. Specifically the analysis needs, from the release asset / SQLite projection:
- Integer topology adjacency (already the static API's format — a full export of it is the ideal input).
- One witness fact type per projected edge (or per multi-edge), to build ablations and relation-decomposed degrees.
- Artist–fact incidence, for fact-aware clustering (#6) — without it, only the raw-projection number is possible.
- Artist metadata for stratification/annotation: type (person/group), and where available era/geography — with coverage fractions reported.
- Dates, **only** for the separate temporal-validity question (whether a topological path is temporally realisable); not needed for any of the 10 analyses above except as an annotation on diameter pairs.
- The product's 12-link cap and the search index are **product-layer** properties: "no chain found in the UI" must never be used as data for "pair is disconnected". All reachability claims in the paper come from component labels on the bulk topology, not from UI queries. The known search misses (hyphenated/quoted names) are an access-layer phenomenon and belong in a limitations paragraph, not in the graph results.

## 8. One-paragraph summary for the paper plan

MusicAtlas offers a rare test object: a 1.6M-artist, evidence-typed relationship graph built only from creative acts (credits, covers, membership) with no genre/label/playlist shortcuts. The network-science contribution is to (i) census its connectivity honestly, (ii) measure its path structure with sampled distributions and bounded diameter rather than anecdotes, (iii) show — against degree-preserving nulls — whether it is a small world in the Watts–Strogatz sense and which relation type supplies the long-range shortcuts, and (iv) stress it by ablation and targeted hub removal to learn whether its connectivity is redundant or rests on a small, identifiable class of bridge artists. Every one of those is computable on a single workstation from a CSR export of the existing integer topology; none requires all-pairs computation, and the only hard prerequisite is exporting the bulk topology with per-edge witness types.

## 9. Framing and style — how this memo's design should be written up

Synthesis specified by the user (2026-11-28), applied to this paper:

- **Spine: 'Too Big to Flush'.** Deadpan formal structure taken completely seriously, however absurd the premise (Baby Shark to Slayer in 4): abstract + keywords, numbered sections, precise definitions before any use of a term, formulas where a quantity is named, at least one fully worked numeric example per major method (e.g. one BFS sweep costed end-to-end; one sampled-pair estimate with its confidence interval computed in the text), an explicit stress scenario (the targeted-removal suite in §3 is ours), and a Limitations section that is specific, not boilerplate.
- **Status labelling: 'SalkWorm Technical Annex'.** Every empirical claim in the paper carries a label, in-line or in a claims table:
  - `MEASURED` — computed exactly on the bulk graph (component census, degree summary, transitivity).
  - `SAMPLED` — estimated from a stated sample, with n, sampling design, and interval (path-length distribution, approximate betweenness, sampled eccentricities).
  - `BOUNDED` — a proved lower/upper bound, not a point value (diameter, unless iFUB closes it). This label is an addition the graph angle specifically needs; a bound must never be typeset as a measurement.
  - `PREDICTED` — stated before the run, with the falsification condition attached (all of §4's ablation expectations, the hub-class predictions in §3).
  - `UNTESTED` — plausible, named, and explicitly not run (attribute assortativity where metadata coverage is inadequate is the likely first entry).
  The labels used in this memo map onto that scheme: [ESTABLISHED] in the source material → cite as provenance, not as a paper result; [PREDICTION] → `PREDICTED`; [NEEDS BULK] → `UNTESTED` until the bulk export exists, then it becomes `MEASURED`/`SAMPLED`/`BOUNDED` by method.
- **Hypothetical vs. real, separated constantly** (the 'Too Big' discipline): null models, rewired graphs, and removal experiments are *hypothetical graphs* and must be named as such every time their numbers appear next to real ones — e.g. "the naming is hypothetical; the topology is not" as a standing pattern: the configuration-model diameter is a property of a synthetic graph; the observed diameter bound is a property of MusicAtlas. Tables must not mix the two without a column saying which is which.
- **Voice: 'Believing Absurdly', sparingly.** Short declarative paragraphs, bold punchline headings, and contrast triads are reserved for the Introduction's framing and the Conclusion — e.g. an intro triad of the form *credits cluster, covers wander, membership anchors* — and are banned from Methods and Results, where the SalkWorm register (terse, tabular, caveat scoped to exactly what was tested) governs. Recursive self-implication, if used at all, is one line in the Conclusion (the authors found the chains by playing with the atlas; that sampling bias is §1/Q1's subject), not a running device.
- **The rigour is both the comedy and the truth.** No winking in the results. The funniest possible presentation of "Pinkfong → Gary Numan in 4, no covers" is a numbered example with witness types, a strictness flag, and a status label. Conversely, no result gets upgraded for narrative effect: a `SAMPLED` D90 of 6 does not become "the diameter is 6" in the abstract, the conclusion, or a heading.
- **Corrections, SalkWorm-style.** If a number in an earlier draft (or in the marketing material) turns out wrong under measurement — e.g. the experienced longest chain of ~6 vs. a bounded true diameter of 9 — the paper states the correction plainly in Limitations: what was claimed, what was tested, what replaced it. Caveats are scoped to exactly the subgraph, sample, or filter they were measured under, never globalised.
