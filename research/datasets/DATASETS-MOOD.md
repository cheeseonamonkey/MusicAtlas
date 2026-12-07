# Mood / Emotion Datasets for the MusicAtlas Concept Lexicon — Survey

Surveyed 2026-12-06. Ranking criterion, in order: **(1) MBID joinability** (MusicAtlas is keyed by
MusicBrainz IDs; a dataset that cannot be joined to recording/artist MBIDs can only donate
*vocabulary*, not per-entity data), **(2) license cleanliness** (the atlas core is CC0; NC or
share-alike contamination is a real cost), **(3) vocabulary richness** (number and quality of
mood/emotion terms usable as lexicon concepts).

## Ranking at a glance

| # | Dataset | Level | Join key | MBID join | License | Mood vocab |
|---|---------|-------|----------|-----------|---------|-----------|
| 1 | AcousticBrainz high-level | track | **recording MBID (native)** | ★★★★★ direct | **CC0** | ~7 mood probs + 5 MIREX clusters + 4 genre models (~35 terms) |
| 2 | MusicBrainz genres + folksonomy tags | artist / release-group / recording | **MBID (native)** | ★★★★★ direct | genre *list* CC0; tag *assignments* CC BY-NC-SA 3.0 | ~10³ curated genres; unbounded free tags incl. mood terms |
| 3 | MTG-Jamendo (mood/theme subset) | track (+ artist names) | Jamendo track ID | ★☆☆☆☆ fuzzy title/artist only | metadata **CC BY-NC-SA 4.0**; audio per-track CC | **56 curated mood/theme terms**, 18,486 tracks |
| 4 | Million Song Dataset + Last.fm tags | track + artist | MSD/Echo Nest ID; **artist MBID in core metadata** | ★★★☆☆ artist-level direct, track-level fuzzy | research-use only, no open license | >500k raw tags; 500 cleaned (MSD500) |
| 5 | Emotify (GEMS) | track (excerpts) | none (title/artist strings) | ★☆☆☆☆ fuzzy only | no formal license; citation requested | 9 categories / 45 GEMS terms — small but *designed* for music |
| 6 | AudioSet "Music mood" branch | 10-s clips | YouTube video ID | ☆☆☆☆☆ none practical | CC BY 4.0 | 7 terms only |
| 7 | DEAM (incl. EmoMusic) | track | internal song ID 1–2058 | ★☆☆☆☆ fuzzy only | **CC BY-NC** | none — continuous valence/arousal only |
| 8 | PMEmo | track | internal ID; title/artist in `songs_info.csv` | ★☆☆☆☆ fuzzy only | **no license stated** | none — valence/arousal + quadrants only |
| 9 | Spotify audio-features Kaggle dumps | track + artist | Spotify ID | ★★☆☆☆ indirect (via ISRC / MB URL relations, partial) | **unlicensed API scrape** (Spotify ToS) | none — valence/energy scalars; some dumps add genre strings |

---

## 1. AcousticBrainz (high-level data) — the only native fit

- **Contents.** Essentia high-level classifier outputs per recording, computed centrally from
  crowdsourced low-level submissions. Mood-relevant classifiers (probability + predicted class
  each): `mood_happy`, `mood_sad`, `mood_aggressive`, `mood_relaxed`, `mood_party`,
  `mood_acoustic`, `mood_electronic`, and `moods_mirex` (5 MIREX mood clusters — see below).
  Adjacent, lexicon-useful: `danceability`, `voice_instrumental`, `timbre` (bright/dark),
  `tonal_atonal`, and four genre models — `genre_dortmund` (9 classes), `genre_electronic`
  (5), `genre_rosamerica` (8), `genre_tzanetakis` (10).
- **Vocabulary.** Small as *terms* (~35 labels total), but the `moods_mirex` classes carry the
  MIREX 2007 mood taxonomy's descriptor sets, which are genuinely rich lexicon material:
  Cluster 1 *passionate, rousing, confident, boisterous, rowdy*; Cluster 2 *rollicking,
  cheerful, fun, sweet, amiable*; Cluster 3 *literate, poignant, wistful, bittersweet,
  autumnal, brooding*; Cluster 4 *humorous, silly, campy, quirky, whimsical, witty, wry*;
  Cluster 5 *aggressive, fiery, intense, volatile, visceral*.
- **Join key.** **MusicBrainz recording MBID — native.** This is the only surveyed dataset that
  joins to MusicAtlas with a key lookup instead of fuzzy matching. Artist-level mood profiles
  can be aggregated from an artist's recordings.
- **Size / access.** Frozen June 2022 dump from `data.metabrainz.org`: high-level JSON in 30
  `.tar.zst` parts, ≈39 GB compressed (one JSON per MBID per submission). A read-only API
  (`acousticbrainz.org/api/v1/<mbid>/high-level`) is still live. Corpus scale: ~7.5M unique
  recording MBIDs across the full AcousticBrainz corpus (secondary-source figure); the
  high-level subset is smaller.
- **License.** **CC0** — all AcousticBrainz data, explicitly. Perfect fit for the atlas.
- **Caveats.** (a) Project discontinued Feb 2022; nothing post-freeze exists. (b) The mood
  classifiers are ageing SVMs trained on small labelled sets — probabilities are *noisy
  signals*, fine for seeding direction vectors / weak artist-level aggregates, not ground
  truth per track. (c) Many MBIDs have multiple submissions with differing values — needs an
  aggregation rule. (d) Coverage is biased toward what users submitted (Western/pop skew,
  long tail thin). (e) MBID merges/redirects since 2022 need resolving against current MB.

## 2. MusicBrainz itself — genres and folksonomy tags

- **Contents.** Two layers. (i) The curated **genre list**: genre entities with names, aliases
  and their own MBIDs (order of ~10³ genres; the list is community-grown and still expanding).
  (ii) **Folksonomy tags** with up/down vote counts on artists, release groups, releases and
  recordings — genres are implemented as privileged tags, and the free-tag layer also carries
  genuine mood terms (`sad`, `melancholic`, `dark`, `happy`, `aggressive`, …) alongside noise.
- **Join key.** Native MBID at artist, release-group and recording level — trivially joins,
  since MusicAtlas is built from this database.
- **Size / access.** Full DB snapshots twice weekly from data.metabrainz.org; API via
  `inc=tags` / `inc=genres`. Tag coverage is large but very uneven (popular artists heavily
  tagged, long tail bare).
- **License — read carefully.** MusicBrainz **core data is CC0**, and the genre *entities*
  (the vocabulary list itself) sit in core data. But **tags — hence all genre/tag
  *assignments* to entities — are supplementary data under CC BY-NC-SA 3.0**. So: the genre
  vocabulary can be harvested cleanly; per-artist genre/tag assignments carry NC-SA terms.
- **Caveats.** Tags are uncurated folksonomy: misspellings, jokes, personal tags, and heavy
  popularity bias. Mood terms are a minority of tag volume and need frequency/vote filtering.
  Genre assignments skew to release-group level rather than artist level.

## 3. MTG-Jamendo — best mood vocabulary, worst join and license

- **Contents.** 55,525 tracks with 195 uploader-supplied tags (87 genre, 40 instrument,
  56 mood/theme) from Jamendo, cleaned and split by MTG (UPF). The mood/theme subset
  (`autotagging_moodtheme.tsv`) has **18,486 tracks**. Track-level; artist names/IDs are
  Jamendo-internal, with artist/title/album strings in `raw.meta.tsv`.
- **Vocabulary — the richest curated mood set in this survey (56 terms).** Sample:
  *happy, sad, melancholic, emotional, relaxing, calm, energetic, upbeat, uplifting, positive,
  dark, deep, dream, epic, dramatic, drama, romantic, love, sexy, fun, funny, groovy, party,
  meditative, slow, soft, melodic, inspiring, motivational, adventure, action, ballad, film,
  movie, trailer, documentary, background, soundscape, space, nature, summer, christmas,
  children, sport, travel, retro, commercial, corporate, advertising, heavy, game.*
  Note the mix: true moods, themes, and *usage contexts* (advertising, trailer, background) —
  the context terms are actually valuable for a directions lexicon ("music for X" concepts).
- **Join key.** Jamendo track ID only. **No MBIDs, no ISRCs.** Joining to MusicAtlas means
  fuzzy artist+title matching against Jamendo's indie catalogue — expect low coverage; most
  Jamendo artists are obscure and many are absent from or ambiguous in MusicBrainz.
- **Size / access.** Metadata TSVs in the GitHub repo (MTG/mtg-jamendo-dataset); audio/melspecs
  via the repo's download script from MTG mirrors (mood/theme audio alone is 152 GB — not
  needed for lexicon use). A Hugging Face repack (`rkstgr/mtg-jamendo`) exists but claims
  Apache-2.0, which contradicts the upstream license — **do not trust downstream license
  labels; treat that repack's provenance as unreliable**.
- **License.** Metadata **CC BY-NC-SA 4.0** (stated in the repo); the underlying audio is
  per-track Creative Commons. ⚠️ **Active-enforcement flag:** Jamendo is currently litigating
  (Jamendo v. Suno, filed 2026) and its complaints expressly assert the NC restriction against
  AI/ML training uses of this dataset. Using the *tag vocabulary* (a word list) is a different
  exposure from training on the annotations, but any use should be a deliberate decision, not
  a default.
- **Caveats.** Uploader self-tagging (marketing-flavoured, inconsistent); tags filtered to
  ≥50-artist terms, so the long tail of mood language is already cut; Jamendo catalogue skews
  to production/library music — hence the corporate/advertising flavour.

## 4. Million Song Dataset + Last.fm tag dataset — scale, artist-MBID bridge

- **Contents.** MSD core: Echo Nest features/metadata for 1M tracks (2000s-era catalogue).
  The companion Last.fm dataset adds user tags with 0–100 scores per track for ~943k tracks,
  plus track similarity. Tags exist at track level; artist-level aggregation is standard.
- **Vocabulary.** >500k distinct raw tag strings (noisy: sentences, fandom, junk). The
  research-standard cleanups are the usable form: the MSD 50-tag set used by musicnn
  (*rock, pop, …, beautiful, chillout, mellow, chill, party, sexy, catchy, sad, happy, …*)
  and **MSD500** — a manually cleaned 500-tag version with tag categories. As a *source of
  mood words people actually use*, the raw tail is unmatched; as a controlled vocabulary it
  needs the cleanup layer.
- **Join key.** MSD/Echo Nest track IDs natively. **Bridge to MusicBrainz: MSD core metadata
  carries `artist_mbid` for artists**, so artist-level mood/tag profiles join to MusicAtlas
  artists directly. Recording-level MBIDs are *not* in MSD — track-level joining requires
  artist+title fuzzy matching (with MSD's known metadata error rate) — so treat this as an
  **artist-level** source.
- **Size / access.** MSD core ~280 GB HDF5 (10k-track subset ~2 GB); Last.fm tag DBs a few GB;
  from Columbia LabROSA (millionsongdataset.com). Still downloadable.
- **License.** None of it is openly licensed: MSD is "free for research purposes" under its
  terms of use; the Last.fm tag data derives from Last.fm's API/ToS. No CC license. Fine for
  internal research/vocabulary mining; not clean for redistribution inside a CC0 product.
- **Caveats.** Data is from ~2011: catalogue, tags and taste are dated. Last.fm tag scores
  are popularity-confounded. Known duplicate/mismatched tracks in MSD. Echo Nest is defunct —
  the IDs are stable but orphaned.

## 5. Emotify — tiny, but the vocabulary is *designed* for music emotion

- **Contents.** 400 one-minute excerpts (rock, classical, pop, electronic), annotated via a
  crowdsourcing game with **induced** emotion labels on the GEMS scale (Geneva Emotional
  Music Scales): each excerpt gets counts over 9 categories. Track-level excerpts, identified
  by title/artist strings.
- **Vocabulary.** GEMS: 9 categories — *amazement, solemnity, tenderness, nostalgia,
  calmness, power, joyful activation, tension, sadness* — expanding to **45 emotion terms**
  in the full GEMS scale (e.g. wonder, transcendence, thrills, peacefulness, tenderness…).
  This is the only vocabulary in the survey built specifically for emotions *evoked by
  music* rather than generic affect — high value per term for lexicon concept design,
  negligible value as per-entity data (400 excerpts).
- **Join key.** None — fuzzy title/artist matching only, against commercial recordings.
- **Size / access.** Direct download from Utrecht University (projects.science.uu.nl):
  annotations 393 KB, audio 363 MB.
- **License.** No formal license stated; the data-usage agreement asks only for citation of
  Aljanaki, Wiering & Veltkamp (2015). Research use by custom; redistribution terms unclear.
- **Caveats.** Induced ≠ perceived emotion (it measures what listeners *felt*); only 400
  excerpts; game-based annotation demographics skew.

## 6. AudioSet ontology — "Music mood" branch

- **Contents.** Google's AudioSet ontology (632 classes) has a `Music mood` node with exactly
  **7 classes**: *Happy music, Funny music, Sad music, Tender music, Exciting music, Angry
  music, Scary music* (~13.7k labelled 10-s YouTube clips across them). The wider Music branch
  also offers role/context classes useful to a directions lexicon (*Background music, Dance
  music, Lullaby, Wedding music, Christmas music, Soundtrack music, Theme music*).
- **Join key.** YouTube video IDs — no MBID/ISRC, and clip-to-recording matching is
  impractical. **Ontology-only value**: take the class names/definitions, not the data.
- **License.** Ontology and labels **CC BY 4.0** — clean. (The underlying YouTube audio is
  not distributed.)
- **Caveats.** Seven mood terms is a skeleton, not a vocabulary; clip labels are single-label
  and noisy. Useful as a canonical top-level mood node set to hang richer vocabularies under.

## 7. DEAM / EmoMusic — dimensions, not words

- **Contents.** DEAM: 1,802 songs/excerpts (from FMA, Jamendo, MedleyDB) with continuous
  valence & arousal annotations (per-second at 2 Hz plus whole-song means/SDs), MTurk/lab
  annotated. EmoMusic (744 songs, FMA-sourced) is its MediaEval-2013 predecessor with the
  same VA scheme; DEAM subsumes that lineage.
- **Vocabulary.** **None** — two continuous axes only. Value to the lexicon is *calibration*:
  anchoring what "high valence / high arousal" means against human ratings, not terms.
- **Join key.** Internal song IDs (1–2058); source-catalogue IDs and title/artist metadata
  allow partial fuzzy matching (the FMA-derived portion can chain FMA ID → … → MBID only
  unreliably). No MBID/ISRC provided.
- **Size / access.** Direct download from University of Geneva (cvml.unige.ch); Kaggle
  mirrors exist (same license).
- **License.** **CC BY-NC** (per the DEAM manual's terms of use) — non-commercial only.
- **Caveats.** 45-second excerpts (except 58 full songs); annotation instability in the first
  15 s is documented; Western pop skew; small N. The official host has had availability
  problems — mirrors circulate without checksums, so provenance of any given copy is shaky.

## 8. PMEmo — dimensions, no license, no keys

- **Contents.** 794 (mostly Chinese and Western chart) pop songs with static + continuous
  valence/arousal annotations and simultaneous electrodermal (EDA) signals from listeners;
  chorus excerpts and pre-extracted features included.
- **Vocabulary.** None — VA values convertible to four quadrant labels.
- **Join key.** Internal numeric IDs; `songs_info.csv` gives title/artist strings only.
  The songs are commercial hits, so fuzzy matching to MBIDs would mostly *work* — but see
  license.
- **Size / access.** Google Drive / Baidu Pan links from the project page (Zhejiang
  University); sample code on GitHub (HuiZhangDB/PMEmo).
- **License.** **No license stated anywhere found.** Treat as all-rights-reserved: usable as
  a research citation, not as ingestible data.
- **Caveats.** Small; annotation is lab-based (small subject pool); distribution channels
  (Baidu/Drive folders) are fragile and versioned informally (2018 vs 2019 editions differ).

## 9. Spotify audio-features dumps (Kaggle et al.) — recommend against

- **Contents.** Scrapes of the (now-deprecated) Spotify Web API audio-features endpoint:
  per-track `valence`, `energy`, `danceability`, `acousticness`, etc. The canonical one is
  Yamac Eren Ay's *Spotify Dataset 1921–2020* (~587k tracks + a 1M-artist file that does
  carry artist genre strings); others range 114k–1.2M rows, some adding 125 genre labels.
- **Vocabulary.** None for mood — `valence`/`energy` are opaque proprietary scalars. The
  artist-genre strings are the only lexicon-adjacent content, and MusicBrainz genres (§2)
  cover that need natively and cleanly.
- **Join key.** Spotify track/artist IDs. Joining to MBIDs is indirect: via ISRC (MusicBrainz
  stores ISRCs on recordings) — but the main dumps **omit ISRCs** — or via MusicBrainz's
  Spotify URL relationships (partial coverage, mostly release-level). Expect substantial
  unmatched residue and some wrong matches.
- **License — the disqualifier.** These are redistributions of Spotify API data in breach of
  Spotify's developer terms; Kaggle "license" labels on them (variously missing, "GPL 2.0",
  or Kaggle-default) are asserted by uploaders who do not own the data. Spotify cut off the
  audio-features endpoint for new apps in Nov 2024, so the dumps are also frozen. **Do not
  build a CC0/CC-BY atlas on this.** At most, an internal sanity reference.
- **Caveats.** Valence/energy are undocumented model outputs (definitions drifted over the
  API's life); dumps disagree with each other; duplicates and bad rows are common.

---

## Also noted (not ranked)

- **MagnaTagATune** — 25,863 clips, 188 tags (includes *happy, sad, calm, ambient…*), clip
  IDs keyed to Magnatune tracks; research-use distribution. A reasonable extra tag-vocabulary
  source, but no MBID path and dated.
- **MUSAV** (MTG, 2022) — 2,092 tracks with *relative* valence/arousal annotations for
  validating audio models; small, dimensional only.
- **AcousticBrainz Genre Task datasets** (AllMusic/Discogs/Last.fm/Tagtraum ground truths on
  AcousticBrainz recordings) — genre (not mood) annotations that *are* MBID-keyed, but the
  AllMusic/Discogs ground truths are access-restricted and non-commercial-research-only.
  Worth remembering if genre ground truth on MBIDs is ever needed.

## Bottom line for the lexicon

1. **Per-entity mood data: AcousticBrainz, full stop.** It is the only source that is
   simultaneously MBID-native and CC0. Use its mood probabilities as weak per-recording
   signals and aggregate to artist level; use the MIREX cluster descriptor sets as lexicon
   concept definitions.
2. **Vocabulary design: borrow terms, not data, from the NC sources.** MTG-Jamendo's 56
   mood/theme terms and GEMS' 45 terms are the two best concept lists; a word list itself is
   the low-exposure way to use them, but the Jamendo NC terms (and its current litigation
   posture) mean even that should be a conscious decision. MusicBrainz's own genre list is
   CC0 as vocabulary — harvest it freely; its tag *assignments* are NC-SA.
3. **Artist-level enrichment: MSD/Last.fm via `artist_mbid`** is the one workable bridge for
   folk mood language at scale — research-side only, keep it out of the shipped CC0 data.
4. **Avoid** Spotify dumps entirely for anything shipped, and treat DEAM/PMEmo as calibration
   references for the valence/arousal axes rather than lexicon sources.
