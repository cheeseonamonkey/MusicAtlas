// Settings panel: performance preferences, data actions and debug log.
// Search settings travel in each computation request; preload sizing is
// configured independently. Only localStorage persists user choices.
{ // Block scope: app.js already owns the top-level name $, and a second top-level const $ is a SyntaxError that kept this whole file from ever executing.
const $=id=>document.getElementById(id);
const PANEL_VERSION=new URL(document.currentScript.src).search;
const MB=1024*1024;
const fmtMB=n=>n==null?'':(n/MB).toFixed(1)+' MB';

// ---------- Debug log ----------
// Ring buffer, rendered into the read-only textarea in Data >
// Advanced. Scope, stated plainly: this log sees the main thread --
// page lifecycle, tab switches, settings changes, errors, preload
// milestones, and this page's own fetches. The graph worker's
// internal block fetches are not visible from here; a computation's
// own progress counters ride the status line instead.
const LOG_MAX=500,logLines=[];
function stamp(){const d=new Date;return d.toTimeString().slice(0,8)+'.'+String(d.getMilliseconds()).padStart(3,'0')}
function log(tag,msg){
 const line=stamp()+' ['+tag+'] '+msg;
 logLines.push(line);if(logLines.length>LOG_MAX)logLines.splice(0,logLines.length-LOG_MAX);
 const ta=$('debug-log');if(ta){ta.value=logLines.join('\n');ta.scrollTop=ta.scrollHeight}
}
window.MALog=log;
log('page','log started (main thread only -- worker-internal fetches are not visible here)');
log('page','loaded '+location.pathname+' · ua: '+navigator.userAgent);
try{const c=navigator.connection;if(c)log('net','connection: '+(c.effectiveType||'?')+' · downlink ~'+(c.downlink??'?')+' Mbps · saveData '+(!!c.saveData))}catch{}
window.addEventListener('error',e=>log('error',(e.message||'unknown error')+(e.filename?' @ '+e.filename.split('/').pop()+':'+e.lineno:'')));
window.addEventListener('unhandledrejection',e=>log('error','unhandled rejection: '+(e.reason?.message||e.reason||'unknown')));
document.addEventListener('visibilitychange',()=>log('page',document.hidden?'tab hidden (browser may suspend the page)':'tab visible again'));
const rawFetch=window.fetch.bind(window);
window.fetch=async(...args)=>{
 const t0=performance.now();
 const req=args[0],url=typeof req==='string'?req:(req?.url||'');
 const range=(args[1]?.headers&&(args[1].headers.Range||args[1].headers.range))||(typeof req==='object'?req?.headers?.get?.('range'):null);
 try{
  const r=await rawFetch(...args);
  log('fetch',(url.split('/').slice(-2).join('/')||url)+' -> '+r.status+' · '+Math.round(performance.now()-t0)+' ms'+(range?' · '+range:'')+(r.headers.get('content-length')?' · '+r.headers.get('content-length')+' B':''));
  return r;
 }catch(e){log('fetch',(url.split('/').slice(-2).join('/')||url)+' FAILED after '+Math.round(performance.now()-t0)+' ms: '+e.message);throw e}
};

// ---------- Prefs ----------
const PREFS_KEY='ma-prefs';
const PREFS_DEFAULTS={expansion:1,rescore:120,preloadMB:16};
function validPrefs(p){
 return {
  expansion:[.5,1,1.5].includes(p?.expansion)?p.expansion:1,
  rescore:[60,120,240].includes(p?.rescore)?p.rescore:120,
  preloadMB:[0,16,32,48,100].includes(p?.preloadMB)?p.preloadMB:16
 };
}
function loadPrefs(){
 try{return validPrefs(JSON.parse(localStorage.getItem(PREFS_KEY)||'null'))}
 catch{return {...PREFS_DEFAULTS}}
}
const prefs=loadPrefs();
function persistPrefs(){
 try{localStorage.setItem(PREFS_KEY,JSON.stringify(prefs));return true}
 catch(e){log('prefs','settings not saved: '+e.message);return false}
}
window.MASearchPrefs=()=>Object.freeze({expansion:prefs.expansion,rescore:prefs.rescore});
window.MAPreloadMB=()=>prefs.preloadMB;
function configurePreload(){
 if(document.querySelector('meta[name="static-graph"]'))
  window.MAWorker?.send('/api/preload-config',{preloadMB:prefs.preloadMB}).catch(e=>log('preload',e.message));
}
configurePreload();
function syncPrefControls(){
 if($('pref-expansion'))$('pref-expansion').value=String(prefs.expansion);
 if($('pref-rescore'))$('pref-rescore').value=String(prefs.rescore);
 if($('pref-preload'))$('pref-preload').value=String(prefs.preloadMB);
}
// Control feedback: a control that starts work acknowledges it --
// dimmed and disabled while the change is applied, a brief note in
// its section's summary line when done, then back to rest. No
// control that triggers work sits silent while the work runs.
function ctlFeedback(el,note){
 if(!el)return;
 const area=el.closest('section,details');
 const sum=area?area.querySelector('summary small,.settings-head small'):null;
 el.classList.add('ctl-working');el.disabled=true;
 if(sum)sum.textContent=' \u00b7 working\u2026';
 setTimeout(()=>{
  el.classList.remove('ctl-working');el.disabled=false;
  if(sum){sum.textContent=' \u00b7 '+note;setTimeout(()=>{if(sum.textContent===' \u00b7 '+note)sum.textContent=''},3000)}
 },450);
}
function bindPref(id,key,parse){
 const el=$(id);if(!el)return;
 el.addEventListener('change',()=>{
  prefs[key]=parse(el.value);
  const saved=persistPrefs();
  if(key==='preloadMB')configurePreload();
  log('prefs',key+' = '+prefs[key]+(saved?'':' (session only)'));
  ctlFeedback(el,saved?'saved':'session only');
 });
}
bindPref('pref-expansion','expansion',v=>Number(v));
bindPref('pref-rescore','rescore',v=>Number(v));
bindPref('pref-preload','preloadMB',v=>Number(v));
syncPrefControls();
window.addEventListener('storage',e=>{
 if(e.key!==PREFS_KEY)return;
 const old=window.MASearchPrefs(),oldPreload=prefs.preloadMB;
 Object.assign(prefs,loadPrefs());syncPrefControls();
 if(oldPreload!==prefs.preloadMB)configurePreload();
 if(old.expansion!==prefs.expansion||old.rescore!==prefs.rescore)
  document.dispatchEvent(new Event('musicatlas-search-prefs-changed'));
});
// Search prefs are passed directly to the worker; no mirror store.

// ---------- Suggestion deck: one row, hide forever ----------
// Hidden state persists in localStorage; the Graph settings toggle
// is the way back. The deck's cards are rendered by app.js into
// #arith-cards; hiding the container never touches the query box.
const DECK_KEY='ma-deck-hidden';
function deckHidden(){try{return localStorage.getItem(DECK_KEY)==='1'}catch{return false}}
function setDeck(hidden){
 const deck=$('arith-examples');if(deck)deck.hidden=hidden;
 const toggle=$('show-suggestions');if(toggle)toggle.checked=!hidden;
 try{localStorage.setItem(DECK_KEY,hidden?'1':'0')}catch{}
 log('ui','suggestions '+(hidden?'hidden':'shown'));
}
if($('deck-hide'))$('deck-hide').addEventListener('click',()=>setDeck(true));
if($('show-suggestions'))$('show-suggestions').addEventListener('change',e=>setDeck(!e.target.checked));
setDeck(deckHidden());

// ---------- Settings + mode observation (log only) ----------
for(const area of ['settings','perf-settings','data-settings']){
 const el=$(area);if(!el)continue;
 el.addEventListener('change',e=>{
  const t=e.target;if(!t.id||t.id.startsWith('pref-'))return;
  log('setting',t.id+' = '+(t.type==='checkbox'?t.checked:t.value));
 });
}
for(const b of document.querySelectorAll('[data-mode]'))b.addEventListener('click',()=>log('mode','tab -> '+b.dataset.mode));
if($('submit'))$('submit').addEventListener('click',()=>log('ui','Find connections / Explore clicked'));
if($('arith-run'))$('arith-run').addEventListener('click',()=>log('ui','Compute clicked'));
const fastToggle=$('fast-mode');
if(fastToggle)fastToggle.addEventListener('change',()=>log('mode','fast '+(fastToggle.checked?'on':'off')+' (same index; reduced search effort only)'));

// ---------- Index preload progress ----------
// The worker's preload writes a sentinel into the snapshot cache;
// poll it and show progress on the status line (and in Data) until
// it completes. Polling stops once done -- the Data line keeps the
// persistent state.
let preloadTimer=null,preloadLastLog=0,preloadDone=false;
async function pollPreload(){
 try{
  const m=await (await rawFetch('api/v1/manifest.json',{cache:'no-store'})).json();
  if(preloadDone)return;
  const cacheName='musicatlas-ranges-'+(m.layout||'range-v1')+'-'+m.snapshot;
  const store=await caches.open(cacheName);
  const hit=await store.match(new URL('ma-preload.json',new URL('api/v1/manifest.json',location.href)));
  const span=$('preload-status'),detail=$('preload-detail');
  if(!hit){if(detail)detail.textContent='Index: not downloaded yet on this device -- it downloads once, in the background, the first time the page opens.';return}
  const s=await hit.json();
  const fresh=Date.now()-(s.updated||0)<5*60*1000;
  if(s.done){
   preloadDone=true;if(preloadTimer)clearInterval(preloadTimer);
   if(span)span.textContent='';
   if(detail)detail.textContent='Index on this device: ~'+fmtMB(s.bytes)+' cached (snapshot '+String(m.snapshot).slice(0,8)+'\u2026). Later visits reuse it; only a new snapshot downloads again.';
   log('preload','done -- ~'+fmtMB(s.bytes)+' cached of '+fmtMB(s.target)+' target');
  }else{
   const txt='Downloading the index\u2026 '+fmtMB(s.bytes)+' / '+fmtMB(s.target);
   if(span)span.textContent=fresh?txt:'';
   if(detail)detail.textContent='Index: '+txt+' (one-time; runs in the background and always yields to a computation you start).';
   if(s.bytes-preloadLastLog>=5*MB){preloadLastLog=s.bytes;log('preload',txt)}
  }
 }catch{}
}
pollPreload();
preloadTimer=setInterval(()=>{if(!document.hidden)pollPreload()},2000);

// ---------- Data actions ----------
let moreWorker=null;
if(window.MAWorker)window.MAWorker.onClear=()=>{
 moreWorker?.terminate();moreWorker=null;
 const btn=$('download-more');
 if(btn){btn.disabled=false;btn.textContent='Download more of the index'}
 log('data','cache cleared in another tab; reload to resume');
};
if($('download-more'))$('download-more').addEventListener('click',()=>{
 if(moreWorker)return;
 const btn=$('download-more'),detail=$('preload-detail');
 let w;
 try{w=new Worker('graph-worker.js'+PANEL_VERSION)}catch(e){log('data','download-more: worker failed to start: '+e.message);return}
 moreWorker=w;
 btn.disabled=true;btn.textContent='Downloading\u2026';
 log('data','download-more started (popularity walk, up to ~140 MB)');
 w.onmessage=({data})=>{
  if(data.progress){
   const p=data.progress;
   if(p.phase==='preload'){btn.textContent='Downloading\u2026 '+fmtMB(p.visited)+' / '+fmtMB(p.total);if(detail)detail.textContent='Index: downloading more\u2026 '+fmtMB(p.visited)+' / '+fmtMB(p.total)}
  }else{
   w.terminate();moreWorker=null;btn.disabled=false;btn.textContent='Download more of the index';
   if(data.error){log('data','download-more failed: '+data.error);if(detail)detail.textContent='Index: the extended download failed ('+data.error+'). What was fetched stays cached.'}
   else{log('data','download-more finished -- ~'+fmtMB(data.value?.bytes)+' charged');preloadDone=false;pollPreload()}
  }
 };
 w.onerror=()=>{w.terminate();moreWorker=null;btn.disabled=false;btn.textContent='Download more of the index';log('data','download-more: worker error')};
 w.postMessage({id:1,path:'/api/preload-more',params:{}});
});
if($('clear-data'))$('clear-data').addEventListener('click',async()=>{
 if(!confirm('Clear all MusicAtlas data stored in this browser?\n\nThis removes the downloaded index, cached results and saved settings for this site, then reloads the page.'))return;
 log('data','clearing all site data');
 const btn=$('clear-data'),sum=$('data-summary');
 if(btn){btn.disabled=true;btn.textContent='Clearing\u2026'}
 if(sum)sum.textContent=' \u00b7 clearing\u2026';
 try{moreWorker?.terminate()}catch{}
 window.MAWorker?.broadcastClear?.();
 try{
  for(const k of await caches.keys())if(k.startsWith('musicatlas-')){
   const remove=()=>caches.delete(k);
   if(k.startsWith('musicatlas-ranges-')&&navigator.locks?.request)
    await navigator.locks.request(k+'-trim',remove);
   else await remove();
  }
 }catch(e){log('data','cache deletion failed: '+e.message)}
 for(const store of [localStorage,sessionStorage]){
  try{for(let i=store.length-1;i>=0;i--){const key=store.key(i);if(key&&(key.startsWith('musicatlas-')||['ma-prefs','ma-deck-hidden','ma-graph-settings-v1'].includes(key)))store.removeItem(key)}}catch{}
 }
 location.reload();
});
if($('copy-log'))$('copy-log').addEventListener('click',async()=>{
 const ta=$('debug-log');if(!ta)return;
 try{await navigator.clipboard.writeText(ta.value);log('ui','debug log copied')}catch{ta.select();document.execCommand?.('copy');log('ui','debug log selected for copying')}
});
log('page','panel ready');

}