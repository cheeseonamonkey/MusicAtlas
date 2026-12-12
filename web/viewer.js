/* Both renderers consume the same map model. 2D is the default; 3D is optional. */
const palette={Person:'#55c5b5',Group:'#e6b76e',Orchestra:'#e6b76e',Choir:'#e6b76e',Unknown:'#a8b2bf'};
// Members of the base group are artists, but not answers in their
// own right: a muted teal (the person colour, subdued) in 3D, and
// the same hue as a dashed ring in 2D, so the distinction reads in
// both renderers.
const memberColor='#6f958a',memberRing='#4f7a70';
const nodeColor=n=>n.cloud?cloudColor(n.area):n.areaMarker?areaColor(n.name):n.member?memberColor:n.role==='result'?'#e6b76e':n.role==='concept'?'#b8a0eb':palette[n.type]||'#b8a0eb';
// One soft colour per genre area, derived from the name alone so
// the 2D shading, the 3D centroid markers and any future surface
// agree without a shared table.
const areaHue=name=>{let h=0;for(let i=0;i<name.length;i++)h=(h*31+name.charCodeAt(i))%360;return h};
const areaColor=name=>'hsl('+areaHue(name)+',55%,55%)';
// An area cloud sample's colour: the area hue, dimmed toward the
// 3D background -- the bundle's node opacity is graph-wide, so a
// particle reads as faint by colour, not by alpha.
const cloudColor=name=>'hsl('+areaHue(name)+',45%,30%)';
// A colour faded toward the 3D scene's background (#181818):
// the selection highlight's dimming for the 3D renderer, whose
// only per-node lever is colour. Handles the hex colours and
// the hsl() strings the area/cloud colours use.
const dimColor=c=>{
 if(typeof c!=='string')return c;
 const hsl=/^hsl\((\d+),(\d+)%,(\d+)%\)$/.exec(c);
 if(hsl)return 'hsl('+hsl[1]+','+Math.round(hsl[2]*.4)+'%,'+Math.max(10,Math.round(hsl[3]*.35))+'%)';
 const hex=/^#([0-9a-f]{6})$/i.exec(c);
 if(!hex)return c;
 const v=parseInt(hex[1],16),ch=i=>Math.round(((v>>i)&255)*.22+24*.78);
 return 'rgb('+ch(16)+','+ch(8)+','+ch(0)+')';
};
// Areas worth drawing are the ones at least two displayed points
// belong to; a lone point's affiliation stays in its hover text.
function areaGroups(nodes){
 const by=new Map();
 for(const n of nodes){if(!n.area)continue;if(!by.has(n.area))by.set(n.area,[]);by.get(n.area).push(n)}
 return [...by.entries()].filter(([,members])=>members.length>=2);
}
// The displacement arrow gets its own colour: the category golds
// (#e7b966 memberships, #e6b76e groups) made it indistinguishable
// from the member spokes it crosses.
const edgeColor=e=>e.kind==='displacement'?'#ff6b4a':e.kind==='placement-weak'?'#3d4753':category(e.kind)?.color||'#637588';
const size=(n,s)=>s.nodeSize*Math.min(14,4+Math.sqrt(n.degree||0)*s.degreeSize);
function layoutData(model,settings){
 const nodes=[...model.nodes.values()].sort((a,b)=>a.id.localeCompare(b.id)).map(n=>({...n,degree:0,group:0}));
 const ids=new Map(nodes.map(n=>[n.id,n])),votes=new Map(nodes.map(n=>[n.id,new Map()]));
 const links=[...model.links.values()].sort((a,b)=>a.id.localeCompare(b.id)).map(e=>({...e}));
 for(const e of links){
  const bit=category(e.kind)?.bit||0;
  for(const id of [e.source,e.target]){
   const n=ids.get(id);if(!n)continue;n.degree++;
   const v=votes.get(id);v.set(bit,(v.get(bit)||0)+1);
  }
 }
 for(const n of nodes)n.group=[...votes.get(n.id)].sort((a,b)=>b[1]-a[1]||a[0]-b[0])[0]?.[0]||0;
 // Occlusion floor (composition rule): node size and spacing
 // are independent sliders, but a map whose largest node is
 // wider than the spacing between points is a blob, not a
 // graph -- so the spacing this layout uses is floored at
 // 1.5x the largest node's diameter. Inert at the defaults
 // (the floor sits near 21 against a spacing of 65); it binds
 // only when size is pushed far past spacing.
 const maxDiam=Math.max(0,...nodes.map(n=>size(n,settings)*2.4));
 const spacing=Math.max(settings.spacing,maxDiam*1.5);
 // Label budget (composition rule): past LABEL_FREE nodes,
 // labels are chosen, not incidental -- expression anchors
 // first (the root, origin, result and placed points), then
 // operands, then the rest by score (map degree where a point
 // carries no score). This is what keeps a dense map legible
 // at a large label size: the important names survive, the
 // tail thins. Selected and hovered nodes always label (their
 // own selectors), and deep zoom re-opens the rest.
 const LABEL_FREE=48;
 const labelTier=n=>n.root||n.role==='origin'||n.role==='result'||n.role==='placed'||(typeof n.id==='string'&&n.id.startsWith('placed-'))?0:n.role==='target'||n.role==='concept'?1:2;
 [...nodes].sort((a,b)=>labelTier(a)-labelTier(b)||(b.score??-1)-(a.score??-1)||b.degree-a.degree).forEach((n,i)=>{n.labelled=nodes.length<=LABEL_FREE||i<LABEL_FREE});
 const groups=[...new Set(nodes.map(n=>n.group))],centers=new Map();
 const radius=groups.length>1?spacing*Math.sqrt(nodes.length)*.65:0;
 groups.forEach((g,i)=>{const a=2*Math.PI*i/groups.length;centers.set(g,{x:Math.cos(a)*radius,y:Math.sin(a)*radius,z:0})});
 const counts=new Map();
 for(const n of nodes){
  const i=counts.get(n.group)||0;counts.set(n.group,i+1);
  const c=centers.get(n.group),angle=i*2.3999632297,r=Math.sqrt(i)*spacing*.45;
  n.anchor=c;n.initial={x:c.x+Math.cos(angle)*r,y:c.y+Math.sin(angle)*r,z:Math.sin(i*1.7)*r*.3};
 }
 // Layouts are views over the same evidence graph, never new relationships.
 if(settings.layout==='interesting'||settings.layout==='radial'){
  const neighbors=new Map(nodes.map(n=>[n.id,[]]));
  for(const e of links){neighbors.get(e.source)?.push(e.target);neighbors.get(e.target)?.push(e.source)}
  const root=nodes.find(n=>n.root)||nodes[0],depths=new Map(),layers=[];
  if(root){
   depths.set(root.id,0);layers.push([root.id]);
   for(let d=0;d<layers.length;d++){
    const next=[];
    for(const id of layers[d]){
     const adjacent=neighbors.get(id).slice().sort((a,b)=>(ids.get(b).interest||0)-(ids.get(a).interest||0)||a.localeCompare(b));
     for(const to of adjacent)if(!depths.has(to)){depths.set(to,d+1);next.push(to)}
    }
    if(next.length)layers.push(next)
   }
   const disconnected=nodes.filter(n=>!depths.has(n.id));if(disconnected.length)layers.push(disconnected.map(n=>n.id));
   let radius=0;
   for(const [d,ring] of layers.entries()){
    if(d)radius=Math.max(radius+spacing*1.25,ring.length*spacing/(2*Math.PI));
    for(const [i,id] of ring.entries()){
     const n=ids.get(id),angle=i*2*Math.PI/ring.length+d*.32;
     n.anchor={x:Math.cos(angle)*radius,y:Math.sin(angle)*radius,z:0};
     n.initial={...n.anchor};
    }
   }
  }
 }
 for(const e of links){
  const a=ids.get(e.source),b=ids.get(e.target),bit=category(e.kind)?.bit||0;
  const hub=Math.min(2,Math.log1p(Math.max(a?.degree||0,b?.degree||0))*.28);
  e.distance=spacing*(settings.layout==='interesting'?1+hub+(bit===2?-.16:bit===8?.16:0):1);
  e.strength=settings.layout==='interesting'?Math.max(.12,.8/Math.sqrt(Math.max(1,Math.min(a?.degree||1,b?.degree||1)))):undefined;
 }
 if(model.projection){
  const radii=nodes.map(n=>Math.hypot(...n.position));
  const extent=Math.max(.01,...radii);
  // Robust extent (view normalisation): fit frames every point,
  // so a max-radius scale lets one or two far operand points --
  // the origin, a grounded phrase -- set the scale and crush the
  // answer cluster into the centre of the canvas (the live
  // failure: the result neighbourhood rendering inside ~15% of
  // the frame). Scale instead so the 85th-percentile radius
  // fills the frame, and clamp any radius past 1.25x that to
  // the rim: direction and radial order are preserved, outliers
  // stay in frame at the edge, and the bulk gets the canvas.
  const sorted=[...radii].sort((a,b)=>a-b);
  const robust=Math.max(sorted[Math.min(sorted.length-1,Math.ceil(sorted.length*.85)-1)]||0,extent*.05);
  const scale=spacing*4/robust,cap=spacing*4*1.25;
  for(const n of nodes){
   const r=Math.hypot(...n.position),k=r>0?Math.min(r*scale,cap)/r:scale;
   const [x,y,z]=n.position.map(v=>(Number.isFinite(v)?v:0)*k);n.initial={x,y,z};
  }
 }
 // Finite guard (composition rule): no layout path hands the
 // renderers a NaN -- a degenerate coordinate becomes the
 // centre rather than poisoning every downstream consumer
 // (fit, sprites, forces) with non-finite positions.
 for(const n of nodes)for(const axis of ['x','y','z'])if(!Number.isFinite(n.initial[axis]))n.initial[axis]=0;
 // Points removed from the view (the selection panel's Remove)
 // drop out here -- AFTER every position is computed, so the
 // survivors' layout is exactly the unfiltered layout: hiding
 // a point never moves another.
 const shown=nodes.filter(n=>!n.hidden);
 if(shown.length!==nodes.length){
  const ids=new Set(shown.map(n=>n.id));
  return {nodes:shown,links:links.filter(e=>ids.has(e.source)&&ids.has(e.target))};
 }
 return {nodes,links};
}
// The points the user actually entered -- the query's subjects
// (root, origin, operands) and its direct result -- outrank the
// surrounding context points: in 2D a higher z-index with labels
// always on (see the style block in mode()), in 3D a later label
// render order (labels there are already depth-test-free).
const enteredNode=n=>!!n.root||['origin','result','placed','target','concept'].includes(n.role);
function labelSprite(n,s){
 const t=new SpriteText(s.labels?n.name:'');t.color='#fff';t.backgroundColor='#181818';t.padding=1;t.fontWeight='600';t.textHeight=s.labelSize*Math.min(11,Math.max(6,size(n,s)));t.strokeWidth=.25;t.strokeColor='#181818';t.material.opacity=1;t.material.alphaTest=.05;t.material.depthTest=false;t.material.depthWrite=false;t.material.transparent=true;t.renderOrder=enteredNode(n)?101:100;t.visible=s.labels&&n.labelled!==false&&!n.cloud;return t
}
const safeLabel=value=>{const el=document.createElement('span');el.textContent=value;return el};
function hoverText(model,item,edge=false){
 if(!item||!model)return '';
 if(edge){
  const e=model.links.get(item.id),a=model.nodes.get(e?.source),b=model.nodes.get(e?.target);
  if(!a||!b)return '';
  return (category(e.kind)?.label||e.kind)+' · '+(e.description||connectionText(a,b,e))
 }
 const n=model.nodes.get(item.id);if(!n)return '';
 const info=[n.name,n.disambiguation,n.type!=='Unknown'?n.type:null].filter(Boolean);
 const count=item.degree;
 if(Number.isFinite(n.connections))info.push(n.connections.toLocaleString()+' known connections');
 if(Number.isFinite(count))info.push(count+' in this map');
 return info.join(' · ')
}
class MapViewer {
 constructor(el,{onNode,onLink,onFallback,onBackground}){
  this.settings={layout:'interesting',spacing:78,labels:true,nodeSize:1.35,degreeSize:.6,repulsion:1.4,labelSize:1.3};this.el=el;this.onNode=onNode;this.onLink=onLink;this.onFallback=onFallback;this.onBackground=onBackground;
  this.resize=new ResizeObserver(()=>this.measure());this.resize.observe(el);
  // Repaint on return to view: scrolling away can let the browser
  // discard the canvas backing store, and the scene then sits
  // blank (its points still counted in the UI) until something
  // asks the renderer to redraw. The triggers that reach
  // measure() have to be ones a scroll actually produces. A pure
  // scroll fires no ResizeObserver (no size changes), and an
  // IntersectionObserver fires only on a state CHANGE: this
  // canvas is taller than a typical scroll excursion, so it can
  // leave and return without ever flipping state -- the
  // intersection watch alone still left the live page blank
  // after an ordinary scroll (measured: 0 non-white pixels on
  // return, and a Fit afterwards restored only part of the
  // scene). So watch all three: intersection for the full
  // exit/return, a settle-debounced scroll listener (capture
  // phase, so a nested scroller counts too) for every other
  // scroll, and the tab becoming visible again. Each lands in
  // measure(), whose renderer resize is the full redraw.
  this.intersect=new IntersectionObserver(es=>{for(const e of es)if(e.isIntersecting)this.measure()});this.intersect.observe(el);
  this.onScroll=()=>{clearTimeout(this.scrollTimer);this.scrollTimer=setTimeout(()=>this.measure(),150)};
  addEventListener('scroll',this.onScroll,{capture:true,passive:true});
  this.onVisible=()=>{if(!document.hidden)this.measure()};
  document.addEventListener('visibilitychange',this.onVisible);
 }
 measure(){
  if(this.three&&this.el.clientWidth&&this.el.clientHeight)this.three.width(this.el.clientWidth).height(this.el.clientHeight);
  this.cy?.resize();
  // A resize redraws the scene but preserves pan/zoom, which is
  // the right recovery for a laid-out map -- and the wrong one for
  // a projection, whose positions are locked and whose framing IS
  // the fit: a container measured before layout, or a canvas whose
  // backing store was discarded while scrolled away, keeps the
  // wrong frame until something refits. Refit projections here so
  // every lifecycle path (resize, return to view) restores the
  // framed picture, not just a repaint of the broken one.
  if(this.cy&&this.model?.projection)this.fit();
 }
 destroy(){
  this.clearHover();this.el.onpointerleave=null;
  if(this.labelFrame)cancelAnimationFrame(this.labelFrame);this.labelFrame=null;this.layout?.stop();this.layout=null;this.layoutWorker?.terminate();this.layoutWorker=null;this.three?._destructor();this.cy?.destroy();this.three=this.cy=null;this.current=null;
  this.tooltip=null;this.el.replaceChildren();
 }
 mode(mode){
  if(mode===this.current)return;
  this.destroy();this.current=mode;
  if(mode==='3D'){
   try{
    this.three=new ForceGraph3D(this.el,{controlType:'orbit',rendererConfig:{antialias:true}})
     .backgroundColor('#181818').showNavInfo(false).nodeId('id').nodeLabel(n=>safeLabel(hoverText(this.model,n)))
     .nodeColor(n=>n.id===this.selected?'#d9c4ff':nodeColor(n)).nodeVal(n=>Math.pow(size(n,this.settings)/4,3)).nodeThreeObjectExtend(true).nodeThreeObject(n=>labelSprite(n,this.settings))
     .nodeResolution(8).nodeOpacity(1).linkColor(edgeColor).linkOpacity(.92).linkWidth(e=>this.linkWidthFor(e))
     .linkLabel(e=>safeLabel(hoverText(this.model,e,true)))
     .onLinkHover(e=>{this.hoveredEdge=e?.id;this.three?.linkWidth(l=>this.linkWidthFor(l))})
     .onNodeClick(n=>this.onNode(n.id)).onLinkClick(e=>this.onLink(e.id)).onBackgroundClick(()=>this.onBackground?.()).enableNodeDrag(true)
     .cooldownTicks(100).onEngineStop(()=>{if(this.fitPending){this.fitPending=false;this.fit()}});
    this.measure();
   }catch(e){
    console.warn('3D renderer unavailable',e);this.destroy();this.current=null;this.mode('2D');this.onFallback?.();
   }
  }else{
   this.labelZoom=1;this.cy=cytoscape({container:this.el,elements:[],style:[
    {selector:'node',style:{
     'background-color':n=>nodeColor(n.data()),'background-fill':'radial-gradient',
     'background-gradient-stop-colors':n=>'#e5e0ed '+nodeColor(n.data()),
     'background-gradient-stop-positions':'0% 85%','border-width':.7,'border-color':'#999',
     label:n=>this.settings.labels&&(n.data('labelled')||n.selected()||this.labelZoom>=1.5)?n.data('name'):'',color:getComputedStyle(document.body).color,
     'text-opacity':1,'text-background-color':getComputedStyle(document.body).backgroundColor,'text-background-opacity':1,'text-background-padding':2,'font-weight':600,
     'font-size':n=>Math.max(12/Math.max(.05,this.labelZoom||1),Math.min(21,size(n.data(),this.settings)*1.5*this.settings.labelSize)),
     'min-zoomed-font-size':0,'text-valign':'top','text-margin-y':-3,'text-halign':'center',
     'text-outline-width':1,'text-outline-color':getComputedStyle(document.body).backgroundColor,
     'text-wrap':'none','z-index-compare':'manual','z-index':2,
     width:n=>size(n.data(),this.settings)*2.4,height:n=>size(n.data(),this.settings)*2.4
    }},
    {selector:'node[root]',style:{'border-width':2,'border-color':'#b8a0eb','font-weight':600}},
    {selector:'node[root],node[role = "origin"],node[role = "result"],node[role = "placed"],node[role = "target"],node[role = "concept"]',style:{'z-index':6,label:n=>this.settings.labels?n.data('name'):''}},
    {selector:'node[member]',style:{'border-width':2.5,'border-style':'dashed','border-color':memberRing}},
    {selector:'node[isArea]',style:{'shape':'round-rectangle','background-color':n=>areaColor(n.data('name')),'background-opacity':.1,'border-width':1,'border-color':n=>areaColor(n.data('name')),'border-opacity':.45,'label':n=>n.data('name'),'font-size':11,'font-weight':400,'color':getComputedStyle(document.body).color,'text-opacity':.6,'text-valign':'top','text-halign':'center','text-margin-y':2,'padding':18,'z-index':0,'events':'no'}},
    {selector:'node:selected',style:{label:n=>this.settings.labels?n.data('name'):'','underlay-color':'#b8a0eb','underlay-opacity':.24,'underlay-padding':5,'border-width':2,'border-color':'#b8a0eb','z-index':10}},
    {selector:'edge',style:{'line-color':e=>edgeColor(e.data()),width:1.2,opacity:.9,'curve-style':'bezier','z-index-compare':'manual','z-index':0}},
    {selector:'edge[kind = "displacement"]',style:{'line-style':'dashed','target-arrow-shape':'triangle','target-arrow-color':'#ff6b4a',width:2}},
    {selector:'edge.hover-link',style:{width:3,'z-index':1,opacity:1}},
    {selector:'node.hover-node',style:{'border-width':2,'border-color':'#b8a0eb','z-index':9,label:n=>n.data('name')}},
    {selector:'edge[kind = "cover"],edge[kind = "cover-reference"],edge[kind = "tribute"]',style:{'line-style':'dashed'}},
    // Selection highlight (projection views): everything
    // outside the selected node's neighbourhood dims, and the
    // node's own links -- faint in a projection's normal
    // rendering -- come forward. Last, so they win.
    {selector:'node.dimmed',style:{opacity:.12}},
    {selector:'edge.dimmed',style:{opacity:.05}},
    {selector:'node.highlight-node',style:{'border-width':2.5,'border-color':'#ffffff','z-index':9}},
    {selector:'edge.highlight-link',style:{opacity:1,width:3,'line-color':'#ffffff','target-arrow-color':'#ffffff','z-index':5}}
   ]});
   this.cy.on('zoom',()=>{
    const zoom=this.cy.zoom(),bucket=Math.max(.05,Math.round(zoom*20)/20);
    if(bucket===this.labelZoom)return;this.labelZoom=bucket;
    if(this.labelFrame)return;
    this.labelFrame=requestAnimationFrame(()=>{this.labelFrame=null;this.cy?.style().update()})
   });
   this.tooltip=document.createElement('div');this.tooltip.className='graph-tooltip';this.tooltip.hidden=true;this.tooltip.setAttribute('role','tooltip');this.el.append(this.tooltip);
   this.cy.on('mouseover','node,edge',e=>this.showHover(e));
   this.cy.on('mousemove','node,edge',e=>this.moveHover(e));
   this.cy.on('mouseout grab drag pan zoom','node,edge',()=>this.clearHover());
   this.cy.on('pan zoom',()=>this.clearHover());
   this.el.onpointerleave=()=>this.clearHover();
   this.cy.on('tap','node',e=>this.onNode(e.target.id()));
   this.cy.on('tap','edge',e=>this.onLink(e.target.id()));
   // A tap on empty canvas -- not the end of a pan -- clears
   // the selection, through the app's onBackground.
   let tapPos=null;
   this.cy.on('tapstart',e=>{tapPos=e.position});
   this.cy.on('tap',e=>{if(e.target!==this.cy||!this.onBackground)return;if(tapPos&&e.position&&Math.hypot(e.position.x-tapPos.x,e.position.y-tapPos.y)>6)return;this.onBackground()});
  }
 }
 clearHover(){
  this.hoveredEdge=null;
  if(this.hoverElements){this.hoverElements.removeClass('hover-node hover-link');this.hoverElements=null}
  if(this.tooltip)this.tooltip.hidden=true;
 }
 showHover(event){
  if(!this.tooltip||event.originalEvent?.pointerType==='touch')return;
  this.clearHover();
  const target=event.target,edge=target.isEdge();
  const content=hoverText(this.model,target.data(),edge);if(!content)return;
  this.hoverElements=edge?target.union(target.connectedNodes()):target.union(target.connectedEdges());
  this.hoverElements.nodes().addClass('hover-node');this.hoverElements.edges().addClass('hover-link');
  this.tooltip.textContent=content;this.tooltip.hidden=false;this.moveHover(event)
 }
 moveHover(event){
  if(!this.tooltip||this.tooltip.hidden)return;
  const r=event.renderedPosition;if(!r)return;
  const w=this.tooltip.offsetWidth,h=this.tooltip.offsetHeight;
  this.tooltip.style.left=Math.max(4,Math.min(this.el.clientWidth-w-4,r.x+12))+'px';
  this.tooltip.style.top=Math.max(4,Math.min(this.el.clientHeight-h-4,r.y+14))+'px'
 }
 // The selected node's neighbourhood in a projection: itself
 // plus every point linked to it in either direction. Null
 // when there is nothing to highlight (no selection, or not
 // a projection), which renders everything at full strength.
 highlightSet(){
  if(!this.selected||!this.model?.projection)return null;
  const set=new Set([this.selected]);
  for(const e of this.model.links.values()){
   if(e.source===this.selected)set.add(e.target);
   else if(e.target===this.selected)set.add(e.source);
  }
  return set;
 }
 linkWidthFor(e){
  if(this.hoveredEdge===e.id)return 1.6;
  const s=typeof e.source==='object'?e.source.id:e.source,t=typeof e.target==='object'?e.target.id:e.target;
  if(this.selected&&(s===this.selected||t===this.selected))return 2;
  return e.kind==='displacement'?1.1:.35;
 }
 // Re-apply the 2D selection highlight: update() rebuilds the
 // elements, so the classes are re-derived from the selection
 // after every draw. The 3D highlight lives in the colour and
 // width accessors select() installs, which survive redraws.
 refreshHighlight(){
  if(!this.cy)return;
  const els=this.cy.elements();
  els.removeClass('dimmed highlight-link highlight-node');
  const set=this.highlightSet();
  if(!set)return;
  const node=this.cy.getElementById(this.selected);
  if(!node.length)return;
  const edges=node.connectedEdges(),keep=node.union(edges).union(edges.connectedNodes());
  els.difference(keep.union(keep.parents())).addClass('dimmed');
  edges.addClass('highlight-link');
  edges.connectedNodes().addClass('highlight-node');
 }
 select(id){
  this.clearHover();
  this.selected=id;
  if(this.cy){this.cy.nodes().unselect();if(id)this.cy.getElementById(id).select();this.cy.style().update();this.refreshHighlight()}
  if(this.three){
   const set=this.highlightSet();
   this.three.nodeColor(n=>n.id===id?'#d9c4ff':set&&!set.has(n.id)?dimColor(nodeColor(n)):nodeColor(n));
   this.three.linkColor(e=>{
    const s=typeof e.source==='object'?e.source.id:e.source,t=typeof e.target==='object'?e.target.id:e.target;
    if(id&&(s===id||t===id))return '#ffffff';
    return set?dimColor(edgeColor(e)):edgeColor(e);
   });
   this.three.linkWidth(e=>this.linkWidthFor(e));
  }
 }
 update(model,reset=false,relayout=true){
  this.clearHover();this.model=model;
  const {nodes,links}=layoutData(model,this.settings),{layout,spacing}=this.settings;
  const cluster=layout==='cluster',radial=layout==='radial',interesting=layout==='interesting';
  if(model.projection){
   if(this.three){
    this.three.enableNodeDrag(false).linkDirectionalArrowLength(e=>e.kind==='displacement'?7:0);
    // 3D area treatment: the bundle's declarative API has no
    // per-node opacity (nodeOpacity is one graph-wide value), so
    // a translucent volume per area is not expressible. An area
    // the evaluator sampled (cloud points among the nodes) is
    // drawn as that particle cloud -- small, dimmed spheres
    // spread through the area's region -- and its centroid
    // marker shrinks to a cloud-sized name carrier at the
    // group's mean. An area with no samples keeps the enlarged
    // centroid marker it has always had.
    let data=nodes.map(n=>({...n,...n.initial,fx:n.initial.x,fy:n.initial.y,fz:n.initial.z}));
    if(this.model.genreAreas!==false){
     const clouded=new Set(nodes.filter(n=>n.cloud).map(n=>n.area));
     const markers=areaGroups(nodes).map(([name,members])=>{
      const c={x:0,y:0,z:0};for(const m of members){c.x+=m.initial.x;c.y+=m.initial.y;c.z+=m.initial.z}
      const k=1/members.length,x=c.x*k,y=c.y*k,z=c.z*k;
      return {id:'area:'+name,name,role:'area',areaMarker:true,...(clouded.has(name)?{cloudLabel:true}:{}),x,y,z,fx:x,fy:y,fz:z};
     });
     data=data.concat(markers);
    }
    // A superset of the default nodeVal: area markers get a fixed
    // enlarged volume, cloud samples and their name carriers a
    // small fixed particle volume, every other node the usual
    // size formula -- so leaving this accessor in place for
    // non-projection maps changes nothing there.
    this.three.nodeVal(n=>n.cloud||n.cloudLabel?Math.pow(.45*this.settings.nodeSize,3):n.areaMarker?Math.pow(2.75*this.settings.nodeSize,3):Math.pow(size(n,this.settings)/4,3));
    this.three.graphData({nodes:data,links});
    this.fitPending=reset;
    if(reset)this.fit();
   }else if(this.cy){
    this.layout?.stop();this.layoutWorker?.terminate();this.layoutWorker=null;
    const shown=nodes.filter(n=>!n.cloud);
    const els=shown.map(n=>({data:n,position:n.initial,locked:true}));
    // 2D area treatment: compound parents are the renderer's own
    // region primitive -- a soft shaded box behind the points
    // that belong to the area, synthesised here from the points'
    // affiliations so the map model itself stays point-only.
    // Cloud samples are a 3D treatment and never enter this
    // branch -- neither as points nor as area members.
    if(this.model.genreAreas!==false){
     const parentOf=new Map();
     for(const [name,members] of areaGroups(shown)){
      const pid='area:'+name;
      for(const m of members)parentOf.set(m.id,pid);
      els.push({data:{id:pid,name,isArea:true}});
     }
     for(const e of els)if(parentOf.has(e.data.id))e.data.parent=parentOf.get(e.data.id);
    }
    this.cy.json({elements:els.concat(links.map(e=>({data:e})))});
    this.cy.style().update();this.refreshHighlight();
    if(reset){
     // Fit on the next frame, after a resize: at this point in the
     // update the container may not have its final layout size yet
     // (the results pane is still opening around it), and a fit
     // computed against that size frames the whole projection in a
     // small central patch that no later lifecycle path corrected
     // (measured live: 14% x 10.5% of the canvas, while a manual
     // Fit -- computed after layout -- spread the same points
     // across 47.9% x 88.8%).
     this.cy.resize();
     requestAnimationFrame(()=>{if(this.model===model)this.fit()});
    }
   }
   return;
  }
  if(this.three){
   this.three.enableNodeDrag(true).linkDirectionalArrowLength(0);
   if(!relayout){this.three.nodeThreeObject(n=>labelSprite(n,this.settings));this.three.nodeVal(n=>Math.pow(size(n,this.settings)/4,3));return}
   const previous=reset?new Map():new Map(this.three.graphData().nodes.map(n=>[n.id,n]));
   const data=nodes.map(n=>Object.assign(previous.get(n.id)||{...n.initial},n));
   this.fitPending=reset;
   this.three.graphData({nodes:data,links});
   this.three.nodeThreeObject(n=>labelSprite(n,this.settings));
   this.three.nodeVal(n=>Math.pow(size(n,this.settings)/4,3));
   this.three.d3Force('link').distance(e=>e.distance||spacing).strength(e=>radial?.035:e.strength??.25);
   this.three.d3Force('charge').strength(-spacing*3*this.settings.repulsion);
   this.three.d3Force('collision',forceCollide(n=>size(n,this.settings)+8));
   for(const [axis,force] of [['x',forceX],['y',forceY],['z',forceZ]])this.three.d3Force('cluster-'+axis,(cluster||radial||interesting)?force(n=>n.anchor[axis]).strength(radial?.8:cluster?.12:.035):null);
   this.three.d3ReheatSimulation();
   if(nodes.length===1)this.fit();
  }else if(this.cy){
   if(!relayout){this.cy.style().update();return}
   this.layout?.stop();this.layoutWorker?.terminate();this.layoutWorker=null;this.cy.nodes().stop(true,false);
   const old=reset?new Map():new Map(this.cy.nodes().map(n=>[n.id(),{...n.position()}]));
   const initial=new Map(old),siblings=new Map();
   // Start new artists near their existing parent, rather than at the map center.
   for(const e of model.links.values()){
    const a=initial.has(e.source)?e.source:initial.has(e.target)?e.target:null;
    if(a===null)continue;const b=a===e.source?e.target:e.source;
    if(initial.has(b))continue;
    const i=siblings.get(a)||0,p=initial.get(a),angle=i*2.3999632297,r=spacing*(1+Math.sqrt(i)*.35);
    siblings.set(a,i+1);initial.set(b,{x:p.x+Math.cos(angle)*r,y:p.y+Math.sin(angle)*r});
   }
   for(const n of nodes)if(!initial.has(n.id))initial.set(n.id,n.initial);
   const data=nodes.map(n=>({data:n,position:initial.get(n.id)})).concat(links.map(e=>({data:e})));
   this.cy.json({elements:data});
   this.cy.style().update();this.select(this.selected);
   if(!nodes.length)return;
   const animate=!matchMedia('(prefers-reduced-motion: reduce)').matches;
   if(!radial&&(interesting||nodes.length>200)){
    // Barnes-Hut repulsion off-thread, with soft anchors for existing positions.
    const worker=new Worker('layout-worker.min.js');this.layoutWorker=worker;
    const cy=this.cy;
    if(reset)cy.fit(undefined,35);
    worker.onmessage=({data:positions})=>{
     if(this.layoutWorker!==worker)return;
     worker.terminate();this.layoutWorker=null;
     this.layout=cy.layout({name:'preset',positions,fit:reset,padding:35,animate:animate&&nodes.length<1500,animationDuration:240});this.layout.run();
    };
    worker.onerror=()=>{if(this.layoutWorker===worker){worker.terminate();this.layoutWorker=null;console.warn('Large-map layout unavailable; retaining placed nodes')}};
    worker.postMessage({nodes:nodes.map(n=>{const p=nodes.length<=200?n.initial:initial.get(n.id);return {id:n.id,x:p.x,y:p.y,x0:p.x,y0:p.y,old:old.has(n.id),radius:size(n,this.settings)*1.2,anchor:n.anchor}}),links:links.map(e=>({source:e.source,target:e.target,distance:e.distance,strength:e.strength})),spacing,repulsion:this.settings.repulsion,layout});
    return
   }
   const canonical=new Map(nodes.map(n=>[n.id,n.initial]));
   // Compute targets from canonical coordinates, then animate from the actual current view.
   this.cy.nodes().positions(n=>canonical.get(n.id()));
   // cose attraction is the edge springs (edgeElasticity): it
   // was previously left to the bundled default (32 per edge),
   // so repulsion was the only force this call actually named.
   // Pinned explicitly at twice that -- connected nodes pull
   // together against the named repulsion.
   if(!cluster&&!radial&&nodes.length>1)this.cy.layout({name:'cose',animate:false,randomize:false,fit:false,idealEdgeLength:spacing,nodeRepulsion:spacing*100*this.settings.repulsion,edgeElasticity:64}).run();
   const target=Object.fromEntries(this.cy.nodes().map(n=>[n.id(),{...n.position()}]));
   if(animate&&!reset)this.cy.nodes().positions(n=>old.get(n.id())||target[n.id()]);
   this.layout=this.cy.layout({name:'preset',positions:target,fit:reset,padding:35,animate:animate&&!reset,animationDuration:240});
   this.layout.run();
  }
 }
 fit(){
  if(this.three){this.three.zoomToFit(350,55);return}
  // A projection's Fit is also its recovery path, and a pan/zoom
  // change alone does not recover a discarded canvas: measured
  // live, a manual Fit after a scroll-blank restored ~1/3 of the
  // scene's pixels in a tight central patch -- the compound area
  // parents that frame the picture did not come back. Resize
  // first (resetting the canvas layers is the full redraw), then
  // fit frames the whole scene.
  if(this.cy&&this.model?.projection)this.cy.resize();
  this.cy?.fit(undefined,35);
 }
 focus(id){
  if(this.three){
   const n=this.three.graphData().nodes.find(n=>n.id===id);
   if(!n||![n.x,n.y,n.z].every(Number.isFinite))return;
   const camera=this.three.cameraPosition(),dx=camera.x-n.x,dy=camera.y-n.y,dz=camera.z-n.z,dist=Math.hypot(dx,dy,dz)||1;
   this.three.cameraPosition({x:n.x+dx/dist*110,y:n.y+dy/dist*110,z:n.z+dz/dist*110},{x:n.x,y:n.y,z:n.z},400);
  }else if(this.cy){const n=this.cy.getElementById(id);if(n.length)this.cy.animate({center:{eles:n},zoom:1.5},{duration:300})}
 }
}
class AtlasMap {
 nodes=new Map();links=new Map();
 clear(){this.nodes.clear();this.links.clear();this.projection=false}
 addNode(n){this.nodes.set(n.id,{...this.nodes.get(n.id),...n})}
 addLink(e){this.links.set(e.id,{...e})}
 addConnection(from,s){this.addNode(s.to);this.addLink({id:'link:'+JSON.stringify([...([from,s.to.id].sort()),s.kind]),source:from,target:s.to.id,kind:s.kind,title:s.title,url:s.source,performer:s.performer,producer:s.producer,original:s.original,description:s.description})}
}
