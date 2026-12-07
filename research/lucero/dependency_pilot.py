"""Real UD head/label prediction with disposable POS head; IDIOTO scaled runs."""
import os,sys,json,hashlib,random,time
from pathlib import Path
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F
from safetensors.torch import load_file
from tokenizers import Tokenizer
if os.environ.get("IDIOTO_PATH"):
    sys.path.insert(0,os.environ["IDIOTO_PATH"])
import idiot
torch.set_num_threads(1)
P=Path(os.environ['POTION_SNAPSHOT'])
tok=Tokenizer.from_file(str(P/'tokenizer.json'));tok.no_padding();tok.no_truncation()
ck=load_file(os.environ['LUCERO_CHECKPOINT'])
E=ck['table'][ck['token_map'].long()[:tok.get_vocab_size()]].numpy()
R=Path(os.environ.get('LUCERO_TASKS','quantity-tasks'));L=33
roles=['root','nsubj','csubj','obj','iobj','obl','ccomp','xcomp','amod','advmod','nummod','compound','conj','cc','case','other']
pos=['ADJ','ADP','ADV','AUX','CCONJ','DET','INTJ','NOUN','NUM','PART','PRON','PROPN','PUNCT','SCONJ','SYM','VERB','X']
def load(split,n):
    rows=[json.loads(l) for l in (R/f'dependency-{split}.jsonl').open()]
    rows=[r for r in rows if 2<=len(r['tokens'])<L];random.Random(41).shuffle(rows);return rows[:n]
rows={s:load(s,n) for s,n in [('train',6000),('dev',600),('test',600)]}
vocab=sorted({w for d in rows.values() for r in d for w in r['tokens']})
def sketch(w):
    z=np.zeros(48,np.float32);s='^'+w.lower()+'$'
    for k in (2,3):
        for i in range(len(s)-k+1):
            h=int.from_bytes(hashlib.blake2s(s[i:i+k].encode(),digest_size=4).digest(),'little');z[h%48]+=1 if h>>31 else -1
    return z/max(1,np.linalg.norm(z))
vec={}
for w,e in zip(vocab,tok.encode_batch(vocab,add_special_tokens=False)):
    ids=e.ids;emb=E[ids].mean(0) if ids else np.zeros(12)
    vec[w]=np.r_[emb,sketch(w),[w[:1].isupper(),w.isupper(),w.isdigit(),len(w)/20]].astype(np.float32)
def prep(rows):
    n=len(rows);x=np.zeros((n,L,64),np.float32);mask=np.zeros((n,L),bool);h=np.full((n,L),-100);r=h.copy();p=h.copy()
    for i,row in enumerate(rows):
        size=len(row['tokens']);mask[i,:size+1]=True
        for j,w in enumerate(row['tokens'],1):
            x[i,j]=vec[w];h[i,j]=row['heads'][j-1]+1
            rel=row['relations'][j-1].split(':')[0];r[i,j]=roles.index(rel) if rel in roles else len(roles)-1
            tag=row['pos'][j-1];p[i,j]=pos.index(tag) if tag in pos else len(pos)-1
    return tuple(torch.from_numpy(z) for z in [x,mask,h,r,p])
data={s:prep(d) for s,d in rows.items()}
class Parser(nn.Module):
    def __init__(self,att,drop,aux):
        super().__init__();self.kind=att;self.aux_on=aux
        self.embed=nn.Sequential(nn.Linear(64,64),nn.LayerNorm(64),nn.GELU(),nn.Dropout(drop))
        self.conv=nn.Conv1d(64,64,3,padding=1)
        self.att=nn.MultiheadAttention(64,4,batch_first=True,dropout=.15) if att!='local' else None
        self.norm=nn.LayerNorm(64);self.q=nn.Linear(64,48);self.k=nn.Linear(64,48)
        self.rel=nn.Embedding(2*L-1,1);self.root=nn.Parameter(torch.zeros(64))
        self.label=nn.Sequential(nn.Linear(128,64),nn.GELU(),nn.Dropout(drop),nn.Linear(64,len(roles)))
        self.pos=nn.Linear(64,len(pos)) if aux else None
    def forward(self,x,mask,head=None):
        z=self.embed(x);z=z+self.conv(z.transpose(1,2)).transpose(1,2)
        z=torch.cat([z[:,:1]+self.root,z[:,1:]],1)
        if self.att is not None:
            a,_=self.att(z,z,z,key_padding_mask=~mask,need_weights=False);z=self.norm(z+a)
        scores=self.q(z)@self.k(z).transpose(1,2)/48**.5
        idx=torch.arange(L);dist=idx[None,:]-idx[:,None];scores=scores+self.rel(dist+L-1).squeeze(-1)
        scores=scores.masked_fill(~mask[:,None,:],-1e4).masked_fill(torch.eye(L,dtype=torch.bool)[None],-1e4)
        h=scores.argmax(-1) if head is None else head.clamp_min(0)
        target=z.gather(1,h[:,:,None].expand(-1,-1,64))
        return scores,self.label(torch.cat([z,target],-1)),self.pos(z) if self.pos is not None else None
def evaluate(m,s):
    m.eval();tot=arc=label=0;by={}
    with torch.no_grad():
        for x,mask,h,r,p in zip(*(z.split(64) for z in data[s])):
            a,b,_=m(x,mask);ok=h!=-100;good=a.argmax(-1)==h;lab=b.argmax(-1)==r
            tot+=int(ok.sum());arc+=int((ok&good).sum());label+=int((ok&good&lab).sum())
            for name in ('root','nsubj','obj','amod','advmod'):
                sel=ok&(r==roles.index(name));v=by.setdefault(name,[0,0]);v[0]+=int((sel&good&lab).sum());v[1]+=int(sel.sum())
    return {'tokens':tot,'uas':arc/tot,'las':label/tot,'role_las':{k:a/b if b else None for k,(a,b) in by.items()}}
def run(c,frac,seed=17,final=False):
    torch.manual_seed(seed);m=Parser(*c);o=torch.optim.AdamW(m.parameters(),lr=.002,weight_decay=.02);g=torch.Generator().manual_seed(seed+5);last=[None];total=240;steps=idiot.scale(total,frac)
    def train():
        m.train()
        for _ in range(steps):
            ix=torch.randint(len(data['train'][0]),(32,),generator=g);x,mask,h,r,p=(a[ix] for a in data['train'])
            a,b,aux=m(x,mask,h);loss=F.cross_entropy(a.flatten(0,1),h.flatten())+F.cross_entropy(b.flatten(0,1),r.flatten())
            if aux is not None:loss=loss+.15*F.cross_entropy(aux.flatten(0,1),p.flatten())
            o.zero_grad(set_to_none=True);loss.backward();nn.utils.clip_grad_norm_(m.parameters(),1.);last[0]=loss.detach();o.step()
    report=idiot.idiottest(train,model=m,optimizers=[o],loss=lambda:last[0],total_steps=total,scale=frac)
    meta=report.metrics['train']['approximation'];assert meta['steps']==steps
    out={'config':c,'seed':seed,'params':sum(p.numel() for p in m.parameters()),'idioto':meta,'dev':evaluate(m,'dev')}
    if final:out['test']=evaluate(m,'test');torch.save(m.state_dict(),'dependency-pilot-selected.pt')
    print(json.dumps(out),flush=True);return out
if __name__=='__main__':
    configs=[('local',.25,False),('attention',.25,False),('attention',.35,True),('attention',.5,True)]
    if sys.argv[1]=='screen':
        out=[run(c,.2) for c in configs];Path('dependency-screen.json').write_text(json.dumps(out,indent=2))
    else:
        out=json.loads(Path('dependency-screen.json').read_text());best=max(out,key=lambda r:r['dev']['las'])
        Path('dependency-confirm.json').write_text(json.dumps(run(best['config'],1,final=True),indent=2))
