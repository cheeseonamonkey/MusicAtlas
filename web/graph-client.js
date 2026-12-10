// Range-addressable static API. Independent gzip members, bounded concurrent
// requests, in-flight deduplication and an LRU cache shared by all operations.
//
// Persistent layer: snapshot data is immutable and content-keyed by snapshot
// id, so every whole file (section indexes, directories, ranking) and every
// fetched byte range is also stored in a Cache Storage cache named for the
// snapshot and the range-v1 layout. Later sessions -- and later queries in
// this one -- are served from disk instead of the network. The cache is an
// accelerator only: a miss, an eviction or a cache error always falls back
// to the network, and cold behaviour is unchanged.
// First-open index preload (user decision, 2026-12-09, revised): page
// open now downloads a core index ONCE -- the section structures, then
// profile_embedding+signals block pairs in popularity order, to a target
// size from the page's Performance prefs (16 MB shipped) -- under four
// conditions: progress is written to a sentinel entry in the snapshot
// cache where the page polls it for the status line; the download is
// one-time per snapshot and persistently cached; it runs on the warm
// scheduler lane, so a user-started computation always takes priority;
// and blocks already on disk are cache hits, so an interrupted preload
// resumes instead of restarting. The chosen size is the size on
// every link -- there is no smaller slow-link target; slow links are
// handled by the progress display, resumability and gentler fetch
// pacing. saveData still skips the preload outright (the platform
// contract is that background bytes are unwanted there). Profile
// rows are used at full width, always: there is no width setting
// (the user removed it -- download size is the only index knob),
// so exact and fast modes score against the same full-fidelity
// blocks.
// Link tiers, from a navigator.connection-shaped object: 'skip' under
// saveData, 'slow' on 2g-class links or a very low downlink estimate,
// 'normal' otherwise -- including when no signal is exposed at all.
// Tiers pace fetch concurrency only (see preload); they never
// shrink the download.
function warmLinkTier(connection){
 if(!connection)return 'normal';
 if(connection.saveData)return 'skip';
 const et=connection.effectiveType;
 if(et==='slow-2g'||et==='2g')return 'slow';
 if(typeof connection.downlink==='number'&&connection.downlink<0.5)return 'slow';
 return 'normal';
}
async function graphClient(manifestURL){
 const read=async(url,options={})=>{
  const immutable=new URL(url).pathname.includes('/data/');
  // A network-level failure (fetch TypeError: the browser
  // suspended a backgrounded tab -- Android Chrome does this
  // within seconds -- or the connection dropped) is transient:
  // retry with backoff instead of failing the whole run on one
  // aborted request. The backoff timers themselves freeze while
  // the tab is suspended, so the sequence effectively pauses
  // until the tab returns, then resumes. An HTTP status is a
  // real answer and fails at once, as does a user abort
  // (AbortError is not a TypeError).
  let error;
  for(let attempt=0;attempt<5;attempt++){
   try{
    const r=await fetch(url,{cache:immutable?'force-cache':'no-cache',...options});
    if(!r.ok)throw Error('Graph API: '+r.status);return r
   }catch(e){
    if(!(e instanceof TypeError))throw e;
    error=e;
    if(attempt<4)await new Promise(res=>setTimeout(res,[400,1200,3000,7000][attempt]));
   }
  }
  throw error;
 };
 const manifest=await (await read(manifestURL)).json();
 if(manifest.layout!=='range-v1')throw Error('The lazy graph index is not deployed yet.');
 const url=p=>new URL(p,manifestURL);
 const unzip=async bytes=>new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
 // Page prefs (the Performance panel), shared with the page through a
 // tiny dedicated Cache Storage entry -- the one store both the page
 // and this worker can read and write. Every default IS the shipped
 // behaviour, and any failure to read yields the defaults, so the
 // prefs can only ever change what the user explicitly set. preloadMB
 // is read ONCE here, at client construction: it is a property of
 // the downloaded index, not of any single search.
 // expansion and rescore are search-effort knobs and are re-read per
 // arithmetic dispatch (see dispatch below).
 const PREFS_DEFAULTS={expansion:1,rescore:120,preloadMB:16};
 async function readPrefs(){
  try{
   if(typeof caches==='undefined')return {...PREFS_DEFAULTS};
   const store=await caches.open('musicatlas-prefs-v1');
   const hit=await store.match(new URL('ma-prefs.json',manifestURL));
   if(!hit)return {...PREFS_DEFAULTS};
   const p=await hit.json();
   return {
    expansion:[.5,1,1.5].includes(p.expansion)?p.expansion:1,
    rescore:[60,120,240].includes(p.rescore)?p.rescore:120,
    preloadMB:[0,16,32,48,100].includes(p.preloadMB)?p.preloadMB:16
   };
  }catch{return {...PREFS_DEFAULTS}}
 }
 const prefsReady=readPrefs();
 // Profile blocks are used exactly as downloaded -- full width, no
 // quantisation step. (A width pref existed briefly; the user
 // removed the setting, so blocks pass through untouched and every
 // consumer reads the same full-fidelity rows.)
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
 let trimBusy=false,trimAgain=false;
 async function trimDisk(disk){
  // A write during a trim schedules a fresh pass rather than being ignored.
  if(trimBusy){trimAgain=true;return}
  trimBusy=true;
  try{
   const trim=async()=>{
    do{
     trimAgain=false;
     const ranges=(await disk.keys()).filter(k=>k.url.includes('?range='));
     for(const k of ranges.slice(0,Math.max(0,ranges.length-8192)))await disk.delete(k);
    }while(trimAgain);
   };
   // Serialize eviction across the normal worker and download-more worker.
   if(typeof navigator!=='undefined'&&navigator.locks?.request)
    await navigator.locks.request(cacheName+'-trim',trim);
   else await trim();
  }catch{}
  finally{trimBusy=false}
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
 let running=0,weight=0,userRunning=0,warmRunning=0,warmMax=2;
 const promote=new WeakMap();
 const schedule=(fn,warm=false)=>{
  let task;
  const promise=new Promise((resolve,reject)=>{task={fn,resolve,reject,warm};queue.push(task)});
  promote.set(promise,()=>{if(queue.includes(task)){task.warm=false;pump()}});
  pump();return promise;
 };
 function foreground(p,warm){if(!warm)promote.get(p)?.();return p}
 function shared(map,key,fn,warm){
  if(!map.has(key)){
   const request=schedule(fn,warm),job=request.catch(e=>{map.delete(key);throw e});
   promote.set(job,promote.get(request));map.set(key,job);
  }
  return foreground(map.get(key),warm);
 }
 function pump(){
  // Warm jobs are background-only: at most warmMax run at once (two, or
  // one on a slow link), and one starts only while no user job is
  // running or queued, so user-initiated fetches always win the
  // scheduler and warm-up fills idle capacity alone. (A warm fetch
  // already in flight is a single bounded range or file and finishes
  // on its own; user jobs still get the other slots at once.)
  for(let i=0;running<8&&i<queue.length;){
   const t=queue[i];
   if(t.warm&&(warmRunning>=warmMax||userRunning>0||queue.some(q=>!q.warm))){i++;continue}
   queue.splice(i,1);running++;if(t.warm)warmRunning++;else userRunning++;
   Promise.resolve().then(t.fn).then(t.resolve,t.reject).finally(()=>{running--;if(t.warm)warmRunning--;else userRunning--;pump()});
  }
 }
 function resource(path,warm=false){
  return shared(directories,path,async()=>unzip(await cachedBytes(url(path))),warm);
 }
 function directory(name,warm=false){const d=manifest[name];return typeof d==='string'?resource(d,warm):Promise.resolve(d)}
 function index(section,warm=false){
  const d=manifest.sections[section];
  if(!d)throw Error('Unknown data section');
  return shared(indexes,section,async()=>unzip(await cachedBytes(url(d.index))),warm);
 }
 function remember(key,data,bytes){
  if(cache.has(key))weight-=cache.get(key).bytes;
  cache.delete(key);cache.set(key,{data,bytes});weight+=bytes;
  while(weight>8*1024*1024&&cache.size>1){const [k,v]=cache.entries().next().value;cache.delete(k);weight-=v.bytes}
 }
 async function blocks(section,ids,warm=false){
  if(!ids.length)return [];
  const d=manifest.sections[section],idx=await index(section,warm),jobs=new Map(),fresh=[];
  for(const i of new Set(ids)){
   const key=section+':'+i;
   if(cache.has(key)){const v=cache.get(key);cache.delete(key);cache.set(key,v);jobs.set(i,Promise.resolve(v.data));continue}
   if(pending.has(key)){jobs.set(i,foreground(pending.get(key),warm));continue}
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
    promote.set(job,promote.get(request));pending.set(f.key,job);jobs.set(f.i,job);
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
 // First-open index preload (see header). Structures first (every
 // query needs them), then profile_embedding+signals block pairs in
 // popularity order -- chart rank first, degree as the hub tiebreak.
 // The pair is the joint vector every arithmetic score reads, and
 // the two sections share block numbering, so one walk covers both.
 // Evidence sections (fact/witness/incidence), the search blocks and
 // the topology rows stay on-demand: they serve deliberate follow-up
 // clicks and per-query operands, not the shared scoring index.
 // Progress is charged in wire bytes from the section indexes; the
 // structures phase is charged a flat allowance (measured ~2.2 MB
 // against the live snapshot: ~0.95 MB of section indexes plus the
 // ranking and directory files).
 const PRELOAD_STRUCTURE_BYTES=2.5*1024*1024;
 const PRELOAD_MORE_BYTES=140*1024*1024;
 const preloadKey=()=>url('ma-preload.json');
 async function writeSentinel(state){
  const disk=await diskCache();if(!disk)return;
  try{await disk.put(preloadKey(),new Response(JSON.stringify({snapshot:manifest.snapshot,...state,updated:Date.now()}),{headers:{'content-type':'application/json'}}))}catch{}
 }
 async function readSentinel(){
  const disk=await diskCache();if(!disk)return null;
  try{const hit=await disk.match(preloadKey());return hit?await hit.json():null}catch{return null}
 }
 async function popularityWalk(targetBytes,progress,warm=true){
  for(const name of Object.keys(manifest.sections))await index(name,warm);
  for(const name of ['search_directory','artist_starts'])if(typeof manifest[name]==='string')await directory(name,warm);
  const rank=manifest.ranking?await resource(manifest.ranking,warm):null;
  let fetched=PRELOAD_STRUCTURE_BYTES;
  const note=async done=>{await writeSentinel({target:targetBytes,bytes:fetched,done});progress?.({phase:'preload',message:done?'Index ready':'Downloading the index',visited:fetched,total:targetBytes})};
  await note(false);
  const pe=manifest.sections.profile_embedding,sg=manifest.sections.signals;
  if(!rank||!Array.isArray(rank.degree)||!pe||!sg)throw Error('Incomplete preload index');
  if(targetBytes<=fetched){await note(true);return fetched}
  const [peIdx,sgIdx]=await Promise.all([index('profile_embedding',warm),index('signals',warm)]);
  const queued=new Set(),work=[];
  let planned=fetched;
  const walk=ids=>{
   for(const id of ids){
    if(planned>=targetBytes)return false;
    const b=Math.floor(id/pe.block_size);
    if(queued.has(b))continue;queued.add(b);
    const r1=peIdx[b],r2=sgIdx[b];if(!r1||!r2)continue;
    planned+=r1[2]+r2[2];work.push([b,r1[2]+r2[2]]);
   }
   return true;
  };
  const popular=rank.popular||{};
  const charted=Object.keys(popular).map(Number).sort((a,b)=>popular[a]-popular[b]);
  if(walk(charted)&&planned<targetBytes){
   const byDegree=[];
   for(let i=0;i<rank.degree.length;i++)if(rank.degree[i]>0)byDegree.push(i);
   byDegree.sort((a,b)=>rank.degree[b]-rank.degree[a]);
   walk(byDegree);
  }
  for(let i=0;i<work.length;i+=48){
   const chunk=work.slice(i,i+48);
   await blocks('profile_embedding',chunk.map(([b])=>b),warm);
   await blocks('signals',chunk.map(([b])=>b),warm);
   for(const [,n] of chunk)fetched+=n;
   await note(false);
  }
  await note(true);
  return fetched;
 }
 let preloadStarted=false;
 async function preload(){
  if(!await diskCache())return; // no Cache Storage (Node, private mode): nothing to preload into
  const prefs=await prefsReady;
  if(!prefs.preloadMB)return;
  let tier='normal';
  try{tier=warmLinkTier(typeof navigator!=='undefined'?navigator.connection:null)}catch{}
  if(tier==='skip')return;
  warmMax=tier==='slow'?1:2;
  const target=prefs.preloadMB*1024*1024; // every link: the chosen size, never shrunk
  const prior=await readSentinel();
  if(prior&&prior.done&&prior.target>=target)return; // one-time per snapshot, already done
  await popularityWalk(target,null,true);
 }
 function ensurePreload(){if(!preloadStarted){
  preloadStarted=true;
  preload().catch(()=>{}).finally(()=>{preloadStarted=false});
 }}
 let catalog;
 const conceptCatalog=()=>catalog??=(read(url('../../directions.json')).then(r=>r.json()).then(d=>Object.fromEntries(d.directions.map(a=>[a.name,{...a,aliases:[...(a.aliases||[]),...(a.phrase?[a.phrase]:[])]}]))).catch(e=>{catalog=null;throw e}));
 const hasConcept=node=>node?.base?.kind==='concept'||(node?.ops||[]).some(o=>o.kind==='concept'||(o.kind==='expr'&&hasConcept(o.target)));
 const groundConcept=Grounding.createGrounder(async()=>{
  const [metadata,weights]=await Promise.all([read(url('../../grounding-model.json')).then(r=>r.json()),read(url('../../grounding-model.bin')).then(r=>r.arrayBuffer())]);
  return {metadata,weights};
 });
 const graph=createGraph({manifest,blocks,rows,directory,resource,groundConcept});
 const dispatch=async(path,params={},progress)=>{
  switch(path){
   case '/api/stats':return graph.stats();
   case '/api/categories':return manifest.categories||null;
   case '/api/profile':return graph.profile(params.artist,params.offset,params.year,progress,relationshipMask(params));
   case '/api/artists':return graph.search(params.q,progress,params.expand,params.exact);
   case '/api/path':return graph.path(params.from,params.to,relationshipMask(params),progress,params.limit??1);
   case '/api/neighbors':return graph.neighbors(params.artist,relationshipMask(params),params.offset,progress);
   case '/api/generate':return graph.generate(params.artist,relationshipMask(params),params,progress);
   case '/api/arithmetic':{const prefs=await readPrefs();return graph.arithmetic(params.ast,await conceptCatalog(),progress,{fast:!!params.fast,expansion:prefs.expansion,rescore:prefs.rescore})}
   case '/api/preload-more':{const bytes=await popularityWalk(PRELOAD_MORE_BYTES,progress,false);return {ok:true,bytes}}
   case '/api/arith-context':return graph.arithContext(params.base,await conceptCatalog());
   case '/api/inspect':return graph.inspect(params.req,await conceptCatalog(),progress);
   case '/api/placement':return graph.placement(params.items,await conceptCatalog(),progress);
   case '/api/warm':await graph.warmArtists(params.artists||[]);return {ok:true};
   case '/api/map-links':return graph.mapLinks(params.artists,relationshipMask(params),progress,params);
   case '/api/evidence':return graph.evidence(params.artist,params.other,params.offset,progress);
   default:throw Error('Unknown graph operation');
  }
 };
 // The preload starts at construction (page open). The first
 // completed user operation re-checks it as a safety net, in case
 // construction raced a storage hiccup; ensurePreload is one-shot,
 // and a completed preload is skipped by its sentinel, so the net
 // costs nothing when the preload already ran.
 const USER_OPS=new Set(['/api/artists','/api/profile','/api/path','/api/neighbors','/api/generate','/api/arithmetic','/api/inspect','/api/placement','/api/map-links','/api/evidence']);
 ensurePreload();
 return async(path,params={},progress)=>{
  const value=await dispatch(path,params,progress);
  if(USER_OPS.has(path))ensurePreload();
  return value;
 };
}
if(typeof module!=='undefined'){globalThis.createGraph=require('./graph.js').createGraph;globalThis.Grounding=require('./grounding.js');Object.assign(globalThis,require('./relationships.js'));module.exports={graphClient,warmLinkTier}}
