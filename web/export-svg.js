/* Export SVG: redraws the current map view as one standalone vector
   file. The 2D view is a Cytoscape canvas, so nothing on screen is a
   DOM node to serialise -- the scene is rebuilt from the renderer's
   own state instead: rendered positions (pan/zoom already applied),
   computed styles and the labels the style rules currently show.
   The 3D view is WebGL; it is exported as a flat x/y projection of
   the same scene state, with the same colours, sizes and labels,
   and says so in its metadata. Fonts are referenced by the page's
   computed family name, not embedded, so the file stays small. */
(()=>{
 const btn=document.getElementById('export-svg');if(!btn)return;
 const jsonBtn=document.getElementById('export');
 const sync=()=>{btn.disabled=!jsonBtn||jsonBtn.disabled};
 if(jsonBtn)new MutationObserver(sync).observe(jsonBtn,{attributes:true,attributeFilter:['disabled']});
 sync();
 const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
 const num=v=>Math.round(v*100)/100;
 const context=()=>{
  const bits=[];
  const arith=document.getElementById('arithmetic'),input=document.getElementById('arith-input');
  if(arith&&!arith.hidden&&input&&input.value.trim())bits.push(input.value.trim());
  else{
   const from=document.getElementById('from')?.value.trim(),to=document.getElementById('to')?.value.trim();
   if(from)bits.push(to?from+' → '+to:from);
  }
  const modeBtn=document.querySelector('nav button[aria-pressed="true"]');
  if(modeBtn)bits.push(modeBtn.textContent.trim());
  return bits.join(' · ');
 };
 const head=(w,h,bg,view,note)=>{
  const ctx=context(),when=new Date().toISOString();
  const title='MusicAtlas map'+(ctx?' — '+ctx:'');
  const desc=['Exported '+when,ctx,model.nodes.size.toLocaleString()+' artists',model.links.size.toLocaleString()+' links',view+' view',note].filter(Boolean).join(' · ');
  return {title,svg:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+num(w)+' '+num(h)+'" width="'+num(w)+'" height="'+num(h)+'">'
   +'<title>'+esc(title)+'</title><desc>'+esc(desc)+'</desc>'
   +'<metadata>query: '+esc(ctx||'(none)')+'\nexported: '+esc(when)+'\nview: '+esc(view)+'</metadata>'
   +'<rect width="100%" height="100%" fill="'+esc(bg)+'"/>'};
 };
 const tail='</svg>';
 function export2D(){
  const cy=viewer.cy,el=viewer.el,w=el.clientWidth,h=el.clientHeight;if(!w||!h)return null;
  const zoom=cy.zoom(),body=getComputedStyle(document.body),bg=body.backgroundColor,fg=body.color,font=body.fontFamily;
  const {title,svg}=head(w,h,bg,'2D');let out=svg;
  const grads=new Map();
  const gradId=color=>{if(!grads.has(color))grads.set(color,'g'+grads.size);return grads.get(color)};
  // Compound genre areas first: soft boxes behind everything.
  let areas='',edges='',nodes='',labels='';
  for(const n of cy.nodes()){
   if(!n.data('isArea'))continue;
   const p=n.renderedPosition(),aw=n.renderedWidth(),ah=n.renderedHeight(),c=areaColor(n.data('name'));
   areas+='<rect x="'+num(p.x-aw/2)+'" y="'+num(p.y-ah/2)+'" width="'+num(aw)+'" height="'+num(ah)+'" rx="'+num(6*zoom)+'" fill="'+esc(c)+'" fill-opacity="0.1" stroke="'+esc(c)+'" stroke-opacity="0.45" stroke-width="'+num(zoom)+'"/>';
   labels+='<text x="'+num(p.x)+'" y="'+num(p.y-ah/2+13*zoom)+'" text-anchor="middle" font-family="'+esc(font)+'" font-size="'+num(11*zoom)+'" fill="'+esc(fg)+'" fill-opacity="0.6">'+esc(n.data('name'))+'</text>';
  }
  out+='<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#ff6b4a"/></marker></defs>';
  for(const e of cy.edges()){
   const s=e.source().renderedPosition(),t=e.target().renderedPosition();
   const stroke=e.style('line-color'),width=Math.max(.4,parseFloat(e.style('width'))*zoom);
   const dashed=e.style('line-style')==='dashed'?' stroke-dasharray="'+num(6*zoom)+' '+num(4*zoom)+'"':'';
   const arrow=e.data('kind')==='displacement'?' marker-end="url(#arrow)"':'';
   let d='M'+num(s.x)+' '+num(s.y);
   let cps=null;try{cps=e.renderedControlPoints()}catch{cps=null}
   if(cps&&cps.length===1)d+=' Q'+num(cps[0].x)+' '+num(cps[0].y)+' '+num(t.x)+' '+num(t.y);
   else if(cps&&cps.length>1){for(const c of cps)d+=' L'+num(c.x)+' '+num(c.y);d+=' L'+num(t.x)+' '+num(t.y)}
   else d+=' L'+num(t.x)+' '+num(t.y);
   edges+='<path d="'+d+'" fill="none" stroke="'+esc(stroke)+'" stroke-width="'+num(width)+'" opacity="0.9"'+dashed+arrow+'/>';
  }
  for(const n of cy.nodes()){
   if(n.data('isArea'))continue;
   const p=n.renderedPosition(),r=n.renderedWidth()/2,color=n.style('background-color');
   if(n.selected())nodes+='<circle cx="'+num(p.x)+'" cy="'+num(p.y)+'" r="'+num(r+5*zoom)+'" fill="#b8a0eb" opacity="0.24"/>';
   const bw=parseFloat(n.style('border-width'))*zoom;
   const dashed=n.style('border-style')==='dashed'?' stroke-dasharray="'+num(5*zoom)+' '+num(3*zoom)+'"':'';
   nodes+='<circle cx="'+num(p.x)+'" cy="'+num(p.y)+'" r="'+num(r)+'" fill="url(#'+gradId(color)+')" stroke="'+esc(n.style('border-color'))+'" stroke-width="'+num(bw)+'"'+dashed+'/>';
   const label=n.style('label');
   if(label){
    const fs=parseFloat(n.style('font-size'))*zoom;
    labels+='<text x="'+num(p.x)+'" y="'+num(p.y-r-3*zoom)+'" text-anchor="middle" font-family="'+esc(font)+'" font-size="'+num(fs)+'" font-weight="600" fill="'+esc(fg)+'" stroke="'+esc(bg)+'" stroke-width="'+num(Math.max(1,zoom))+'" paint-order="stroke">'+esc(label)+'</text>';
   }
  }
  let defs='<defs>';for(const [color,id] of grads)defs+='<radialGradient id="'+id+'"><stop offset="0%" stop-color="#e5e0ed"/><stop offset="85%" stop-color="'+esc(color)+'"/></radialGradient>';defs+='</defs>';
  return {svg:out.replace(/<defs><marker/,defs+'<marker')+areas+edges+nodes+labels+tail,title};
 }
 function export3D(){
  const g=viewer.three,el=viewer.el,w=el.clientWidth,h=el.clientHeight;if(!w||!h)return null;
  const {nodes,links}=g.graphData();if(!nodes.length)return null;
  const {title,svg}=head(w,h,'#181818','3D','flat x/y projection of the 3D view');let out=svg;
  const ext=Math.max(1,...nodes.map(n=>Math.max(Math.abs(n.x||0),Math.abs(n.y||0))));
  const scale=Math.min(w,h)/2*.92/ext,cx=w/2,cy=h/2;
  const px=n=>({x:cx+(n.x||0)*scale,y:cy-(n.y||0)*scale});
  const byId=new Map(nodes.map(n=>[n.id,n]));
  let edges='',shapes='',labels='';
  for(const e of links){
   const a=byId.get(e.source?.id??e.source),b=byId.get(e.target?.id??e.target);if(!a||!b)continue;
   const p=px(a),q=px(b);
   edges+='<line x1="'+num(p.x)+'" y1="'+num(p.y)+'" x2="'+num(q.x)+'" y2="'+num(q.y)+'" stroke="'+esc(edgeColor(e))+'" stroke-width="'+(e.kind==='displacement'?1.6:1)+'" opacity="0.92"'+(e.kind==='displacement'?' stroke-dasharray="6 4"':'')+'/>';
  }
  for(const n of nodes){
   const p=px(n);
   if(n.areaMarker){
    shapes+='<circle cx="'+num(p.x)+'" cy="'+num(p.y)+'" r="'+num(26*viewer.settings.nodeSize)+'" fill="'+esc(areaColor(n.name))+'" opacity="0.3"/>';
    labels+='<text x="'+num(p.x)+'" y="'+num(p.y-30*viewer.settings.nodeSize)+'" text-anchor="middle" font-size="11" fill="#fff">'+esc(n.name)+'</text>';
    continue;
   }
   const r=Math.max(1.5,size(n,viewer.settings)*1.2*scale*.12);
   shapes+='<circle cx="'+num(p.x)+'" cy="'+num(p.y)+'" r="'+num(r)+'" fill="'+esc(n.id===viewer.selected?'#d9c4ff':nodeColor(n))+'"/>';
   if(viewer.settings.labels&&n.labelled!==false)labels+='<text x="'+num(p.x)+'" y="'+num(p.y-r-3)+'" text-anchor="middle" font-size="'+num(Math.min(11,Math.max(6,size(n,viewer.settings)*viewer.settings.labelSize)))+'" font-weight="600" fill="#fff">'+esc(n.name)+'</text>';
  }
  return {svg:out+edges+shapes+labels+tail,title};
 }
 // The builder is shared: the consolidated zip export
 // (export-scene.js) includes this same SVG as its view-2d.svg,
 // so both routes produce the identical file for a view.
 const buildSVG=()=>viewer.current==='3D'&&viewer.three?export3D():viewer.cy?export2D():null;
 window.MABuildSVG=buildSVG;
 btn.addEventListener('click',()=>{
  try{
   const made=buildSVG();
   if(!made)return;
   const u=URL.createObjectURL(new Blob([made.svg],{type:'image/svg+xml'}));
   const a=document.createElement('a');a.href=u;a.download='musicatlas-map.svg';a.click();
   setTimeout(()=>URL.revokeObjectURL(u),1000);
  }catch(e){console.warn('SVG export failed',e)}
 });
})();
