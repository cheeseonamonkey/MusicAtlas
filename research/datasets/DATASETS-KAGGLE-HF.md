# Kaggle & Hugging Face Catalog Extension — Genre / Mood / Tag Datasets

*Compiled 2026-12-06. Extension of DATASETS-GENRE.md and DATASETS-MOOD.md — those
surveys' sources are not re-reviewed here except where a Kaggle/HF mirror changes
the access picture. Method: Kaggle CLI/API search + metadata inspection, HF Hub
API search + dataset-card inspection, upstream provenance checked against the
original publishers where the platform copy was ambiguous.*

**License-label warning (applies to every row below):** both platforms' license
fields are **uploader-asserted**. Kaggle's are picked from a dropdown by whoever
uploaded a scrape; HF's are free-text card metadata, often absent. Several items
below carry labels that are flatly impossible (an uploader cannot MIT-license
GTZAN or relicense Spotify API output under ODbL). Every entry therefore gives
the **label as shown** and the **assessed upstream license** separately. Trust
only the second.

## Ranking at a glance

Ranked by MBID joinability × *true* license × vocabulary richness — the same
axes as the earlier surveys.

| # | Dataset (platform) | Level | Join key | Label on platform | True upstream license | What it adds |
|---|--------------------|-------|----------|-------------------|-----------------------|--------------|
| 1 | pieca111/music-artists-popularity (Kaggle) | artist | **MBID native** | CC BY-SA 4.0 ✗ | MB core CC0 / MB tags CC BY-NC-SA 3.0 / Last.fm ToS | Pre-joined MB + Last.fm artist tags for ~1.4M artists in one CSV |
| 2 | tompipe/discogs (+ discogs-tagindex) (HF) | release → artist | via MB↔Discogs URL rels | CC0-1.0 ✓ | **CC0** | The CC0 spine as Parquet instead of 12 GB XML |
| 3 | tompipe/musicbrainz; PGSCOM/musicbrainz-dump-2026-10-17 (HF) | all | **MBID native** | "other" ✓ (honest) | CC0 core / CC BY-NC-SA supplementary | Full MB dump as Parquet, tag tables included, no Postgres restore |
| 4 | Acervans/Lastfm-VADS (HF) | track | artist/album/title strings | none | Last.fm ToS (research custom) | Ranked Last.fm tags + VAD scores for 800K+ tracks |
| 5 | google/MusicCaps (HF) | track (10 s clips) | YouTube ID (none practical) | CC BY-SA 4.0 ✓ | CC BY-SA 4.0 (captions) | 5,521 expert captions + aspect lists — descriptor gold |
| 6 | amaai-lab/JamendoMaxCaps (HF) | track | Jamendo ID | CC BY-SA 3.0 ✗ | Jamendo per-track CC; MTG-Jamendo metadata CC BY-NC-SA 4.0 | 362K tracks with LLM captions + tags — descriptors at scale |
| 7 | Song Describer Dataset (HF: mulab-mir/song-describer; renumics mirror) | track | none (permissive recordings) | none on mirror | **MIT** (upstream repo/Zenodo) | ~1.1K expert captions for 706 recordings — tiny, clean |
| 8 | undefinenull/million-song-dataset-spotify-lastfm (Kaggle) | track | MSD track ID → `artist_mbid` bridge | CC BY-NC 4.0 ✗ | MSD research terms; tagtraum research-only NC | Pre-joined 50,683-track MSD subset (tags + tagtraum genres + Taste Profile) |
| 9 | amith1707/spotify-music-features-dataset (Kaggle) | track + artist | Spotify ID | ODbL / "© Original Authors" ✗ | Spotify ToS (unlicensed scrape) | Largest Spotify scrape: constructed 17/99 genre taxonomy — still unusable |
| 10 | mrfakename/cc0-music-captioned (HF) | track | none | none | audio CC0-sourced; annotations unlicensed/unspecified | CC0-sourced music + natural-language descriptions, provenance fuzzy |

**Headline:** nothing on either platform beats the existing recommended stack
(AcousticBrainz CC0 mood data + Discogs/Wikidata CC0 spine + GEMS/Jamendo term
lists). Three finds genuinely *complement* it: **#1** is the most convenient
pre-joined artist-level folksonomy anywhere (but inherits the MB-tags NC-SA
problem), **#2/#3** are pure access-route upgrades for sources already chosen,
and **#5–#7** open a category the earlier surveys didn't have — *natural-language
descriptor corpora* (captions), of which MusicCaps and Song Describer are the
license-clean members.

---

## Detailed entries

### 1. pieca111/music-artists-popularity (Kaggle) — the pre-joined artist folksonomy

- **Contents.** ~1.4M MusicBrainz artists (2019-03 snapshot) with, per artist:
  MusicBrainz folksonomy tags (from `mbdump-derived`'s `artist_tag` table),
  Last.fm listeners/scrobble counts, and Last.fm's own artist tags — merged by
  the uploader's published R code (GitHub: ppatrzyk/kaggle, `music/` folder;
  the merge key throughout is the artist MBID).
- **Level / join key.** Artist-level, **keyed by MusicBrainz artist MBID** —
  the only Kaggle/HF dataset found that joins to MusicAtlas with a key lookup
  at full-catalogue scale. (Caveat from the uploader: Last.fm merges same-name
  artists onto one profile, so for homonym artists the Last.fm-side numbers and
  tags are unreliable; the MB-side tags are unaffected.)
- **Vocabulary.** The full MB + Last.fm artist-tag folksonomies — genre terms,
  mood terms, scene/era junk and all; unfiltered, vote-less on the Last.fm side.
- **Size / access.** ~201 MB CSV, Kaggle download, ~9K downloads.
- **License.** Platform label: **CC BY-SA 4.0 — inaccurate.** The file is a
  three-way mix: MB core data (CC0), MB tag assignments (**CC BY-NC-SA 3.0** —
  the same supplementary-data trap as in DATASETS-GENRE.md §3), and Last.fm API
  data (Last.fm ToS, no open license). The SA label papers over an NC
  restriction that is actually present.
- **Verdict.** Does not beat downloading `mbdump-derived` directly (fresher,
  same license picture), but it is the fastest route to an artist-MBID × tag
  matrix for prototyping differentials, and the only place the MB and Last.fm
  artist folksonomies come pre-merged. Research/prototyping use; the NC-SA tag
  layer must not ship, exactly as with the source.

### 2. tompipe/discogs + tompipe/discogs-tagindex (HF) — the CC0 spine, in Parquet

- **Contents.** The monthly Discogs dump (the uploader tracks current dumps;
  the copy inspected is the 2026-11-01 dump) parsed whole into Parquet:
  25 tables across labels/artists/releases/masters, including release genre +
  style fields. `discogs-tagindex` is a companion compact index (artist-name
  and title-word discovery over the same data) built for tagging local files.
- **Join key.** Discogs IDs, same as the source dumps — one hop to MBIDs via
  MusicBrainz's CC0 Discogs URL relationships (see DATASETS-GENRE.md §2).
- **License.** Platform label **CC0-1.0 — accurate**, for once: the underlying
  Discogs dumps are CC0 and the conversion adds no new rights claims.
- **Verdict.** Pure access-route upgrade over the official XML dumps: no 12 GB
  XML parse, columnar scans of just the genre/style columns. If the lexicon
  build ingests Discogs, ingest it from here (and spot-check against the
  official dump, as with any mirror).

### 3. tompipe/musicbrainz + PGSCOM/musicbrainz-dump-2026-10-17 (HF) — MusicBrainz itself, in Parquet

- **Contents.** A full MusicBrainz PostgreSQL fullexport converted to Parquet
  (tompipe: 177 tables, ~276M rows, ~9.7 GB Parquet; PGSCOM: an unmodified
  2026-10-17 fullexport kept because its maintainer built genre tables from
  it). The table set includes the tag/genre tables, i.e. the supplementary
  data, not just core.
- **Join key.** Native MBIDs throughout — it *is* MusicBrainz.
- **License.** Platform label **"other" — the honest label** for MusicBrainz's
  split licensing (CC0 core / CC BY-NC-SA supplementary). PGSCOM's copy carries
  the same "other".
- **Verdict.** Access-route only: saves a Postgres restore when all you want
  is the genre entity list (CC0) or a research-side look at tag assignments
  (NC-SA). No new data, no new rights — but materially lowers the friction of
  using survey source #3 (DATASETS-GENRE.md).

### 4. Acervans/Lastfm-VADS (HF) — Last.fm tags + dimensional mood, 800K tracks

- **Contents.** A bachelor's-thesis dataset (RecBole format): **800K+ tracks**
  with artist, album, **ranked Last.fm tags**, and computed **Valence, Arousal,
  Dominance and Sentiment Ratio** per track. Track-level.
- **Vocabulary.** The ranked tag lists are a large folksonomy slice in the wild
  (genre + mood + era terms, Last.fm-style); the VAD scores are dimensional
  only. As a *source of mood words people actually use*, this rivals the MSD
  Last.fm tag set, and it is far smaller to download.
- **Join key.** **Name strings only** (artist/album/title) — no MBID, no ISRC.
  Artist-level aggregation + name matching is the realistic join; expect the
  usual homonym losses.
- **License.** **None stated** on HF; contents derive from Last.fm (ToS) plus
  the curator's computed scores. Research-side only.
- **Verdict.** A lighter-weight alternative to the MSD Last.fm dataset for
  folk-mood vocabulary mining (DATASETS-MOOD.md §4), with the same research-only
  fence and a worse join. Does not displace it for per-entity data (MSD at
  least has the `artist_mbid` bridge).

### 5. google/MusicCaps (HF) — expert descriptor captions, clean license

- **Contents.** 5,521 10-second music clips (from AudioSet), each with a
  musician-written free-text caption **and an aspect list** — e.g. *"pop, tinny
  wide hi hats, mellow piano melody, high pitched female vocal melody,
  sustained pulsating synth lead"*. The aspect lists are the lexicon-relevant
  part: dense, comma-separated descriptor phrases covering genre, mood,
  instrumentation, timbre, production and vocal character in one field.
- **Join key.** YouTube video IDs — no MBID/ISRC; clip-to-recording matching is
  impractical. **Vocabulary-only value.**
- **License.** Platform label **CC BY-SA 4.0 — matches upstream** (Google
  releases the annotations under CC BY-SA 4.0; the audio itself is YouTube's
  and not distributed). SA is a real obligation but not NC — usable in a
  shipped product with attribution/share-alike handling on the derived
  vocabulary, and unambiguously usable for lexicon *design*.
- **Verdict.** The highest-quality descriptor phrasebook found on either
  platform. ~5.5K aspect lists won't train anything alone, but as gold-standard
  examples of how musicians phrase musical concepts, it complements the
  GEMS/Jamendo term lists with *phrases*, not just terms.

### 6. amaai-lab/JamendoMaxCaps (HF) — Jamendo captions at scale, label unreliable

- **Contents.** 362,000+ instrumental Jamendo tracks with original Jamendo
  metadata (incl. genre/mood tags) plus **LLM-generated captions**, and
  metadata for missing fields imputed by a local LLM via a retrieval system
  (arXiv:2502.07461). Track-level.
- **Vocabulary.** Natural-language captions at two orders of magnitude more
  scale than MusicCaps — mood, genre, instrumentation and usage-context
  phrasing — but machine-written, with the imputation pipeline's fingerprints
  on part of the metadata.
- **Join key.** Jamendo track IDs only — same dead end as MTG-Jamendo.
- **License.** Platform label **CC BY-SA 3.0 — not credible.** The tracks are
  Jamendo catalogue (per-track CC licenses for audio; the closely related
  MTG-Jamendo metadata is CC BY-NC-SA 4.0, and Jamendo is actively litigating
  its NC terms against AI uses — see DATASETS-MOOD.md §3). Treat the true
  license as **NC-encumbered until proven otherwise**; the 3.0 SA label looks
  like a dropdown guess.
- **Verdict.** Descriptor vocabulary at scale, research-side only, behind the
  same Jamendo fence as MTG-Jamendo. Its captions could enrich a *term list*;
  nothing from it should ship.

### 7. Song Describer Dataset (HF: mulab-mir/song-describer; mirror renumics/song-describer-dataset)

- **Contents.** ~1,100 human-written captions for **706 permissively licensed
  recordings** (the current Zenodo edition, DOI 10.5281/zenodo.10072001) —
  written for music-and-language evaluation, e.g. *"A retro-futurist drum
  machine groove drenched in bubbly synthetic sound effects and a hint of an
  acid bassline."*
- **Join key.** None needed and none possible — the recordings are a small
  permissive pool, not the commercial catalogue. Vocabulary-only.
- **License.** The renumics HF mirror shows **no license**; upstream (GitHub
  mulab-mir/song-describer-dataset + Zenodo) is **MIT** for the corpus.
  Download from upstream, not the mirror, to keep the license attached.
- **Verdict.** Tiny but immaculate: expert captions, clean license, zero join.
  With MusicCaps, the gold pair for descriptor-phrase design.

### 8. undefinenull/million-song-dataset-spotify-lastfm (Kaggle) — MSD, pre-joined and shrunk

- **Contents.** A rebuilt MSD subset: **50,683 tracks** combining MSD core,
  the Echo Nest Taste Profile, lastfm-dataset-2020 (tags + similarity),
  **tagtraum genre annotations**, and Spotify API features; plus 9.7M
  listening-history rows and a 1,500-track MP3 genre example set (15 genres).
- **Join key.** MSD track IDs; the MSD `artist_mbid` bridge (DATASETS-MOOD.md
  §4) applies to the underlying tracks. No recording MBIDs.
- **License.** Platform label **CC BY-NC 4.0 — uploader-asserted and too
  simple**: the components are MSD (research terms), tagtraum (research-only,
  strictly non-commercial) and Spotify API output (ToS). NC is at least
  directionally honest; "research only" is the operative restriction.
- **Verdict.** Convenience repack of already-surveyed sources at 1/18th the
  track count of the full Last.fm tag dataset. Handy for a quick prototype of
  tag→genre pipelines; no reason to prefer it over the originals for real work.

### 9. amith1707/spotify-music-features-dataset (Kaggle) — the biggest Spotify scrape, with a homemade taxonomy

- **Contents.** 1,182,354 tracks (1957–2023), ~69,400 artists: Spotify audio
  features + **a constructed genre taxonomy — 17 L1 genres, 99 L2 subgenres,
  and the raw Spotify artist-genre strings preserved** — plus artist-level
  aggregates and "engineered mood/affect signals" (the uploader's own derived
  columns over valence/energy etc.). 3.6 GB.
- **Vocabulary.** The L1/L2 taxonomy is the only new lexicon-shaped object:
  a tidy 116-label genre tree. But it is one uploader's remapping of Spotify's
  artist genres, undocumented in method, and the raw strings underneath are
  Spotify's (EveryNoise-lineage) micro-genres.
- **Join key.** Spotify IDs only; no ISRC column advertised — the mood
  survey's §9 join problem applies in full.
- **License.** Platform label: **"Database: Open Database (ODbL), Contents:
  © Original Authors" — meaningless for Spotify API output.** Spotify's
  developer terms prohibit exactly this redistribution; the endpoint it came
  from was shut to new apps in Nov 2024.
- **Verdict.** Same rejection as every Spotify dump in DATASETS-MOOD.md §9,
  with one footnote: if a 17/99 Spotify-genre tree is ever needed as a
  *shape* reference for taxonomy design, this is where it sits. Do not ingest.

### 10. mrfakename/cc0-music-captioned (HF) — CC0-sourced audio, human descriptions, fuzzy paperwork

- **Contents.** Instrumental tracks collected from CC0 music sites (incl. the
  defunct FreePD), each with a natural-language description of the song;
  591 Parquet shards (large). Uploader states all music is human-made and
  CC0-sourced; the descriptions' authorship (human vs model) is not stated.
- **Join key.** None — the source pool is public-domain production music, not
  the MB catalogue. Vocabulary-only.
- **License.** **No license label on HF** despite the "cc0" in the name; the
  audio provenance claim is plausible (FreePD was genuinely public-domain)
  but the annotations carry no license at all.
- **Verdict.** A maybe: a large descriptor corpus whose *audio* is clean but
  whose text layer is unlicensed and unverifiable. Below MusicCaps/SDD on
  trust; noted because genuinely-CC0 music corpora with descriptions are rare.

---

## Mirror ledger — one line each

Mirrors of sources already surveyed in DATASETS-GENRE.md / DATASETS-MOOD.md.
"Adds" = what the mirror gives you beyond the original.

- **GTZAN (HF `marsyas/gtzan`)** — the canonical-looking HF copy, **no license
  label** (upstream: never formally licensed). Adds: `datasets`-native loading.
  Faults unchanged (Sturm catalogue applies).
- **GTZAN (HF `storylinez/gtzan-music-genre-dataset`)** — same audio, labeled
  **MIT — false**; an uploader cannot MIT-license GTZAN. Adds: nothing.
- **GTZAN (Kaggle `andradaolteanu/gtzan-dataset-music-genre-classification`)** —
  the most-downloaded Kaggle copy; no meaningful license label. Adds: features
  CSVs alongside audio.
- **GTZAN (Kaggle `murataktan/gtzan-fixed`)** — GTZAN filtered by Sturm's fault
  list. Adds: the fault filtering, the one real value-add among GTZAN mirrors;
  still unlicensed upstream, still 10 labels.
- **GTZAN 2.0 (Kaggle `mattiaingrassia/gtzan-2-0`)** — mel-spectrograms of GTZAN
  + four augmentation pipelines, labeled **MIT — false** (derivative of
  unlicensed material). Adds: image-form augmentations; nothing for a lexicon.
- **GTZAN (HF `sanchit-gandhi/gtzan`, `seungheondoh/gtzan-bind`, …)** — a long
  tail of personal re-uploads, no labels. Adds: nothing.
- **FMA (HF `rudraml/fma`)** — FMA metadata+features, labeled **OpenRAIL —
  wrong** (that's an AI-model license; upstream FMA metadata is CC BY 4.0).
  Adds: convenience loading of the CC BY hierarchy donor.
- **FMA (HF `DynamicSuperb/MusicGenreClassification_FMA`)** — FMA-small genre
  classification subset (16 top-level genres), **no license label** (upstream
  CC BY 4.0). Adds: a ready-made benchmark split.
- **MTG-Jamendo (HF `rkstgr/mtg-jamendo`)** — the repack flagged in
  DATASETS-MOOD.md: its README claims **Apache-2.0 — false**; upstream metadata
  is CC BY-NC-SA 4.0. Adds: Parquet convenience, license risk if believed.
- **MTG-Jamendo (HF `m-a-p/MTG`)** — full MTG mirror incl. the Jamendo dataset,
  labeled **CC BY-NC-4.0 — closer but still wrong** (drops the upstream
  ShareAlike). Adds: one-stop MTG hosting.
- **MTG-Jamendo (HF `seungheondoh/cmd-mtg_jamendo-metadata`, `vtsouval/mtg_jamendo_autotagging`)** —
  Parquet metadata slices for the autotagging splits, no license labels.
  Adds: the 195-tag TSVs without the GitHub repo round-trip.
- **MagnaTagATune (HF `confit/magnatagatune`; `DynamicSuperb/MARBLEMusicTagging_MagnaTagATune`)** —
  Parquet conversions of MTAT (188 tags), no license labels; upstream is
  research-use (Magnatune terms). Adds: loading convenience only.
  (`mulab-mir/lp-music-caps-magnatagatune-3k` goes one step further: LLM
  captions *generated from* MTAT tags — descriptor text derived from a
  research-only source; treat accordingly.)
- **Discogs (Kaggle `ofurkancoban/discogs-data-dumps-*`, monthly; `sohrabdaemi/discogs-database-all-release-data`)** —
  month-stamped re-uploads of the official dumps. Adds: Kaggle-native access;
  the HF Parquet route (#2) is strictly better. License CC0 upstream regardless
  of what any given copy claims.
- **MusicBrainz (Kaggle `kaitoland/artist-release-timeline`)** — 5.4M MB
  releases (timeline view), no tags/genres. Adds: nothing for the lexicon.
- **MusicBrainz (Kaggle `utkarshjain76/musicbrainz-metadata-dataset`)** — a
  340 KB API scrape (~82 downloads), labeled **MIT — false** (MB data is
  CC0/NC-SA, never MIT). Adds: nothing; negligible coverage.
- **MSD (Kaggle `uciml/msd-audio-features`)** — UCI's official mirror of MSD
  audio features (subset). Features only, **no tags** — not the lexicon-relevant
  part of MSD.
- **MSD (HF `RecSysTUM/Million_Song_Dataset`, `RichardErkhov/The_Million_Song_Dataset`)** —
  MSD feature mirrors, no license labels; upstream research terms apply.
- **MSD × Last.fm tags (Kaggle `sandyhe/songs-emotion`)** — a 2018 slice of
  MSD + Last.fm tags framed for emotion recognition (tempo/loudness/mode
  features only), license "© Original Authors". Adds: a small, old, partial
  access route to survey source DATASETS-MOOD.md §4; the originals are better.
- **EMOPIA (HF `30yu/emopia`, `Annorita/EMOPIA`, `Kagou/emopia`)** — mirrors of
  EMOPIA (1,078 MIDI piano pieces, valence/arousal quadrant labels), no license
  labels (upstream: research distribution via GitHub). Symbolic-only and
  dimensional — calibration material at best, no vocabulary.
- **Last.fm listening data (Kaggle `hoandan/lastfm`, `diegonavaca/lastfm-modified-dataset`;
  HF `matthewfranglen/lastfm-1k` / `lastfm-360k`)** — scrobble/user datasets,
  **not tag datasets**; the similar names are a trap. Adds: nothing here.
- **Spotify tracks, 125 genres (Kaggle `maharshipandya/-spotify-tracks-dataset`;
  HF copies exist)** — the canonical form of the dump family rejected in
  DATASETS-MOOD.md §9 (114K tracks, one genre string per track from Spotify's
  artist genres). Label "ODbL / © Original Authors"; true license: Spotify ToS.
  Adds: nothing over §9's verdict.
- **Spotify 1.2M songs (Kaggle `rodolfofigueroa/spotify-12m-songs`)** — audio
  features only, license "Unknown". The genre-bearing sibling is #9 above.

## Short entries — new but low-yield

- **MADB (HF `sirui1/MADB-Dataset`)** — ~10K tracks (part Suno/Levo-generated,
  part MuChin) with trained-annotator scores on 10 aesthetic dimensions plus
  free-text comments and genre/mood tags. Research-only per its card, no
  license label. The tag vocabulary is small and the catalogue is
  Chinese-platform-centric; the *comments* are the interesting text, but scale
  and provenance keep it out of the stack.
- **M4-RAG (HF `sander-wood/m4-rag`)** — 2.31M music–text pairs aggregated from
  online sources with RAG-written descriptions; genre/tag/scene fields in 27
  languages. **Gated, research-only, institutional-email access**, and the
  aggregation provenance is not documented well enough to license-audit.
  Descriptor-rich in principle, unusable in practice for a CC0 project.
- **Prompt2MusicLibrary (HF/Kaggle `bodhisattamaiti/…`)** — 24,800
  MusicGen-generated clips from templated prompts (11 genres × moods ×
  instruments, 8 phrasing structures × 2 paraphrases), labeled CC BY-NC-SA 4.0.
  Synthetic audio, but the *prompt phrasing templates* are a tidy little
  specimen of how genre/mood/instrument phrases compose — vocabulary trivia,
  not data.
- **ccmusic-database/music_genre (HF)** — ~1,700 NetEase-sourced pieces in 16
  genre classes, labeled CC BY-NC-ND 4.0. Platform audio with a
  no-derivatives label; nothing to take.
- **music-mood-classification (Kaggle `auliayasmin/music-mood-classification`)** —
  2.2 GB, **no description, license "Unknown"**; unverifiable contents.
  Noted only so nobody has to check again.

---

## Bottom line vs. the existing stack

1. **Nothing displaces the stack.** AcousticBrainz remains the only MBID-native
   CC0 per-entity source (mood); Discogs/Wikidata remain the CC0 genre spine;
   no Kaggle/HF dataset found combines a native MBID join with a clean license
   at scale — the one MBID-native folksonomy (#1) inherits MB tags' NC-SA.
2. **Adopt the access routes:** tompipe's Parquet Discogs (#2) and MusicBrainz
   (#3) mirrors are the lowest-friction way to ingest sources already chosen —
   with the standing mirror rule: spot-check against the official dumps, and
   never let a mirror's license label substitute for the upstream one (the
   same uploader's CC0 label on Discogs is right *because* Discogs is CC0).
3. **New category — descriptor captions:** MusicCaps (#5, CC BY-SA) and Song
   Describer (#7, MIT) are clean, expert-written phrase corpora that neither
   prior survey had; JamendoMaxCaps (#6) is the scaled but NC-fenced version.
   For a lexicon whose concepts need *phrasings* ("tinny wide hi hats",
   "retro-futurist drum machine groove"), these are the gold examples; GEMS
   and Jamendo term lists remain the term-level sources.
4. **The label problem is the finding:** of the substantive items above, the
   platform license label was accurate in only three cases (#2, #3-as-"other",
   #5). Granting any trust to Kaggle/HF license fields — especially the
   permissive ones (MIT/Apache/ODbL on scrapes) — would have imported Spotify
   ToS data, NC-SA Jamendo data, and unlicensed GTZAN into a CC0 project.
