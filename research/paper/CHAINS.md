# No Path Found Is Not One Thing
## Connectivity, evidence and the periphery of a million-artist musical network

**MusicAtlas — working manuscript, December 2026**

### Abstract

MusicAtlas constructs an evidence-bearing network from musical credits, memberships,
production, covers and professional relationships. In a snapshot of 1,595,768
artist entities, the largest component contains 85.77% of nodes. Degree-stratified
shortest-path sampling within this component yields a median distance of six,
while a witnessed pair establishes a diameter lower bound of 38. Removing
memberships reduces the largest component to 71.12%; removing covers reduces it
to 83.66%. The relationships that produce conspicuous shortcuts are not necessarily
those that hold the network together. We distinguish structural disconnection
from missing evidence, policy restrictions, search censoring and temporal uncertainty.

### 1. Introduction

A musical connection is not necessarily musical resemblance. A cover can connect
two otherwise distant traditions; membership can bind a whole scene. A useful
network should distinguish these mechanisms and permit its claims to be inspected.
The companion [arithmetic paper](ARITHMETIC.md) studies resemblance separately.

Collaboration networks have been studied in jazz (Gleiser and Danon, 2003) and
popular music (Park et al., 2007). Similarity networks exhibit construction-dependent
topology (Cano et al., 2006). Large-scale Spotify networks (South et al., 2020)
and cover networks (Ortega, 2021) provide further precedents. Neither a million-node
network nor the observation of short musical paths is itself a novelty claim here.

### 2. Corpus and methods

The analysed snapshot, 834dc70ca1852cf5fd6b, contains 7,744,208 facts and
22,789,513 participant relationships. MusicBrainz and Wikidata supply the
evidence; inferred genre similarity and playlist co-occurrence do not supply
traversal edges. A multi-participant fact can produce several artist pairs.
The projected topology contains 13,884,578 directed pair-category slots,
6,391,353 unique unordered pairs and 522,248 multi-category pairs. These units
must not be conflated.

Component census and category ablation use the undirected traversal projection.
Shortest-path sampling uses 84 sources stratified by degree decile in the giant
component. Repeated breadth-first sweeps supply a lower bound on its diameter,
not proof of the maximum. Excluded generic-credit entities may remain as
isolated records in the artist table.

### 3. Results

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

Memberships account for 8.8% of directed slots yet their removal reduces giant
component share by 14.65 percentage points. Cover removal costs 2.11 points.
These are component-level ablations; they do not establish how particular
relationship categories affect the distance distribution. The cover-as-primary-glue
hypothesis is not supported.

The observed lower bound of 38 rejects the initial diameter prediction of 8–12.
Short paths among well-known artists coexist with much longer peripheral paths.
Sampled mean local clustering (0.493) and wedge transitivity (0.101) differ
substantially. Multi-participant clique projection is a plausible contributor,
but fact-aware clustering has not yet been measured.

A fitted power-law degree tail (minimum degree 50, exponent 2.566) has lower AIC
than the tested exponential and lognormal tails. Without bootstrap goodness-of-fit,
this is not evidence sufficient to declare the network scale-free.

### 4. A taxonomy of unsuccessful searches

| Mode | What a failed query means |
|---|---|
| A. Absent | The entity is not represented in the traversal corpus. |
| B. Disconnected | The endpoints occupy separate components. |
| C. Restricted | No path exists under the selected relationship policy. |
| D. Censored | Search limits prevent an answer; a longer path may exist. |
| E. Retrieval | An existing entity was not resolved by the search layer. |
| F. Temporal | A topological path may not be temporally valid; dates can be unknown. |

These are distinct failure modes, not mutually exclusive explanations in every
implementation. A user-facing search failure cannot by itself establish which
one occurred. In particular, missing dates do not establish temporal impossibility.

### 5. Limitations and reproducibility

The topology is a projection of incomplete, unevenly documented musical history.
Projection produces correlations among edges from the same event. Degree-stratified
distances are descriptive of the stated sampling procedure, not an unbiased
population estimate. Exact diameter, degree-preserving randomisation, fact-aware
clustering and distance-level ablations remain open.

The [corpus release](https://github.com/cheeseonamonkey/MusicAtlas/releases/tag/corpus-mb-20261125-002239)
and repository publish data and build code. Detailed measurement provenance,
corrections and snapshot comparisons are in the [research record](../MusicAtlas-Context-Dump.md),
sections 13–14. Some original analysis scripts and raw result files remain in
research caches rather than the public repository; complete archival replication
is not yet established.

### References

- Gleiser & Danon (2003), *Community Structure in Jazz*. [DOI](https://doi.org/10.1142/S0219525903001067).
- Cano et al. (2006), *Topology of Music Recommendation Networks*. [DOI](https://doi.org/10.1063/1.2137622).
- Park et al. (2007), *The Social Network of Contemporary Popular Musicians*. [DOI](https://doi.org/10.1142/S0218127407018385).
- South, Roughan & Mitchell (2020), *Popularity and Centrality in Spotify Networks*. [DOI](https://doi.org/10.1093/comnet/cnaa050).
- Ortega (2021), *Cover Versions as an Impact Indicator in Popular Music*. [DOI](https://doi.org/10.1371/journal.pone.0250212).

See the [literature review](research-agent2-literature.md) and [measurement brief](MERGED-BRIEF.md).
