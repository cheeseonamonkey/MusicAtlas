# Genre / Tag Datasets for the MusicAtlas Concept Lexicon — Survey

*Compiled 2026-12-06. Purpose: find genre/tag data that can feed the concept lexicon
behind the arithmetic directions (genre first, mood/instrument/theme as bonus facets).
Top criterion: **joinability to MusicBrainz IDs (MBIDs)**, then license, then
vocabulary structure. MusicAtlas itself is CC0, so any source whose license is
NonCommercial is a contamination risk if its data (or close derivatives) ships.*

## Ranking at a glance

| # | Source | Level | Vocab / structure | Join key to MB | License (exact) | Verdict |
|---|--------|-------|-------------------|----------------|-----------------|---------|
| 1 | AcousticBrainz Genre Dataset | recording | 4 taxonomies, hierarchical, multi-label; subgenres in the hundreds per source (265–745) | **Recording MBID, native** | CC BY-NC-SA 4.0; AllMusic subset research-only | Best join + structure; license is the drag |
| 2 | Discogs monthly dumps | release → artist (aggregated) | 15 genres + several hundred styles (~470–600, varies by dump), 2-level | Via MB↔Discogs URL rels (CC0 core data) | **CC0** (dumps) | Best license; join is one hop, needs aggregation |
| 3 | MusicBrainz genres & tags | artist / release-group / recording / release | ~2,200 genre entities, flat list (+ aliases); tags = open folksonomy | **Native — it is MusicBrainz** | Genre *entity list* CC0; genre/tag *associations* **CC BY-NC-SA 3.0** | Split verdict: vocabulary free, assignments NC |
| 4 | Wikidata (P136 genre) | artist (mostly) | Genre items, shallow subclass (P279) graph | **P434 MusicBrainz artist ID on the item**; genre items carry P8052 (MB genre ID) | **CC0** | Clean but sparse / notability-biased |
| 5 | FMA (Free Music Archive) | track (+ artist roll-up) | 161 genres, true hierarchy, 16 roots | None — name matching only (16,341 artists) | Metadata CC BY 4.0 (code MIT); audio per-track CC | Small, clean hierarchy donor |
| 6 | MTG-Jamendo | track | 195 tags in 3 facets: 87 genre / 40 instrument / 56 mood-theme (in the autotagging splits) | None — Jamendo IDs only | Metadata CC BY-NC-SA 4.0; audio per-track CC | Only open mood/instrument facet set; no MB join |
| 7 | MSD + tagtraum + MSD Last.fm dataset | track | tagtraum: ~21 top labels (AllMusic-derived) + extended style sets; Last.fm: 522,366 raw folksonomy tags | MSD track ID → MSD metadata carries `artist_mbid` for most artists; no recording MBID | tagtraum: **research-only, strictly non-commercial**; MSD itself research-use (Echo Nest terms, defunct) | Huge but license-dead and join is lossy |
| 8 | EveryNoise (Spotify genre space) | artist (inside Spotify) | ~6,000 micro-genres, flat + similarity map | None published | **None — no download, no license** | Vocabulary inspiration only; site frozen since Spotify ended the project |
| 9 | AllMusic / Xperi (TiVo) direct | artist / album / track | 21 genres, hundreds of styles, plus Moods & Themes taxonomies | Their own IDs; MB crosswalk exists in Wikidata (P1728 etc.) | **Commercial license only, no public download** | The taxonomy everyone else copies; unreachable directly |
| 10 | GTZAN | track (30 s clips) | 10 flat labels | None | Unclear / informal | **Reject** — documented faults (see below) |

---

## 1. AcousticBrainz Genre Dataset (MTG, UPF) — best structure × join

- **Contents:** Hierarchical, multi-label genre annotations for **>2,086,000 recordings**
  in total, from four sources, each with its own taxonomy:
  *AllMusic* (editorial, release-level propagated to recordings), *Discogs* (editorial/
  enthusiast, release-level propagated), *Last.fm* (crowd tags, taxonomy inferred),
  *Tagtraum* (crowd tags, taxonomy inferred). Every recording has ≥1 genre; subgenres
  often present. Dev/validation sets on Zenodo; test sets withheld (anonymized MBIDs).
- **Join key:** **MusicBrainz recording MBID — native.** The annotations were built on
  AcousticBrainz, which is keyed by recording MBID throughout. This is the only large
  genre dataset that joins to MusicAtlas with zero matching loss.
- **Size:** Four train/validation subsets (one per source); per-source vocabularies run
  to hundreds of subgenres (265–745 depending on source, per the ISMIR 2019 paper).
- **License:** The derived genre metadata is **CC BY-NC-SA 4.0**, *except* the AllMusic
  extract, which is **non-commercial scientific research only** (and must cite AllMusic).
  The underlying AcousticBrainz audio features are CC0, but the genre labels are not.
- **Access:** https://mtg.github.io/acousticbrainz-genre-dataset/ → Zenodo downloads.
- **Caveats:** (a) NC-SA license — fine for internal research/training-data experiments,
  contaminating if shipped inside a CC0 product. (b) AllMusic and Discogs subsets are
  release-level labels propagated to every track on the release — album-genre ≠ track-genre
  for outlier tracks. (c) The four taxonomies disagree with each other by design; that
  disagreement is itself useful signal for a *learned differential* (same recording,
  four opinions). (d) Frozen — AcousticBrainz stopped accepting submissions in 2022.

## 2. Discogs monthly dumps — best license, one-hop join

- **Contents:** Every release/master carries 1+ of **15 broad genres** (Rock, Electronic,
  Jazz, …) and optionally finer **styles** (Deep House, Free Jazz, NWOBHM, …) — several
  hundred styles (~470–600; the exact count drifts as the community adds styles).
  Two clean levels: genre → style. Coverage is enormous (tens of millions of releases)
  and skews deep into electronic, jazz, and physical-media catalogues.
- **Level:** Release/master only — **never artist or track directly**. Artist genres are
  an aggregation over the artist's discography (weight by release count; the aggregation
  is well-trodden — e.g. the Netzschleuder `discogs_genre` bipartite networks).
- **Join key:** Discogs artist/release IDs → MusicBrainz via MusicBrainz's own
  `discogs` URL relationships, which live in MB **core data (CC0)**. One hop, high
  precision where the link exists; coverage of the link is good for notable artists,
  thinner in the long tail. Wikidata also carries Discogs artist ID (P1953) + MBID (P434)
  as a CC0 crosswalk backup.
- **Size:** Monthly XML dumps at data.discogs.com (~12 GB total gzipped; releases file
  ~10 GB). Kaggle mirrors of the dumps exist, and small derived genre/style list
  extractions circulate (e.g. the `discogs-dataset-genres-styles` npm/GitHub project,
  which re-releases the extracted lists under CC0) — handy if you only need the
  vocabulary, but verify any mirror against the official dump.
- **License:** **CC0** — "This data is made available under the CC0 No Rights Reserved
  license" (Discogs developer docs, monthly dumps). The *API* has separate terms of
  use; the dumps are the clean route. This is the only large genre source whose license
  is fully compatible with MusicAtlas's CC0 posture.
- **Caveats:** Community-edited, so style assignments are uneven (huge for electronic,
  patchy for classical/folk traditions); styles are a flat second level, not a deep
  hierarchy; genre is mandatory-ish on releases but style is optional; aggregation to
  artist level smears one-off side projects into an artist's profile (weighting and
  thresholds needed).

## 3. MusicBrainz's own genres & tags — native, but license-split

- **Contents:** Since 2018, MusicBrainz presents a curated subset of its folksonomy tags
  as **genres**. Genres are now first-class entities: **≈2,200 genre entities**
  (`/ws/2/genre/all` reports a genre-count of ~2,202), each with MBID, name, aliases,
  disambiguation. The genre *entity list* (names/aliases) is part of **core data**.
  Separately, the full tag folksonomy (any string, with vote counts) attaches to
  artists, release groups, releases, recordings, works, labels.
- **Level:** Genre associations exist at artist, release-group, release, and recording
  level (whichever the tagger chose); artist-level coverage is the most useful for
  direction seed sets.
- **Join key:** Native MBIDs — trivially perfect.
- **License — the split that matters:**
  - Core data (incl. the genre entity list itself): **CC0**.
  - Supplementary data — explicitly including **tags, and therefore genre associations**
    (genres are tags behind the scenes): **CC BY-NC-SA 3.0**. MetaBrainz's own blog post
    announcing genres calls this out verbatim. The associations ship in
    `mbdump-derived.tar.bz2`, *not* in the CC0 core dump.
  - So: you may take the 2,200-genre vocabulary under CC0 today; you may **not** ship
    the per-artist genre assignments (or derivatives that leak them) without accepting
    NC-SA or buying a MetaBrainz commercial license.
- **Access:** Full DB dumps (derived dump for tags), or the WS API (`inc=genres`).
- **Caveats:** Flat list — no official hierarchy (hierarchy would have to be inferred
  from co-occurrence or borrowed from FMA/Discogs/Wikidata subclass links). Coverage is
  vote-driven and Western-pop-skewed (MetaBrainz itself flags the non-Western gap).
  Tag folksonomy beyond the genre list is noisy (misspellings, jokes, "seen live").

## 4. Wikidata genre statements — CC0 and MBID-keyed, but sparse

- **Contents:** Artists (and works/albums) carry **genre (P136)** statements pointing to
  genre items. Genre items themselves form a loose taxonomy via subclass-of (P279)
  and carry crosswalks: **MusicBrainz genre ID (P8052)**, Discogs genre/style IDs
  (P9218/P9219), AllMusic genre/style ID (P9185), Every Noise at Once ID (P9881),
  Rate Your Music genre ID (P9173).
- **Join key:** Artist items carry **MusicBrainz artist ID (P434)** directly — a native,
  exact MBID join for every artist Wikidata knows. Genre items join to the MusicBrainz
  genre list via P8052.
- **Size / coverage:** The weak point. Wikidata only covers *notable* artists (broadly,
  those with Wikipedia presence) — tens of thousands of artists with P136, against
  MusicAtlas's 1.6M. Genre statements per artist are few (typically 1–4) and
  infobox-driven.
- **License:** **CC0** (all of Wikidata). Access via SPARQL endpoint or JSON dumps.
- **Caveats:** Notability bias is severe and correlates with exactly the popularity
  axis we already have; statements are unweighted and occasionally wrong/contested;
  P279 genre hierarchy is shallow and inconsistent. Best used as (a) a CC0 crosswalk
  hub between taxonomies and (b) seed exemplars for head genres — not as coverage.

## 5. FMA — Free Music Archive dataset — the clean little hierarchy

- **Contents:** 106,574 tracks / 16,341 artists / 14,854 albums (2017 dump), each track
  annotated by its own artist with multiple genres from a **hierarchical taxonomy of
  161 genres with 16 roots** (`genres.csv` gives id, parent, top-level for every genre).
  Plus free-form tags and per-artist metadata.
- **Join key:** **None.** FMA's own integer IDs only. Joining to MBIDs means
  artist-name + album/track-title matching against 16k artists — feasible, imperfect,
  and only worth it for the head.
- **License:** All metadata and features produced by the FMA team are **CC BY 4.0**
  (code MIT); the audio tracks carry their individual CC licenses. CC BY is
  shipping-compatible with attribution.
- **Access:** `fma_metadata.zip` (342 MB) from the GitHub project (mdeff/fma) / Zenodo.
- **Caveats:** Frozen in 2017; artist-self-annotation is honest but idiosyncratic;
  coverage is indie/CC-culture-skewed. Its real value to the lexicon is the **hierarchy
  itself**: 161 genres with clean parent links, CC BY, ready to graft structure onto
  the flat MusicBrainz/Discogs vocabularies.

## 6. MTG-Jamendo — the mood/instrument facet source

- **Contents:** 55,000+ full tracks from Jamendo, uploader-tagged, cleaned into
  **195 tags across three facets**: genre (95 tags raw; 87 in the autotagging splits),
  instrument (41/40), mood/theme (59/56). Per-tag track/artist stats published.
  This is the dataset already earmarked in the Lucero plan as a *vocabulary curation
  reference* (its 195 tags), not necessarily an ingestion source.
- **Level:** Track-level (artist roll-ups derivable; the splits are artist-disjoint).
- **Join key:** **None** — Jamendo track/artist/album IDs only. No MBIDs; name matching
  against a 55k-track indie catalogue would have poor yield.
- **License:** Metadata **CC BY-NC-SA 4.0** (per the GitHub repo; note some mirrors —
  e.g. a Hugging Face re-upload — claim Apache-2.0 for their packaging, which does not
  override the upstream metadata license; treat as NC-SA). Audio is per-track CC.
- **Access:** GitHub (MTG/mtg-jamendo-dataset); metadata TSVs are small; audio is
  ~500 GB and not needed for lexicon work.
- **Caveats:** Flat facets, no hierarchy; uploader tags are marketing-flavoured
  (Jamendo is a licensing catalogue — "corporate", "advertising" style mood tags);
  catalogue skews to production/library music. Unique value: it is the only openly
  downloadable dataset here with **mood/theme and instrument facets** alongside genre —
  exactly the "even farther than genres" families the lexicon wants.

## 7. Million Song Dataset + tagtraum + MSD Last.fm dataset — big, old, license-dead

- **Contents:**
  - *MSD core* (1M tracks, 44,745 artists, Echo Nest features/metadata) includes per-artist
    `artist_terms` (Echo Nest genre-ish terms, weighted) and `artist_mbtags` — a ~2009
    snapshot of MusicBrainz artist tags with counts. Frozen in 2011.
  - *tagtraum genre annotations*: song-level genre ground truths for MSD subsets —
    CD1 133,676 / CD2 280,831 / CD2C (unambiguous) 191,401 tracks — built by majority
    vote over Last.fm tags, Top-MAGD (AllMusic-derived, ~21 top-level labels, with an
    extended style-level variant) and the beaTunes genre dataset; taxonomies derived
    from tag co-occurrence. Labels deliberately allow ambiguity (multi-label in CD1/CD2).
  - *MSD Last.fm dataset*: 943,347 MSD tracks matched to Last.fm; 505,216 with ≥1 tag;
    **522,366 unique tags; 8,598,630 track–tag pairs** — raw folksonomy, extreme long
    tail (median tag used twice), needs aggressive cleaning/clustering before use.
- **Join key:** Everything keys to MSD track IDs. MSD metadata carries **`artist_mbid`**
  for most artists, so an artist-level join to MusicAtlas is possible; there is **no
  recording-MBID** key, so track-level joins to MusicBrainz recordings are not.
- **License:** tagtraum FAQ, verbatim: **"Research only, strictly non-commercial."**
  MSD itself is distributed for research use under (now-defunct) Echo Nest terms.
  Effectively unusable for anything that ships.
- **Caveats:** 2011-era popularity skew; Echo Nest terms are editorially opaque;
  Last.fm folksonomy contains the usual junk. Historical value mainly: Top-MAGD shows
  what an AllMusic-derived label set looks like, and the co-occurrence→taxonomy method
  is a reusable *technique* even though the data can't ship.

## 8. EveryNoise (Spotify's genre space) — vocabulary mirage

- **Contents:** Glenn McDonald's map of Spotify's artist-genre assignments: **~6,000
  micro-genres** ("deep turkish pop", "kawaii future bass", "tolkien metal", …) with a
  similarity layout and per-genre exemplar artists/playlists. By far the richest
  *vocabulary* of genre phrases in natural use, including the regional/scene compounds
  ("belgian new wave", "tucson indie") that users actually type.
- **Join key:** None published. Assignments live inside Spotify (artist IDs); no bulk
  export exists. Genre *items* are crosswalked from Wikidata (P9881) for a subset.
- **License:** **None.** No download, no license grant; the site is a web artefact.
  The project effectively froze when McDonald left Spotify (late 2023); the map no
  longer tracks new genres.
- **Verdict:** Use as a *phrasebook* — evidence for which genre phrases exist and how
  they compound — not as data. Anything copied wholesale would be unlicensed.

## 9. AllMusic / Xperi direct — the source taxonomy, paywalled

- **Contents:** The editorial taxonomy behind half the datasets above: **21 genres**,
  several hundred **styles** (time/region-specific subcategories), plus separate
  **Moods** and **Themes** taxonomies — the richest curated concept system in music,
  at artist, album, and song level.
- **Access/license:** Data is Xperi's (formerly TiVo/Rovi) commercial product, licensed
  to licensees; AllMusic's own FAQ routes all data questions to Xperi. **No public
  download at any price tier visible to us.** Reachable only in derivative, restricted
  forms: the AcousticBrainz AllMusic subset (research-only) and MSD's Top-MAGD
  (research-only). Do not scrape AllMusic pages for the taxonomy — that's exactly the
  use their licensing exists to prevent.

## 10. GTZAN — reject, and keep the citation for why

- **Contents:** 1,000 30-second clips, 100 per genre × 10 flat genres
  (blues, classical, country, disco, hip-hop, jazz, metal, pop, reggae, rock), 2001-era.
- **Faults (Sturm 2012/2013, "An Analysis of the GTZAN Music Genre Dataset" and
  arXiv:1306.1461):** 50 exact replicas (one clip appears in two classes), 22 further
  excerpts from the same recordings, 13 versions of the same music, **44 conspicuous
  and 64 contentious mislabelings**, heavy artist repetition (35 of 100 "reggae" clips
  are Bob Marley; the 100 blues clips come from ~9 artists), and distortions — one
  excerpt is 80% digital garbage. Sturm showed the faults do *not* affect all systems
  equally, so even benchmark comparisons on it are unreliable.
- **Join key:** None (no IDs; Sturm's later work identified most excerpts by hand).
  **License:** never formally stated. **Verdict:** of no use to the lexicon even as a
  label list — 10 coarse labels, all already in every other source.

---

## Bottom line for the lexicon build

1. **Spine (shippable, CC0):** Discogs dumps for genre/style *assignments* (aggregated
   release→artist, joined via MB's CC0 Discogs URL relationships) + the MusicBrainz
   genre *entity list* (~2,200 names/aliases, CC0) as the canonical vocabulary +
   Wikidata as the CC0 crosswalk hub (P434/P8052/P9218/P9185/P9881) and head-genre
   exemplar source.
2. **Structure graft:** FMA's 161-genre hierarchy (CC BY 4.0) to give the flat
   vocabularies parents; Discogs's two levels align naturally underneath it.
3. **Research-only gold (don't ship):** the AcousticBrainz Genre Dataset is the best
   *training/validation* material in existence for this — native recording MBIDs, four
   disagreeing taxonomies, >2M recordings — but CC BY-NC-SA 4.0 (AllMusic subset:
   research-only) means anything memorized-and-republished from it is a license
   problem. Use it to *evaluate* differentials learned from CC0 sources, and keep the
   boundary explicit.
4. **Facet vocabulary:** MTG-Jamendo's 195-tag list (genre/instrument/mood-theme) as
   the curation reference for the non-genre families — as already planned — under the
   same NC caution if its assignments (not just its tag names) are ever ingested.
5. **Avoid:** tagtraum/MSD genre data and AllMusic scrapes (license), EveryNoise
   bulk copying (no license), GTZAN (faults).
