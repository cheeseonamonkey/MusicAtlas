# MusicAtlas — Quantity / Intensifier Lexicon

Every quantity, amount and intensifier phrase the arithmetic parser
recognises, with its dosage on the (0,1) scale. This is the source of
truth for `INTENSIFIERS` in `web/arithmetic.js` (matched longest-first
at the start of a natural-language clause) and doubles as magnitude
vocabulary for the tiny parser model.

**242 phrases**: 215 clause-initial, 6 postposed, 21 spelling aliases — plus an
elongation rule (below) that covers spellings like “wayyyyy” without
enumerating them. Unmarked “more X” uses the default dosage, 0.30.

Magnitudes follow the consensus ordering of the verbal-quantifier /
magnitude-modifier literature (the psycholinguistics of vague
quantifiers, the same tradition as calibrated verbal probability).
The 15 original table entries are **anchors** and have not moved;
entries marked *interpolated* are placed between attested neighbours
and claim no direct literature value; entries marked *alias* are
misspellings or clipped spellings of a canonical entry and copy its
magnitude. Round 2 reprioritised the head of real usage — the casual
and internet forms people actually type — and applied an obscurity
rule to the tail: a form that needs a footnote to be recognised was
dropped in bulk (see the exclusions) rather than catalogued.

## Minimizer (0.01–0.09)

| Phrase | Dosage | Origin | Note |
| --- | --- | --- | --- |
| scarcely | 0.02 | literature | formal/dated; often negation-adjacent |
| barely | 0.02 | literature |  |
| just barely | 0.02 | interpolated |  |
| negligibly | 0.02 | interpolated | formal/technical register |
| a scintilla | 0.02 | interpolated | formal; usually 'a scintilla of' |
| a speck | 0.02 | interpolated |  |
| an iota | 0.03 | interpolated | formal; usually under negation |
| a jot | 0.03 | interpolated | dated; usually under negation |
| a fraction | 0.03 | interpolated |  |
| a trace | 0.03 | interpolated |  |
| hardly | 0.03 | literature | often negation-adjacent ('hardly more') |
| a teeny tiny bit | 0.03 | interpolated | stacked minimizer; playful |
| a hair | 0.04 | interpolated |  |
| a whisker | 0.04 | interpolated | informal |
| a smidge | 0.04 | interpolated | informal, esp. AmE |
| a smidgen | 0.04 | interpolated | variant spelling of smidge |
| a drop | 0.04 | interpolated |  |
| ever so slightly | 0.04 | interpolated | BrE-leaning |
| a teeny bit | 0.04 | interpolated |  |
| a tiny bit | 0.05 | anchor |  |
| a dab | 0.05 | interpolated |  |
| a pinch | 0.05 | interpolated |  |
| a hint | 0.05 | interpolated |  |
| a soupçon | 0.05 | interpolated | formal/French loan; playful register |
| a tiny bit more | 0.05 | interpolated | composition of 'a tiny bit' |
| just a touch | 0.05 | interpolated | composition: downtoner + a touch |
| a touch | 0.06 | interpolated |  |
| a shade | 0.06 | interpolated |  |
| faintly | 0.06 | interpolated | more natural before adjectives than before 'more' |
| a smidge more | 0.06 | interpolated | composition of 'a smidge' |
| a wee bit | 0.07 | anchor | Scots/BrE flavour; also common in AmE speech |
| a notch | 0.07 | interpolated | 'a notch more' |
| a trifle | 0.07 | interpolated | dated BrE |
| a wee bit more | 0.07 | interpolated | composition of 'a wee bit' |
| a rung | 0.07 | interpolated | domain: ladder metaphor, 'a rung more' |
| just a tad | 0.07 | interpolated | composition: downtoner + a tad |
| a tad | 0.08 | interpolated | informal |
| a tad bit | 0.08 | interpolated | redundant colloquial form of 'a tad'/'a bit' |
| marginally | 0.08 | literature |  |
| only slightly | 0.08 | interpolated | composition: downtoner + slightly |
| a touch more | 0.08 | interpolated | composition; sits above bare 'a touch' because the comparative is explicit |
| merely | 0.08 | literature | downtoner |
| just slightly | 0.08 | interpolated | composition: downtoner + slightly |
| a shade more | 0.08 | interpolated | composition of 'a shade' |

## Small (0.10–0.29)

| Phrase | Dosage | Origin | Note |
| --- | --- | --- | --- |
| slightly | 0.10 | anchor |  |
| a tad more | 0.10 | interpolated | composition |
| just | 0.10 | interpolated | bare downtoner: 'just more X' = merely more X |
| a step | 0.10 | interpolated | domain: step metaphor, 'a step more' |
| a little bit | 0.12 | anchor |  |
| just a little | 0.12 | interpolated | composition: downtoner + a little |
| a small bit | 0.13 | interpolated |  |
| just a bit | 0.13 | interpolated | composition: downtoner + a bit |
| a bit | 0.15 | anchor |  |
| a little | 0.15 | anchor |  |
| mildly | 0.15 | literature |  |
| a little bit more | 0.15 | interpolated | composition of 'a little bit'; among the most common typed forms |
| a small bit more | 0.15 | interpolated | composition of 'a small bit' |
| lightly | 0.16 | interpolated |  |
| gently | 0.16 | interpolated |  |
| a small amount | 0.18 | interpolated |  |
| a bit more | 0.18 | interpolated | composition; explicit comparative nudges bare 'a bit' up slightly |
| a little more | 0.18 | interpolated | composition; explicit comparative nudges bare 'a little' up slightly |
| kind of | 0.20 | literature | informal hedge; also spelled 'kinda' |
| kinda | 0.20 | interpolated | informal spelling of 'kind of' |
| sort of | 0.20 | literature | informal hedge |
| modestly | 0.20 | interpolated |  |
| partly | 0.20 | literature |  |
| sorta | 0.20 | interpolated | fused spelling of 'sort of' |
| in part | 0.22 | interpolated | formal |
| partially | 0.22 | literature |  |
| to some extent | 0.25 | literature | formal |
| relatively | 0.25 | literature |  |
| comparatively | 0.25 | interpolated |  |
| lowkey | 0.25 | interpolated | internet/AAVE-origin hedge: 'lowkey more X' = somewhat, half-secretly |
| low key | 0.25 | interpolated | spaced variant of 'lowkey' |

## Medium (0.30–0.49)

| Phrase | Dosage | Origin | Note |
| --- | --- | --- | --- |
| somewhat | 0.30 | anchor |  |
| fairly | 0.32 | literature | BrE speakers often rate 'fairly' a touch lower than AmE |
| to a moderate degree | 0.35 | interpolated | formal |
| moderately | 0.35 | literature |  |
| distinctly | 0.35 | interpolated | formal |
| a moderate amount | 0.36 | interpolated |  |
| reasonably | 0.36 | literature |  |
| rather | 0.38 | literature | BrE 'rather' is stronger than AmE 'rather' |
| noticeably | 0.40 | interpolated |  |
| decently | 0.40 | interpolated | informal |
| a fair amount | 0.40 | interpolated |  |
| ever so | 0.40 | interpolated | BrE softener frame: 'ever so more X' |
| a fair bit | 0.42 | interpolated | common BrE; less common in AmE |
| notably | 0.42 | interpolated |  |
| a good bit | 0.44 | interpolated | AmE, esp. Southern/Midland; rarer in BrE |
| pretty | 0.45 | anchor | informal AmE intensifier; the adjective sense never reaches this table (clause-initial position only) |
| a fair bit more | 0.45 | interpolated | composition of 'a fair bit' |
| markedly | 0.45 | interpolated | formal |
| appreciably | 0.46 | interpolated | formal |
| materially | 0.46 | interpolated | formal/legal register |
| a good bit more | 0.47 | interpolated | composition of 'a good bit' |
| considerably | 0.48 | literature | contested: some speaker samples rate it up with the large band (~.6); placed at the top of medium as a compromise |

## Large (0.50–0.79)

| Phrase | Dosage | Origin | Note |
| --- | --- | --- | --- |
| even more | 0.50 | interpolated | composition: 'even' amplifies an implied comparison; context-dependent, mid-scale by convention here |
| decidedly | 0.50 | interpolated |  |
| a bunch | 0.52 | interpolated | informal AmE |
| particularly | 0.52 | interpolated |  |
| deeply | 0.54 | interpolated | formal/emotional register |
| very | 0.55 | anchor |  |
| significantly | 0.55 | literature | also a statistical term of art; dosage sense only here |
| so | 0.55 | interpolated | bare 'so' as intensifier; also an elongation base ('sooo') |
| ever so much | 0.55 | interpolated | BrE composition |
| uncommonly | 0.55 | interpolated | dated/literary |
| strongly | 0.57 | literature |  |
| awfully | 0.58 | interpolated | dated BrE intensifier; semantically bleached |
| a load | 0.58 | interpolated | informal BrE, singular of 'loads' |
| a large amount | 0.58 | interpolated |  |
| terribly | 0.59 | interpolated | dated BrE intensifier; semantically bleached |
| really | 0.60 | anchor |  |
| much | 0.60 | anchor |  |
| highly | 0.60 | literature |  |
| a good deal | 0.60 | interpolated |  |
| substantially | 0.60 | literature |  |
| more and more | 0.60 | interpolated | escalating comparative; treated as a single strong dose |
| a slew | 0.60 | interpolated | informal; 'a slew more' |
| plenty | 0.61 | interpolated | informal; 'plenty more' |
| greatly | 0.62 | literature |  |
| lots | 0.62 | interpolated | informal |
| truly | 0.62 | interpolated | literary-leaning |
| so much | 0.63 | interpolated |  |
| seriously | 0.64 | interpolated | informal intensifier |
| super | 0.64 | interpolated | informal |
| a great deal | 0.65 | interpolated |  |
| a lot | 0.65 | anchor |  |
| loads | 0.65 | interpolated | informal BrE |
| oodles | 0.65 | interpolated | playful/dated informal |
| much more | 0.65 | interpolated | composition of 'much' |
| extra | 0.66 | interpolated | slang |
| a ton | 0.66 | interpolated | informal |
| a good deal more | 0.66 | interpolated | composition of 'a good deal' |
| so very | 0.66 | interpolated | composition: 'so' + 'very' |
| a boatload | 0.66 | interpolated | informal |
| bucketloads | 0.67 | interpolated | informal BrE |
| tons | 0.68 | interpolated | informal |
| heaps | 0.68 | interpolated | informal, esp. AusE/BrE |
| hecka | 0.68 | interpolated | minced variant of 'hella', NorCal AmE |
| mightily | 0.68 | interpolated | literary/dated; also Southern US |
| an awful lot | 0.68 | interpolated | BrE-leaning composition |
| a truckload | 0.68 | interpolated | informal |
| so much more | 0.68 | interpolated | composition of 'so much' |
| loads more | 0.68 | interpolated | composition of 'loads' |
| far | 0.70 | anchor | comparative frame: 'far more' |
| massively | 0.70 | interpolated |  |
| a whole lot | 0.70 | interpolated | informal |
| tremendously | 0.70 | literature |  |
| mega | 0.70 | interpolated | slang, esp. BrE youth |
| a lot more | 0.70 | interpolated | composition of 'a lot' |
| all the more | 0.70 | interpolated | idiom: 'all the more X' |
| highkey | 0.70 | interpolated | internet/AAVE-origin: openly, a lot and not hiding it |
| high key | 0.70 | interpolated | spaced variant of 'highkey' |
| mad | 0.70 | interpolated | NYC/internet slang intensifier: 'mad more X' |
| hugely | 0.71 | interpolated |  |
| tons more | 0.71 | interpolated | composition of 'tons' |
| enormously | 0.72 | literature |  |
| immensely | 0.72 | interpolated |  |
| very much more | 0.72 | interpolated | composition of 'very' + 'much' |
| hella | 0.72 | interpolated | NorCal AmE slang: 'hella more X'; an elongation base ('hellaaa') |
| wicked | 0.72 | interpolated | New England AmE intensifier |
| freaking | 0.72 | interpolated | minced-oath intensifier |
| a great deal more | 0.72 | interpolated | composition of 'a great deal' |
| a huge amount | 0.72 | interpolated |  |
| vastly | 0.73 | interpolated |  |
| a whole lot more | 0.74 | interpolated | composition of 'a whole lot' |
| way | 0.75 | anchor | informal AmE comparative frame: 'way more' |
| far more | 0.75 | interpolated | composition of 'far' |
| miles | 0.75 | interpolated | BrE comparative frame: 'miles more X' |
| exceptionally | 0.76 | literature |  |
| a hell of a lot | 0.76 | interpolated | profane informal |
| too much | 0.78 | interpolated | carries an overshoot connotation but is typed as a plain large dose |
| a shitload | 0.78 | interpolated | profane informal |
| dumb | 0.78 | interpolated | slang intensifier: 'dumb more X' |
| crazy | 0.78 | interpolated | slang intensifier: 'crazy more X'; an elongation base ('crazyyy') |

## Extreme (0.80–0.99)

| Phrase | Dosage | Origin | Note |
| --- | --- | --- | --- |
| dramatically | 0.80 | interpolated | change-focused |
| way more | 0.80 | interpolated | composition of 'way'; informal AmE |
| exceedingly | 0.80 | literature | formal |
| stupid | 0.80 | interpolated | slang intensifier: 'stupid more X' |
| laughably | 0.81 | interpolated |  |
| incredibly | 0.82 | literature |  |
| wildly | 0.82 | interpolated |  |
| unreasonably | 0.82 | interpolated |  |
| a fuckton | 0.82 | interpolated | profane informal |
| crazily | 0.83 | interpolated | informal |
| ridiculously | 0.84 | interpolated | informal |
| unbelievably | 0.84 | interpolated |  |
| absurdly | 0.84 | interpolated |  |
| thoroughly | 0.85 | literature |  |
| by far | 0.85 | interpolated | superlative/comparative frame: 'by far the most' |
| downright | 0.85 | interpolated | usually pre-adjective; emphatic |
| insanely | 0.85 | interpolated | slang-leaning |
| outrageously | 0.85 | interpolated |  |
| phenomenally | 0.86 | interpolated |  |
| drastically | 0.86 | interpolated | change-focused |
| radically | 0.86 | interpolated |  |
| obscenely | 0.86 | interpolated |  |
| extraordinarily | 0.88 | literature |  |
| utterly | 0.88 | literature |  |
| immeasurably | 0.88 | interpolated | formal |
| extremely | 0.90 | anchor |  |
| supremely | 0.90 | interpolated | formal |
| infinitely | 0.90 | interpolated | 'infinitely more X' |
| overwhelmingly | 0.91 | interpolated |  |
| absolutely | 0.92 | literature |  |
| totally | 0.92 | literature |  |
| completely | 0.95 | literature |  |
| entirely | 0.95 | literature |  |
| fully | 0.95 | literature |  |
| all the way | 0.95 | interpolated | idiom |
| to the max | 0.96 | interpolated | slang |
| completely and utterly | 0.97 | interpolated | composition: stacked absolutes |
| as much as possible | 0.98 | interpolated | idiom; ceiling of the scale |
| maximally | 0.98 | interpolated | formal/technical |

## Postposed (frame: direction first, suffix after)

These never lead a clause; they follow the direction, and `af` brings
its own frame with no “more” at all (“metal af”). The parser strips
one postposed suffix before matching the rest of the clause. A clause
with both a leading and a postposed intensifier takes the larger dose.

| Phrase | Dosage | Origin | Note |
| --- | --- | --- | --- |
| by a hair | 0.05 | interpolated | postposed margin phrase: 'more metal by a hair' |
| by a whisker | 0.05 | interpolated | postposed margin phrase; informal |
| by a mile | 0.80 | interpolated | postposed margin phrase: 'more metal by a mile' |
| as hell | 0.82 | interpolated | postposed: 'metal as hell', 'more metal as hell' |
| by miles | 0.83 | interpolated | postposed margin phrase; BrE |
| af | 0.85 | interpolated | postposed suffix intensifier with its own frame, no 'more': 'metal af'; variant spelling 'asf' |

## Spelling aliases

Misspellings and clipped spellings people actually type, pointing at
the canonical entry whose magnitude they copy. They are in the parser
table like any other phrase; the alias relationship lives here and in
the JSON (`alias_of`).

| Phrase | Dosage | Alias of | Note |
| --- | --- | --- | --- |
| barly | 0.02 | barely | misspelling of 'barely' |
| slighly | 0.10 | slightly | misspelling of 'slightly' |
| slighty | 0.10 | slightly | misspelling of 'slightly' |
| a lil bit | 0.12 | a little bit | clipped spelling of 'a little bit' |
| lil | 0.15 | a little | clipped spelling of 'little', constant in typed text |
| somewat | 0.30 | somewhat | misspelling of 'somewhat' |
| prety | 0.45 | pretty | misspelling of 'pretty' |
| verry | 0.55 | very | misspelling of 'very' |
| realy | 0.60 | really | misspelling of 'really'; also where elongation collapse of 'reallyyy' lands |
| relly | 0.60 | really | misspelling of 'really' |
| seriusly | 0.64 | seriously | misspelling of 'seriously' |
| alot | 0.65 | a lot | the classic misspelling of 'a lot' |
| a lott | 0.65 | a lot | misspelling of 'a lot' |
| hela | 0.72 | hella | misspelling of 'hella'; also where elongation collapse of 'hellaaa' lands |
| incredably | 0.82 | incredibly | misspelling of 'incredibly' |
| asf | 0.85 | af | variant spelling of 'af'; same postposed frame |
| extemely | 0.90 | extremely | misspelling of 'extremely' |
| extremly | 0.90 | extremely | misspelling of 'extremely' |
| absolutly | 0.92 | absolutely | misspelling of 'absolutely' |
| totaly | 0.92 | totally | misspelling of 'totally' |
| completly | 0.95 | completely | misspelling of 'completely' |

## Elongation

Elongated spellings are a **rule, not entries**: “wayy”, “wayyy”,
“wayyyyy” are one vocabulary item at rising doses. When the first word
of a clause carries a letter repeated 3+ times, the parser collapses
each such run toward the base spelling, looks the base up, and adds
**+0.04 per extra letter**, saturating at **0.97**. Worked examples:
“wayyy” → way (0.75) + 2 extra = 0.83; “wayyyyy” → 0.75 + 4 extra =
0.91; “sooo” → so (0.55) + 2 extra = 0.63; “reallyyy” collapses to the
alias “realy” and lands on really's 0.60 before the bonus. Base forms
that accept elongation: way, so, very, really, super, crazy, mad,
stupid, dumb, hella, far. Canonical doubles are not elongation — the
“ll” in “really” is just its spelling.

## Deliberately excluded

| Phrase | Reason |
| --- | --- |
| quite | Bare 'quite' is a downtoner in BrE ('quite good' = moderately good) and an intensifier in AmE; no single magnitude is defensible. Excluded from the parser table. |
| quite a bit / quite a lot / quite a few | Inherit the BrE/AmE split of 'quite'; excluded with it. |
| not much / not very / not at all / not in the slightest | Negation is the parser's sign machinery, not a magnitude; a negated intensifier in this table would double-negate. |
| in the slightest | Only idiomatic under negation ('not in the slightest'). |
| a couple / a few / several / many / a dozen | Count quantifiers over discrete nouns; a direction has no countable units to count. |
| half / twice / double / triple | Numeric multipliers, already expressible exactly via the symbolic % / scalar syntax. |
| dead / proper / well (intensifier senses) | BrE slang pre-adjective intensifiers ('dead good', 'well good'); they modify adjectives directly and do not compose with the 'more/less + direction' frame of this grammar. |
| more / most (bare) | Operators of the grammar itself, not magnitudes. |
| increasingly / progressively / ever more | Trend adverbs describing change over time, not a dose. |
| a mere touch | Redundant with 'a touch' at this granularity. |
| damn / bloody (intensifier senses) | Pre-adjective emphatics ('damn good', 'bloody good'); they do not compose with the 'more/less + direction' frame, the same reason as dead/proper/well. |
| worlds apart / a world apart | Describes the size of a gap between two entities, not a dose toward a direction; there is no 'more/less' frame for it. |
| deadass / no cap / fr / on god | Affirmation and sincerity markers ('seriously, I mean it'), not magnitudes; they vouch for the sentence, they do not dose it. |
| literally / actually / basically / honestly (bare) | Discourse markers. Typed constantly, but none carries a standalone dose; 'literally' as typed flags emphasis on the whole sentence, not on the direction. |
| pretty much | Near-completeness idiom ('pretty much done'); in the more/less frame it hedges the whole claim rather than dosing the direction. |
| doubly / threefold / tenfold | Multipliers, with the half/twice class: exact numeric scaling belongs to the symbolic % / scalar syntax. |
| exponentially | Growth-rate adverb, with the increasingly/progressively class: describes change over time, not a dose. |
| gonna / wanna / gotta | Auxiliary contractions marking tense and intention, not degree; 'gonna more X' is a future claim, not a dose. |
| real (adverb sense) | Typed in some dialects ('real more X') but collides head-on with operand text — 'real' begins artist and direction names; the false-positive cost beats the coverage. |
| simply (bare) | Ambiguous between downtoner ('simply a bit') and emphatic ('simply the best'); no single magnitude is defensible — the 'quite' problem in miniature. |
| the obscurity tail (bulk) | Dropped by the round-2 obscurity rule — a form that needs a footnote to be recognised is tail, not vocabulary: passing (archaic), wondrously, fearfully / frightfully (dated BrE), jolly (dated BrE), scads / gobs (dated amount nouns), a sight / a power of (dialect amount nouns), a deal (dialect amount noun), odee (hyper-local NYC slang), verily, pure (Glasgow slang intensifier), awful (adverb sense), right / plumb / powerful (dialect adverb senses), a frightful amount, monstrously. |

## 2.1 — Typed, reference-bound modifiers (research)

The numerical anchors above remain unchanged. The quantity JSON now also carries
`modifiers`: a vocabulary of scoped senses, candidate compound decompositions,
and illustrative bindings. It is not a new parser grammar or a third source of
numeric dosage values.

- Operand: a point or distribution in the shared semantic space.
- Magnitude: a signed real displacement coefficient (including overshoot).
- Modifier<T>: a transformation or constraint on explicitly referenced instances
  of T, where T is operand or magnitude. Multiple references are permitted.
  Surface position is evidence, not the binding contract. Parts of speech,
  morphology, dependency relations and attention are optional inference signals.

For a move from A toward B, use A + α(B − A), after resolving operand and magnitude
modifiers. For stacked modifiers retain application order; do not commute arbitrary
functions. Ordinary degree scaling acts on |α| before restoring its sign. Exact
multipliers have their mathematical factors; contextual modifiers have no invented
coefficients. Bounds, exactness and approximate values constrain a magnitude rather
than silently clamping it. Operand restrictions require appropriate grounding and
metadata; a missing attribute is not evidence for a replacement target.

A word can have several senses: “literally” may bind to an operand or an explicit
magnitude, or be discourse emphasis with no semantic effect. The existing exclusions
still apply to standalone quantities. “More” remains a comparative operator in the
parser; its observed compound anchor differences are not a universal modifier rule.

The compound observations reference existing input/output phrases by name, preserving
all 242 numerical anchors and their provenance. They are lexical candidates, not
verified causal decompositions or independent empirical measurements. Illustrative
scope bindings are proposed supervision, not corpus annotations. Bindings include
explicit instance references and half-open Unicode code point spans. A resolved
compound anchor already includes its modifier: do not apply that modifier twice. The current parser
continues using its existing tables; no new runtime behavior is enabled by this data.
The arithmetic test checks parity with the runtime table and validates the references.

## 2.2 — Expanded scoped vocabulary and shared evidence

25 senses / 262 unique surface forms (270 form–sense pairs) cover magnitude
constraints, relative and postposed forms, and operand time, attribute, region,
release, exclusion and focus. These are proposed sense candidates, not a list
of executable transforms. All original 242 anchor values remain unchanged.
The same form can carry multiple senses; exclusions from standalone dosage still
hold. Operand representation shapes (point, distribution, mixture, unresolved
surface) are grounding metadata, not a new arithmetic direction primitive.

Retain original casing and offsets during operand discovery; capitalization,
token shape, POS and dependencies are optional shared inputs for operand,
magnitude and scope heads. POS is neither an ontology type nor a hard scope
mask. A lowercase artist or uppercase common noun must remain possible.
Optional markup marks candidate occurrences (e.g. (((modifier)))) rather than
gold edges; train with full, partial and missing hints. Compute lexical features
on the delexicalized text and preserve raw casing separately. The annotated
examples use spans and reference IDs, not positional association.

## 2.3 — Expanded research vocabulary

34 scoped senses, 798 distinct case-folded modifier forms (814 form-sense
pairs), 46 compound candidates, 98 provisional quantity intervals and 26
sense-specific WordNet links. The original 242 runtime anchors and exclusions
are unchanged. New forms are candidate senses, not unconditional functions;
intervals are editorial weak labels, not empirical measurements, and must not
be collapsed to point targets. WordNet links preserve sense identifiers and
glosses, not numerical equivalence. Directional/ambiguous proposals were
removed after review. Use multi-label sense supervision and contextual
disambiguation; do not treat another plausible sense as a negative.

The positional evidence is external research data, kept in
../lucero/positional-priors.json with source, license, and train-only counts.
POS and syntactic distance are soft priors, not types or forced bindings.
