"""Collect published, ordinal-aligned profile vectors for the grounding pilot."""
import argparse,base64,bisect,concurrent.futures,gzip,json,subprocess
from pathlib import Path
import numpy as np
import requests
from scipy import sparse
root=Path(__file__).resolve().parents[2]
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--index',type=Path,default=root/'.cache/range/atlas')
parser.add_argument('--cache',type=Path,default=root/'.cache/grounding')
parser.add_argument('--url',default='https://cheeseonamonkey.github.io/MusicAtlas/api/v1/')
args=parser.parse_args()
cache=args.cache.resolve();cache.mkdir(parents=True,exist_ok=True)
url=args.url.rstrip('/')+'/'
def get(p):
    r=requests.get(url+p,timeout=12);r.raise_for_status();return r.content
m=json.loads(get('manifest.json'))
d=json.loads((root/'web/directions.json').read_text())['directions']
local=args.index
lm=json.loads((local/'manifest.json').read_text())
starts=json.loads(gzip.decompress(get(m['artist_starts'])))
assert starts==lm['artist_starts'],'different artist order'
ids=sorted({s for a in d for s in a['seeds']})
sec=lm['sections']['artist']
ix=json.loads(gzip.decompress((local/sec['index']).read_bytes()))
ordinals={}
for mbid in ids:
    b=bisect.bisect_right(starts,mbid)-1
    p,o,n=ix[b]
    with (local/sec['packs'][p]).open('rb') as f:
        f.seek(o);a=json.loads(gzip.decompress(f.read(n)))
    ordinals[mbid]=b*sec['block_size']+next(i for i,x in enumerate(a) if x['id']==mbid)
sections=['profile_embedding','signals']
blocks={}
for name in sections:
    sec=m['sections'][name];sz=sec['block_size']
    ix=json.loads(gzip.decompress(get(sec['index'])))
    wanted=sorted({i//sz for i in ordinals.values()})
    def fetch(b):
        p,o,n=ix[b];f=cache/f"{m['snapshot']}-{name}-{b}.json.gz"
        if not f.exists():
            r=requests.get(url+sec['packs'][p]+f'?range={o}-{o+n-1}',headers={'Range':f'bytes={o}-{o+n-1}','Cache-Control':'no-cache','Accept-Encoding':'identity'},timeout=15)
            assert r.status_code==206 and len(r.content)==n and r.headers.get('Content-Range','').startswith(f'bytes {o}-{o+n-1}/'),(r.status_code,len(r.content),n,r.headers.get('Content-Range'))
            f.write_bytes(r.content)
        return b,json.loads(gzip.decompress(f.read_bytes()))
    with concurrent.futures.ThreadPoolExecutor(max_workers=16) as ex:
        blocks[name]=dict(ex.map(fetch,wanted))
    print(name,len(wanted),'blocks',flush=True)
rows=[];cols=[];vals=[]
for r,mbid in enumerate(ids):
    i=ordinals[mbid]
    sec=m['sections']['profile_embedding'];sz=sec['block_size'];b=blocks['profile_embedding'][i//sz];p=i%sz
    off=sum(b['counts'][:p]);n=b['counts'][p]
    idx=np.frombuffer(base64.b64decode(b['indices']),'<i4')[off:off+n]
    v=np.frombuffer(base64.b64decode(b['values']),'i1')[off:off+n]*b['scales'][p]
    rows.extend([r]*n);cols.extend(idx);vals.extend(v)
    sec=m['sections']['signals'];sz=sec['block_size'];b=blocks['signals'][i//sz];p=i%sz
    v=np.frombuffer(base64.b64decode(b['data']),'i1').reshape(-1,b['dim'])[p]*b['scales'][p]*m['embeddings']['signals']['nn_scale']
    rows.extend([r]*len(v));cols.extend(np.arange(len(v))+m['stats']['artist']);vals.extend(v)
Y=sparse.csr_matrix((vals,(rows,cols)),shape=(len(ids),m['stats']['artist']+m['sections']['signals']['dim']),dtype=np.float32)
sparse.save_npz(cache/'artist-points.npz',Y)
(cache/'artists.json').write_text(json.dumps({'snapshot':m['snapshot'],'ids':ids,'ordinals':ordinals,'stats':m['stats']}))
print('artist points',Y.shape,Y.nnz,flush=True)

# Use exactly the deployed tokenizer/encoder rather than a Python approximation.
subprocess.run(['node','-e',r'''
const fs=require('node:fs'),{createGrounder}=require('./web/grounding.js');
const d=require('./web/directions.json').directions;
const b=fs.readFileSync('web/grounding-model.bin');
const g=createGrounder(async()=>({metadata:require('./web/grounding-model.json'),
    weights:b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)}));
(async()=>{
    const a=Object.fromEntries(d.map(x=>[x.name,x]));
    const phrases=[...new Set(d.flatMap(x=>[x.name,...(x.aliases||[]),...(x.descriptors||[])])
        .concat(['happy','joyful','sad','dark','bright','gospel','church music','metal','heavy metal','doom','doom metal',
        'pooped his pants','recorded underwater','annoying','stupid','depressing','acoustic','electronic','not happy','happy not']))];
    const result={};
    for(const s of phrases)result[s]=(await g(s,a)).embedding;
    fs.writeFileSync(process.argv[1],JSON.stringify(result));
    console.log(Object.keys(result).length,'text vectors');
})().catch(e=>{console.error(e);process.exitCode=1});
''',str(cache/'text-vectors.json')],cwd=root,check=True)
