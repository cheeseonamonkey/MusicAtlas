# Fitting words into the music geometry

**Measured pilot · December 2026 · Not deployed.**

The current bridge identifies nearby lexical anchors and then mixes area
centroids. It is not a trained map into the actual artist coordinates.
This pilot tests such a map directly, using the quantized published
sparse profile rows and their scaled signal coordinates.

## Material

- Published snapshot: dc06b7f141ef0ca0705c; 430 distinct artist IDs,
  18,450 observed nonzero coordinate positions, 670 authored phrases.
- Inputs: the deployed Potion-base-2M quantized 64-dimensional encoder.
- Targets: normalized means of artist profiles associated with each
  authored phrase through its exemplar area(s).
- The original 10.25-million-record word harvest and SPLADE/WordNet
  raw expansions were not available. These are indirect exemplar-derived
  labels, not observed artist-level word assignments. Areas remain a
  source of supervision, not a categorical output layer.

The artist IDs and stemmed phrase families are separately split by
hash, using seeds 17, 29, 43. Training uses only training artists.
Model selection uses development phrases with training artists.
Test retrieval uses held-out phrase families against held-out artists.
Only areas with artists in both artist partitions and training phrases
are evaluated. The resulting test panels contain 55, 47 and 59 phrases;
artist pools contain 134, 123 and 119 artists. Shared/ambiguous area
labels and missing associations limit the relevance labels.

## The fitted maps

Let X contain lexical vectors, Y the actual hybrid artist coordinates,
and T the corresponding unit training targets. Ridge learns the
coordinate map minimizing squared residuals plus weight penalty,
including an intercept. The penalty is selected on development MRR.

For contrastive fitting, an orthonormal basis B of the training artist
span is obtained from the eigendecomposition of their Gram matrix.
A linear or 64-hidden-unit head predicts coefficients z; the output
is zB in the same musical coordinate system as Y. No held-out artist
contributes to B. Training minimizes multi-positive cross-entropy over
cosine scores against training artists, optionally with a cosine
alignment loss against the target. Other artists are treated as
negatives for this pilot, though absence of a label is not proof of
irrelevance. Width, alignment coefficient and checkpoint are selected
on development retrieval. The deployed soft-area bridge is reproduced
using only the training phrases and training artist centroids.

## Results

Unweighted means over the three split evaluations:

| Projection | MRR | Recall@5 |
|---|---:|---:|
| Soft area projection | 0.155 | 0.185 |
| Direct ridge fit | 0.132 | 0.136 |
| Contrastive fit | 0.133 | 0.139 |

The fitted models lose retrieval quality on this sample. We retain
the existing bridge rather than silently promote an inferior model.

In a separate diagnostic, ridge was refitted to all available data:

| Pair | Lexical cosine | Current musical cosine | Fitted musical cosine |
|---|---:|---:|---:|
| gospel / church music | .490 | .964 | .817 |
| metal / heavy metal | .813 | .958 | .913 |
| doom / doom metal | .834 | .992 | .901 |
| happy / joyful | .701 | .543 | .789 |
| dark / bright | -.100 | .044 | .202 |

Lower cosine is not unconditionally better. Near-synonyms should be
near, but not automatically identical; contrasts require independent
musical evidence to determine the appropriate distance. The diagnostic
also demonstrates an exact token-order collision in the pooled encoder
(not happy / happy not), which no downstream deterministic projection
can remove. It is not evidence that all linguistic orderings are
meaningfully distinct.

## Reproduction and next experiment

- [Collector](collect_geometry.py) reads the local base index and the
  matching published profile overlay, then invokes the exact browser
  encoder. It checks the artist-order block directory and byte ranges.
  Collection is snapshot-dependent; use the saved inputs for the exact
  original run.
- [Fit and evaluation](fit_geometry.py) uses NumPy, SciPy, NLTK,
  scikit-learn and PyTorch; run with OPENBLAS_NUM_THREADS=1 and
  OMP_NUM_THREADS=1. The exact original result was reproduced
  byte-for-byte. [Complete results](geometry-fit-results.json).
- VPS cache: .cache/grounding/ (artist-points.npz, artists.json,
  text-vectors.json, ridge-*.npz, contrastive-*.pt). Checkpoints and
  training matrices are not committed to the web payload.

Input SHA-256:
```
0e7d88adb0beb7d29e6788ce90ca44050d18c594bbe55e252587050e04be4c37  artists.json
871d53b1d8a0357f91a946c11c87c657e6571c4e3b8dbeb526923462607b1676  artist-points.npz
930ec973a21b550e03aae8c58737435e105818516c718de87a0c4264d3c02493  text-vectors.json
```

The next fit needs independent, directly artist-anchored words (including
the CC0 recording descriptors), weighted for evidence strength and
source provenance. Recover the raw differentiation supervision and
use it alongside coordinate/retrieval loss; do not just make unrelated
points farther apart. License-fenced records must not be silently
included in a distributed model. A phrase-order-sensitive lexical
encoder is also necessary for scope-sensitive targets. Reassess on
artist-, phrase-, and source-disjoint panels with a fixed candidate
universe before replacing the runtime. The geometry itself should
remain the target; suggestions and genre labels are not the output
vocabulary.
