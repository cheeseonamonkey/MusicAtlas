# The Geometry of Musical Resemblance
## Musical arithmetic in an evidence-derived artist space

**MusicAtlas — working manuscript, December 2026**

### Abstract

We investigate whether musical relationships can define a navigable resemblance
space rather than merely a graph of connections. Artist representations are
constructed from shared-neighbour profiles of a weighted musical evidence graph.
Sparse truncation preserves substantially more of the reference geometry than
the tested spectral representations. Genre exemplars form identifiable but
overlapping regions. Six personnel–genre experiments expose construction coupling:
strong reconstruction does not imply independent predictive validity. Under
disjoint relationship halves, simple saturation functions outperform a tree
benchmark on candidate neighbourhood ordering despite weak absolute prediction.
We connect these observations to an open-vocabulary arithmetic interface:
language identifies target points and doses, and geometry evaluates movements.
The language-to-space bridge is exploratory and is not claimed to solve musical
or perceptual resemblance.

### 1. Connection and resemblance

The companion [chains paper](CHAINS.md) concerns witnessed connectivity. Here
we ask what happens when the same evidence is used to construct a coordinate
system. A recording credit or cover is not an interchangeable unit of
resemblance. Our weighted adjacency W takes the maximum applicable category
weight per unordered pair: collaboration 1.0, production 0.8, membership 0.6,
professional 0.4 and cover 0.25. These are modelling priors, not learned causal
coefficients.

The reference profile of artist i is the normalised row of W², retaining
shared-neighbour coordinates. The cosine between these rows is our operational
resemblance measure, not independent human ground truth. W-row cosine and
W²-row cosine represent different kernels and are not interchangeable.

### 2. Geometry and compression

The principal geometry comparison uses 2,100 degree-stratified artists from
the 1,595,768-artist snapshot. Neighbour overlap is measured within the sample.

| Representation versus exact W² rows | RV | Mean NN@10 overlap |
|---|---:|---:|
| Sparse top-128 | 0.863 | 7.27 |
| Sparse top-96 | 0.833 | 6.98 |
| Spectral v2 | 0.183 | 0.95 |
| Neighbour rows W | 0.547 | 4.87 |

The deployment uses sparse top-96 rows, quantised with per-row scales, with a
small separate signals block. The table measures research profile geometry,
not the complete deployed hybrid system. Dense eigenvector alternatives failed
to preserve the reference as well as sparse truncation in the tested settings.

For 119 authored genre concepts and 444 name-resolved exemplars, within-area
mean cosine is 0.210 versus 0.045 between areas. Leave-one-out nearest-centroid
accuracy is 32.0% (spectral: 8.6%). This supports overlapping areas, not discrete
genre classes. Sparse mixtures reconstruct high-degree artists more effectively
than low-degree artists: missing relationship evidence cannot be repaired by
asserting a genre label.

### 3. Personnel and genre: reconstruction is not prediction

Our initial hypothesis was that personnel overlap P and genre overlap G
interact superlinearly, approximately (P × G)² times corrective terms.
The squared model did not survive fitted testing. More importantly, earlier
high-fitting variants used genre areas partly constructed from the same
relationships as the resemblance target.

Test 5 separates the underlying unordered relationship pairs into halves A
and B. Target resemblance is calculated solely from A; personnel features
and genre areas are calculated solely from B. A new artist-disjoint holdout
contains 14,355 test pairs.

| Result | Held-out R² |
|---|---:|
| Earlier partially decoupled hinge | 0.332 |
| Fully decoupled hinge | 0.074 |
| Fully decoupled trees | 0.111 |

The original interaction coefficient falls from +0.580 to +0.020, with a
reported interval crossing zero. Some personnel signal and weak genre modulation
remain; neither the squared law nor the apparent high-genre cliff is established.

Test 6 uses a fresh edge and artist split and evaluates 1,050 degree-stratified
query artists against 73,137 candidate pairs.

| Model | Coupled NDCG@10 | Decoupled NDCG@10 |
|---|---:|---:|
| Rational saturation | 0.748 | 0.286 |
| Cubic ratio | 0.716 | 0.281 |
| Additive OLS | 0.744 | 0.282 |
| Trees | 0.747 | 0.251 |

The rational function includes a saturating personnel term M/(M+ε).
The fitted ε is 0.025 in the independent regime. Candidate-pair R² is negative
for every model in that regime. Ranking gains are not calibration gains, and
these candidate-list scores are not global retrieval metrics or listener judgments.

### 4. Arithmetic: points, areas and displacement

An artist is a point x. A genre is an area represented provisionally by the
centroid of its defining exemplars. A semantic target is a separately embedded
phrase, not a genre identifier. Given target t and dose α, the operation

    x' = x + α(t − x)

moves toward the target; a negative α moves away. Sequential operations act on
the running point. Artist addition and subtraction are distinct from relative
movement. Explicit numeric doses remain fixed; verbal amounts are estimates
whose interpretation may depend on the distance between the operands.

Retrieval ranks candidate artist vectors by cosine to the computed result.
The profile-only runtime uses bounded candidates, not exhaustive global search.

### 5. Open language and grounding

The interface separates origin identification, target spans, clause relations,
magnitude interpretation and abstention. Hinges such as “but” and “if” organise
language rather than constituting mathematical operators. Completions guide
grammar and exploration; they do not delimit admissible concepts.

The research harvest comprises 10,258,016 phrase-anchor associations, across
665,311 phrases, with per-record provenance and usage fences. Artist-grounded
retrieval in the reference geometry achieved recall@50 of 12.4% in the reported
leave-one-out test; a folk-word anchor baseline achieved 18.6% in its own
candidate universe. These are not directly comparable scores. The full harvest
is not present in the public checkout.

The current browser prototype uses the MIT-licensed Potion-base-2M text embedder
(64 dimensions, quantised token table), matching each independently encoded
phrase to authored labels and descriptors. It softly combines the five highest
scoring area centroids using a temperature-scaled softmax. This is a provisional
text-to-musical-space projection; lexical similarities and blend weights are not
calibrated probabilities. If less than half the original blend mass has musical
profile evidence, evaluation stops rather than renormalising a stray anchor into
a definitive answer. This threshold is an engineering prior. It does not guarantee unique musical points for all
strings, correct negation handling or useful grounding for every novel predicate.
No arbitrary hash coordinates are used to manufacture distinctions.

### 6. Visualisation and evaluation

The local embedding projection displays the origin, target points, computed
result and retrieved artists in the same viewer as the relationship graph.
The first two of three local principal components provide the 2D view; all
three provide 3D. Evidence links and computed displacement are distinct.
Local projection is not a stable global atlas and cannot replace full-space
scores.

The evaluation agenda is to measure phrase-disjoint retrieval, context-sensitive
sense distinctions, origin and relation accuracy, compositional semantics,
calibrated magnitude, missing-evidence behaviour and human relevance. Synthetic
parser replay and distinct embeddings are implementation checks, not evidence of
perceptual validity.

### 7. Evidence and reproducibility

- [Geometry validation](../geometry/GEOMETRY-VALIDATION.md) and
  [sparse deployment design](../geometry/SPARSE-MIGRATION-DESIGN.md).
- [Personnel–genre experiments 1–6](../person-genre/README.md), including
  [fully decoupled prediction](../person-genre/PERSON-GENRE-TEST5-DECOUPLED.md)
  and [ranking](../person-genre/PERSON-GENRE-TEST6-RANKING.md).
- [Word harvest](../grounding/WORDS.md), [SPLADE expansions](../grounding/EXPANSIONS.md)
  and [language compiler experiments](../lucero/LUCERO-SFT-GUIDE.md).
- [Model card and attribution](https://huggingface.co/minishlab/potion-base-2M).
- [Corpus and code](https://github.com/cheeseonamonkey/MusicAtlas).

Original large research artifacts require archival recovery before independent
end-to-end reproduction. The reported measurements are drawn from the linked
research reports; this working manuscript is not a peer-reviewed publication.
