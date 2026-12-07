"""Synthetic scope-link ablation, conditional on candidate spans (not entity detection).
Run from repository root: python3 research/lucero/scope_experiment.py.
Requires torch, numpy, nltk + averaged_perceptron_tagger_eng.
"""
import hashlib
import json
import random
import re
import time
from pathlib import Path
import numpy as np
import nltk
from nltk.tokenize import TreebankWordTokenizer
import torch
from torch import nn
from torch.nn import functional as F

torch.set_num_threads(1)
ROOT = Path(__file__).resolve().parents[2]
LEX = json.loads((ROOT / "research/lexicon/quantity-lexicon.json").read_text())
FORMS_IN_LEXICON = {(m["scope"], f) for m in LEX["modifiers"]["entries"] for f in m["forms"]}
# Each template specifies the modifier occurrence Q and explicit target references.
# Same candidate set, including competing magnitudes/operands; same words can bind
# either type. Template families and surface modifiers are disjoint across splits.
TEMPLATES = [
    [
        ("O0 but Q M1 more like O1 and M2 less like O2", "magnitude", ["M1"]),
        ("O0 but M1 more like Q O1 and M2 less like O2", "operand", ["O1"]),
        ("O0 but M1 more like O1 and Q M2 less like O2", "magnitude", ["M2"]),
        ("O0 but M1 more like O1 and M2 less like Q O2", "operand", ["O2"]),
        ("O0 but more like O1 by M1 and less like O2 by M2, the first Q", "magnitude", ["M1"]),
        ("O0 but M1 more like O1 and M2 less like O2, both Q", "operand", ["O1", "O2"]),
        ("O0 but M1 more like O1 and M2 less like O2, both doses Q", "magnitude", ["M1", "M2"]),
        ("O0 but M1 more like O1 Q and M2 less like O2", "operand", ["O1"]),
        ("O0 but more like O1 by M1 Q and less like O2 by M2", "magnitude", ["M1"]),
        ("O0, Q speaking, M1 more like O1 and M2 less like O2", "unbound", []),
    ],
    [
        ("O0: move Q M1 toward O1, then M2 away from O2", "magnitude", ["M1"]),
        ("O0: move M1 toward O1, then M2 away from Q O2", "operand", ["O2"]),
        ("O0: toward O1 by M1, away from O2 by Q M2", "magnitude", ["M2"]),
        ("O0: toward O1 by M1, away from O2 by M2; both targets Q", "operand", ["O1", "O2"]),
        ("O0: toward Q O1 by M1 and away from O2 by M2", "operand", ["O1"]),
        ("O0: toward O1 by M1 and away from O2 by M2; each amount Q", "magnitude", ["M1", "M2"]),
        ("Q speaking, O0: toward O1 by M1 and away from O2 by M2", "unbound", []),
    ],
    [
        ("from O0, lean toward O1 by Q M1, rather than toward O2 by M2", "magnitude", ["M1"]),
        ("from O0, lean toward O1 by M1, but away from Q O2 by M2", "operand", ["O2"]),
        ("starting at O0, M1 toward O1; M2 away from O2, with the latter amount Q", "magnitude", ["M2"]),
        ("starting at O0, M1 toward O1; M2 away from O2, both targets Q", "operand", ["O1", "O2"]),
        ("starting at O0, M1 toward O1; M2 away from O2, both quantities Q", "magnitude", ["M1", "M2"]),
        ("from O0, take M1 toward O1 Q, then M2 away from O2", "operand", ["O1"]),
        ("Q speaking, from O0, take M1 toward O1 and M2 away from O2", "unbound", []),
    ],
]
# Additional diagnostic templates are deliberately held out from the earlier test.
TEMPLATES.append([
    ("take O0 M1 toward O1 and Q M2 away from O2", "magnitude", ["M2"]),
    ("take O0 M1 toward Q O1 and M2 away from O2", "operand", ["O1"]),
    ("from O0, move toward O1 by M1, then away from O2 by M2; both destinations Q", "operand", ["O1","O2"]),
    ("from O0, move toward O1 by M1, then away from O2 by M2; each dosage Q", "magnitude", ["M1","M2"]),
    ("from O0, move toward O1 by M1, then away from O2 by M2; the former quantity Q", "magnitude", ["M1"]),
    ("Q speaking, take O0 toward O1 by M1 and away from O2 by M2", "unbound", []),
    ("take O0 toward O1 by M1, then away from O2 by M2; the latter target Q", "operand", ["O2"]),
])
TEMPLATES.append([
    ("O0, toward O1 by M1 and away from O2 by M2; make the earlier destination Q", "operand", ["O1"]),
    ("O0, toward O1 by M1 and away from O2 by M2; Q applies to the earlier amount", "magnitude", ["M1"]),
    ("O0, toward O1 by M1 and away from O2 by M2; Q applies to the later amount", "magnitude", ["M2"]),
    ("O0, toward O1 by M1 and away from O2 by M2; the two destinations should be Q", "operand", ["O1","O2"]),
    ("O0, toward O1 by M1 and away from O2 by M2; use Q for the two quantities", "magnitude", ["M1","M2"]),
    ("O0, toward O1 by M1 and away from O2 by M2; Q is just emphasis", "unbound", []),
])
# Broaden training cue wording rather than memorizing a single noun.
TEMPLATES[0].extend([
    ("O0 but M1 more like O1 and M2 less like O2, both targets Q", "operand", ["O1","O2"]),
    ("O0 but M1 more like O1 and M2 less like O2, each quantity Q", "magnitude", ["M1","M2"]),
    ("O0 but M1 more like O1 and M2 less like O2, the first target Q", "operand", ["O1"]),
    ("O0 but M1 more like O1 and M2 less like O2, the second amount Q", "magnitude", ["M2"]),
    ("O0 but M1 more like O1 and M2 less like O2, the second target Q", "operand", ["O2"]),
])
FORMS = [
    {"operand": ["only", "literally", "early", "live", "acoustic", "pure"],
     "magnitude": ["only", "literally", "very", "roughly", "almost", "at least"],
     "unbound": ["literally", "honestly"]},
    {"operand": ["exactly", "specifically", "late", "instrumental"],
     "magnitude": ["exactly", "approximately", "nearly", "at most"],
     "unbound": ["actually"]},
    {"operand": ["strictly", "just", "original", "unplugged", "typical"],
     "magnitude": ["strictly", "just", "precisely", "around", "virtually"],
     "unbound": ["basically"]},
]
FORMS.append({"operand":["exclusively","especially","traditional"],"magnitude":["about","close to","roughly"],"unbound":["frankly"]})
# For postposed templates, select only forms with a plausible postposed reading.
POST = [
    {"operand":["only","literally","live","acoustic"],"magnitude":["only","literally","roughly"]},
    {"operand":["specifically","instrumental"],"magnitude":["exactly","approximately"]},
    {"operand":["strictly","unplugged"],"magnitude":["precisely","around"]},
]
POST.append({"operand":["exclusively","especially"],"magnitude":["about","roughly"]})
FORMS.append({"operand":["canonical","authentic"],"magnitude":["approximately","exactly"],"unbound":["honestly"]})
POST.append({"operand":["canonical","authentic"],"magnitude":["approximately","exactly"]})
# Raw surface strings retained for auxiliary casing/POS, then delexicalized.
NAMES = ["Radiohead","Tool","Coldplay","The Beatles","jazz","metal","ambient","John Coltrane","ABBA","shoegaze"]
NUMS = ["10%","25%","50%","75%","a little","a lot","somewhat","slightly"]
TAGS = ["JJ","JJR","JJS","RB","RBR","RBS","NN","NNS","NNP","NNPS","CD","IN","DT","CC","VB","VBD","VBG","VBN","VBP","VBZ","PRP","RP","TO","OTHER"]
assert all((scope, f) in FORMS_IN_LEXICON for group in FORMS+POST for scope, forms in group.items() if scope!="unbound" for f in forms)
TOKEN = TreebankWordTokenizer()
H = 32
PAT = re.compile(r"\b(?:O[012]|M[12]|Q)\b")
def hashed(words):
    out=np.zeros(H,np.float32)
    for w in words:
        n=int.from_bytes(hashlib.blake2s(w.encode(),digest_size=4).digest(),"little")
        out[n%H]+=1 if n>>31 else -1
    return out / max(1,len(words))**.5

def generate(split,n,seed,seen_forms=False):
    rng=random.Random(seed)
    for i in range(n):
        pattern,scope,targets=rng.choice(TEMPLATES[split])
        fs=0 if seen_forms else split
        post=pattern.endswith("Q") or " Q and" in pattern or " Q," in pattern
        forms=POST[fs][scope] if post and scope!="unbound" else FORMS[fs][scope]
        form=rng.choice(forms)
        names=rng.sample(NAMES,3); nums=rng.sample(NUMS,2)
        surface=dict(zip(["O0","O1","O2","M1","M2","Q"],names+nums+[form]))
        if i%4==0:
            surface["Q"]=surface["Q"].upper()
        if i%7==0:
            surface["O1"]=surface["O1"].lower()
        spans={};text="";start=0
        for m in PAT.finditer(pattern):
            text+=pattern[start:m.start()]
            key=m.group();a=len(text);text+=surface[key];spans[key]=(a,len(text));start=m.end()
        text+=pattern[start:]
        yield text,spans,targets

def features(record):
    text,spans,targets=record
    offsets=list(TOKEN.span_tokenize(text)); words=[text[a:b] for a,b in offsets]
    tags=[tag for _,tag in nltk.pos_tag(words)]
    def overlap(span,off):return off[0]<span[1] and span[0]<off[1]
    # Entity words cannot leak identity into the lexical channel.
    clean=[("OPERAND" if any(overlap(spans[k],o) for k in ("O0","O1","O2")) else w.lower()) for w,o in zip(words,offsets)]
    def rep(key):
        span=spans[key]; inds=[i for i,o in enumerate(offsets) if overlap(span,o)]
        lo,hi=min(inds),max(inds)+1
        # Separate local left/right context from span tokens.
        lexical=np.concatenate([hashed(clean[max(0,lo-3):lo]),hashed(clean[lo:hi]),hashed(clean[hi:hi+3])])
        # POS and original case are optional observations, not gold semantic labels.
        pos=np.zeros(len(TAGS),np.float32)
        for tag in tags[max(0,lo-2):hi+2]:
            pos[TAGS.index(tag) if tag in TAGS else -1]+=1
        pos/=max(1,pos.sum())
        s=text[span[0]:span[1]]
        case=np.array([s[:1].isupper(),s.isupper(),any(c.isupper() for c in s),len(s)/30],np.float32)
        return np.concatenate([lexical,pos,case])
    q=rep("Q");keys=["O0","O1","O2","M1","M2"]
    # Typed candidates are supplied; their semantic reference edges are not.
    candidates=[];relative=[]
    for k in keys:
        a,b=spans[k];u,v=spans["Q"]
        dist=(a+b-u-v)/2
        gap=max(a-v,u-b,0)
        candidates.append(rep(k))
        # Generic lexical cues, derived solely from the surface text.
        context=text[max(0,u-50):u].lower()
        collective=bool(re.search(r"\b(?:both|each|all)\b",context))
        first=bool(re.search(r"\b(?:first|former)\b",context))
        last=bool(re.search(r"\b(?:second|latter|last)\b",context))
        magcue=bool(re.search(r"\b(?:dose[s]?|dosage[s]?|amount[s]?|quantit(?:y|ies))\b",context))
        opcue=bool(re.search(r"\b(?:target[s]?|destination[s]?)\b",context))
        ismag=k.startswith("M"); nonbase=k!="O0"
        typed=[x for x in keys if x.startswith(k[0]) and x!="O0"]
        typed=sorted(typed,key=lambda x:spans[x][0])
        ordinal=typed.index(k) if k in typed else -1
        relative.append([float(ismag),float(dist<0),dist/len(text),gap/len(text),float(gap<3),
                         float(nonbase),float(collective),float(first),float(last),float(magcue),float(opcue),
                         float(ordinal==0),float(ordinal==1),float(bool(re.search(r"^\s*"+re.escape(text[u:v])+r"\s+speaking",text,re.I)))])
    return q,np.stack(candidates),np.array(relative,np.float32),np.array([k in targets for k in keys],np.float32)

def dataset(split,n,seed,seen_forms=False):
    data=[features(r) for r in generate(split,n,seed,seen_forms)]
    return tuple(torch.from_numpy(np.stack(x)) for x in zip(*data))

class Linker(nn.Module):
    def __init__(self,kind,aux):
        super().__init__();self.kind=kind;self.aux=aux;d=3*H+(len(TAGS)+4 if aux else 0)
        self.q=nn.Sequential(nn.Linear(d,48),nn.GELU(),nn.Dropout(.2),nn.Linear(48,32))
        self.k=nn.Sequential(nn.Linear(d,48),nn.GELU(),nn.Dropout(.2),nn.Linear(48,32))
        self.bias=nn.Sequential(nn.Linear(14 if kind=="residual" else 5,16),nn.GELU(),nn.Linear(16,1))
        self.pair=nn.Sequential(nn.Linear(69,64),nn.GELU(),nn.Dropout(.2),nn.Linear(64,1)) if kind=="pair" else None
    def forward(self,q,k,r):
        if not self.aux:q,k=q[:,:3*H],k[:,:,:3*H]
        elif self.aux=="drop" and self.training:
            # Independently omit the auxiliary channel per example, never labels.
            gate=(torch.rand(len(q),1,device=q.device)>.5).to(q.dtype)
            q=torch.cat([q[:,:3*H],q[:,3*H:]*gate],-1)
            k=torch.cat([k[:,:,:3*H],k[:,:,3*H:]*gate[:,None,:]],-1)
        q=self.q(q)[:,None,:];k=self.k(k)
        if self.pair is not None:return self.pair(torch.cat([q.expand_as(k),k,r[:,:,:5]],-1)).squeeze(-1)
        if self.kind=="residual":
            # Distance prior plus learned correction, with sigmoid multi-reference output.
            return (q*k).sum(-1)/32**.5+self.bias(r).squeeze(-1)+1.5-8*r[:,:,3]
        return (q*k).sum(-1)/32**.5+self.bias(r[:,:,:5]).squeeze(-1)
def metrics(p,y):
    p=p.bool();y=y.bool();tp=(p&y).sum().item();fp=(p&~y).sum().item();fn=(~p&y).sum().item()
    multi=y.sum(1)>1;none=y.sum(1)==0
    return {"edge_f1":2*tp/max(1,2*tp+fp+fn),"exact":(p==y).all(1).float().mean().item(),
            "multi_exact":(p[multi]==y[multi]).all(1).float().mean().item(),"unbound_exact":(~p[none]).all(1).float().mean().item()}
def rules(r):
    # Fixed heuristic: explicit typed/ordinal/collective cues; nearest otherwise.
    # No lexical scope oracle, no trained coefficients, supplied candidate spans.
    m=r[:,:,0].bool(); nonbase=r[:,:,5].bool()
    mag=r[:,0,9].bool(); op=r[:,0,10].bool()
    typed=(~mag[:,None] | m)&(~op[:,None] | ~m)&nonbase
    collective=r[:,0,6].bool();first=r[:,0,7].bool();last=r[:,0,8].bool()
    typedcue=mag|op
    selected=F.one_hot(r[:,:,3].argmin(1),5).bool()
    selected=torch.where((typedcue&collective)[:,None],typed,selected)
    selected=torch.where((typedcue&first)[:,None],typed&r[:,:,11].bool(),selected)
    selected=torch.where((typedcue&last)[:,None],typed&r[:,:,12].bool(),selected)
    return selected&~r[:,:,13].bool()

def main():
    train=dataset(0,2400,71);dev=dataset(1,600,73);test=dataset(2,800,79);seen=dataset(2,800,79,True);fresh=dataset(3,800,83);hard=dataset(4,800,89)
    for label,d in [("dev",dev),("test",test),("test_seen_forms",seen),("fresh_diagnostic",fresh),("hard_diagnostic",hard)]:
        p=F.one_hot(d[2][:,:,3].argmin(1),5)
        print(json.dumps({"model":"nearest","split":label,**metrics(p,d[3])}),flush=True)
        print(json.dumps({"model":"rules","split":label,**metrics(rules(d[2]),d[3])}),flush=True)
    for kind,aux in [("residual",False),("residual",True),("residual","drop"),("attention",True),("pair",False),("pair",True)]:
        torch.manual_seed(17);model=Linker(kind,aux);opt=torch.optim.AdamW(model.parameters(),lr=.002,weight_decay=.01)
        g=torch.Generator().manual_seed(80);best=None;best_f=-1.;start=time.monotonic()
        for step in range(400):
            model.train();idx=torch.randint(len(train[0]),(64,),generator=g);q,k,r,y=(a[idx] for a in train)
            loss=F.binary_cross_entropy_with_logits(model(q,k,r),y,pos_weight=torch.tensor(3.))
            opt.zero_grad();loss.backward();opt.step()
            if (step+1)%100==0:
                model.eval()
                with torch.no_grad():
                    f=metrics(model(*dev[:3])>0,dev[3])["edge_f1"]
                if f>best_f:best_f=f;best={k:v.detach().clone() for k,v in model.state_dict().items()};best_step=step+1
        model.load_state_dict(best);model.eval()
        with torch.no_grad():
            print(json.dumps({"model":kind,"pos_case":aux,"params":sum(p.numel() for p in model.parameters()),"selected_step":best_step,"seconds":time.monotonic()-start,**{label:metrics(model(*d[:3])>0,d[3]) for label,d in [("dev",dev),("test",test),("test_seen_forms",seen),("fresh_diagnostic",fresh),("hard_diagnostic",hard)]}}),flush=True)
if __name__=="__main__":main()
