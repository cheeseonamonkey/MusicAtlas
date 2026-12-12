/* Scene exports for the current map view, beside the graph JSON
   and SVG exports: the projection scene as data (JSON), as a
   self-contained interactive 3D page (HTML), and as interchange
   3D models (GLB, OBJ). Everything is generated in the browser
   from the renderer's own model -- nothing is fetched but the
   renderer's bundle (HTML export) and the vendored three.js
   modules (GLB export), and those only on the click that needs
   them.
 *
 * THE SCENE SCHEMA ("musicatlas-scene", version 1) -- the JSON
 * export is the canonical form; the other formats are renderings
 * of the same object. It is built to be consumed offline (the
 * paper pipeline feeds it to Asymptote for PRC figures), so it
 * is self-describing and stable: fields are only added, never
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
 *     "neighbor" | "area" | null), type (atlas entity type,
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
 *     {position: [x,y,z], layout: [x,y,z]}}] -- the genre areas
 *     at least two displayed points belong to; each also appears
 *     in points as a marker point with kind "area".
 */
(()=>{
 const btns=['export-scene','export-3d-html','export-glb','export-obj'].map(id=>document.getElementById(id)).filter(Boolean);
 if(!btns.length)return;
 const jsonBtn=document.getElementById('export');
 const sync=()=>{const off=!jsonBtn||jsonBtn.disabled;for(const b of btns)b.disabled=off};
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
  if(model.genreAreas!==false)for(const [name,members] of areaGroups(nodes)){
   const mean=key=>{const c=[0,0,0];for(const m of members){const v=key==='layout'?[m.initial.x,m.initial.y,m.initial.z]:(Array.isArray(raw.get(m.id)?.position)?raw.get(m.id).position:[m.initial.x,m.initial.y,m.initial.z]);c[0]+=v[0];c[1]+=v[1];c[2]+=v[2]}return vec(c.map(v=>v/members.length))};
   const centroid={position:mean('position'),layout:mean('layout')},color=areaColor(name);
   areas.push({name,color,members:members.map(m=>m.id),centroid});
   const val=Math.pow(2.75*s.nodeSize,3);
   points.push({id:'area:'+name,label:name,kind:'area',role:'area',type:null,color,size:round(2.75*s.nodeSize),val:round(val),radius:round(Math.cbrt(val)),textHeight:round(s.labelSize*Math.min(11,Math.max(6,4*s.nodeSize))),labelled:true,position:centroid.position,layout:centroid.layout,areaMarker:true});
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
  if(m){const h=+m[1]/360,s=+m[2]/100,l=+m[3]/100,k=n=>(n+h)%1,f=n=>l-s*Math.min(l,1-l)*Math.max(-1,Math.min(k(n+1/3)*6-3,k(n)*6-5,k(n-1/3)*6-1));return [f(0),f(1/3),f(2/3)]}
  return [1,1,1];
 }
 const byId=(id,fn)=>{const b=document.getElementById(id);if(b)b.addEventListener('click',()=>{try{const r=fn();if(r&&r.catch)r.catch(e=>console.warn('Scene export failed',e))}catch(e){console.warn('Scene export failed',e)}})};
 byId('export-scene',()=>{
  download('musicatlas-scene.json',new Blob([JSON.stringify(sceneData(),null,2)],{type:'application/json'}));
 });
 // --- Interactive HTML -------------------------------------------------
 // The standalone page is the site's own 3D renderer (the shipped
 // force-graph-3d bundle, fetched once on the click) with the
 // scene baked in: no network, no external references, opens from
 // a file:// download. Positions are fixed at the layout
 // coordinates, so it frames exactly like the site's 3D view.
 let bundleText=null;
 async function exportHTML(){
  if(!bundleText){const r=await fetch('force-graph-3d.min.js');if(!r.ok)throw Error('renderer bundle unavailable');bundleText=(await r.text()).replace(/<\/script/gi,'<\\/script')}
  const scene=sceneData();
  const data=JSON.stringify(scene).replace(/</g,'\\u003c');
  const title='MusicAtlas'+(scene.expression?' — '+scene.expression:'');
  const viewerScript=`const SCENE=${data};
const byId=new Map(SCENE.points.map(p=>[p.id,p]));
const entered=p=>!!p.root||['origin','result','placed','target','concept'].includes(p.role);
const safeLabel=value=>{const el=document.createElement('span');el.textContent=value;return el};
const nodes=SCENE.points.map(p=>({id:p.id,name:p.label,val:p.val,color:p.color,textHeight:p.textHeight,labelled:SCENE.view.labels&&p.labelled,role:p.role,root:!!p.root,x:p.layout[0],y:p.layout[1],z:p.layout[2],fx:p.layout[0],fy:p.layout[1],fz:p.layout[2]}));
const links=SCENE.links.map(l=>({source:l.source,target:l.target,color:l.color,kind:l.kind}));
const graph=ForceGraph3D(document.getElementById('scene'),{controlType:'orbit',rendererConfig:{antialias:true}})
 .backgroundColor('#181818').showNavInfo(false).nodeId('id').nodeLabel(n=>safeLabel(n.name))
 .nodeColor(n=>n.color).nodeVal(n=>n.val).nodeResolution(8).nodeOpacity(1).nodeThreeObjectExtend(true)
 .nodeThreeObject(n=>{const t=new SpriteText(n.labelled?n.name:'');t.color='#fff';t.backgroundColor='#181818';t.padding=1;t.fontWeight='600';t.textHeight=n.textHeight;t.strokeWidth=.25;t.strokeColor='#181818';t.material.opacity=1;t.material.alphaTest=.05;t.material.depthTest=false;t.material.depthWrite=false;t.material.transparent=true;t.renderOrder=entered(n)?101:100;return t})
 .linkColor(l=>l.color).linkOpacity(.92).linkWidth(l=>l.kind==='displacement'?1.1:.35)
 .linkDirectionalArrowLength(l=>l.kind==='displacement'?7:0)
 .enableNodeDrag(false).cooldownTicks(0).warmupTicks(0)
 .graphData({nodes,links});
addEventListener('resize',()=>graph.width(innerWidth).height(innerHeight));
setTimeout(()=>graph.zoomToFit(500,60),300);`;
  const html='<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>'+escHtml(title)+'</title>\n<style>html,body{margin:0;height:100%;background:#181818;color:#eee;font-family:system-ui,sans-serif;overflow:hidden}#scene{position:fixed;inset:0}header{position:fixed;top:0;left:0;right:0;padding:10px 14px;pointer-events:none;z-index:1}h1{font-size:15px;margin:0 0 2px;font-weight:600}p{margin:0;font-size:12px;opacity:.65}</style>\n</head>\n<body>\n<header><h1>'+escHtml(scene.expression||'MusicAtlas map')+'</h1><p>MusicAtlas interactive 3D projection &middot; '+scene.counts.points+' points &middot; '+scene.counts.links+' links &middot; drag to rotate &middot; scroll to zoom &middot; right-drag to pan</p></header>\n<div id="scene"></div>\n<script>'+bundleText+'</'+'script>\n<script>'+viewerScript+'</'+'script>\n</body>\n</html>';
  download('musicatlas-scene.html',new Blob([html],{type:'text/html'}));
 }
 byId('export-3d-html',exportHTML);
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
 async function exportGLB(){
  if(!glbModules){const THREE=await import('./three.module.min.js');const {GLTFExporter}=await import('./GLTFExporter.js');glbModules={THREE,GLTFExporter}}
  const {THREE,GLTFExporter}=glbModules,scene=sceneData();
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
  const buf=await new GLTFExporter().parseAsync(root,{binary:true});
  download('musicatlas-scene.glb',new Blob([buf],{type:'model/gltf-binary'}));
 }
 byId('export-glb',exportGLB);
})();
