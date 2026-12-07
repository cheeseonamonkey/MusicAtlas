"""Build a separate, train-only Lucero supplement, not a replacement for corpus v1.

Uses only repository lexicons and explicit arithmetic semantics. Emits JSONL
with typed span/reference supervision, plus separate lexical/grounding records.
No inferred artist/track descriptor assignments or fabricated geometry.
"""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path
import random
import re

ROOT = Path(__file__).resolve().parents[2]
LEX = ROOT / "research/lexicon"
HOLDOUT_NAMES = {"pinkfong", "hatsune miku", "sean carroll", "clare perrott",
                 "microdoser", "the wiggles"}
HOLDOUT_FAMILIES = {"blues", "country"}


def read(name):
    return json.loads((LEX/name).read_text())


def artist_allowed(row):
    return (row.get("resolution") == "exact" and row.get("in_snapshot")
            and not row.get("ambiguity_note") and row.get("mbid")
            and row["name_as_in_lexicon"].casefold() not in HOLDOUT_NAMES
            and int(hashlib.md5(row["mbid"].encode()).hexdigest(), 16) % 97 >= 8)


def pools():
    genres = [g for g in read("genres.json")["genres"] if g["family"] not in HOLDOUT_FAMILIES]
    resolved = read("exemplars-mbid.json")["concepts"]
    artists = {}
    for g in genres:
        for row in resolved.get(g["id"], []):
            if artist_allowed(row):
                artists[row["mbid"]] = {"ref": row["mbid"], "name": row["name_as_in_lexicon"], "kind": "artist"}
    areas = [{"ref": g["id"], "name": g["prefLabel"], "kind": "concept"} for g in genres]
    return list(artists.values()), areas, genres


class Builder:
    def __init__(self):
        self.text = ""
        self.spans = []
    def literal(self, text):
        self.text += text
    def span(self, text, id, role):
        start = len(self.text)
        self.text += text
        self.spans.append({"id": id, "role": role, "span": [start,len(self.text)], "surface": text})


def render(spec, row_id, parent=None, mutation=None):
    b = Builder()
    origin = spec["origin"]
    targets = spec["targets"]
    doses = spec["doses"]
    modifier = spec.get("modifier")
    refs = []
    def operand(index):
        item = origin if index == 0 else targets[index-1]
        id = f"o{index}"
        if modifier and modifier["scope"]=="operand" and id in modifier["refs"] and modifier["placement"]=="before":
            b.span(modifier["form"], "q0", "modifier")
            b.literal(" ")
        b.span(item["name"], id, "origin" if index == 0 else "target")
        if modifier and modifier["scope"]=="operand" and id in modifier["refs"] and modifier["placement"]=="after":
            b.literal(" ")
            b.span(modifier["form"], "q0", "modifier")
    def dose(index):
        d = doses[index-1]
        id = f"m{index}"
        if modifier and modifier["scope"]=="magnitude" and id in modifier["refs"] and modifier["placement"]=="before":
            b.span(modifier["form"], "q0", "modifier")
            b.literal(" ")
        surface = d["surface"] if spec["template"] == "comparative" else f"{round(d['value']*100)}%"
        b.span(surface, id, "magnitude")
        if modifier and modifier["scope"]=="magnitude" and id in modifier["refs"] and modifier["placement"]=="after":
            b.literal(" ")
            b.span(modifier["form"], "q0", "modifier")
    def move(index, style):
        sign = doses[index-1]["sign"]
        if style == "comparative":
            dose(index); b.literal(" more like " if sign>0 else " less like "); operand(index)
        elif style == "postposed":
            b.literal("more like " if sign>0 else "less like "); operand(index); b.literal(" by "); dose(index)
        else:
            b.literal("toward " if sign>0 else "away from "); operand(index); b.literal(" by "); dose(index)
    template = spec["template"]
    if template == "origin-last":
        for i in range(1,len(targets)+1):
            if i>1:b.literal(", then ")
            move(i,"direction")
        b.literal(", starting from ");operand(0)
    elif template == "origin-middle" and len(targets)==2:
        move(1,"direction");b.literal(", starting from ");operand(0);b.literal(", then ");move(2,"direction")
    else:
        operand(0)
        b.literal(" but " if template=="comparative" else ": ")
        for i in range(1,len(targets)+1):
            if i>1:b.literal(", then ")
            move(i,"comparative" if template=="comparative" else "postposed")
    if modifier and modifier["placement"]=="collective":
        b.literal("; both targets should be " if modifier["scope"]=="operand" else "; both amounts should be ")
        b.span(modifier["form"],"q0","modifier")
    if modifier:
        refs.append({"modifier":"q0","sense":modifier["sense"],"refs":modifier["refs"]})
    # Exact signed alpha only where known. Operand modifiers and constraints
    # retain typed unresolved semantics; no fake transformed point or scalar.
    moves=[]
    for i,(target,d) in enumerate(zip(targets,doses),1):
        row={"target":{"points":[dict(target,weight=1.0)]},"alpha":d["sign"]*d["value"],
             "operand_ref":f"o{i}","magnitude_ref":f"m{i}"}
        if modifier and f"o{i}" in modifier["refs"]:
            row["operand_modifier"]="q0"
            row["grounding_status"]="unresolved-transform"
        if modifier and f"m{i}" in modifier["refs"]:
            row["magnitude_modifier"]="q0"
            if modifier["sense"]!="magnitude.exact":
                row["alpha_prior"]=row.pop("alpha")
                row["magnitude_status"]="unresolved-constraint"
        moves.append(row)
    return {"id":row_id,"text":b.text,"split":"train","task":"semantic-spans",
            "source":"MusicAtlas synthetic supplement","status":"synthetic",
            "fence":"research",
            "template":template,"spans":b.spans,"bindings":refs,
            "graph":{"base":origin,"moves":moves},"parent_id":parent,"mutation":mutation}


def validate(row):
    text=row["text"]; spans=row["spans"]; by={s["id"]:s for s in spans}
    assert len(by)==len(spans)
    assert len([s for s in spans if s["role"]=="origin"])==1
    operands=[s["surface"].casefold() for s in spans if s["role"] in {"origin","target"}]
    assert len(set(operands))==len(operands)
    end=0
    for s in spans:
        a,b=s["span"]
        assert end<=a<b<=len(text) and text[a:b]==s["surface"]
        end=b
    for binding in row["bindings"]:
        assert by[binding["modifier"]]["role"]=="modifier"
        scope=binding["sense"].split(".")[0]
        assert all(by[x]["role"]==("magnitude" if scope=="magnitude" else "target") for x in binding["refs"])
    for move in row["graph"]["moves"]:
        assert by[move["operand_ref"]]["role"]=="target"
        assert by[move["operand_ref"]]["surface"]==move["target"]["points"][0]["name"]
        assert by[move["magnitude_ref"]]["role"]=="magnitude"
        assert ("alpha" in move) != ("alpha_prior" in move)
        surface=by[move["magnitude_ref"]]["surface"]
        if re.fullmatch(r"\d+%",surface):
            assert abs(abs(move.get("alpha",move.get("alpha_prior")))-int(surface[:-1])/100)<1e-9


def generate(count, rng, lex, artists, areas):
    # Preserve exact source anchors. Compound and postposed anchors need
    # dedicated grammar, so do not blindly append another comparative.
    quantities=[e for e in lex["entries"] if not e.get("frame") and "more" not in e["phrase"].split()
                and e["origin"]!="alias" and e["phrase"] not in {"a rung","a step","a notch","freaking","dumb","stupid","mad","crazy","a large amount","a small amount","a moderate amount","to the max","all the way","as much as possible","completely and utterly","so","ever so","pretty","extra","high key","low key","highkey","lowkey"}]
    # Hand-screened modifier frames for unambiguous scope supervision.
    attrs=["acoustic","instrumental","live","unplugged","orchestral","electronic",
           "distorted","studio","solo","remastered"]
    temporal=["early","late","classic","vintage","modern","pre-2010","post-2010"]
    by={s["id"]:set(s["forms"]) for s in lex["modifiers"]["entries"]}
    assert set(attrs)<=by["operand.attribute"] and set(temporal)<=by["operand.temporal"]
    for _ in range(count):
        origin=rng.choice(artists)
        pool=artists+areas
        targets=[]
        for _ in range(rng.choice((1,2,2))):
            used={x["name"].casefold() for x in [origin]+targets}
            targets.append(rng.choice([x for x in pool if x["name"].casefold() not in used]))
        template=rng.choices(("comparative","postposed","origin-last","origin-middle"),weights=(6,2,1,1))[0]
        if len(targets)==1 and template=="origin-middle":template="origin-last"
        modifier=None
        doses=[]
        for target in targets:
            if rng.random()<.25:
                value=rng.choice((.05,.1,.25,.5,.75,1.,1.25,1.5,1.8))
                surface=f"{round(value*100)}%"
            else:
                q=rng.choice(quantities);surface=q["phrase"];value=q["magnitude"]
            doses.append({"surface":surface,"value":value,"sign":rng.choice((-1,1))})
        if rng.random()<.55:
            kind=rng.choice(("attribute","temporal","approximate","collective"))
            i=rng.randrange(len(targets))+1
            if kind in ("attribute","temporal","collective"):
                # Collective uses predicates suitable for both targets.
                forms=temporal if kind=="temporal" else (["acoustic","instrumental","live","unplugged"] if kind=="collective" else attrs)
                collective=kind=="collective" and len(targets)==2
                modifier={"scope":"operand","sense":"operand.temporal" if kind=="temporal" else "operand.attribute",
                          "form":rng.choice(forms),"refs":["o1","o2"] if collective else [f"o{i}"],
                          "placement":"collective" if collective else "before"}
            else:
                # Exact multipliers need a grammatical comparative target:
                # "twice 50%" is unnatural; use "twice the amount" only
                # with a supplied reference. Here use explicit approximation.
                form=rng.choice(("approximately","about","roughly","exactly"))
                sense="magnitude.exact" if form=="exactly" else "magnitude.approximate"
                doses[i-1]["surface"]=f"{round(doses[i-1]['value']*100)}%"
                doses[i-1]["value"]=round(doses[i-1]["value"]*100)/100
                modifier={"scope":"magnitude","sense":sense,"form":form,
                          "refs":[f"m{i}"],"placement":("after" if template!="comparative" and form in {"approximately","roughly"} and rng.random()<.4 else "before")}
        yield {"origin":origin,"targets":targets,"doses":doses,"template":template,"modifier":modifier}


def augment(spec, rng, artists, areas):
    # Mutations are made to the typed specification, then text/spans/graph
    # are rendered together. Never edit text while retaining stale labels.
    spec=json.loads(json.dumps(spec))
    kinds=["swap-operand","change-dose","change-polarity","rephrase"]
    if spec["modifier"]:kinds.append("drop-modifier")
    else:kinds.append("insert-modifier")
    mutation=rng.choice(kinds);i=rng.randrange(len(spec["targets"]))
    if mutation=="swap-operand":
        used={x["ref"] for x in [spec["origin"]]+spec["targets"]}
        used_names={x["name"].casefold() for x in [spec["origin"]]+spec["targets"]}
        pool=artists if spec["targets"][i]["kind"]=="artist" else areas
        spec["targets"][i]=rng.choice([x for x in pool if x["ref"] not in used and x["name"].casefold() not in used_names])
    elif mutation=="change-dose":
        d=spec["doses"][i];v=rng.choice([x for x in (.05,.25,.5,.75,1.,1.5) if x!=d["value"]])
        d.update(surface=f"{round(v*100)}%",value=v)
    elif mutation=="change-polarity":
        spec["doses"][i]["sign"]*=-1
    elif mutation=="rephrase":
        options=["comparative","postposed","origin-last"]+(["origin-middle"] if len(spec["targets"])==2 else [])
        spec["template"]=rng.choice([x for x in options if x!=spec["template"]])
    elif mutation=="drop-modifier":
        spec["modifier"]=None
    else:
        spec["modifier"]={"scope":"operand","sense":"operand.attribute","form":rng.choice(("live","acoustic","instrumental")),
                          "refs":[f"o{i+1}"],"placement":"before"}
    return spec,mutation


def recording_rows():
    """Only actual recording title/credit facts; no inferred descriptive tags."""
    seen=set()
    for path in sorted((ROOT/"corpus").glob("musicbrainz-*.jsonl")):
        for line in path.open():
            fact=json.loads(line)
            if fact["kind"]!="recording" or not fact["id"].startswith("mb:recording:"):
                continue
            credits=fact["participants"]
            if any(p["name"].casefold() in HOLDOUT_NAMES or
                   int(hashlib.md5(p["id"].encode()).hexdigest(),16)%97<8 for p in credits):
                continue
            for p in credits:
                key=(fact["id"],p["id"],p["role"])
                if key in seen:continue
                seen.add(key)
                yield {"task":"recording-credit","split":"train","phrase":fact["title"],
                       "anchor_type":"track","anchor":fact["id"].removeprefix("mb:recording:"),
                       "artist":p["id"],"artist_name":p["name"],"credit_role":p["role"],
                       "source":fact["source"],"fence":"research","status":"recorded-credit",
                       "note":"Title/credit evidence only; not a musical descriptor."}


def lexical_rows(lex, genres):
    yield from recording_rows()
    resolved=read("exemplars-mbid.json")["concepts"]
    for g in genres:
        for row in resolved.get(g["id"],[]):
            if artist_allowed(row):
                yield {"task":"artist-area-exemplar","split":"train","phrase":row["name_as_in_lexicon"],"anchor_type":"artist","anchor":row["mbid"],"area":g["id"],"source":"research/lexicon/exemplars-mbid.json","status":"verified-exact-snapshot-exemplar","fence":"research"}
    for g in genres:
        for role,forms in (("label",[g["prefLabel"]]),("alias",g["altLabels"]),("descriptor",g["descriptors"])):
            for phrase in forms:
                yield {"task":"grounding","split":"train","phrase":phrase,"anchor_type":"area","anchor":g["id"],
                       "association":role,"source":"research/lexicon/genres.json","fence":"research",
                       "license":"See source lexicon and LEXICON-DESIGN.md; verify before release.",
                       "status":"lexicon-association","note":"Area association, not an individual artist/track assignment."}
    for e in lex["entries"]:
        yield dict(e,task="quantity-anchor",split="train",source="research/lexicon/quantity-lexicon.json",fence="research")
    for e in lex["quantity_candidates"]:
        yield dict(e,task="quantity-interval",split="train",fence="research")
    for e in lex["quantity_sense_links"]:
        yield dict(e,task="sense-relation",split="train")
    for e in lex["modifiers"]["entries"]:
        for form in e["forms"]:
            yield {"task":"modifier-sense-candidate","split":"train","phrase":form,"sense":e["id"],"scope":e["scope"],
                   "status":"candidate","source":"research/lexicon/quantity-lexicon.json","fence":"research"}


def main():
    p=argparse.ArgumentParser();p.add_argument("output",type=Path)
    p.add_argument("--count",type=int,default=12000);p.add_argument("--augmentation",type=float,default=.3)
    p.add_argument("--seed",type=int,default=20261207);a=p.parse_args()
    assert a.count>0 and 0<=a.augmentation<=1
    a.output.mkdir(parents=True,exist_ok=True)
    lex=read("quantity-lexicon.json");artists,areas,genres=pools();rng=random.Random(a.seed)
    specs=[];seen=set();stats=Counter()
    with (a.output/"semantic-train.jsonl").open("w") as f:
        for spec in generate(a.count*3,rng,lex,artists,areas):
            row=render(spec,f"sup-{len(specs):06d}")
            if row["text"] in seen:continue
            validate(row);seen.add(row["text"]);specs.append(spec);stats["base"]+=1
            f.write(json.dumps(row,ensure_ascii=False)+"\n")
            if len(specs)==a.count:break
        assert len(specs)==a.count
        wanted=round(a.count*a.augmentation);n=0
        parents=list(range(len(specs)));rng.shuffle(parents)
        for i in parents:
            if n==wanted:break
            for _ in range(10):
                spec,mutation=augment(specs[i],rng,artists,areas)
                row=render(spec,f"aug-{n:06d}",f"sup-{i:06d}",mutation)
                if row["text"] in seen:continue
                validate(row);seen.add(row["text"]);f.write(json.dumps(row,ensure_ascii=False)+"\n")
                stats[mutation]+=1;n+=1;break
        assert n==wanted
        stats["augmented"]=n
    # Independently re-read serialized rows and verify parent/mutation invariants.
    previous={}
    for line in (a.output/"semantic-train.jsonl").open():
        row=json.loads(line);validate(row)
        assert row["id"] not in previous
        if row["parent_id"]:
            parent=previous[row["parent_id"]]
            assert row["text"]!=parent["text"]
            assert row["graph"]["base"]==parent["graph"]["base"]
            def signature(x):
                return [(m["target"]["points"][0]["ref"],m.get("alpha",m.get("alpha_prior")))
                        for m in x["graph"]["moves"]]
            old,new=signature(parent),signature(row)
            if row["mutation"] in {"rephrase","drop-modifier","insert-modifier"}:
                assert old==new
            elif row["mutation"]=="swap-operand":
                assert sum(x[0]!=y[0] for x,y in zip(old,new))==1
                assert [x[1] for x in old]==[x[1] for x in new]
            else:
                assert sum(x!=y for x,y in zip(old,new))==1
                assert [x[0] for x in old]==[x[0] for x in new]
        previous[row["id"]]=row
    with (a.output/"lexical-train.jsonl").open("w") as f:
        unique=set()
        for row in lexical_rows(lex,genres):
            k=json.dumps(row,sort_keys=True,ensure_ascii=False)
            if k in unique:continue
            unique.add(k);stats[row["task"]]+=1;f.write(k+"\n")
    report={"seed":a.seed,"artist_pool":len(artists),"area_pool":len(areas),"counts":dict(stats),
            "split":"train supplement only; original corpus unchanged and not available here",
            "holdouts":"corpus v1 concept-family and artist-MBID rules; ambiguous exemplar matches excluded",
            "outputs":{name:hashlib.sha256((a.output/name).read_bytes()).hexdigest()
                       for name in ("semantic-train.jsonl","lexical-train.jsonl")}}
    (a.output/"manifest.json").write_text(json.dumps(report,indent=2)+"\n")
    print(json.dumps(report,indent=2))

if __name__=="__main__":
    main()
