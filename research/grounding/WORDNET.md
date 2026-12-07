# WordNet differentiation of the grounding vocabulary

**Deliverable:** `wordnet.jsonl` (5,436 records, one per phrase) — built by
`build_wordnet.py` (NLTK + Princeton WordNet via OMW, downloaded directly
after NLTK's own downloader refused the proxy). Purpose: give every word we
have already placed in the MusicAtlas space a *distinguishing structure*, so
synonyms land in similar regions without collapsing onto identical points.

Each record carries: all WordNet synsets for the looked-up form (gloss,
synonyms, hypernym path to root, antonyms, derivationally related forms,
similar_to links), a `primary_sense` (WordNet's frequency-ordered first
synset), a `music_sense` where one exists, hand notes for known traps, and
`differentiation` entries — gloss-level features separating the phrase from
other phrases **in our own vocabulary** that share its effective synset, a
hypernym parent, or an adjective similar_to link.

Lookup cascade: full phrase as a WordNet lemma (`heavy metal`,
`rock and roll` resolve whole) → head word (last token, then first token).
The *effective* sense used for clustering is the music sense when WordNet
has one, else the first sense.

## Coverage

| Source set | Phrases | Got synsets | Rate |
|---|---|---|---|
| Corpus grounding (`grounding.jsonl`) | 743 | 653 | 87.9% |
| Lexicon labels (prefLabel + altLabels) | 217 | 176 | 81.1% |
| Lexicon descriptors | 454 | 407 | 89.6% |
| Folk phrases (top 5,000 by anchor count, alphabetic filter) | 5,000 | 3,950 | 79.0% |
| **Union (deduplicated)** | **5,436** | **4,341** | **79.9%** |

Lookup methods among covered phrases: full-phrase 1,756 · head-last 2,358 ·
head-first 227.

The 1,095 OOV phrases are correctly skipped, and their composition is the
expected one:

- **Proper nouns** — artist names and name fragments from folk tags
  (`abba`, `acdc`, `aerosmith`, `akiko shikata`, `aleister crowley` in four
  spellings). Not words; no synset should exist.
- **Genre coinages WordNet never lexicalised** — 90 of them are *our own*
  lexicon/grounding terms: `afrobeat`, `breakbeat`, `brostep`, `chiptune`,
  `dancehall`, `dembow`, `bashment`, `braindance`, `bassweight`, `angsty`,
  `anthemic`, `arpeggiated`, `bluesy`, `clave`, `cumbia`, `bachata`. These
  are exactly the words whose meaning exists only inside MusicAtlas; WordNet
  silence here is correct behaviour, and their differentiation must come
  from areas and exemplars, not from a general lexicon.
- **Misspellings and non-English forms** in folk tags (`accoustic`,
  `accordeon`, `ambiant`, `abgehakt`, `agregar`) and numeric slang (`808s`).

Two absences worth naming: **`lead` does not occur in the harvested
vocabulary at all** (its trap note lives in `build_wordnet.py` for when it
arrives: 31 synsets, none musical), and **neither `sombre` nor `somber` is
in the vocabulary** — the British spelling of the mood word simply never
appears in our sources, a genuine coverage gap in the mood family.

## Polysemy census — the protect-from-collision list

**2,533 of 5,436 phrases (46.6%) have >3 synsets** and are flagged
`polysemy_protect: true` in `wordnet.jsonl`. Read it in two tiers:

- **Single-token phrases: 584 of 2,574 are >3.** This is the hard core of
  the protect list — genuinely ambiguous words where vocabulary compression
  must not merge or hash-collide forms: `breaks` 75, `light` 47, `best` 43,
  `check` 38, `cover`/`covers` 36, `beat`/`beats` 34, `drive` 34, `heavy`
  30, `good` 27, `hit`/`hits` 24, `dark` 16, `house` 14, `trap` 12,
  `blues` 10, `rock` 9, `bass` 9, `brooding` 8.
- **Multiword phrases: 1,949 flagged**, but most inherit their count from a
  polysemous *head* via the fallback lookup (anything ending in `breaks`
  inherits break's 75 senses; `better than metallica` inherits `better`'s
  50). The phrase as a whole is not that ambiguous — protect the head, and
  treat the phrase-level count as head-form ambiguity, not phrase ambiguity.

**985 phrases (18.1% of covered) have a music sense that is NOT WordNet's
first sense.** First-sense resolution is the single largest anchoring hazard
in the vocabulary. Named traps (full notes in every affected record):

| Phrase | First sense | Music reality |
|---|---|---|
| `metal` | metallic element | **no genre sense exists** for bare `metal`; genre is under `heavy_metal.n.02` |
| `heavy metal` | the alloy (n.01) | genre is n.02 — even the compound leads with metallurgy |
| `rock` | lump of stone | music sense is `rock_'n'_roll.n.01`, 6th |
| `swing` | playground / mechanical | jazz sense far down a 22-synset list |
| `pop` | father, then soda | `pop_music` is 4th |
| `funk` | nervous depression, then a biochemist | music sense is 3rd |
| `soul` | immaterial soul | `soul_music` further down |
| `house`, `trap`, `drill`, `garage`, `jungle`, `industrial`, `grime` | dwelling / animal trap / boring tool / car shed / forest / industry / dirt | **no genre sense in WordNet at all** — these are our lexicon's words alone |
| `brooding` | sitting on eggs (incubation) | mood senses are `pensiveness.n.01`, `brooding.s.01` |
| `moody` | Dwight Moody, the evangelist | temperament sense is `moody.s.01` |
| `drone` | male bee | the musical monotone sense is further down |
| `cover` | concealment / blanket (36 synsets) | the re-recording sense is not prominent |
| `single` | baseball base hit | in our data it is the release format |
| `country` | nation / territory | music sense sits under `country_and_western` |

Safe words, for contrast: `blues` (music sense IS first), `bass` (first
three senses all musical), `indie` (first sense is the unaffiliated pop
group), `melancholy` (first sense is the feeling).

## Differentiation structure

3,804 phrases (87.6% of covered) carry at least one differentiation entry,
drawn from 465 same-synset clusters, 422 same-hypernym-parent clusters, and
the adjective similar_to web (4,088 link groups). Three honest failure
shapes recur, and the records say so rather than papering over them:

- **Modifier-carried distinctions.** `metal` vs `alt metal` vs `ambient
  black metal` all resolve to the same (wrong-for-us) WordNet sense. The
  records state that WordNet does not differentiate them and the separation
  must come from area/exemplar structure.
- **Shared-synset adjectives.** `contemplative`, `meditative`,
  `reflective`, `brooding` all reach `brooding.s.01` — WordNet lists them
  as synonyms in that sense; any real separation is collocational.
- **Gloss-defined-through-each-other.** `gloomy.s.02` is literally
  "filled with melancholy and despondency" — WordNet's own gloss makes
  gloomy the broader, downstream term.

## Ten worked examples (from the actual records)

1. **melancholy vs wistful** — same region, different role. `melancholy`
   resolves to `melancholy.n.01`, "a feeling of thoughtful sadness": a
   state a person *has*. `wistful` has exactly one synset in WordNet,
   `pensive.s.02`, "showing pensive sadness": a quality a thing *displays*.
   Place them near each other, but melancholy is the state-anchor and
   wistful the expression-anchor.
2. **melancholy vs brooding** — feeling vs process. Brooding's mood core is
   `pensiveness.n.01`, "persistent morbid meditation on a problem":
   rumination, dwelling, a verb-like activity. Melancholy is the feeling
   that can result. (And brooding's first sense is a hen on eggs —
   protect-listed at 8 synsets.)
3. **wistful vs sad** — `sad.a.01` is "experiencing or showing sorrow or
   unhappiness": full-strength sorrow, experiencer-centred. Wistful's
   `pensive.s.02` adds the *pensive* component — sadness with thought and
   longing in it. The gloss keyword that separates them is exactly
   "pensive".
4. **gloomy vs melancholy** — `glooming.s.01` is "depressingly dark": a
   property of scenes and light, not of minds. Its sibling `gloomy.s.02`
   is "filled with melancholy and despondency" — WordNet defines gloomy
   *through* melancholy, making gloomy the broader atmospheric term and
   melancholy the precise emotional one.
5. **dark vs gloomy** — `dark` (16 synsets, protect-listed) leads with
   `dark.n.01`, absence of light; in music it is a timbral/moral metaphor.
   The adjective web links `dark.a.01` directly to `glooming.s.01`, which
   is the bridge: dark-as-atmosphere and gloomy meet there, while
   dark-as-illumination stays outside the mood region entirely.
6. **metal vs heavy metal** — bare `metal` has **no** genre sense in
   WordNet (element, alloy, verb, adjective only). `heavy metal` resolves
   whole — but its first sense is still the alloy; the genre is
   `heavy_metal.n.02`. Any pipeline that trusts first senses puts the
   entire metal family inside metallurgy.
7. **rock vs rock and roll** — WordNet collapses them: `rock_'n'_roll.n.01`
   ("a genre of popular music originating in the 1950s") lists `rock`,
   `rock_music`, and `rock_and_roll` as lemmas of one synset. Our lexicon
   keeps rock the umbrella and rock-and-roll the era-specific flavour;
   WordNet cannot make that cut, the areas must.
8. **blues vs funk** — same family, opposite risk. `blues.n.01` IS the
   music sense (folksong origin), first and safe. `funk`'s music sense
   ("an earthy type of jazz combining it with blues and soul…") is third,
   behind nervous depression and Casimir Funk the biochemist. Two
   neighbouring genre words, one anchorable by default and one actively
   misleading by default.
9. **bass vs lead** — `bass` is the safest content word in the vocabulary:
   its first three senses are the lowest part of the musical range, the
   lowest part in polyphonic music, and the lowest male voice. `lead` —
   not yet in our vocabulary — has 31 synsets and *no* musical one
   (no lead vocal, no lead guitar). Low-end vocabulary is lexicalised in
   English; role vocabulary is not. Expect grounding for role words to
   need exemplar evidence, not dictionary help.
10. **cover** — 36 synsets of concealment, bedding, and book bindings;
    the musical sense (a re-recording of an earlier song) is nowhere near
    the top, yet `cover`/`covers` are among the highest-frequency folk
    phrases in our data, where they are *always* musical. This is the
    cleanest case for domain-override: in MusicAtlas text, the musical
    reading wins by fiat, and WordNet's job is only to keep the other 35
    senses from leaking in.

## How to use this file

- **Grounding:** anchor phrases on `music_sense` when present, else
  `primary_sense`; where `music_note` says WordNet has no music sense,
  anchor on areas/exemplars only.
- **Vocabulary compression (Lucero):** `polysemy_protect: true` phrases —
  and above all the 584 single-token core — must not share hashed
  parameters destructively; their synset records are the distinguishing
  features to preserve.
- **Differentiation as supervision:** each `differentiation` entry is a
  ready-made near-synonym contrast (pair + gloss-level separating
  features) for the sensitivity side of training — pairs that should be
  *near* in the space but provably *not coincident*.
