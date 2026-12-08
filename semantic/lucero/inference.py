"""Lucero compact inference. Standalone from the training cache.

Returns semantic proposals, not executable graphs. The caller must resolve
artist identity and modifier transformations before using the arithmetic AST.
"""
import argparse
import collections
import hashlib
import json
import re
from pathlib import Path

import torch
from torch.nn import functional as F
from nltk import pos_tag
from nltk.tokenize import TreebankWordTokenizer
from safetensors.torch import load_file
from tokenizers import Tokenizer

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
LEX = ROOT / 'research/lexicon'
TOKENIZER_REPO = 'minishlab/potion-base-2M'
TOKENIZER_REV = '389b9f64be5aa4ae7a6bc6fe95ef20ce485ae5da'
POS = 'NN NNS NNP NNPS JJ JJR JJS RB RBR RBS VB VBD VBG VBN VBP VBZ IN TO CC CD DT PRP PRP$ RP MD OTHER'.split()
CUES = set('more less like toward towards away from starting move then by but and with except not than same amount target'.split())
ROLES = ('other', 'origin', 'target', 'magnitude', 'modifier')


def digest(s):
    return int.from_bytes(hashlib.blake2s(s.encode(), digest_size=4).digest(), 'little')


def decode_spans(labels):
    out = []
    start = None
    role = None
    for i, v in enumerate([*labels, 0]):
        r = (v + 1) // 2 if v > 0 else 0
        if start is not None and (r != role or v % 2 == 1):
            out.append((start, i, role))
            start = None
        if r and start is None:
            start, role = i, r
    return out


class Lucero:
    def __init__(self, tokenizer_path=None):
        self.front = load_file(str(HERE / 'span.safetensors'))
        self.compiler = load_file(str(HERE / 'compiler.safetensors'))
        if tokenizer_path is None:
            from huggingface_hub import hf_hub_download
            tokenizer_path = hf_hub_download(TOKENIZER_REPO, 'tokenizer.json', revision=TOKENIZER_REV)
        self.tokenizer = Tokenizer.from_file(str(tokenizer_path))
        self.tokenizer.no_padding()
        self.tokenizer.no_truncation()
        self.words = TreebankWordTokenizer()
        self.lex = collections.defaultdict(set)
        q = json.loads((LEX / 'quantity-lexicon.json').read_text())
        self.anchors = {e['phrase'].casefold(): e['magnitude'] for e in q['entries']}
        self.lexicon = q
        for e in q['entries'] + q['quantity_candidates']:
            self._add(e['phrase'], 3)
        for e in q['modifiers']['entries']:
            for form in e['forms']:
                self._add(form, 4)
        for g in json.loads((LEX / 'genres.json').read_text())['genres']:
            for form in [g['prefLabel'], *g['altLabels'], *g['exemplars']]:
                self._add(form, 2)
        assert self.tokenizer.get_vocab_size() <= len(self.compiler['lex.token_map'])

    def _add(self, text, role):
        self.lex[tuple(text[a:b].casefold() for a, b in self.words.span_tokenize(text))].add(role)

    @staticmethod
    def linear(state, name, x):
        return F.linear(x, state[name + '.weight'], state[name + '.bias'])

    @staticmethod
    def norm(state, name, x):
        return F.layer_norm(x, (x.shape[-1],), state[name + '.weight'], state[name + '.bias'])

    def features(self, words):
        c = self.compiler
        v = torch.zeros(len(words), 64)
        for i, (word, encoding) in enumerate(zip(words, self.tokenizer.encode_batch(words, add_special_tokens=False))):
            if encoding.ids:
                codes = c['lex.codes'][c['lex.token_map'][encoding.ids].long()]
                v[i, :12] = codes.mean(0) @ c['lex.basis'].T
            w = '^' + word.lower() + '$'
            for n in (2, 3):
                for j in range(len(w) - n + 1):
                    h = digest(w[j:j+n])
                    v[i, 12 + h % 48] += 1 if h >> 31 else -1
            v[i, 12:60] /= v[i, 12:60].norm().clamp_min(1)
            v[i, 60:] = torch.tensor([word[:1].isupper(), word.isupper(), word.isdigit(), min(len(word)/20, 2)])
        z = torch.zeros(len(words), 48)
        z[:, :3] = v[:, :12] @ c['lex.basis']
        z[:, 3:9] = v[:, 12:60].reshape(-1, 6, 8).mean(-1)
        z[:, 9:13] = v[:, 60:]
        low = [w.casefold() for w in words]
        for i, (_, tag) in enumerate(pos_tag(words)):
            z[i, 13 + POS.index(tag if tag in POS else 'OTHER')] = 1
            z[i, 39] = i / max(1, len(words)-1)
            z[i, 40] = low[i] in CUES
            z[i, 41] = low[i] == '%' or bool(re.fullmatch(r'\d+(?:\.\d+)?', low[i]))
            for j in range(i+1, min(len(words), i+8)+1):
                for role in self.lex.get(tuple(low[i:j]), ()):
                    k = 42 + (role-2)*2
                    z[i,k] = 1
                    z[i+1:j,k+1] = 1
            if i+1 < len(words) and low[i+1]=='%' and re.fullmatch(r'\d+(?:\.\d+)?',low[i]):
                z[i,44] = z[i+1,45] = 1
        return v, z

    def tag(self, z):
        s = self.front
        linear = lambda name, x: self.linear(s, name, x)
        h = F.gelu(linear('input', z))
        local = F.conv1d(h.T[None], s['local.weight'], s['local.bias'], padding=1)[0].T
        i = torch.arange(len(h))
        dist = (i[None,:]-i[:,None]).clamp(-8,8)+8
        a = linear('q',h) @ linear('k',h).T / 12**.5 + s['bias.weight'][dist,0]
        return linear('out',self.norm(s,'norm',h+local+a.softmax(-1)@linear('v',h)))

    def compile_candidates(self, v, spans, features, types):
        s = self.compiler
        lin = lambda name,x:self.linear(s,name,x)
        h = F.gelu(self.norm(s,'proj.1',lin('proj.0',v))) + s['pos.weight'][:len(v)]
        q,k,val = lin('att.qkv',h).chunk(3,-1)
        att = (q@k.T / 24**.5).softmax(-1) @ val
        h = self.norm(s,'norm',h+lin('att.out',att))
        h = self.norm(s,'norm2',h+lin('ff.3',F.gelu(lin('ff.0',h))))
        h = torch.stack([h[a:b].mean(0) for a,b,_ in spans])
        d = lin('derived.3',F.gelu(lin('derived.0',features)))
        z = F.gelu(self.norm(s,'fuse.1',lin('fuse.0',torch.cat([h,d],-1))))
        o = F.gelu(lin('operand.3',F.gelu(lin('operand.0',z))))
        origin = (lin('origin',o).squeeze(-1)-1.5*features[:,0]).masked_fill(types!=1,-1e4)
        dist = features[:,0,None]-features[None,:,0]
        bias = lin('rel.2',F.gelu(lin('rel.0',torch.stack([dist,dist.abs()],-1))))
        target = (lin('tq',o)@lin('tk',o).T / 48**.5+bias[:,:,0]).masked_fill(types[None,:]!=1,-1e4)
        m = lin('mag.5',F.gelu(lin('mag.3',F.gelu(lin('mag.0',z)))))
        dose = torch.where(features[:,5].bool(),m[:,1].tanh()*features[:,6],m[:,0])
        mod = lin('mod.2',F.gelu(lin('mod.0',z)))
        edges = lin('sq',mod)@lin('sk',mod).T / 48**.5+bias[:,:,1]
        return origin,target,dose,edges

    @torch.inference_mode()
    def parse(self, text):
        offsets = list(self.words.span_tokenize(text))
        if not offsets or len(offsets)>64:
            return {'status':'abstain','reason':'empty query or more than 64 tokens'}
        words = [text[a:b] for a,b in offsets]
        v,z = self.features(words)
        tags = self.tag(z).argmax(-1).tolist()
        spans = decode_spans(tags)
        if not spans or len(spans)>6:
            return {'status':'abstain','reason':'unsupported candidate count'}
        candidates=[]
        feats=[]
        types=[]
        for a,b,role in spans:
            u,w=offsets[a][0],offsets[b-1][1]
            surface=text[u:w]
            numeric=re.fullmatch(r'(\d+(?:\.\d+)?)%',surface)
            types.append(1 if role in (1,2) else 2 if role==3 else 3)
            feats.append([u/len(text),w/len(text),(b-a)/8,float(surface[:1].isupper()),float(surface.isupper()),float(numeric is not None),float(numeric.group(1))/100 if numeric else 0,float(role in (1,2))])
            candidates.append({'role':ROLES[role],'span':[u,w],'surface':surface})
        origins=[i for i,x in enumerate(candidates) if x['role']=='origin']
        targets=[i for i,x in enumerate(candidates) if x['role']=='target']
        doses=[i for i,x in enumerate(candidates) if x['role']=='magnitude']
        if len(origins)!=1 or not targets or not doses:
            return {'status':'abstain','reason':'incomplete or ambiguous candidates','candidates':candidates}
        o,t,a,e=self.compile_candidates(v,spans,torch.tensor(feats),torch.tensor(types))
        moves=[]
        for i in doses:
            j=int(t[i].argmax())
            if j not in targets:
                return {'status':'abstain','reason':'magnitude linked to non-target','candidates':candidates}
            moves.append({'target':j,'magnitude':i,'alpha_estimate':float(a[i])})
        bindings=[{'modifier':i,'refs':[j for j,k in enumerate(types) if k in (1,2) and e[i,j]>0]} for i,k in enumerate(types) if k==3]
        return {'status':'proposal','origin':origins[0],'candidates':candidates,'moves':moves,'bindings':bindings,
                'requires_resolution':True}


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('query')
    parser.add_argument('--tokenizer')
    args=parser.parse_args()
    torch.set_num_threads(1)
    print(json.dumps(Lucero(args.tokenizer).parse(args.query),ensure_ascii=False,indent=2))


if __name__=='__main__':
    main()
