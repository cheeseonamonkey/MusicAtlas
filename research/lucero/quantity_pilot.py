"""Frozen compressed embedding, magnitude-only training. Actual IDIOTO scaled trials."""
import os,sys, json, re, random, time, hashlib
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
R=Path(os.environ.get('LUCERO_TASKS','quantity-tasks'))
def sketch(words,n=96):
    a=np.zeros(n,np.float32)
    for w in words:
        h=int.from_bytes(hashlib.blake2s(w.encode(),digest_size=4).digest(),'little')
        a[h%n]+=1 if h>>31 else -1
    return a/max(1,len(words))**.5
# All candidate functions exposed without telling the model which one is correct.
def basis(a,b):
    return [a,-a,a/2,2*a,3*a,a+b,a-b,b-a,a*(1+b),a*(1-b),a*b]
def prep(split):
    rows=[json.loads(l) for l in (R/f'magnitude-{split}.jsonl').open()]
    # Replace numbers only in linguistic features; parse literal values as independent features.
    cache={};xx=[];nnn=[];bb=[];yy=[]
    for row in rows:
        s=row['text'];nums=[int(x)/100 for x in re.findall(r'\d+',s)]
        a,b=(nums+[0,0])[:2];t=re.sub(r'\d+',' NUM ',s).lower()
        if t not in cache:
            ids=tok.encode(t,add_special_tokens=False).ids
            w=re.findall(r'\w+|%',t)
            cache[t]=np.r_[E[ids].mean(0),sketch(w+[x+' '+y for x,y in zip(w,w[1:])])]
        xx.append(cache[t]);nnn.append([a,b,float(len(nums)>1)]);bb.append(basis(a,b));yy.append(row['alpha'])
    return tuple(torch.tensor(np.array(z),dtype=torch.float32) for z in (xx,nnn,bb,yy))
data={s:prep(s) for s in ('train','dev','test','novel','paraphrase','challenge')}
class Head(nn.Module):
    def __init__(self,mode,drop):
        super().__init__();self.mode=mode
        self.layers=nn.Sequential(nn.Linear(108+(3 if mode=='direct' else 0),128),nn.GELU(),nn.Dropout(drop),nn.Linear(128,64),nn.GELU(),nn.Dropout(drop))
        self.out=nn.Linear(64,11 if mode=='basis' else 1)
    def forward(self,x,n,b):
        h=self.layers(torch.cat([x,n],1) if self.mode=='direct' else x)
        y=self.out(h)
        return (y.softmax(-1)*b).sum(-1) if self.mode=='basis' else y.squeeze(-1)
def evaluate(m,split):
    m.eval();x,n,b,y=data[split]
    with torch.no_grad():p=m(x,n,b);e=(p-y).abs();overshoot=y.abs()>1
    return dict(mae=e.mean().item(),sign=((p>0)==(y>0)).float().mean().item(),overshoot_mae=e[overshoot].mean().item(),within_005=(e<=.05).float().mean().item())
def run(mode,drop,loss_name,scale,seed,final=False,aug=False):
    torch.manual_seed(seed);m=Head(mode,drop);opt=torch.optim.AdamW(m.parameters(),lr=.002,weight_decay=.02);g=torch.Generator().manual_seed(seed+5);last=[None]
    total=300;steps=idiot.scale(total,scale);train_data=tuple(torch.cat([x,z]) for x,z in zip(data['train'],data['paraphrase'])) if aug else data['train']
    def train():
        m.train()
        for _ in range(steps):
            i=torch.randint(len(train_data[0]),(128,),generator=g);x,n,b,y=(z[i] for z in train_data);p=m(x,n,b)
            loss=F.smooth_l1_loss(p,y,beta=.1)
            if loss_name=='balanced':
                e=F.smooth_l1_loss(p,y,beta=.1,reduction='none')
                loss=(e*(1+.5*(y.abs()>1))).mean()+.1*F.softplus(-p*y.sign())[y!=0].mean()
            opt.zero_grad(set_to_none=True);loss.backward();nn.utils.clip_grad_norm_(m.parameters(),1.);last[0]=loss.detach();opt.step()
    report=idiot.idiottest(train,model=m,optimizers=[opt],loss=lambda:last[0],total_steps=total,scale=scale)
    meta=report.metrics['train']['approximation'];assert meta['steps']==steps
    out=dict(augmented=aug,mode=mode,drop=drop,loss=loss_name,scale=scale,seed=seed,params=sum(p.numel() for p in m.parameters()),idioto=meta,dev=evaluate(m,'dev'))
    if final:out.update(test=evaluate(m,'test'),novel=evaluate(m,'novel'),challenge=evaluate(m,'challenge'))
    print(json.dumps(out),flush=True);return out
configs=[('direct',.2,'huber'),('direct',.5,'balanced'),('basis',.2,'huber'),('basis',.5,'huber'),('basis',.5,'balanced'),('basis',.35,'balanced')]
if __name__=='__main__':
    phase=sys.argv[1]
    if phase=='screen':
        rows=[run(*c,.16,17) for c in configs];Path('quantity-screen.json').write_text(json.dumps(rows,indent=2))
    elif phase=='paraphrase':
        out=[run('basis',.2,'huber',1,17,True,aug=aug) for aug in (False,True)]
        Path('quantity-paraphrase.json').write_text(json.dumps(out,indent=2))
    else:
        rows=json.loads(Path('quantity-screen.json').read_text());best=min(rows,key=lambda r:r['dev']['mae']);c=(best['mode'],best['drop'],best['loss'])
        # Select by dev only; final evaluation records both numeric and template holdouts.
        out=[run(*c,1,seed,True) for seed in (17,29,43)];Path('quantity-confirm.json').write_text(json.dumps(out,indent=2))
