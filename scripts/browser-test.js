const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require('playwright');
const {server,metrics}=require('./test-server')(process.argv[2]);
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
 // Worker-driven state waits (parse mirror, suggestion lists,
 // computes, projections, searches) resolve in under ~2s on a
 // healthy runner -- a full viewport pass takes ~11s in the CI
 // logs of 2026-12-08 -- but a runner CPU-stall episode can hold
 // a single in-flight wait for tens of seconds, which is how the
 // old 20s/30s bounds intermittently failed at varying waits
 // while everything before them took seconds. WAIT is sized to
 // ride out a stall episode and still fail a genuine hang.
 const WAIT=90000;
 // Rendered positions sampled until two polls 200ms apart
 // agree: the condition the old fixed sleeps bought time for.
 const settle=page=>page.waitForFunction(()=>{const cur=viewer.cy.nodes().map(n=>{const p=n.renderedPosition();return p.x+','+p.y}).join('|');const prev=window.__settle;window.__settle=cur;return prev===cur},null,{timeout:WAIT,polling:200});
 try{
  for(const viewport of [{width:1280,height:800},{width:390,height:844}]){
   const started=Date.now();
   const page=await browser.newPage({viewport,colorScheme:'dark'}),errors=[];
   page.setDefaultTimeout(WAIT);
   page.on('pageerror',e=>errors.push(e.message));
   await page.goto('http://127.0.0.1:'+server.address().port+'/');
   assert.equal(await page.locator('#settings button').count(),0,'settings contains only configuration');
   assert.ok(await page.evaluate(()=>{const g=document.querySelector('#settings-group');return g&&g.tagName==='DETAILS'&&['settings','perf-settings','data-settings'].every(id=>document.getElementById(id)?.closest('details')===g)}),'the three settings sections live in one single Settings block');
   assert.equal(await page.locator('#overview').count(),0);
   assert.equal(await page.locator('footer a[href="chains-paper.pdf"]').count(),0);
   assert.equal(await page.locator('footer a[href="arithmetic-paper.pdf"]').count(),0);
   assert.equal(await page.locator('footer a[href="music-atlas-paper.pdf"]').count(),1);
   assert.equal((await page.locator('footer a[href="music-atlas-paper.pdf"]').textContent()).trim(),'Paper');
   assert.equal(await page.locator('footer a[href="https://github.com/cheeseonamonkey"]').count(),1);
   assert.equal(await page.locator('footer a[href="https://github.com/cheeseonamonkey/MusicAtlas"]').count(),1);
   await page.locator('#credits-open').click();
   assert.ok(await page.locator('#credits').isVisible());
   assert.match(await page.locator('#credits').textContent(),/QA: Stormy \(meow\)/);
   await page.locator('#credits').getByRole('button',{name:'Close'}).click();
   assert.equal(await page.locator('#credits').isVisible(),false);

   // Share links land on the result, not a filled-but-unrun form,
   // and hostile query text (+ and %) round-trips exactly. The
   // tab stays a query parameter; the state rides the fragment.
   const origin='http://127.0.0.1:'+server.address().port;
   await page.goto(origin+'/?tab=arithmetic#q='+encodeURIComponent('Weezer + 50% trance'));
   assert.equal(await page.locator('#arith-input').inputValue(),'Weezer + 50% trance');
   await page.waitForFunction(()=>document.querySelector('#arith-mirror').textContent.includes('Weezer'),null,{timeout:WAIT});
   // A link in the pre-fragment format (state in the query
   // string) still lands the same way.
   await page.goto(origin+'/?tab=arithmetic&q='+encodeURIComponent('Weezer + 50% trance'));
   assert.equal(await page.locator('#arith-input').inputValue(),'Weezer + 50% trance');
   await page.waitForFunction(()=>document.querySelector('#arith-mirror').textContent.includes('Weezer'),null,{timeout:WAIT});
   await page.goto(origin+'/?tab=path#from='+encodeURIComponent('Tom Morello')+'&to='+encodeURIComponent('Serj Tankian'));
   await page.locator('#result h2').getByText('Connection path',{exact:true}).waitFor({timeout:WAIT});
   const shared=new URL(page.url());
   assert.equal(shared.searchParams.get('tab'),'path');
   const sharedState=new URLSearchParams(shared.hash.replace(/^#/,''));
   assert.ok(sharedState.get('from')&&sharedState.get('to'),'a completed search writes its artists to the fragment');
   assert.equal(shared.searchParams.get('from'),null,'state no longer rides the query string');
   await page.goto(origin+'/');

   // Arithmetic uses parser-owned spans and fragment-local completion.
   await page.locator('[data-mode=arithmetic]').click();
   // The URL describes finished views only: a bare tab switch
   // writes nothing at all.
   assert.equal(new URL(page.url()).search,'','a bare tab switch writes no query string');
   assert.equal(new URL(page.url()).hash,'','a bare tab switch writes no fragment state');
   const editor=page.locator('#arith-input');
   // The query box rule: fills the user did not initiate (example
   // cards, URL fills) may only land in a pristine empty field,
   // while the user's own explicit taps -- accepting a suggestion,
   // tapping a correction chip -- always apply and touch only the
   // span they belong to.
   const card=page.locator('#arith-cards button').first();
   const cardText=await card.textContent();
   await card.click();
   assert.equal(await editor.inputValue(),cardText,'example card fills a pristine empty field');
   await editor.fill('Tom Morello but');
   await page.locator('#arith-cards button').first().click();
   assert.equal(await editor.inputValue(),'Tom Morello but','an example card never replaces typed text');
   // Operator typography: on a dealt symbolic card the spaced
   // + / - render as styled operator spans, while the click
   // still fills the plain ASCII expression (the fill comes
   // from the stored string, not the styled rendering). A
   // fresh page load restores a pristine field for the fill.
   await page.goto(origin+'/');
   await page.locator('[data-mode=arithmetic]').click();
   await page.waitForFunction(()=>document.querySelectorAll('#arith-cards button').length>0,null,{timeout:WAIT});
   let opCard=null;
   for(let k=0;k<40&&!opCard;k++){
    opCard=await page.locator('#arith-cards button').filter({has:page.locator('.arith-op')}).first();
    if(await opCard.count())break;
    opCard=null;await page.locator('#arith-regen').click();
   }
   assert.ok(opCard,'a dealt card carries an operator span');
   const opText=await opCard.locator('.arith-op').first().textContent();
   assert.ok(opText==='-'||opText==='+','the operator span carries the ASCII glyph, got '+opText);
   const opCardText=await opCard.textContent();
   assert.ok(/ [-+] /.test(opCardText),'the card text keeps the spaced ASCII operator: '+opCardText);
   await opCard.click();
   assert.equal(await editor.inputValue(),opCardText,'clicking a symbolic card fills the plain ASCII expression');
   await editor.fill('Tom Morello but just slightly more like David Bowie, less metal');
   await page.locator('#arith-mirror .arith-origin').waitFor({timeout:WAIT});
   assert.equal(await page.locator('#arith-mirror .arith-origin').textContent(),'Tom Morello');
   assert.equal(await page.locator('#arith-mirror .arith-modifier').textContent(),'just');
   assert.deepEqual(await page.locator('#arith-mirror .arith-target').allTextContents(),['David Bowie','metal']);
   const partial='Tom Morello but a bit more met, less like David Bowie';
   await editor.fill(partial);
   await editor.evaluate(e=>{const pos=e.value.indexOf('met')+3;e.setSelectionRange(pos,pos);e.dispatchEvent(new MouseEvent('click',{bubbles:true}))});
   await page.locator('#arith-suggest [role=option]').filter({hasText:/^metalconcept$/}).click();
   assert.equal(await editor.inputValue(),'Tom Morello but a bit more metal, less like David Bowie','clicking a suggestion completes only its own segment');
   await editor.fill('Tom Morello but toward David Bowie by sli');
   await page.locator('#arith-suggest [role=option]').filter({hasText:/^slightlymagnitude$/}).waitFor({timeout:WAIT});
   await editor.press('ArrowDown');await editor.press('Enter');
   assert.equal(await editor.inputValue(),'Tom Morello but toward David Bowie by slightly','keyboard acceptance completes only its own segment');
   await editor.press('Escape');assert.equal(await editor.getAttribute('aria-expanded'),'false');
   await editor.fill('Tom Morello if he were recorded underwater');
   await page.locator('#arith-mirror .arith-target').getByText('recorded underwater',{exact:true}).waitFor({timeout:WAIT});
   assert.equal(await page.locator('#arith-mirror .bad').count(),0);
   assert.doesNotMatch(await page.locator('#arith-chips').textContent(),/30%/);
   await editor.fill('Tom Morello but extremely more metal');
   await page.locator('#arith-mirror .arith-target').getByText('metal',{exact:true}).waitFor({timeout:WAIT});
   // A lexical dose carries its interpreted value in the chip:
   // 'extremely' is the lexicon's pinned .90, not the word echoed
   // back bare -- the user should never have to guess what a
   // quantity word is worth.
   await page.waitForFunction(()=>document.querySelector('#arith-chips').textContent.includes('extremely (90%)'),null,{timeout:WAIT});
   const manifest=await page.evaluate(()=>fetch('api/v1/manifest.json').then(r=>r.json()));
   const profileEncoding=manifest.sections.profile_embedding?.encoding;
   console.log('profile_embedding gate:',profileEncoding||'absent');
   assert.equal(profileEncoding,'sparse-topk-b64','the site under test must carry the sparse profile section (scripts/pages.sh builds it into the seed site); without it the arithmetic fixtures below silently skip');
   if(profileEncoding==='sparse-topk-b64'){
    console.log('sparse-topk-b64 fixtures: executing');
    await editor.fill('Tom Morello but more like David Bowie');
    await page.locator('#arith-run').click();
    await page.waitForFunction(()=>model.projection&&viewer.cy?.nodes().length>2,null,{timeout:WAIT});
    await page.waitForFunction(()=>new URLSearchParams(location.hash.replace(/^#/,'')).get('q')==='Tom Morello but more like David Bowie',null,{timeout:WAIT});
    assert.equal(new URL(page.url()).searchParams.get('tab'),'arithmetic','a completed compute writes its tab to the query string and its query to the fragment');
    assert.equal(await page.locator('#network').isVisible(),true);
    assert.ok(await page.evaluate(()=>model.nodes.has('expression:result')));
    await page.locator('#dimension [data-dimension="3D"]').click();
    await page.waitForFunction(()=>viewer.three&&viewer.three.graphData().nodes.some(n=>n.id==='expression:result'&&Number.isFinite(n.fz)),null,{timeout:WAIT});
    await page.locator('#dimension [data-dimension="2D"]').click();
    await page.waitForFunction(()=>viewer.cy&&model.projection,null,{timeout:WAIT});
    // The compute stored one result-cache entry, keyed to this
    // snapshot and the result-semantics version; recomputing the
    // identical query replays it with identical rendering, a
    // true page reload answers from the cache without running
    // a compute, an entry aged past the five-day TTL is evicted
    // and replaced by a fresh one, an entry stamped by an older
    // semantics version is a miss even inside its TTL, and
    // Reset clears it.
    const rendered=await page.locator('#arith-result').innerHTML();
    const stored=await page.evaluate(()=>{const k=Object.keys(localStorage).filter(k=>k.startsWith('musicatlas-arith:'));return k.length===1?JSON.parse(localStorage.getItem(k[0])):null});
    assert.ok(stored,'compute stores one result-cache entry');
    assert.equal(stored.snapshot,manifest.snapshot,'cache entry is keyed to the snapshot');
    await page.evaluate(()=>document.querySelector('#arith-result').replaceChildren());
    await page.locator('#arith-run').click();
    await page.waitForFunction(html=>document.querySelector('#arith-result').innerHTML===html,rendered,{timeout:WAIT});
    // A true page reload must answer from the cache, not an
    // entire compute: applyURL refills the query from the
    // fragment and auto-runs, and runArith consults the cache
    // before begin(). A MutationObserver installed for the
    // reload watches #status for the compute UI ('Computing
    // arithmetic' appears there only from begin()); the
    // rendered result must be identical, and the stored entry
    // untouched -- the same single key with the same storedAt,
    // where a recompute would have rewritten the entry with a
    // fresh timestamp.
    const keyBefore=await page.evaluate(()=>Object.keys(localStorage).find(k=>k.startsWith('musicatlas-arith:')));
    await page.addInitScript(()=>{window.__sawArithCompute=false;new MutationObserver(()=>{const s=document.querySelector('#status');if(s&&s.textContent.includes('Computing arithmetic'))window.__sawArithCompute=true}).observe(document,{subtree:true,childList:true,characterData:true})});
    await page.reload();
    await page.waitForFunction(html=>document.querySelector('#arith-result').innerHTML===html,rendered,{timeout:WAIT});
    assert.equal(await page.evaluate(()=>window.__sawArithCompute),false,'a reload answers from the result cache, without running a compute');
    assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('musicatlas-arith:'))),[keyBefore],'a reload derives the identical cache key');
    assert.equal(JSON.parse(await page.evaluate(k=>localStorage.getItem(k),keyBefore)).storedAt,stored.storedAt,'a cache hit leaves the stored entry untouched');
    // The entry is versioned by what decides a result, not by
    // the deploy: pages.sh restamps every asset with the HEAD
    // sha (?v=<sha>) on each build, so a build-stamped entry is
    // invalidated by ANY deploy -- the refresh-after-a-deploy
    // case. The version must be the result-semantics constant,
    // never the asset stamp.
    const semanticsVersion=await page.evaluate(()=>ARITH_RESULT_VERSION);
    assert.equal(stored.version,semanticsVersion,'cache entries carry the result-semantics version');
    assert.ok(keyBefore.includes('prefs:{"expansion":1,"rescore":120}'),'arithmetic result keys include search settings');
    assert.notEqual(stored.version,await page.evaluate(()=>new URL(document.querySelector('script[src*="app.js"]').src).search),'the deploy stamp is not part of cache versioning');
    await page.evaluate(()=>{const k=Object.keys(localStorage).find(k=>k.startsWith('musicatlas-arith:'));const e=JSON.parse(localStorage.getItem(k));e.storedAt=Date.now()-6*24*60*60*1000;localStorage.setItem(k,JSON.stringify(e))});
    await page.locator('#arith-run').click();
    await page.waitForFunction(()=>{const k=Object.keys(localStorage).find(k=>k.startsWith('musicatlas-arith:'));return !!k&&Date.now()-JSON.parse(localStorage.getItem(k)).storedAt<60000},null,{timeout:WAIT});
    await page.evaluate(()=>{const k=Object.keys(localStorage).find(k=>k.startsWith('musicatlas-arith:'));const e=JSON.parse(localStorage.getItem(k));e.version='stale-semantics';localStorage.setItem(k,JSON.stringify(e))});
    await page.locator('#arith-run').click();
    await page.waitForFunction(v=>{const k=Object.keys(localStorage).find(k=>k.startsWith('musicatlas-arith:'));return !!k&&JSON.parse(localStorage.getItem(k)).version===v},semanticsVersion,{timeout:WAIT});
    await page.locator('#reset').click();
    assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('musicatlas-arith:'))),[],'Reset clears the result cache');
    // Cache lookup may complete after switching away; it must not redraw the old map.
    await page.locator('[data-mode=arithmetic]').click();
    await editor.fill('Tom Morello but more like David Bowie');
    await page.evaluate(()=>{
     window.__originalKey=arithResultKey;
     arithResultKey=async(...args)=>{await new Promise(r=>setTimeout(r,200));return window.__originalKey(...args)};
    });
    await page.locator('#arith-run').click();
    await page.locator('[data-mode=path]').click();
    await page.waitForTimeout(300);
    assert.equal(await page.locator('[data-mode=path]').getAttribute('aria-pressed'),'true');
    assert.equal(await page.locator('#network').isVisible(),false,'stale arithmetic must not restore a graph after navigation');
    await page.evaluate(()=>{arithResultKey=window.__originalKey;delete window.__originalKey});

    // Refresh discipline: nothing persists until a calculation
    // has FINISHED, a restore honours only a complete,
    // well-formed record, and a restored view renders its text
    // -- the list, the mirror and the graph labels -- exactly
    // as the freshly computed view did.
    await page.locator('[data-mode=arithmetic]').click();
    await editor.fill('Tom Morello but more like David Bowie');
    // The status line must SHOW the run while it runs: a spinner,
    // and the phase readout's n/max counter. The readout mutates
    // one persistent span's text, so the observer watches the
    // status element's aggregate state on every mutation,
    // character data included.
    await page.evaluate(()=>{window.__sawSpinner=false;window.__sawCounter=false;new MutationObserver(()=>{const s=document.querySelector('#status');if(!s)return;if(s.querySelector('.spinner'))window.__sawSpinner=true;if(/artists \d+\s*\/\s*\d+/.test(s.textContent||''))window.__sawCounter=true}).observe(document.querySelector('#status'),{subtree:true,childList:true,characterData:true})});
    await page.locator('#arith-run').click();
    await page.waitForFunction(()=>model.projection&&viewer.cy?.nodes().length>2,null,{timeout:WAIT});
    assert.equal(await page.evaluate(()=>window.__sawSpinner),true,'the status line shows its spinner while a computation runs');
    assert.equal(await page.evaluate(()=>window.__sawCounter),true,'the status line shows an n/max counter while a computation runs');
    const freshHTML=await page.locator('#arith-result').innerHTML();
    await settle(page);
    const labelSet=()=>page.evaluate(()=>viewer.cy.nodes().map(n=>[n.id(),n.style('label')]).sort((a,b)=>a[0]<b[0]?-1:1));
    const freshLabels=await labelSet();
    assert.ok(freshLabels.some(([,l])=>l),'the freshly computed view shows graph labels');
    // The projection is a map, not a line: the displayed points
    // spread in both axes. (The live failure this guards: every
    // point at one height, labels stacked on a single row.)
    const spread=await page.evaluate(()=>{const ps=[...model.nodes.values()].map(n=>n.position).filter(p=>Array.isArray(p));const mx=ps.reduce((s,p)=>s+p[0],0)/ps.length,my=ps.reduce((s,p)=>s+p[1],0)/ps.length;return {n:ps.length,sx:Math.sqrt(ps.reduce((s,p)=>s+(p[0]-mx)**2,0)/ps.length),sy:Math.sqrt(ps.reduce((s,p)=>s+(p[1]-my)**2,0)/ps.length)}});
    assert.ok(spread.sx>0&&spread.sy>0.05*spread.sx,'the projection spreads in both axes (n='+spread.n+', sx='+spread.sx.toFixed(3)+', sy='+spread.sy.toFixed(3)+')');
    // The rendered points must fill the map, not huddle in its
    // centre: the data guard above passes on configurations whose
    // fitted view still crushes the answer cluster (a far origin
    // or phrase point sets the extent). Measure what is actually
    // drawn -- the rendered centres of the model's points (area
    // parents are renderer furniture, not points).
    const renderedSpread=await page.evaluate(()=>{
     const ids=new Set([...model.nodes.keys()]);
     const ps=viewer.cy.nodes().filter(n=>ids.has(n.id())).map(n=>n.renderedPosition());
     const w=document.querySelector('#network').clientWidth;
     return {frac:(Math.max(...ps.map(p=>p.x))-Math.min(...ps.map(p=>p.x)))/w,n:ps.length};
    });
    console.log('rendered spread:',JSON.stringify(renderedSpread));
    assert.ok(renderedSpread.frac>=0.4,'the rendered projection fills the map width (fraction='+renderedSpread.frac.toFixed(3)+', n='+renderedSpread.n+')');
    // Scroll-recovery wiring: a pure scroll fires neither the
    // ResizeObserver (no size change) nor -- for a canvas taller
    // than the scroll excursion -- an IntersectionObserver state
    // change, the two gaps that left a browser-discarded canvas
    // blank on the live page. The viewer re-measures on scroll
    // settle, so after a scroll round trip the projection must
    // still be framed. Headless Chrome does not discard canvas
    // backing stores, so this guards the recovery trigger, not
    // the bitmap; the live browser check owns the bitmap verdict.
    await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
    await page.waitForTimeout(500);
    await page.evaluate(()=>window.scrollTo(0,0));
    await settle(page);
    const spreadAfterScroll=await page.evaluate(()=>{
     const ids=new Set([...model.nodes.keys()]);
     const ps=viewer.cy.nodes().filter(n=>ids.has(n.id())).map(n=>n.renderedPosition());
     const w=document.querySelector('#network').clientWidth;
     return {frac:(Math.max(...ps.map(p=>p.x))-Math.min(...ps.map(p=>p.x)))/w,n:ps.length};
    });
    console.log('rendered spread after scroll:',JSON.stringify(spreadAfterScroll));
    assert.ok(spreadAfterScroll.frac>=0.4,'the projection is still framed after a scroll round trip (fraction='+spreadAfterScroll.frac.toFixed(3)+', n='+spreadAfterScroll.n+')');
    // A reload restores the finished view with identical text:
    // same list markup, same visible mirror text, same set of
    // graph labels at the fitted zoom.
    await page.reload();
    await page.waitForFunction(html=>document.querySelector('#arith-result').innerHTML===html,freshHTML,{timeout:WAIT});
    assert.equal(await page.locator('#arith-mirror').textContent(),'Tom Morello but more like David Bowie','a reload restores the query text visibly in the mirror');
    await settle(page);
    assert.deepEqual(await labelSet(),freshLabels,'a reload shows the same graph labels as the fresh compute');
    // A corrupted cache record is discarded, never rendered:
    // the entry is evicted and the query recomputes to the same
    // view, instead of the restore throwing over a partial
    // payload and leaving the page on a filled form with no
    // result -- on every refresh, identically.
    await page.evaluate(()=>{const k=Object.keys(localStorage).find(k=>k.startsWith('musicatlas-arith:'));const e=JSON.parse(localStorage.getItem(k));e.payload={out:{available:true,results:'not-an-array'},memberIds:null,edges:null};localStorage.setItem(k,JSON.stringify(e))});
    const errorsBefore=errors.length;
    await page.reload();
    await page.waitForFunction(html=>document.querySelector('#arith-result').innerHTML===html,freshHTML,{timeout:WAIT});
    assert.equal(errors.length,errorsBefore,'a corrupted cache record restores by recomputing, without a page error: '+errors.slice(errorsBefore).join(' | '));
    // A refresh DURING a compute persists nothing for the
    // interrupted query: no fragment state, no cache entry, no
    // phantom result and no stuck spinner -- the page comes up
    // on the last finished view, and the interrupted query
    // still computes cleanly afterwards, persisting only once
    // it has finished. The reload is issued in the same task as
    // the click, before any compute continuation can run, so
    // the interruption is genuinely mid-flight.
    const interrupted='David Bowie but more like Tom Morello';
    await editor.fill(interrupted);
    await page.evaluate(()=>{document.querySelector('#arith-run').click();location.reload()});
    await page.waitForFunction(html=>document.querySelector('#arith-result').innerHTML===html,freshHTML,{timeout:WAIT});
    assert.equal(errors.length,errorsBefore,'a mid-compute refresh produces no page error: '+errors.slice(errorsBefore).join(' | '));
    assert.notEqual(new URLSearchParams(new URL(page.url()).hash.replace(/^#/,'')).get('q'),interrupted,'a mid-compute refresh writes no fragment state for the interrupted query');
    assert.equal(await page.evaluate(t=>Object.keys(localStorage).some(k=>k.includes(t)),interrupted),false,'a mid-compute refresh writes no cache entry for the interrupted query');
    assert.equal(await page.locator('#status .spinner').count(),0,'a mid-compute refresh leaves no stuck spinner');
    await editor.fill(interrupted);
    await page.locator('#arith-run').click();
    await page.waitForFunction(t=>new URLSearchParams(location.hash.replace(/^#/,'')).get('q')===t,interrupted,{timeout:WAIT});
    assert.equal(await page.evaluate(t=>Object.keys(localStorage).some(k=>k.includes(t)),interrupted),true,'the interrupted query persists only after it finishes');
    // Constituent exclusion over a multi-edge member shape:
    // members who carry edges of their own rank in the unfiltered
    // results, so exclusion and the disclosure line have something
    // to bite on. The seed corpus stages that shape for Tool --
    // Adam Jones and Danny Carey are Morello co-participants as
    // well as Tool members, interleaved with non-member neighbours
    // in the base's topology row. (The Smiths of the live snapshot
    // cannot stage it here: in the seed they are a three-node
    // island, Morrissey and Marr are single-edge leaves, and no
    // member can rank in any result list.)
    await page.locator('[data-mode=arithmetic]').click();
    await editor.fill('Tool but more like Tom Morello');
    await page.locator('#arith-run').click();
    await page.waitForFunction(()=>document.querySelector('#arith-result').textContent.includes('Members of Tool aren’t listed'),null,{timeout:WAIT});
    const rowNames=await page.locator('#arith-result .artist').allTextContents();
    assert.ok(rowNames.length>0,'the Tool compute returns listed results');
    for(const member of ['Adam Jones','Danny Carey','Justin Chancellor','Maynard James Keenan',"Paul D'Amour"])
     assert.ok(!rowNames.some(t=>t.includes(member)),member+' is a constituent of the base, not a result');
    // Membership filter: the fourth toggle in the filter row
    // includes the members in the list. Render-path only -- the
    // member row appears, the disclosure line goes away, and the
    // stored cache entry is untouched (no recompute, no rewrite).
    const cacheCount=()=>page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('musicatlas-arith:')).length);
    const storedBefore=await cacheCount();
    const membersToggle=page.locator('#arith-result .arith-filter button').filter({hasText:'Members'});
    assert.equal(await membersToggle.isDisabled(),false,'a group base with members enables the toggle');
    await membersToggle.click();
    await page.waitForFunction(()=>[...document.querySelectorAll('#arith-result .artist')].some(r=>r.textContent.includes('Adam Jones')),null,{timeout:WAIT});
    assert.ok(!(await page.locator('#arith-result').textContent()).includes('aren’t listed'),'with members included the exclusion line is gone');
    assert.equal(await cacheCount(),storedBefore,'toggling members writes no new cache entry');
    await membersToggle.click();
    await page.waitForFunction(()=>document.querySelector('#arith-result').textContent.includes('Members of Tool aren’t listed'),null,{timeout:WAIT});
    // Projection density sliders: the graph carries its own
    // per-class density, decoupled from the list's hard toggles.
    // A compute with a concept operand starts with the word
    // point ON the graph (Words defaults to all) while the list
    // still hides word rows; the list's toggles leave the graph
    // untouched; the Words slider alone removes the word point;
    // and the Members slider shows member points on the graph
    // while the list still excludes them -- the slider moves
    // recompute nothing and write no cache entries.
    const graphIDs=()=>page.evaluate(()=>[...model.nodes.keys()].sort());
    const setSlider=(cls,value)=>page.evaluate(([c,v])=>{const i=document.querySelector('#proj-density input[data-class="'+c+'"]');i.value=String(v);i.dispatchEvent(new Event('input',{bubbles:true}))},[cls,value]);
    await page.evaluate(()=>{window.__sawArithCompute=false;new MutationObserver(()=>{const s=document.querySelector('#status');if(s&&s.textContent.includes('Computing arithmetic'))window.__sawArithCompute=true}).observe(document,{subtree:true,childList:true,characterData:true})});
    await editor.fill('Tool but more metal');
    await page.locator('#arith-run').click();
    await page.waitForFunction(()=>model.projection&&[...model.nodes.values()].some(n=>n.role==='concept'),null,{timeout:WAIT});
    const beforeGraph=await graphIDs();
    assert.ok(beforeGraph.some(id=>id.startsWith('concept:')),'the concept operand is a word point on the graph');
    assert.equal(await page.locator('#arith-result .arith-option-kind').filter({hasText:/^word$/}).count(),0,'the list still hides word rows by default');
    const wordsSlider=page.locator('#proj-density input[data-class="word"]');
    assert.ok(Number(await wordsSlider.getAttribute('max'))>=1,'the Words slider ranges over the word points present');
    assert.equal(await wordsSlider.inputValue(),await wordsSlider.getAttribute('max'),'the Words slider starts at all word points');
    const listWords=page.locator('#arith-result .arith-filter button').filter({hasText:/^Words$/});
    await listWords.click();
    assert.deepEqual(await graphIDs(),beforeGraph,'the list Words toggle does not drive the graph');
    await listWords.click();
    assert.deepEqual(await graphIDs(),beforeGraph,'toggling the list back leaves the graph as it was');
    await page.evaluate(()=>{window.__sawArithCompute=false});
    const listHTML=await page.locator('#arith-result').innerHTML();
    const storedBeforeSliders=await cacheCount();
    await setSlider('word',0);
    await page.waitForFunction(()=>![...model.nodes.values()].some(n=>n.role==='concept'),null,{timeout:WAIT});
    assert.equal(await page.locator('#arith-result').innerHTML(),listHTML,'the Words slider leaves the list untouched');
    assert.equal(await page.evaluate(()=>window.__sawArithCompute),false,'a slider move never recomputes');
    assert.equal(await cacheCount(),storedBeforeSliders,'a slider move writes no cache entry');
    // Word fill in a computed view: a computed projection
    // carries no published phrase points (those serve the
    // results list), so its word neighbourhood is the
    // dictionary fill -- descriptors with no published
    // point, as blends marked exploratory in the payload,
    // on the graph when the Words slider allows, and gone
    // at 0 like every word point. (The blend build's cost
    // is measured on a cold page in the placement fixtures
    // below.)
    assert.ok(await page.evaluate(()=>arithLastRender.out.projection.some(p=>p.id.startsWith('nb-phrase:')&&p.kind==='word'&&p.exploratory===true)),'the computed projection carries dictionary fill words');
    const fillWordMax=Number(await wordsSlider.getAttribute('max'));
    assert.ok(fillWordMax>1,'the Words slider ranges over the concept point and the fill words, max '+fillWordMax);
    await setSlider('word',fillWordMax);
    await page.waitForFunction(()=>[...model.nodes.values()].some(n=>n.id.startsWith('nb-phrase:')),null,{timeout:WAIT});
    // A word point selected on the graph is not a dead end:
    // its detail panel offers the same inspector the list
    // rows open, and the inspector names the word and shows
    // its differential. A fill word has no published point,
    // so it lands on the exploratory blend, disclosed as one.
    const fillID=await page.evaluate(()=>[...model.nodes.values()].find(n=>n.id.startsWith('nb-phrase:')).id);
    await page.evaluate(id=>selectNode(id),fillID);
    const inspectBtn=page.locator('#detail').getByRole('button',{name:'Inspect',exact:true});
    await inspectBtn.waitFor({timeout:WAIT});
    await inspectBtn.click();
    await page.waitForFunction(()=>{const d=document.querySelector('#inspector');return d.open&&!document.querySelector('#inspector-body').textContent.includes('Computing the differential')},null,{timeout:WAIT});
    assert.match(await page.locator('#inspector-title').textContent(),/^Word: /,'the inspector names the selected word');
    assert.match(await page.locator('#inspector-body').textContent(),/exploratory/i,'a fill word inspects as the exploratory blend it is');
    await page.locator('#inspector').getByRole('button',{name:'Close',exact:true}).click();
    assert.equal(await page.evaluate(()=>document.querySelector('#inspector').open),false,'the inspector closes');
    await setSlider('word',0);
    await page.waitForFunction(()=>![...model.nodes.values()].some(n=>n.id.startsWith('nb-phrase:')),null,{timeout:WAIT});
    // Members on the graph, still excluded from the list: the
    // Tool compute replays (cache or fresh, both reset the
    // sliders), member points start off the graph, and raising
    // the Members slider alone brings them in.
    await editor.fill('Tool but more like Tom Morello');
    await page.locator('#arith-run').click();
    await page.waitForFunction(()=>document.querySelector('#arith-result').textContent.includes('Members of Tool aren’t listed'),null,{timeout:WAIT});
    await page.waitForFunction(()=>model.projection&&document.querySelector('#proj-density input[data-class="member"]'),null,{timeout:WAIT});
    await page.evaluate(()=>{window.__sawArithCompute=false});
    const memberPointIDs=await page.evaluate(()=>arithLastRender.out.projection.filter(p=>arithLastRender.memberIds.has(p.id)).map(p=>p.id));
    assert.ok(memberPointIDs.length>0,'the Tool projection carries member points to show');
    assert.ok(!(await graphIDs()).some(id=>memberPointIDs.includes(id)),'member points start off the graph (Members defaults to 0)');
    assert.equal(await page.locator('#proj-density input[data-class="member"]').inputValue(),'0','the Members slider starts at 0');
    const memberMax=Number(await page.locator('#proj-density input[data-class="member"]').getAttribute('max'));
    assert.ok(memberMax>=memberPointIDs.length,'the Members slider ranges over the member points present');
    await setSlider('member',memberMax);
    await page.waitForFunction(ids=>ids.some(id=>model.nodes.has(id)),memberPointIDs,{timeout:WAIT});
    const rowNamesAfter=await page.locator('#arith-result .artist').allTextContents();
    assert.ok(!rowNamesAfter.some(t=>t.includes('Adam Jones')),'the list still excludes members with the graph slider up');
    assert.ok((await page.locator('#arith-result').textContent()).includes('aren’t listed'),'the list disclosure line stays with the graph slider up');
    assert.equal(await page.evaluate(()=>window.__sawArithCompute),false,'the Members slider move never recomputes');
    // Bracketed placement: a bracketed array as the whole input
    // places a SET of points together and compares them; the
    // same list without brackets is not a placement. Bare items
    // are language; artist:/genre: prefixes force their class.
    // Placed points arrive connected, the set's neighbourhood
    // comes with them, and the density sliders govern the
    // neighbourhood -- never the placed points themselves.
    await editor.fill('[artist:Tom Morello, artist:David Bowie, genre:metal]');
    await page.locator('#arith-run').click();
    await page.waitForFunction(()=>document.querySelector('#arith-result').textContent.includes('Placed set'),null,{timeout:WAIT});
    assert.match(await page.locator('#arith-result').textContent(),/is more .+ than/,'the comparison panel names a differential');
    assert.match(await page.locator('#arith-result').textContent(),/neighbouring points/,'the panel notes the neighbourhood size');
    // ('metal' is an alias: the placed area is 'heavy metal'.)
    assert.ok(await page.evaluate(()=>model.nodes.has('placed-area:heavy metal')),'the placed genre point is on the graph');
    assert.ok(await page.evaluate(()=>{const linked=new Set([...model.links.values()].flatMap(e=>[e.source,e.target]));return [...model.nodes.keys()].every(id=>linked.has(id))}),'no point arrives alone');
    // Grow: when the payload holds a further neighbourhood tier
    // the button is live and a press strictly adds nodes; when
    // it does not, the button is disabled. Either way the
    // placed points themselves are untouched by it.
    const placedIDs=await page.evaluate(()=>[...model.nodes.values()].filter(n=>n.role==='placed').map(n=>n.id).sort());
    assert.equal(placedIDs.length,3,'three placed points');
    assert.equal(await page.locator('#proj-grow').isVisible(),true,'Grow shows for a placed set');
    if(await page.locator('#proj-grow').isEnabled()){
     const beforeNodes=await page.evaluate(()=>model.nodes.size);
     await page.locator('#proj-grow').click();
     await page.waitForFunction(n=>model.nodes.size>n,beforeNodes,{timeout:WAIT});
     assert.deepEqual(await page.evaluate(()=>[...model.nodes.values()].filter(n=>n.role==='placed').map(n=>n.id).sort()),placedIDs,'Grow leaves the placed points exactly as they were');
    }else{
     assert.ok(await page.evaluate(()=>arithCurrentView.out.projection.every(p=>p.tier===undefined||p.tier===0)),'Grow is disabled only when no further tier exists');
    }
    // The Artists slider ranges over neighbourhood artists
    // only: at 1, at most one neighbourhood artist remains,
    // while both placed artists -- the query itself -- stay,
    // and every kept point stays connected.
    await setSlider('artist',1);
    await page.waitForFunction(()=>[...model.nodes.values()].filter(n=>n.role==='neighbor'&&n.kind==='artist').length<=1,null,{timeout:WAIT});
    assert.equal(await page.evaluate(()=>[...model.nodes.values()].filter(n=>n.role==='placed'&&n.kind==='artist').length),2,'placed artists are exempt from the Artists slider');
    assert.ok(await page.evaluate(()=>model.nodes.has('placed-area:heavy metal')),'the Artists slider leaves the placed genre point');
    assert.ok(await page.evaluate(()=>{const linked=new Set([...model.links.values()].flatMap(e=>[e.source,e.target]));return [...model.nodes.keys()].every(id=>linked.has(id))}),'kept points stay connected under the sliders');
    // Bare words place as words: [gay] has no published point
    // in this snapshot, so it lands via the grounder blend and
    // the panel discloses that instead of refusing; and
    // [annoying, shrill] are two word points with neighbourhood
    // artists around them, where the Words slider at 0 clears
    // neighbourhood words while the placed words remain.
    await editor.fill('[gay]');
    await page.locator('#arith-run').click();
    await page.waitForFunction(()=>document.querySelector('#arith-result').textContent.includes('Placed set'),null,{timeout:WAIT});
    assert.ok(!(await page.locator('#arith-result').textContent()).includes('Could not be placed'),'[gay] places via the blend instead of refusing');
    assert.match(await page.locator('#arith-result').textContent(),/language blend/,'the panel discloses the blend placement');
    assert.ok(await page.evaluate(()=>model.nodes.has('placed-phrase:gay')),'the blend-placed word point is on the graph');
    await editor.fill('[annoying, shrill]');
    await page.locator('#arith-run').click();
    await page.waitForFunction(()=>model.nodes.has('placed-phrase:annoying')&&model.nodes.has('placed-phrase:shrill'),null,{timeout:WAIT});
    assert.ok(await page.evaluate(()=>[...model.nodes.values()].some(n=>n.role==='neighbor'&&n.kind==='artist')),'neighbourhood artists join the placed words');
    await setSlider('word',0);
    await page.waitForFunction(()=>![...model.nodes.values()].some(n=>n.id.startsWith('nb-phrase:')),null,{timeout:WAIT});
    assert.ok(await page.evaluate(()=>model.nodes.has('placed-phrase:annoying')&&model.nodes.has('placed-phrase:shrill')),'the Words slider at 0 leaves the placed words');
    // Word provenance around a placed set: the seed build
    // DOES publish phrase points for its direction surfaces
    // (the live snapshot publishes none), so published words
    // take the word tiers first and dictionary fill tops up
    // only what they leave -- on this set they leave no
    // slots. Either way every word neighbour's provenance
    // is marked: anchors for a published point, exploratory
    // for a blend, never neither and never both. The top-up
    // mechanics themselves are pinned exactly in
    // arithmetic-test, where the store is controlled, and
    // fill on the graph is pinned in the computed-view
    // block above.
    const wordState=await page.evaluate(()=>({words:(arithCurrentView?.out?.projection||[]).filter(p=>p.kind==='word'&&p.role==='neighbor'),fillWords:arithCurrentView?.out?.neighbourhood?.fillWords}));
    assert.ok(wordState.words.length>=1,'the placed set has word neighbours');
    assert.ok(wordState.words.every(p=>(p.anchors!==undefined)!==(p.exploratory===true)),'every word neighbour is marked published or exploratory: '+JSON.stringify(wordState.words.map(p=>p.id)));
    if(wordState.fillWords>0)assert.match(await page.locator('#arith-result').textContent(),/dictionary/,'the panel discloses the dictionary fill');
    // Fill cost, measured on a cold page (fresh worker): the
    // first placement pays the one-time blend build over the
    // whole descriptor inventory; the second reuses it.
    // Harness numbers on the seed snapshot, not a budget.
    const coldPage=await browser.newPage({viewport});
    await coldPage.goto(origin+'/');
    const coldMs=await coldPage.evaluate(async()=>{const t0=performance.now();await api('/api/placement',{items:['annoying']});return Math.round(performance.now()-t0)});
    const warmMs=await coldPage.evaluate(async()=>{const t0=performance.now();await api('/api/placement',{items:['shrill']});return Math.round(performance.now()-t0)});
    console.log('word fill cost (seed harness): cold placement '+coldMs+'ms, warm placement '+warmMs+'ms');
    await coldPage.close();
    // Settings ranges: the shared visual controls reach several
    // times their old spans in the directions the renderers
    // honour. Spread is gone as a control (the user's call: a
    // knob nobody could interpret); the values it used to drive
    // are simply the defaults now -- Spacing 78, Repulsion 1.4,
    // Node size 1.35, Degree influence .6, Label size 1.3.
    const ranges=await page.evaluate(()=>{const r={};for(const id of ['spacing','node-size','degree-size','repulsion','label-size']){const i=document.getElementById(id);r[id]=[Number(i.min),Number(i.max),Number(i.value)]}return r});
    assert.equal(await page.evaluate(()=>document.getElementById('spread')),null,'the Spread control is removed');
    assert.deepEqual(ranges.spacing,[10,400,78],'Spacing range widened, default is the old coordinator output');
    assert.deepEqual(ranges['node-size'].slice(0,2),[.2,6],'Node size range widened');
    assert.ok(Math.abs(ranges['node-size'][2]-1.35)<=.06,'Node size starts at 1.35 (range snapping aside), got '+ranges['node-size'][2]);
    assert.deepEqual(ranges['degree-size'],[0,6,.6],'Degree influence range widened, default unchanged');
    assert.deepEqual(ranges.repulsion,[.1,10,1.4],'Repulsion range widened, default is the old coordinator output');
    assert.deepEqual(ranges['label-size'],[.3,4,1.3],'Label size range widened, default 1.3');
    // Settings matrix smoke: with every density cap maxed, the
    // extreme corners of the widened ranges must still render
    // finite positions that Fit brings back inside the
    // viewport -- the composition normalisations in the layout
    // (label budget, occlusion floor, finite guard) are what is
    // being smoked here.
    for(const cls of ['artist','genre','word','member'])await setSlider(cls,200);
    const setVisual=vals=>page.evaluate(v=>{
     for(const [id,val] of Object.entries(v)){const i=document.getElementById(id);i.value=String(val);i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}))}
    },vals);
    const assertLegible=async corner=>{
     await page.waitForFunction(()=>viewer.cy&&viewer.cy.nodes().length>0,null,{timeout:WAIT});
     assert.ok(await page.evaluate(()=>viewer.cy.nodes().every(n=>{const p=n.position();return Number.isFinite(p.x)&&Number.isFinite(p.y)})),'finite positions at '+corner);
     await page.locator('#fit').click();
     await page.waitForTimeout(450);
     assert.ok(await page.evaluate(()=>{const w=document.querySelector('#network').clientWidth,h=document.querySelector('#network').clientHeight;return viewer.cy.nodes().every(n=>{const p=n.renderedPosition();return p.x>=-20&&p.y>=-20&&p.x<=w+20&&p.y<=h+20})}),'Fit recovers an in-bounds view at '+corner);
    };
    await setVisual({spacing:400,'node-size':6,'degree-size':6,repulsion:10,'label-size':4});
    await assertLegible('all visual maxima');
    await setVisual({spacing:10,'node-size':.2,'degree-size':0,repulsion:.1,'label-size':.3});
    await assertLegible('all visual minima');
    await setVisual({spacing:10,'node-size':6,'degree-size':6});
    await assertLegible('the occlusion corner: largest nodes at tightest spacing');
    await setVisual({spacing:65,'node-size':1,'degree-size':.6,repulsion:1.4,'label-size':4});
    await assertLegible('the label corner: largest labels at full density');
    await setVisual({spacing:78,'node-size':1.35,'degree-size':.6,repulsion:1.4,'label-size':1.3});
    // Unresolvable items are named in the panel, never dropped.
    await editor.fill('[artist:Tom Morello, artist:Zqxwv Notanartist]');
    await page.locator('#arith-run').click();
    await page.waitForFunction(()=>document.querySelector('#arith-result').textContent.includes('Could not be placed'),null,{timeout:WAIT});
    assert.match(await page.locator('#arith-result').textContent(),/Zqxwv Notanartist/);
    // Without brackets, the same names are an ordinary query:
    // whatever it computes or refuses, it is not a placement.
    await editor.fill('Tom Morello, David Bowie');
    await page.locator('#arith-run').click();
    await page.waitForFunction(()=>document.querySelector('#arith-result').textContent.trim().length>0,null,{timeout:WAIT});
    assert.ok(!(await page.locator('#arith-result').textContent()).includes('Placed set'),'an unbracketed list does not trigger placement');
    // Set operands: a bracketed list inside an expression is a
    // set -- an operand whose point is its members' centroid --
    // not a placement. A set base starts from that centroid, the
    // set renders in the projection as a point of its own, and
    // computing never rewrites the query box.
    await editor.fill('[Tom Morello, David Bowie] but more metal');
    await page.locator('#arith-run').click();
    await page.waitForFunction(()=>new URLSearchParams(location.hash.replace(/^#/,'')).get('q')==='[Tom Morello, David Bowie] but more metal',null,{timeout:WAIT});
    await page.waitForFunction(()=>arithCurrentView?.out?.projection?.some(p=>p.kind==='set'&&p.role==='origin'),null,{timeout:WAIT});
    assert.equal(await editor.inputValue(),'[Tom Morello, David Bowie] but more metal','computing a set expression leaves the query text exactly as typed');
    assert.ok(!(await page.locator('#arith-result').textContent()).includes('Placed set'),'a set base is a computation, not a placement');
    assert.ok(await page.evaluate(()=>model.nodes.has('set:base')),'the set centroid point is on the graph');
    await editor.fill('Tom Morello - [David Bowie, Tool]');
    await page.locator('#arith-run').click();
    await page.waitForFunction(()=>arithCurrentView?.out?.projection?.some(p=>p.kind==='set'&&p.role==='target'),null,{timeout:WAIT});
    assert.ok(await page.evaluate(()=>[...model.nodes.values()].some(n=>n.kind==='set')),'the set operand point is on the graph');
    assert.ok(await page.evaluate(()=>model.nodes.has('expression:result')));
    // Scene exports: the projection on screen (a set operand
    // included) exports as scene JSON and as a self-contained
    // interactive 3D page. Downloads are captured and parsed;
    // the sizes are logged so the export payloads stay visible
    // in the CI record.
    const grab=async id=>{const [d]=await Promise.all([page.waitForEvent('download',{timeout:WAIT}),page.locator('#'+id).click()]);return fs.readFileSync(await d.path())};
    assert.equal(await page.locator('#export-scene').isEnabled(),true,'scene export enables with the map');
    const scene=JSON.parse((await grab('export-scene')).toString('utf8'));
    assert.equal(scene.format,'musicatlas-scene');assert.equal(scene.version,1);
    assert.equal(scene.projection,true);
    assert.equal(scene.expression,'Tom Morello - [David Bowie, Tool]');
    assert.ok('snapshot' in scene,'the scene header carries the snapshot field');
    const sceneIds=new Set(scene.points.map(p=>p.id));
    assert.ok(scene.points.some(p=>p.kind==='set'&&typeof p.spreadDeg==='number'),'the set point exports with its spread');
    assert.ok(scene.points.every(p=>Array.isArray(p.position)&&p.position.length===3&&p.position.every(Number.isFinite)&&Array.isArray(p.layout)&&p.layout.length===3),'every point carries finite 3D coordinates in both spaces');
    assert.ok(scene.points.every(p=>typeof p.label==='string'&&p.label&&typeof p.color==='string'),'every point carries a label and a colour');
    assert.ok(scene.links.length>0&&scene.links.every(l=>sceneIds.has(l.source)&&sceneIds.has(l.target)),'links reference exported points');
    const html=(await grab('export-3d-html')).toString('utf8');
    assert.ok(html.includes('ForceGraph3D')&&html.includes('SpriteText'),'the interactive page embeds the 3D renderer');
    assert.ok(html.includes('Tom Morello - [David Bowie, Tool]'),'the interactive page embeds the scene');
    assert.ok(html.includes('set:0')||html.includes('"kind":"set"'),'the embedded scene carries the set point');
    assert.ok(!/<script[^>]+src=|<link[^>]+href=|src="https?:|href="https?:/.test(html),'the interactive page references no external resources');
    console.log('export sizes: scene JSON '+JSON.stringify(scene).length+' B (compact), interactive HTML '+html.length+' B, '+scene.points.length+' points, '+scene.links.length+' links');
    // GLB: a real glTF binary of the same scene -- magic and
    // version, a JSON chunk that parses, one node per point
    // carrying the point labels as node names.
    const glb=await grab('export-glb');
    assert.equal(glb.toString('latin1',0,4),'glTF','the GLB carries the glTF magic');
    assert.equal(glb.readUInt32LE(4),2,'GLB is version 2');
    const glbJsonLen=glb.readUInt32LE(12);assert.equal(glb.toString('latin1',16,20),'JSON','the GLB first chunk is JSON');
    const gltf=JSON.parse(glb.toString('utf8',20,20+glbJsonLen));
    assert.ok(gltf.asset&&gltf.asset.version.startsWith('2'),'the GLB declares glTF 2');
    assert.ok((gltf.nodes||[]).length>=scene.points.length,'the GLB has a node per point');
    assert.ok((gltf.meshes||[]).length>=1,'the GLB carries meshes');
    const glbNames=(gltf.nodes||[]).map(n=>n.name||'');
    assert.ok(glbNames.some(n=>n.includes('Tom Morello'))&&glbNames.some(n=>n.includes('David Bowie')),'GLB node names carry the point labels');
    console.log('export sizes: GLB '+glb.length+' B');
    // OBJ: plain text, no dependency -- a centre vertex plus an
    // octahedron's six outer vertices per point, colours on the
    // vertices (v x y z r g b), labels on the o lines, one l
    // element per link.
    const obj=(await grab('export-obj')).toString('utf8');
    const vLines=obj.split('\n').filter(l=>l.startsWith('v '));
    assert.equal(vLines.length,scene.points.length*7,'the OBJ carries seven vertices per point');
    assert.ok(vLines.every(l=>l.split(' ').length===7),'OBJ vertices carry r g b colours');
    assert.ok(obj.includes('o Tom Morello'),'OBJ object names carry the point labels');
    assert.ok(obj.includes('David Bowie'),'the set point and its members are in the OBJ');
    assert.equal(obj.split('\n').filter(l=>l.startsWith('l ')).length,scene.links.length,'the OBJ carries one line element per link');
    console.log('export sizes: OBJ '+obj.length+' B');
    // The interactive page must also RENDER standalone: opened
    // as a local file (file://, opaque origin, no server) the
    // scene has to reach the canvas, not just the markup -- the
    // contents assertions above shipped a page whose chrome
    // painted over a uniformly dark canvas on the user's phone,
    // and nothing in this suite ever rendered the file. Open
    // the exact bytes just downloaded, log everything the page
    // says for itself, and count non-background pixels in a
    // screenshot of the canvas region below the header.
    const xfile=require('node:path').join(require('node:os').tmpdir(),'musicatlas-export-render-'+viewport.width+'.html');
    fs.writeFileSync(xfile,html);
    const xpage=await browser.newPage({viewport,colorScheme:'dark'}),xerrors=[],xconsole=[];
    xpage.on('pageerror',e=>xerrors.push(e.message));
    xpage.on('console',m=>xconsole.push(m.type()+': '+m.text()));
    await xpage.goto('file://'+xfile);
    await xpage.waitForTimeout(4000);
    const xprobe=await xpage.evaluate(async()=>{
     const c=document.querySelector('#scene canvas');
     const probe={forceGraph3D:typeof ForceGraph3D,spriteText:typeof SpriteText,canvases:document.querySelectorAll('canvas').length,
      canvasSize:c?[c.width,c.height]:null,visibility:document.visibilityState,
      raf:await Promise.race([new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r('fired')))),new Promise(r=>setTimeout(()=>r('never'),2000))]),
      webgl:(()=>{try{const t=document.createElement('canvas');return !!(t.getContext('webgl2')||t.getContext('webgl'))}catch(e){return 'threw: '+e.message}})()};
     // Manual minimal construction on a fresh element: does the
     // component create its canvas here at all, step by step?
     try{
      const el=document.createElement('div');el.style.cssText='position:fixed;inset:0';document.body.appendChild(el);
      const g=ForceGraph3D(el,{controlType:'orbit',rendererConfig:{antialias:true}});
      probe.manualConstructed=true;
      probe.manualCanvasesAfterConstruct=document.querySelectorAll('canvas').length;
      g.graphData({nodes:[{id:'a',x:0,y:0,z:0,fx:0,fy:0,fz:0,val:8},{id:'b',x:50,y:20,z:0,fx:50,fy:20,fz:0,val:8}],links:[{source:'a',target:'b'}]});
      probe.manualCanvasesAfterData=document.querySelectorAll('canvas').length;
      await new Promise(r=>setTimeout(r,1500));
      probe.manualCanvasesAfterWait=document.querySelectorAll('canvas').length;
     }catch(e){probe.manualError=e.message+' || '+(e.stack||'').split('\n').slice(0,3).join(' | ')}
     return probe;
    });
    // Control: the same manual construction on the site page,
    // where the bundle is already loaded for the site's own 3D.
    const cprobe=await page.evaluate(async()=>{
     if(typeof ForceGraph3D!=='function')return{forceGraph3D:typeof ForceGraph3D};
     const out={forceGraph3D:'function'};
     try{
      const el=document.createElement('div');el.style.cssText='position:fixed;inset:0;width:600px;height:400px';document.body.appendChild(el);
      const g=ForceGraph3D(el,{controlType:'orbit',rendererConfig:{antialias:true}});
      out.constructed=true;out.canvasesAfterConstruct=document.querySelectorAll('canvas').length;
      g.graphData({nodes:[{id:'a',x:0,y:0,z:0,fx:0,fy:0,fz:0,val:8},{id:'b',x:50,y:20,z:0,fx:50,fy:20,fz:0,val:8}],links:[{source:'a',target:'b'}]});
      await new Promise(r=>setTimeout(r,1500));
      out.canvasesAfterWait=document.querySelectorAll('canvas').length;
      g._destructor();el.remove();
     }catch(e){out.error=e.message}
     return out;
    });
    console.log('EXPORT-CONTROL '+viewport.width+'x'+viewport.height+': '+JSON.stringify(cprobe));
    const xshot=await xpage.screenshot({clip:{x:0,y:80,width:viewport.width,height:viewport.height-80}});
    const xNonBg=await page.evaluate(async b64=>{
     const img=new Image();
     await new Promise((res,rej)=>{img.onload=res;img.onerror=rej;img.src='data:image/png;base64,'+b64});
     const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
     const g=c.getContext('2d');g.drawImage(img,0,0);
     const d=g.getImageData(0,0,c.width,c.height).data;let n=0;
     for(let i=0;i<d.length;i+=4)if(Math.abs(d[i]-24)>12||Math.abs(d[i+1]-24)>12||Math.abs(d[i+2]-24)>12)n++;
     return n;
    },xshot.toString('base64'));
    console.log('EXPORT-RENDER '+viewport.width+'x'+viewport.height+': probe='+JSON.stringify(xprobe)+' nonBackgroundPixels='+xNonBg+' pageerrors='+JSON.stringify(xerrors)+' console='+JSON.stringify(xconsole.slice(0,10)));
    assert.deepEqual(xerrors,[],'the exported interactive page runs without page errors as a local file');
    assert.ok(xNonBg>1000,'the exported interactive page draws its scene as a local file (non-background pixels: '+xNonBg+')');
    await xpage.close();
    // DIAGNOSTIC (temporary, genre areas): log the affiliation
    // chain end to end for the compute on screen -- payload
    // affiliations, model areas, 2D area parents, exported
    // areas, and the arith-context centroid census for the
    // origin artist.
    try{
     const diag=await page.evaluate(async ()=>{
      const out=arithCurrentView?.out;
      const origin=out?.projection?.find(p=>p.role==='origin');
      let ctx=null;
      try{const c=await api('/api/arith-context',{base:origin?.id});ctx=c&&c.available?Object.entries(c.dirs||{}).map(([n,v])=>[n,v.d]):'unavailable'}catch(e){ctx='threw: '+e.message}
      return {
       payloadAffil:(out?.projection||[]).filter(p=>p.area).map(p=>[p.name||p.id,p.area,p.areaScore]),
       modelGenreAreas:model.genreAreas,
       modelAffil:[...model.nodes.values()].filter(n=>n.area).map(n=>[n.name,n.area]),
       cyAreas:viewer.cy?viewer.cy.nodes('[isArea]').length:null,
       ctx
      };
     });
     console.log('DIAG-AREAS '+viewport.width+': '+JSON.stringify(diag));
     console.log('DIAG-SCENE-AREAS '+viewport.width+': areas='+JSON.stringify(scene.areas)+' pointsWithArea='+scene.points.filter(p=>p.area).length);
    }catch(e){console.log('DIAG-AREAS '+viewport.width+' threw: '+e.message)}
   }
   await page.locator('[data-mode=path]').click();

   for(const id of ['grow','shuffle','export','fit'])assert.equal(await page.locator('#map-tools #'+id).count(),1);
   const pick=async(id,name)=>{await page.locator('#'+id).fill(name);await page.locator('#'+id+'-options button').first().click({timeout:WAIT})};
   assert.equal(await page.locator('[data-mode]').first().getAttribute('data-mode'),'path');
   assert.equal(await page.locator('[data-mode=path]').getAttribute('aria-pressed'),'true');
   assert.equal(await page.locator('#filter-options input[name=covers]').isChecked(),false);
   await page.locator('[data-mode=explore]').click();
   await pick('from','Tom Morello');
   assert.equal(await page.locator('#network').isVisible(),false,'choosing a suggestion does not launch a second search');
   await page.locator('#submit').click();
   await page.locator('#result h2').getByText('Tom Morello',{exact:true}).waitFor({timeout:WAIT});
   assert.equal(new URL(page.url()).searchParams.get('tab'),'explore');
   assert.ok(new URLSearchParams(new URL(page.url()).hash.replace(/^#/,'')).get('artist'),'an explore search writes the root artist to the fragment');
   await page.locator('#detail strong').getByText('Tom Morello',{exact:true}).waitFor({timeout:WAIT});
   await page.locator('#submit:enabled').waitFor({timeout:WAIT});
   assert.equal(await page.locator('#dimension button[aria-pressed=true]').textContent(),'2D');
   assert.ok(await page.locator('#network canvas').first().isVisible());
   assert.equal(await page.evaluate(()=>viewer.cy.nodes().first().style('text-opacity')),'1');
   assert.equal(await page.locator('#records').textContent(),'','no implicit timeline request');
   await page.waitForFunction(()=>!viewer.layoutWorker,null,{timeout:WAIT});
   await settle(page);
   await page.evaluate(()=>{const n=viewer.cy.getElementById(rootID);n.emit({type:'mouseover',renderedPosition:n.renderedPosition()})});
   assert.match(await page.locator('.graph-tooltip').textContent(),/Tom Morello/);
   assert.ok(await page.locator('.graph-tooltip').isVisible());
   assert.ok(await page.evaluate(()=>viewer.cy.edges('.hover-link').length>0));
   await page.evaluate(()=>{const e=viewer.cy.edges().first();e.emit({type:'mouseover',renderedPosition:e.renderedMidpoint()})});
   assert.ok(await page.locator('.graph-tooltip').isVisible());
   assert.ok(await page.evaluate(()=>{const e=viewer.cy.edges().first(),t=document.querySelector('.graph-tooltip').textContent;return t.includes(e.source().data('name'))&&t.includes(e.target().data('name'))}));
   await page.evaluate(()=>{viewer.cy.edges().first().emit('mouseout')});
   assert.equal(await page.locator('.graph-tooltip').isVisible(),false);
   assert.equal(await page.locator('#records').textContent(),'','hover does not fetch evidence');

   await page.locator('#detail').getByRole('button',{name:'Evidence',exact:true}).click();
   await page.locator('#records .evidence-record').first().waitFor({timeout:WAIT});
   await page.locator('#detail').getByRole('button',{name:'Memberships',exact:true}).click();
   await page.locator('#records h2').getByText('Memberships & roles').waitFor({timeout:WAIT});
   await page.locator('#dimension [data-dimension="3D"]').click();
   await page.locator('#dimension [data-dimension="3D"][aria-pressed=true]').waitFor();
   await page.locator('#dimension [data-dimension="2D"]').click();
   assert.equal(await page.locator('#dimension button[aria-pressed=true]').textContent(),'2D');
   await page.locator('#settings-group > summary').click();
   const edges=()=>page.evaluate(()=>[...model.links.keys()].sort());
   const original=await edges();
   assert.equal(await page.locator('#advanced').getAttribute('open'),null);
   assert.equal(await page.locator('#layout-mode').inputValue(),'interesting','layout-mode default; saved prefs: '+await page.evaluate(()=>localStorage.getItem('ma-graph-settings-v1'))+' | select: '+await page.evaluate(()=>{const s=document.querySelector('#layout-mode');return s?('idx='+s.selectedIndex+' opts='+[...s.options].map(o=>o.value).join(',')):''}));
   for(const layout of ['radial','cluster','force','interesting']){
    await page.locator('#layout-mode').selectOption(layout);
    await page.waitForFunction(()=>!viewer.layoutWorker,null,{timeout:WAIT});
    assert.deepEqual(await edges(),original,'layout does not change evidence graph');
   }
   assert.ok(await page.evaluate(()=>document.querySelector('#network').clientWidth>=innerWidth*.9));
   assert.ok(await page.evaluate(()=>model.links.size>=model.nodes.size-1));
   await page.locator('#advanced summary').click();
   const originalFraction=await page.locator('#fraction').inputValue();
   const originalGrowth=await page.locator('#growth-amount').inputValue();
   await page.locator('#growth-amount').fill('20');
   await page.locator('#submit:enabled').waitFor({timeout:WAIT});
   assert.notEqual(await page.locator('#fraction').inputValue(),originalFraction);
   await page.locator('#growth-amount').fill(originalGrowth);
   await page.locator('#submit:enabled').waitFor({timeout:WAIT});
   assert.deepEqual(await edges(),original,'restoring growth knob restores graph');
   const originalSize=await page.locator('#node-size').inputValue();
   const positions=()=>page.evaluate(()=>viewer.cy.nodes().map(n=>[n.id(),{...n.position()}]));
   await page.waitForFunction(()=>!viewer.layoutWorker,null,{timeout:WAIT});
   await settle(page);
   const beforeAppearance=await positions();
   await page.locator('#node-size').fill('1.4');
   assert.equal(await page.locator('output[for="node-size"]').textContent(),'1.4');
   assert.deepEqual(await edges(),original);
   assert.deepEqual(await positions(),beforeAppearance,'appearance slider must not move the map');
   await page.locator('#node-size').fill(originalSize);
   await page.locator('#fraction').fill('0');
   await page.locator('#status').getByText('Map updated · 0 links',{exact:true}).waitFor({timeout:WAIT});
   assert.deepEqual(await edges(),[]);
   await page.locator('#fraction').fill(originalFraction);
   await page.locator('#status').getByText('Map updated · '+original.length+' links',{exact:true}).waitFor({timeout:WAIT});
   assert.deepEqual(await edges(),original,'restoring a slider restores the same graph');
   await page.locator('#depth').fill('1');
   await page.locator('#max-connections').fill('25');
   await page.locator('#max-branch').fill('3');
   await page.locator('#max-branch').press('Tab');
   await page.locator('#status').getByText(/Map updated/).waitFor({timeout:WAIT});
   await page.locator('#settings-group > summary').click();
   await page.locator('#detail strong').getByText('Tom Morello',{exact:true}).waitFor({timeout:WAIT});
   const count=async()=>Number((await page.locator('#map-count').textContent()).match(/(\d+) links/)[1]);
   const before=await count();assert.ok(before<=25);
   await page.locator('#detail').getByRole('button',{name:'Expand',exact:true}).click();
   await page.locator('#submit:enabled').waitFor({timeout:WAIT});
   assert.ok(await count()>before,'ranked expansion adds new edges');
   const old=await edges();
   for(let i=0;i<3;i++){await page.locator('#grow').click();await page.locator('#submit:enabled').waitFor({timeout:WAIT});}
   const grown=await edges();
   assert.ok(grown.length>old.length);
   assert.ok(old.every(id=>grown.includes(id)),'growth retains existing links');
   if(await page.evaluate(()=>model.nodes.size)>200)await page.waitForFunction(()=>!viewer.layoutWorker,null,{timeout:WAIT});
   await page.locator('#filters summary').click();
   for(const input of await page.locator('#filter-options input').all())await input.uncheck();
   assert.equal(await page.locator('#network').isVisible(),false,'filter change invalidates old graph');
   await page.locator('#submit').click();
   await page.locator('#map-count').getByText('1 artists · 0 links',{exact:true}).waitFor({timeout:WAIT});
   await page.locator('#reset').click();
   assert.equal(await page.locator('#from').inputValue(),'');
   assert.equal(await page.locator('#network').isVisible(),false);
   assert.equal(await page.locator('#filter-count').textContent(),'(4/5)');
   assert.equal(await page.locator('[data-mode=path]').getAttribute('aria-pressed'),'true');
   assert.equal(await page.locator('#filter-options input[name=covers]').isChecked(),false);
   await pick('from','Tom Morello');await pick('to','Serj Tankian');await page.locator('#submit').click();
   await page.locator('#result h2').getByText('Connection path',{exact:true}).waitFor({timeout:WAIT});
   const chain=page.getByLabel('Connection chain');if(await chain.count())await chain.selectOption('1');
   await page.locator('#result').getByRole('button',{name:'Tom Morello',exact:true}).click();
   await page.locator('#detail').getByRole('button',{name:'Next',exact:true}).click();
   await page.locator('#detail').getByRole('button',{name:'Previous',exact:true}).click();
   assert.ok(await page.locator('#network canvas').first().isVisible());
   assert.ok(await page.locator('#result a[href^="https://open.spotify.com/search/"]').count());
   // A returning visit with saved graph settings (the state
   // the user's phone was in when the page read as broken):
   // the restore must leave a working page -- the deck deals,
   // a compute runs, and nothing raises a page error.
   await page.goto(origin+'/');
   await page.locator('[data-mode=arithmetic]').click();
   await page.evaluate(()=>{const e=document.querySelector('#node-size');e.value='2';e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))});
   await page.waitForFunction(()=>!!localStorage.getItem('ma-graph-settings-v1'),null,{timeout:WAIT});
   const warmErrors=errors.length;
   await page.reload();
   await page.locator('[data-mode=arithmetic]').click();
   await page.waitForFunction(()=>document.querySelectorAll('#arith-cards button').length>0,null,{timeout:WAIT});
   assert.equal(errors.length,warmErrors,'a warm reload with saved graph settings raises no page error: '+errors.slice(warmErrors).join(' | '));
   await editor.fill('Tom Morello but more like David Bowie');
   await page.locator('#arith-run').click();
   await page.waitForFunction(()=>document.querySelector('#arith-result').textContent.trim().length>0,null,{timeout:WAIT});
   assert.equal(errors.length,warmErrors,'a compute after a warm reload raises no page error: '+errors.slice(warmErrors).join(' | '));
   assert.deepEqual(errors,[]);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   console.log('Browser passed',viewport.width,'px in',((Date.now()-started)/1000).toFixed(1),'s');
   await page.close()
  }

  // --- Persistent snapshot cache + update invalidation ---
  // The snapshot cache (Cache Storage) makes repeat visits and
  // repeat queries answer from disk; the version check retires
  // stored state when the snapshot or the build markers move.
  const cpage=await browser.newPage({viewport:{width:1280,height:800},colorScheme:'dark'}),cerrors=[];
  cpage.on('pageerror',e=>cerrors.push(e.message));
  cpage.setDefaultTimeout(WAIT);
  const corigin='http://127.0.0.1:'+server.address().port;
  const driveExplore=async(p=cpage)=>{
   await p.locator('[data-mode=explore]').click();
   await p.locator('#from').fill('Tom Morello');
   await p.locator('#from-options button').first().click({timeout:WAIT});
   await p.locator('#submit').click();
   await p.locator('#result h2').getByText('Tom Morello',{exact:true}).waitFor({timeout:WAIT});
  };
  const rangesBeforeOpen=metrics().rangeRequests;
  await cpage.goto(corigin+'/');
  const snapID=await cpage.evaluate(async()=>(await (await fetch('api/v1/manifest.json')).json()).snapshot);
  const snapCache='musicatlas-ranges-range-v1-'+snapID;
  const cacheKeys=()=>cpage.evaluate(async name=>{const c=await caches.open(name);return (await c.keys()).map(k=>k.url)},snapCache);
  // (a) Page open starts the first-open index preload (user
  // decision, 2026-12-09, revised): with no user action at all,
  // the preload populates the snapshot cache -- the section
  // structures, then profile_embedding/signals block pairs in
  // popularity order -- and records its progress in the
  // ma-preload.json sentinel the page polls for the status line.
  // The preload is one-time per snapshot: once the sentinel
  // reads done, a reload issues no further data-pack requests.
  const preloadSentinel=()=>cpage.evaluate(async name=>{
   const c=await caches.open(name);
   const key=(await c.keys()).map(k=>k.url).find(u=>u.includes('ma-preload.json'));
   if(!key)return null;
   const hit=await c.match(key);
   return hit?await hit.json():null;
  },snapCache);
  await cpage.waitForFunction(async name=>{const c=await caches.open(name);const ks=(await c.keys()).map(k=>k.url);return ks.some(u=>u.includes('ma-preload.json'))&&ks.some(u=>u.includes('profile_embedding')&&u.includes('.index.json.gz'))&&ks.some(u=>u.includes('profile_embedding')&&u.includes('?range='))&&ks.some(u=>u.includes('signals')&&u.includes('?range='))},snapCache,{timeout:WAIT,polling:200});
  // Capture the complete sentinel in one evaluation. A separate
  // waitForFunction handle can resolve during another worker's replacement.
  const sentinel=await cpage.evaluate(async({name,snapshot,timeout})=>{
   const cache=await caches.open(name),url=new URL('ma-preload.json',new URL('api/v1/manifest.json',location.href));
   const deadline=Date.now()+timeout;
   while(Date.now()<deadline){
    const hit=await cache.match(url);
    if(hit){const value=await hit.json();if(value.done&&value.snapshot===snapshot)return value}
    await new Promise(resolve=>setTimeout(resolve,200));
   }
   throw Error('Index preload completion was not persisted for '+snapshot);
  },{name:snapCache,snapshot:snapID,timeout:WAIT});
  assert.equal(sentinel.snapshot,snapID,'the preload sentinel is keyed to this snapshot');
  assert.equal(sentinel.target,16*1024*1024,'the preload target is the shipped default size');
  const rangesAfterPreload=metrics().rangeRequests;
  assert.ok(rangesAfterPreload>rangesBeforeOpen,'page open issues data-pack requests for the preload');
  await cpage.reload();
  await cpage.waitForTimeout(2500);
  assert.equal(metrics().rangeRequests,rangesAfterPreload,'a completed preload does not re-run on reload');
  assert.equal((await preloadSentinel()).done,true,'the preload sentinel survives the reload, still done');
  // (b) The first compute reuses the preloaded index: the section
  // structures (the profile_embedding index is proof -- the explore
  // compute never touches that section) and popularity blocks (a
  // profile_embedding range key) are already in the cache from the
  // page-open preload, and the compute's own post-load transfer
  // stays within the ~6 MB bound the old deferred warm-up was
  // capped at -- now bounding what a first compute still fetches
  // for itself on top of the preload.
  const bytesAfterLoad=metrics().transferred;
  await driveExplore();
  await cpage.waitForFunction(async name=>{const c=await caches.open(name);const ks=(await c.keys()).map(k=>k.url);return ks.some(u=>u.includes('profile_embedding')&&u.includes('.index.json.gz'))&&ks.some(u=>u.includes('profile_embedding')&&u.includes('?range='))},snapCache,{timeout:WAIT,polling:200});
  // Let the cache settle (key count stable across polls) so the
  // reload fixtures start from a fully warmed cache.
  await cpage.waitForFunction(async name=>{const c=await caches.open(name);const n=(await c.keys()).length;const w=window.__warmSettle||(window.__warmSettle={n:-1,c:0});if(w.n===n)w.c++;else{w.n=n;w.c=0}return w.c>=2},snapCache,{timeout:WAIT,polling:400});
  assert.ok(metrics().transferred-bytesAfterLoad<=6*1024*1024,'the first compute, reusing the preloaded index, stays within the transfer bound, moved '+(metrics().transferred-bytesAfterLoad)+' bytes');
  // (ii) Same-version reload: nothing is purged -- the snapshot
  // cache keeps its entries and a stored result survives.
  await cpage.evaluate(()=>localStorage.setItem('musicatlas-arith:v1:fixture',JSON.stringify({storedAt:Date.now(),snapshot:'x',version:'2',payload:{}})));
  await cpage.reload();
  await cpage.waitForFunction(async name=>(await caches.keys()).includes(name),snapCache,{timeout:WAIT,polling:200});
  for(let i=0;i<8;i++){assert.ok(await cpage.evaluate(()=>!!localStorage.getItem('musicatlas-arith:v1:fixture')),'a same-version reload keeps stored results');await cpage.waitForTimeout(250)}
  assert.ok((await cacheKeys()).some(u=>u.includes('.index.json.gz')),'a same-version reload keeps the snapshot cache');
  // (iii) Build-marker change alone: the result cache is
  // cleared, the snapshot data caches are retained.
  await cpage.evaluate(()=>{const k='musicatlas-version:v1',seen=JSON.parse(localStorage.getItem(k));seen.build='range-v1@0';localStorage.setItem(k,JSON.stringify(seen))});
  await cpage.reload();
  await cpage.waitForFunction(()=>!localStorage.getItem('musicatlas-arith:v1:fixture'),null,{timeout:WAIT,polling:200});
  assert.ok((await cacheKeys()).some(u=>u.includes('.index.json.gz')),'a build change retains the snapshot data caches');
  // (i) Snapshot change: a foreign snapshot's cache is deleted,
  // the result cache is cleared, and the page stays functional.
  await cpage.evaluate(async()=>{const c=await caches.open('musicatlas-ranges-range-v1-aaaaaaaaaaaaaaaaaaaa');await c.put('https://example.invalid/block',new Response('x'));localStorage.setItem('musicatlas-arith:v1:fixture',JSON.stringify({storedAt:Date.now(),snapshot:'x',version:'2',payload:{}}));const k='musicatlas-version:v1',seen=JSON.parse(localStorage.getItem(k));seen.snapshot='aaaaaaaaaaaaaaaaaaaa';localStorage.setItem(k,JSON.stringify(seen))});
  await cpage.reload();
  await cpage.waitForFunction(async()=>!(await caches.keys()).includes('musicatlas-ranges-range-v1-aaaaaaaaaaaaaaaaaaaa')&&!localStorage.getItem('musicatlas-arith:v1:fixture'),null,{timeout:WAIT,polling:200});
  await driveExplore();
  // (a) With every snapshot-data request aborted at the network
  // layer, the same query after a reload still completes, and
  // the server sees no range requests at all: it was served
  // entirely from the snapshot cache.
  let dataRequests=0;
  await cpage.route('**/api/v1/data/**',route=>{dataRequests++;route.abort()});
  const rangesBefore=metrics().rangeRequests;
  await cpage.goto(corigin+'/');
  await driveExplore();
  assert.equal(dataRequests,0,'a repeated query after reload issues no snapshot-data requests');
  assert.equal(metrics().rangeRequests,rangesBefore,'a repeated query after reload fetches no ranges from the server');
  assert.deepEqual(cerrors,[]);
  // (c) Slow link: under an emulated 3G-class connection the
  // preload does NOT shrink -- the chosen size is the size on
  // every link (user decision, 2026-12-09: only up, never down;
  // slow links are handled by the progress display and by
  // resumability). The structures land AND the popularity blocks
  // land (a profile_embedding range key could only be the
  // preload's; the explore compute never touches that section),
  // and the sentinel records the full default target. The
  // assertions hold whether or not this environment surfaces the
  // emulated class through navigator.connection, because the
  // tier no longer changes the size.
  const spage=await browser.newPage({viewport:{width:390,height:844},colorScheme:'dark'}),serrors=[];
  spage.on('pageerror',e=>serrors.push(e.message));
  spage.setDefaultTimeout(WAIT);
  const scdp=await spage.context().newCDPSession(spage);
  await scdp.send('Network.emulateNetworkConditions',{offline:false,latency:250,downloadThroughput:Math.floor(500*1024/8),uploadThroughput:Math.floor(500*1024/8)});
  await spage.goto(corigin+'/');
  await spage.waitForFunction(async name=>{const c=await caches.open(name);const ks=(await c.keys()).map(k=>k.url);return ks.some(u=>u.includes('profile_embedding')&&u.includes('.index.json.gz'))&&ks.some(u=>u.includes('profile_embedding')&&u.includes('?range='))},snapCache,{timeout:WAIT,polling:200});
  await spage.waitForFunction(async name=>{const c=await caches.open(name);const key=(await c.keys()).map(k=>k.url).find(u=>u.includes('ma-preload.json'));if(!key)return false;const hit=await c.match(key);if(!hit)return false;const s=await hit.json();return s.done===true&&s.target===16*1024*1024},snapCache,{timeout:WAIT,polling:200});
  assert.deepEqual(serrors,[]);
  await spage.close();
  // Preferences are now validated request snapshots, not asynchronous
  // Cache Storage writes. Rapid changes must not retain old values.
  const prefSnapshots=await cpage.evaluate(()=>{
   const el=$('pref-expansion'),rescore=$('pref-rescore');
   el.value='0.5';el.dispatchEvent(new Event('change',{bubbles:true}));
   const first=window.MASearchPrefs();
   el.value='1.5';el.dispatchEvent(new Event('change',{bubbles:true}));
   rescore.value='240';rescore.dispatchEvent(new Event('change',{bubbles:true}));
   const latest=window.MASearchPrefs();
   return {first,latest,stored:JSON.parse(localStorage.getItem('ma-prefs')),legacy:typeof window.MAPrefsReady};
  });
  assert.deepEqual(prefSnapshots,{
   first:{expansion:0.5,rescore:120},
   latest:{expansion:1.5,rescore:240},
   stored:{expansion:1.5,rescore:240,preloadMB:16},
   legacy:'undefined'
  },'request preferences capture each validated change without an asynchronous worker mirror');
  const crossTab=await cpage.evaluate(()=>{
   localStorage.setItem('ma-prefs',JSON.stringify({expansion:0.5,rescore:60,preloadMB:0}));
   window.dispatchEvent(new StorageEvent('storage',{key:'ma-prefs'}));
   return {prefs:window.MASearchPrefs(),preload:window.MAPreloadMB(),control:$('pref-rescore').value};
  });
  assert.deepEqual(crossTab,{prefs:{expansion:0.5,rescore:60},preload:0,control:'60'},'other-tab preference updates synchronize the active tab');
  // Clear Data must not erase unrelated origin storage.
  await cpage.evaluate(async()=>{
   localStorage.setItem('foreign-app-setting','keep');
   localStorage.setItem('ma-foreign-setting','keep');
   sessionStorage.setItem('foreign-app-session','keep');
   const foreign=await caches.open('foreign-app-cache');
   await foreign.put('/foreign-cache-entry',new Response('keep'));
  });
  // Cross-tab cache reset must stop both compute and download workers.
  await cpage.locator('#download-more').evaluate(el=>el.click());
  await cpage.waitForFunction(()=>document.querySelector('#download-more').disabled,null,{timeout:WAIT});
  await cpage.evaluate(()=>{
   const sender=new BroadcastChannel('musicatlas-cache-clear');
   sender.postMessage({type:'clear'});sender.close();
  });
  await cpage.waitForFunction(()=>window.MAWorker.stopped&&!document.querySelector('#download-more').disabled,null,{timeout:WAIT});
  const broadcastStopsWorker=await cpage.evaluate(async()=>{
   try{await window.MAWorker.send('/api/stats');return false}
   catch(e){return e.name==='AbortError'}
  });
  assert.equal(broadcastStopsWorker,true,'cache reset broadcasts stop active workers');
  cpage.once('dialog',dialog=>dialog.accept());
  const reloaded=cpage.waitForNavigation({waitUntil:'load'});
  await cpage.locator('#clear-data').evaluate(el=>el.click());
  await reloaded;
  assert.deepEqual(await cpage.evaluate(async()=>({
   local:localStorage.getItem('foreign-app-setting'),
   prefixed:localStorage.getItem('ma-foreign-setting'),
   session:sessionStorage.getItem('foreign-app-session'),
   cache:(await caches.keys()).includes('foreign-app-cache')
  })),{local:'keep',prefixed:'keep',session:'keep',cache:true},
   'clearing MusicAtlas data preserves unrelated origin storage');
  await cpage.close();
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
