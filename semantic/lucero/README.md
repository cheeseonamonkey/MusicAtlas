# Lucero

Experimental compact semantic compiler. 112,236 learned parameters:
4,418 span detector + 107,818 compiler including the factorized lexical
table. Token map, tokenizer, external POS tagger, and dictionaries are
not included in this parameter count.

```sh
python -m pip install -r semantic/lucero/requirements.txt
python -m nltk.downloader averaged_perceptron_tagger_eng
python semantic/lucero/inference.py 'Radiohead but a bit more like ABBA'
```

The tokenizer is fetched from the pinned
[minishlab/potion-base-2M](https://huggingface.co/minishlab/potion-base-2M/tree/389b9f64be5aa4ae7a6bc6fe95ef20ce485ae5da)
revision (MIT, MinishLab / Model2Vec); pass `--tokenizer PATH` for offline
use. The compressed lexical factors derive from that model.
The external POS tagger is NLTK's averaged perceptron tagger.

`Lucero.parse(text)` returns a proposal containing original character
offsets, candidate roles, target/magnitude links, signed dose estimates,
and modifier bindings, or abstains. It does not return a resolved AST:
artist identity, lexical/numeric evidence, contextual modifier transforms,
and complete-query validation must still be applied. No proposal is
automatically executed. The web parser continues to own explicit syntax
and the existing graph evaluator owns geometry. The Python model is not
automatically loaded by the browser.

The checkpoint names and hashes correspond to the selected artifacts in
[the measured research results](../../research/lucero/compact-compiler-results.json).
The experimental training sources/data are retained in the VPS research
cache. See [training guide](../../research/lucero/LUCERO-SFT-GUIDE.md)
for limitations, including synthetic template bias and missing full
word grounding. This is an initial runnable implementation, not a
production-calibrated parser.
