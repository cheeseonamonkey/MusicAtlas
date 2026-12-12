const $=id=>document.getElementById(id);
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const button=(text,action,cls)=>{const b=el('button',text,cls);b.type='button';b.onclick=action;return b};
const link=(source,text='Source')=>{const a=el('a',text);try{const u=new URL(source);if(u.protocol==='https:'){a.href=u.href;a.target='_blank';a.rel='noopener noreferrer'}}catch{}return a};
const listen=(...terms)=>link(spotifySearch(...terms),'Spotify ↗');
const spinner=text=>{const n=el('span',undefined,'loading');n.append(el('span',undefined,'spinner'),el('span',text,'loading-text'));return n};
const staticMode=!!document.querySelector('meta[name="static-graph"]');
const assetVersion=new URL(document.currentScript.src).search;
let worker,workerStopped=false;const pending=new Map();let requestID=0;
function ensureWorker(){
 if(worker)return worker;
 worker=new Worker('graph-worker.js'+assetVersion);
 worker.onmessage=({data})=>{const p=pending.get(data.id);if(!p)return;if(data.progress){p.progress?.(data.progress);return}pending.delete(data.id);p.clean();data.error?p.reject(Error(data.error)):p.resolve(data.value)};
 worker.onerror=()=>{for(const p of pending.values()){p.clean();p.reject(Error('Graph worker failed'))}pending.clear();worker.terminate();worker=null};
 return worker
}
async function api(path,params={},options={}){
 const {signal,progress}=options;
 if(!staticMode){const r=await fetch(path+'?'+new URLSearchParams(params),{signal});const v=await r.json();if(!r.ok)throw Error(v.error||'Request failed');return v}
 if(path==='/api/arithmetic'&&window.MASearchPrefs)params={...params,prefs:params.prefs||window.MASearchPrefs()};
 if(signal?.aborted||workerStopped)throw new DOMException('Aborted','AbortError');
 ensureWorker();
 return new Promise((resolve,reject)=>{
  const id=++requestID,clean=()=>signal?.removeEventListener('abort',abort);
  const abort=()=>{pending.delete(id);clean();worker.postMessage({cancel:id});reject(new DOMException('Aborted','AbortError'))};
  pending.set(id,{resolve,reject,progress,clean});signal?.addEventListener('abort',abort,{once:true});worker.postMessage({id,path,params});
 });
}

const cacheResetChannel=staticMode&&typeof BroadcastChannel==='function'
 ?new BroadcastChannel('musicatlas-cache-clear'):null;
window.MAWorker={
 get stopped(){return workerStopped},
 send:(path,params)=>api(path,params),
 broadcastClear(){
  cacheResetChannel?.postMessage({type:'clear'});
  this.stop();
 },
 stop(){
  workerStopped=true;worker?.terminate();worker=null;
  for(const p of pending.values()){p.clean();p.reject(new DOMException('Aborted','AbortError'))}
  pending.clear();
 }
};
cacheResetChannel?.addEventListener('message',e=>{
 if(e.data?.type==='clear'){
  window.MAWorker.stop();
  window.MAWorker.onClear?.();
 }
});
const model=new AtlasMap(),pages=new Map();
const growth=new Map(),spent=new Set();
let mode='path',dimension='2D',operation,inspection,routeSet=[],routeIndex=0,seed=0,rootID=null,rootTotal=0,selectedID=null,refreshTimer;
const viewer=new MapViewer($('network'),{onNode:selectNode,onLink:selectLink,onFallback:()=>{dimension='2D';syncDimension()},onBackground:()=>{if(!model.projection)return;selectedID=null;viewer.select(null);$('detail').replaceChildren()}});
const policy=()=>Object.fromEntries(Array.from(document.querySelectorAll('#filter-options input'),e=>[e.name,e.checked]));
const generation=()=>({seed,ranking:$('ranking').value,variation:Number($('variation').value),fraction:Number($('fraction').value),decay:Number($('decay').value),depth:Number($('depth').value),maxBranch:Number($('max-branch').value),maxConnections:Number($('max-connections').value)});
const weave=()=>Number($('weave').value)/100;
const linkReserve=o=>Math.min(Math.floor(o.maxConnections*.5),Math.round(o.maxConnections*weave()*.65));
const newBudget=o=>o.maxConnections-linkReserve(o);
let applyingKnob=false;
function applyKnob(id){
 const t=Number($(id).value)/100,round=(v,n=0)=>Number(v.toFixed(n));
 const values=id==='growth-amount'?{
  fraction:round(.05+.9*t,2),decay:round(.4+.55*t,2),depth:1+Math.round(5*t), 'max-branch':Math.round(4+56*t*t),'max-connections':Math.round(10+450*t*t)
 }:id==='discovery'?{variation:round(.05+.95*t,2),ranking:t>.7?'balanced':'popular'}:{};
 applyingKnob=true;for(const [key,value] of Object.entries(values)){$(key).value=value;$(key).dispatchEvent(new Event('input'))}applyingKnob=false;
}

let readoutClock=null,wakeLock=null;
const PHASE_LABELS={pool:'Gathering candidates',words:'Placing words',areas:'Building genre areas',finish:'Finishing the map'};
function holdWakeLock(){
 if(!operation||operation.signal.aborted||!readoutClock||document.hidden)return;
 // Optional and harmless where unsupported: keep the screen
 // awake during a computation (the screen-sleep half of the
 // backgrounded-tab problem). Chrome drops the lock when the
 // tab hides; begin() and the visibility handler re-acquire it.
 try{const p=navigator.wakeLock?.request('screen');if(p)p.then(w=>{if(!operation||operation.signal.aborted||!readoutClock||document.hidden){w.release();return}wakeLock=w;w.addEventListener?.('release',()=>{if(wakeLock===w)wakeLock=null})},()=>{})}catch{}
}
function dropWakeLock(){const w=wakeLock;wakeLock=null;try{w?.release()}catch{}}
function status(text='',busy=false,cls){if(readoutClock){clearInterval(readoutClock);readoutClock=null}dropWakeLock();$('status').replaceChildren(...(text?[busy?spinner(text):el('span',text,cls)]:[]))}
function fail(opt,text,phase){
 // The persistent error state: plain words, error styling, and
 // it stays in the status line until the next run replaces it --
 // never a spinner that just stops or a message that vanishes.
 if(opt.signal.aborted)return;
 $('submit').disabled=false;$('grow').disabled=false;
 status('Failed'+(phase?' during '+phase:'')+': '+text,false,'status-error');
}
function begin(text){
 clearTimeout(refreshTimer);operation?.abort();operation=new AbortController();const signal=operation.signal;
 status(text,true);
 // The readout beside the spinner: the current phase name, then --
 // gray and small -- its counter (n of max where the engine knows
 // a max, a bare count where it doesn't), the run's block total,
 // elapsed seconds, and an ETA only when the current counter's own
 // measured rate supports one. The interval re-renders the last
 // real progress event; it never invents progress.
 const state={t0:Date.now(),label:text,unit:null,visited:null,total:null,blocks:null,key:'',samples:[]};
 const loading=$('status').querySelector('.loading'),main=loading?.querySelector('.loading-text'),prog=loading?el('span',undefined,'prog'):null;
 if(prog)loading.append(prog);
 const fmt=n=>n.toLocaleString();
 const render=()=>{
  if(!prog||signal.aborted)return;
  // One line, counters first: the phase's n-of-max counter and
  // the block total are the readout; the ETA follows; elapsed
  // seconds come last and only alongside a real counter -- a
  // bare seconds tick is not information about what is going
  // on. The line never wraps (see .prog/.loading in style.css):
  // overflow truncates from the right, dropping the secondary
  // details first.
  const parts=[];
  if(state.visited!=null)parts.push((state.unit?state.unit+' ':'')+fmt(state.visited)+(state.total!=null?'/'+fmt(state.total):''));
  if(state.blocks!=null)parts.push('blocks '+fmt(state.blocks));
  const s=state.samples;
  if(state.total!=null&&s.length>=4){
   // ETA only from a demonstrably steady rate: the retained
   // window's two halves must agree within a factor of two. A
   // phase whose early units pay one-off fetch costs (seed
   // blocks, the grounder download) has a rate still in motion,
   // and extrapolating it prints a wild number -- measured live,
   // an ungated rule briefly claimed ~700s for a step that ended
   // in ~8s. The newer half's rate is the estimate.
   const mid=s.length>>1,a=s[0],m=s[mid],b=s[s.length-1];
   const r1=m.t>a.t?(m.v-a.v)/((m.t-a.t)/1000):0,r2=b.t>m.t?(b.v-m.v)/((b.t-m.t)/1000):0;
   if(r1>0&&r2>0&&Math.max(r1,r2)/Math.min(r1,r2)<=2&&state.total>b.v){
    const eta=(state.total-b.v)/r2-(Date.now()-b.t)/1000;
    if(eta>0.5&&eta<900)parts.push('~'+Math.max(1,Math.round(eta))+'s left in this step');
   }
  }
  if(parts.length)parts.push(Math.round((Date.now()-state.t0)/1000)+'s');
  prog.textContent=parts.length?' · '+parts.join(' · '):'';
 };
 readoutClock=setInterval(render,500);holdWakeLock();
 const opt={signal,phase:'',progress:p=>{
  if(signal.aborted)return;
  state.label=(p.phase&&PHASE_LABELS[p.phase])||p.message||state.label;
  if(main)main.textContent=state.label;
  if(p.phase||p.message)opt.phase=state.label.replace(/^./,c=>c.toLowerCase());
  const key=(p.phase||'')+'|'+(p.unit||'')+'|'+(p.total??'');
  if(key!==state.key){state.key=key;state.samples=[];state.unit=p.unit||null;state.visited=null;state.total=null}
  if(p.visited!=null){state.visited=p.visited;state.total=p.total??null;state.samples.push({t:Date.now(),v:p.visited});if(state.samples.length>24)state.samples.shift()}
  if(p.blocks!=null)state.blocks=p.blocks;
  render();
 }};
 $('status').append(button('Cancel',()=>{if(operation?.signal!==signal)return;operation.abort();$('submit').disabled=false;$('grow').disabled=false;status(opt.phase?'Stopped during '+opt.phase:'Cancelled')}));
 $('submit').disabled=true;$('grow').disabled=true;
 return opt;
}
function finish(opt,text=''){if(!opt.signal.aborted){$('submit').disabled=false;$('grow').disabled=false;status(text)}}
function inspect(){inspection?.abort();inspection=new AbortController();$('records').replaceChildren();return inspection}
function clearMap(){
 clearTimeout(refreshTimer);rootID=selectedID=null;rootTotal=0;growth.clear();spent.clear();$('shuffle').disabled=true;$('generation-summary').textContent='';$('settings-summary').textContent='';
 inspect();dimensionRequest++;model.clear();pages.clear();routeSet=[];viewer.destroy();$('map-tools').hidden=true;$('export').disabled=true;$('detail').replaceChildren();$('result').replaceChildren()
}
function syncDimension(){for(const b of $('dimension').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.dimension===dimension))}
function draw(fit=false,relayout=true){
 $('network').hidden=false;$('map-tools').hidden=false;$('export').disabled=false;
 // One export per view: a projection exports as the single
 // consolidated zip (export-scene.js); the map JSON and SVG
 // exports belong to the connection and explore views.
 $('export').hidden=!!model.projection;$('export-svg').hidden=!!model.projection;$('export-zip').hidden=!model.projection;
 $('proj-legend').hidden=!model.projection;
 $('proj-density').hidden=!model.projection;
 $('proj-reset').hidden=!model.projection;
 syncProjGrow();
 viewer.mode(dimension);viewer.update(model,fit,relayout);
 // Selection reconciliation for projections: a re-render (a
 // slider move, a tab switch) rebuilds the renderers, so a
 // surviving selection gets its panel and highlight back, and
 // a selection whose point the re-render dropped clears.
 if(model.projection&&viewer.selected){
  if(model.nodes.has(viewer.selected)){if(!$('detail').childElementCount)selectNode(viewer.selected);else viewer.select(viewer.selected)}
  else{selectedID=null;viewer.select(null)}
 }
 $('map-count').textContent=model.projection?'Local embedding projection · '+[...model.nodes.values()].filter(n=>!n.hidden).length+' points':model.nodes.size.toLocaleString()+' artists · '+model.links.size.toLocaleString()+' links';
 $('grow').hidden=!staticMode||model.projection;$('shuffle').hidden=!staticMode||!rootID;
 $('settings-summary').textContent=rootID?'· '+model.links.size+' links':'';
 generationSummary();
}
function heading(name,text){$('result').replaceChildren(el('h2',name));if(text)$('result').append(el('p',text))}
function writeURL(mutate){
 const u=new URL(location.href),state=new URLSearchParams(u.hash.replace(/^#/,''));
 // Canonical form: state keys live in the fragment only, so a
 // completion write also scrubs any pre-fragment copies out of
 // the query string (old shared links self-heal on completion).
 for(const k of ['from','to','cats','artist','q'])u.searchParams.delete(k);
 mutate(state,u.searchParams);
 const s=[...state].map(([k,v])=>encodeURIComponent(k)+'='+encodeURIComponent(v)).join('&');
 u.hash=s?'#'+s:'';
 history.replaceState(null,'',u);
}
function permalink(id){writeURL((state,q)=>{q.set('tab','explore');for(const k of ['from','to','cats','q'])state.delete(k);if(id)state.set('artist',id);else state.delete('artist')})}
// --- Shareable URL state ---
// The address bar is the share link for all three tabs, and it
// only ever describes a FINISHED view: writes happen at
// completion points -- an arithmetic compute has rendered
// (cache hits included), a connection search has rendered, an
// explore map has reached its permalink point -- and nowhere
// else. A bare tab switch, typing, or an in-flight, aborted or
// failed compute writes nothing. The tab stays a query
// parameter (?tab=arithmetic); the per-tab state rides the
// fragment (#q=...): path: from and to (the artist IDs picked()
// resolved, or the typed names when no ID was resolved) plus
// cats, the enabled relationship categories, written only when
// they leave the defaults (all but covers); explore: artist,
// the map's root; arithmetic: q, the query text exactly as
// typed. Each completion write replaces the whole state, so
// the fragment never carries another tab's leftovers. Fragment
// values are encodeURIComponent'd, so hostile query text (the
// + and % in "Weezer + 50% trance") round-trips exactly, and
// writes go through history.replaceState, so the history never
// grows. applyURL also honours the pre-fragment format (state
// in the query string) per key, so old shared links still land.
function writePathParams(from,to){
 const enabled=Object.keys(relationshipTypes).filter(k=>policy()[k]);
 const defaults=Object.keys(relationshipTypes).filter(k=>k!=='covers');
 writeURL((state,q)=>{
  q.set('tab','path');
  state.delete('artist');state.delete('q');
  state.set('from',from);if(to)state.set('to',to);else state.delete('to');
  if(enabled.join()===defaults.join())state.delete('cats');else state.set('cats',enabled.join(','));
 });
}
function writeArithParams(text){
 writeURL((state,q)=>{
  q.set('tab','arithmetic');
  for(const k of ['from','to','cats','artist'])state.delete(k);
  state.set('q',text);
 });
}
const artistIDPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function fillArtistInput(id,value){
 const input=$(id);input.value=value;
 if(artistIDPattern.test(value))input.dataset.id=value;else delete input.dataset.id;
}
function applyURL(){
 const query=new URLSearchParams(location.search),frag=new URLSearchParams(location.hash.replace(/^#/,''));
 // State rides the fragment; links shared before the move carry
 // it in the query string, so fall back per key when the
 // fragment has none.
 const state=k=>frag.has(k)?frag.get(k):query.get(k);
 const tab=query.get('tab')||(state('artist')?'explore':'path');
 if(tab==='arithmetic'){
  setMode('arithmetic',false);
  const q=state('q');
  if(q)arithDataReady.then(()=>{
   // URL fills obey the query-immutability rule: only a
   // pristine field (empty and untouched) may be filled, and
   // the fill is a plain value assignment, so it neither marks
   // the field dirty nor overwrites anything the user typed.
   if(mode!=='arithmetic'||!arithPristine())return;
   $('arith-input').value=q;runArith();
  });
  return;
 }
 if(tab==='explore'){
  setMode('explore',false);
  const artist=state('artist');
  if(artist){fillArtistInput('from',artist);submit()}
  return;
 }
 setMode('path',false);
 const cats=state('cats');
 if(cats!==null){
  const enabled=new Set(cats.split(',').filter(Boolean));
  for(const input of document.querySelectorAll('#filter-options input'))input.checked=enabled.has(input.name);
  $('filter-options').onchange?.();
 }
 const from=state('from');
 if(from){fillArtistInput('from',from);const to=state('to');if(to)fillArtistInput('to',to);submit()}
}
window.addEventListener('popstate',applyURL);
function setMode(next,clear=true){
 if(clear){operation?.abort();closeOptions.forEach(fn=>fn());clearMap();status();$('submit').disabled=false;$('grow').disabled=false}
 mode=next;$('destination').hidden=next==='explore';$('to').required=next==='path';
 $('generation-settings').hidden=next==='path'||!staticMode;$('advanced-generation').hidden=next==='path'||!staticMode;$('submit').textContent=next==='path'?'Find connections':'Explore';
 $('search').hidden=next==='arithmetic';$('arithmetic').hidden=next!=='arithmetic';
 const fastSlot=$('fast-slot');if(fastSlot)fastSlot.hidden=next!=='arithmetic';
 // Graph settings live below the graph now, outside the search
 // form the arithmetic tab hides, so the panel stays in one place
 // on every tab and no longer moves. What still changes per tab
 // is relevance: the generation sections don't apply to
 // arithmetic, whose projection uses the layout controls alone,
 // so they hide there exactly as they did when the panel moved.
 const settingsNote=$('settings').querySelector('.settings-note');
 if(next==='arithmetic'){
  $('generation-settings').hidden=true;$('advanced-generation').hidden=true;if(settingsNote)settingsNote.hidden=true;
 }else if(settingsNote)settingsNote.hidden=false;
 if(next==='arithmetic'){$('arith-input').focus();dealSuggestions()}
 else{arithHiddenFlight=null;arithFailedAway=null}
 for(const b of document.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',String(b.dataset.mode===next));
}
function appendLinks(links){
 for(const e of links){model.addNode(e.from);model.addConnection(e.from.id,e)}
}
function appendPage(p){
 model.addNode(p.root);
 const remaining=generation().maxConnections;
 let added=0;
 for(const e of p.steps){
  if(added>=remaining)break;
  const before=model.links.size;model.addConnection(p.root.id,e);added+=model.links.size-before;
 }
 pages.set(p.root.id,p.next);
}
async function crossLinks(opt,previous=new Set(),used=model.links.size){
 if(!staticMode||!weave()||model.nodes.size<3)return false;
 const settings=generation(),remaining=Math.min(settings.maxConnections-used,linkReserve(settings));
 if(remaining<=0||settings.fraction===0)return false;
 const sources=[...model.nodes.keys()].filter(id=>!previous.has(id));
 if(!sources.length&&previous.size)sources.push(...[...previous].slice(0,64));
 if(!sources.length)return false;
 const edges=await api('/api/map-links',{artists:[...model.nodes.keys()],sources,existing:[...model.links.values()].map(e=>[e.source,e.target]),...policy(),...settings,fraction:Math.min(1,.25+weave()),maxConnections:remaining},opt);
 if(!opt.signal.aborted){appendLinks(edges);return edges.length>0}
}
function generationSummary(){
 if(!rootID)return;
 const o=generation(),direct=[...model.links.values()].filter(e=>e.source===rootID||e.target===rootID).length;
 const budget=Math.min(o.maxBranch,Math.ceil(rootTotal*o.fraction),newBudget(o));
 const capped=budget<Math.ceil(rootTotal*o.fraction);
 $('generation-summary').textContent=direct+' / '+rootTotal.toLocaleString()+' direct · '+model.links.size+' links · '+o.maxConnections+' per growth'+(linkReserve(o)?' ('+linkReserve(o)+' reserved for cross-links)':'')+(capped?' · branch capped':'');
}
async function openArtist(value,opt,refresh=false){
 const config=generation();
 const p=await api(staticMode?'/api/generate':'/api/neighbors',{artist:value,...policy(),...config,maxConnections:newBudget(config)},opt);
 if(opt.signal.aborted)return;
 const selected=refresh?selectedID:null;
 if(refresh){inspect();model.clear();pages.clear();growth.clear();spent.clear()}else clearMap();
 rootID=p.root.id;rootTotal=p.total;$('shuffle').disabled=!staticMode;
 model.addNode({...p.root,root:true});
 if(staticMode)appendLinks(p.links);else appendPage(p);
 heading(p.root.name,p.total.toLocaleString()+' direct connections. Grow the whole map, or select an artist to expand their connections.');
 draw(!refresh);selectNode(model.nodes.has(selected)?selected:p.root.id);permalink(p.root.id);
 const added=await crossLinks(opt);if(opt.signal.aborted)return;
 if(added)draw(false);
 finish(opt,refresh?'Map updated · '+model.links.size+' links':'')
}
function refreshGraph(){
 clearTimeout(refreshTimer);if(!rootID||mode!=='explore'||!staticMode)return;
 if([...$('settings').querySelectorAll('input')].some(e=>!e.checkValidity())){operation?.abort();$('submit').disabled=false;$('grow').disabled=false;status('Check generation settings.');return}
 const id=rootID;operation?.abort();status('Updating map…',true);$('submit').disabled=true;
 refreshTimer=setTimeout(async()=>{
  if(rootID!==id)return;
  const opt=begin('Updating map…');
  try{await openArtist(id,opt,true)}catch(e){fail(opt,e.message)}
 },180)
}
function renderRoute(index){
 const p=routeSet[index];if(!p)return;routeIndex=index;selectedID=null;viewer.select(null);inspect();model.clear();pages.clear();growth.clear();spent.clear();$('detail').replaceChildren();
 model.addNode(p.start);let from=p.start;
 heading('Connection path',p.degrees+' '+(p.degrees===1?'degree':'degrees')+' of separation');
 if(routeSet.length>1){
  const choice=el('select');choice.setAttribute('aria-label','Connection chain');
  routeSet.forEach((r,i)=>{const option=el('option','Chain '+(i+1)+' of '+routeSet.length+' · '+r.steps.slice(0,-1).map(s=>s.to.name).join(' → '));option.value=i;choice.append(option)});
  choice.value=index;choice.onchange=()=>renderRoute(Number(choice.value));$('result').append(choice)
 }
 const name=a=>{const n=el('div',undefined,'artist');n.append(button(a.name,()=>selectNode(a.id)));return n};
 $('result').append(name(from));
 for(const step of p.steps){
  const a=from,line=el('div',step.description||connectionText(a,step.to,step),'edge');line.style.borderLeftColor=category(step.kind)?.color||'#888';
  line.append(listen(...listeningTerms(a,step.to,step)));
  if(staticMode)line.append(button('Evidence',()=>showEvidence(a.id,step.to.id)));
  $('result').append(line,name(step.to));model.addConnection(a.id,step);from=step.to
 }
 draw(true)
}
async function findPath(from,to,opt){
 const p=await api('/api/path',{from,to,...policy(),limit:staticMode?6:1},opt);
 if(opt.signal.aborted)return;clearMap();
 if(!p.found){
  // Distinguish the three causes the old single message conflated (B2).
  if(p.reason==='limit')heading('No connection found','No path within the '+(p.limit??20)+' link search limit. A longer connection may exist.');
  else if(Object.values(policy()).some(v=>!v))heading('No connection found','No path between these artists with the current category filters.');
  else heading('No connection found','No path exists between these artists in this corpus.');
  finish(opt);return
 }
 routeSet=[p,...(p.alternatives||[])];renderRoute(0);finish(opt)
}
function selectNode(id){
 const n=model.nodes.get(id);if(!n)return;selectedID=id;viewer.select(id);inspect();
 const panel=$('detail');panel.replaceChildren(el('strong',n.name));
 if(n.type||n.disambiguation)panel.append(el('small',[n.type,n.disambiguation].filter(x=>x&&x!=='Unknown').join(' · ')));
 if(n.virtual){
  panel.append(el('p',n.role==='result'?'Computed expression point, not an artist.':'Embedded semantic target, not an artist.'));
  // A word or area point selected on the graph inspects like
  // the same point in the results list -- the differential is
  // one tap away, not a dead end. The result point is the
  // expression itself and has no differential to show.
  if(model.projection&&n.kind==='genre')panel.append(button('Inspect',()=>openInspector({kind:'area',name:n.name})));
  else if(model.projection&&(n.kind==='word'||n.role==='concept'))panel.append(button('Inspect',()=>openInspector({kind:'phrase',surface:n.name})));
  return;
 }
 if(model.projection){
  panel.append(listen(n.name),button('Explore artist',()=>searchArtist(n)));
  // Nearby: the artists nearest this point in the space, as a
  // plain list in this panel -- one bare evaluation of the
  // point, read as a list; not a re-embedding.
  panel.append(button('Nearby',()=>showNearby(n,panel)));
  // Snap (3D only): the camera centres on the point and makes
  // it the orbit pivot; the view's Fit returns the pivot to
  // the scene centre.
  if(dimension==='3D')panel.append(button('Snap',()=>viewer.focus(n.id)));
  // Remove from view: hides the point from this rendering
  // only -- the per-render hidden set; recomputing restores
  // it, and no other point moves.
  if(n.role==='neighbor')panel.append(button('Remove from view',()=>removeFromView(n)));
  if(!n.virtual)panel.append(button('Embed neighbourhood',()=>embedNeighbourhood(n)));
  if(arithViewStack.length)panel.append(button('Back to expression result',backToExpression));
  return;
 }
 const expand=button('Expand',()=>expandNode(id));expand.disabled=pages.get(id)===null;
 panel.append(document.createTextNode(' '),expand,listen(n.name));
 if(staticMode)panel.append(button('Evidence',()=>showEvidence(id)),button('Memberships',()=>showTimeline(id)));
 if(routeSet.length){
  const p=routeSet[routeIndex],chain=[p.start,...p.steps.map(s=>s.to)],i=chain.findIndex(a=>a.id===id);
  if(i>0)panel.append(button('Previous',()=>selectNode(chain[i-1].id)));
  if(i>=0&&i<chain.length-1)panel.append(button('Next',()=>selectNode(chain[i+1].id)))
 }
}
// The Nearby list for a selected projection point: a bare
// arithmetic evaluation of the point itself returns the merged
// nearest list for its profile; the artist rows of that list,
// with their scores, are the answer. Rendered into the
// selection panel; a re-click or a new selection supersedes an
// in-flight lookup.
let nearbySeq=0,nearbyAbort=null;
async function showNearby(n,panel){
 const seq=++nearbySeq;nearbyAbort?.abort();const ctl=new AbortController();nearbyAbort=ctl;
 let box=panel.querySelector('.nearby-list');
 if(!box){box=el('div',undefined,'nearby-list');panel.append(box)}
 box.replaceChildren(el('p','Finding nearby artists…'));
 try{
  const out=await api('/api/arithmetic',{ast:{base:{id:n.id,name:n.name},ops:[]}}, {signal:ctl.signal});
  if(seq!==nearbySeq||!panel.isConnected)return;
  const rows=(out.results||[]).filter(a=>(a.kind||'artist')==='artist').slice(0,12);
  box.replaceChildren(el('strong','Nearest artists'));
  if(!rows.length){box.append(el('p','No nearby artists found.'));return}
  for(const a of rows){
   const row=el('div',undefined,'artist');
   row.append(button(a.name,()=>{if(model.nodes.has(a.id))selectNode(a.id);else searchArtist({id:a.id,name:a.name})}),el('span',Math.round(a.score*100)+'%'));
   box.append(row);
  }
 }catch(e){
  if(seq!==nearbySeq||ctl.signal.aborted)return;
  box.replaceChildren(el('p','Nearby lookup failed: '+e.message));
 }
}
function removeFromView(n){
 arithHiddenPoints.add(n.id);
 const node=model.nodes.get(n.id);if(node)node.hidden=true;
 selectedID=null;viewer.select(null);$('detail').replaceChildren();
 draw(false);
}
async function extendMap(id,frontier){
 const opt=begin(frontier?'Growing map…':'Expanding…');
 try{
  const settings=generation(),before=model.links.size,previous=new Set(model.nodes.keys());
  if(staticMode){
   const exclude=frontier?[]:[...new Set([...model.links.values()].filter(e=>e.source===id||e.target===id).map(e=>e.source===id?e.target:e.source))];
   const p=await api('/api/generate',{artist:id,...policy(),...settings,maxConnections:newBudget(settings),depth:1,known:[...previous],exclude,...(frontier?{frontier,freshOnly:true}:{})},opt);
   if(opt.signal.aborted)return;
   appendLinks(p.links);
   if(frontier){for(const a of frontier)growth.set(a,(growth.get(a)||0)+1);for(const a of p.exhausted)spent.add(a)}
   else if(!p.links.length&&p.exhausted.includes(id))pages.set(id,null);
  }else{
   const p=await api('/api/neighbors',{artist:id,...policy(),offset:pages.get(id)||0},opt);if(opt.signal.aborted)return;appendPage(p)
  }
  const added=model.links.size-before;
  if(added){draw(false);selectNode(frontier&&model.nodes.has(selectedID)?selectedID:id)}
  await crossLinks(opt,previous,added);if(opt.signal.aborted)return;
  if(model.links.size>before+added)draw(false);
  if(!added)selectNode(frontier&&model.nodes.has(selectedID)?selectedID:id);
  finish(opt,model.links.size>before?'Added '+(model.links.size-before).toLocaleString()+' links':frontier?'No new artists in this round. Try Grow map again or expand an artist.':'No more connections in this batch.')
 }catch(e){fail(opt,e.message)}
}
function expandNode(id){return extendMap(id)}
$('grow').onclick=async()=>{
 if(!model.nodes.size)return;
 const adjacent=new Map([...model.nodes.keys()].map(id=>[id,new Set()]));
 for(const e of model.links.values()){adjacent.get(e.source)?.add(e.target);adjacent.get(e.target)?.add(e.source)}
 const candidates=[...model.nodes.keys()].filter(id=>!spent.has(id)&&(model.nodes.get(id).connections??Infinity)>adjacent.get(id).size);
 if(!candidates.length){status('No unexplored connections remain in this map.');return}
 // Rotate through the least-explored branches, avoiding exhausted leaves.
 candidates.sort((a,b)=>(growth.get(a)||0)-(growth.get(b)||0)||((model.nodes.get(b).interest||0)-(model.nodes.get(a).interest||0))*.05+adjacent.get(a).size-adjacent.get(b).size||a.localeCompare(b));
 await extendMap(rootID||model.nodes.keys().next().value,candidates.slice(0,32))
};
function selectLink(id){
 const e=model.links.get(id);if(!e)return;selectedID=null;viewer.select(null);inspect();const a=model.nodes.get(e.source),b=model.nodes.get(e.target);
 $('detail').replaceChildren(el('p',e.description||connectionText(a,b,e)));
 if(e.kind==='displacement')return;
 if(e.url)$('detail').append(listen(...listeningTerms(a,b,e)));
 if(staticMode)$('detail').append(button('Evidence',()=>showEvidence(a.id,b.id)))
}
async function showEvidence(a,b,offset=0){
 const c=offset?inspection:inspect(),panel=$('records');if(!offset)panel.append(el('h2',b?'Shared evidence':'Evidence'));
 const loading=spinner('Reading records…');panel.append(loading);if(!offset)panel.scrollIntoView({block:'start'});
 try{
  const p=await api('/api/evidence',{artist:a,...(b?{other:b}:{}),offset},{signal:c.signal});if(c.signal.aborted)return;loading.remove();
  if(!offset)panel.append(el('p',p.total.toLocaleString()+' source records'));
  for(const f of p.records){const n=el('article',undefined,'evidence-record');n.append(el('strong',f.title),el('p',f.kind+' · '+f.participants.map(x=>x.name+' ('+x.role+')').join('; ')),listen(f.title,f.participants.find(p=>p.role==='performer')?.name),document.createTextNode(' · '),link(f.source,'Source record'));panel.append(n)}
  if(p.next!==null){const more=button('More records',()=>{more.remove();showEvidence(a,b,p.next)});panel.append(more)}
 }catch(e){if(!c.signal.aborted)loading.replaceWith(el('p',e.message))}
}

function period(r){
 const date=d=>d?.filter(x=>x!==null).join('-');
 return (date(r.begin)||'Unknown start')+' – '+(date(r.end)||(r.ended?'Ended; date unknown':'End not recorded'))
}
async function showTimeline(id,offset=0,year=''){
 const c=offset?inspection:inspect(),panel=$('records');
 if(!offset){
  panel.append(el('h2','Memberships & roles'));
  const form=el('form',undefined,'year'),input=el('input');input.type='number';input.placeholder='Year';input.value=year;input.setAttribute('aria-label','Year');
  const submit=el('button','Filter');submit.type='submit';form.append(input,submit);form.onsubmit=e=>{e.preventDefault();showTimeline(id,0,input.value)};panel.append(form)
 }
 const loading=spinner('Reading timeline…');panel.append(loading);if(!offset)panel.scrollIntoView({block:'start'});
 try{
  const p=await api('/api/profile',{artist:id,offset,...policy(),...(year?{year:Number(year)}:{})},{signal:c.signal});if(c.signal.aborted)return;loading.remove();
  if(!offset)panel.append(el('p',p.total+' relationships. Unknown dates remain unknown.'));
  for(const r of p.records){const n=el('article',undefined,'evidence-record');n.append(button(r.other.name,()=>searchArtist(r.other)),el('p',r.kind+' · '+period(r)+(r.attributes.length?' · '+r.attributes.join(', '):'')),listen(r.other.name),document.createTextNode(' · '),link(r.source,'Source record'));panel.append(n)}
  if(p.next!==null){const more=button('More relationships',()=>{more.remove();showTimeline(id,p.next,year)});panel.append(more)}
 }catch(e){if(!c.signal.aborted)loading.replaceWith(el('p',e.message))}
}
function autocomplete(key){
 const input=$(key),options=$(key+'-options');let timer,controller,sequence=0;
 const close=()=>{sequence++;clearTimeout(timer);controller?.abort();options.replaceChildren()};
 input.addEventListener('input',()=>{delete input.dataset.id;close();const q=input.value.trim();if(q.length<2)return;const version=sequence;timer=setTimeout(async()=>{controller=new AbortController();options.append(spinner('Searching…'));try{const found=await api('/api/artists',{q},{signal:controller.signal});if(version!==sequence)return;options.replaceChildren();const pick=a=>{input.value=a.name;input.dataset.id=a.id;close()};
    const display=a=>a.name+(a.disambiguation?' — '+a.disambiguation:a.type&&a.type!=='Unknown'?' · '+a.type:'');
    for(const a of found){
     const row=el('div',undefined,'suggestion');row.append(button(display(a),()=>pick(a)));
     if(a.matches>1){row.append(button('+'+(a.matches-1),async()=>{try{const all=await api('/api/artists',{q:a.name,expand:true});if(version!==sequence)return;row.replaceChildren(...all.map((v,i)=>button(display(v)+(v.disambiguation?'':' · '+v.id.slice(0,8)),()=>pick(v))))}catch(e){if(version===sequence)row.append(el('small',e.message))}}))}
     options.append(row)
    }if(!found.length)options.append(el('p','No matches'))}catch(e){if(version===sequence&&e.name!=='AbortError')options.replaceChildren(el('p',e.message))}},250)});
 input.addEventListener('keydown',e=>{if(e.key==='Escape')close();if(e.key==='ArrowDown'){options.querySelector('button')?.focus();e.preventDefault()}});
 document.addEventListener('click',e=>{if(e.target!==input&&!options.contains(e.target))close()});
 return close
}

const closeOptions=['from','to'].map(autocomplete);
async function picked(id,opt){
 const input=$(id),value=input.value.trim();if(input.dataset.id)return input.dataset.id;
 if(!staticMode)return value;
 const found=await api('/api/artists',{q:value},opt),exact=found.find(a=>a.name.toLowerCase()===value.toLowerCase());
 return exact?.id||value
}
async function submit(){
 clearTimeout(refreshTimer);closeOptions.forEach(fn=>fn());$('settings').open=false;$('filters').open=false;
 const opt=begin(mode==='path'?'Finding connections…':'Reading graph…');
 try{
  if(mode==='path'){const [from,to]=await Promise.all([picked('from',opt),picked('to',opt)]);if(!opt.signal.aborted){await findPath(from,to,opt);if(!opt.signal.aborted)writePathParams(from,to)}}
  else{const from=await picked('from',opt);if(!opt.signal.aborted)await openArtist(from,opt)}
 }catch(e){fail(opt,e.message)}
}
function searchArtist(a){setMode('explore');$('from').value=a.name;$('from').dataset.id=a.id;submit()}
$('search').onsubmit=e=>{e.preventDefault();submit()};
for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>{if(mode!==b.dataset.mode)setMode(b.dataset.mode)};
$('reset').onclick=()=>{
 setMode('path');arithResultClear();for(const id of ['from','to']){$(id).value='';delete $(id).dataset.id}
 $('search').reset();for(const e of $('settings').querySelectorAll('input,select')){if(e.type==='checkbox')e.checked=e.defaultChecked;else if(e.tagName==='SELECT'){const d=[...e.options].find(o=>o.defaultSelected);if(d)e.value=d.value}else e.value=e.defaultValue}for(const id of ['growth-amount','discovery'])applyKnob(id);seed=0;$('generation-summary').textContent='';$('settings-summary').textContent='';$('filter-options').onchange();layoutSettings();$('settings').open=false;$('advanced').open=false;$('filters').open=false;dimension='2D';syncDimension();saveGraphPrefs();$('from').focus()
};
let bundle,dimensionRequest=0;
$('dimension').onclick=async e=>{
 const next=e.target.closest('button')?.dataset.dimension;if(!next)return;const request=++dimensionRequest;if(next===dimension)return;
 if(next==='3D'&&typeof ForceGraph3D==='undefined'){
  try{bundle ||= new Promise((resolve,reject)=>{const script=el('script');script.src='force-graph-3d.min.js';script.onload=resolve;script.onerror=()=>reject(Error('3D unavailable'));document.head.append(script)});await bundle}catch(e){bundle=null;status(e.message);return}
 }
 if(request!==dimensionRequest||!model.nodes.size)return;
 dimension=next;syncDimension();draw(true);saveGraphPrefs()
};
$('fit').onclick=()=>viewer.fit();
function layoutSettings(event){
 if(event?.type==='input'&&['spacing','repulsion'].includes(event.target.id))return;
 const previous=viewer.settings;
 const next={layout:$('layout-mode').value,spacing:Number($('spacing').value),labels:$('labels').checked,nodeSize:Number($('node-size').value),degreeSize:Number($('degree-size').value),repulsion:Number($('repulsion').value),labelSize:Number($('label-size').value)};
 if(Object.keys(next).every(k=>previous[k]===next[k]))return;
 viewer.settings=next;
 if(model.nodes.size)draw(false,['layout','spacing','repulsion'].some(k=>previous[k]!==next[k]))
}
function bindRanges(){
 for(const input of document.querySelectorAll('#settings input[type=range]')){
  const out=el('output');out.htmlFor=input.id;input.after(out);
  const update=()=>out.value=input.value;
  input.addEventListener('input',update);input.addEventListener('change',update);update();
  $('search').addEventListener('reset',()=>queueMicrotask(update))
 }
}
bindRanges();
const appearance=new Set(['layout-mode','spacing','labels','node-size','degree-size','repulsion','label-size']);
$('settings').addEventListener('input',e=>{if(!applyingKnob&&appearance.has(e.target.id))layoutSettings(e)});
$('settings').addEventListener('change',e=>{
 const id=e.target.id;if(!id)return;
 if(['growth-amount','discovery'].includes(id))applyKnob(id);
 if(appearance.has(id))layoutSettings(e);
 else refreshGraph()
});
$('shuffle').onclick=()=>{seed=(seed+1)>>>0;refreshGraph()};
$('export').onclick=()=>{const u=URL.createObjectURL(new Blob([JSON.stringify({nodes:[...model.nodes.values()],links:[...model.links.values()]},null,2)],{type:'application/json'}));const a=el('a');a.href=u;a.download='musicatlas-map.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
function filters(categories){
 const choices=categories||relationshipTypes;
 for(const [key,c] of Object.entries(choices)){
  const row=el('label'),input=el('input');input.type='checkbox';input.defaultChecked=key!=='covers';input.checked=input.defaultChecked;input.name=key;
  const swatch=el('i',undefined,'swatch');swatch.style.background=c.color||relationshipTypes[key]?.color||'#888';row.append(input,swatch,document.createTextNode(c.label));$('filter-options').append(row)
 }
 const count=()=>$('filter-count').textContent='('+document.querySelectorAll('#filter-options input:checked').length+'/'+Object.keys(choices).length+')';
 count();$('filter-options').onchange=()=>{count();if(model.nodes.size||$('submit').disabled){operation?.abort();clearMap();$('submit').disabled=false;$('grow').disabled=false;status('Relationships changed. Run the search again.')}}
}
filters(relationshipTypes);$('generation-settings').hidden=!staticMode;
api('/api/stats').then(s=>$('stats').textContent=s.artist.toLocaleString()+' artists · '+s.fact.toLocaleString()+' evidence records').catch(e=>$('stats').textContent=e.message);
// Graph settings persistence: the settings panel's controls and
// the map dimension are this device's preferences -- saved to
// localStorage on change, restored here on load. Fast mode is
// the standing exception: it always starts off and is never
// stored. (Performance prefs have their own store in panel.js.)
const GRAPH_PREFS_KEY='ma-graph-settings-v1';
const graphPrefIds=['growth-amount','discovery','weave','layout-mode','labels','ranking','fraction','decay','depth','max-branch','max-connections','variation','spacing','node-size','degree-size','repulsion','label-size'];
let restoringPrefs=false;
function saveGraphPrefs(){
 if(restoringPrefs)return;
 const state={dimension};
 for(const id of graphPrefIds){const e=$(id);if(e)state[id]=e.type==='checkbox'?e.checked:e.value}
 try{localStorage.setItem(GRAPH_PREFS_KEY,JSON.stringify(state))}catch{}
}
async function restoreDimension3D(){
 if(typeof ForceGraph3D==='undefined'){
  try{bundle ||= new Promise((resolve,reject)=>{const script=el('script');script.src='force-graph-3d.min.js';script.onload=resolve;script.onerror=()=>reject(Error('3D unavailable'));document.head.append(script)});await bundle}catch{bundle=null;return}
 }
 dimension='3D';syncDimension();saveGraphPrefs();if(model.nodes.size)draw(true);
}
function restoreGraphPrefs(){
 let saved=null;try{saved=JSON.parse(localStorage.getItem(GRAPH_PREFS_KEY)||'null')}catch{}
 if(!saved||typeof saved!=='object')return;
 restoringPrefs=true;
 for(const id of graphPrefIds){
  if(!(id in saved))continue;const e=$(id);if(!e)continue;
  if(e.type==='checkbox')e.checked=!!saved[id];else if(e.tagName==='SELECT'&&![...e.options].some(o=>o.value===String(saved[id])))continue;else e.value=saved[id];
  // Refresh the range readouts; appearance controls re-apply
  // themselves through the settings input listener.
  e.dispatchEvent(new Event('input'));
 }
 restoringPrefs=false;
 layoutSettings();
 if(saved.dimension==='3D'&&dimension!=='3D')restoreDimension3D();
}
$('settings').addEventListener('input',saveGraphPrefs);
$('settings').addEventListener('change',saveGraphPrefs);
for(const id of ['growth-amount','discovery'])applyKnob(id);layoutSettings();restoreGraphPrefs();


// --- Artist arithmetic ---
let arithRun=null,arithDirections=null,arithModifiers=[],arithQuantityAliases=[],arithExemplars={},arithPopularArtists=[],arithQuantityPriors={},arithTimer,arithSeq=0,arithParsed=null,arithSuggestSeq=0,arithSuggestTimer,arithSuggestAbort,arithActive=-1,arithComposing=false,arithDirty=false;
// Background-resilience state (Item 6): when the tab was last
// seen making compute progress, the flight that was in progress
// when the document was hidden, and the query text the one
// automatic restart has already been spent on.
let arithProgressAt=0,arithHiddenFlight=null,arithRetriedFor=null,arithFailedAway=null;
// The query box is the user's text, not the tab's: no code path
// may ever rewrite it unbidden -- no example card replacing a
// half-typed query, no URL fill over typed text, no rewrite
// after evaluation. Fills the user did not initiate are allowed
// only into a field that is both completely empty and untouched:
// arithDirty is set by the first genuine 'input' event (see the
// listener below) and never cleared, so a field the user emptied
// by hand is still modified; those sites gate on arithPristine().
// The exceptions are the user's own explicit taps, which always
// apply: accepting a suggestion (a click on the option, or
// Enter/Tab on the highlighted one) and tapping a 'Did you
// mean …?' correction chip. Each fires from the control's own
// handler in the interaction itself and replaces only the span
// it belongs to, never the whole query.
const arithPristine=()=>!arithDirty&&$('arith-input').value==='';
const arithNorm=Arithmetic.normalizeName;
const arithCache=new Map(),arithChoices=new Map(),arithOverrides=new Map();
async function arithLookup(segment){
 const key=arithNorm(segment);
 if(arithCache.has(key))return arithCache.get(key);
 const found=await api('/api/artists',{q:segment,exact:true});
 const hit=arithOverrides.get(key)||Arithmetic.chooseArtist(segment,found,arithExemplars);
 const exact=found.filter(a=>arithNorm(a.name)===key||a.exactMatch===true);
 const ambiguous=exact.length>1||exact.some(a=>(a.matches??1)>1);
 if(ambiguous)arithChoices.set(key,{segment,hit,exact});
 const ref=hit?{id:hit.id,name:hit.name}:null;
 if(arithCache.size>=128)arithCache.delete(arithCache.keys().next().value);arithCache.set(key,ref);return ref;
}
const arithDirectionList=()=>arithDirections||Arithmetic.DEFAULT_DIRECTIONS;
function opSymbol(op){return op.combine==='hadamard'?'×':op.combine==='divide'?'÷':op.combine==='scale'?'×':op.sign<0?'−':'+'}
function targetLabel(op){
 if(op.kind==='artist')return op.target.name;
 if(op.kind==='expr')return '('+astLabel(op.target)+')';
 if(op.kind==='scalar')return String(op.magnitude);
 if(op.kind==='set')return op.target.name;
 return op.target;
}
function operationLabel(op){
 const target=targetLabel(op);
 if(op.kind==='scalar')return opSymbol(op)+' '+target;
 const pct=String(Number((op.magnitude*100).toPrecision(12)))+'%';
 const dose=op.doseSource==='numeric'?pct+' ':
  op.doseSource==='lexical'?(op.dosePhrase||'estimated degree')+' ('+pct+') ':
  op.doseSource==='reference'?(op.dosePhrase||'referenced degree')+' ('+pct+') ':'';
 const relation=op.relation==='toward'?'toward':op.relation==='away'?'away from':opSymbol(op);
 return relation+' '+(op.doseSource==='numeric'?dose:'')+(op.kind==='concept'?'“'+target+'”':target)+(dose&&op.doseSource!=='numeric'?' · '+dose.trim():'');
}
function astLabel(ast){
 const base=ast.base.kind==='set'?ast.base.target.name:ast.base.name||(ast.base.kind==='artist'?ast.base.target.name:ast.base.target);
 return [base,...ast.ops.map(operationLabel)].join(' ');
}
function renderMirror(text,result){
 const mirror=$('arith-mirror'),spans=[...(result?.annotations||[]),
  ...(result?.clauses||[]).filter(c=>!c.ok).map(c=>({...c,role:'bad'}))];
 const valid=spans.filter(s=>Array.isArray(s.span)&&s.span[0]>=0&&s.span[1]<=text.length&&s.span[0]<s.span[1]);
 const cuts=[...new Set([0,text.length,...valid.flatMap(s=>s.span)])].sort((a,b)=>a-b);
 mirror.replaceChildren();
 for(let i=1;i<cuts.length;i++){
  const [a,b]=[cuts[i-1],cuts[i]],cover=valid.filter(s=>s.span[0]<=a&&s.span[1]>=b);
  const role=cover.find(s=>s.role==='modifier')||cover.find(s=>['origin','target','magnitude'].includes(s.role));
  const bad=cover.some(s=>s.role==='bad');
  const cls=[role&&'arith-'+role.role,role?.tentative&&'tentative',bad&&'bad'].filter(Boolean).join(' ');
  mirror.append(cls?el('span',text.slice(a,b),cls):document.createTextNode(text.slice(a,b)));
 }
 // Mirror needs the same trailing whitespace extent as the input.
 mirror.scrollLeft=$('arith-input').scrollLeft;
}
function inspectChip(label,req,cls){
 if(!req)return el('span',label,cls);
 const b=button(label,()=>openInspector(req),cls+' chip-inspect');
 b.title='Show the differential';
 return b;
}
function renderChips(result){
 const box=$('arith-chips');box.replaceChildren();
 const base=result?.ast?.base||result?.base;
 const baseReq=base?.kind==='artist'&&base.target?.id?{kind:'artist',id:base.target.id,name:base.target.name}
  :base?.kind==='concept'?{kind:'phrase',surface:base.target}
  :base?.kind==='direction'?{kind:'area',name:base.target}:null;
 if(base?.name)box.append(inspectChip(base.name,baseReq,'chip base'));
 else if(base?.kind==='set')box.append(inspectChip(base.target.name,null,'chip base'));
 if(result?.ast)for(const op of result.ast.ops){
  const req=op.kind==='artist'&&op.target?.id?{kind:'artist',id:op.target.id,name:op.target.name}
   :op.kind==='concept'?{kind:'phrase',surface:op.target}
   :op.kind==='direction'?{kind:'area',name:op.target}:null;
  box.append(inspectChip(operationLabel(op),req,'chip'));
 }
 const input=$('arith-input'),text=input.value;
 for(const clause of result?.clauses||[]){
  if(!['origin','target'].includes(clause.role))continue;
  const segment=text.slice(...clause.span),key=arithNorm(segment),choice=arithChoices.get(key);
  if(choice){
   const pick=el('select');pick.setAttribute('aria-label','Choose identity for '+segment);
   pick.append(new Option(choice.hit?'Change '+choice.hit.name:'Choose '+segment,''));
   for(const a of choice.exact)pick.append(new Option(a.name+(a.disambiguation?' · '+a.disambiguation:''),a.id));
   box.append(pick);
   // Full identity expansion is only requested when the user opens the chooser.
   let loaded=false;
   pick.addEventListener('focus',async()=>{
    if(loaded)return;loaded=true;
    try{
     const lists=await Promise.all([...new Set(choice.exact.map(a=>a.name))].map(q=>api('/api/artists',{q,expand:true})));
     if(input.value!==text||!pick.isConnected)return;
     const alternatives=[...new Map([...choice.exact,...lists.flat()].map(a=>[a.id,a])).values()];
     pick.replaceChildren(new Option(choice.hit?'Change '+choice.hit.name:'Choose '+segment,''));
     for(const a of alternatives)pick.append(new Option(a.name+(a.disambiguation?' · '+a.disambiguation:' · '+a.id.slice(0,8)),a.id));
     pick.onchange=()=>{const a=alternatives.find(a=>a.id===pick.value);if(!a||input.value!==text)return;arithOverrides.set(key,a);arithCache.delete(key);invalidateArith();parseArith()};
    }catch{loaded=false}
   });
   pick.onchange=()=>{const a=choice.exact.find(a=>a.id===pick.value);if(!a||input.value!==text)return;arithOverrides.set(key,a);arithCache.delete(key);invalidateArith();parseArith()};
  }else if(!clause.ok&&clause.role==='origin'){
   for(const name of Arithmetic.closeArtistNames(segment,arithExemplars))box.append(button('Did you mean '+name+'?',()=>{
    // An explicit tap on a labelled correction always applies
    // (see the gate policy above); the value check only drops a
    // stale chip whose text has moved on since it was rendered.
    if(input.value!==text)return;
    input.setRangeText(name,...clause.span,'end');input.focus();changedArith();
   },'chip'));
  }
 }
 const errors=(result?.clauses||[]).filter(c=>!c.ok&&c.message);
 if(errors.length)box.append(el('span',[...new Set(errors.map(c=>c.message))].join(' '),'arith-errors'));
}
function closeArithSuggestions(){
 clearTimeout(arithSuggestTimer);arithSuggestSeq++;arithSuggestAbort?.abort();arithSuggestAbort=null;arithActive=-1;
 $('arith-suggest').replaceChildren();$('arith-input').setAttribute('aria-expanded','false');$('arith-input').removeAttribute('aria-activedescendant');
}
function invalidateArith(){
 arithLastRender=null;arithPlacementView=null;arithHiddenFlight=null;arithRetriedFor=null;arithFailedAway=null;
 if(model.projection)clearMap();
 if(arithRun&&arithRun===operation){arithRun.abort();$('submit').disabled=false;$('grow').disabled=false;status()}
 arithRun=null;arithSeq++;arithParsed=null;clearTimeout(arithTimer);
 renderMirror($('arith-input').value,null);renderChips(null);
 $('arith-result').replaceChildren();
}
async function parseArith(){
 const text=$('arith-input').value,seq=++arithSeq;
 if(!text.trim()){arithParsed=null;renderMirror(text,null);renderChips(null);return null}
 const placedItems=placementList(text);
 if(placedItems){
  const result={ast:null,placement:placedItems};
  arithParsed={text,result};renderMirror(text,null);renderChips(null);
  $('arith-chips').append(el('span','A set of '+placedItems.length+' points — Compute places them together and compares them.','arith-note'));
  return result;
 }
 let result;
 try{result=await ArithmeticParsers.parse(text,{lookupArtist:arithLookup,ambiguousArtist:s=>{const c=arithChoices.get(arithNorm(s));return !!(c&&!c.hit&&!arithOverrides.has(arithNorm(s)))},directions:arithDirectionList(),modifiers:arithModifiers,quantityPriors:arithQuantityPriors})}
 catch(e){result={ast:null,clauses:[{span:[0,text.length],ok:false,message:e.message||'Unable to parse expression'}]}}
 if(seq!==arithSeq||text!==$('arith-input').value)return null;
 arithParsed={text,result};renderMirror(text,result);renderChips(result);
 warmArithOperands(result?.ast);
 const base=result?.ast?.base;
 if(base?.kind==='artist'&&base.target?.id)void arithContextFor(base.target.id);
 return result;
}
// Measured suggestion context per resolved base artist: rho and the
// per-direction step alphas from /api/arith-context, fetched once
// per base from the parse path (like the warm-up above) -- never
// from the dropdown, which reads the cache synchronously and falls
// back to the static ladder while it is cold. A null entry marks a
// base whose context is in flight or unavailable, so a failed fetch
// is not retried on every keystroke either.
const arithContextCache=new Map();
async function arithContextFor(id){
 if(!staticMode||arithContextCache.has(id))return;
 arithContextCache.set(id,null);
 try{const out=await api('/api/arith-context',{base:id});if(out?.available)arithContextCache.set(id,out)}catch{}
 if(arithContextCache.size>8)arithContextCache.delete(arithContextCache.keys().next().value);
}
// The completion context for the expression as last parsed: the
// base's rho, the alpha toward the last op's direction when that
// direction's step is in the table, and the per-direction alphas
// the target suggestions are band-chosen against. Null when the
// base is unresolved or its context has not landed.
function arithSuggestContext(){
 const ast=arithParsed?.result?.ast;
 if(!ast||ast.base?.kind!=='artist'||!ast.base.target?.id)return null;
 const found=arithContextCache.get(ast.base.target.id);
 if(!found)return null;
 const op=(ast.ops||[]).at(-1),dirAlpha={};
 for(const [name,v] of Object.entries(found.dirs||{}))dirAlpha[name]=v.alpha;
 return {rho:found.rho,alpha:op?.kind==='direction'?(found.dirs?.[op.target]?.alpha??null):null,
  dirAlpha,key:(ast.base.target.name||ast.base.target.id)+'|'+(op?.kind==='direction'?op.target:'')};
}
// Typing-time warm-up (Item 5): the parse just resolved the
// expression's artists, and the input is idle on the debounce --
// ask the worker to pull those artists' profile/signals/
// neighbours blocks into its caches now, so a later Compute finds
// them warm. Fire-and-forget and read-only: it reads the parse,
// never the field, and never writes anything. Each artist warms
// once per page session.
const arithWarmed=new Set();
function warmArithOperands(ast){
 if(!staticMode||!ast)return;
 const ids=[],collect=node=>{
  if(!node||typeof node!=='object')return;
  if(node.kind==='artist'){if(node.target?.id)ids.push(node.target.id);return}
  if(node.kind==='expr'){collect(node.target?.base);for(const o of node.target?.ops||[])collect(o);return}
  if(node.kind==='set'){for(const m of node.target?.members||[])collect(m);return}
  if(node.id)ids.push(node.id);
 };
 collect(ast.base);
 for(const op of ast.ops||[])collect(op);
 const fresh=[...new Set(ids)].filter(id=>!arithWarmed.has(id));
 if(!fresh.length)return;
 for(const id of fresh)arithWarmed.add(id);
 api('/api/warm',{artists:fresh}).catch(()=>{});
}
function changedArith(){
 invalidateArith();closeArithSuggestions();
 if(!arithComposing){arithTimer=setTimeout(parseArith,200);arithSuggestTimer=setTimeout(arithSuggest,100)}
}
// Card rendering only: the spaced + and - of an expression are
// set as operators -- a slightly larger, heavier glyph, the
// minus widened -- so 'Soundgarden - Chris Cornell' does not
// read as a dashed name. The spans carry the same ASCII glyphs
// and the click fills from the stored string s, so the card's
// text and the filled expression stay identical.
function suggestionCard(s,action){
 const b=button(undefined,action);
 s.split(/( [+-] )/).forEach((p,i)=>{
  if(i%2)b.append(document.createTextNode(' '),el('span',p[1],'arith-op'+(p[1]==='-'?' arith-op-minus':'')),document.createTextNode(' '));
  else if(p)b.append(document.createTextNode(p));
 });
 return b;
}
function dealSuggestions(){
 const input=$('arith-input');
 const examples=Arithmetic.suggestExpressions(arithDirectionList(),5,Math.random,arithPopularArtists).filter(s=>s!==input.placeholder);
 if(examples.length)input.placeholder=examples.shift();
 $('arith-cards').replaceChildren(...examples.slice(0,3).map(s=>suggestionCard(s,()=>{
  if(!arithPristine())return;
  const input=$('arith-input');input.value=s;input.focus();input.setSelectionRange(s.length,s.length);invalidateArith();closeArithSuggestions();parseArith();
 })));
}
function activateArithSuggestion(index){
 const opts=[...$('arith-suggest').children];if(!opts.length)return;
 arithActive=(index+opts.length)%opts.length;
 opts.forEach((b,i)=>b.setAttribute('aria-selected',String(i===arithActive)));
 $('arith-input').setAttribute('aria-activedescendant',opts[arithActive].id);
 opts[arithActive].scrollIntoView({block:'nearest'});
}
async function arithSuggest(){
 const box=$('arith-suggest'),input=$('arith-input');
 closeArithSuggestions();
 if(arithComposing||document.activeElement!==input||mode!=='arithmetic')return;
 const text=input.value,caret=input.selectionStart??text.length;
 if(input.selectionEnd!==caret)return;
 const seq=arithSuggestSeq,slot=Arithmetic.completion(text,caret,arithDirectionList(),arithQuantityAliases,arithQuantityPriors,arithSuggestContext());
 const seen=new Set();
 const current=()=>seq===arithSuggestSeq&&input.value===text&&input.selectionStart===caret&&input.selectionEnd===caret&&document.activeElement===input;
 const append=(item,label)=>{
  const key=arithNorm(item.value);if(seen.has(key)||box.children.length>=12)return;seen.add(key);
  const b=button(item.value,()=>{
   // Accepting a suggestion is the user's own explicit action
   // (this click, or Enter/Tab on the highlighted option, which
   // clicks it), so it always applies; current() pins the write
   // to the text and caret these options were built for, and
   // setRangeText replaces only this option's span.
   if(!current())return;
   input.setRangeText(item.value,item.start,item.end,'end');input.focus();invalidateArith();closeArithSuggestions();parseArith();
  },'arith-option');
  b.id='arith-option-'+box.children.length;b.setAttribute('role','option');b.setAttribute('aria-selected','false');b.tabIndex=-1;
  b.append(el('small',label,'arith-option-kind'));
  b.addEventListener('pointerdown',e=>e.preventDefault());
  box.append(b);input.setAttribute('aria-expanded','true');
 };
 for(const item of slot.items)append(item,item.role==='target'?'concept':item.role);
 if(slot.artist){
  const controller=new AbortController();arithSuggestAbort=controller;
  try{
   const found=await api('/api/artists',{q:slot.fragment},{signal:controller.signal});
   if(!current())return;
   for(const a of found.slice(0,6)){

    if(arithNorm(a.name)===arithNorm(slot.fragment))continue;
    if(!arithNorm(a.name).startsWith(arithNorm(slot.fragment)))continue;
    append({value:a.name,start:slot.start,end:slot.end},(a.matches??1)>1?'artist · '+a.matches+' matches':'artist');
   }
  }catch(e){if(e.name!=='AbortError'&&current()&&!box.children.length)closeArithSuggestions()}
 }
}
function renderArithResult(out,memberIds=new Set(),baseName=''){
 const panel=$('arith-result');panel.replaceChildren();
 if(!out.available){
  panel.append(el('h2','Embeddings not published yet'),el('p','This published snapshot has no profile vectors. Arithmetic cannot compute until a compatible embedding build has been deployed. See the project’s Embeddings workflow for build status.'));
  return;
 }
 // No heading -- the tab already says what this is. The facts about
 // the search stay, in plain words: where the candidates came from,
 // how many were searched, and that the expression's own artists
 // are left out.
 panel.append(el('p',(out.limited
  ?'Searched '+out.pool.toLocaleString()+' candidates from profile links and direct relationships — not a global search. Artists in the expression are left out.'
  :'Searched '+out.pool.toLocaleString()+' candidate neighbours. Artists in the expression are left out.')+(out.approximate?' Fast mode: approximate — a smaller candidate pool, one-seed genre areas, no word fill.':''),'arith-note'));
 for(const d of out.doseAdjustments||[])panel.append(el('p',d.method==='neighbourhood-step'
  ?'unquantified move · one neighbourhood step · ≈'+Math.round(d.applied*100)+'% of the way '+(d.relation==='away'?'away from ':'to ')+d.target
  :d.phrase+' → '+d.target+': ≈'+Math.round(d.applied*100)+'%'+(d.source==='default'?' (default degree)':' (contextual estimate)')));
 for(const g of out.groundings||[]){
  const p=el('p'),link=(label,req)=>button(label,()=>openInspector(req),'inspect-link');
  p.append('“',link(g.surface,{kind:'phrase',surface:g.surface}),'” · '+(g.source==='phrase-point'?'phrase point · '+g.anchors+' anchor artists: ':'exploratory blend: '));
  g.areas.forEach((a,i)=>{if(i)p.append(' · ');p.append(link(a.name,{kind:'area',name:a.name}),' ≈'+Math.round(a.weight*100)+'%')});
  if(g.coverage<.999)p.append(' · incomplete anchor coverage');
  panel.append(p);
  if(g.weakAnchor)panel.append(el('p','Weak anchor: “'+g.surface+'” sits only loosely in the space (best area similarity '+Math.round(g.anchorSimilarity*100)+'%) — treat the result as a sketch.','arith-note'));
 }
 for(const w of out.warnings||[])panel.append(el('p',w,'arith-errors'));
 if(out.dispersion)panel.append(el('p','Neighbour spread: the '+out.dispersion.neighbours+' closest neighbours sit about ±'+out.dispersion.halfAngle+'° from the result, on average. A wide spread means sparse territory.','arith-note'));
 if(!out.results.length){panel.append(el('p','No neighbours found.'));return}
 // Scores read as percents; the exact cosine stays on the tooltip.
 const pct=a=>Math.round(a.score*100)+'%';
 // One list, three classes: artists, genre areas and words are
 // the same class of object in the space, so they share the one
 // ranking. The small label says which class a row is; non-artist
 // rows have no artist page, so their name opens the inspector,
 // as does every row's inspect button.
 const row=a=>{
  const r=el('div',undefined,'artist'),s=el('span',' '+pct(a),'arith-score');
  s.title='cosine '+a.score.toFixed(3);
  const req=a.kind==='genre'?{kind:'area',name:a.name}:a.kind==='word'?{kind:'phrase',surface:a.name}:{kind:'artist',id:a.id,name:a.name};
  r.append(button(a.name,a.kind==='artist'?()=>searchArtist(a):()=>openInspector(req)),el('small',a.kind||'artist','arith-option-kind'),s,button('inspect',()=>openInspector(req),'inspect-btn'));
  return r;
 };
 // Class tabs: only the active tab's class is visible. The
 // row sits directly above the list it filters; a tap switches
 // the tab and re-renders the stored result -- no recompute.
 const visible=out.results.filter(a=>(a.kind||'artist')===arithResultTab);
 const filterRow=el('div',undefined,'arith-filter');
 for(const [kind,label] of [['artist','Artists'],['genre','Genres'],['word','Words']]){
  const b=button(label,()=>{
   arithResultTab=kind;
   // The list's tabs re-render the list only: the graph
   // carries its own density sliders and does not mirror them.
   if(arithLastRender)renderArithResult(arithLastRender.out,arithLastRender.memberIds,arithLastRender.baseName);
  });
  b.setAttribute('aria-pressed',String(arithResultTab===kind));
  filterRow.append(b);
 }
 // Membership toggle, same row, same idiom: members of a group
 // base are excluded by default (the constituent rule below);
 // this includes them in the list, competing by score like any
 // artist. With no member set -- the base is not a group, or the
 // membership lookup found none -- there is nothing to include,
 // so the toggle is disabled rather than pretend to filter.
 const memberBtn=button('Members',()=>{
  arithMemberFilter=!arithMemberFilter;
  if(arithLastRender)renderArithResult(arithLastRender.out,arithLastRender.memberIds,arithLastRender.baseName);
 });
 memberBtn.setAttribute('aria-pressed',String(arithMemberFilter));
 if(!memberIds.size)memberBtn.disabled=true;
 filterRow.append(memberBtn);
 panel.append(filterRow);
 // Constituent exclusion: the expression's own artists are
 // already excluded from the results, and members of a group base
 // are constituents of the input in the same way -- part of the
 // base, not answers to it. By default they are left out of the
 // list, and the line under the list says so; with the Members
 // toggle on they are listed, and the line goes away -- the
 // pressed toggle is the disclosure.
 const members=visible.filter(a=>memberIds.has(a.id)),listed=arithMemberFilter?visible:visible.filter(a=>!memberIds.has(a.id));
 // When members explain the empty list on their own, the
 // members line below is the whole story -- a generic "No
 // neighbours found" above it would contradict it.
 if(!listed.length&&!(members.length&&!arithMemberFilter))panel.append(el('p',visible.length?'No neighbours found.':'No neighbours in the class currently shown.'));
 // Relevance floor: anything under a quarter of the top score is
 // the sparse tail, not a neighbour -- set it apart so a low score
 // does not read as a finding next to a high one.
 const topScore=listed[0]?.score;let apart=false;
 for(const a of listed){
  if(!apart&&topScore>0&&a.score<topScore*.25){panel.append(el('h3','Nothing else is close — nearest of the rest','arith-rest'));apart=true}
  panel.append(row(a));
 }
 if(!arithMemberFilter&&members.length)panel.append(el('p',baseName?'Members of '+baseName+' aren’t listed — they’re part of the base.':'Members of the base artist aren’t listed — they’re part of the base.','arith-note'));
}
// --- Cross-class inspector popup ---
// Every entity the tab renders (result rows, parse chips, grounding
// names) opens this dialog with its differential: the lists that
// separate it from the others, in the vocabulary of the other
// classes. Computed by graph.inspect over the same sparse geometry;
// entries inside the popup are themselves inspectable, so the
// differential can be walked across classes.
async function openInspector(req){
 const dlg=$('inspector'),body=$('inspector-body');
 const label=req.kind==='phrase'?req.surface:req.name;
 $('inspector-title').textContent=(req.kind==='artist'?'Artist':req.kind==='area'?'Genre':'Word')+': '+label;
 body.replaceChildren(el('p','Computing the differential…','arith-note'));
 if(!dlg.open)dlg.showModal();
 if(!staticMode){body.replaceChildren(el('p','The inspector runs on the published embedding sections, which only the static site carries.'));return}
 try{
  const out=await api('/api/inspect',{req});
  if(dlg.open)renderInspector(body,out,req);
 }catch(e){if(dlg.open)body.replaceChildren(el('p',e.message||'Inspector failed.','arith-errors'))}
}
function renderInspector(body,out,req){
 body.replaceChildren();
 if(!out?.available){body.append(el('p','Embeddings not published yet — this snapshot has no profile vectors, so no differential can be computed.'));return}
 if(out.found===false){
  // A phrase with no published point still gets the grounder's
  // exploratory blend listed -- the genres it leans toward, each
  // itself inspectable -- with the weak-anchor disclosure when the
  // anchor is loose. No blend at all keeps the dead-end message.
  if(req.kind==='phrase'&&out.exploratory){
   body.append(el('p','No published point for this phrase yet — too little anchor evidence in this snapshot, so no position is invented for it. The grounder’s exploratory sketch of where it leans:','arith-note'));
   body.append(el('h3','Exploratory genres','inspect-h'));
   for(const a of out.areas||[]){
    const r=el('div',undefined,'inspect-row');
    r.append(button(a.name,()=>openInspector({kind:'area',name:a.name}),'inspect-link'),el('span',' ≈'+Math.round(a.weight*100)+'%','arith-score'));
    body.append(r);
   }
   if(out.weakAnchor)body.append(el('p','Weak anchor: “'+out.name+'” sits only loosely in the space (best area similarity '+Math.round(out.similarity*100)+'%) — treat the result as a sketch.','arith-note'));
   return;
  }
  body.append(el('p',req.kind==='phrase'?'No published point for this phrase yet — it has too little anchor evidence in this snapshot, so it stays unresolvable rather than inventing a position.':'No point for this entity in this snapshot.'));
  return;
 }
 const pct=x=>Math.round(x*100)+'%';
 const list=(heading,items,make)=>{
  if(!items?.length)return;
  body.append(el('h3',heading,'inspect-h'));
  for(const it of items){
   const r=el('div',undefined,'inspect-row'),s=el('span',' '+pct(it.score),'arith-score');
   s.title='cosine '+it.score.toFixed(3);
   r.append(make(it),s);
   body.append(r);
  }
 };
 const nameBtn=(label,r)=>button(label,()=>openInspector(r),'inspect-link');
 const wordsNote=()=>body.append(el('p','No phrase points are published in this snapshot yet, so word differentials are unavailable.','arith-note'));
 if(out.kind==='area'){
  body.append(el('p','Words that separate this genre from the others: cosine to this area minus each word’s best cosine to any other area, so a word that sits near every area earns nothing here. Artists are the area’s own neighbourhood, scored exactly.','arith-note'));
  if(out.phrasesAvailable)list('Distinctive words',out.words,it=>nameBtn(it.phrase,{kind:'phrase',surface:it.phrase}));
  else wordsNote();
  list('Top artists',out.artists,it=>nameBtn(it.name,{kind:'artist',id:it.id,name:it.name}));
  // The genre's ingredients, last: the defining exemplars whose
  // rows the centroid is built from. Names only -- there is no
  // score to show; each name inspects the artist as usual.
  if(out.exemplars?.length){
   body.append(el('h3','Built from','inspect-h'));
   for(const ex of out.exemplars){
    const r=el('div',undefined,'inspect-row');
    r.append(nameBtn(ex.name,{kind:'artist',id:ex.id,name:ex.name}));
    body.append(r);
   }
  }
 }else if(out.kind==='phrase'){
  body.append(el('p','A published phrase point, anchored on '+out.anchors+' artists. The areas and artists nearest its position.','arith-note'));
  list('Top genres',out.areas,it=>nameBtn(it.name,{kind:'area',name:it.name}));
  list('Top artists',out.artists,it=>nameBtn(it.name,{kind:'artist',id:it.id,name:it.name}));
 }else{
  if(out.phrasesAvailable)list('Top words',out.words,it=>nameBtn(it.phrase,{kind:'phrase',surface:it.phrase}));
  else wordsNote();
  list('Top genres',out.areas,it=>nameBtn(it.name,{kind:'area',name:it.name}));
 }
}
// --- Arithmetic result cache ---
// A completed compute is fully decided by the snapshot and the
// AST -- the AST already embodies the typed text, the artist
// choices behind ambiguous names and the quantity priors -- so an
// identical query replays the stored payload through the same
// render path instead of recomputing. Payloads are small (twenty
// result rows, the projection points, the map links: tens of
// kilobytes), so they live in localStorage, capped and lazily
// evicted. An entry is a miss once it is five days old or the
// snapshot has moved on. The key and the entry both carry
// ARITH_RESULT_VERSION, the result-semantics version: a payload
// is only as good as the behaviour that computed it, but that
// behaviour is not the deploy -- pages.sh restamps every asset
// with the HEAD sha on each build, so keying the cache to the
// build (as this originally did, via assetVersion) made every
// deploy, however unrelated, invalidate every stored result,
// and a refresh after any deploy recomputed from scratch.
// Bump ARITH_RESULT_VERSION whenever result-affecting behaviour
// changes -- arithmetic semantics in graph.js, dose or
// grounding presentation, member/class filtering -- and only
// then; Reset clears the store outright.
const ARITH_CACHE_PREFIX='musicatlas-arith:v1:',ARITH_CACHE_TTL=5*24*60*60*1000,ARITH_CACHE_MAX=16;
const ARITH_RESULT_VERSION='2';
let arithSnapshotID;
async function arithResultKey(text,ast){
 if(arithSnapshotID===undefined){
  try{arithSnapshotID=(await (await fetch('api/v1/manifest.json')).json()).snapshot||null}catch{arithSnapshotID=null}
 }
 return arithSnapshotID?arithSnapshotID+'\n'+ARITH_RESULT_VERSION+'\n'+text+'\n'+JSON.stringify(ast):null;
}
function arithCacheKeys(){
 const keys=[];try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k&&k.startsWith(ARITH_CACHE_PREFIX))keys.push(k)}}catch{}return keys;
}
// A stored payload is untrusted input across deploys: the
// envelope checks (version, snapshot, TTL) say whose entry it
// is and how old, but the renderer dereferences the payload's
// shape unconditionally -- a result's score, a projection
// point's position -- so an entry whose payload drifted shape
// under a long-lived semantics version, or was written
// partially, must read as a miss and be evicted here, never
// reach the renderer. A bad record then costs at most one
// recompute; it can never break every refresh the same way.
function arithPayloadValid(payload){
 if(!payload||typeof payload!=='object')return false;
 const out=payload.out;
 if(!out||typeof out!=='object'||typeof out.available!=='boolean')return false;
 if(payload.baseName!==undefined&&typeof payload.baseName!=='string')return false;
 if(!Array.isArray(payload.memberIds)||payload.memberIds.some(id=>typeof id!=='string'))return false;
 if(payload.edges!==null&&payload.edges!==undefined&&(!Array.isArray(payload.edges)||payload.edges.some(e=>!e?.from?.id||!e?.to?.id)))return false;
 if(!out.available)return true;
 if(typeof out.pool!=='number'||!Number.isFinite(out.pool))return false;
 if(!Array.isArray(out.results)||out.results.some(a=>!a||typeof a.name!=='string'||typeof a.score!=='number'||!Number.isFinite(a.score)))return false;
 if(out.projection!==undefined&&(!Array.isArray(out.projection)||out.projection.some(p=>!p||typeof p.id!=='string'||!Array.isArray(p.position)||p.position.length!==3||p.position.some(v=>typeof v!=='number'||!Number.isFinite(v)))))return false;
 return true;
}
function arithResultGet(key){
 try{
  const raw=localStorage.getItem(ARITH_CACHE_PREFIX+key);if(!raw)return null;
  const entry=JSON.parse(raw);
  if(!entry||entry.version!==ARITH_RESULT_VERSION||entry.snapshot!==arithSnapshotID||Date.now()-entry.storedAt>ARITH_CACHE_TTL||!arithPayloadValid(entry.payload)){localStorage.removeItem(ARITH_CACHE_PREFIX+key);return null}
  return entry.payload;
 }catch{return null}
}
function arithResultSet(key,payload){
 try{
  const now=Date.now();
  for(const k of arithCacheKeys()){
   let entry;try{entry=JSON.parse(localStorage.getItem(k))}catch{}
   if(!entry||entry.version!==ARITH_RESULT_VERSION||entry.snapshot!==arithSnapshotID||now-entry.storedAt>ARITH_CACHE_TTL)localStorage.removeItem(k);
  }
  const rest=arithCacheKeys().map(k=>[k,JSON.parse(localStorage.getItem(k))?.storedAt||0]).sort((a,b)=>a[1]-b[1]);
  while(rest.length>=ARITH_CACHE_MAX)localStorage.removeItem(rest.shift()[0]);
  localStorage.setItem(ARITH_CACHE_PREFIX+key,JSON.stringify({storedAt:now,snapshot:arithSnapshotID,version:ARITH_RESULT_VERSION,payload}));
 }catch{/* Storage full or unavailable: caching is best-effort. */}
}
function arithResultClear(){for(const k of arithCacheKeys())try{localStorage.removeItem(k)}catch{}}
// --- Update invalidation ---
// On every load the published manifest is re-read no-store -- it is
// small, and it is the one document that must never be served stale
// -- and its markers are compared with the ones this device last
// saw, kept in localStorage. A snapshot change retires the old
// snapshot's disk caches (the worker sweeps its own cache on
// construction; this is the same sweep from the main thread, which
// also owns the stores below) and clears the result cache, whose
// entries belong to the old snapshot in effect even though each
// already re-checks the snapshot id when read. A build-marker
// change clears the result cache only; snapshot data caches are
// content-keyed and stay. The build marker is the data-format
// layout plus ARITH_RESULT_VERSION -- the two markers that change
// exactly when stored results could stop matching what the code
// computes. The deploy's commit stamp (assetVersion) is
// deliberately NOT the marker: it changes on every deploy, however
// unrelated, and keying stored results to it once made every
// deploy invalidate every result (see the result-cache note
// above). First visits only record the markers; same-marker loads
// change nothing; every step is best-effort and silent -- a failed
// purge degrades to the per-entry miss checks on read, never to a
// broken page. The complete stored-state inventory this governs:
// the result cache and the marker key in localStorage, and the
// snapshot's Cache Storage cache; the app keeps nothing else.
const VERSION_MARKER_KEY='musicatlas-version:v1';
(async()=>{
 try{
  const m=await (await fetch('api/v1/manifest.json',{cache:'no-store'})).json();
  const snapshot=m&&m.snapshot||null;if(!snapshot)return;
  const build=(m.layout||'')+'@'+ARITH_RESULT_VERSION;
  let seen=null;try{seen=JSON.parse(localStorage.getItem(VERSION_MARKER_KEY)||'null')}catch{}
  if(!seen||typeof seen!=='object'){try{localStorage.setItem(VERSION_MARKER_KEY,JSON.stringify({snapshot,build}))}catch{}return}
  const snapshotChanged=seen.snapshot!==snapshot,buildChanged=seen.build!==build;
  if(!snapshotChanged&&!buildChanged)return;
  if(snapshotChanged){
   try{if(typeof caches!=='undefined'){const keep='musicatlas-ranges-'+(m.layout||'range-v1')+'-'+snapshot;for(const k of await caches.keys())if(k.startsWith('musicatlas-ranges-')&&k!==keep)await caches.delete(k)}}catch{}
   arithResultClear();
  }else if(buildChanged){
   arithResultClear();
  }
  try{localStorage.setItem(VERSION_MARKER_KEY,JSON.stringify({snapshot,build}))}catch{}
 }catch{}
})();
// Result-class tabs: the merged results list carries artists,
// genre areas and words in one ranking, and the row above it
// is a single-select tab per class -- Artists the default
// view, Genres and Words one tap away; the list shows the
// active tab's class only. This is a render-time filter over
// the merged list only: the cached payload keeps every class
// (the cache key does not change), the relevance floor and
// the "Nothing else is close" break are computed over the
// visible list, and switching tabs re-renders from the stored
// render arguments without recomputing.
let arithResultTab='artist';
// Membership filter, the fourth control in the same row:
// members of a group base are excluded from the list by
// default and shown when this is on. Render-time only, like
// the class tabs -- the computed payload and the result cache
// carry memberIds either way, so toggling re-renders from the
// stored arguments and the cache key does not change.
let arithMemberFilter=false;
// Fast mode: the opt-in approximate compute (graph.js carries the
// mechanism and its measured trade). A device preference, persisted
// like the rest of the tab's state; it is NOT written to the URL --
// a shared link must not impose the approximation on its reader.
// Fast is per-visit, never a stored preference (the user's
// rule): it starts OFF on every page load and resets to OFF
// whenever the page returns to visible -- see the
// visibilitychange handler below. A stale stored value from
// the shipped persistence is removed once and never read.
let arithFast=false;try{localStorage.removeItem('musicatlas-fast')}catch{}
let arithLastRender=null,arithProjMemberCount=0;
// The projection does NOT mirror the results list's filters.
// The list is a ranking to read; the graph is a space to look
// at, and it carries its own per-class density instead: four
// sliders in the map-tools row (Artists / Genres / Words /
// Members). The surfaces are deliberately decoupled -- list
// tabs re-render the list only, slider moves re-render the
// projection only, and neither recomputes.
//
// The sliders are DEMANDS over one shared point budget, not
// four independent caps. The budget is the untouched view's
// total: the artist, genre and word pools at their full size
// (members enter at zero -- the constituent exclusion is the
// graph's default too). Each slider's value is its class's
// demand (a fresh compute resets the demands to the defaults:
// each class's full pool, members 0; the stored cap Infinity
// means "this class's full pool, whatever the view holds").
// A draw resolves the demands together -- see
// projectionAllocation: while total demand fits the budget
// every class simply gets its demand, but once demand exceeds
// the budget (raising Members above zero does exactly that)
// the classes scale down proportionally to their demands, so
// no class is ever shown past its own slider and the total
// class points on the graph never exceed the budget. Within
// a class the top points by score are kept. Operand points
// (origin, targets, the result, set operands) are the
// expression itself, not class members: they are always kept
// and never count against the budget. Concept points are the
// Words class; members are artist points in the base's member
// set, classed apart from Artists so the two demands stay
// independent. Genre areas are not points: the genre
// allocation also limits how many of the areas the kept
// points form are shaded, and how many of the evaluator's
// area clouds show, strongest affiliation first.
// A slider's range is its class's count in the current render
// (capped at PROJ_CLASS_MAX, a rendering-sanity bound that
// sits above every point count a current payload can carry:
// a computed projection is ~30 points; a placed set with its
// full grown neighbourhood is ~55).
const PROJ_CLASS_MAX=200;
const arithProjCaps={artist:Infinity,genre:Infinity,word:Infinity,member:0};
function resetProjCaps(){arithProjCaps.artist=arithProjCaps.genre=arithProjCaps.word=Infinity;arithProjCaps.member=0}
// Grow state for placed sets: the placement payload deals its
// neighbourhood into tiers by rank, and each Grow press reveals
// one more tier (0 = the nearest ring only). Stored-render
// state like the slider demands -- a press re-renders the current view
// from its stored arguments; nothing recomputes, nothing
// refetches. Computed projections carry no tiered points (the
// evaluator already returns its whole candidate field), so
// Grow exists for placed sets only.
let arithProjGrowth=0;
const PROJ_GROWTH_MAX=2;
// A point with no score ranks ahead of scored neighbours
// within its class: it was named, not found.
const projScore=p=>p.score===undefined?Infinity:p.score;
// A placed point is the query, not density: in a placement
// view the placed points are always kept, whatever the sliders
// say -- the allocation governs the neighbourhood around them.
const placedPoint=p=>p.role==='placed'||(typeof p.id==='string'&&p.id.startsWith('placed-'));
// The class pools a draw allocates over, with the always-kept
// operand points set apart. Tier gating applies here exactly
// as it did in the keep: a grown tier the Grow state has not
// revealed is not in the draw at all.
function projectionClasses(out,memberIds){
 const byClass={artist:[],word:[],member:[],genre:[]},always=new Set();
 for(const p of out.projection||[]){
  if(p.role==='origin'||p.role==='result'||p.role==='target'){always.add(p.id);continue}
  if(out.placement&&placedPoint(p)){always.add(p.id);continue}
  // Grown neighbourhood tiers stay hidden until Grow reveals
  // them (tierless points -- every computed projection -- are
  // never gated by this).
  if(p.tier!==undefined&&p.tier>arithProjGrowth)continue;
  if(p.role==='concept'||(p.role==='neighbor'&&p.kind==='word')){byClass.word.push(p);continue}
  // Placed genre points (placement only -- computed projections
  // carry no kind) are points in their own right, classed by the
  // genre allocation rather than by the areas they would shade.
  if(p.kind==='genre'){byClass.genre.push(p);continue}
  // A set operand's centroid point arrives as a target, so it
  // is set apart above; a set point in any other role would be
  // an area-class point like a placed genre point.
  if(p.kind==='set'){byClass.genre.push(p);continue}
  if(p.virtual)continue;
  byClass[memberIds.has(p.id)?'member':'artist'].push(p);
 }
 return {byClass,always};
}
// Pool sizes for the allocation and the slider ranges: the
// same classification as projectionClasses but over the whole
// payload (tiers included -- the sliders range over every
// point a Grow press could reveal), plus the genre class's
// area units: the distinct areas over the points, which the
// genre allocation rations alongside the genre points.
function projectionPoolCounts(out,memberIds){
 const counts={artist:0,genre:0,word:0,member:0},areas=new Set();
 for(const p of out?.projection||[]){
  if(p.area&&p.kind!=='genre')areas.add(p.area);
  if(p.role==='origin'||p.role==='result'||p.role==='target')continue;
  if(out?.placement&&placedPoint(p))continue;
  if(p.role==='concept'||(p.role==='neighbor'&&p.kind==='word')){counts.word++;continue}
  if(p.kind==='genre'){counts.genre++;continue}
  if(p.kind==='set'){counts.genre++;continue}
  if(p.virtual)continue;
  counts[memberIds.has(p.id)?'member':'artist']++;
 }
 counts.genre+=areas.size;
 return counts;
}
// The shared-budget allocation (see the density comment
// above): budget = the artist + genre + word pools; each
// class's demand is its slider value (its full pool at the
// shipped default); the allocation is the demand scaled by
// budget/total-demand when demand overflows the budget, and
// never more than the demand or the pool. Floors first, then
// the leftover budget goes one point at a time to the classes
// furthest below their exact share (largest remainder), so
// the total tracks the budget without any class passing its
// own slider.
const PROJ_CLASSES=['artist','genre','word','member'];
function projectionAllocation(out,memberIds){
 const pool=projectionPoolCounts(out,memberIds),weight={},alloc={artist:0,genre:0,word:0,member:0};
 let W=0;
 for(const cls of PROJ_CLASSES){
  const cap=arithProjCaps[cls];
  weight[cls]=cap===Infinity?pool[cls]:Math.min(cap,pool[cls]);
  W+=weight[cls];
 }
 if(!W)return alloc;
 const budget=pool.artist+pool.genre+pool.word,frac={};
 for(const cls of PROJ_CLASSES){
  const share=budget*weight[cls]/W;
  alloc[cls]=Math.min(weight[cls],pool[cls],Math.floor(share));
  frac[cls]=share-Math.floor(share);
 }
 let left=budget-PROJ_CLASSES.reduce((sum,cls)=>sum+alloc[cls],0);
 while(left>0){
  const next=PROJ_CLASSES.filter(cls=>alloc[cls]<Math.min(weight[cls],pool[cls])).sort((a,b)=>frac[b]-frac[a]||PROJ_CLASSES.indexOf(a)-PROJ_CLASSES.indexOf(b))[0];
  if(!next)break;
  alloc[next]++;left--;
 }
 return alloc;
}
// The last draw's allocation, for the surfaces that report
// what is actually shown (slider labels, the legend).
let arithProjAlloc=null;
// Points removed from the current rendering by the selection
// panel's Remove: a per-render set, keyed by point id and
// scoped to the computed payload that produced the view --
// drawProjection clears it when a different payload draws, so
// recomputing restores every point.
let arithHiddenPoints=new Set(),arithDrawnOut=null;
function projectionKeep(out,memberIds,alloc){
 const {byClass,always}=projectionClasses(out,memberIds),keep=new Set(always);
 for(const cls of PROJ_CLASSES){
  const ranked=byClass[cls].sort((a,b)=>projScore(b)>projScore(a)?1:projScore(b)<projScore(a)?-1:0);
  for(const p of ranked.slice(0,Math.min(alloc[cls],PROJ_CLASS_MAX)))keep.add(p.id);
 }
 return keep;
}
// The areas the genre allocation lets through: the distinct
// areas over the kept points, ranked by strongest affiliation.
function projectionAreas(out,keep,genreAlloc){
 const best=new Map();
 for(const p of out.projection||[]){
  if(!keep.has(p.id)||!p.area)continue;
  if(!best.has(p.area)||(p.areaScore||0)>best.get(p.area))best.set(p.area,p.areaScore||0);
 }
 const ranked=[...best.entries()].sort((a,b)=>b[1]-a[1]||(a[0]<b[0]?-1:1));
 return new Set(ranked.slice(0,Math.min(genreAlloc,PROJ_CLASS_MAX)).map(([name])=>name));
}
// The fetch-time keep for map links: every point the sliders
// could ever show, so a slider move never needs a refetch --
// the stored edges are filtered by the live keep at draw time.
function projectionFetchKeep(out){
 const keep=new Set();
 for(const p of out.projection||[]){
  if(p.virtual&&p.role!=='concept'&&p.role!=='result')continue;
  keep.add(p.id);
 }
 return keep;
}
// --- Bracketed placement ---
// A bracketed array as the WHOLE input -- [Beck, Jorge Oliva,
// garage rock] -- is a placement, not an expression: a set of
// points to place together and compare. The brackets are the
// trigger; the same list without them keeps every existing
// grammar meaning (lists are mixtures inside like-frames), and
// a bracketed array inside a larger expression is not a
// placement either -- only the whole input counts.
function placementList(text){
 const t=text.trim();
 if(!t.startsWith('[')||!t.endsWith(']'))return null;
 // A bracket inside the list is expression structure, not a
 // placement item: '[A] - [B]' and a nested set belong to the
 // expression parser, whose set operands this guard keeps out
 // of the placement path. Genuine placement items never carry
 // brackets (the suggestion deck filters them for this reason).
 if(/[\[\]]/.test(t.slice(1,-1)))return null;
 const items=t.slice(1,-1).split(',').map(s=>s.trim()).filter(Boolean);
 return items.length?items:null;
}
let arithPlacementView=null;
// Placed points arrive connected: graph.placement links every
// pair at or above its floor and guarantees each point its
// strongest link; here those links are drawn over the kept set
// (the density sliders govern placed points by class exactly as
// computed ones), and the guarantee is re-applied to whatever
// the sliders leave drawn, so a kept point whose links all went
// to capped-out points still keeps its strongest kept link,
// marked weak. Called from drawProjection for placement outs,
// so slider moves redraw the links with the points.
function drawPlacementLinks(out,keep){
 const drawn=new Set();
 (out.links||[]).forEach((l,i)=>{
  if(!keep.has(l.from)||!keep.has(l.to))return;
  model.addLink({id:'placement:link:'+i,source:l.from,target:l.to,kind:l.weak?'placement-weak':'placement',description:(l.weak?'Weakest link · cosine ':'Placed together · cosine ')+l.score.toFixed(3)});
  drawn.add(l.from);drawn.add(l.to);
 });
 // Neighbourhood points hang off the placed point they sit
 // nearest (their `near`), so the region around the set reads
 // as attached to it rather than free-floating.
 for(const p of out.projection||[]){
  if(p.role!=='neighbor'||!p.near||!keep.has(p.id)||!keep.has(p.near))continue;
  model.addLink({id:'placement-nb:'+p.id,source:p.near,target:p.id,kind:'placement-nb',description:'Near the placed set · cosine '+(p.score||0).toFixed(3)});
  drawn.add(p.id);
 }
 let added=drawn.size;
 for(const p of out.projection||[]){
  if(!keep.has(p.id)||drawn.has(p.id))continue;
  const best=(out.pairs||[]).filter(l=>(l.from===p.id&&keep.has(l.to))||(l.to===p.id&&keep.has(l.from))).sort((a,b)=>b.score-a.score)[0];
  if(best){model.addLink({id:'placement:weak:'+p.id,source:best.from,target:best.to,kind:'placement-weak',description:'Weakest link · cosine '+best.score.toFixed(3)});added++}
 }
 if(added)draw(true);
}
function renderPlacement(out){
 const panel=$('arith-result');panel.replaceChildren();
 arithPlacementView=out;
 if(!out.available){
  panel.append(el('h2','Embeddings not published yet'),el('p','This published snapshot has no profile vectors. Placement cannot compute until a compatible embedding build has been deployed.'));
  return;
 }
 panel.append(el('h2','Placed set'));
 const bits=[out.items.length+(out.items.length===1?' point':' points')+' placed together — a set, not an expression: nothing was added, moved or averaged.'];
 if(out.centroid?.areas?.length)bits.push('The set’s centre leans '+out.centroid.areas.slice(0,2).map(a=>a.name+' '+Math.round(a.score*100)+'%').join(', ')+'.');
 if(out.spread!==null&&out.spread!==undefined)bits.push('Spread ±'+out.spread+'° around that centre.');
 if(out.neighbourhood)bits.push(out.neighbourhood.points?out.neighbourhood.points+(out.neighbourhood.points===1?' neighbouring point joins':' neighbouring points join')+' them on the map — the nearest artists and words to the set — and Grow widens that neighbourhood.':'No neighbouring points sit close enough to join them on the map.');
 if(out.neighbourhood?.fillWords)bits.push(out.neighbourhood.fillWords+(out.neighbourhood.fillWords===1?' word':' words')+' of that neighbourhood come from the dictionary — language blends standing in for phrase points this snapshot does not publish, marked exploratory wherever a point’s provenance is shown.');
 panel.append(el('p',bits.join(' '),'arith-note'));
 const reqOf=it=>it.kind==='genre'?{kind:'area',name:it.name}:it.kind==='word'?{kind:'phrase',surface:it.name}:{kind:'artist',id:it.id,name:it.name};
 for(const it of out.items){
  const r=el('div',undefined,'artist');
  r.append(button(it.name,()=>openInspector(reqOf(it))),el('small',it.kind,'arith-option-kind'));
  if(it.areas?.length)r.append(el('span',' · closest to '+it.areas[0].name+' '+Math.round(it.areas[0].score*100)+'%','arith-score'));
  // A blend-placed word has no published point: the row says
  // so, with the grounder's anchor similarity, rather than
  // letting a sketch pose as a surveyed position.
  if(it.exploratory)r.append(el('span',' · placed from a language blend (best area similarity '+Math.round(it.anchorSimilarity*100)+'%)','arith-score'));
  panel.append(r);
 }
 for(const it of out.items)if(it.exploratory&&it.weakAnchor)panel.append(el('p','Weak anchor: “'+it.name+'” sits only loosely in the space (best area similarity '+Math.round(it.anchorSimilarity*100)+'%) — treat its placed point as a sketch.','arith-note'));
 if(out.comparisons?.length){
  panel.append(el('h3','How they compare','arith-rest'));
  for(const c of out.comparisons){
   const [more,less]=c.delta>=0?[c.a,c.b]:[c.b,c.a];
   panel.append(el('p',more+' is more '+c.area+' than '+less+' (+'+Math.round(Math.abs(c.delta)*100)+'%)'));
  }
 }
 panel.append(el('p','On the map, placed points are joined where their cosine reaches 10%; a point with nothing that close keeps its single strongest link, shown muted. Placed points are the query itself and always show; the graph’s density sliders govern the neighbourhood around them.','arith-note'));
 if(out.duplicates?.length)panel.append(el('p','Listed more than once, placed once: '+out.duplicates.join(', ')+'.','arith-note'));
 if(out.unresolved?.length)panel.append(el('p','Could not be placed — no point in this snapshot: '+out.unresolved.join(', ')+'.','arith-errors'));
 // The placement is the current map view: a fresh set of caps,
 // an empty member set, and the shared draw path -- slider
 // moves and Embed/Back treat it like any other view.
 resetProjCaps();arithProjGrowth=0;
 arithViewStack=[];arithCurrentView={out,memberIds:new Set(),baseName:'',edges:null};
 drawProjection(out,new Set(),null);
}
async function runPlacement(text,items){
 if(mode!=='arithmetic'||text!==$('arith-input').value)return;
 const opt=begin('Placing points…'),run=operation;
 arithRun=run;
 const rawProgress=opt.progress;
 arithProgressAt=Date.now();
 opt.progress=p=>{arithProgressAt=Date.now();rawProgress?.(p)};
 try{
  const out=await api('/api/placement',{items},opt);
  if(opt.signal.aborted)return;
  if(text!==$('arith-input').value){finish(opt);return}
  renderPlacement(out);
  writeArithParams(text);
  finish(opt);
 }catch(e){if(document.hidden||arithHiddenFlight?.text===text)arithFailedAway=text;fail(opt,e.message,opt.phase)}
 finally{if(arithRun===run)arithRun=null}
}
function filterEdges(edges,keep){return (edges||[]).filter(e=>keep.has(e.from.id)&&keep.has(e.to.id))}
function pruneDanglingLinks(){
 for(const e of [...model.links.values()])if(!model.nodes.has(e.source)||!model.nodes.has(e.target))model.links.delete(e.id);
}
function updateProjLegend(){
 const memberChip=$('proj-member-chip'),areaChip=$('proj-area-chip');
 if(memberChip)memberChip.hidden=!(arithProjMemberCount&&(arithProjAlloc?arithProjAlloc.member>0:arithProjCaps.member>0));
 if(areaChip)areaChip.hidden=!model.genreAreas;
}
// --- Projection density sliders ---
// One slider per class in the map-tools row, built once and
// re-synced on every projection draw: the max is the class's
// pool in the current render (capped at PROJ_CLASS_MAX), the
// value the live demand clamped to it, and the label the
// count the shared-budget allocation actually shows -- the
// two differ exactly when the budget binds, which is the
// point of the shared budget. A move updates the demand and
// re-renders the current view -- home or embedded -- from its
// stored arguments.
const projSliderEls={};
function projSlider(cls,label){
 const wrap=el('label',undefined,'proj-density-item'),text=el('span',label+' 0'),input=document.createElement('input');
 input.type='range';input.min='0';input.step='1';input.max='0';input.value='0';input.dataset.class=cls;
 input.setAttribute('aria-label',label+' shown on the graph');
 input.addEventListener('input',()=>{
  arithProjCaps[cls]=Number(input.value);
  const v=arithCurrentView||arithLastRender;
  if(v)drawProjection(v.out,v.memberIds,v.edges);
 });
 wrap.append(text,input);
 $('proj-density').append(wrap);
 return {input,text,label};
}
function syncProjSliders(out,memberIds,alloc){
 // Operand points are exempt from the allocation (see
 // projectionClasses), so they are not part of what a slider
 // ranges over either; placed points likewise.
 const counts=projectionPoolCounts(out,memberIds);
 for(const [cls,label] of [['artist','Artists'],['genre','Genres'],['word','Words'],['member','Members']]){
  const s=projSliderEls[cls]||(projSliderEls[cls]=projSlider(cls,label));
  const max=Math.min(counts[cls],PROJ_CLASS_MAX),value=Math.min(arithProjCaps[cls],max);
  s.input.max=String(max);s.input.value=String(value);
  s.text.textContent=label+' '+(alloc?alloc[cls]:value);
 }
}
// Grow for placed sets: one more neighbourhood tier per press,
// re-rendered from the stored view -- the payload already
// carries every tier's points and positions, so a press never
// recomputes and never refetches. The button exists only for
// placement views and disables at the last tier.
function syncProjGrow(){
 const b=$('proj-grow');if(!b)return;
 const v=arithCurrentView||arithLastRender,out=v?.out;
 b.hidden=!(model.projection&&out?.placement);
 // Disabled at the tier cap, or sooner when the payload holds
 // no further tier to reveal -- a live button that adds
 // nothing would be a lie.
 const more=!!out?.projection?.some(p=>p.tier!==undefined&&p.tier>arithProjGrowth);
 b.disabled=arithProjGrowth>=PROJ_GROWTH_MAX||!more;
}
$('proj-grow').onclick=()=>{
 if(arithProjGrowth>=PROJ_GROWTH_MAX)return;
 arithProjGrowth++;
 const v=arithCurrentView||arithLastRender;
 if(v)drawProjection(v.out,v.memberIds,v.edges);
};
// Reset for the projection controls: every slider demand back
// to its shipped default (each class's full pool, members
// none) and the Grow state back to the nearest ring, in one
// press, re-rendered from the stored view -- nothing
// recomputes, nothing refetches.
$('proj-reset').onclick=()=>{
 resetProjCaps();arithProjGrowth=0;
 const v=arithCurrentView||arithLastRender;
 if(v)drawProjection(v.out,v.memberIds,v.edges);
};
// The current map view: the expression's own compute (the home
// view), or a neighbourhood embedded from it -- Embed
// neighbourhood pushes the previous view and Back pops it.
// Slider moves act on the current view, whichever it is; the
// list's tabs never touch the map at all.
let arithCurrentView=null,arithViewStack=[];
function drawProjection(out,memberIds,edges){
 if(arithDrawnOut!==out){arithHiddenPoints.clear();arithDrawnOut=out}
 clearMap();
 arithProjMemberCount=memberIds.size;
 const alloc=out.projection?.length?projectionAllocation(out,memberIds):{artist:0,genre:0,word:0,member:0};
 arithProjAlloc=alloc;
 syncProjSliders(out,memberIds,alloc);
 const keep=out.projection?.length?projectionKeep(out,memberIds,alloc):new Set();
 const areas=out.projection?.length?projectionAreas(out,keep,alloc.genre):new Set();
 // The evaluator's area clouds (out.cloudAreas, strongest
 // first): the genre allocation limits how many areas show,
 // exactly as it limits the shaded areas above.
 const cloudShown=new Set((out.cloudAreas||[]).slice(0,Math.min(alloc.genre,PROJ_CLASS_MAX)));
 model.genreAreas=areas.size>0||cloudShown.size>0;
 if(out.projection?.length){
  model.projection=true;
  for(const p of out.projection){
   if(!keep.has(p.id))continue;
   let node=memberIds.has(p.id)&&!p.virtual?{...p,member:true}:p;
   // An area past the genre allocation loses its shading
   // here: the renderers form areas from the points' area
   // fields, so a point outside the shown areas carries none.
   if(node.area&&!areas.has(node.area))node={...node,area:undefined};
   if(arithHiddenPoints.has(p.id))node={...node,hidden:true};
   model.addNode(node);
  }
  // Cloud samples are not class points -- the keep machinery
  // above never sees them. They enter the model directly, for
  // the areas the evaluator selected and the allocation lets
  // through:
  // the 3D renderer draws them as the area's particle cloud,
  // the 2D renderer ignores them (its areas stay the compound
  // shading), and the scene exports carry them with the areas.
  for(const p of out.projection){
   if(p.role==='cloud'&&cloudShown.has(p.area))model.addNode({...p,labelled:false});
  }
  const origin=out.projection.find(p=>p.role==='origin');
  if(origin&&keep.has('expression:result'))model.addLink({id:'expression:move',source:origin.id,target:'expression:result',kind:'displacement',description:'Computed displacement (not a relationship)'});
  draw(true);
  if(edges){appendLinks(filterEdges(edges,keep));pruneDanglingLinks();draw(true)}
  if(out.placement)drawPlacementLinks(out,keep);
 }
 updateProjLegend();
 syncProjGrow();
}
function renderArithComputed(out,memberIds,baseName,edges){
 resetProjCaps();arithProjGrowth=0;
 arithLastRender={out,memberIds,baseName,edges};
 arithViewStack=[];arithCurrentView={out,memberIds,baseName,edges};
 renderArithResult(out,memberIds,baseName);
 drawProjection(out,memberIds,edges);
}
// The constituent set of a group base: its members under the
// membership category (the same witness kinds the map draws).
// Shared by the compute path and by Embed neighbourhood, so the
// list and the graph always exclude -- or show -- the same set.
async function fetchMemberIds(basePoint,opt){
 const memberIds=new Set();
 try{
  let offset=0;
  while(offset!==null&&offset<400){
   const page=await api('/api/neighbors',{artist:basePoint.id,mask:relationshipTypes.memberships.bit,offset},opt);
   if(opt.signal.aborted)break;
   for(const s of page.steps)if(relationshipTypes.memberships.kinds.includes(s.kind)&&(s.to.type==='Person'||s.kind==='subgroup'))memberIds.add(s.to.id);
   offset=page.next;
  }
 }catch(e){return new Set()}
 return memberIds;
}
// Embed deeper: re-centre the projection on a selected artist,
// with that artist's own neighbourhood embedded -- a fresh
// arithmetic evaluation of the bare artist, rendered map-only
// (the results list, the query text and the URL all stay with
// the expression the user actually typed). The current view is
// pushed; Back restores it. Filters apply to the embedded view
// exactly as to the home view, including its own member set
// when the artist is a group.
async function embedNeighbourhood(n){
 const opt=begin('Embedding neighbourhood…');
 try{
  const out=await api('/api/arithmetic',{ast:{base:{id:n.id,name:n.name},ops:[]}},opt);
  if(opt.signal.aborted)return;
  let memberIds=new Set(),baseName='';
  const basePoint=out.projection?.find(p=>p.role==='origin');
  if(basePoint){
   baseName=basePoint.name;
   if(basePoint.type==='Group'&&out.results?.length){memberIds=await fetchMemberIds(basePoint,opt);if(opt.signal.aborted)return}
  }
  let edges=null;
  if(out.projection?.length){
   const keep=projectionFetchKeep(out);
   const artists=out.projection.filter(p=>!p.virtual&&keep.has(p.id)).map(p=>p.id);
   edges=await api('/api/map-links',{artists,mask:31},opt);
   if(opt.signal.aborted)return;
  }
  if(arithCurrentView)arithViewStack.push(arithCurrentView);
  arithCurrentView={out,memberIds,baseName,edges};
  drawProjection(out,memberIds,edges);
  if(basePoint)selectNode(basePoint.id);
  finish(opt,'Neighbourhood of '+n.name+' — Back returns to the expression result');
 }catch(e){fail(opt,e.message)}
}
function backToExpression(){
 const prev=arithViewStack.pop();if(!prev)return;
 arithCurrentView=prev;
 drawProjection(prev.out,prev.memberIds,prev.edges);
 selectedID=null;viewer.select(null);$('detail').replaceChildren();
 status('Back to the expression result');
}
async function runArith(){
 const panel=$('arith-result');
 if(!staticMode){panel.replaceChildren(el('h2','Static index only'),el('p','Artist arithmetic evaluates over the published embedding sections, which only the static site carries. The expression parser above works here.'));return}
 closeArithSuggestions();clearTimeout(arithTimer);
 const text=$('arith-input').value,runMode=mode;
 const searchPrefs=window.MASearchPrefs?.()||{expansion:1,rescore:120};
 const prefsCurrent=()=>JSON.stringify(window.MASearchPrefs?.()||{expansion:1,rescore:120})===JSON.stringify(searchPrefs);
 const placedItems=placementList(text);
 if(placedItems){await runPlacement(text,placedItems);return}
 const result=arithParsed?.text===text?arithParsed.result:await parseArith();
 if(text!==$('arith-input').value||mode!==runMode)return;
 if(!result?.ast){panel.replaceChildren(el('p','Fix the underlined part of the expression, then compute.'));return}
 if(text!==$('arith-input').value||mode!==runMode||!prefsCurrent())return;
 const fast=arithFast,rawKey=await arithResultKey(text,result.ast);
 if(text!==$('arith-input').value||mode!==runMode||!prefsCurrent())return;
 const key=rawKey?rawKey+'\nprefs:'+JSON.stringify(searchPrefs)+(fast?'\nfast':''):null,hit=key?arithResultGet(key):null;
 if(hit){
  try{operation?.abort();$('submit').disabled=false;$('grow').disabled=false;status();renderArithComputed(hit.out,new Set(hit.memberIds),hit.baseName,hit.edges);writeArithParams(text);return}
  catch{try{localStorage.removeItem(ARITH_CACHE_PREFIX+key)}catch{}/* A stored record the current renderer cannot replay is a miss, not a wedge: evict it and compute fresh below, so a refresh self-heals instead of breaking the same way every time. */}
 }
 const opt=begin('Computing arithmetic…'),run=operation;
 arithRun=run;
 // Liveness for the background-resilience check below: every
 // progress callback from this compute (and the neighbour /
 // map-link calls that share its options) stamps arithProgressAt.
 const rawProgress=opt.progress;
 arithProgressAt=Date.now();
 opt.progress=p=>{arithProgressAt=Date.now();rawProgress?.(p)};
 try{
  const out=await api('/api/arithmetic',{ast:result.ast,prefs:searchPrefs,...(fast?{fast:true}:{})},opt);
  if(opt.signal.aborted)return;
  if(text!==$('arith-input').value||!prefsCurrent()){finish(opt);return}
  // Constituent exclusion: when the base is a group, its own
  // members are part of the input, not answers, and the renderer
  // leaves them out of the results (with a disclosure line).
  // Membership comes from the base's membership-category
  // neighbours (the same witness kinds the map draws).
  let memberIds=new Set(),baseName='';
  const basePoint=out.projection?.find(p=>p.role==='origin');
  if(basePoint){
   baseName=basePoint.name;
   if(basePoint.type==='Group'&&out.results?.length){memberIds=await fetchMemberIds(basePoint,opt);if(opt.signal.aborted)return}
  }
  let edges=null;
  renderArithComputed(out,memberIds,baseName,null);
  // The scan is complete and its result is on screen: persist
  // it (and the restore URL) NOW. The map-links fetch below is
  // finish-phase decoration, and a run killed there -- a
  // backgrounded tab, a refresh while the links load -- used to
  // lose the completed result entirely: nothing cached, a full
  // re-scan on the next visit. The entry is rewritten with the
  // edges once they land; the provisional snapshot for the key
  // is cleared here, its job done.
  if(key)arithResultSet(key,{out,memberIds:[...memberIds],baseName,edges});
  writeArithParams(text);
  if(out.projection?.length){
   const keep=projectionFetchKeep(out);
   const artists=out.projection.filter(p=>!p.virtual&&keep.has(p.id)).map(p=>p.id);
   edges=await api('/api/map-links',{artists,mask:31},opt);
   if(opt.signal.aborted)return;
   // The stored render (filter tabs, Back navigation) replays
   // these edges, so they join the render arguments here -- a
   // fresh compute's links used to vanish on the first toggle.
   if(arithLastRender){arithLastRender.edges=edges;if(arithCurrentView)arithCurrentView.edges=edges}
   // The append filters by the DISPLAY keep, not the fetch
   // keep: appendLinks materialises endpoint nodes, so an edge
   // fetched for a point the sliders currently hide (a member
   // at cap 0) would otherwise put that point back on the map.
   appendLinks(filterEdges(edges,projectionKeep(out,memberIds,projectionAllocation(out,memberIds))));pruneDanglingLinks();draw(true);
   if(key)arithResultSet(key,{out,memberIds:[...memberIds],baseName,edges});
  }
  noteSearchCompleted(arithFast,text);
  finish(opt);
 }catch(e){if(document.hidden||arithHiddenFlight?.text===text)arithFailedAway=text;fail(opt,e.message,opt.phase)}
 finally{if(arithRun===run)arithRun=null}
}
$('arith-input').addEventListener('input',()=>{arithDirty=true});
$('arith-input').addEventListener('input',changedArith);
$('arith-input').addEventListener('compositionstart',()=>{arithComposing=true;invalidateArith();closeArithSuggestions()});
$('arith-input').addEventListener('compositionend',()=>{arithComposing=false;changedArith()});
$('arith-input').addEventListener('focus',()=>{queueMicrotask(arithSuggest)});
$('arith-input').addEventListener('click',arithSuggest);
$('arith-input').addEventListener('blur',closeArithSuggestions);
$('arith-input').addEventListener('scroll',()=>{$('arith-mirror').scrollLeft=$('arith-input').scrollLeft});
$('arith-input').addEventListener('keydown',e=>{
 if(e.isComposing||arithComposing)return;
 const opts=$('arith-suggest').children;
 if(e.key==='Escape'){closeArithSuggestions();return}
 if(opts.length&&['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();activateArithSuggestion(arithActive<0?(e.key==='ArrowDown'?0:opts.length-1):arithActive+(e.key==='ArrowDown'?1:-1));return}
 if(opts.length&&arithActive>=0&&['Enter','Tab'].includes(e.key)){e.preventDefault();opts[arithActive].click();return}
 if(e.key==='Enter'){e.preventDefault();runArith()}
});
$('arith-input').addEventListener('keyup',e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key))arithSuggest()});
document.addEventListener('click',e=>{if(!$('arith-suggest').contains(e.target)&&e.target!==$('arith-input'))closeArithSuggestions()});
$('arith-regen').onclick=dealSuggestions;
$('arith-run').onclick=runArith;
function invalidateRunningArithmetic(){
 if(arithRun){arithRun.abort();status('Search settings changed. Compute again.');arithRun=null}
}
for(const id of ['pref-expansion','pref-rescore'])$(id)?.addEventListener('change',invalidateRunningArithmetic);
document.addEventListener('musicatlas-search-prefs-changed',invalidateRunningArithmetic);
const fastToggle=$('fast-mode');
if(fastToggle){fastToggle.checked=false;fastToggle.addEventListener('change',()=>{arithFast=fastToggle.checked})}
// Background resilience (Item 6): a discarded tab resurrects
// through the URL -- applyURL refills the query and auto-runs, and
// runArith answers from the result cache before computing, so a
// reload lands back on the result. A tab that was only frozen
// (hidden, not discarded) can leave its worker stalled with the
// spinner up and no error: if a compute was in flight when the
// document hid and, a few seconds after it becomes visible again,
// it still has made no progress since hiding, restart it ONCE
// from the current query text. The restart reads the input; it
// never writes it. A second stall is left alone -- the UI keeps
// its honest state (status line, Cancel, query intact). A run
// that FAILED while the tab was away (its catch marked
// arithFailedAway) is resumed once on return the same way.
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){
  if(arithRun)arithHiddenFlight={text:$('arith-input').value,at:Date.now(),run:arithRun};
  return;
 }
 const flight=arithHiddenFlight;arithHiddenFlight=null;
 const failed=arithFailedAway;arithFailedAway=null;
 // Fast resets to OFF on every return to the page (the user's
 // rule): the toggle is re-armed only by hand, for the next
 // run -- a computation already in flight read the flag when
 // it started and is unaffected.
 arithFast=false;if(fastToggle)fastToggle.checked=false;
 if(operation&&!operation.signal.aborted&&readoutClock)holdWakeLock();
 if(!flight&&!failed)return;
 setTimeout(()=>{
  const target=flight?.text??failed;
  if(document.hidden||mode!=='arithmetic'||$('arith-input').value!==target||arithRetriedFor===target)return;
  if(arithRun){
   // Still in flight: restart only if it made no progress at
   // all while hidden (the pre-existing stall rule).
   if(!flight||arithRun!==flight.run||arithProgressAt>flight.at)return;
   arithRetriedFor=target;
   arithRun.abort();
   runArith();
  }else if(failed){
   // The run died while the tab was away (a suspended fetch
   // that exhausted even the client's retries): resume it once
   // instead of leaving the failure on screen. The restarted
   // run reuses the client's block caches -- it does not start
   // from zero.
   arithRetriedFor=target;
   runArith();
  }
 },3000);
});
dealSuggestions();
const arithDataReady=fetch('directions.json').then(r=>r.ok?r.json():null).then(d=>{
 if(!d)return;
 arithDirections=[...(d.directions||[]),...(d.axes||[]).map(a=>({...a,kind:'axis'}))];
 arithModifiers=d.modifiers||[];arithQuantityAliases=d.quantityAliases||[];arithExemplars=d.exemplars||{};arithPopularArtists=d.popularArtists||[];arithQuantityPriors=d.quantityPriors||{};arithCache.clear();dealSuggestions();
 if(mode==='arithmetic')changedArith();
}).catch(()=>{});

$('credits-open').onclick=()=>$('credits').showModal();

// Land on whatever the URL describes: the shared tab, filled
// and already run.
applyURL();
