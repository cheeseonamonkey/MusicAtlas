/* The projection's single export: one button, one zip. The
   zip carries the scene as data (scene.json), as a
   self-contained interactive 3D page (interactive-3d.html), as
   interchange 3D models (model.glb, model.obj), as the 2D SVG
   (view-2d.svg, built by export-svg.js), as a PNG screenshot of
   the 3D view as it stands (screenshot-3d.png), and a small
   metadata.json (the expression as its title, the snapshot, and
   the camera the user was looking through -- the position the
   standalone page opens at). Everything is generated in the
   browser from the renderer's own model; the only fetches are
   the renderer's bundle (HTML export), the vendored three.js
   modules (GLB export) and the vendored fflate zip library, each
   only on the click that needs it.
 *
 * THE SCENE SCHEMA ("musicatlas-scene", version 1) -- scene.json
 * is the canonical form; the other formats are renderings of the
 * same object. It is built to be consumed offline (the paper
 * pipeline feeds it to Asymptote for PRC figures), so it is
 * self-describing and stable: fields are only added, never
 * renamed or removed, within a version.
 *
 *   format:     the string "musicatlas-scene"
 *   version:    1
 *   exportedAt: ISO timestamp of the export
 *   expression: the arithmetic expression that produced the view
 *               ("" for non-arithmetic maps)
 *   snapshot:   the snapshot id the view was computed against
 *               (null when unknown)
 *   projection: true when the view is an arithmetic embedding
 *               projection (points carry evaluator coordinates)
 *   view:       the site's display settings the scene was laid
 *               out under {nodeSize, labelSize, labels}
 *   coordinates: which space each point array lives in:
 *     position: "evaluator" -- the local PCA coordinates the
 *               evaluator assigned the point (graph.js
 *               projectPoints); the geometry of the space itself.
 *               For non-projection maps this falls back to the
 *               layout coordinates and the header says so.
 *     layout:   "site layout" -- the coordinates the site's own
 *               renderers place the point at (viewer.js
 *               layoutData: robust-extent normalisation of the
 *               evaluator coordinates for projections). The HTML
 *               and model exports render in this space, so they
 *               frame exactly like the site.
 *   points: [{
 *     id, label, kind ("artist" default; also "genre", "word",
 *     "set", "area" for synthesised area centroid markers),
 *     role ("origin" | "target" | "concept" | "result" |
 *     "neighbor" | "area" | "cloud" | null), type (atlas entity type,
 *     e.g. "Person"/"Group", when the point is one),
 *     color (CSS colour the site renders the point in),
 *     size (the site's node size unit for the point), val (the
 *     3D renderer's node volume), radius (= cube root of val,
 *     the sphere radius in layout units), textHeight (the
 *     label sprite height the site uses), labelled (whether the
 *     site's label budget shows this point's label),
 *     position: [x,y,z] evaluator coordinates,
 *     layout:   [x,y,z] site layout coordinates,
 *     optional, only when the point carries them: member (true
 *     for members of the base group), root, virtual, score,
 *     area + areaScore (genre area affiliation), spreadDeg
 *     (a set operand's member spread around its centroid, in
 *     degrees), exploratory
 *   }]
 *   links: [{id, source, target (point ids), kind (relationship
 *     kind, or "displacement" for the computed move), color}]
 *   areas: [{name, color, members: [point ids], centroid:
 *     {position: [x,y,z], layout: [x,y,z]}, samples: [point ids]
 *     (only when the area was sampled)}] -- the genre areas at
 *     least two displayed points belong to, plus any area the
 *     evaluator sampled into a particle cloud (such an area may
 *     have no members; its samples are points with role "cloud"
 *     and cloud: true, spread through the area's region); each
 *     also appears in points as a marker point with kind "area"
 *     (cloudLabel: true, and particle-sized, when it only names
 *     a cloud).
 */
(()=>{
 const zipBtn=document.getElementById('export-zip');
 if(!zipBtn)return;
 const jsonBtn=document.getElementById('export');
 const sync=()=>{zipBtn.disabled=!jsonBtn||jsonBtn.disabled};
 if(jsonBtn)new MutationObserver(sync).observe(jsonBtn,{attributes:true,attributeFilter:['disabled']});
 sync();
 const round=v=>Math.round(v*10000)/10000;
 const vec=a=>[round(a[0]||0),round(a[1]||0),round(a[2]||0)];
 function sceneData(){
  const s=viewer.settings;
  const {nodes,links}=layoutData(model,s);
  const raw=new Map([...model.nodes.values()].map(n=>[n.id,n]));
  const points=nodes.map(n=>{
   const p={id:n.id,label:n.name,kind:n.kind||(n.areaMarker?'area':'artist'),role:n.role||null,type:n.type||null,
    color:nodeColor(n),size:round(size(n,s)),val:round(Math.pow(size(n,s)/4,3)),
    textHeight:round(s.labelSize*Math.min(11,Math.max(6,size(n,s)))),labelled:n.labelled!==false,
    position:vec(Array.isArray(raw.get(n.id)?.position)?raw.get(n.id).position:[n.initial.x,n.initial.y,n.initial.z]),
    layout:vec([n.initial.x,n.initial.y,n.initial.z])};
   p.radius=round(Math.cbrt(p.val));
   if(n.cloud){p.cloud=true;p.labelled=false;p.size=round(1.8*s.nodeSize);p.val=round(Math.pow(.45*s.nodeSize,3));p.radius=round(Math.cbrt(p.val))}
   if(n.member)p.member=true;
   if(n.root)p.root=true;
   if(n.virtual)p.virtual=true;
   if(typeof n.score==='number')p.score=n.score;
   if(n.area){p.area=n.area;if(typeof n.areaScore==='number')p.areaScore=n.areaScore}
   if(typeof n.spread==='number')p.spreadDeg=n.spread;
   if(n.exploratory)p.exploratory=true;
   return p;
  });
  // Area centroid markers, synthesised exactly as the 3D
  // renderer synthesises them (mean of member points), in both
  // coordinate spaces, plus the areas summary.
  const areas=[];
  if(model.genreAreas!==false){
   const meanOf=(list,key)=>{const c=[0,0,0];for(const m of list){const v=key==='layout'?[m.initial.x,m.initial.y,m.initial.z]:(Array.isArray(raw.get(m.id)?.position)?raw.get(m.id).position:[m.initial.x,m.initial.y,m.initial.z]);c[0]+=v[0];c[1]+=v[1];c[2]+=v[2]}return vec(c.map(v=>v/list.length))};
   const cloudByArea=new Map();
   for(const n of nodes)if(n.cloud){if(!cloudByArea.has(n.area))cloudByArea.set(n.area,[]);cloudByArea.get(n.area).push(n)}
   const marker=(name,centroid,color,cloudLabel)=>{
    const unit=cloudLabel?.45:2.75,val=Math.pow(unit*s.nodeSize,3);
    points.push({id:'area:'+name,label:name,kind:'area',role:'area',type:null,color,size:round(unit*s.nodeSize),val:round(val),radius:round(Math.cbrt(val)),textHeight:round(s.labelSize*Math.min(11,Math.max(6,4*s.nodeSize))),labelled:true,position:centroid.position,layout:centroid.layout,areaMarker:true,...(cloudLabel?{cloudLabel:true}:{})});
   };
   const seenAreas=new Set();
   for(const [name,members] of areaGroups(nodes.filter(n=>!n.cloud))){
    const centroid={position:meanOf(members,'position'),layout:meanOf(members,'layout')},color=areaColor(name);
    const samples=(cloudByArea.get(name)||[]).map(n=>n.id);
    areas.push({name,color,members:members.map(m=>m.id),centroid,...(samples.length?{samples}:{})});
    seenAreas.add(name);
    marker(name,centroid,color,samples.length>0);
   }
   // An area that exists in the view only as its cloud (no two
   // displayed points affiliated with it) still gets its entry:
   // the samples, and their mean as the centroid.
   for(const [name,samples] of cloudByArea){
    if(seenAreas.has(name))continue;
    const centroid={position:meanOf(samples,'position'),layout:meanOf(samples,'layout')},color=areaColor(name);
    areas.push({name,color,members:[],centroid,samples:samples.map(n=>n.id)});
    marker(name,centroid,color,true);
   }
  }
  const input=document.getElementById('arith-input'),arith=document.getElementById('arithmetic');
  return {
   format:'musicatlas-scene',version:1,exportedAt:new Date().toISOString(),
   expression:arith&&!arith.hidden&&input?input.value.trim():'',
   snapshot:typeof arithSnapshotID!=='undefined'?arithSnapshotID:null,
   projection:!!model.projection,
   view:{nodeSize:s.nodeSize,labelSize:s.labelSize,labels:!!s.labels},
   coordinates:{position:model.projection?'evaluator':'layout',layout:'site layout'},
   counts:{points:points.length,links:links.length,areas:areas.length},
   points,
   links:links.map(e=>({id:e.id,source:e.source,target:e.target,kind:e.kind,color:edgeColor(e)})),
   areas
  };
 }
 function download(name,blob){
  const u=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);
 }
 const escHtml=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
 // CSS colour (#rgb, #rrggbb, hsl(...)) to [r,g,b] in 0..1, for
 // the formats that carry numeric colours (OBJ vertex colours).
 function cssRgb(color){
  const c=String(color||'').trim();
  if(c.startsWith('#')){const h=c.slice(1),v=h.length===3?h.split('').map(x=>x+x).join(''):h;return [0,2,4].map(i=>parseInt(v.slice(i,i+2),16)/255)}
  const m=/hsl\(\s*([\d.]+)[,\s]+([\d.]+)%[,\s]+([\d.]+)%/.exec(c);
  if(m){const h=(+m[1])%360,s=+m[2]/100,l=+m[3]/100,ch=(1-Math.abs(2*l-1))*s,x=ch*(1-Math.abs((h/60)%2-1)),mm=l-ch/2,rgb=h<60?[ch,x,0]:h<120?[x,ch,0]:h<180?[0,ch,x]:h<240?[0,x,ch]:h<300?[x,0,ch]:[ch,0,x];return rgb.map(v=>v+mm)}
  return [1,1,1];
 }
 // The camera the user is looking through, when the 3D view is
 // the standing one: position and look-at target, in layout
 // coordinates. This is the zip's saved initial position --
 // metadata.json carries it and the standalone page opens at
 // it. Null when the 3D view is not standing (the user is in
 // 2D), where the standalone page falls back to its fitted
 // framing, as it always has.
 function currentCamera(){
  const g=viewer.three;
  if(!g||viewer.current!=='3D')return null;
  try{
   const p=g.cameraPosition(),t=g.controls&&g.controls()&&g.controls().target;
   if(!p||![p.x,p.y,p.z].every(Number.isFinite))return null;
   return {position:vec([p.x,p.y,p.z]),target:t&&[t.x,t.y,t.z].every(Number.isFinite)?vec([t.x,t.y,t.z]):[0,0,0]};
  }catch(e){return null}
 }
 // The standalone page's node/link shape, from a scene: fixed
 // at the layout coordinates, exactly the mapping the page's
 // own baked-in script performs. The offscreen screenshot
 // render below shares it so the two never drift.
 function standaloneData(scene){
  const entered=p=>!!p.root||['origin','result','placed','target','concept'].includes(p.role);
  const nodes=scene.points.map(p=>({id:p.id,name:p.label,val:p.val,color:p.color,textHeight:p.textHeight,labelled:scene.view.labels&&p.labelled,role:p.role,root:!!p.root,entered:entered(p),x:p.layout[0],y:p.layout[1],z:p.layout[2],fx:p.layout[0],fy:p.layout[1],fz:p.layout[2]}));
  const links=scene.links.map(l=>({source:l.source,target:l.target,color:l.color,kind:l.kind}));
  return {nodes,links};
 }
 // Screenshot of the standing 3D view, exactly as it stands:
 // force one fresh render of the live scene and read the
 // drawing buffer back in the same task, before the browser
 // composites and clears it. The standing renderer is built
 // without preserveDrawingBuffer and keeps paying nothing for
 // this -- the render is a frame it would draw anyway.
 function captureLive(){
  const g=viewer.three,r=g&&g.renderer&&g.renderer();
  if(!r)return Promise.resolve(null);
  try{
   r.render(g.scene(),g.camera());
   return new Promise(res=>{try{r.domElement.toBlob(b=>res(b),'image/png')}catch(e){res(null)}});
  }catch(e){return Promise.resolve(null)}
 }
 let bundleScript=null;
 function ensureBundle(){
  if(typeof ForceGraph3D!=='undefined')return Promise.resolve();
  bundleScript??=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='force-graph-3d.min.js';s.onload=resolve;s.onerror=()=>{bundleScript=null;reject(Error('3D renderer unavailable'))};document.head.append(s)});
  return bundleScript;
 }
 // The 3D view is not standing (the user is in 2D): render the
 // scene in a throwaway offscreen viewer at the map's own size,
 // framed the way the standalone page frames it, so the zip
 // still carries a true 3D screenshot of this scene.
 async function captureRendered(scene){
  try{
   await ensureBundle();
   const w=viewer.el.clientWidth||960,h=viewer.el.clientHeight||720;
   const el=document.createElement('div');
   el.style.cssText='position:fixed;left:-100000px;top:0;width:'+w+'px;height:'+h+'px';
   document.body.append(el);
   let graph=null;
   try{
    const {nodes,links}=standaloneData(scene);
    graph=new ForceGraph3D(el,{controlType:'orbit',rendererConfig:{antialias:true}})
     .backgroundColor('#181818').showNavInfo(false).nodeId('id').nodeLabel(n=>safeLabel(n.name))
     .nodeColor(n=>n.color).nodeVal(n=>n.val).nodeResolution(8).nodeOpacity(1).nodeThreeObjectExtend(true)
     .nodeThreeObject(n=>{const t=new SpriteText(n.labelled?n.name:'');t.color='#fff';t.backgroundColor='#181818';t.padding=1;t.fontWeight='600';t.textHeight=n.textHeight;t.strokeWidth=.25;t.strokeColor='#181818';t.material.opacity=1;t.material.alphaTest=.05;t.material.depthTest=false;t.material.depthWrite=false;t.material.transparent=true;t.renderOrder=n.entered?101:100;return t})
     .linkColor(l=>l.color).linkOpacity(.92).linkWidth(l=>l.kind==='displacement'?1.1:.35)
     .linkDirectionalArrowLength(l=>l.kind==='displacement'?7:0)
     .enableNodeDrag(false).cooldownTicks(0).warmupTicks(0)
     .width(w).height(h)
     .graphData({nodes,links});
    graph.zoomToFit(400,60);
    await new Promise(r=>setTimeout(r,1000));
    const r0=graph.renderer();r0.render(graph.scene(),graph.camera());
    return await new Promise(res=>{try{r0.domElement.toBlob(b=>res(b),'image/png')}catch(e){res(null)}});
   }finally{
    try{graph&&graph._destructor()}catch(e){}
    el.remove();
   }
  }catch(e){return null}
 }
 // --- Interactive HTML -------------------------------------------------
 // The standalone page is the site's own 3D renderer (the shipped
 // force-graph-3d bundle, fetched once on the click) with the
 // scene baked in: no network, no external references, opens from
 // a file:// download. Positions are fixed at the layout
 // coordinates, so it frames exactly like the site's 3D view --
 // at the export's saved camera when the zip carried one, else
 // at its fitted framing.
 let bundleText=null;
 async function buildHTML(scene,camera){
  if(!bundleText){const r=await fetch('force-graph-3d.min.js');if(!r.ok)throw Error('renderer bundle unavailable');bundleText=(await r.text()).replace(/<\/script/gi,'<\\/script')}
  const data=JSON.stringify(scene).replace(/</g,'\\u003c');
  const title='MusicAtlas'+(scene.expression?' — '+scene.expression:'');
  const viewerScript=`const SCENE=${data};
const CAMERA=${camera?JSON.stringify(camera):'null'};
const byId=new Map(SCENE.points.map(p=>[p.id,p]));
const entered=p=>!!p.root||['origin','result','placed','target','concept'].includes(p.role);
const safeLabel=value=>{const el=document.createElement('span');el.textContent=value;return el};
const nodes=SCENE.points.map(p=>({id:p.id,name:p.label,val:p.val,color:p.color,textHeight:p.textHeight,labelled:SCENE.view.labels&&p.labelled,role:p.role,root:!!p.root,x:p.layout[0],y:p.layout[1],z:p.layout[2],fx:p.layout[0],fy:p.layout[1],fz:p.layout[2]}));
const links=SCENE.links.map(l=>({source:l.source,target:l.target,color:l.color,kind:l.kind}));
// The renderer component only initialises when constructed
// with new (the site's own construction, in viewer.js): a
// plain call swallows the element as its config object, init
// never runs, and every chained setter just stores state --
// the page then sits on a uniformly dark canvas forever, with
// no error anywhere. That is exactly how the first version of
// this export failed when opened as a local file. Construct
// it the site's way, size it explicitly, and if the view
// still cannot start, say so on the page instead of leaving
// a silent black rectangle.
let graph=null;
try{
 graph=new ForceGraph3D(document.getElementById('scene'),{controlType:'orbit',rendererConfig:{antialias:true}})
 .backgroundColor('#181818').showNavInfo(false).nodeId('id').nodeLabel(n=>safeLabel(n.name))
 .nodeColor(n=>n.color).nodeVal(n=>n.val).nodeResolution(8).nodeOpacity(1).nodeThreeObjectExtend(true)
 .nodeThreeObject(n=>{const t=new SpriteText(n.labelled?n.name:'');t.color='#fff';t.backgroundColor='#181818';t.padding=1;t.fontWeight='600';t.textHeight=n.textHeight;t.strokeWidth=.25;t.strokeColor='#181818';t.material.opacity=1;t.material.alphaTest=.05;t.material.depthTest=false;t.material.depthWrite=false;t.material.transparent=true;t.renderOrder=entered(n)?101:100;return t})
 .linkColor(l=>l.color).linkOpacity(.92).linkWidth(l=>l.kind==='displacement'?1.1:.35)
 .linkDirectionalArrowLength(l=>l.kind==='displacement'?7:0)
 .enableNodeDrag(false).cooldownTicks(0).warmupTicks(0)
 .width(innerWidth).height(innerHeight)
 .graphData({nodes,links});
 addEventListener('resize',()=>graph.width(innerWidth).height(innerHeight));
 // Open where the user was looking when they exported, when
 // the export saved that camera; otherwise fit the scene.
 if(CAMERA)setTimeout(()=>{try{graph.cameraPosition({x:CAMERA.position[0],y:CAMERA.position[1],z:CAMERA.position[2]},{x:CAMERA.target[0],y:CAMERA.target[1],z:CAMERA.target[2]},0)}catch(e){graph.zoomToFit(500,60)}},300);
 else setTimeout(()=>graph.zoomToFit(500,60),300);
}catch(e){
 document.querySelector('header p').textContent='The interactive 3D view could not start in this browser ('+(e&&e.message||e)+'). The scene data is embedded in this file; try a browser with WebGL enabled.';
}
setTimeout(()=>{if(graph&&!document.querySelector('#scene canvas'))document.querySelector('header p').textContent='The interactive 3D view did not start in this browser. The scene data is embedded in this file; try a browser with WebGL enabled.'},2500);`;
  const html='<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>'+escHtml(title)+'</title>\n<style>html,body{margin:0;height:100%;background:#181818;color:#eee;font-family:system-ui,sans-serif;overflow:hidden}#scene{position:fixed;inset:0}header{position:fixed;top:0;left:0;right:0;padding:10px 14px;pointer-events:none;z-index:1}h1{font-size:15px;margin:0 0 2px;font-weight:600}p{margin:0;font-size:12px;opacity:.65}</style>\n</head>\n<body>\n<header><h1>'+escHtml(scene.expression||'MusicAtlas map')+'</h1><p>MusicAtlas interactive 3D projection &middot; '+scene.counts.points+' points &middot; '+scene.counts.links+' links &middot; drag to rotate &middot; scroll to zoom &middot; right-drag to pan</p></header>\n<div id="scene"></div>\n<script>'+bundleText+'</'+'script>\n<script>'+viewerScript+'</'+'script>\n</body>\n</html>';
  return html;
 }
 // --- GLB ---------------------------------------------------------------
 // A fresh three.js scene built from the scene data and written
 // by the vendored GLTFExporter (three r170, MIT -- see
 // three.LICENSE; the modules sit beside the page and are
 // imported only on this click). The site's renderer bundle does
 // not expose its three instance, so the exporter never touches
 // it: points become small sphere meshes at their layout
 // positions with the scene's colours (area markers translucent),
 // links one vertex-coloured line-segments object, and each
 // point's label, role and kind ride on its glTF node (name plus
 // extras from userData).
 let glbModules=null;
 async function buildGLB(scene){
  if(!glbModules){const THREE=await import('./three.module.min.js');const {GLTFExporter}=await import('./GLTFExporter.js');glbModules={THREE,GLTFExporter}}
  const {THREE,GLTFExporter}=glbModules;
  const root=new THREE.Scene();root.name='MusicAtlas scene';
  const geo=new THREE.SphereGeometry(1,18,12),byPoint=new Map(scene.points.map(p=>[p.id,p]));
  for(const p of scene.points){
   const mat=new THREE.MeshBasicMaterial({color:p.color});
   if(p.kind==='area'){mat.transparent=true;mat.opacity=.3}
   const m=new THREE.Mesh(geo,mat);
   m.name=p.label;m.position.set(p.layout[0],p.layout[1],p.layout[2]);m.scale.setScalar(Math.max(.001,p.radius));
   m.userData={id:p.id,role:p.role,kind:p.kind};
   root.add(m);
  }
  const pos=[],col=[],c=new THREE.Color();
  for(const l of scene.links){const a=byPoint.get(l.source),b=byPoint.get(l.target);if(!a||!b)continue;pos.push(...a.layout,...b.layout);c.set(l.color);col.push(c.r,c.g,c.b,c.r,c.g,c.b)}
  if(pos.length){
   const lg=new THREE.BufferGeometry();
   lg.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
   lg.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
   const lines=new THREE.LineSegments(lg,new THREE.LineBasicMaterial({vertexColors:true}));lines.name='Links';root.add(lines);
  }
  return new GLTFExporter().parseAsync(root,{binary:true});
 }
 // --- OBJ ---------------------------------------------------------------
 // Plain-text Wavefront OBJ written straight from the scene data
 // -- no dependency. Encoding choices, kept deliberately simple
 // and faithful: one file, no .mtl -- colours ride on the
 // vertices via the common "v x y z r g b" vertex-colour
 // extension (MeshLab, Blender and most DCC tools read it), each
 // point is a small octahedron (six outer vertices around a
 // centre vertex, eight faces) so it reads as geometry
 // everywhere, each point is named with an "o" line carrying its
 // label (role and kind ride in the comment above it), and links
 // are "l" line elements between centre vertices. Coordinates
 // are the scene's layout space, so the model frames like the
 // site.
 function buildOBJ(scene){
  const out=[];
  const f=v=>Math.round(v*10000)/10000;
  out.push('# MusicAtlas scene'+(scene.expression?' — '+scene.expression:''));
  out.push('# Exported '+scene.exportedAt+' · snapshot '+(scene.snapshot||'unknown')+' · '+scene.counts.points+' points · '+scene.counts.links+' links');
  out.push('# Vertex colours use the v x y z r g b extension (no .mtl); each point is an octahedron around its centre vertex.');
  let v=0;const centres=new Map();
  for(const p of scene.points){
   const [r,g,b]=cssRgb(p.color),rad=Math.max(.001,p.radius),[x,y,z]=p.layout;
   out.push('# '+p.id+' · role '+(p.role||'—')+' · kind '+p.kind+(typeof p.spreadDeg==='number'?' · spread '+p.spreadDeg+'°':''));
   out.push('o '+String(p.label).replace(/[\r\n]+/g,' '));
   const verts=[[x,y,z],[x+rad,y,z],[x-rad,y,z],[x,y+rad,z],[x,y-rad,z],[x,y,z+rad],[x,y,z-rad]];
   const idx=verts.map(([vx,vy,vz])=>{out.push('v '+f(vx)+' '+f(vy)+' '+f(vz)+' '+f(r)+' '+f(g)+' '+f(b));return ++v});
   const [c0,px,nx,py,ny,pz,nz]=idx;
   for(const [a,b2,c2] of [[px,py,pz],[py,nx,pz],[nx,ny,pz],[ny,px,pz],[py,px,nz],[nx,py,nz],[ny,nx,nz],[px,ny,nz]])out.push('f '+a+' '+b2+' '+c2);
   centres.set(p.id,c0);
  }
  out.push('g links');
  for(const l of scene.links){const a=centres.get(l.source),b=centres.get(l.target);if(a&&b)out.push('l '+a+' '+b)}
  return out.join('\n')+'\n';
 }
 // --- The zip -------------------------------------------------------------
 // fflate (MIT, vendored beside the page -- see fflate.LICENSE)
 // is loaded only on this click, like the GLB modules: the page
 // itself never pays for the export machinery.
 let zipLib=null;
 function loadZipLib(){
  if(zipLib)return zipLib;
  zipLib=new Promise((resolve,reject)=>{
   if(window.fflate)return resolve(window.fflate);
   const s=document.createElement('script');s.src='fflate.min.js';
   s.onload=()=>window.fflate?resolve(window.fflate):reject(Error('zip library unavailable'));
   s.onerror=()=>{zipLib=null;reject(Error('zip library unavailable'))};
   document.head.append(s);
  });
  return zipLib;
 }
 const slug=expr=>{
  const s=String(expr||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,60).replace(/-+$/,'');
  return s||'musicatlas-export';
 };
 async function exportZip(){
  const scene=sceneData();
  const camera=currentCamera();
  // Capture the screenshot first, while the view is exactly as
  // the user left it; the builders below do not touch the view.
  const shotP=camera?captureLive():captureRendered(scene);
  const [html,glb,shot,ff]=await Promise.all([buildHTML(scene,camera),buildGLB(scene),shotP,loadZipLib()]);
  if(!shot)throw Error('3D screenshot unavailable');
  const svg=window.MABuildSVG?window.MABuildSVG():null;
  if(!svg)throw Error('2D SVG unavailable');
  const metadata={
   format:'musicatlas-export',version:1,
   title:scene.expression,
   expression:scene.expression,
   snapshot:scene.snapshot,
   exportedAt:scene.exportedAt,
   initialCamera:camera,
   view:scene.view,
   counts:scene.counts
  };
  const u8=ff.strToU8;
  const zipped=ff.zipSync({
   'scene.json':u8(JSON.stringify(scene,null,2)),
   'interactive-3d.html':u8(html),
   'model.glb':new Uint8Array(glb),
   'model.obj':u8(buildOBJ(scene)),
   'view-2d.svg':u8(svg.svg),
   'screenshot-3d.png':[new Uint8Array(await shot.arrayBuffer()),{level:0}],
   'metadata.json':u8(JSON.stringify(metadata,null,2))
  },{level:6});
  download(slug(scene.expression)+'.zip',new Blob([zipped],{type:'application/zip'}));
 }
 zipBtn.addEventListener('click',()=>{try{const r=exportZip();if(r&&r.catch)r.catch(e=>console.warn('Scene export failed',e))}catch(e){console.warn('Scene export failed',e)}});
})();
