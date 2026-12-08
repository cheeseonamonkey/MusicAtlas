"""Fit text embeddings to actual sparse hybrid artist geometry; double holdout."""
import argparse,json,hashlib
from pathlib import Path
import numpy as np
from scipy import sparse
from nltk.stem import SnowballStemmer
from collections import defaultdict
from sklearn.preprocessing import normalize
import torch
from torch import nn
import torch.nn.functional as F
torch.set_num_threads(1)
root=Path(__file__).resolve().parents[2]
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--cache',type=Path,default=root/'.cache/grounding')
args=parser.parse_args()
p=args.cache.resolve()
meta=json.loads((p/'artists.json').read_text());ids=meta['ids']
raw=sparse.load_npz(p/'artist-points.npz').tocsc()
active=np.flatnonzero(np.diff(raw.indptr)>0)
Y=raw[:,active].toarray().astype(np.float32)
D=json.loads((root/'web/directions.json').read_text())['directions']
V=json.loads((p/'text-vectors.json').read_text())
stem=SnowballStemmer('english')
def family(s):return ' '.join(stem.stem(w) for w in s.casefold().split())
def bucket(s,seed):return int.from_bytes(hashlib.blake2s(f'{seed}:{s}'.encode(),digest_size=4).digest(),'little')%10
def unit(a):return normalize(a,axis=1)
def metrics(P,T,artists,relevance,projected=False):
    P=unit(P);T=T if projected else unit(T)
    rel=relevance.astype(bool)
    sim=P@(artists if projected else unit(artists)).T
    order=np.argsort(-sim,axis=1)
    hits=np.take_along_axis(rel,order,axis=1)
    assert rel.any(1).all(), "evaluation query without relevance"
    rank=np.argmax(hits,axis=1)+1
    return dict(cos=float(np.mean(np.sum(P*T,axis=1))),mrr=float(np.mean(1/rank)),recall5=float(np.mean(hits[:,:5].sum(1)/rel.sum(1))))
groups=defaultdict(set)
for i,d in enumerate(D):
    for s in [d['name'],*d.get('aliases',[]),*d.get('descriptors',[])]:
        if s in V:groups[s].add(i)
phrases=sorted(groups)
X=np.array([V[s] for s in phrases],np.float32)
A=np.array([[i in groups[s] for i in range(len(D))] for s in phrases],np.float32)
membership=np.array([[id in d['seeds'] for id in ids] for d in D],np.float32)
out=[]
for seed in [17,29,43]:
    hold=np.array([bucket(i,seed)<3 for i in ids]);train=~hold
    valid=(membership[:,train].sum(1)>0)&(membership[:,hold].sum(1)>0)
    C=membership[:,train]@Y[train]/np.maximum(membership[:,train].sum(1,keepdims=True),1)
    H=membership[:,hold]@Y[hold]/np.maximum(membership[:,hold].sum(1,keepdims=True),1)
    groupsplit=np.array([bucket(family(s),seed) for s in phrases])
    tr=groupsplit<7;dev=(groupsplit>=7)&(groupsplit<9);te=groupsplit>=9
    supported=(A[tr].sum(0)>0)&valid
    B=A[:,supported];good=B.sum(1)>0
    tr=tr&good;dev=dev&good;te=te&good
    W=B/np.maximum(B.sum(1,keepdims=True),1)
    C=C[supported];H=H[supported]
    T=W@H;R=(B@membership[supported][:,hold])>0
    # Baseline: current max-anchor cosine -> top five soft weights, with
    # held-out phrases excluded from anchor labels and held-out artists
    # excluded from musical centroids.
    def baseline(mask):
        z=X[mask]@X[tr].T
        a=np.stack([z[:,B[tr,k]>0].max(1) for k in range(B.shape[1])],1)
        top=np.argsort(-a,axis=1)[:,:5]
        w=np.zeros_like(a);v=np.take_along_axis(a,top,axis=1);v=np.exp(8*(v-v.max(1,keepdims=True)));v/=v.sum(1,keepdims=True);np.put_along_axis(w,top,v,axis=1)
        return w@C
    # Ridge solves an actual coordinate regression, not classification:
    # min ||XW - target coordinates||^2 + lambda ||W||^2.
    # Restrict the solve to the nonzero coordinates of the artist sample.
    # Held-out artists never contribute to the targets.
    Z=np.column_stack([X,np.ones(len(X),np.float32)])
    target=unit(W@C)
    # Reduce to the observed coordinate span only; exact Gram quantities.
    def ridge(lam):
        return np.linalg.solve(Z[tr].T@Z[tr]+lam*np.eye(Z.shape[1]), Z[tr].T@target[tr]).astype(np.float32)
    candidates=[]
    for lam in [.001,.01,.1,1,10,100]:
        coef=ridge(lam)
        candidates.append((metrics(Z[dev]@coef,(W@C)[dev],Y[train],(B@membership[supported][:,train]>0)[dev])['mrr'],lam,coef))
    _,lam,coef=max(candidates,key=lambda x:x[0])
    result=dict(seed=seed,train=int(tr.sum()),dev=int(dev.sum()),test=int(te.sum()),train_artists=int(train.sum()),test_artists=int(hold.sum()),areas=int(supported.sum()),lambda_=lam,
        baseline=metrics(baseline(te),T[te],Y[hold],R[te]),ridge=metrics(Z[te]@coef,T[te],Y[hold],R[te]))
    # Orthonormal basis of the observed *artist vectors*, not area labels.
    # The Gram eigendecomposition is equivalent to the right singular
    # vectors of the real sparse profiles. This avoids a huge dense head.
    Ytr=Y[train]
    eig,U=np.linalg.eigh(Ytr@Ytr.T)
    keep=eig>1e-5
    basis=(U[:,keep].T@Ytr)/np.sqrt(eig[keep,None])
    XP=torch.tensor(X)
    actual=unit(Ytr)
    AP=torch.tensor(actual@basis.T,dtype=torch.float32)
    positives=torch.tensor(B@membership[supported][:,train]>0)
    centroid=torch.tensor(unit(W@C)@basis.T,dtype=torch.float32)
    trainids=torch.tensor(np.flatnonzero(tr))
    devT=unit(W@C)[dev]@basis.T
    testT=unit(T[te])@basis.T
    trainA=actual@basis.T
    testA=unit(Y[hold])@basis.T
    best=None
    for width in [0,64]:
        for mix in [.0,.25,1.]:
            torch.manual_seed(seed)
            net=nn.Linear(X.shape[1],basis.shape[0]) if not width else nn.Sequential(nn.Linear(X.shape[1],width),nn.GELU(),nn.Dropout(.2),nn.Linear(width,basis.shape[0]))
            opt=torch.optim.AdamW(net.parameters(),lr=.003,weight_decay=.02)
            for step in range(300):
                net.train()
                ii=trainids[torch.randint(len(trainids),(48,))]
                pred=F.normalize(net(XP[ii]),dim=1)
                logits=pred@AP.T*12.
                pos=positives[ii]
                # Every positive receives its share of probability; all
                # other artist vectors are actual geometric negatives.
                retrieval=-(logits.log_softmax(1)*pos/pos.sum(1,keepdim=True)).sum(1).mean()
                align=1-(pred*centroid[ii]).sum(1).mean()
                loss=retrieval+mix*align
                opt.zero_grad();loss.backward();opt.step()
                if (step+1)%50:continue
                net.eval()
                with torch.no_grad(): prediction=net(XP[dev]).numpy()
                score=metrics(prediction,devT,trainA,positives.numpy()[dev],projected=True)['mrr']
                if best is None or score>best[0]:
                    best=(score,width,mix,step+1,{k:v.detach().clone() for k,v in net.state_dict().items()})
    width=best[1]
    net=nn.Linear(X.shape[1],basis.shape[0]) if not width else nn.Sequential(nn.Linear(X.shape[1],width),nn.GELU(),nn.Dropout(.2),nn.Linear(width,basis.shape[0]))
    net.load_state_dict(best[4]);net.eval()
    with torch.no_grad(): pred_test=net(XP[te]).numpy()
    torch.save({'state_dict':net.state_dict(),'active_coordinates':torch.from_numpy(active),'basis':torch.from_numpy(basis),'artist_ids':ids,'seed':seed,'snapshot':meta['snapshot'],'hidden_width':width},p/f'contrastive-{seed}.pt')
    np.savez_compressed(p/f'ridge-{seed}.npz',coef=coef,active_coordinates=active,snapshot=meta['snapshot'])
    result['contrastive']={'dev_mrr':best[0],'width':best[1],'cos_weight':best[2],'steps':best[3],**metrics(pred_test,testT,testA,R[te],projected=True)}
    out.append(result);print(json.dumps(result),flush=True)
# Final diagnostic refit (not held-out): pairwise musical cosine.
C=membership@Y/np.maximum(membership.sum(1,keepdims=True),1)
Z=np.column_stack([X,np.ones(len(X),np.float32)])
W=A/np.maximum(A.sum(1,keepdims=True),1)
coef=np.linalg.solve(Z.T@Z+np.median([r["lambda_"] for r in out])*np.eye(Z.shape[1]),Z.T@unit(W@C)).astype(np.float32)
np.savez_compressed(p/'ridge-diagnostic.npz',coef=coef,active_coordinates=active,snapshot=meta['snapshot'])
pairs=[('gospel','church music'),('metal','heavy metal'),('doom','doom metal'),('dark','bright'),('happy','joyful'),('happy','sad'),('acoustic','electronic'),('not happy','happy not'),('annoying','stupid')]
def cos(a,b):
    return float(a@b/(np.linalg.norm(a)*np.linalg.norm(b)))
def base(s):
    v=np.array(V[s]);a=np.array([max(v@np.array(V[q]) for q in [d['name'],*d.get('aliases',[]),*d.get('descriptors',[])] if q in V) for d in D]);i=np.argsort(-a)[:5];w=np.exp(8*(a[i]-a[i].max()));return w@C[i]/w.sum()
diagnostics=[]
for a,b in pairs:
    v,w=np.array(V[a]),np.array(V[b])
    r=dict(pair=[a,b],text=cos(v,w),baseline=cos(base(a),base(b)),ridge=cos(np.r_[v,1]@coef,np.r_[w,1]@coef))
    diagnostics.append(r);print(r,flush=True)
result=dict(snapshot=meta['snapshot'],artist_count=len(ids),active_coordinates=len(active),phrases=len(phrases),splits=out,diagnostics=diagnostics,limitations='Authored phrase–area–artist associations only; not independent listener judgments, raw word harvest unavailable. Full-refit contrasts are diagnostic, not held-out.')
(p/'results.json').write_text(json.dumps(result,indent=2)+'\n')
