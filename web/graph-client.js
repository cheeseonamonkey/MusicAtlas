// Range-addressable static API. Independent gzip members, bounded concurrent
// requests, in-flight deduplication and an LRU cache shared by all operations.
//
// Persistent layer: snapshot data is immutable and content-keyed by snapshot
// id, so every whole file (section indexes, directories, ranking) and every
// fetched byte range is also stored in a Cache Storage cache named for the
// snapshot and the range-v1 layout. Later sessions -- and later queries in
// this one -- are served from disk instead of the network. The cache is an
// accelerator only: a miss, an eviction or a cache error always falls back
// to the network, and cold behaviour is unchanged. A background warm-up
// starts the moment the client is constructed (page open), fills idle
// bandwidth only, and pre-caches the structures and popularity-ordered
// blocks most likely to serve the first queries, under a hard byte cap.
async function graphClient(manifestURL){
 const read=async(url,options={})=>{
  const immutable=new URL(url).pathname.includes('/data/');
  const r=await fetch(url,{cache:immutable?'force-cache':'no-cache',...options});
  if(!r.ok)throw Error('Graph API: '+r.status);return r
 };
 const manifest=await (await read(manifestURL)).json();
 if(manifest.layout!=='range-v1')throw Error('The lazy graph index is not deployed yet.');
 const url=p=>new URL(p,manifestURL);
 const unzip=async bytes=>new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
 // The manifest itself is never disk-cached: it is the freshness anchor
 // that names the current snapshot. Everything under data/<snapshot>/ is
 // immutable, so once the snapshot id is known its bytes can be cached
 // forever; a new snapshot id rotates the cache name and the sweep below
 // deletes the previous snapshot's cache.
 const cacheName=manifest.snapshot?'musicatlas-ranges-'+manifest.layout+'-'+manifest.snapshot:null;
 const diskCache=async()=>{
  if(!cacheName||typeof caches==='undefined')return null;
  try{return await caches.open(cacheName)}catch{return null}
 };
 if(cacheName&&typeof caches!=='undefined'){
  try{for(const key of await caches.keys())if(key.startsWith('musicatlas-ranges-')&&key!==cacheName)await caches.delete(key)}catch{}
  try{if(typeof navigator!=='undefined'&&navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{})}catch{}
  // Byte guard: if the origin's stored data has grown past the budget,
  // shed the oldest range entries (whole files are small and stay).
  (async()=>{const disk=await diskCache();if(!disk)return;
   try{
    if(typeof navigator==='undefined'||!navigator.storage||!navigator.storage.estimate)return;
    let est=await navigator.storage.estimate();
    if(!est||!est.usage||est.usage<=256*1024*1024)return;
    const ranges=(await disk.keys()).filter(k=>k.url.includes('?range='));
    for(let i=0;i<ranges.length&&est&&est.usage>256*1024*1024;i+=25){
     for(const k of ranges.slice(i,i+25))await disk.delete(k);
     est=await navigator.storage.estimate();
    }
   }catch{}
  })();
 }
 // Whole-file entries are never count-trimmed (all indexes, directories and
 // the ranking file together are ~2 MB); range entries are capped by count,
 // oldest first -- Cache Storage keys() is insertion-ordered.
 let trimBusy=false;
 async function trimDisk(disk){
  if(trimBusy)return;trimBusy=true;
  try{
   const ranges=(await disk.keys()).filter(k=>k.url.includes('?range='));
   for(const k of ranges.slice(0,Math.max(0,ranges.length-2048)))await disk.delete(k);
  }catch{}
  trimBusy=false;
 }
 // Read-through disk cache for whole immutable files. Only a successful,
 // complete body is stored (arrayBuffer() resolves only at completion).
 async function cachedBytes(target){
  const disk=await diskCache();
  if(disk){try{const hit=await disk.match(target);if(hit)return await hit.arrayBuffer()}catch{}}
  const bytes=await (await read(target)).arrayBuffer();
  if(disk){try{await disk.put(target,new Response(bytes));trimDisk(disk)}catch{}}
  return bytes;
 }
 const indexes=new Map(),directories=new Map(),cache=new Map(),pending=new Map(),queue=[];
 let running=0,weight=0,userRunning=0,warmRunning=0;
 const schedule=(fn,warm=false)=>new Promise((resolve,reject)=>{queue.push({fn,resolve,reject,warm});pump()});
 function pump(){
  // Warm jobs are background-only: at most two run at once, and one starts
  // only while no user job is running or queued, so user-initiated fetches
  // always win the scheduler and warm-up fills idle capacity alone. (A
  // warm fetch already in flight is a single bounded range or file and
  // finishes on its own; user jobs still get the other slots at once.)
  for(let i=0;running<8&&i<queue.length;){
   const t=queue[i];
   if(t.warm&&(warmRunning>=2||userRunning>0||queue.some(q=>!q.warm))){i++;continue}
   queue.splice(i,1);running++;if(t.warm)warmRunning++;else userRunning++;
   Promise.resolve().then(t.fn).then(t.resolve,t.reject).finally(()=>{running--;if(t.warm)warmRunning--;else userRunning--;pump()});
  }
 }
 function resource(path,warm=false){
  if(!directories.has(path))directories.set(path,schedule(async()=>unzip(await cachedBytes(url(path))),warm).catch(e=>{directories.delete(path);throw e}));
  return directories.get(path);
 }
 function directory(name,warm=false){const d=manifest[name];return typeof d==='string'?resource(d,warm):Promise.resolve(d)}
 function index(section,warm=false){
  if(!indexes.has(section)){
   const d=manifest.sections[section];
   if(!d)throw Error('Unknown data section');
   indexes.set(section,schedule(async()=>unzip(await cachedBytes(url(d.index))),warm).catch(e=>{indexes.delete(section);throw e}));
  }
  return indexes.get(section);
 }
 function remember(key,data,bytes){
  cache.set(key,{data,bytes});weight+=bytes;
  while(weight>8*1024*1024&&cache.size>1){const [k,v]=cache.entries().next().value;cache.delete(k);weight-=v.bytes}
 }
 async function blocks(section,ids,warm=false){
  if(!ids.length)return [];
  const d=manifest.sections[section],idx=await index(section,warm),jobs=new Map(),fresh=[];
  for(const i of new Set(ids)){
   const key=section+':'+i;
   if(cache.has(key)){const v=cache.get(key);cache.delete(key);cache.set(key,v);jobs.set(i,Promise.resolve(v.data));continue}
   if(pending.has(key)){jobs.set(i,pending.get(key));continue}
   const record=idx[i];if(!record)throw Error('Invalid graph block '+key);
   fresh.push({i,key,pack:record[0],start:record[1],size:record[2]});
  }
  fresh.sort((a,b)=>a.pack-b.pack||a.start-b.start);
  const groups=[];
  for(const f of fresh){
   const g=groups[groups.length-1],end=f.start+f.size;
   // Coalesce only close ranges; avoid hauling unrelated megabytes.
   if(g&&g.pack===f.pack&&f.start-g.end<=8192&&end-g.start<=262144){g.members.push(f);g.end=end}
   else groups.push({pack:f.pack,start:f.start,end,members:[f]});
  }
  for(const g of groups){
   const target=url(d.packs[g.pack]),range='bytes='+g.start+'-'+(g.end-1);
   const key=new URL(target);key.searchParams.set('range',range);
   const request=schedule(async()=>{
    const disk=await diskCache();
    if(disk){try{const hit=await disk.match(key);if(hit){const bytes=await hit.arrayBuffer();if(bytes.byteLength===g.end-g.start)return bytes;await disk.delete(key)}}catch{}}
    let error;
    for(let attempt=0;attempt<2;attempt++){
     try{
      const r=await read(target,{headers:{Range:range},cache:attempt?'reload':'no-cache'});
      if(r.status!==206){await r.body?.cancel();throw Error('Static host did not return a byte range')}
      const bytes=await r.arrayBuffer(),header=r.headers.get('content-range');
      if(bytes.byteLength!==g.end-g.start||(header&&!header.startsWith(range.replace('=',' ')+'/')))throw Error('Incorrect graph byte range');
      if(disk&&bytes.byteLength<=262144){try{await disk.put(key,new Response(bytes));trimDisk(disk)}catch{}}
      return bytes;
     }catch(e){error=e}
    }
    throw error;
   },warm);
   for(const f of g.members){
    const job=request.then(bytes=>unzip(bytes.slice(f.start-g.start,f.start-g.start+f.size))).then(data=>{remember(f.key,data,f.size);return data}).catch(async e=>{
     // Bytes that fail to decompress are a poisoned cache entry (H3): evict
     // the range so the next visit refetches instead of failing on the same
     // entry until the snapshot rotates.
     const disk=await diskCache();if(disk){try{await disk.delete(key)}catch{}}
     throw e;
    }).finally(()=>pending.delete(f.key));
    pending.set(f.key,job);jobs.set(f.i,job);
   }
  }
  return Promise.all(ids.map(i=>jobs.get(i)));
 }
 async function rows(section,ids){
  if(!ids.length)return [];
  const n=manifest.sections[section].block_size;
  const keys=ids.map(i=>Math.floor(i/n)),data=await blocks(section,keys);
  return ids.map((i,j)=>data[j][i%n]);
 }
 // Background warm-up (see header). Order is deliberate: section indexes
 // and directories first (every query needs them, ~1.2 MB in total), then
 // the ranking file (the snapshot's own popularity signal: ListenBrainz
 // chart ranks plus per-artist graph degree), then blocks for artists in
 // popularity order -- chart rank first, degree as the hub tiebreak --
 // across the sections a first query touches (neighbourhoods, details,
 // arithmetic). Evidence sections (fact/witness/incidence) and the search
 // term blocks are left to opportunistic caching: they serve deliberate
 // follow-up clicks, not first queries. The cap counts wire bytes from
 // the section indexes; phases 1-2 are charged a flat 2.5 MB allowance
 // (measured ~2.2 MB against the live snapshot).
 const WARM_CAP=24*1024*1024;
 async function warmUp(){
  if(!await diskCache())return; // no Cache Storage (Node, private mode): nothing to warm into
  try{if(typeof navigator!=='undefined'&&navigator.connection&&navigator.connection.saveData)return}catch{}
  try{
   for(const name of Object.keys(manifest.sections))await index(name,true).catch(()=>{});
   for(const name of ['search_directory','artist_starts'])if(typeof manifest[name]==='string')await directory(name,true).catch(()=>{});
   let rank=null;
   if(manifest.ranking)rank=await resource(manifest.ranking,true).catch(()=>null);
   if(!rank||!Array.isArray(rank.degree))return;
   const sections=['topology','artist','profile_embedding','neighbors','signals','profile'].filter(s=>manifest.sections[s]&&manifest.sections[s].block_size);
   if(!sections.length)return;
   const queued=new Set(),work=new Map(sections.map(s=>[s,[]]));
   let bytes=2.5*1024*1024;
   const walk=async ids=>{
    for(const id of ids){
     if(bytes>=WARM_CAP)return false;
     for(const s of sections){
      const b=Math.floor(id/manifest.sections[s].block_size),key=s+':'+b;
      if(queued.has(key))continue;queued.add(key);
      const rec=(await index(s,true).catch(()=>null))?.[b];
      if(!rec)continue;
      bytes+=rec[2];work.get(s).push(b);
     }
    }
    return true;
   };
   const popular=rank.popular||{};
   const charted=Object.keys(popular).map(Number).sort((a,b)=>popular[a]-popular[b]);
   if(await walk(charted)&&bytes<WARM_CAP){
    const byDegree=[];
    for(let i=0;i<rank.degree.length;i++)if(rank.degree[i]>0)byDegree.push(i);
    byDegree.sort((a,b)=>rank.degree[b]-rank.degree[a]);
    await walk(byDegree);
   }
   for(const s of sections){
    const list=work.get(s);
    for(let i=0;i<list.length;i+=48)await blocks(s,list.slice(i,i+48),true).catch(()=>{});
   }
  }catch{}
 }
 warmUp();
 let catalog;
 const conceptCatalog=()=>catalog??=(read(url('../../directions.json')).then(r=>r.json()).then(d=>Object.fromEntries(d.directions.map(a=>[a.name,{...a,aliases:[...(a.aliases||[]),...(a.phrase?[a.phrase]:[])]}]))).catch(e=>{catalog=null;throw e}));
 const hasConcept=node=>node?.base?.kind==='concept'||(node?.ops||[]).some(o=>o.kind==='concept'||(o.kind==='expr'&&hasConcept(o.target)));
 const groundConcept=Grounding.createGrounder(async()=>{
  const [metadata,weights]=await Promise.all([read(url('../../grounding-model.json')).then(r=>r.json()),read(url('../../grounding-model.bin')).then(r=>r.arrayBuffer())]);
  return {metadata,weights};
 });
 const graph=createGraph({manifest,blocks,rows,directory,resource,groundConcept});
 return async(path,params={},progress)=>{
  switch(path){
   case '/api/stats':return graph.stats();
   case '/api/categories':return manifest.categories||null;
   case '/api/profile':return graph.profile(params.artist,params.offset,params.year,progress,relationshipMask(params));
   case '/api/artists':return graph.search(params.q,progress,params.expand,params.exact);
   case '/api/path':return graph.path(params.from,params.to,relationshipMask(params),progress,params.limit??1);
   case '/api/neighbors':return graph.neighbors(params.artist,relationshipMask(params),params.offset,progress);
   case '/api/generate':return graph.generate(params.artist,relationshipMask(params),params,progress);
   case '/api/arithmetic':return graph.arithmetic(params.ast,await conceptCatalog(),progress);
   case '/api/arith-context':return graph.arithContext(params.base,await conceptCatalog());
   case '/api/inspect':return graph.inspect(params.req,await conceptCatalog(),progress);
   case '/api/placement':return graph.placement(params.items,await conceptCatalog(),progress);
   case '/api/warm':await graph.warmArtists(params.artists||[]);return {ok:true};
   case '/api/map-links':return graph.mapLinks(params.artists,relationshipMask(params),progress,params);
   case '/api/evidence':return graph.evidence(params.artist,params.other,params.offset,progress);
   default:throw Error('Unknown graph operation');
  }
 };
}
if(typeof module!=='undefined'){globalThis.createGraph=require('./graph.js').createGraph;globalThis.Grounding=require('./grounding.js');Object.assign(globalThis,require('./relationships.js'));module.exports={graphClient}}
