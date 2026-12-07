# MusicAtlas Paper — Research Memo 2: Prior Art, Novelty Positioning, Venues

**Agent:** Research Agent 2 of 3 (literature / novelty / venues)
**Date:** 2026-11-28
**Status labels used throughout (per the user's SalkWorm-annex convention):**
`[VERIFIED]` = checked against a primary or publisher source in this pass ·
`[SECONDARY]` = reported by a credible secondary source, primary not re-checked ·
`[UNVERIFIED]` = plausible / widely repeated, not checked in this pass — do not cite in the paper until checked ·
`[INFERENCE]` = my analysis, not a source claim.

**Object of study (given, from Agents' shared brief):** MusicAtlas — 1,595,768 artists,
7,744,208 evidence-bearing facts, 22,789,513 participant relationships, MusicBrainz/Wikidata (CC0).
Edges only from recording/performance credits (performer/featured/producer), covers,
cover-references, tributes, membership. No genre/label/playlist/similarity shortcuts.
Author's lived result: no failed pair search yet, longest shortest path found ≈ 6 links.

---

## 1. Prior work: music artists as graphs

### 1.1 The founding music-network papers (Barcelona / MTG lineage)

**Gleiser, P. M. & Danon, L. (2003). "Community Structure in Jazz." *Advances in Complex
Systems* 6(4), 565–573. DOI 10.1142/S0219525903001067; arXiv:cond-mat/0307434.** `[VERIFIED]`
- Data: Red Hot Jazz Archive; 198 bands, 1912–1940, **1,275 musicians**.
- Two projections: musicians linked if in the same band; bands linked if sharing a musician.
- Findings: high clustering, small world (mean distance **2.79** musicians / 2.26 bands);
  communities correlate with recording location and with racial segregation of the era.
- *Why it matters for us:* the genre-slice, era-slice ancestor. Its scale is ~1/1,250 of
  MusicAtlas, its edges are co-membership only, and it already shows communities tracking
  social structure rather than "pure" music — a caveat we inherit.

**Cano, P., Celma, Ò., Koppenberger, M. & Buldú, J. M. (2006). "Topology of Music
Recommendation Networks." *Chaos* 16, 013107. DOI 10.1063/1.2137622; arXiv:physics/0512266.** `[VERIFIED]`
- Data: artist-*similarity* networks from AllMusic Guide, Amazon, Launch/Yahoo!, MSN
  Entertainment — resemblance/co-occurrence edges, **not** collaboration edges.
- Findings: all small-world; degree distribution depends on *construction* — collaboratively
  built networks look scale-free, expert-supervised networks look exponential.
- *Why it matters:* the cleanest prior demonstration that **edge semantics determine the
  claimed topology**. This is the citation that obliges us to separate cover edges from
  credit edges before making any distributional claim — and it is also our best defence
  that doing so is a contribution, not pedantry.

**Park, J., Celma, Ò., Koppenberger, M., Cano, P. & Buldú, J. M. (2007). "The Social Network
of Contemporary Popular Musicians." *International Journal of Bifurcation and Chaos*
17(7), 2281–2288. DOI 10.1142/S0218127407018385; arXiv:physics/0609229.** `[VERIFIED]`
- Data: AllMusic. Collaboration network (performed/produced an album together):
  **n = 34,724, m = 123,122**; similarity network n = 32,377, m = 117,621.
- Findings (collaboration, entire network, from the paper's Table I): giant component
  30,945 nodes (**89%**), mean geodesic distance **6.4**, diameter **23**, clustering ≈ 0.18.
  Both networks highly transitive, but degree and betweenness distributions differ sharply —
  self-organised collaboration ≠ expert-perceived similarity.
- *Why it matters:* **this is the paper a reviewer will compare us to first.** Note the
  contrast we can (eventually, once Agent 1/3 numbers exist) draw: their mean distance is
  already ≈ 6.4 at 35k nodes — so "≈6" at 1.6M nodes is *not* automatically surprising;
  what would be surprising is diameter/periphery behaviour and giant-component share at
  46× the nodes with much sparser, evidence-only edges. Do not let the paper claim
  "first to find six degrees in music" — Park et al. effectively did, in 2007.

**Buldú, J. M., Cano, P., Koppenberger, M., Almendral, J. A. & Boccaletti, S. (2007).
"The complex network of musical tastes." *New Journal of Physics* 9, 172.
DOI 10.1088/1367-2630/9/6/172.** `[VERIFIED — bibliographic details from publisher-indexed copy]`
- Playlist co-occurrence ("Art of the Mix") user networks. Useful only as a further
  instance of the similarity/taste family; not a collaboration graph.

### 1.2 Cover-song networks — the direct ancestor of our cover edges

**Ortega, J. L. (2021). "Cover versions as an impact indicator in popular music: A
quantitative network analysis." *PLoS ONE* 16(4), e0250212.
DOI 10.1371/journal.pone.0250212.** `[VERIFIED]`
- Data: SecondHandSongs — **106,095 artists, 855,650 cover arcs** (directed).
- Findings: very low density (<0.01%), skewed cover counts declining since the 1950s;
  weighted indegree = most covered, PageRank = most influential, weighted betweenness =
  crossover artists; **genre affinity is the main predictor of a cover edge, language second**;
  Jazz and Pop/Rock form influential cores; two historical regimes (pre-1950s reworking of
  standards vs. post-1950s tribute).
- *Why it matters:* (a) It is the prior cover graph, at ~1/15 our artist count and
  covers-only. (b) Its genre-affinity finding predicts that cover edges are mostly
  *short-range* (within genre) — which makes the MusicAtlas anecdotes (Taylor Swift→Slayer
  in 2 via a cover act) interesting precisely because the *bridging* cover acts
  (string-quartet/tribute factories) are the exception, not the rule. Our ablation
  (covers on/off) is, in effect, a test of how much of the small world is Ortega's
  genre-local covers vs. a small set of cross-genre cover hubs. `[INFERENCE]`

### 1.3 Large-scale / platform collaboration graphs — the scale competitors

**South, T., Roughan, M. & Mitchell, L. (2020). "Popularity and Centrality in Spotify
Networks: Critical transitions in eigenvector centrality." *Journal of Complex Networks*
8(6), cnaa050. DOI 10.1093/comnet/cnaa050; arXiv:2008.11428.** `[VERIFIED]`
- Data: Spotify, collected by BFS over the platform's artist-collaboration/related data:
  **1,250,065 artists, 4,393,615 edges** — the only prior music graph in MusicAtlas's
  size class.
- Findings: most central artists in the full graph are classical (Mozart, Bach — via
  renditions/compilations); as low-popularity artists are progressively removed,
  eigenvector centrality undergoes a **critical transition at popularity ≈ 47**, flipping
  the central core from classical to rap artists.
- *Why it matters:* **This kills any "first million-artist music graph" claim.** It also
  hands us a methodological warning we should cite approvingly and design around:
  popularity-filtered subgraphs do not just shrink this kind of network, they change
  *who is central* — so MusicAtlas's no-popularity-filter, full-corpus analysis is a
  real design difference, and any sampled analysis we publish must report sensitivity
  to the sampling threshold.

**Kang, I., Mandulak, M. & Szymanski, B. K. (2022). "Analyzing and predicting success of
professional musicians." *Scientific Reports* 12, 21838. DOI 10.1038/s41598-022-25430-9.** `[VERIFIED]`
- Data: Spotify + MusicBrainz + Billboard; a professional-musician subset
  (a secondary source reports 22,517 musicians — `[SECONDARY]`, re-check the paper's
  tables before quoting a size).
- Findings: collaboration counts and career span are the strongest predictors of success
  (followers/popularity, Hot 100 appearance, weighted accuracy up to ~77%); classical
  musicians remain centrally placed in the genre-agnostic network — convergent with South et al.
- *Why it matters:* the main prior **MusicBrainz-based** network study with a predictive
  (not topological) aim. It uses MusicBrainz as one ingredient in a success model; it does
  not release a MusicBrainz graph, does not separate edge types, and does not study
  diameter/connectivity. Good "same source, different question" citation.

**Woodburn, K., Frey, C., Petterson, C. & McCulloh, I. (2026). "Predicting musician
success from early career collaboration structures." *Applied Network Science*.
DOI 10.1007/s41109-026-00823-1.** `[VERIFIED as an accepted/early-access article via
publisher announcement; treat as forthcoming — verify version of record before submission]`
- Data: MusicBrainz + Spotify, large-scale collaboration network.
- Findings: early-career tie formation shows triadic closure, homophily and
  productivity-driven exposure; **weak ties are under-represented** vs. structural models;
  early weak ties / cross-community bridging add predictive signal for long-term
  Spotify followers beyond metadata.
- *Why it matters:* (a) Most recent MusicBrainz network paper; (b) its weak-tie deficit
  is directly relevant — covers are a candidate *source* of exactly the weak,
  cross-community ties that collaboration alone under-supplies. That is a hypothesis
  our paper can state and test. `[INFERENCE]` (c) It proves *Applied Network Science*
  publishes exactly this kind of work (see §4).

**Bush, R. A. M. (2025). "Analysis of a Spotify Collaboration Network for Small-World
Properties." arXiv:2503.09526 [cs.SI].** `[VERIFIED as an arXiv preprint — NOT peer reviewed]`
- Spotify *feature*-collaboration network built from national charts (2013–2022);
  a secondary summary reports 156,326 artists / 300,386 collaborations `[SECONDARY]`.
- Claims scale-free/power-law degree distribution, small-world clustering/diameter,
  Louvain communities aligned with genre/industry.
- *Why it matters:* closest in *question* (features-only, small-world) and a cautionary
  example in *method*: it asserts "scale-free" in the way Broido & Clauset (§2) criticise.
  Cite as recent related preprint, and let our paper be the one that does the statistics properly.

**Budner, P. & Grahl, J. "Collaboration Networks in the Music Industry." arXiv:1611.00377.** `[UNVERIFIED venue/status]`
- Discogs data restricted to albums on the *Rolling Stone* 500 / *1001 Albums* lists;
  bipartite album–collaborator projections; finds main artists and **engineers** most
  important for connectivity; explicitly studies collaborator-group effects on the
  giant component. Cite only after re-checking; useful mainly for the
  "non-obvious professional roles (engineers/session players) hold the graph together"
  motif, which recurs in MusicAtlas (session bassists, producers).

**Peechapat, W. & Puttanapong, N. (2024). "Collaboration and Competition: A Social Network
Analysis of Thailand's Music Industry." *Economies* 12, 45. DOI 10.3390/economies12020045.** `[VERIFIED]`
- 138,868 songs from Thai IP-office records; power-law degree distribution, small-world
  creator network, market-concentration framing. A national, rights-holder network —
  evidence the genre of study is alive outside the US/EU platform data, and a reminder
  that "power law" is still asserted loosely in much of this literature.

### 1.4 Dataset precedent (not a graph paper)

**Bertin-Mahieux, T., Ellis, D. P. W., Whitman, B. & Lamere, P. (2011). "The Million Song
Dataset." *Proc. ISMIR 2011*, 591–596.** `[VERIFIED]`
- 1,000,000 tracks, but only **44,745 unique artists**; audio features/metadata, Echo Nest
  source; 2,201,916 asymmetric *similarity* relations.
- *Why it matters:* the canonical MIR dataset paper and the ISMIR route's template:
  scale claim, creation process, content inventory, possible uses, explicit limitations.
  Note for our dataset paper: MSD's "million" is tracks; MusicAtlas's 1.6M is *artists*
  with evidence-bearing relations — a different and, for network purposes, stronger unit.

### 1.5 Public / grey "six degrees of music" projects — cite as prior *artefacts*, not science

**Lamere, P. (2010, rewritten c. 2013). "Six Degrees of Black Sabbath." Music Hack Day /
Music Machinery blog.** `[VERIFIED from the author's own blog]`
- "Like the Oracle of Bacon but for music": shortest path between any two artists over
  collaboration data (Echo Nest-era). Author-reported v2 database: **≈250,000 artists,
  ≈2.5M artist–artist connections**; tracked longest path found, most frequent path
  artists, most connected artists. Edge rules were loose by our standards — the author's
  own example path uses a *parent–child* relation (George Harrison → Ravi Shankar →
  Norah Jones), and he notes explicitly that "not all connections are created equal."
- *Why it matters:* **This is the direct predecessor of MusicAtlas as a product.**
  The paper must credit it plainly. The honest delta: ~6× the artists, ~9× the participant
  relationships, CC0 sources instead of a defunct commercial API, typed/witnessed edges
  instead of undifferentiated "connections," and no kinship edges.

**Erdős–Bacon–Sabbath (EBS) number / EBS Project (2012), Churchley & O'Connor (Timeblimp).** `[VERIFIED as a public project via project pages]`
- Sabbath number = collaboration distance to a Black Sabbath member (performance,
  production, composition, samples count). A cultural artefact showing the
  Bacon-number framing was ported to music over a decade ago — framing is not novel;
  measurement at corpus scale is.

**"Six Degrees of Kanye West" (hackathon project, Devpost).** `[VERIFIED as a Devpost hackathon entry; no scale/reliability claims verified]`
- Two-artist shortest path over Spotify API collaborators, bidirectional-tree search.
  One line in related work / a footnote; evidence the idea recurs independently at hackathons.

**Oracle of Bacon (Tjaden & Wasson, University of Virginia).** `[VERIFIED]`
- IMDb-based Bacon numbers for arbitrary actor pairs. Contemporary snapshot in
  Hayes, B. (2000), "Graph Theory in Practice: Part I," *American Scientist* 88, 9–13:
  Hollywood graph then 355,848 actors / 170,479 films, fully enumerated — the model of
  "if the whole graph is known, diameter questions are answered, not speculated about."
  That sentence is, in effect, our paper's ambition for music.

---

## 2. Network-science anchors (brief, accurate)

- **Milgram, S. (1967). "The small-world problem." *Psychology Today* 1(1), 61–67** and
  **Travers, J. & Milgram, S. (1969). "An experimental study of the small world problem."
  *Sociometry* 32(4), 425–443.** `[Standard citations — UNVERIFIED in this pass, re-check
  before submission]` Letter-forwarding experiments (Omaha→Boston); completed chains
  averaged ~6 intermediaries — the origin of "six degrees." Honest caveat to include:
  most chains never completed, so the estimate rests on a biased, completed subset.
- **Dodds, P. S., Muhamad, R. & Watts, D. J. (2003). "An experimental study of search in
  global social networks." *Science* 301, 827–829.** `[VERIFIED]` Email replication at
  scale (60k+ participants, 18 targets, 24k chains started, 384 completed); successful
  chains short, but again completion is rare and socially patterned. Use for: short paths
  exist *and* are findable by local search — a distinction our BFS (global knowledge)
  paper should state explicitly.
- **Watts, D. J. & Strogatz, S. H. (1998). "Collective dynamics of 'small-world'
  networks." *Nature* 393, 440–442.** `[VERIFIED]` Ring lattice + small rewiring
  probability p: clustering stays high while characteristic path length collapses —
  the formal sense in which MusicAtlas can be called small-world (high C, low L,
  each vs. an appropriate null), and the mechanism analogy for our paper: locally dense
  credit/membership clusters + a few long-range cover edges as the "rewires." `[INFERENCE]`
- **Barabási, A.-L. & Albert, R. (1999). "Emergence of scaling in random networks."
  *Science* 286, 509–512**; and **Albert, R., Jeong, H. & Barabási, A.-L. (1999).
  "Diameter of the World-Wide Web." *Nature* 401, 130–131.** `[VERIFIED]` Growth +
  preferential attachment → power-law degree distribution; hubs compress diameter.
  Session players / cover factories are the obvious candidate hubs in MusicAtlas —
  but see the next two entries before writing the word "scale-free."
- **Clauset, A., Shalizi, C. R. & Newman, M. E. J. (2009). "Power-law distributions in
  empirical data." *SIAM Review* 51, 661–703.** `[VERIFIED]` The required method:
  MLE exponent + x_min, goodness-of-fit, likelihood-ratio tests vs. log-normal /
  stretched exponential. Eyeballing a log–log plot is not evidence.
- **Broido, A. D. & Clauset, A. (2019). "Scale-free networks are rare." *Nature
  Communications* 10, 1017. DOI 10.1038/s41467-019-08746-5.** `[VERIFIED]` ~927 networks:
  only ~4% show the strongest scale-free evidence; social networks at best weakly
  scale-free; log-normal often fits as well or better. **Positioning instruction:**
  our paper should report the degree distribution *under Broido–Clauset categories*
  and be willing to land on "heavy-tailed, weakly scale-free at best." In 2026 that
  restraint is a credibility signal, not a weakness.
- **Newman, M. E. J. (2003). "The structure and function of complex networks." *SIAM
  Review* 45, 167–256.** `[VERIFIED]` The consolidation review: giant components,
  bipartite projections and their artefacts (one-mode projection of a bipartite
  fact–artist graph manufactures cliques and inflates clustering — directly applicable
  to recording credits, cf. Gleiser & Danon's band cliques), community structure.
- **Erdős number** (Goffman, 1969, *American Mathematical Monthly* `[UNVERIFIED in this
  pass]`; Erdős Number Project, Grossman) and **Bacon number** (1994, Albright College
  students; Oracle of Bacon): cultural framing only — distance-to-a-hub numbers are the
  single-source special case of the pairwise distances MusicAtlas computes for all pairs.
- Optional modern scale anchor: **Leskovec, J. & Horvitz, E. (2008)**, planetary-scale
  IM graph (~240M accounts, mean distance ≈ 6.6) `[SECONDARY]` — if we want one
  "six-ish degrees at hundreds of millions of nodes" comparison point outside music.

---

## 3. The novelty gap — specific, and honest about its limits

### 3.1 What has NOT been done (defensible novelty claims)

1. **Full-corpus connectivity at this scale, from open data.** Prior music graphs are
   either small and curated (1.3k–35k: Gleiser, Park), single-relation (855k cover arcs /
   106k artists: Ortega), chart- or profession-filtered subsets (Kang; Bush), or
   platform-proprietary and non-redistributable (South et al.'s 1.25M Spotify graph —
   the data cannot be re-released, so its diameter claims cannot be independently
   re-run). MusicAtlas is, to our knowledge, the first **million-plus-artist** music
   graph built entirely from CC0 sources (MusicBrainz/Wikidata) with the corpus itself
   published, so component/diameter claims are checkable by third parties. `[INFERENCE — phrase as "to our knowledge" and keep the South et al. comparison explicit]`
2. **Edge-type separation with ablation, in one graph.** No prior work above holds
   credits (performer/featured/producer), covers, cover-references, tributes and
   membership as *separately switchable* layers of a single graph and asks which layer
   carries the connectivity. Ortega has covers without credits; Bush has features
   without covers; Park has credits without covers. The MusicAtlas questions —
   "does the small world survive with covers off? with only strict credits? which
   layer's removal fragments the giant component?" — are unasked in this literature.
3. **An evidence/witness model under the topology.** Every projected edge in MusicAtlas
   traces to a canonical fact with participants, roles and a source. Prior graphs are
   bare adjacency (a path is a list of names; here a path is a list of *citable facts*,
   and weak tiers — cover-*reference* vs. confirmed cover — are distinguished in the
   ontology rather than silently pooled). For a "degrees of separation" claim this is
   the difference between an anecdote and an auditable measurement.
4. **Diameter / periphery / disconnection as the primary object.** The literature
   measures mean distance on a giant component and moves on (Park: mean 6.4, diameter
   23, reported in a table). Nobody has published, for music: effective diameter,
   peripheral-pair identification, a component census, and a *taxonomy of why a pair
   has no path* (absent from corpus / separate component / filter-induced / beyond
   search bound / temporally impossible). The user's two questions — longest chains,
   and which pairs *cannot* connect — are genuinely open.
5. **No popularity pre-filter.** South et al. show popularity thresholding flips
   centrality at ≈47. MusicAtlas ingests popularity as an ordering, not an exclusion,
   and analyses the unfiltered graph — so its connectivity results are about the
   recorded-music corpus, not about a platform's head.
6. **The serving layer as a reproducibility device (systems novelty, modest).**
   A range-addressable static API — independent gzip packs, HTTP 206 byte-range reads,
   integer topology separated from witness/incidence — served from GitHub Pages with
   no database server, such that a browser (or a reviewer) can run bidirectional BFS
   over the full 1.6M-artist graph. We found no prior music-graph paper whose *live
   artefact* lets any reader re-run any claimed path at zero infrastructure cost.
   `[INFERENCE]` Claim this as an engineering/reproducibility contribution, not as a
   new algorithm — BFS and range serving are both standard parts, the composition is the point.

### 3.2 Where MusicAtlas is NOT novel (say so in the paper before a reviewer does)

- **"Music is a small world" is not novel.** Gleiser (2003), Park (2007), Cano (2006)
  and Bush (2025) all report it. Our contribution must be scale + mechanism + periphery,
  never the bare phenomenon.
- **"Six degrees of music" as a product is not novel.** Lamere's Six Degrees of Black
  Sabbath (2010) predates us by ~15 years, with ~250k artists; the Kanye hackathon and
  EBS/Sabbath-number projects show the idea recurs. Credit Lamere in the introduction.
- **Million-scale artist graphs are not novel per se.** South et al. (2020) reached
  1.25M artists. Our scale claim is "largest *open, evidence-bearing, multi-relation*"
  — all three qualifiers, or none.
- **MusicBrainz as a network source is not novel.** Kang et al. (2022) and Woodburn
  et al. (2026) both build MusicBrainz collaboration networks (for prediction).
- **Hub artists / heavy tails are expected.** Any heavy-tailed result must survive
  Clauset-style testing and Broido–Clauset categorisation; a bare power-law claim
  would now read as naïve.
- **Known biases are inherited, not solved:** MusicBrainz/Wikidata coverage skew
  (Western, popular, well-documented artists), bipartite-projection clique artefacts
  on multi-artist recordings, membership edges that do not imply temporal overlap,
  and cover-reference edges that are weaker than confirmed-original covers. The
  dataset paper must list these as limitations with the same prominence as the abstract
  (this is also exactly what the user's exemplar style demands: explicit real-vs-assumed
  separation, limitations section, status-labelled claims).

---

## 4. Venues / publication routes

### 4.0 Style fit — read this first (user's register requirement)

The paper's intended register: **formal paper spine** (abstract+keywords, numbered
sections, precise definitions, worked examples, stress scenario, limitations, explicit
hypothetical-vs-real separation — the "Too Big to Flush" pattern), **status-labelled
claims** (VERIFIED/UNVERIFIED-style labels — the "SalkWorm Technical Annex" pattern,
realised in a journal as: claims table / evidence-status column in the annex, and
careful "we measured / we estimate / we conjecture" verb discipline in the text),
and **essay voice only in framing** (introduction's opening, discussion's closing —
the "Believing Absurdly" pattern), plus a possible **plain-language companion +
technical annex split**.

Venue tolerance, honestly assessed `[INFERENCE, grounded in the venue scopes cited below]`:

| Route | Deadpan-serious about an absurd-sounding result? | Companion + annex split? | Verdict |
|---|---|---|---|
| arXiv preprint | Fully tolerated — it's unrefereed; tone is the author's problem | Yes — companion can be a separate post/page linked from the paper | **Do this first regardless** |
| *Scientific Data* (Data Descriptor) | Partially — the *form* is rigid (Methods / Data Records / Technical Validation), so deadpan must live inside a fixed skeleton; no essay framing | Annex = the descriptor's structured sections + repository docs; plain companion lives outside the article | Tone must be ~90% conventional; framing voice survives only in Background & Summary |
| *PLoS ONE* | Tolerated — soundness-over-significance review (Ortega's cover paper is the precedent) is the most forgiving of an odd-but-rigorous paper | Supplementary files welcome | Good fit for the results paper if NetSci-family routes stall |
| *Applied Network Science* | Tolerated in framing sections; methods/results must be conventional | Supplementary material yes | Good fit; Woodburn et al. precedent |
| *Journal of Complex Networks* | Mostly conventional; a wry opening paragraph is survivable, labelled-claims tables are not standard apparatus | Limited | Conventional tone required in practice |
| NetSci (1-page abstract) | **Best conference fit** — one page + one figure forces compression; a deadpan title/hook is normal in this community | N/A (talk/poster *is* the plain-language version) | Use as the community debut |
| ISMIR | Conventional, but the community is playful about music itself; dataset papers follow the MSD template closely | Late-breaking/demo + companion site is culturally normal at ISMIR | Framing voice in intro only; keep the MSD skeleton |
| NeurIPS Evaluations & Datasets | **Least tolerant** — checklist-driven (Croissant + RAI metadata, datasheet-style documentation); essay voice will read as non-compliance | Companion material is effectively *required*, but as structured metadata, not prose | Fully conventional; treat as a compliance exercise, only if the ML audience is wanted |
| JOSS / JORS (systems note) | JOSS papers are 250–1,000 words of strict summary/need/comparison — no room for voice at all | The *software repo/docs* are the annex | Voice lives in the repo and companion, not the paper |
| WebSci | Conventional ACM style; interdisciplinary audience receptive to a cultural framing paragraph | Companion site normal for web artefacts | Middle tolerance |

**Practical consequence:** publish the *full-register version* (formal spine +
labelled annex + plain-language companion) as the arXiv preprint and project page,
and derive *venue-shaped* conventional versions from it. The register is an asset
for attention and for the companion; it is not worth a desk rejection. No venue
above will accept in-text `VERIFIED/UNVERIFIED` tags verbatim — translate them
into (i) a "Claims and evidence status" table in the annex and (ii) disciplined
modal verbs in the text. `[INFERENCE]`

### 4.1 (a) Dataset paper

1. **arXiv** — primary `cs.SI` (Social and Information Networks), cross-list
   `physics.soc-ph` (Physics and Society); `cs.SD`/`cs.IR` optional for the MIR angle.
   Immediate, free, citable; the version of record for the full register. `[VERIFIED categories]`
2. ***Scientific Data* — Data Descriptor** `[VERIFIED scope]`: describes new open
   datasets "without reporting whether datasets support hypotheses"; required anatomy
   is Methods / Data Records / Technical Validation; data must be in a community
   repository, FAIR, openly shared; not judged on perceived impact. **This is the
   natural home of the MusicAtlas corpus paper** — but note the consequence: the
   diameter results do *not* belong in this article; it describes and validates the
   dataset. Needs: a DOI-minted repository deposit (Zenodo/Dataverse) of the corpus
   snapshot, not only GitHub Pages.
3. **NeurIPS Evaluations & Datasets Track (renamed from Datasets & Benchmarks for
   2026)** `[VERIFIED from the 2026 CfP/FAQ]`: dataset submissions must include a
   Croissant metadata file **with Responsible-AI metadata** (limitations, biases,
   intended use), dataset+code in final form by the main-track deadline, hosted on
   Dataverse/Kaggle/Hugging Face/OpenML or an equivalent durable host, public by
   camera-ready. Fit is real but the framing must be evaluative ("what claims does
   this dataset support") and fully conventional in tone. Only pursue if an ML
   audience is a goal; it is the highest-effort route per unit of music-community reach.
4. **ISMIR (dataset / evaluation / reproducibility topic area)** `[VERIFIED — ISMIR
   2024 CfP lists "Evaluation, datasets, and reproducibility" and "metadata, tags,
   linked data, and semantic web" as topics]`: the MSD precedent lives here; the
   audience actually works with MusicBrainz. Best *community* fit for the dataset
   paper; expect the MSD skeleton (creation, content, uses, limitations).

### 4.2 (b) Network-science results paper

1. ***Applied Network Science* (Springer, open access)** `[VERIFIED scope]`: explicitly
   welcomes network structure/topology, community detection, centrality, resilience,
   multilayer networks, and "organisational and collaboration networks"; Woodburn et al.
   (2026) is an in-venue precedent for MusicBrainz collaboration networks. **First-choice
   journal for the diameter/ablation results.**
2. ***Journal of Complex Networks* (OUP)** — South et al. (2020) precedent; conventional
   tone; good if the eccentricity/diameter methodology is the strongest part.
3. **NetSci** `[VERIFIED — NetSci 2027 call]`: one-page abstract + one mandatory figure,
   non-archival, topics explicitly include Cultural/Historical Network Analysis,
   Network Data Collection, Resilience, Multilayer and Temporal Networks. Ideal
   low-cost debut and feedback route; does not preclude journal submission.
4. ***PLoS ONE*** — Ortega (2021) precedent; soundness-based review; tolerant register;
   a safe, respectable home if the results are solid but the network-science venues
   judge the contribution incremental.
5. **WebSci (ACM Web Science)** `[UNVERIFIED in this pass — check current CfP]`:
   plausible if the paper leans into the web artefact (a public, zero-server graph
   API on the web) + cultural-network framing; weaker fit for pure topology.
6. **EPJ Data Science / *Scientific Reports*** `[INFERENCE]` — Kang et al. published
   in *Scientific Reports*; both are plausible big-tent fallbacks for a data-heavy
   results paper.

### 4.3 (c) Systems note (the static range-addressable serving layer)

1. **JOSS (*Journal of Open Source Software*)** `[VERIFIED requirements]`: software
   must be OSI-licensed, publicly browsable, with an obvious research application;
   **the paper must not focus on new research results**; paper is short
   (250–1,000 words: summary, statement of need, comparison); editors now look for
   ≥6 months of public development history and demonstrated research impact.
   Fit: the MusicAtlas *tooling* (builder/CLI/static-API client) could qualify;
   the website alone risks the "web-based tools are often out of scope unless built
   around a core library" rule — frame the submission around the core library/CLI.
2. **JORS (*Journal of Open Research Software*) / *SoftwareX*** `[UNVERIFIED in this
   pass — check scopes]`: the usual alternatives if JOSS's scope screen fails.
3. **arXiv `cs.SI` + `cs.DB`/`cs.PF` cross-list** for the systems write-up as a
   technical annex to the main preprint — realistically where the serving-layer
   note will be read; a dedicated systems venue (WWW/WebSci demo, ISMIR
   late-breaking/demo) is a better audience than a software journal if the goal
   is users rather than a citation. `[INFERENCE]`

### 4.4 Recommended sequence `[INFERENCE]`

1. arXiv preprint (full register, labelled annex, companion page) — establishes priority.
2. Dataset paper → *Scientific Data* Data Descriptor (with Zenodo deposit), or ISMIR
   if community feedback is preferred over the descriptor's prestige.
3. Results paper → NetSci abstract (debut) → *Applied Network Science* (journal version).
4. Systems note → JOSS only if the CLI/library framing is honest; otherwise fold
   into the arXiv annex and an ISMIR demo.

---

## 5. Suggested Related Work section — structure, with sentence mapping

Proposed §2, five paragraphs + a closing gap paragraph. Each row is one sentence
(or sentence pair) in the draft, in order.

| # | Sentence (draft gist) | Citation(s) it carries |
|---|---|---|
| 1 | "Short paths between distant people were first measured, not theorised, in letter-forwarding experiments whose completed chains averaged about six steps — on a small, biased subset of chains." | Milgram 1967; Travers & Milgram 1969 |
| 2 | "A global email replication confirmed that short chains exist and are findable by local search, while completion remains rare and patterned." | Dodds, Muhamad & Watts 2003 |
| 3 | "Watts & Strogatz gave such networks a mechanism — high clustering with collapsed path length under a few long-range rewires — and Barabási & Albert gave hubs a mechanism, preferential attachment." | Watts & Strogatz 1998; Barabási & Albert 1999 |
| 4 | "We therefore treat 'scale-free' as a hypothesis to be tested, not a label: under modern tests most empirical networks, and social networks in particular, are at best weakly scale-free." | Clauset, Shalizi & Newman 2009; Broido & Clauset 2019 |
| 5 | "Distance-to-a-hub numbers (Erdős, Bacon) made pairwise graph distance a cultural object; the Oracle of Bacon showed that with a complete graph the questions become enumerable rather than speculative." | Goffman 1969 `[re-check]`; Hayes 2000; Oracle of Bacon |
| 6 | "That cultural object was ported to music as a game — the Sabbath number and Lamere's Six Degrees of Black Sabbath, ≈250k artists over undifferentiated collaboration links — without a published corpus or typed edges." | EBS Project 2012; Lamere 2010 |
| 7 | "The scientific literature on music networks begins with small, era-bound slices: 1,275 jazz musicians, whose communities track place and segregation as much as sound." | Gleiser & Danon 2003 |
| 8 | "At 35k artists, AllMusic collaborations already show a giant component (89%) with mean distance 6.4 — so a short mean path, alone, is not a finding at any scale." | Park et al. 2007 |
| 9 | "What the edge *means* changes the topology: collaboratively built similarity networks look scale-free where expert-curated ones look exponential." | Cano et al. 2006 |
| 10 | "Covers alone form a sparse, genre-local directed network of 106k artists in which genre affinity, then language, predicts an edge — covers mostly reinforce scenes rather than bridge them." | Ortega 2021 |
| 11 | "The only prior million-artist music graph, from Spotify, is proprietary and unreleasable; its central result is a warning — popularity filtering flips who is central (classical→rap at threshold ≈47)." | South, Roughan & Mitchell 2020 |
| 12 | "Recent MusicBrainz network studies use the graph to *predict* success, finding collaboration counts, career span, and early weak/bridging ties predictive — but release no graph and separate no edge types." | Kang et al. 2022; Woodburn et al. 2026 |
| 13 | "Feature-only Spotify networks continue to be reported as small-world and 'scale-free' in preprint form, without Clauset-style testing." | Bush 2025 (preprint) |
| 14 | "Dataset practice in MIR was set by the Million Song Dataset: a million *tracks* (44,745 artists), released with creation process, inventory and limitations — the template our corpus description follows." | Bertin-Mahieux et al. 2011 |
| 15 | **Gap sentence:** "No prior work combines, in one published CC0 corpus: million-artist scale; typed, witness-bearing edges separating credits, covers, cover-references, tributes and membership; layer ablation of connectivity; and a periphery/disconnection analysis (effective diameter, peripheral pairs, and a taxonomy of pairs with no path)." | — (our contribution; every clause is anchored to a row above) |
| 16 | **Systems sentence (if the serving layer is in this paper, else annex only):** "Nor has a music graph of this size previously been served as a range-addressable static API on commodity static hosting, making every reported path re-runnable by any reader in a browser." | — `[INFERENCE — keep the "to our knowledge" hedge]` |

**Drafting note (style):** Related Work is *not* framing — per the user's synthesis,
the essay voice stays out of this section. Deadpan is permitted exactly once, if at
all: sentence 6's "as a game" is enough. The status labels live in the annex's
claims table, where rows 1–16 map to VERIFIED / ESTIMATED / CONJECTURED as the
analysis (Agents 1 & 3) supplies numbers.

---

## 6. Verification log & open checks

- Verified in this pass from publisher/arXiv/journal sources: Gleiser & Danon 2003;
  Cano et al. 2006; Park et al. 2007 (incl. Table I numbers); Ortega 2021;
  South et al. 2020 (incl. 1,250,065 / 4,393,615 and the ≈47 transition); Kang et al.
  2022; Bertin-Mahieux et al. 2011; Watts & Strogatz 1998; Barabási & Albert 1999;
  Clauset et al. 2009; Broido & Clauset 2019; Dodds et al. 2003; Lamere's Six Degrees
  of Black Sabbath (author's blog, incl. ≈250k/2.5M v2 figures); NeurIPS 2026 E&D
  CfP/FAQ (Croissant + RAI requirements); *Scientific Data* aims & scope; JOSS
  submission/review criteria; NetSci 2027 call; *Applied Network Science* aims & scope;
  ISMIR 2024 CfP topic list.
- Flagged for re-check before submission: Milgram 1967 / Travers & Milgram 1969
  bibliographic details; Goffman 1969; Kang et al.'s exact network size (secondary
  source only); Budner & Grahl status; Woodburn et al. version of record (2026,
  early access at time of writing); WebSci and JORS/SoftwareX current scopes/CfPs;
  Leskovec & Horvitz 2008 figures (secondary only here).
- Deliberately not claimed: any MusicAtlas diameter/component numbers (Agents 1 & 3
  own those); any "first/largest" phrasing without the §3.2 qualifiers.
