# No Path Found Is Not One Thing

*How the chains were measured, how the records were minted, and what the longest one says*

Alexander Huso (cheeseonamonkey) · MusicAtlas · December 2026

## Abstract

MusicAtlas is an evidence graph of 1,595,768 artists. This note is about the chains: the paths the site finds between artists, and the paths it fails to find. It describes how those paths are measured (an undirected traversal projection over witnessed relationships, degree-stratified breadth-first sampling, repeated sweeps for a diameter lower bound), what the measurements say (a giant component of 85.77%, a sampled mean distance of 6.30, a diameter known only to be at least 38, and memberships — not covers — holding the graph together), and how the work was made citable (a dataset record and a paper record on Zenodo, cross-linked, under an ORCID iD). The six ways a search can fail are distinguished, because "no path found" is not one thing. The full graph treatment, and the resemblance arithmetic built on the same evidence, are in the companion papers [1, 2].

## 1. What a chain is here

A chain is a shortest path in the traversal projection: artists as nodes, a witnessed relationship as an edge. The evidence is credits, memberships, production, covers and professional relationships from MusicBrainz and Wikidata, all CC0. Inferred genre similarity and playlist co-occurrence are not edges. If nobody wrote it down, it is not a path.

The snapshot analysed here (834dc70ca1852cf5fd6b) contains 7,744,208 facts and 22,789,513 participant relationships. A multi-participant fact — a recording with five credited artists — produces several artist pairs, so the units need care: the projected topology has 13,884,578 directed pair-category slots, 6,391,353 unique unordered pairs, and 522,248 pairs witnessed in more than one category. Slots, pairs and facts are three different counts. Most confusion about this graph starts with conflating them.

## 2. How the chains were measured

Components and ablations use the undirected projection. Distances come from breadth-first search, and the sampling is stated because the answers depend on it: 84 sources, stratified by degree decile within the giant component. A stratified sample describes the procedure that produced it. It is not an unbiased estimate of the distance between two artists chosen at random, and I do not report it as one.

The diameter is handled the same way. Repeated breadth-first sweeps from peripheral candidates produce a witnessed pair at distance 38. That makes 38 a lower bound: there is a chain that long, and there may be longer ones nobody has swept from. The exact diameter is UNTESTED — computing it exactly on 1.37 million nodes was not attempted, and a lower bound is what the method honestly gives.

Ablations remove one relationship category at a time and re-measure the giant component. That answers a narrow question — what does this category hold together — and not the broader one of how it affects distances, which remains open.

Two more measurements, reported with their limits. Sampled mean local clustering is 0.493 while wedge transitivity is 0.101; the gap is large, clique projection from multi-participant facts is a plausible contributor, and fact-aware clustering has not been measured. A power-law fit to the degree tail (minimum degree 50, exponent 2.566) beats the tested exponential and lognormal tails on AIC. Without bootstrap goodness-of-fit, that is the best among the candidates tried. It is not a scale-free claim, and I do not make one.

## 3. How the records were minted

A measurement nobody can cite is a rumour. The atlas's own citation history made the point before I made it for anyone else: my datasets had been cited in papers and theses for years, always by URL, and every DOI-based counter therefore showed zero. The citations were real. They were also invisible to the machinery that counts them.

So the atlas was given records that the machinery can see. The dataset and ontology are deposited on Zenodo as 10.5281/zenodo.24992618, CC0-1.0: the full ontology (relations, shapes, vocabularies), the seed graph, and the corpus files the repository holds. One plain note is on the record because it is true: the repository never held the full 1.6-million-artist corpus. That is served as range-addressable data packs from the site, and the record says so rather than pretending the deposit is the whole thing.

The companion paper [1] is a separate record, 10.5281/zenodo.24992598, CC-BY-4.0. The two records point at each other — the dataset is documented by the paper; the paper is derived from the dataset — and both point at the repository and the site. Both are under my ORCID iD, 0009-0005-9369-1297, which is the join key that keeps one person's work from splitting across the several names it appears under. That splitting is not hypothetical; it is the default outcome, and it is most of why the counting machinery missed the earlier work.

None of this makes the measurements better. It makes them attributable, versioned, and findable by the systems that decide what exists. Those are different virtues, and the second set is the one that was missing.

## 4. What the chains say

| Measurement | Result |
|---|---:|
| Connected components | 77,173 |
| Giant component | 1,368,743 (85.77%) |
| Singleton components | 565 |
| Two-artist components | 47,615 |
| Giant without memberships | 71.12% |
| Giant without covers | 83.66% |
| Sampled mean / median distance | 6.30 / 6 |
| Sampled D90 / D99 | 8 / 11 |
| Diameter lower bound | 38 |

The longest witnessed chain is 38 steps. My initial prediction for the diameter was 8–12. It was wrong by a factor of three, and the reason is the periphery: short paths among well-documented artists coexist with long chains through artists the record barely touches. The mean distance of 6.30 is a fact about the middle of the graph. The 38 is a fact about its edge. Both are true; they describe different places.

Memberships are 8.8% of directed slots. Removing them costs the giant component 14.65 percentage points (85.77% → 71.12%). Removing covers costs 2.11 points (→ 83.66%). The cover-as-primary-glue hypothesis is FALSIFIED at component level: covers make conspicuous shortcuts between distant artists, and shortcuts are not structure. The relationships that hold the network together are the unglamorous ones — who was in the band.

The rest of the graph is mostly small. 77,173 components, of which 47,615 are exactly two artists and 565 are singletons: pairs and single records that the evidence never connected to anything else. Some of that is real isolation. Some of it is missing documentation, and the graph cannot tell those apart. That inability is the subject of the next section.

## 5. Six ways to find nothing

| Mode | What a failed query means |
|---|---|
| A. Absent | The entity is not represented in the traversal corpus. |
| B. Disconnected | The endpoints occupy separate components. |
| C. Restricted | No path exists under the selected relationship policy. |
| D. Censored | Search limits prevent an answer; a longer path may exist. |
| E. Retrieval | An existing entity was not resolved by the search layer. |
| F. Temporal | A topological path may not be temporally valid; dates can be unknown. |

These are distinct failure modes, not mutually exclusive explanations in every implementation. A user-facing search failure cannot by itself establish which one occurred. In particular, missing dates do not establish temporal impossibility, and a censored search does not establish disconnection. When the site says no path was found, exactly one honest statement has been made: no path was found. Which of the six produced it is a further question, with a different answer — and a different fix — each time.

## 6. Limits

The topology is a projection of incomplete, unevenly documented musical history. Projection correlates edges that came from the same event. Degree-stratified distances describe the stated sampling procedure, not the population. Exact diameter, degree-preserving randomisation, fact-aware clustering and distance-level ablations remain open. Some original analysis scripts and raw result files remain in research caches rather than the public repository; complete archival replication is not yet established.

Collaboration networks have been studied in jazz (Gleiser and Danon, 2003) and popular music (Park et al., 2007); similarity networks exhibit construction-dependent topology (Cano et al., 2006); large-scale Spotify networks (South et al., 2020) and cover networks (Ortega, 2021) provide further precedents. Neither a million-node network nor the observation of short musical paths is itself a novelty claim here.

## References

1. Huso, A. *Subtraction Is Not Removal*. MusicAtlas, December 2026. DOI: 10.5281/zenodo.24992598.
2. Huso, A. *Musical Arithmetic: Points, Areas, and the People in Between*. MusicAtlas, December 2026.
3. Huso, A. *MusicAtlas — music relationship ontology and dataset*. Zenodo, December 2026. DOI: 10.5281/zenodo.24992618.
4. Gleiser, P. M. & Danon, L. (2003). Community structure in jazz. DOI: 10.1142/S0219525903001067.
5. Cano, P. et al. (2006). Topology of music recommendation networks. DOI: 10.1063/1.2137622.
6. Park, J. et al. (2007). The social network of contemporary popular musicians. DOI: 10.1142/S0218127407018385.
7. South, T., Roughan, M. & Mitchell, L. (2020). Popularity and centrality in Spotify networks. DOI: 10.1093/comnet/cnaa050.
8. Ortega, L. (2021). Cover versions as an impact indicator in popular music. DOI: 10.1371/journal.pone.0250212.
