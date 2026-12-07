"""Additional training tasks: exact scalar expressions, real dependency trees,
and sense-aware word associations. No changes to production dosage anchors.
Run: python research/lucero/build_quantity_tasks.py OUT --ud UD_DIRECTORY
"""
import argparse
from collections import Counter, defaultdict
from fractions import Fraction
import hashlib
import json
from pathlib import Path
import random
import re
from build_supplement import read, pools, Builder
from positional_priors import sentences

# Numeric operand values are disjoint across the splits; test templates also held out.
FRAMES = {
    "train": [
        ("{a}% more", lambda a,b:a/100), ("{a}% less",lambda a,b:-a/100),
        ("negative {a} percent",lambda a,b:-a/100),
        ("positive {a} percent",lambda a,b:a/100),
        ("half of {a}%",lambda a,b:a/200),("twice the dose of {a}%",lambda a,b:a/50),
        ("three times {a} percent",lambda a,b:3*a/100),
        ("{a}% plus {b} percentage points",lambda a,b:(a+b)/100),
        ("{a}% minus {b} percentage points",lambda a,b:(a-b)/100),
        ("increase {a}% by {b} percent of itself",lambda a,b:a/100*(1+b/100)),
        ("decrease {a}% by {b} percent of itself",lambda a,b:a/100*(1-b/100)),
        ("{a}% of {b}%",lambda a,b:a*b/10000),
        ("{a}% in the opposite direction",lambda a,b:-a/100),
    ],
    "dev": [("{a}% more",lambda a,b:a/100),("{a}% less",lambda a,b:-a/100),
            ("half of {a}%",lambda a,b:a/200),
            ("{a}% plus {b} percentage points",lambda a,b:(a+b)/100),
            ("{a}% minus {b} percentage points",lambda a,b:(a-b)/100),
            ("increase {a}% by {b} percent of itself",lambda a,b:a/100*(1+b/100)),
            ("{a}% of {b}%",lambda a,b:a*b/10000)],
    "test": [("{a}% more",lambda a,b:a/100),("{a}% less",lambda a,b:-a/100),
             ("half of {a}%",lambda a,b:a/200),
             ("{a}% plus {b} percentage points",lambda a,b:(a+b)/100),
             ("{a}% minus {b} percentage points",lambda a,b:(a-b)/100),
             ("increase {a}% by {b} percent of itself",lambda a,b:a/100*(1+b/100)),
             ("{a}% of {b}%",lambda a,b:a*b/10000)],
    "novel": [("a dose of {a} percent in reverse",lambda a,b:-a/100),
              ("one half of {a} percent",lambda a,b:a/200),
              ("add {b} percentage points to {a}%",lambda a,b:(a+b)/100),
              ("subtract {b} percentage points from {a}%",lambda a,b:(a-b)/100),
              ("multiply {a}% by {b}%",lambda a,b:a*b/10000)],
}
# Additional linguistic diversity; challenge frames are never used for training
# or selection, and are distinct from the already-inspected novel diagnostic.
FRAMES["paraphrase"]=[
    ("a negative dosage of {a}%",lambda a,b:-a/100),
    ("{a} percent away",lambda a,b:-a/100),
    ("halve the amount of {a}%",lambda a,b:a/200),
    ("50 percent of {a}%",lambda a,b:a/200),
    ("double a dose of {a} percent",lambda a,b:2*a/100),
    ("multiply the dose {a}% by three",lambda a,b:3*a/100),
    ("{a} percent with an additional {b} percentage points",lambda a,b:(a+b)/100),
    ("take {b} percentage points off {a}%",lambda a,b:(a-b)/100),
    ("{a}% raised by {b}% of that amount",lambda a,b:a/100*(1+b/100)),
    ("{a}% reduced by {b}% of that amount",lambda a,b:a/100*(1-b/100)),
    ("the product of {a}% and {b}%",lambda a,b:a*b/10000),
]
# Exclude fixed digits in the phrasing, so input extraction has no hidden operands.
FRAMES["paraphrase"].pop(3)
FRAMES["challenge"]=[
    ("reverse a magnitude of {a}%",lambda a,b:-a/100),
    ("take half the dose of {a} percent",lambda a,b:a/200),
    ("raise {a}% by {b} percentage points",lambda a,b:(a+b)/100),
    ("lower {a}% by {b} percentage points",lambda a,b:(a-b)/100),
    ("{a} percent multiplied by {b} percent",lambda a,b:a*b/10000),
]
def numeric_rows(split,count,seed):
    rng=random.Random(seed)
    residues={"train":set(range(8)),"dev":{8},"test":{9},"novel":{9},"paraphrase":set(range(8)),"challenge":{9}}[split]
    values=[Fraction(i) for i in range(0,301) if i%10 in residues]
    frames=FRAMES[split];seen=set();rows=[]
    for _ in range(count*100):
        if len(rows)==count:break
        frame,fn=rng.choice(frames);a,b=rng.choices(values,k=2)
        text=frame.format(a=int(a),b=int(b))
        if text in seen:continue
        seen.add(text);v=fn(a,b)
        rows.append({"task":"magnitude-exact","split":split,"text":text,"alpha":float(v),
                     "exact_fraction":[v.numerator,v.denominator],"template":frame,
                     "source":"calculated rational arithmetic","fence":"research",
                     "status":"synthetic-exact"})
    assert len(rows)==count, (split,len(rows),count)
    return rows

def dependency_rows(path,split):
    for index,tokens in enumerate(sentences(path)):
        ids={int(r[0]):i for i,r in enumerate(tokens)}
        # Tokenized representation is gold token boundaries, not raw reconstructed text.
        yield {"task":"dependency","split":split,"id":f"ewt-{split}-{index}",
               "tokens":[r[1] for r in tokens],"pos":[r[3] for r in tokens],
               "heads":[ids[int(r[6])] if int(r[6]) in ids else -1 for r in tokens],
               "relations":[r[7] for r in tokens],
               "source":"UD English-EWT r2.17","license":"CC-BY-SA-4.0","fence":"research"}

def word_rows():
    from nltk.corpus import wordnet as wn
    # Preserve area associations and distinguish descriptor contrasts without
    # inventing geometric distances or copying a genre tag to every artist.
    _,_,genres=pools()
    inverse=defaultdict(set)
    for g in genres:
        for word in g["descriptors"]:inverse[word.casefold()].add(g["id"])
    allowed={g["id"] for g in genres}
    for g in genres:
        words=sorted(set(g["descriptors"]))
        for i,w in enumerate(words):
            for v in words[i+1:]:
                yield {"task":"descriptor-coarea","split":"train","phrases":[w,v],"area":g["id"],
                       "status":"shared-area-not-synonyms","source":"research/lexicon/genres.json","fence":"research"}
    for word,areas in sorted(inverse.items()):
        # Keep sense IDs and relations separate from the area's authored association.
        # No head-word fallback: a multiword phrase must actually have a WordNet entry.
        senses=wn.synsets(word.replace(" ","_"))
        for syn in senses:
            yield {"task":"word-sense-candidate","split":"train","phrase":word,
                   "synset":syn.name(),"pos":syn.pos(),"gloss":syn.definition(),
                   "lemmas":sorted({l.name().replace("_"," ") for l in syn.lemmas()}),
                   "hypernyms":sorted(x.name() for x in syn.hypernyms()),
                   "similar_to":sorted(x.name() for x in syn.similar_tos()),
                   "antonyms":sorted({a.name().replace("_"," ") for l in syn.lemmas() for a in l.antonyms()}),
                   "source":"Princeton WordNet 3.0","status":"unresolved-sense-candidate",
                   "fence":"research"}
        yield {"task":"word-area-distribution","split":"train","phrase":word,
               "areas":sorted(areas),"status":"observed-lexicon-support",
               "source":"research/lexicon/genres.json","fence":"research"}
    for g in genres:
        for contrast in g.get("contrasts",[]):
            if not isinstance(contrast,dict):continue
            # Preserve the authored contrast object, only when its target is allowed.
            target=contrast.get("against")
            if target in allowed:
                yield {"task":"area-contrast","split":"train","area":g["id"],"contrast":contrast,
                       "source":"research/lexicon/genres.json","fence":"research"}
    lex=read("quantity-lexicon.json")
    for row in lex["modifiers"]["observations"]:
        yield {"task":"compound-candidate","split":"train",**row,
               "source":"research/lexicon/quantity-lexicon.json","fence":"research"}

def movement_rows(count=6000, seed=81):
    """Paired surface/placeholder views; explicitly disambiguated reference modes.
    Common-origin sums are an exploratory operation, not a shipped grammar rule.
    """
    artists,areas,_=pools();rng=random.Random(seed);seen=set();i=0
    while i<count:
        origin=rng.choice(artists)
        first,second=rng.sample([x for x in artists+areas if x["name"].casefold()!=origin["name"].casefold()],2)
        if first["name"].casefold()==second["name"].casefold():continue
        a,b=(rng.choice((10,20,25,40,50,75,100,125,150,175)) for _ in range(2))
        # Use explicit semantic references, not positional inference labels.
        style=rng.choice(("sequential","common-origin","same-dose","half-dose","repeat-target","opposite-dose"))
        c=Builder()
        def text(t):c.literal(t)
        def operand(x,k):c.span(x["name"],k,"origin" if k=="o0" else "target")
        def mag(n,k):c.span(f"{n}%",k,"magnitude")
        text("Starting from ");operand(origin,"o0");text(", move ");mag(a,"m1");text(" toward ");operand(first,"o1")
        refs=[];mode="sequential";target2="o2";beta=Fraction(b,100)
        if style=="common-origin":
            mode="common-origin-sum";text("; independently from the same starting point, move ");mag(b,"m2");text(" toward ");operand(second,"o2");text("; add the two displacement vectors")
        elif style=="sequential":
            text(", then from the result move ");mag(b,"m2");text(" toward ");operand(second,"o2")
        elif style=="repeat-target":
            text(", then from the result move ");mag(b,"m2");text(" toward ");c.span("the same target","r2","operand-reference")
            target2="o1";refs.append({"span_ref":"r2","ref":"o1"})
        else:
            text(", then from the result move ")
            phrase={"same-dose":"the same amount","half-dose":"half that amount","opposite-dose":"the same amount"}[style]
            c.span(phrase,"m2","magnitude-reference");refs.append({"span_ref":"m2","ref":"m1","factor":.5 if style=="half-dose" else 1})
            beta=Fraction(a,200 if style=="half-dose" else 100)
            if style=="opposite-dose":beta=-beta;text(" away from ")
            else:text(" toward ")
            operand(second,"o2")
        if c.text in seen:continue
        seen.add(c.text)
        by={x["id"]:x for x in c.spans}
        assert len(by)==len(c.spans) and all(c.text[s["span"][0]:s["span"][1]]==s["surface"] for s in c.spans)
        moves=[{"target_ref":"o1","magnitude_ref":"m1","alpha":a/100},{"target_ref":target2,"magnitude_ref":"m2","alpha":float(beta)}]
        assert all(m["target_ref"] in by and m["magnitude_ref"] in by for m in moves)
        assert all(r["span_ref"] in by and r["ref"] in by for r in refs)
        # Replace only operand surfaces. Keep raw spelling/case in the original view.
        masked=c.text
        for span in reversed(c.spans):
            if span["role"] in ("origin","target"):
                l,r=span["span"];masked=masked[:l]+"{{{OPERAND_"+span["id"][1:]+"}}}"+masked[r:]
        row={"task":"movement-reference","split":"train","id":f"move-{i:06d}","text":c.text,
             "masked_text":masked,"spans":c.spans,"references":refs,"mode":mode,"phenomenon":style,
             "operands":{"o0":origin,"o1":first,**({"o2":second} if target2=="o2" else {})},
             "moves":moves,"source":"explicit synthetic arithmetic","fence":"research",
             "status":"proposed-common-origin-operation" if mode!="sequential" else "synthetic-exact"}
        if target2=="o1":
            row["effective_alpha"]=float(Fraction(a,100)+beta-Fraction(a,100)*beta)
        yield row;i+=1

def main():
    p=argparse.ArgumentParser();p.add_argument("output",type=Path);p.add_argument("--ud",type=Path,required=True);a=p.parse_args()
    a.output.mkdir(parents=True,exist_ok=True)
    stats={};hashes={}
    def write(name,rows):
        counts=Counter()
        with (a.output/name).open("w") as f:
            for r in rows:
                counts[r["task"]]+=1
                f.write(json.dumps(r,ensure_ascii=False)+"\n")
        stats[name]=dict(counts);hashes[name]=hashlib.sha256((a.output/name).read_bytes()).hexdigest()
    all_text=set()
    for split,n,seed in [("train",40000,71),("dev",1600,72),("test",1600,73),("novel",1600,74),("paraphrase",8000,75),("challenge",1600,76)]:
        rows=numeric_rows(split,n,seed)
        assert not all_text.intersection(r["text"] for r in rows)
        all_text.update(r["text"] for r in rows)
        if split=="paraphrase":
            for row in rows:row["split"]="train";row["augmentation"]="paraphrase-family"
        write(f"magnitude-{split}.jsonl",rows)
    for split in ("train","dev","test"):
        write(f"dependency-{split}.jsonl",dependency_rows(a.ud/(split+".conllu"),split))
    write("word-relations-train.jsonl",word_rows())
    write("movement-train.jsonl",movement_rows())
    out={"counts":stats,"sha256":hashes,"ud_source":"https://github.com/UniversalDependencies/UD_English-EWT/tree/r2.17","ud_sha256":{s:hashlib.sha256((a.ud/(s+".conllu")).read_bytes()).hexdigest() for s in ("train","dev","test")},"numeric_policy":"disjoint integer operands by residue; novel is unseen wording, shares test operand pool; exact rational labels; not human-calibrated lexical doses"}
    (a.output/"manifest.json").write_text(json.dumps(out,indent=2)+"\n")
    print(json.dumps(stats,indent=2))
if __name__=="__main__":main()
