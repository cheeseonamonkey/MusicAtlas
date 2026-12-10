# Subtraction Is Not Removal

*MusicAtlas: the topology and geometry of musical relationships*

Alexander Huso (cheeseonamonkey) · MusicAtlas · December 2026

## Abstract

MusicAtlas is an evidence graph of 1,595,768 artists, built from 7,744,208 citable facts (MusicBrainz and Wikidata, CC0). This paper reports what was measured on it, in three parts. Construction: what the evidence base is, and how it was made citable. Connectivity: a giant component of 85.77%, a sampled mean distance of 6.30, a diameter of at least 38 — my prediction was 8–12 — and memberships, not covers, holding the graph together. Arithmetic: a shared-neighbour geometry on the same evidence, the operations defined on it, and a known-answer battery that tests them. Addition is faithful. Subtraction is not removal: subtracting a person from a group returns the remainder as shaped by that person, because every surviving coordinate was built from relationships the removed person mediated (person − group hit@5: 0.058; median rank 757). A squared people × genre resemblance law does not survive its own controls; a weakened form does. Two specialised companions [1, 2] carry the full experimental records; the dataset is deposited at [3].

## 1. Introduction

Two claims about music networks are already settled, and I do not make them here. Music is a small world; that has been known since the early 2000s, at scales of tens of thousands of artists (Park et al. 2007). Million-artist graphs exist; South, Roughan and Mitchell (2020) built one of 1,250,065 artists from Spotify data. Their graph cannot be redistributed. This one can: every fact is CC0, the corpus is published, and every chain the product shows is a list of citable facts rather than a model's opinion.

What that buys is not scale. It buys the right to be checked: every number below is computed on a frozen, checksummed snapshot (834dc70ca1852cf5fd6b), with the edge policy, code, and seeds published as data.

The centre of the paper is the arithmetic. MusicAtlas lets a user write expressions — Soundgarden − Chris Cornell + Eddie Vedder — and answers with nearest neighbours of the resulting vector. That is a strong claim disguised as a toy: it asserts that profile vectors compose. Part III tests the assertion against expressions whose answers are known in advance, and finds the exact place it breaks. The break is the finding, and it is the title.

# Part I — Construction

## 2. The evidence base

A chain is a shortest path in the traversal projection: artists as nodes, a witnessed relationship as an edge. The evidence is credits, memberships, production, covers and professional relationships from MusicBrainz and Wikidata, all CC0. Inferred genre similarity and playlist co-occurrence are not edges. If nobody wrote it down, it is not a path.

The corpus holds 2,359,441 typed artist profiles and 7,744,208 facts carrying 22,789,513 participant relationships. The snapshot analysed here contains those 7,744,208 facts; projected under the published policy, the traversal graph has 1,595,768 artists. Edges arise only from:

- Credits — recording and performance relationships between named people and groups.
- Memberships — a person belonging to a group, dated where the source dates it.
- Covers — a performer recording another artist's work, including the weaker cover-reference tier, which asserts a documented relationship to a work and explicitly not original authorship. The weak tier is labelled, not flattened. A cover evidences regard, not resemblance.
- Professional relationships — production, engineering, and similar roles.

There are no genre edges. Genre enters later, as measurement (Section 9), never as wiring. There are no similarity edges; resemblance is computed, not stored.

The units need care. A multi-participant fact — a recording with five credited artists — produces several artist pairs, so the projected topology has 13,884,578 directed pair-category slots, 6,391,353 unique unordered pairs, and 522,248 pairs witnessed in more than one category. Slots, pairs and facts are three different counts. Most confusion about this graph starts with conflating them.

The gap between the people layer (2,359,441 profiles) and the graph (1,595,768 artists) is not an error term. It is 763,673 entities about whom facts exist but who are connected to nobody under the policy. They return in Section 6.

## 3. The records

A measurement nobody can cite is a rumour. The atlas's own citation history made the point before I made it for anyone else: my datasets had been cited in papers and theses for years, always by URL, and every DOI-based counter therefore showed zero. The citations were real. They were also invisible to the machinery that counts them.

So the atlas was given records that the machinery can see. The dataset and ontology are deposited on Zenodo as 10.5281/zenodo.24992618, CC0-1.0 [3]: the full ontology (relations, shapes, vocabularies), the seed graph, and the corpus files the repository holds. One plain note is on the record because it is true: the repository never held the full 1.6-million-artist corpus — that is served as range-addressable data packs from the site, and the record says so rather than pretending the deposit is the whole thing.

The two companion papers are separate records — the connectivity record [1] and the arithmetic record [2], both CC-BY-4.0 — and the records point at each other: the dataset is documented by the papers; the papers are derived from the dataset; all of them point at the repository and the site. All are under my ORCID iD, 0009-0005-9369-1297, which is the join key that keeps one person's work from splitting across the several names it appears under. That splitting is not hypothetical; it is the default outcome, and it is most of why the counting machinery missed the earlier work.

None of this makes the measurements better. It makes them attributable, versioned, and findable by the systems that decide what exists. Those are different virtues, and the second set is the one that was missing.

# Part II — Connectivity

## 4. Components and distances

Components and ablations use the undirected projection. Distances come from breadth-first search, and the sampling is stated because the answers depend on it: 84 sources, stratified by degree decile within the giant component. A stratified sample describes the procedure that produced it. It is not an unbiased estimate of the distance between two artists chosen at random, and I do not report it as one.

| Measurement | Result |
|---|---:|
| Connected components | 77,173 |
| Giant component | 1,368,743 (85.77%) |
| Singleton components | 565 |
| Two-artist components | 47,615 |
| Sampled mean / median distance | 6.30 / 6 |
| Sampled D90 / D99 | 8 / 11 |
| Diameter lower bound | 38 |

The giant component holds 1,368,743 artists, 85.77% of the graph. The rest is mostly small: of 77,173 components, 47,615 are exactly two artists and 565 are singletons — pairs and single records that the evidence never connected to anything else. Some of that is real isolation. Some of it is missing documentation, and the graph cannot tell those apart.

Over the stratified samples, the pooled distance distribution has mean 6.30, median 6, D90 8, D99 11; 59.8% of reached pairs are within six links. Per-source means run from 5.00 for high-degree sources to 9.35 for low-degree ones: your distance to the world is largely a function of your own degree. The small-world criteria of Watts and Strogatz (1998) are met comfortably, and are not the interesting part.

The diameter is BOUNDED, not measured. Repeated breadth-first sweeps from peripheral candidates produce a witnessed pair at distance 38 — Clare Perrott ↔ Microdoser, two artists neither of whom has done anything to deserve this. That makes 38 a lower bound: there is a chain that long, and there may be longer ones nobody has swept from. The exact diameter is UNTESTED; computing it exactly on 1.37 million nodes was not attempted. My initial prediction was 8–12. It was wrong by a factor of three, and the reason is the periphery: short paths among well-documented artists coexist with long chains through artists the record barely touches. The mean distance of 6.30 is a fact about the middle of the graph. The 38 is a fact about its edge. Both are true; they describe different places. Park et al. (2007), at n = 34,724, found diameter 23; this graph is 46 times larger and its diameter is larger, because an unfiltered graph grows tendrils faster than its core shrinks distances. The experienced diameter (4–6 links, for artists anyone has heard of) and the structural diameter (≥ 38) are both real; products that report the first as the second are lying by rounding.

Two more measurements, reported with their limits. Sampled mean local clustering is 0.493 while wedge transitivity is 0.101; the gap is large, clique projection from multi-participant facts is a plausible contributor — a fact with k participants, projected as a clique, manufactures triangles by construction — and fact-aware clustering has not been measured. How much of the 0.493 is music and how much is projection is an open measurement. A power-law fit to the degree tail (minimum degree 50, exponent 2.566) beats the tested exponential and lognormal tails on AIC — the best among the candidates tried, without bootstrap goodness-of-fit. It is not a scale-free claim, and I do not make one.

## 5. What holds the graph together

Ablations remove one relationship category at a time and re-measure the giant component. That answers a narrow question — what does this category hold together — and not the broader one of how it affects distances, which remains open.

Memberships are 8.8% of directed slots. Removing them costs the giant component 14.65 percentage points (85.77% → 71.12%). Removing covers costs 2.11 points (→ 83.66%). The cover-as-primary-glue hypothesis is FALSIFIED at component level: covers make conspicuous shortcuts between distant artists, and shortcuts are not structure. The relationships that hold the network together are the unglamorous ones — who was in the band. Memberships are the graph's long-range structure, the edges that attach scenes to each other; covers connect two artists who usually already share a neighbourhood. Ortega (2021), on a dedicated cover network of 106,095 artists, found covers predominantly genre-local — reinforcement within scenes rather than bridges between them. Any theory in which homage stitches the musical world together has to survive those two rows, and the strong version of it does not.

## 6. Six ways to find nothing

The product answers path queries with a bounded search (20 links). Clare Perrott → Microdoser, distance 38, returns “no connection found within the search limit” — honest, and inevitably read as “these artists are not connected.” They are. Most graphs can say one thing: no path found. This one can usually say which “no” it means.

| Mode | What a failed query means |
|---|---|
| A. Absent | The entity is not represented in the traversal corpus: 763,673 profile-only entities, and 77,484 professional assertions whose endpoints are not both in-graph. The facts exist; the node does not. |
| B. Disconnected | The endpoints occupy separate components: roughly 227,000 artists live outside the giant component, in islands where paths exist locally and lead nowhere global. |
| C. Restricted | No path exists under the selected relationship policy: strictness settings, excluded categories, or the weak cover-reference tier switched off. A decision, and can be un-decided. |
| D. Censored | Search limits prevent an answer; a longer path may exist. Perrott ↔ Microdoser is the type specimen. UI censoring, not data. |
| E. Retrieval | An existing entity was not resolved by the search layer: name forms, diacritics, disambiguation failures. Yo-Yo Ma and “Weird Al” Yankovic have both been Mode E. The graph was fine; the door was broken. |
| F. Temporal | A topological path may not be temporally valid; dates can be unknown. Only 24.7% of the 665,920 memberships are dated, so most membership paths are not valid or invalid but unknown — three-valued, and reported as such. |

These are distinct failure modes, not mutually exclusive explanations in every implementation. A user-facing search failure cannot by itself establish which one occurred: missing dates do not establish temporal impossibility, and a censored search does not establish disconnection. When the site says no path was found, exactly one honest statement has been made — no path was found. Which of the six produced it is a further question, with a different answer, and a different fix, each time. Modes D and E are access-layer artefacts: a study that treats a product's “no chain” as evidence of disconnection is measuring its own interface. Modes A and B are data. Mode F is a reminder that a graph of undated facts is a graph of possibilities, most of which never coexisted.

# Part III — Musical Arithmetic

## 7. A space from relationships

Part II's graph says two artists participated in a relationship. It does not say every relationship is equally informative of resemblance. The geometry is built to keep that distinction.

Let $\mathbf W$ be the symmetric category-weighted adjacency, with weights collaboration 1.0, production 0.8, membership 0.6, professional 0.4 and cover 0.25 (when several categories witness the same pair, the maximum is taken; the weights are priors, and they do not modify the existence of relationships in the traversal graph). The exact profile of artist $i$ is row $i$ of $\mathbf W^2$, normalised: the artist described by their shared neighbours, weighted. Two artists resemble each other to the extent that the same third parties connect to both of them. A zero row has no defined normalised profile. It is not an artist known to resemble nobody.

Squaring is a real choice, not a formality. Comparing the squared rows compares shared-neighbour profiles; comparing the rows themselves compares direct neighbours, and the resemblances come out measurably different. The shipped representation is the squared row truncated to its largest entries and quantised by row, with a small dense block of available metadata and relationship signals. An artist's 96 retained coordinates need not be the same 96 coordinates as another artist's. Their identities are the information.

**Table 1. Geometry preservation relative to exact profiles (2,100 degree-stratified artists; nearest-neighbour overlap within the sample).** Full record in [2].

| Representation | RV | NN@10 overlap |
|---|---:|---:|
| Sparse top-128 | **0.863** | **7.27** |
| Sparse top-96 | 0.833 | 6.98 |
| Spectral v2 | 0.183 | 0.95 |
| Direct-neighbour rows | 0.547 | 4.87 |

The spectral result was initially read as a problem with the embedding's usefulness for arithmetic. It turned out to be a problem with which geometry I was trying to preserve: the spectral vectors describe a different relation, and increasing the numerical precision of the wrong representation does not resolve that. An eigenvector representation tried as the shipped geometry failed the same check from the other side (RV 0.451 against the profiles it was meant to summarise). Widening the sparse rows was measured, not assumed: there is no noise knee at or below 256, and width 160 (expected RV 0.884, NN@10 7.47) is set for the next snapshot.

## 8. Areas and phrases

A genre is an area, not a direction. For each of 119 authored areas, a defining set of exemplar artists (444 name-resolved exemplars) gives a centroid in profile space, and an artist's affiliation is the vector of cosines to all 119 centroids — graded, and under no obligation to sum to anything. A centroid is a convenient representative of an area, not its boundary or a definition of every member.

The areas are real in this space. Within-area mean cosine was 0.210; between-area mean cosine was 0.045 (4.7 times higher). Leave-one-out nearest-centroid accuracy was 32.0%, compared with 8.6% in spectral space. There is structure here, but it isn't particularly tidy. How much of an artist's point can three areas describe? Reconstructing a profile from at most three centroids, the measured median cosine was 0.077 versus 0.0044 for a matched random-support control (approximately 17.6 times the control); the spectral comparison was 0.331 versus 0.325 — a superficially higher value, and almost no separation from its control. In exact space the median for artists of degree 201+ was 0.627; at degree 1–2, it was 0.0005, which is correct: a profile made of three specific people is not a mixture of genres, and a geometry that pretended otherwise would be confabulating.

Words have to be placed too, because users type them. The word harvest contains 10,258,016 phrase-to-anchor records spanning 665,311 distinct phrases, each retaining source, licence and distribution fence (891,740 ship; 9,116,417 research; 249,859 reference). The current bridge is deliberately small: a phrase is pooled from a 29,528-row, 64-dimensional token table (MinishLab Potion-base-2M, quantised to signed 8-bit values with per-row scales), matched against each area's name, aliases and descriptors, and placed at the weighted mixture of its five best-matching area centroids, with a softmax temperature of 8. A coverage mass below 0.5 causes abstention. These weights are not probabilities that the phrase belongs to the genres, and coverage is not semantic confidence. On held-out phrases, the grounder's placements separate attested from unattested anchors at AUC 0.839. A leave-one-out area-centroid retrieval experiment (436 queries) ranked held-out exemplars among all 1,595,768 artists at median rank 1,976 with Recall@50 12.4%, versus spectral median rank 356,656 and Recall@50 1.1%; a folk-word anchor-average baseline reached Recall@50 18.6% in a different candidate universe. These experiments suggest a means of anchoring words; none evaluates arbitrary text-to-artist prediction.

Two fitted alternatives to the bridge were tested and lost. A coordinate-fitting experiment compared the bridge with a ridge regression and a contrastive projection fitted into the span of the actual artist vectors (430 hybrid artist points, 670 authored phrases), across three artist- and stem-family-disjoint splits: mean artist-retrieval MRR was 0.155 for the existing bridge, 0.132 for ridge, and 0.133 for the contrastive model. The fitted projections therefore do not replace the current runtime. (In an all-sample diagnostic, the musical cosine of gospel and church music decreased from 0.964 to 0.817 under ridge, while happy and joyful increased from 0.543 to 0.789 — geometric distinctions, not independent evidence of semantic correctness.) No single evidence-anchored map over artists, people, words and areas exists yet, and adding more synonyms to a fixed catalogue is not a substitute for building one.

## 9. PERSON × GENRE: a hypothesis, demoted

People are perhaps not so much members of genres as the constituents of them. A person can carry virtually no genre metadata and nevertheless connect quite a number of the artists that do. The question is whether the resemblance of two artists can be described with a relatively small expression rather than another model. My candidate, in strong form, was a squared product: resemblance as $(MG)^2$ scaled by a floored pool of secondary channels (featured, cover and word evidence, at divisors 15, 35 and 80) that could amplify the core but never substitute for it — $M$ a personnel proxy (cosine of direct-neighbour rows), $G$ an overlap of area-affiliation profiles. The consequential implication was a veto: $MG=0$ forces predicted resemblance to zero. Neither factor signifies alone, I argued: shared people across genres is session noise; shared genre without shared people is label coincidence.

The first test did not falsify it: a no-fit, four-cell contrast over 90,000 pairs gave superadditivity $S=+0.276$, and $+0.362$ in an earlier split-half control. But people-only pairs already exhibited positive resemblance, contrary to the veto. Test 2 freed the exponents: the original form scored held-out $R^2=0.050$ in the coupled evaluation, the fitted people exponent was approximately 0.415 rather than 2, and an additive benchmark beat the freed multiplicative form. I had not found a law of resemblance. I had found a reason to question the square.

Removing the veto — each factor contributing independently, with $m=\sqrt M$ and $g=G^3$ combined as $(1+m)(1+g)-1+H$ — produced an expression whose ordering was strong and whose units were wrong: a zero-parameter core that can reach 3 where resemblance lives in $[0,1]$, reaching coupled Spearman $\rho=0.890$, with a two-parameter affine calibration scoring $R^2=0.681$ against a seven-parameter additive benchmark's 0.886. There was reason to revisit the control instead.

The control that matters splits the relationship pairs into two disjoint halves, computes the target resemblance from one half and every predictor from the other, and — crucially — rebuilds the area centroids and affiliations inside the predictor half. Earlier controls omitted the centroid restriction. Under it, the story collapses to size:

| Model / control | Held-out $R^2$ |
|---|---:|
| Hinge, earlier partial control | 0.332 |
| Hinge, fully decoupled | 0.074 |
| Tree benchmark, fully decoupled | 0.111 |

The additive interaction coefficient decreased from +0.580 to +0.020 (reported interval −0.025 to +0.064). The high-$G$ cliff was substantially a consequence of how $G$ was constructed: the predictor had been leaking the answer through shared construction, and every elegant form fitted before the decoupling inherited the leak. A five-way search over genre transformations in the surviving ratio family spans 0.0019 $R^2$ in total; gates fitted to resurrect the cliff preferred their lower boundary ($k=0.05$; threshold $\tau\approx0$), and the fitted people slope rises from 0.159 to 0.344 across low-to-moderate genre bands, not at the previously suspected high-$G$ threshold. The data seem more interested in the presence of some common evidence than in the particular exponent assigned to it.

What survives, on the clean footing:

- People are the dominant independent channel. In tree models on decoupled data, people-overlap importance is 0.107 against genre's 0.048.
- Genre is real but modest: a monotone level effect, and it modulates the people-slope by roughly a factor of two — pairs with both overlaps resemble more than people alone predict, by a slope change, not a cliff.
- Covers and features take no positive weight as independent channels — consistent with the ablation in Section 5.
- Small closed forms beat flexible models at ordering, and lose at level. A rational-saturation descendant — $\psi(M)=M/(M+\varepsilon)$, with independently fitted $\varepsilon=0.025$ against 0.396 coupled — reaches independent NDCG@10 0.286 against 0.251 for trees on a 1,050-query-artist panel, while its level fit is worse ($R^2$ 0.073 against 0.132). The independent candidate-pair $R^2$ was negative for every model.

Three questions — reconstruction fidelity, independent predictive fidelity, operational utility — were kept separate throughout, because only the second is evidence for a hypothesis, and blending them is how the strong form looked alive as long as it did. The hypothesis as written is dead. What survives is the weakened interaction, stated at exactly that strength. The full test record (Tests 1–6) is in the companion [2].

## 10. The arithmetic itself

Consider the difference between “The Killers plus The Smiths” and “The Killers, but a little more like The Smiths.” These are not the same instruction. The second specifies an origin, a destination, and a degree of movement toward it. The operation is

$$
\boxed{D_\alpha(A,B)=A+\alpha(B-A)=(1-\alpha)A+\alpha B.}
$$

$D_0$ is no movement; $D_{1/2}$ is halfway toward $B$; $D_1$ is at the target; $D_{-1/2}$ is away from $B$; $D_{3/2}$ is beyond it. The coefficient is signed and need not lie in $[-1,1]$; it specifies relative displacement, and the distance travelled is $|\alpha|\|B-A\|$ — the same 30% movement between two different pairs of points is not the same distance. A target can be canonical without its direction being canonical, because the difference vector $B-A$ depends on both operands.

Movements compose in order: each new point is a movement from the previous one, and later movements discount everything before them — swapping two movements changes the result by $\alpha\beta(C-B)$. Explicitly moving an artist 25% toward $B$ and then 50% away from $C$ gives $1.125A+0.375B-0.5C$. Moving twice from the original point and adding the displacement vectors is another operation altogether; the compiler does not implement the latter by pretending it is sequential. Around this core, the symbolic surface distinguishes plain addition and subtraction of artists ($A\pm\alpha B$), scalar multiplication and division, and elementwise product and division of artists — the latter specified rather than merely described, because in this sparse space division magnifies the portion of $A$ not present in $B$ by up to $10^6$ before renormalisation (the signed denominator clamp has minimum magnitude $10^{-6}$). Its musical interpretation remains experimental. Multiplication and division by semantic areas are not currently supported.

Dose is the soft underbelly. If a user writes “30% toward gospel,” the coefficient is exactly 0.30; the destination is still $t(\text{gospel})$, an estimated point. If the user writes “a bit more gospel,” neither was supplied exactly. The current heuristic sets the dose from the lexical prior, adjusted by the relative distance between the operands and clipped to an admissible band; exact numeric and reference doses bypass it. The coefficients and intervals are priors, not measurements of what a particular speaker means by “slightly.” The interface consequently preserves the phrase. A clean-looking “+30% gospel” can misrepresent both layers of the estimation.

The browser's parser is grammar-guided. A proposed compiler design — span tagging, relation prediction, signed magnitude and abstention, each movement carrying its dose's provenance or abstention state — was evaluated on a synthetic corpus of 150,000 / 15,000 / 15,000 records across its splits, plus 846 grounding records, with explicit artist, concept-family and template holdouts. The candidate is compact (112,236 parameters) and lopsided: exact span accuracy of 0.99125 on synthetic development data, but end-to-end graph accuracy at 0.1 dose tolerance of only 0.5025; explicit slot-local numeric evidence reduced exact-dose MAE from 0.15861 to 0.0000125 on completely extracted graphs — the deterministic evidence beat the candidate's own gate. A fixture replay compiled 5,046 supported sequential graphs exactly and abstained on 954 unsupported common-origin sums. These are inspected synthetic sets, not natural-query or human-dose validation.

## 11. Subtraction is not removal

Vector arithmetic on embeddings has a literature of anecdotes and a shortage of tests. This battery is a test: expressions whose correct answers are determined in advance, run against the published geometry exactly as shipped.

The hand battery is ten expressions over famous memberships — replacements and removals — with expectations fixed in writing before measurement and not adjusted afterwards, scored by exact cosine against candidate pools built from the operands' neighbourhoods (pool sizes 2,592–3,996). Result: hit@5 6/10, hit@10 7/10. The bulk battery mines the membership facts mechanically — group pairs differing by exactly one member, groups whose remainder uniquely matches another group, persons belonging to two groups — and after filters (minimum group sizes, a degree floor of 10 below which profile rows are noise-dominated, uniqueness requirements, per-subject caps) yields 3,876 cases: 138 Type I pairs, 1,800 Type II, 1,800 Type III, scored against all 1,595,768 artists with no candidate pool. The mining itself produced two results: exact one-member-difference pairs are rare in the entire graph (785 constructions before the degree floor), and most candidates die of the floor, not of the construction rules. The circularity disclosure, plainly: the bulk cases come from the same membership facts the geometry encodes, so they measure representation fidelity — whether A − B behaves the way the fact model says it must — not independent musical truth. The hand cases are the external anchor. A geometry that fails this battery is broken regardless; one that passes has shown consistency, not truth.

| Type | Construction | n | hit@5 | hit@10 | Median rank | Expected score ≤ 0 |
|---|---|---|---:|---:|---:|---:|
| I_add | small group + missing member → big group | 138 | 0.638 | 0.761 | 3 | 0.0% |
| I_sub | big group − member → small group | 138 | 0.420 | 0.514 | 10 | 19.6% |
| II | group − member → remainder's other group | 1,800 | 0.246 | 0.336 | 35 | 27.2% |
| III | person − one group → their other group | 1,800 | 0.058 | 0.093 | 757 | 34.4% |

Chance hit@10 is about 6×10⁻⁶, so every row carries real signal. The rows do not agree with each other, and that disagreement is the paper. Read the battery by operation, not by average.

Addition is faithful. Type I_add never anti-aligns: in 138 of 138 cases the expected artist scores above zero, 97.8% land at rank ≤ 100, the median rank is 3. Adding the missing member to the smaller group reconstructs the larger group's position.

Replacement works. Every hand case of the form band − member + successor lands its answer at rank 1–6. Slayer − Metallica + ABBA returns Björn Ulvaeus at #1 and Benny Andersson at #3. Metallica − Hammett + Mustaine returns Megadeth at #1, cosine 0.72, the strongest score in the battery. Soundgarden − Cornell + Vedder returns Pearl Jam at #1. The arithmetic the product sells — swap a person, find where the band now sits — is sound in this geometry.

Subtraction alone does something else. Soundgarden − Cornell does not return a Cornell-shaped hole with Pearl Jam visible through it. It returns the Seattle scene and the members' subsequent lives: Temple of the Dog at #41, Pearl Jam at #451 with cosine 0.008 — nothing, until Vedder is added back, at which point Pearl Jam is #1. Genesis − Gabriel + Collins returns Tony Banks at #1 and Mike Rutherford at #2: not Collins's solo career (Brand X sits at #723) but Genesis, continued. The bulk battery generalises the point: subtraction splits bimodally, a majority that works (Type I_sub: 71.7% at rank ≤ 100) and a substantial minority — 20–27% across the subtraction types — where the expected answer scores at or below zero, anti-aligned with the result. Type III barely isolates anything: a person minus one of their groups does not expose the other group (hit@5 0.058, median rank 757), because a person's row is their whole collaboration field, not a mixture of their bands that can be unmixed.

The mechanism is not mysterious, and it is not a bug. A profile row is a sum over shared neighbours. Cornell's row is in Soundgarden's row, but Cornell is also inside the coordinates: the other members' rows, and the rows of everyone in the scene, were built from relationships he mediated. Temple of the Dog exists because of him; the Seattle scene's wiring runs through him. Subtracting his vector removes his point. It does not, and cannot, recompute everyone else's. The difference of two near-parallel rows is a small vector dominated by whatever asymmetries remain — the algebraic form of the same statement, and the reason the failure is bimodal: where the remainder is large and distinct, subtraction approximates removal; where the removed person was the connective tissue, the remainder points at the world he left behind, not the world without him.

You can subtract the singer. You can't subtract all the singing everyone did with him.

This is a property of the geometry family, not of this dataset: any representation that builds coordinates from co-occurrence — any profile, any shared-neighbour kernel, any embedding built on who appears with whom — has influence in its basis. Vector subtraction operates on points. Influence is not a point.

## 12. Retrieval and the picture of the space

A computed point is only as useful as the retrieval that answers it. Ranking is by cosine to the computed point, over a bounded candidate set in the profile-only runtime (profile supports and direct neighbours; when precomputed neighbour sections exist, operand neighbourhoods as well). Its results are not guaranteed global nearest neighbours. Raw unnormalised dot-product candidate selection missed the held-out exemplar in 81.7% of the earlier top-200 retrieval queries — another reason to distinguish retrieval from scoring.

The same graph viewer can display a relationship layout or a projection of the arithmetic space. This does not make those spaces equivalent. The projection is local PCA of the displayed set — the actual vectors on screen, origin, targets, result and retrieved artists — centred, with the leading components of the centred Gram matrix as coordinates. The 2D view is the first two coordinates of the same 3D projection; actual witnessed relationships remain edges, and the computed displacement is separately marked. No force-directed placement is used to imply distances in this view. It is not a globally consistent map: changing the displayed points changes the projection, and proximity on the screen is not the scoring function.

# Part IV — Discussion

## 13. Connected versus similar

The atlas keeps two questions apart that music products habitually merge. Connected is a property of the record: a chain is a list of citable facts, and its failures are the six named modes of Section 6, each with a different fix. Similar is a property of a construction: a resemblance is a cosine in a space built by stated choices (weights, squaring, truncation), and its failures are the ones Part III measured — a law that leaked through its own controls, a subtraction that returns the remainder as shaped by the removed. A successful shortest path is not evidence that its endpoints sound alike. A successful embedding is not evidence that a sentence was interpreted correctly. The two spaces are built from the same evidence and answer to different courts: the graph to the sources, the geometry to the battery.

What has been established, compactly: sparse shared-neighbour profiles preserve the reference geometry better than the tested spectral alternatives; areas have greater within-area than between-area resemblance; memberships hold the graph together and covers do not; the squared personnel–genre law, its cliff and its exponents are not supported after decoupling, and a weakened people-dominant interaction is; small saturation expressions order independent candidates better than trees and calibrate worse; addition and replacement in the geometry are faithful, and subtraction is not removal.

What has not: semantic validity and human relevance are not established — no listener judgment appears anywhere in Part III as relevance. The exact diameter is a computation nobody has run. The clustering gap (0.493 against 0.101) awaits a fact-aware recount. The bulk battery measures fidelity against the facts the geometry was built from; a split-half variant — cases mined from one half of the membership facts, geometry built from the other — would convert fidelity into something closer to prediction. The degree tail awaits its bootstrap p-value, and the degree-preserving rewiring null has not been run.

One further idea is recorded here as UNTESTED, in that word: death may amplify a person's geometric presence rather than end it. The deceased's profile freezes while the space grows around the fixed point; tribute and cover edges are inbound, adding received mass; survivors keep recording, and their new facts still route through shared neighbours who include the dead. The proposed measurement — a panel of deceased artists' covers-received rate and centrality before and after death, against matched living controls — has not been run.

The analysed snapshot is versioned, checksummed, and published with an archival DOI [3]. The edge policy is data (relations.json at the analysed commit), not code comments. The pure-case records carry their construction provenance — member sets, filters, the degree floor applied — so the battery can be re-run against a future snapshot or a different geometry without re-mining. All computation is workstation-scale; all-pairs anything, over 2.55×10¹² pairs, is never proposed.

## References

1. Huso, A. *No Path Found Is Not One Thing*. MusicAtlas, December 2026. DOI: 10.5281/zenodo.24993111.
2. Huso, A. *Musical Arithmetic: Points, Areas, and the People in Between*. MusicAtlas, December 2026. DOI: 10.5281/zenodo.25021224.
3. Huso, A. *MusicAtlas — music relationship ontology and dataset*. Zenodo, December 2026. DOI: 10.5281/zenodo.24992618.
4. Gleiser, P. M. & Danon, L. (2003). Community structure in jazz. DOI: 10.1142/S0219525903001067.
5. Cano, P. et al. (2006). Topology of music recommendation networks. DOI: 10.1063/1.2137622.
6. Park, J. et al. (2007). The social network of contemporary popular musicians. DOI: 10.1142/S0218127407018385.
7. South, T., Roughan, M. & Mitchell, L. (2020). Popularity and centrality in Spotify networks. DOI: 10.1093/comnet/cnaa050.
8. Ortega, L. (2021). Cover versions as an impact indicator in popular music. DOI: 10.1371/journal.pone.0250212.
9. Watts, D. J. & Strogatz, S. H. (1998). Collective dynamics of “small-world” networks. DOI: 10.1038/35083.
10. Clauset, A., Shalizi, C. R. & Newman, M. E. J. (2009). Power-law distributions in empirical data. SIAM Review, 51(4), 661–703.
11. Broido, A. D. & Clauset, A. (2019). Scale-free networks are rare. Nature Communications, 10, 1017.
12. MinishLab. Potion-base-2M model card. https://huggingface.co/minishlab/potion-base-2M (MIT).

# Annex A — Claims and evidence

Status labels: MEASURED (computed on the frozen snapshot as described), SAMPLED (computed on a stated stratified sample), BOUNDED (a bound, not a value), UNTESTED (not run).

| # | Claim | Status | Evidence |
|---|---|---|---|
| 1 | Giant component 1,368,743 artists (85.77%); 77,173 components | MEASURED | Full-graph component census |
| 2 | Mean distance 6.30; median 6; D90 8; D99 11 | SAMPLED | Degree-stratified source BFS |
| 3 | Diameter ≥ 38 (Clare Perrott ↔ Microdoser) | BOUNDED | Repeated BFS sweeps from peripheral candidates |
| 4 | Memberships load-bearing (removal → 71.12%); covers pair-level (→ 83.66%) | MEASURED | Category ablation, full graph |
| 5 | Degree tail α = 2.566 (xmin = 50), best among standard candidates | MEASURED | Tail fit per Clauset–Shalizi–Newman |
| 6 | Mean local clustering 0.493 vs transitivity 0.101 | SAMPLED | Sampled giant-component nodes |
| 7 | Mode A: 763,673 profile-only entities; 77,484 assertions lacking both endpoints | MEASURED | Layer-count arithmetic (2,359,441 − 1,595,768) |
| 8 | 24.7% of 665,920 memberships dated | MEASURED | Corpus census |
| 9 | Truncated W² rows (width 128) vs exact: RV 0.863, NN@10 7.27/10 | SAMPLED | 2,100 stratified artists + 444 exemplars |
| 10 | Spectral control vs exact: RV 0.183, NN@10 0.95/10 | SAMPLED | Same sample |
| 11 | Within-area cosine 0.210 vs between-area 0.045; LOO area accuracy 32.0% | SAMPLED | 119-area lexicon, 444 exemplars |
| 12 | Hand battery: hit@5 6/10, hit@10 7/10; replacements rank 1–6 | MEASURED | Expectations fixed in advance; published rows |
| 13 | Bulk battery hit@5: I_add 0.638 / I_sub 0.420 / II 0.246 / III 0.058 | MEASURED | 3,876 mined cases; cosine vs all 1,595,768 artists |
| 14 | Subtraction anti-aligns in 20–27% of subtraction cases | MEASURED | Bulk battery, ≤ 0 share by type |
| 15 | PERSON × GENRE strong form (squared interaction, cliff) | FALSIFIED as construction artefact | Decoupled refit: hinge R² 0.332 → 0.074; M×G +0.580 → +0.020 [−0.025, 0.064] n.s. |
| 16 | Weakened interaction: people dominant (0.107 vs 0.048); genre level + ≈2× slope | MEASURED | Decoupled fits |
| 17 | Closed forms beat trees on per-artist ordering (NDCG@10 0.286 vs 0.251), lose on level | MEASURED | Test 6; 1,050 query artists |

# Annex B — Method notes

Weights. W: collaborations 1.0, production 0.8, memberships 0.6, professional 0.4, covers 0.25. Symmetrisation by element-wise maximum with the transpose; self-pairs dropped.

Profiles. Exact profile = row of W². Published profile = top-k of that row (k = 96 in the analysed snapshot; 160 set for the next), int8-quantised with per-row scale, L2-renormalised after truncation. Exact rows average 4,717 nonzeros on the validation sample; exact-space resemblance is sparse (sample pairwise cosine: mean 0.0094, median 0).

Hand battery. Expression vector = sum of unit operand rows with signs, L2-normalised; operands excluded. Candidate pool: union of each operand's top-1,500 exact-W² neighbours, the supports of the operands' published rows, and the expected names; ranks are within-pool. Ambiguous names resolved to the famous bearer by degree, verified against its row's top support entries.

Bulk battery. Same expression form, over published rows; exact cosine against all 1,595,768 artists, no pool. First-expected rank = 1 + the number of artists scoring strictly above the expected artist. Filters, in order: group size ≥ 3 (Type I subjects ≥ 4); generic-credit ordinals, bracketed placeholder names, and degree-0 isolates excluded; degree floor 10 on every involved artist; uniqueness of the construction; caps of 20 cases per subject group and 8 per person operand after a seeded shuffle; Type II and III sampled to 1,800 each, stratified by subject-group size band. Type I kept whole.

PERSON × GENRE decoupling. The arbitrating control rebuilds the genre factor — area centroids and membership profiles — inside one half of the relationship set and predicts resemblance computed from the disjoint half, on a fresh holdout. The ranking test repeats the design with fresh splits, scoring per-artist ranking over 1,050 degree-stratified query artists, with artist-cluster bootstrap intervals (300 resamples).

Distance sampling. Stratified by degree and popularity decile; bidirectional BFS from sampled giant-component sources; pooled over reached pairs. Interface “no chain” results are never used as distance data (Modes D and E, Section 6).
