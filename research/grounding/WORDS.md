# Grounding Words — harvest for semantic grounding

`words.jsonl` (this directory): **10,258,016 phrase→anchor association records**,
**665,311 distinct phrases** (lowercased). Every record carries its own
`source`, `license`, and `fence` — there is no silent mixing. Fence totals:
**ship 891,740 · research 9,116,417 · reference 249,859**.

Schema per record: `{phrase, anchor_type: 'artist'|'track'|'area'|'none',
anchor, weight?, source, license, fence}` plus source-specific extras
(`assoc` = source-native association strength where one exists; `via`,
`track`, `track_mbid`, `components` on track-derived records — see weighting).

## The widened net (design principle)

**The graph decides who is connected; grounding only needs an anchor.**
A track needs no atlas relationship — no cover fact, no edge — to contribute
grounding words. Per-recording sources (AcousticBrainz descriptors, Last.fm
track tags) were therefore harvested for recordings whose *artist* is an
atlas artist, and re-anchored to the artist's point with `anchor_type:
'artist'`, `via: 'track'`, and the track title/MBID recorded. Atlas artists'
full discographies are in scope, not just the tracks appearing in atlas
facts. The two caption corpora are the exception: neither carries a usable
artist key (MusicCaps has YouTube IDs only; Song Describer's artist IDs are
Jamendo-internal), so those records stay `anchor_type: 'track'` and join to
artists later if a key is ever resolved.

## Weighting of track-derived records

For records anchored to an artist via one of their tracks:

```
w = attribution_share × popularity_factor × sampling_factor
```

- **attribution_share** — the artist's share of the track's authorship.
  Solo = 1.0 (undiluted: a solo track's words are the artist's own, arguably
  *more* indicative than a shared track's). Co-headliners split equally
  unless role data says otherwise; where a featured-artist boundary is known
  (MusicBrainz join phrases, "feat." splits in Last.fm track keys) the main
  artists share 0.75 and the featured share 0.25. The discount lives on
  *shared* tracks, not on tracks per se — the ~0.30 zone emerges for typical
  shared tracks instead of being imposed.
- **popularity_factor** — the track's popularity *relative to the same
  artist's other tracks*: share of the artist's total, sqrt-damped,
  normalised so the artist's most popular track ≈ 1.0. A signature song
  lands near the top; a deep cut near zero. Where a source gives no
  popularity signal, `pop_factor = 0.5` and the record is marked
  `popularity: 'unknown'`.
- **sampling_factor ≈ 0.85** — a mild constant reflecting that one track is
  one sample of a whole catalogue. It is *not* a distrust discount.

Every track-derived record stores `weight` **and** its
`components: {attribution_share, pop_factor, sampling_factor, popularity}`
so the scheme stays auditable and can be re-weighted without re-harvesting.

Two aggregation-time rules (not applied here — this file is the raw
harvest):

- **Saturation cap.** Per-artist total track-derived weight will be capped
  at aggregation time (saturating accumulation, like the fuzzy-channel
  doctrine), so a 200-track catalogue cannot swamp direct artist-level
  words.
- **The constants are priors, not constants.** 0.85, the 0.75/0.25 split and
  the 0.5 unknown-popularity default will be calibrated against the
  measured distribution of artist-level association strengths before
  training.

## Per source

| Source | Records | Distinct phrases | Anchor | License | Fence |
|---|---|---|---|---|---|
| pieca111/music-artists-popularity (Kaggle) — Last.fm artist tags | 6,192,053 | 391,488 | artist (MBID) | Last.fm ToS (data inherited) | research |
| pieca111/music-artists-popularity (Kaggle) — MusicBrainz artist tags | 305,588 | 36,092 | artist (MBID) | CC BY-NC-SA 3.0 | research |
| Lastfm-VADS (Acervans, HF) — Last.fm track tags, re-anchored via track | 1,986,645 | 119,167 | artist (MBID) | none stated on HF; Last.fm ToS | research |
| Lastfm-VADS (Acervans, HF) — Last.fm artist tags | 632,131 | 40,492 | artist (MBID) | none stated on HF; Last.fm ToS | research |
| AcousticBrainz high-level, sample dump — descriptors re-anchored via track | 823,956 | 38 | artist (MBID) | CC0 | ship |
| MusicBrainz folksonomy tag vocabulary (names only) | 247,495 | 247,495 | none | names: vocabulary use; assignments CC BY-NC-SA 3.0 (not harvested) | reference |
| MusicCaps (google/MusicCaps via HF) — aspect phrases + captions | 64,422 | 18,740 | track (YouTube ID) | CC BY-SA 4.0 | ship |
| MusicBrainz genre entities | 2,228 | 2,228 | area (genre MBID) | CC0 | ship |
| EveryNoise micro-genre phrases (via Wikidata P9881) | 2,122 | 2,121 | none | none (phrasebook/design reference) | reference |
| Song Describer Dataset (upstream Zenodo 10.5281/zenodo.10072001) | 1,106 | 1,106 | track (SDD track_id) | MIT | ship |
| MTG-Jamendo autotagging vocabulary (genre 94 / instrument 41 / mood-theme 59) | 194 | 194 | none | CC BY-NC-SA 4.0 | reference |
| GEMS-45 emotion terms (Zentner, Grandjean & Scherer 2008) | 48 | 48 | area (`gems:<factor>`) | no formal license; citation requested | reference |
| AcousticBrainz MIREX cluster descriptors | 28 | 28 | area (`mirex-cluster-1..5`) | CC0 | ship |

### Notes per source

- **pieca111/music-artists-popularity** (Kaggle CLI; the file covers
  1,466,083 artists keyed by MBID). The richest word→artist anchor source.
  The Kaggle platform license label is wrong: the MusicBrainz half inherits
  CC BY-NC-SA 3.0 and the Last.fm half is Last.fm-ToS data — both halves are
  fenced `research` regardless. The folk vocabulary is gloriously noisy:
  top phrases include `seen live`, `under 2000 listeners`, `all` — personal
  and meta tags are part of the harvest; training-side filtering (e.g. a
  minimum number of distinct artists per phrase) is expected downstream.
  No per-tag counts exist in this source, so records carry no `weight`.
- **Lastfm-VADS** (raw `item_tags.json` / `item_vads.json` / `top_tracks.json`
  from the HF dataset repo). Artist group: 74,453 of 162,922 artist names
  joined unambiguously to MBIDs via the pieca111 name map (ambiguous names
  excluded by design); `assoc` = (10 − rank)/10 from the source's ranked tag
  lists. Track group: keys are `"Title╎Artist╎Album"`; 534,554 tracks
  attributed to ≥1 MBID (281,429 could not be attributed and were not
  emitted as artist records); popularity from `top_tracks.json` appearance
  counts (one vote per user per track), joined on the `Title╎Artist`
  two-field prefix — `top_tracks.json` keys carry no album field, so album
  variants of the same title share one popularity figure. Tracks absent
  from every user's top list carry `popularity: 'unknown'` (pop_factor
  0.5). The Albums group was deliberately
  skipped — album tags duplicate track/artist signal at coarser grain.
- **AcousticBrainz high-level (sample)**. The ~100K-recording sample dump
  (88,817 unique recordings; 80,619 joined to current MusicBrainz
  recordings and attributed; 8,198 sample MBIDs no longer resolve).
  Descriptors emitted: positive mood classifiers (happy/sad/aggressive/
  relaxed/party/acoustic/electronic), the top MIREX cluster's descriptor
  set, danceable, instrumental, timbre bright/dark, `female vocal` /
  `male vocal`, and genre-classifier labels at probability ≥ 0.4. `assoc`
  carries the classifier probability; popularity is `unknown`
  (pop_factor 0.5). Only 38 distinct phrases — this source's value is
  per-artist *coverage of measured descriptors*, not vocabulary breadth.
- **MusicCaps**. 5,521 tracks → 64,422 records (aspect-list phrases plus
  the full caption of each track, one record per phrase/caption). Top aspect phrases are real
  descriptive language: `low quality`, `instrumental`, `emotional`, `noisy`,
  `passionate`, `medium tempo`, `energetic`, `amateur recording`,
  `live performance`, `slow tempo`. Anchor is the YouTube video ID — no
  artist key exists in the corpus.
- **Song Describer**. 1,106 human captions (one record per caption, full
  text as the phrase), pulled from the upstream Zenodo deposit (MIT) rather
  than the HF mirror, which drops the license.
- **MusicBrainz genre entities**. All 2,228 genre entities from the
  fullexport (via the tompipe/musicbrainz Parquet mirror), anchored as
  areas by genre MBID. Complements — does not duplicate — the curated
  concept lexicon in `../lexicon/genres.json`.
- **MusicBrainz folksonomy vocabulary**. All 247,495 tag *names* from the
  2026-12-05 derived dump, `weight` = global ref_count. Distribution:
  143,770 used once; 62,771 used 2–4×; 17,290 used 5–9×; 19,109 used
  10–99×; 4,555 used ≥100×. A ref_count ≥ 5 threshold yields a ~41K working
  vocabulary. Names only — the NC-fenced *assignments* were not harvested.
- **EveryNoise**. everynoise.com blocks scraping; the 2,122 phrases here
  are the EveryNoise genre identifiers harvested from Wikidata property
  P9881 instead. Slugs have spaces stripped (`middleeasterntraditional`).
  Phrasebook/design reference only — no license.
- **MTG-Jamendo vocabulary**. The 194 facet tags (genre/instrument/
  mood-theme) with per-tag track counts as `weight`; vocabulary only.
  Per-track Jamendo data was *not* harvested (NC-SA, and the Jamendo v.
  Suno litigation asserts NC against AI/ML use — term-list inspiration
  only, never training data).
- **GEMS-45**. The 45 emotion terms plus the 3 optional items (Blue,
  Amazed, In awe), each anchored to its `gems:<factor>` area from the
  published scoring key. The best-designed music-emotion vocabulary in the
  harvest; reference fence (no formal license).
- **MIREX**. The five 2007 mood clusters' descriptor terms, anchored to
  `mirex-cluster-1..5` areas, CC0 — the same clusters the AcousticBrainz
  `moods_mirex` classifier predicts, so vocabulary and measurements agree.

## Documented, not fetched

- **AcousticBrainz high-level, full dump** (~30 parts, part 0 alone ≈
  1.07 GB compressed; ~7.5M recordings). The 89 MB sample was used instead.
  Recipe for the full run: download `acousticbrainz-highlevel-json-20220623-0.tar.zst`
  … `-29` from archive.org (`acousticbrainz-highlevel`), then run the same
  join (recording MBID → artist_credit → artist MBIDs) and weighting as the
  sample build. Expected yield at sample rates: ~60M+ records, CC0, ship.
- **Million Song Dataset / original Last.fm tag dumps** — superseded by
  pieca111 + Lastfm-VADS coverage of the same folksonomy; MSD's own tag
  data is research-licensed and adds little.
- **Spotify-feature Kaggle/HF dumps** — rejected: unlicensed scrapes
  (see `../DATASETS-KAGGLE-HF.md`).
- **GTZAN** — rejected: documented faults (Sturm), and its 10 genre labels
  are already covered by the MB genre entities.
- **MusicBrainz tag *assignments*** — NC-fenced (CC BY-NC-SA 3.0); only the
  tag names (vocabulary) were taken. The MB-tag associations that *are* in
  this file come via pieca111, fenced `research`.

## How this feeds grounding training

Grounding learns a position (point or small region) in the MusicAtlas
profile space for each word/phrase. Each record here is one training
association: the phrase is pulled toward its anchor — an artist's point
(`anchor_type: 'artist'`, directly or `via: 'track'` with the weighting
above), a track's point, or an area (`'area'` anchors — genre MBIDs, MIREX
clusters, GEMS factors — whose centroid/spread are computed from exemplar
artists at build time). Vocabulary-only records (`anchor_type: 'none'`)
define the phrase inventory to be placed, and serve as the candidate set
for negative sampling. Fences gate which records may train a shipped model:
`ship` trains freely, `research` trains research builds only, `reference`
informs vocabulary design and evaluation but never trains. Synonym phrases
should land in *similar regions, not identical points* — the association
weights (and per-record `components`) are the raw material for that
softness.
