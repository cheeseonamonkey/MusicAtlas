"""Replace traversal projection with category-specific witnesses and temporal links."""
import argparse
from array import array

from importlib import import_module
from pathlib import Path
import orjson
index=import_module("static-index")

def build(graph,root):
    m=orjson.loads((root/"manifest.json").read_bytes())
    g=index.read_json(graph);assert g["version"]==3
    artists=g.pop("artists");evidence=g.pop("evidence");strings=g.pop("strings")
    offsets=array("I",g.pop("offsets"));adj=array("I",g.pop("adjacency"))
    assert len(artists)==m["stats"]["artist"] and g["facts"]==m["stats"]["fact"]
    assert all(a["id"]==b["id"] for a,b in zip(artists,(a for block in index.read_blocks(root,m,"artist") for a in block)))
    cats=orjson.loads((Path(__file__).resolve().parents[1]/"ontology/categories.json").read_bytes())
    bits={k:c["bit"] for c in cats.values() for k in c["kinds"]}
    from bulk_relationships import EXCLUDED
    excluded={i for i,a in enumerate(artists) if a["id"] in EXCLUDED}
    m["excluded_artists"]=[artists[i]["id"] for i in sorted(excluded)]
    m["excluded_ordinals"]=sorted(excluded)
    isolated=removed=0
    # Timeline rows are independent evidence assertions, not collapsed facts.
    # Integrate one witness per category per pair, including professional links.
    extra={}
    additions={}
    if "timeline" in m["sections"]:
        for start,block in enumerate(index.read_blocks(root,m,"timeline")):
            for j,row in enumerate(block):
                src=start*m["sections"]["timeline"]["block_size"]+j
                for dest,direction,rid,kind,begin,end,ended,attrs,source in row:
                    bit=bits.get(kind,0)
                    if not bit:continue
                    if rid not in extra:
                        extra[rid]=len(evidence)+len(extra)
                        additions[extra[rid]]=[kind,kind,source]
    assert len(evidence)+len(extra)<=2**26  # witness ids pack as (w<<5)|bit into int32 (H2)
    # Read the timeline again in lockstep with the topology blocks; no full extra adjacency map.
    timeline=(row for block in index.read_blocks(root,m,"timeline") for row in block) if "timeline" in m["sections"] else iter(())
    for name in ("topology","witness"):
        for old in root.glob(name+"-*.bin"):old.unlink()
    topo=index.Pack(root,"topology");directed=0
    for start in range(0,len(artists),index.EDGES):
        block=[]
        for i in range(start,min(start+index.EDGES,len(artists))):
            row=adj[offsets[i]:offsets[i+1]]
            pairs={(row[j],evidence[row[j+1]][3]):row[j+1] for j in range(0,len(row),2)}
            chosen={}
            for dest,_,rid,kind,*_ in next(timeline,[]):
                bit=bits.get(kind,0)
                if not bit:continue
                key=(dest,bit);num=int(rid.rsplit(":",1)[-1])
                # Both directions must cite the same witness: keep the smallest
                # relationship id rather than whichever row streams first (H6).
                # Base adjacency entries are absent from chosen and keep precedence.
                if key not in pairs or (key in chosen and num<chosen[key]):
                    pairs[key]=extra[rid];chosen[key]=num
            values=[]
            for (dest,bit),w in sorted(pairs.items()):
                if i in excluded or dest in excluded:removed+=1;continue
                values.extend((dest,(w<<5)|bit))
            if not values and i not in excluded:isolated+=1
            directed+=len(values)//2;block.append(values)
        topo.add(block)
    witness=index.Pack(root,"witness")
    from itertools import chain,islice
    entries=chain(([strings[k],strings[t],strings[s]] for k,t,s,_ in evidence),(additions[i] for i in range(len(evidence),len(evidence)+len(extra))))
    while block:=list(islice(entries,index.WITNESSES)):witness.add(block)
    m["sections"]["topology"]={**topo.finish(),"block_size":index.EDGES}
    m["sections"]["witness"]={**witness.finish(),"block_size":index.WITNESSES}
    m["edge_encoding"]="category-v1";m["categories"]=cats;m["stats"]["directed_edges"]=directed; m["projection"]={"excluded_artists":len(excluded),"excluded_temporal_edges":removed,"isolated_artists":isolated,"connected_artists":len(artists)-len(excluded)-isolated}
    (root/"manifest.json").write_bytes(orjson.dumps(m));print("typed topology",directed,"directed links",len(extra),"temporal witnesses",flush=True)
if __name__=="__main__":
    p=argparse.ArgumentParser();p.add_argument("graph",type=Path);p.add_argument("root",type=Path);a=p.parse_args();build(a.graph,a.root)
