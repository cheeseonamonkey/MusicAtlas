# MusicAtlas Paper — Merged Research Brief

Merged 2026-11-28 from three independent research memos (no memo saw the others):
- `research-agent1-graph.md` — graph / network-science analysis design
- `research-agent2-literature.md` — prior art, novelty, venues
- `research-agent3-methodology.md` — methodology, disconnection taxonomy, outline

Status labels: MEASURED (in repo/README) · SAMPLED (ad-hoc live exploration) ·
BOUNDED (proved interval) · PREDICTED (stated pre-run, with falsification condition) ·
UNTESTED (named, not run). No PREDICTED value may appear in results prose.

## The claim that survives all three memos

MusicAtlas is a 1,595,768-artist, 7,744,208-fact, 22,789,513-participant-relationship
evidence graph (MusicBrainz/Wikidata, CC0) whose edges arise *only* from recording/
performance credits, covers, cover-references, tributes, and memberships — no genre,
label, or playlist shortcuts. The paper is NOT "music is a small world" (known since
2003–2007) and NOT "the first million-artist graph" (South et al. 2020, Spotify,
1.25M artists). The defensible claims are:

1. **Scale + mechanism + periphery together:** connectivity at this scale, attributed
   by layer ablation to locally clustered credit edges vs. long-range cover edges,
   with the periphery and diameter characterised rather than anecdotal.
2. **Modes of disconnection:** a six-mode taxonomy of why a pair has no chain —
   A absent from graph (763,673 profile-only entities; 77,484 assertions lacking both
   endpoints in-graph), B separate component, C policy/strict-induced,
   D distance > the product's 12-link bound (UI censoring, not data),
   E search/access-layer false negatives (Yo-Yo Ma, "Weird Al" Yankovic),
   F temporally/semantically impossible (only 24.7% of 665,920 memberships are dated,
   so most membership paths are temporally *unknown*, three-valued logic).
   Most graphs can only say "no path found"; this one can usually say which "no".
3. **Checkability:** first million-plus-artist music graph from entirely CC0 sources
   *with the corpus published* — South et al.'s Spotify graph cannot be redistributed.
   Every named chain is citable facts; the weak tier (cover-reference, explicitly not
   a claim of original authorship) is distinguished, not flattened.

## Agreements (all three, independently)

- Status-label every empirical claim; diameter is reported as BOUNDED unless the
  bounds close — never typeset a sampled/experienced diameter as the diameter.
- Category ablation is the central experiment: full / strict-only / no-covers /
  no-cover-reference / credits-only, each against an equal-edge-count random-removal
  control. Falsification condition stated in advance: if strict-only barely changes
  connectivity, the covers-as-wormholes thesis dies.
- Sampling must be stratified (degree / popularity decile, community), never
  UI-recruited pairs alone; UI "no chain" is never data for "disconnected"
  (Mode E + the 12-link cap are access-layer).
- Publish the analysed topology snapshot (versioned, checksummed, archival DOI),
  policy definitions as data (`relations.json` at the analysed commit), analysis
  code + seeds, and evidence packs for every named chain. No reader should need
  the ~18 h rebuild to check a claim.
- Computation is workstation-scale: CSR integer topology ~160–320 MB in RAM,
  compiled code; component census in minutes, sampled distances (≥100k pairs) in
  hours, diameter bounds via BFS sweeps / iFUB-style pruning. All-pairs is out
  (2.55×10¹² pairs) and is never proposed.
- Voice: 'Too Big to Flush' spine, SalkWorm status discipline, 'Believing Absurdly'
  register confined to Introduction/Conclusion. Caveat from Agent 2: no journal
  accepts literal VERIFIED/UNVERIFIED tags in text — in journal versions the
  labelling becomes a claims/evidence-status table in the annex plus disciplined
  modal verbs. The full register lives on arXiv.

## Tensions / conflicts to resolve with data (not rhetoric)

1. **Diameter expectation vs. prior art.** Agent 1 PREDICTS true diameter 8–12,
   D90 ≈ 5–6. Park et al. 2007 (AllMusic collaboration, n=34,724) measured mean
   distance 6.4 and diameter **23**. A much larger graph having a *smaller*
   diameter is plausible (more edge types, cover wormholes, denser credits) but
   it is the claim a reviewer will attack first. The bounded-diameter analysis
   is therefore load-bearing, not decorative.
2. **Are covers wormholes or local?** Ortega 2021 (SecondHandSongs, 106,095
   artists, 855,650 cover arcs): genre affinity, then language, predicts a cover
   edge — covers are *mostly genre-local*. Our bridging anecdotes (Vitamin String
   Quartet, Therion) are, under Ortega, the exception. Resolution is empirical:
   what share of *between-community shortest paths* is cover-mediated, and does
   removing cover hubs stretch between-community distances disproportionately?
   Both can be true: most cover edges local, a small cover-factory class bridging.
3. **Scale-free language.** Broido & Clauset 2019: only ~4% of ~927 real networks
   are strongly scale-free. Any degree-distribution claim must use Clauset-style
   fitting and accept "weakly scale-free at best" if that is what fits.
   Bush 2025 (Spotify features, arXiv preprint) is the cautionary example of
   claiming small-world/scale-free without that testing.
4. **Clustering artefact.** A k-participant fact projected as a clique
   manufactures triangles (one event, not k(k−1)/2 ties). Clustering must be
   reported raw *and* fact-aware; the gap, if large, is itself a methodological
   result about prior music-graph work (Cano et al. 2006: edge semantics
   determine claimed topology).

## Prior art that must be cited (verified by Agent 2 unless flagged)

- Gleiser & Danon 2003 — jazz collaboration, 1,275 musicians, mean distance 2.79.
- Cano et al. 2006 — artist similarity networks; edge semantics → topology claims.
- Park et al. 2007 — AllMusic collaboration, n=34,724, GCC 89%, mean dist 6.4, diameter 23. *The reviewer's first comparison.*
- Ortega 2021 — cover-song network, 106,095 artists; covers mostly genre-local.
- South, Roughan & Mitchell 2020 — Spotify, 1,250,065 artists, 4,393,615 edges; popularity filtering causes a centrality critical transition (~47) — supports our unfiltered design as a difference.
- Kang, Mandulak & Szymanski 2022 — Spotify+MusicBrainz; no graph released, no edge-type separation (network size from secondary source — flagged).
- Woodburn et al. 2026 — MusicBrainz+Spotify; weak ties under-represented (verify version of record).
- Bertin-Mahieux et al. 2011 (ISMIR) — Million Song Dataset: 1M tracks, 44,745 artists; the dataset-paper template.
- Grey artefacts to credit: Lamere, Six Degrees of Black Sabbath (2010, ~250k artists, loose edges); Erdős–Bacon–Sabbath (2012); Oracle of Bacon.
- Anchors: Watts & Strogatz 1998; Barabási & Albert 1999; Clauset–Shalizi–Newman 2009; Broido & Clauset 2019; Dodds–Muhamad–Watts 2003. Milgram/Travers–Milgram bibliographic details flagged UNVERIFIED in this pass.

## What must be MEASURED before any results sentence is written

All UNTESTED at brief time, in dependency order (Agent 1's ranking):
1. Projection audit — distinct projected edges vs. 22.79M participant relationships, multiplicity, hyperedge projection rule. *Everything depends on this.*
2. Component census (G_full) — GCC share decides whether "never failed" is a graph property or a sampling artefact.
3. Degree distribution + Clauset tail fit.
4. Stratified sampled path distribution (≥100k pairs, uniform + degree/community-stratified).
5. Diameter bounds + periphery hunt (≥1,000 stratified BFS sources, leaf over-sampling; iFUB if tractable).
6. Clustering, raw vs. fact-aware.
7. Null-model small-world test (configuration model is load-bearing; ER is a straw-man baseline only).
8. Ablation suite (see Agreements).
9. Hub taxonomy + bridge pricing (relation-decomposed degree, sampled betweenness, bridge score, community entropy — classes named post hoc from the data, not hand-labelled).
10. Targeted-removal fragility curves on a fixed pre-registered pair panel (the joint stress scenario: "Strict, Silent, and Beheaded" — strict on + covers/tributes off + top cover hubs removed).

Inputs needed: bulk topology export with per-edge witness type (the bulk graph is a
release asset, not in git); artist–fact incidence for #6; artist type/era/area for
stratification with missingness reported; author-supplied hardware/wall-time for the
~18 h build and for analysis runs.

## Venue sequence (Agent 2)

arXiv first (cs.SI, cross-list physics.soc-ph; full register tolerated) →
dataset paper: *Scientific Data* Data Descriptor (needs a FAIR repository deposit,
e.g. Zenodo — Pages alone is not enough) or ISMIR (best community fit) →
NetSci (one-page abstract + one figure; best conference fit for the register) →
results journal: *Applied Network Science* first choice, *J. Complex Networks* /
*PLoS ONE* fallbacks → JOSS only if the software framing is honest (it forbids
focusing on new research results).

## Title candidates

1. *No Path Found Is Not One Thing: Connectivity and Modes of Disconnection in the MusicAtlas Corpus* (Agent 3; strongest differentiator)
2. *Homage as a Wormhole: How Covers and Featured Credits Collapse the Diameter of Recorded Music* (Agent 3; mechanism claim — only usable if the ablation supports it)
3. *Six Degrees of Everything: Small-World Connectivity in a 1.6-Million-Artist Evidence Graph…* (Agent 3; most accessible, weakest novelty signal)

## Author decision, 2026-11-28 — citations and emphasis

Formal citations, but only a few. The paper's weight is deep analysis of the
MusicAtlas database itself (the ten analyses below), not a literature survey.
Related work shrinks to the load-bearing set only:

- Park et al. 2007 — the reviewer's first comparison (mean distance 6.4, diameter 23, n=34,724)
- South, Roughan & Mitchell 2020 — the scale competitor (1.25M Spotify artists, unpublishable corpus)
- Ortega 2021 — cover network; covers mostly genre-local (the tension our ablation must resolve)
- Watts & Strogatz 1998 — the small-world criteria we test against
- Clauset–Shalizi–Newman 2009 + Broido & Clauset 2019 — degree-distribution discipline
- Gleiser & Danon 2003 and/or Cano et al. 2006 — at most one or two lines of lineage / edge-semantics caution

Everything else from Agent 2's memo (Lamere, Kang, Woodburn, Million Song Dataset,
grey artefacts, venue detail) is background for us, not paper content, unless a
specific sentence needs it. Agent 2's full memo stays in the folder as the reserve.

## Open decisions for the author

- Which title / which claim leads (disconnection taxonomy vs. wormhole mechanism — the ablation results may decide).
- Whether the diameter analysis runs on the author's big box or elsewhere, and when the bulk topology snapshot can be published with a DOI.
- arXiv-only first, or hold for a *Scientific Data* descriptor in parallel?
