# SPLADE-first expansions for MusicAtlas grounding

**Route taken: real SPLADE** — `naver/splade-cocondenser-ensembledistil`
(BERT-base MLM, 110M params) from Hugging Face, run locally on CPU. The
fallback (co-anchor statistics from words.jsonl) was **not** needed and was
not used; every record in `expansions.jsonl` carries `route: "splade"`.

Why this route, in order: the task's whole point is a *learned* sparse
expansion whose profiles act as fingerprints. A co-anchor fallback can only
re-express associations already in our data; SPLADE brings outside lexical
knowledge (it knows "gospel" leans *christian/spiritual* and "doom" alone
leans *literary/death* before we tell it anything), which is exactly the
signal that places NEW words. The genuine attempt succeeded cheaply: torch
2.15 CPU + transformers installed into `~/workspace/tools/splade-venv/`,
checkpoint download ~2.4 min through the proxy, batched inference over all
743 phrases in **193 s** (≈0.26 s/phrase, batch 32, 4 threads). No part of
the route was intractable.

## Method

- **Inputs** (`splade_inputs.json`, built by `splade_prep.py`): 743 distinct
  phrases = the 846 grounding records of `lucero-corpus/grounding.jsonl`
  deduplicated, plus lexicon prefLabels/altLabels/descriptors from
  `lexicon/genres.json` not already present.
- **SPLADE vector**: weight(term) = max over positions of
  log(1 + relu(MLM logit)) — the standard SPLADE pooling — over the full
  30,522-piece WordPiece vocabulary. Full vectors kept in `splade_raw.jsonl`
  for audit.
- **Mapping onto our vocabulary** (so expansions compose with `groundsIn`):
  each of the 713 known tokens (tokens of the grounding phrases + lexicon
  labels/descriptors) is tokenised once; its expansion weight for a phrase is
  the **minimum** SPLADE weight among its own pieces — a word is evidenced
  only as strongly as its weakest piece. Top 20 kept, weights L1-normalised
  to sum 1. Terms are therefore always words that occur in our own grounded
  phrases/labels, each of which already has (or can be given) a `groundsIn`
  target.

## Coverage and weight distribution

- **742 / 743 phrases** received a non-empty expansion. The single failure is
  `güiro-scraped`: the non-ASCII `ü` defeats WordPiece matching under the
  min-piece rule — a tokenisation edge case to fix in the normaliser, not a
  model failure.
- Expansion size: median **6** terms, mean 6.7, max 20 (the cap binds rarely).
  Genuinely sparse.
- Weights (4,982 term assignments): median 0.055, mean 0.149. Top-1 term
  weight: median **0.51** — profiles are anchored by the phrase's own word
  (605/743 phrases have their own word as top term) with a meaningful tail
  doing the differentiating.
- 711 of the 713 known tokens appear in at least one expansion.

## Differentiation — 10 worked examples

Cosine is between the two phrases' normalised expansion profiles. The
doctrine holds throughout: near-synonyms land in *similar regions, not
identical points* — the profile is a fingerprint.

1. **gospel vs church music — cos 0.315 (same grounded area).** The flagship
   case: `church music` is gospel's own altLabel in the lexicon, yet the
   profiles diverge hard. gospel → gospel .52, church .23, **christian .17**,
   spiritual .01. church music → church .22, music .19, musical .13,
   **songs .12, choir .05**, christian only .04. Same area, different centre
   of mass: denomination vs building-and-choir.
2. **metal vs heavy metal — cos 0.665.** metal → metal .85, rock .15 (nearly
   a point). heavy metal → heavy .46, metal .40, rock .10, **guitar .04** —
   the compound spreads into weight and instrumentation the bare label lacks.
3. **doom vs doom metal — cos 0.777.** doom alone is *not* primarily the
   genre: doom .86, **literary .10, death .03**. doom metal → doom .52,
   metal .41, band .03, rock .02. Grounding the bare word "doom" at full
   strength into the doom-metal area would be a mistake the fingerprint
   prevents.
4. **latin vs música latina — cos 0.734.** latin alone reads as the
   *language*: latin .92, literary .08. música latina gets the musical
   reading: latin .32, music .19, latina .17, **guitar .05, dance .05,
   singer .04**. Phrase context disambiguates polysemy inside the profile.
5. **blues vs blue notes — cos 0.754.** blues → blues .42, blue .30, music
   .10, political .05, dance .03. blue notes → blue .34, **notes .29**,
   blues .22, guitar .04. Genre vs technique, separated by where the mass
   sits.
6. **happy vs joyful — cos 0.234.** happy → happy .72, sad .12,
   **birthday .09, party .07** (the song/occasion association). joyful →
   joyful .71, happy .17, **spiritual .08**. Near-synonym moods, different
   worlds: the party vs the chapel.
7. **electronic vs acoustic — cos 0.079.** Near-orthogonal despite both being
   sound words: electronic → digital .12, electric .11, mechanical .07;
   acoustic → sound .21, guitar .09, wave .07. The shared mass is only the
   generic `sound`/`electric` trace.
8. **dark vs bright — cos 0.005.** Antonyms separate essentially completely:
   dark → dark .84, black .12, deep .02; bright → bright .83, literary .10,
   design .06. No accidental proximity from "both are adjectives."
9. **film music vs soundtrack — cos 0.764.** True near-synonyms, and the
   profiles say so — but not identically: film music leans film .25 /
   songs .15; soundtrack leans score .09 / sound .10. Interchangeable for
   retrieval, distinguishable for placement.
10. **contemporary classical vs modern classical — cos 0.742.** Synonymous
    labels with near-identical profiles (classical .28–.33, modern .15–.33,
    classic .11–.15, art, era) — the residual difference is mostly the
    self-token mass of "contemporary." Correct behaviour: these *should*
    nearly coincide, and they nearly do.

## Known weaknesses

- **Self-dominance**: median top-1 weight 0.51 means profiles are
  conservative — differentiation lives in the tail. Fine for placement,
  worth remembering when comparing profiles (use the full vector, not the
  top term).
- **Antonym co-activation**: SPLADE fires opposites at low weight
  (`sad` inside `happy` at .12, `happy` inside `sad` at .06). Inherited from
  the teacher; downstream weighting should treat small cross-polarity mass
  as association, not direction.
- **Anglocentric WordPiece**: non-English and accented forms degrade
  (`güiro-scraped` empty; `sombre`'s raw vector is mostly noise even though
  its mapped profile survives via its pieces). The min-piece mapping is the
  brittle step for such forms; a future normaliser should fold diacritics
  before tokenisation.
- SPLADE was trained for retrieval on general text, not music. Its profiles
  are a *teacher prior* for grounding — the same status the review assigned
  it — not ground truth about the MusicAtlas space.

## Files

- `expansions.jsonl` — 743 records `{phrase, expansion: [{term, weight}…≤20],
  route: "splade"}`.
- `splade_raw.jsonl` — full-vocab SPLADE vectors per phrase (audit trail).
- `splade_prep.py`, `splade_run.py`, `splade_analyse.py` — the pipeline;
  rerun with `~/workspace/tools/splade-venv/bin/python`.
