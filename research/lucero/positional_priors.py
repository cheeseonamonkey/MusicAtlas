"""Soft grammatical distance priors from UD English-EWT r2.17 (CC BY-SA 4.0).

python research/lucero/positional_priors.py DIRECTORY OUTPUT
DIRECTORY has train.conllu, dev.conllu and test.conllu. Gold dependencies
are auxiliary training targets, not inference features.
"""
import argparse
from collections import Counter, defaultdict
import hashlib
import json
from pathlib import Path

RELATIONS = {"amod", "advmod", "nummod", "compound", "cc", "conj", "case",
             "det", "acl", "nmod", "obl", "nsubj", "obj", "mark"}
BUCKETS = ("left_far", "left_3_5", "left_2", "left_1",
           "right_1", "right_2", "right_3_5", "right_far")


def bucket(distance):
    a = abs(distance)
    return ("right_" if distance > 0 else "left_") + (
        str(a) if a <= 2 else "3_5" if a <= 5 else "far")


def sentences(path):
    rows = []
    with path.open() as f:
        for line in f:
            if not line.strip():
                if rows:
                    yield rows
                    rows = []
            elif not line.startswith("#"):
                fields = line.rstrip("\n").split("\t")
                if fields[0].isdigit():
                    rows.append(fields)
    if rows:
        yield rows


def edges(path):
    for sentence in sentences(path):
        tokens = {int(r[0]): r for r in sentence}
        for i, r in tokens.items():
            h = int(r[6])
            rel = r[7].split(":")[0]
            if h in tokens and rel in RELATIONS:
                yield r[3], tokens[h][3], rel, bucket(h-i), r[2].lower()


def main():
    p = argparse.ArgumentParser()
    p.add_argument("directory", type=Path)
    p.add_argument("output", type=Path)
    a = p.parse_args()
    counts = defaultdict(Counter)
    relation_counts = defaultdict(Counter)
    degree = Counter()
    for dep, head, rel, b, lemma in edges(a.directory/"train.conllu"):
        counts[(dep, head)][b] += 1
        relation_counts[(rel, dep, head)][b] += 1
        if rel == "advmod" and head in {"ADJ", "ADV"} and dep == "ADV":
            degree[lemma] += 1
    global_counts = sum(counts.values(), Counter())
    def right(c):
        return sum(v for k,v in c.items() if k.startswith("right"))
    report = {}
    for split in ("dev", "test"):
        total = correct = baseline = 0
        for dep, head, rel, b, _ in edges(a.directory/(split+".conllu")):
            c = counts.get((dep, head), global_counts)
            correct += (right(c)*2 >= sum(c.values())) == b.startswith("right")
            baseline += (right(global_counts)*2 >= sum(global_counts.values())) == b.startswith("right")
            total += 1
        report[split] = {"edges": total, "pos_pair_side_accuracy": correct/total,
                         "majority_side_accuracy": baseline/total}
    def serialize(data):
        return {"|".join(k): {"n": sum(v.values()), "counts": [v[b] for b in BUCKETS]}
                for k,v in sorted(data.items()) if sum(v.values()) >= 5}
    out = {"source": "https://github.com/UniversalDependencies/UD_English-EWT/tree/r2.17",
           "license": "CC-BY-SA-4.0", "fence": "research", "train_edges": sum(global_counts.values()),
           "source_sha256": {s: hashlib.sha256((a.directory/(s+".conllu")).read_bytes()).hexdigest()
                             for s in ("train","dev","test")},
           "distance_definition": "head token index minus dependent token index",
           "buckets": BUCKETS, "smoothing": "add one per bucket; back off to pooled POS or global",
           "pos_pairs": serialize(counts), "relation_pos_pairs": serialize(relation_counts),
           "degree_adverb_counts": dict(degree.most_common()), "evaluation": report}
    a.output.write_text(json.dumps(out, indent=2)+"\n")
    print(json.dumps({"train_edges":out["train_edges"],"evaluation":report,
                      "degree_adverbs":degree.most_common(35)},indent=2))

if __name__ == "__main__":
    main()
