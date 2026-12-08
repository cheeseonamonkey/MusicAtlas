# MusicAtlas research record

The working research behind MusicAtlas: graph analysis, geometry validation,
code reviews, the lexicon and grounding corpora, the Lucero compiler programme,
dataset surveys, and the paper track. Documents and small JSON only — the large
data files (word harvests, corpus JSONL, embedding matrices) live outside the
repo.

## Sections

### [person-genre/](person-genre/)
The PERSON × GENRE hypothesis and its six tests — does resemblance decompose
as people × genre? Start with that folder's README for the current verdict.

### geometry/
- [GEOMETRY-VALIDATION.md](geometry/GEOMETRY-VALIDATION.md) — the reference validation of the exact W² profile geometry: compressed top-128 truncated rows are faithful (RV 0.863); spectral is a negative control (RV 0.183).
- [EIGENVECTOR-PROFILE-CHECK.md](geometry/EIGENVECTOR-PROFILE-CHECK.md) — the shipped eigenvector profile fails the same battery at width 96 (RV 0.451 vs truncated rows 0.833).
- [DENSE-FIX-CHECK.md](geometry/DENSE-FIX-CHECK.md) — every dense fix fails too (best U·λ 0.675); the deficit is structural, so the sparse route is necessary.
- [EMBEDDINGS-TRAINING-NOTES.md](geometry/EMBEDDINGS-TRAINING-NOTES.md) — the spectral-space measurement study (area coverage, blend tests, hubness); largely superseded by the profile-space rerun, kept for the record.
- [SPARSE-MIGRATION-DESIGN.md](geometry/SPARSE-MIGRATION-DESIGN.md) — the design for publishing the validated sparse geometry (payload, exact neighbour extraction, hybrid client algebra); implemented on main 2026-12-07.

### reviews/
- [REVIEW.md](reviews/REVIEW.md) — first full code review of the pipeline and client (findings B1–B11, H1–H7).
- [BUGHUNT.md](reviews/BUGHUNT.md) — the bug-hunt companion to the first review.
- [REVIEW2-EMBEDDINGS.md](reviews/REVIEW2-EMBEDDINGS.md) — second-round review of the embeddings script and workflow (E1–E13).
- [REVIEW2-PIPELINE.md](reviews/REVIEW2-PIPELINE.md) — second-round review of the data pipeline (P1–P10; silent participant loss, partial-build publishing).
- [REVIEW2-CLIENT.md](reviews/REVIEW2-CLIENT.md) — second-round review of the web client (C1–C11) with fix-completeness verdicts.
- [REFACTOR.md](reviews/REFACTOR.md) — 15 composition-first refactor proposals, ≈ −206 net LOC, ordered by value per risk.
- [FIXES.md](reviews/FIXES.md) — the designs for the 12 fixes merged in PR #2.
- [STATE-OF-PLAY-2026-12-07.md](reviews/STATE-OF-PLAY-2026-12-07.md) — the consolidation review: verified ledger, contradictions catalogue, prioritised queue as of 2026-12-07.

### lexicon/
- [LEXICON-DESIGN.md](lexicon/LEXICON-DESIGN.md) — the one-ontology concept lexicon design: areas defined by exemplar samples, membership measured never stored, relation kinds by traversal class.
- [genres.json](lexicon/genres.json) — 119 genre concepts in 15 families: descriptors, 471 exemplars, contrasts, alt-labels, subgenre links.
- [exemplars-mbid.json](lexicon/exemplars-mbid.json) — snapshot-verified MBIDs for 470 of 471 exemplars (Rodgers and Hammerstein has no MusicBrainz artist entity).
- [QUANTITY-LEXICON.md](lexicon/QUANTITY-LEXICON.md) — the 242-phrase verbal-quantifier lexicon for dosage language, with literature anchors and documented exclusions.
- [quantity-lexicon.json](lexicon/quantity-lexicon.json) — the machine-readable quantity lexicon (v2.0: magnitudes, elongation rule, postposed forms, spelling aliases).

### grounding/
- [GEOMETRY-FIT.md](grounding/GEOMETRY-FIT.md) — direct coordinate and contrastive word→music pilot on real published artist profiles; held-out comparison and differentiation diagnostics.
- [WORDS.md](grounding/WORDS.md) — the word harvest: 10,258,016 phrase→anchor records (665,311 phrases) across CC0/CC BY/research-fenced sources, with the attribution-share weighting scheme. (Data file not in repo.)
- [EXPANSIONS.md](grounding/EXPANSIONS.md) — real SPLADE teacher expansions for 743 grounded phrases; differentiation confirmed (gospel vs church music cosine 0.315). (Data file not in repo.)
- [WORDNET.md](grounding/WORDNET.md) — WordNet differentiation for 5,436 phrases: polysemy protect list (584 hard-core tokens), first-sense hazards (18.1% of phrases have a non-first music sense). (Data file not in repo.)

### lucero/
- [LUCERO-SFT-GUIDE.md](lucero/LUCERO-SFT-GUIDE.md) — the initial training/SFT guide for the Lucero semantic compiler: Campaign 1 (compilation, magnitude, paraphrase, vocabulary compression), Session 1 step-by-step.
- [CORPUS-README.md](lucero/CORPUS-README.md) — the Lucero corpus v1 format: move sequences {base, moves:[{target, alpha}]}, grounding records, the unified-space formalism.
- [SPLITS.md](lucero/SPLITS.md) — corpus holdout discipline: blues+country families, artist identities, and template families held out entire (verified 0 leaks).

### datasets/
- [DATASETS-GENRE.md](datasets/DATASETS-GENRE.md) — survey of 10 genre data sources with licensing verdicts (Discogs CC0 is the only large fully-free spine; MusicBrainz labels are NC-SA).
- [DATASETS-MOOD.md](datasets/DATASETS-MOOD.md) — survey of 9 mood data sources (AcousticBrainz high-level CC0 dump is the winner; GEMS is the vocabulary-design gold).
- [DATASETS-KAGGLE-HF.md](datasets/DATASETS-KAGGLE-HF.md) — Kaggle/Hugging Face sweep: nothing beats the chosen stack; platform license labels were accurate in only 3 substantive cases.

### paper/
- [No Path Found Is Not One Thing](paper/CHAINS.md) — chains and network science manuscript.
- [Musical Arithmetic: Points, Areas, and the People in Between](paper/ARITHMETIC.md) — unified arithmetic manuscript: geometry, resemblance, grounding, language and visualisation.
- [MERGED-BRIEF.md](paper/MERGED-BRIEF.md) — the merged paper brief: defensible claims, six modes of disconnection, venue sequence.
- [PAPER-TRAINING-ADVICE.md](paper/PAPER-TRAINING-ADVICE.md) — how the paper's measured facts shape model training (two-graphs doctrine, geometry weights, holdout structure); §3 partly superseded by Tests 1–6 and layer separation.
- [research-agent1-graph.md](paper/research-agent1-graph.md) — paper research: the graph-science literature and where this corpus sits in it.
- [research-agent2-literature.md](paper/research-agent2-literature.md) — paper research: related work and citation context.
- [research-agent3-methodology.md](paper/research-agent3-methodology.md) — paper research: methodology and measurement design.

## Root documents
- [MusicAtlas-Context-Dump.md](MusicAtlas-Context-Dump.md) — the full project context dump: architecture, quantitative analysis, verified chains, marketing, embeddings, and the design-discussion outcomes (§1–16).
- [CHAINS.md](CHAINS.md) — the verified artist chains (Taylor Swift → Slayer in 2, BTS → The Wiggles in 3, …) with the no-path hunt results.
- [INTENSIFIER-AND-ACTIONS-NOTES.md](INTENSIFIER-AND-ACTIONS-NOTES.md) — verification notes: Actions quota does not block the embeddings run; the intensifier magnitudes' ordering is verified against Bass, Cascio & O'Connor (1974), exact decimals unrecovered.
