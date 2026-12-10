// Graph algorithms operate on a storage adapter. No transport or eager graph load.
function createGraph(store){
 const {manifest,rows,directory,resource,groundConcept}=store;
 // Block-read counting for progress readouts: arithmetic() arms
 // ioBlocks for the length of a run and the wrapped blocks() counts
 // every block the run reads through the store. The client below
 // this layer coalesces ranges and serves caches, so the count is
 // blocks the engine asked for -- the honest unit it knows -- not
 // wire requests.
 let ioBlocks=null;
 const blocks=(...a)=>{if(ioBlocks&&Array.isArray(a[1]))ioBlocks.blocks+=a[1].length;return store.blocks(...a)};
 const rawNorm=s=>s.normalize('NFKC').toLowerCase().trim();
 const norm=s=>{const raw=rawNorm(s);return manifest.search_normalization==='dash-v1'?(raw.replace(/[-\u2010-\u2015\u2212]/g,' ').replace(/\s+/g,' ').trim()||raw):raw};
 const excluded=new Set(manifest.excluded_artists||[]),excludedOrdinals=new Set(manifest.excluded_ordinals||[]);
 const key=s=>Array.from(new TextEncoder().encode(Array.from(s).slice(0,2).join('')),x=>x.toString(16).padStart(2,'0')).join('');
 const simple=a=>({id:a.id,name:a.name});
 const ordinals=new Map();
 async function artists(ids){
  const [people,types]=await Promise.all([rows('artist',ids),manifest.sections.profile?rows('profile',ids):Promise.resolve([])]);
  return people.map((a,i)=>{ordinals.set(a.id,ids[i]);return {...simple(a),...(types[i]?{type:types[i][0],disambiguation:types[i][1]}:{})}});
 }
 const artist=async i=>(await artists([i]))[0];
 const lowerBound=(list,match)=>{let lo=0,hi=list.length;while(lo<hi){const m=(lo+hi)>>>1;if(match(list[m]))lo=m+1;else hi=m}return lo};
 async function candidates(q,progress=()=>{},exact=false){
  const directoryMap=await directory("search_directory");
  if(manifest.search_layout==='sorted-prefix-v1'){
   const file=directoryMap[key(Array.from(q)[0]||'')];if(!file)return [];
   const ranges=await resource(file),start=lowerBound(ranges,r=>r[1]<q),result=new Map();
   for(let i=start;i<ranges.length&& (ranges[i][0]<=q||(!exact&&ranges[i][0].startsWith(q)));i+=16){
    progress({message:"Finding artists",visited:result.size});
    const wanted=ranges.slice(i,i+16).filter(r=>r[0]<=q||(!exact&&r[0].startsWith(q)));
    if(!wanted.length)break;
    for(const block of await blocks('search',wanted.map(r=>r[2])))for(const row of block){
     const [term,id,mbid,name,rank,full]=row;
     if(exact?term!==q||!full:!term.startsWith(q))continue;
     const match={id,mbid,name,rank,exact:term===q&&!!full,full:!!full};
     const old=result.get(id);if(!old||Number(match.exact)>Number(old.exact)||(!old.full&&match.full))result.set(id,match);
    }
   }
   return [...result.values()];
  }
  const range=directoryMap[key(q)];if(!range)return [];
  const [first,count]=range,result=[];
  for(let i=0;i<count;i+=16){
   progress({message:"Finding artists",visited:result.length});
   for(const block of await blocks('search',Array.from({length:Math.min(16,count-i)},(_,j)=>first+i+j)))for(const row of block){
    const [id,mbid,name,aliases,rank]=row,names=[name,...aliases].map(norm);
    const full=names.some(n=>n===q),prefix=names.some(n=>n.startsWith(q));
    if(exact?full:prefix||names.some(n=>n.split(/\s+/).some((_,i,a)=>a.slice(i).join(' ').startsWith(q))))result.push({id,mbid,name,rank,exact:full,full:prefix});
   }
  }
  return result;
 }
 async function search(q,progress,expand=false,exactOnly=false){
  const display=rawNorm(q);q=norm(q);if(!q)return [];
  const found=await candidates(q,progress,exactOnly||q.length===1);
  const exactNames=found.filter(a=>a.exact);
  const rank=manifest.ranking&&exactNames.length>1&&exactNames.every(a=>a.rank>=1000000)?await rankingData():null;
  const ordered=found.sort((a,b)=>Number(b.exact)-Number(a.exact)||Number(b.full)-Number(a.full)||a.rank-b.rank||(rank?(rank.degree[b.id]||0)-(rank.degree[a.id]||0):0)||a.name.length-b.name.length||a.name.localeCompare(b.name)||a.mbid.localeCompare(b.mbid));
  const groups=new Map();
  for(const r of ordered){const k=rawNorm(r.name);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r)}
  if(expand){const group=groups.get(display)||[];return artists(group.slice(0,100).map(r=>r.id))}
  const selected=[...groups.values()].slice(0,20),result=await artists(selected.map(g=>g[0].id));
  return result.map((a,i)=>({...a,matches:selected[i].length,exactMatch:selected[i].some(r=>r.exact),chartRank:selected[i][0].rank<1000000?selected[i][0].rank:null,connections:rank?.degree[selected[i][0].id]}));
 }
 async function resolve(value,progress){
  const id=value.trim(),uuid=id.toLowerCase();
  if(excluded.has(uuid))throw Error('Special-purpose credit, not an artist.');
  if(ordinals.has(uuid))return ordinals.get(uuid);
  if(/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(id)){
   const starts=await directory("artist_starts");
   let lo=0,hi=starts.length;
   while(lo<hi){const mid=(lo+hi)>>>1;if(starts[mid]<=uuid)lo=mid+1;else hi=mid}
   if(lo){const block=(await blocks('artist',[lo-1]))[0];const i=block.findIndex(a=>a.id===uuid);if(i>=0){const ordinal=(lo-1)*manifest.sections.artist.block_size+i;ordinals.set(uuid,ordinal);return ordinal}}
  }
  const found=await candidates(norm(id),progress,true);
  if(found.length!==1)throw Error(found.length?'Ambiguous artist; choose a search result.':'Artist not found.');
  return found[0].id;
 }
 const categorical=manifest.edge_encoding==='category-v1';
 // Legacy weights carry one category bit (w&1: non-cover). A numeric mask can
 // only be honoured at that granularity: non-cover edges test the mask's
 // non-cover bits (23), cover edges its cover bit (8). The old branch tested
 // the filter alone and let every edge through (H1).
 const allowed=(w,filter)=>categorical?!!(w&(typeof filter==='number'?filter:filter?23:31)):typeof filter==="number"?!!(filter&((w&1)?23:8)):!filter||!!(w&1);
 const witness=w=>w>>>(categorical?5:1);
 async function hydrate(pairs){
  const [people,witnesses]=await Promise.all([artists(pairs.map(p=>p[0])),rows('witness',pairs.map(p=>witness(p[1])))]);
  return people.map((a,i)=>{const [kind,title,source]=witnesses[i];return {to:a,kind,title,source}});
 }
 // Generation uses the full eligible adjacency, not the first UUID-sorted page.
 function uniqueNeighbors(row,filter){
  const pairs=new Map();
  for(let i=0;i<row.length;i+=2)if(allowed(row[i+1],filter)&&!pairs.has(row[i]))pairs.set(row[i],row[i+1]);
  return pairs;
 }
 const options=p=>{
  const number=(key,def,min,max,integer=false)=>{
   const v=p[key]??def;
   if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max||(integer&&!Number.isInteger(v)))throw Error('Invalid '+key);
   return v;
  };
  const ranking=p.ranking??'popular';
  if(!['popular','degree','balanced'].includes(ranking))throw Error('Invalid ranking');
  return {ranking,fraction:number('fraction',.4,0,1),decay:number('decay',.65,0,1),depth:number('depth',3,1,8,true),maxBranch:number('maxBranch',16,1,250,true),maxConnections:number('maxConnections',100,0,1000,true),variation:number('variation',.12,0,1),seed:number('seed',0,0,4294967295,true)};
 };
 async function rankingData(){
  if(!manifest.ranking)throw Error('Ranking index unavailable in this snapshot');
  return resource(manifest.ranking);
 }
 function score(id,rank,mode){
  const degree=Math.log1p(rank.degree[id]||0),chart=rank.popular[id];
  const popularity=chart===undefined?0:Math.log1p(1000/(chart+1));
  return mode==='degree'?degree:mode==='popular'?popularity*3-degree*.035:popularity*3-degree*.1;
 }
 // A candidate's random offset depends on its identity, not traversal order.
 function jitter(seed,from,to){
  let x=(seed^Math.imul(from+1,0x9e3779b1)^Math.imul(to+1,0x85ebca6b))>>>0;
  x=Math.imul(x^(x>>>16),0x7feb352d);x=Math.imul(x^(x>>>15),0x846ca68b);
  return ((x^(x>>>16))>>>0)/4294967296-.5;
 }
 const pairKey=(a,b)=>a<b?a+':'+b:b+':'+a;
 async function generate(name,filter,params,progress=()=>{}){
  const o=options(params),root=await resolve(name,progress),rank=await rankingData();
  async function resolveList(list=[],max=manifest.stats.artist){
   if(!Array.isArray(list)||list.length>max)throw Error('Invalid artist list');
   const ids=[];
   for(let i=0;i<list.length;i+=128)ids.push(...await Promise.all(list.slice(i,i+128).map(id=>resolve(id,progress))));
   return ids
  }
  const [known,sources,excluded]=await Promise.all([resolveList(params.known),resolveList(params.frontier??[name],64),resolveList(params.exclude)]);
  const visited=new Set([root,...known,...sources]),chosen=[],links=new Set(excluded.map(id=>pairKey(root,id))),exhausted=[];
  const total=uniqueNeighbors((await rows('topology',[root]))[0],filter).size;
  let frontier=[...new Set(sources)];
  for(let depth=0;depth<o.depth&&frontier.length&&chosen.length<o.maxConnections;depth++){
   const next=[],queues=[],decay=o.decay**depth;
   if(o.fraction===0||decay===0)break;
   // Load the whole frontier before allocating edges: no first-artist monopoly.
   for(let pos=0;pos<frontier.length;pos+=16){
    const batch=frontier.slice(pos,pos+16),data=await rows('topology',batch);
    progress({message:'Reading branches',visited:visited.size});
    for(let j=0;j<batch.length;j++){
     const from=batch[j],pairs=uniqueNeighbors(data[j],filter);
     const candidates=[...pairs].filter(([to])=>!links.has(pairKey(from,to))&&(!params.freshOnly||!visited.has(to))).map(([to,w])=>{
      const degree=rank.degree[to]||0;
      // Prefer artists that can lead somewhere, without rewarding giant hubs.
      const branch=0.32*Math.min(4,Math.log1p(degree))-(degree<=1?.65:0);
      return [to,w,score(to,rank,o.ranking)+branch+jitter(o.seed,from,to)*o.variation*10]
     });
     candidates.sort((a,b)=>b[2]-a[2]||a[0]-b[0]);
     const budget=Math.min(Math.ceil(o.maxBranch*decay),Math.ceil(pairs.size*o.fraction*decay));
     if(!candidates.length&&depth===0)exhausted.push(from);
     if(budget&&candidates.length)queues.push({from,candidates,budget,cursor:0,used:0});
    }
   }
   // Reserve capacity for deeper layers, and share this layer in rounds.
   const remaining=o.maxConnections-chosen.length;
   const target=chosen.length+Math.ceil(remaining/(o.depth-depth));
   function take(q,fresh){
    while(q.cursor<q.candidates.length){
     const [to,w]=q.candidates[q.cursor];
     if(links.has(pairKey(q.from,to))||((params.freshOnly||fresh)&&visited.has(to))){q.cursor++;continue}
     q.cursor++;q.used++;links.add(pairKey(q.from,to));chosen.push([q.from,to,w]);
     if(!visited.has(to)){visited.add(to);next.push(to)}
     return true
    }
    return false
   }
   function rounds(fresh,limit){
    let active=queues.filter(q=>q.used<q.budget);
    while(active.length&&chosen.length<limit){
     const again=[];
     for(const q of active){
      if(chosen.length>=limit)break;
      if(take(q,fresh)&&q.used<q.budget)again.push(q)
     }
     active=again
    }
   }
   rounds(true,target);
   // Explicit single-node expansion can eventually reveal remaining cross-links.
   // Automatic growth spends its budget only on new territory.
   if(!params.freshOnly&&o.depth===1&&chosen.length<target){
    for(const q of queues)q.cursor=0;
    rounds(false,target)
   }
   frontier=next;
  }
  const [steps,people,done]=await Promise.all([hydrate(chosen.map(([,to,w])=>[to,w])),artists(chosen.map(([from])=>from)),artists(exhausted)]);
  const withDegree=(a,id)=>({...a,connections:rank.degree[id]||0,interest:score(id,rank,o.ranking)});
  return {root:withDegree(await artist(root),root),total,links:steps.map((s,i)=>({...s,from:withDegree(people[i],chosen[i][0]),to:withDegree(s.to,chosen[i][1])})),exhausted:done.map(a=>a.id),settings:o};
 }
 async function neighbors(name,strict=false,offset=0,progress){
  if(!Number.isInteger(offset)||offset<0)throw Error('Invalid neighbor offset');
  const root=await resolve(name,progress);
  const [row]=await rows('topology',[root]);
  const seen=new Set(),pairs=[];
  for(let i=0;i<row.length;i+=2){
   const to=row[i],w=row[i+1];if(seen.has(to)||!allowed(w,strict))continue;
   seen.add(to);if(seen.size>offset&&pairs.length<40)pairs.push([to,w]);
  }
  const [a,steps]=await Promise.all([artist(root),hydrate(pairs)]);
  return {root:a,total:seen.size,steps,next:offset+steps.length<seen.size?offset+steps.length:null};
 }
 async function describePath(start,steps,progress){
  let from=start;
  for(const step of steps){
   if(['cover','cover-reference','production','featured'].includes(step.kind)){
    // Match the original witness, or prefer an explicit cover assertion for
    // the same title over an inferred reference version. Preserve its source.
    let best;
    for(let offset=0;offset<100;){
     progress({message:'Reading connection details'});
     const page=await evidence(from.id,step.to.id,offset,progress);
     for(const f of page.records){
      const roles=Object.fromEntries(['performer','producer','featured','original','reference'].map(role=>{
       const ids=[...new Set(f.participants.filter(p=>p.role===role&&[from.id,step.to.id].includes(p.id)).map(p=>p.id))];
       return [role,ids.length===1?ids[0]:undefined];
      }));
      const explicit=f.kind==='cover'&&roles.performer&&roles.original&&roles.performer!==roles.original&&f.title===step.title;
      const matches=f.source===step.source&&f.title===step.title&&(f.kind===step.kind||(['production','featured'].includes(step.kind)&&['recording','performance'].includes(f.kind)));
      if((step.kind==='cover'||step.kind==='cover-reference')&&explicit){best={...roles,kind:f.kind,source:f.source};break}
      if(matches&&!best)best=roles;
     }
     if(best&&(step.kind!=='cover-reference'||best.kind==='cover'))break;
     if(page.next===null)break;offset=page.next;
    }
    if(best)Object.assign(step,best);
   }
   step.description=connectionText(from,step.to,step);
   from=step.to;
  }
  return steps;
 }
 async function mapLinks(names,filter,progress,params){
  if(!Array.isArray(names)||names.length>manifest.stats.artist)throw Error('Invalid artist list');
  const ids=[];for(let i=0;i<names.length;i+=128)ids.push(...await Promise.all(names.slice(i,i+128).map(name=>resolve(name,progress))));
  const chosen=new Set(ids),pairs=[],seenPairs=new Set();
  const scan=params?.sources?new Set(await Promise.all(params.sources.map(name=>resolve(name,progress)))):chosen;
  const size=manifest.sections.topology.block_size,groups=new Map();
  for(const id of scan){if(!chosen.has(id))continue;const key=Math.floor(id/size);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(id)}
  const keys=[...groups.keys()];
  for(let i=0;i<keys.length;i+=16){
   const batch=keys.slice(i,i+16),data=await blocks('topology',batch);
   progress?.({message:'Connecting mapped artists',visited:i});
   for(let j=0;j<batch.length;j++)for(const from of groups.get(batch[j])){
    const row=data[j][from%size];
    for(let k=0;k<row.length;k+=2){const to=row[k],w=row[k+1];if(to!==from&&chosen.has(to)&&allowed(w,filter)){const key=pairKey(from,to)+':'+(categorical?w&31:w&1);if(!seenPairs.has(key)){seenPairs.add(key);pairs.push([Math.min(from,to),Math.max(from,to),w])}}}
   }
  }
  let selected=pairs;
  if(params?.fraction!==undefined||params?.maxConnections!==undefined||params?.ranking!==undefined){
   const o=options(params),rank=await rankingData(),neighbors=new Map(ids.map(id=>[id,new Set()]));
   for(const [a,b] of pairs){neighbors.get(a).add(b);neighbors.get(b).add(a)}
   const existing=new Set((params.existing||[]).map(pair=>[...pair].sort().join(':')));
   const namesByID=new Map(ids.map((id,i)=>[id,names[i]]));
   const idByName=new Map(names.map((name,i)=>[name,ids[i]]));
   for(const [x,y] of params.existing||[]){const a=idByName.get(x),b=idByName.get(y);if(a!==undefined&&b!==undefined){neighbors.get(a).add(b);neighbors.get(b).add(a)}}

   const available=pairs.filter(([a,b])=>!existing.has([namesByID.get(a),namesByID.get(b)].sort().join(':')));
   const scores=new Map(available.map(p=>{
    const [a,b]=p,small=neighbors.get(a),large=neighbors.get(b);
    let mutual=0;for(const c of small)if(large.has(c))mutual++;
    return [p,score(a,rank,o.ranking)*.5+score(b,rank,o.ranking)*.5-Math.log1p(mutual)*.22+jitter(o.seed,a,b)*o.variation*10];
   }));
   available.sort((a,b)=>scores.get(b)-scores.get(a)||a[0]-b[0]||a[1]-b[1]||a[2]-b[2]);
   const unique=new Map();for(const p of available){const k=pairKey(p[0],p[1]);if(!unique.has(k))unique.set(k,p)}
   selected=[...unique.values()].slice(0,Math.min(o.maxConnections,Math.ceil(unique.size*o.fraction)));
  }
  const steps=await hydrate(selected.map(([,to,w])=>[to,w])),people=await artists(selected.map(([from])=>from));
  return selected.map((_,i)=>({from:people[i],...steps[i]}));
 }
 async function path(from,to,strict=false,progress=()=>{},limit=1){
  if(!Number.isInteger(limit)||limit<1||limit>10)throw Error('Path limit must be 1–10');
  const [start,end]=await Promise.all([resolve(from,progress),resolve(to,progress)]);
  const root=await artist(start);
  const result=async(paths,notFound)=>{
   const routes=[];
   for(const pairs of paths){const steps=await describePath(root,await hydrate(pairs),progress);routes.push({found:true,start:root,steps,degrees:steps.length})}
   return {...(routes[0]||{found:false,start:root,steps:[],degrees:0,...notFound}),alternatives:routes.slice(1)};
  };
  if(start===end)return result([[]]);
  const rank=limit>1&&manifest.ranking?await rankingData():null;
  const front=i=>({nodes:[i],prev:new Map([[i,{parents:[],depth:0}]]),depth:0});
  const left=front(start),right=front(end),size=manifest.sections.topology.block_size;
  while(left.nodes.length&&right.nodes.length&&left.depth+right.depth<20){
   const [a,b]=left.nodes.length<=right.nodes.length?[left,right]:[right,left],groups=new Map();
   for(const i of a.nodes){const k=Math.floor(i/size);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(i)}
   const keys=[...groups.keys()].sort((x,y)=>x-y),next=[],meet=new Set();
   let distance=Infinity;
   // Scan the whole layer even when limit===1: meetings sit at varying depths
   // in the other frontier, so the first one found need not be the shortest.
   for(let pos=0;pos<keys.length;pos+=24){
    progress({message:'Searching connections',visited:left.prev.size+right.prev.size,blocks:pos,total:keys.length});
    const batch=keys.slice(pos,pos+24),data=await blocks('topology',batch);
    for(let j=0;j<batch.length;j++)for(const i of groups.get(batch[j])){
     for(const [dest,w] of uniqueNeighbors(data[j][i%size],strict)){
      const depth=a.depth+1,old=a.prev.get(dest);
      if(old&&old.depth!==depth)continue;
      if(!old){a.prev.set(dest,{parents:[[i,w]],depth});next.push(dest)}
      else if(limit>1)old.parents.push([i,w]);
      const other=b.prev.get(dest);
      if(other){const d=depth+other.depth;if(d<distance){distance=d;meet.clear()}if(d===distance)meet.add(dest)}
     }
    }
   }
   if(meet.size){
    const value=id=>rank?score(id,rank,'popular'):0;
    // Small bonus for direct musical involvement over covers or generic roles.
    // These are traversal categories, not a confidence estimate.
    const edgeValue=w=>categorical?((w&2)?0.24:(w&1)?0.18:(w&4)?0.12:0):0;
    const pool=limit===1?1:limit*4;
    function prefixes(side){
     const memo=new Map();
     function best(id){
      if(memo.has(id))return memo.get(id);
      const parents=side.prev.get(id).parents;
      const choices=[];
      if(!parents.length)choices.push({pairs:[],ids:[id],score:value(id)});
      for(const [p,w] of parents){for(const r of best(p))choices.push({pairs:[...r.pairs,[id,w]],ids:[...r.ids,id],score:r.score+value(id)+edgeValue(w)});if(choices.length>pool*4){choices.sort((a,b)=>b.score-a.score);choices.length=pool}}
      choices.sort((a,b)=>b.score-a.score);
      const top=choices.slice(0,pool);memo.set(id,top);return top
     }return best
    }
    const l=prefixes(left),r=prefixes(right),routes=[];
    for(const m of meet)for(const x of l(m))for(const y of r(m)){
     const pairs=x.pairs.concat(y.pairs.map((p,i)=>[y.ids[i],p[1]]).reverse());
     routes.push({pairs,score:x.score+y.score-value(m)});
     // Bound retained combinations without truncating the shortest-path DAG.
     if(routes.length>pool*4){routes.sort((a,b)=>b.score-a.score);routes.length=pool}
    }
    routes.sort((a,b)=>b.score-a.score);
    // Soft diversity among equally short candidates. A recognizable artist
    // still dominates the small repeated-intermediary penalty.
    const selected=[],seen=new Map(),remaining=routes.slice(0,pool);
    while(remaining.length&&selected.length<limit){
     const adjusted=r=>r.score-r.pairs.slice(0,-1).reduce((sum,[id])=>sum+0.35*Math.log1p(seen.get(id)||0),0);
     let best=0;for(let i=1;i<remaining.length;i++)if(adjusted(remaining[i])>adjusted(remaining[best]))best=i;
     const [route]=remaining.splice(best,1);selected.push(route.pairs);
     for(const [id] of route.pairs.slice(0,-1))seen.set(id,(seen.get(id)||0)+1);
    }
    return result(selected);
   }
   a.nodes=next;a.depth++;
  }
  // Say why the search stopped (B2): a frontier that ran dry means its whole
  // component was explored under the current filter, so no path exists;
  // otherwise the depth cap stopped the search with frontier left over and
  // a longer path may exist.
  const reason=left.nodes.length&&right.nodes.length?'limit':'disconnected';
  return result([],{reason,limit:20});
 }
 async function evidence(name,other,offset=0,progress){
  if(!Number.isInteger(offset)||offset<0)throw Error('Invalid evidence offset');
  const root=await resolve(name,progress);
  let [refs]=await rows('incidence',[root]);
  if(other){
   const id=await resolve(other,progress),[shared]=await rows('incidence',[id]);
   // Sorted fact IDs permit an exact linear intersection, without a global scan.
   const out=[];let i=0,j=0;
   while(i<refs.length&&j<shared.length){if(refs[i]===shared[j]){out.push(refs[i]);i++;j++}else if(refs[i]<shared[j])i++;else j++}
   refs=out;
  }
  const selected=refs.slice(offset,offset+20),facts=await rows('fact',selected);
  const actors=await rows('artist',facts.flatMap(f=>f[4].map(a=>a[0])));
  let cursor=0;
  const records=facts.map(([id,kind,title,source,people],i)=>({
   ref:selected[i],id,kind,title,source,participants:people.map(([,role,name])=>{const a=actors[cursor++];return {id:a.id,name:name??a.name,role}})
  }));
  return {total:refs.length,records,next:offset+records.length<refs.length?offset+records.length:null};
 }
 async function profile(name,offset=0,year,progress,mask=31){
  if(!Number.isInteger(offset)||offset<0)throw Error('Invalid profile offset');
  const id=await resolve(name,progress),root=await artist(id);
  if(!manifest.sections.timeline)return {root,total:0,records:[],next:null,available:false};
  let [records]=await rows('timeline',[id]);
  if(excludedOrdinals.size)records=records.filter(r=>!excludedOrdinals.has(r[0]));
  if(year!==undefined&&year!==''){
   year=Number(year);if(!Number.isInteger(year))throw Error('Invalid year');
   records=records.filter(r=>(!r[4]?.[0]||r[4][0]<=year)&&(!r[5]?.[0]||r[5][0]>=year));
  }
  if(manifest.categories)records=records.filter(r=>Object.values(manifest.categories).some(c=>(mask&c.bit)&&c.kinds.includes(r[3])));
  records=[...records].sort((a,b)=>(a[4]?.[0]??99999)-(b[4]?.[0]??99999)||(a[5]?.[0]??99999)-(b[5]?.[0]??99999)||a[2].localeCompare(b[2]));
  const page=records.slice(offset,offset+40),others=await artists(page.map(r=>r[0]));
  return {root,total:records.length,available:true,next:offset+page.length<records.length?offset+page.length:null,records:page.map((r,i)=>({other:others[i],direction:r[1],id:r[2],kind:r[3],begin:r[4],end:r[5],ended:r[6],attributes:r[7],source:r[8]}))};
 }
 // --- Artist arithmetic over the optional embedding sections ---
 // Points and areas: this space has no absolute directions, only points
 // and areas, and all motion is relative. An artist operand is a point
 // (the artist's own vector); a direction operand — a genre or concept —
 // is an area, used through the centroid of its seed artists. Ops apply
 // in clause order against the running vector: a 'toward' / 'away' op
 // moves it by a fraction of its differential to the target point (the
 // artist's vector, or the area's centroid), so toward with magnitude 1
 // lands exactly on the target; 'add' / 'subtract' on an artist are the
 // raw vector sum and difference.
 // The sections (per snapshot, from scripts/embeddings.py): the
 // profile_embedding section is SPARSE -- each artist's truncated W^2
 // row as (artist-column, value) entries, indices ascending -- because
 // the row's information is which columns its entries sit on; signals
 // stay a small dense int8 section. A running vector is therefore a
 // hybrid: a sparse profile part plus the dense signals part
 // pre-scaled by nn_scale, every operation is defined per part, and
 // similarity is the joint cosine expanded by blocks -- exactly the
 // cosine the old concatenated vector computed, with no fixed
 // coordinate offsets for the sparse part to lack. When the sections
 // are absent -- or carry the old dense encoding -- this returns
 // {available:false} and the tab shows its not-published state; the
 // parser and UI work regardless.
 // The popularity axis is the one exception to the doctrine: it stays a
 // push along the signals block's popularity coordinate, not movement
 // toward an area centroid. The signals section stores a popularity
 // value per artist but no index of the top artists, so the popular
 // area's centroid could only be found by scanning every signals row
 // through the block API; and snapshots built from a plain index root
 // carry no popularity field at all (the rank index is generated at
 // install time, not shipped in the root), where the axis is
 // unavailable either way.
 const b64bytes=s=>typeof atob==='function'?Uint8Array.from(atob(s),c=>c.charCodeAt(0)):new Uint8Array(Buffer.from(s,'base64'));
 const denseDecoded=new WeakMap(),sparseDecoded=new WeakMap();
 function embeddingRow(section,id,block){
  const size=manifest.sections[section].block_size;
  let ints=denseDecoded.get(block);if(!ints){ints=new Int8Array(b64bytes(block.data).buffer);denseDecoded.set(block,ints)}
  const pos=id%size,dim=block.dim,row=new Float32Array(dim),scale=block.scales[pos]||0;
  for(let k=0;k<dim;k++)row[k]=ints[pos*dim+k]*scale;
  return row;
 }
 // Sparse-row reader: a profile row decodes to {idx, val} -- the
 // support (artist columns, ascending) and the dequantised values on
 // it. Same block fetch as the dense reader; counts prefix-sum to the
 // row's offset into the block's concatenated payloads.
 function sparseRow(section,id,block){
  const size=manifest.sections[section].block_size;
  const pos=id%size,count=block.counts[pos]||0;
  let decoded=sparseDecoded.get(block);
  if(!decoded){const ib=b64bytes(block.indices),vb=b64bytes(block.values),offsets=new Uint32Array(block.counts.length+1);
   for(let r=0;r<block.counts.length;r++)offsets[r+1]=offsets[r]+block.counts[r];
   decoded={iv:new DataView(ib.buffer,ib.byteOffset,ib.byteLength),vv:new DataView(vb.buffer,vb.byteOffset,vb.byteLength),offsets};sparseDecoded.set(block,decoded)}
  const {iv,vv,offsets}=decoded,off=offsets[pos];
  const scale=block.scales[pos]||0,idx=new Uint32Array(count),val=new Float32Array(count);
  for(let k=0;k<count;k++){idx[k]=iv.getInt32((off+k)*4,true);val[k]=vv.getInt8(off+k)*scale}
  return {idx,val};
 }
 // Hybrid vector algebra. A hybrid is {idx, val, sig}: a sparse
 // profile part (ascending indices) and a dense signals part. Merges
 // are two-pointer over the ascending supports; an absent entry and
 // a zero entry are the same coordinate value to every operation, so
 // exact zeros are dropped from sparse results.
 const spDot=(a,b)=>{let i=0,j=0,s=0;while(i<a.idx.length&&j<b.idx.length){if(a.idx[i]===b.idx[j]){s+=a.val[i]*b.val[j];i++;j++}else if(a.idx[i]<b.idx[j])i++;else j++}return s};
 const spUnion=(a,b,fn)=>{
  const idx=[],val=[];let i=0,j=0;
  while(i<a.idx.length||j<b.idx.length){
   let k,av=0,bv=0;
   if(j>=b.idx.length||(i<a.idx.length&&a.idx[i]<b.idx[j])){k=a.idx[i];av=a.val[i];i++}
   else if(i>=a.idx.length||b.idx[j]<a.idx[i]){k=b.idx[j];bv=b.val[j];j++}
   else{k=a.idx[i];av=a.val[i];bv=b.val[j];i++;j++}
   const r=fn(av,bv);if(r!==0){idx.push(k);val.push(r)}
  }
  return {idx:Uint32Array.from(idx),val:Float32Array.from(val)};
 };
 const hnorm=h=>{let s=0;for(let k=0;k<h.val.length;k++)s+=h.val[k]*h.val[k];for(let k=0;k<h.sig.length;k++)s+=h.sig[k]*h.sig[k];return Math.sqrt(s)};
 const hdot=(a,b)=>{let s=spDot(a,b);for(let k=0;k<a.sig.length;k++)s+=a.sig[k]*b.sig[k];return s};
 const hclone=h=>({idx:h.idx.slice(),val:h.val.slice(),sig:h.sig.slice()});
 const hrenorm=(h,to)=>{const n=hnorm(h);if(n){const f=to/n;for(let k=0;k<h.val.length;k++)h.val[k]*=f;for(let k=0;k<h.sig.length;k++)h.sig[k]*=f}};
 // The floor under a distance-derived step, declared once at graph
 // scope: arithmetic()'s defaultStep and arithContext() must agree
 // on it, because the context's alpha IS the evaluator's step.
 const DEFAULT_STEP_EPSILON=.01;
 // rho_A: the base artist's local scale -- the mean cosine distance
 // (1 - cos) from A to its top neighbours, computed against the same
 // joint vectors the neighbours were extracted from. Two sources,
 // in order: the neighbours section's stored top neighbours (up to
 // 10, in stored order); and, on snapshots published without that
 // section (the profile-only embeddings build emits none), the
 // strongest entries of A's own profile row -- its support columns
 // are artist ordinals ranked by shared-neighbour mass, the same
 // rows the section is extracted from, with A's own column (the
 // row's degree mass) excluded. Null when neither source yields a
 // usable neighbour: the declared magnitude then stands. The vector
 // source is the caller's -- arithmetic() passes its batched
 // jointMany, arithContext() the inspector's cached vectors; the
 // computation is the same either way.
 async function neighbourhoodScaleWith(fetchVec,id,vec){
  const vn=hnorm(vec);if(!vn)return null;
  const meanDistance=async ids=>{
   if(!ids.length)return null;
   const vecs=await fetchVec(ids);
   let sum=0,used=0;
   for(const nv of vecs){const nn=hnorm(nv);if(!nn)continue;sum+=1-hdot(vec,nv)/(vn*nn);used++}
   return used?sum/used:null;
  };
  const section=manifest.sections.neighbors;
  if(section){
   const size=section.block_size,pos=id%size;
   const block=(await blocks('neighbors',[Math.floor(id/size)]))[0];
   if(block&&block.counts){
    let off=0;for(let r=0;r<pos;r++)off+=block.counts[r]||0;
    const count=Math.min(block.counts[pos]||0,10);
    if(count){
     const bytes=b64bytes(block.indices),ints=new Int32Array(bytes.buffer,0,bytes.length/4),ids=[];
     for(let j=0;j<count;j++)ids.push(ints[off+j]);
     const rho=await meanDistance(ids);
     if(rho!==null)return rho;
    }
   }
  }
  const support=[];
  for(let k=0;k<vec.idx.length;k++){const col=vec.idx[k];if(col!==id&&col<manifest.stats.artist)support.push([col,vec.val[k]])}
  support.sort((a,b)=>b[1]-a[1]);
  return meanDistance(support.slice(0,10).map(e=>e[0]));
 }
 // A local projection of the displayed points. No independent
 // per-axis scaling: 2D is the first two coordinates of 3D.
 // The base frame is the centered PCA below; for small sets
 // (12..300 points -- every real call site: an arithmetic map
 // runs ~40-100 points) a t-SNE refinement re-embeds the same
 // points, initialised from the PCA frame, because three PCA
 // axes preserve neighbourhoods poorly once more than a few
 // dozen points share them. Measured on synthetic sparse
 // profile-like vectors: 10-nearest-neighbour recall of the 2D
 // view, t-SNE vs PCA -- n=60: .83 vs .74 (~0.1 s), n=200: .75
 // vs .56 (~0.6 s), n=500: .73 vs .42 (~3.1 s). Past 300 points
 // the exact t-SNE pass costs more than it buys, so larger sets
 // keep the PCA frame -- as does any t-SNE run that blows its
 // time budget or goes non-finite. The t-SNE output is rescaled
 // to the PCA frame's extent, so downstream scaling (the
 // renderers multiply by spacing/extent) is unchanged.
 function projectPoints(points){
  const coordinates=pcaCoordinates(points);
  if(points.length>=12&&points.length<=300){
   const refined=tsneCoordinates(points.map(p=>p.vector),coordinates,2500);
   if(refined){
    const extent=Math.max(0,...coordinates.map(c=>Math.hypot(...c))),rExtent=Math.max(0,...refined.map(c=>Math.hypot(...c)));
    if(extent>0&&rExtent>0){
     const f=extent/rExtent;
     for(const c of refined)for(let k=0;k<3;k++)c[k]*=f;
     return points.map(({vector,...p},i)=>({...p,position:refined[i]}));
    }
   }
  }
  return points.map(({vector,...p},i)=>({...p,position:coordinates[i]}));
 }
 // A local, centered PCA of the displayed points.
 function pcaCoordinates(points){
  const n=points.length,g=points.map(a=>points.map(b=>hdot(a.vector,b.vector)));
  const mean=g.map(row=>row.reduce((a,b)=>a+b,0)/n),grand=mean.reduce((a,b)=>a+b,0)/n;
  for(let i=0;i<n;i++)for(let j=0;j<n;j++)g[i][j]+=grand-mean[i]-mean[j];
  const basis=[],coordinates=points.map(()=>[0,0,0]);
  const dot=(a,b)=>a.reduce((sum,x,i)=>sum+x*b[i],0);
  for(let k=0;k<3;k++){
   let v=Array.from({length:n},(_,i)=>Math.sin((i+1)*(k+1)*1.618));
   for(let t=0;t<80;t++){
    let next=g.map(row=>dot(row,v));
    for(const b of basis){const d=dot(next,b);next=next.map((x,i)=>x-d*b[i])}
    const norm=Math.hypot(...next);
    if(norm<1e-10){v=null;break}
    v=next.map(x=>x/norm);
   }
   if(!v)break;
   const lambda=Math.max(0,dot(v,g.map(row=>dot(row,v))));
   if(lambda<1e-10)break;
   basis.push(v);
   const sign=v.find(x=>Math.abs(x)>1e-8)<0?-1:1;
   v.forEach((x,i)=>coordinates[i][k]=x*Math.sqrt(lambda)*sign);
  }
  return coordinates;
 }
 // Exact t-SNE over the displayed points' cosine geometry, in
 // 3D (2D stays the first two coordinates), deterministic:
 // seeded jitter, PCA initialisation, a fixed iteration
 // schedule. Returns n x 3 coordinates, or null when the run
 // exceeds its time budget or goes non-finite -- the caller
 // then keeps the PCA frame.
 function tsneCoordinates(vectors,init,budgetMs){
  const n=vectors.length;
  if(n<12)return null;
  const t0=performance.now();
  // Cosine dissimilarity, squared for the Gaussian kernel
  // (the precomputed-metric convention).
  const norms=vectors.map(hnorm),D=new Float64Array(n*n);
  for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
   let c=0;
   if(norms[i]>0&&norms[j]>0){c=hdot(vectors[i],vectors[j])/(norms[i]*norms[j]);if(c>1)c=1;else if(c<-1)c=-1}
   const d=1-c;D[i*n+j]=D[j*n+i]=d*d;
  }
  // Per-point Gaussian affinities at a fixed perplexity, by
  // binary search on the precision beta.
  const perp=Math.max(5,Math.min(30,Math.floor((n-1)/3))),target=Math.log(perp);
  const P=new Float64Array(n*n),row=new Float64Array(n);
  for(let i=0;i<n;i++){
   let beta=1,lo=-Infinity,hi=Infinity;
   for(let step=0;step<50;step++){
    let sum=0;
    for(let j=0;j<n;j++){row[j]=j===i?0:Math.exp(-beta*D[i*n+j]);sum+=row[j]}
    if(sum===0){for(let j=0;j<n;j++)row[j]=j===i?0:1/(n-1);sum=1}
    let entropy=0;
    for(let j=0;j<n;j++){const p=row[j]/sum;if(p>0)entropy-=p*Math.log(p)}
    const diff=entropy-target;
    if(Math.abs(diff)<1e-5)break;
    if(diff>0){lo=beta;beta=hi===Infinity?beta*2:(beta+hi)/2}else{hi=beta;beta=lo===-Infinity?beta/2:(beta+lo)/2}
   }
   let sum=0;for(let j=0;j<n;j++)sum+=row[j];
   for(let j=0;j<n;j++)P[i*n+j]=row[j]/sum;
  }
  // Symmetrise and floor, into a fresh array: writing in
  // place would read back already-symmetrised transposes.
  const Ps=new Float64Array(n*n);
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){const v=(P[i*n+j]+P[j*n+i])/(2*n);Ps[i*n+j]=v<1e-12?1e-12:v}
  P.set(Ps);
  // The PCA frame scaled to a small std, plus a whisper of
  // seeded jitter so points the frame collapses onto each
  // other can still separate.
  let seed=0x9e3779b9;
  const rnd=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return ((seed>>>0)/4294967296)*2-1};
  let mean=0;for(const c of init)mean+=c[0]+c[1]+c[2];
  mean/=3*n;
  let varSum=0;for(const c of init)for(let k=0;k<3;k++)varSum+=(c[k]-mean)*(c[k]-mean);
  const std=Math.sqrt(varSum/(3*n))||1,scale=.01/std;
  const Y=new Float64Array(n*3),vel=new Float64Array(n*3),gains=new Float64Array(n*3).fill(1);
  for(let i=0;i<n;i++)for(let k=0;k<3;k++)Y[i*3+k]=init[i][k]*scale+rnd()*1e-5;
  const iters=n<=300?1000:750,exagUntil=Math.min(250,Math.floor(iters/3)),eta=Math.max(50,Math.min(500,n/4));
  const Q=new Float64Array(n*n),G=new Float64Array(n*3);
  for(let it=0;it<iters;it++){
   if(it%25===24&&performance.now()-t0>budgetMs)return null;
   const exag=it<exagUntil?12:1,mom=it<exagUntil?.5:.8;
   let qSum=0;
   for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    if(i===j){Q[i*n+j]=0;continue}
    const dx=Y[i*3]-Y[j*3],dy=Y[i*3+1]-Y[j*3+1],dz=Y[i*3+2]-Y[j*3+2];
    const q=1/(1+dx*dx+dy*dy+dz*dz);
    Q[i*n+j]=q;qSum+=q;
   }
   // Gradient 4 * sum_j (exag*P - Q/Z) * Q * (y_i - y_j),
   // computed for every point from the same snapshot of Y
   // (Jacobi update): moving points mid-sweep makes later
   // gradients read already-moved neighbours and
   // destabilises the momentum.
   for(let i=0;i<n;i++){
    let gx=0,gy=0,gz=0;
    for(let j=0;j<n;j++){
     if(i===j)continue;
     const w=(exag*P[i*n+j]-Q[i*n+j]/qSum)*Q[i*n+j];
     gx+=w*(Y[i*3]-Y[j*3]);gy+=w*(Y[i*3+1]-Y[j*3+1]);gz+=w*(Y[i*3+2]-Y[j*3+2]);
    }
    G[i*3]=gx;G[i*3+1]=gy;G[i*3+2]=gz;
   }
   for(let idx=0;idx<n*3;idx++){
    const g=G[idx];
    gains[idx]=Math.sign(g)!==Math.sign(vel[idx])?gains[idx]+.2:Math.max(.01,gains[idx]*.8);
    vel[idx]=mom*vel[idx]-eta*gains[idx]*4*g;
    Y[idx]+=vel[idx];
   }
  }
  const out=[];
  for(let i=0;i<n;i++){
   const c=[Y[i*3],Y[i*3+1],Y[i*3+2]];
   if(!c.every(Number.isFinite))return null;
   out.push(c);
  }
  return out;
 }
 // The same centered PCA as projectPoints, but keeping the frame
 // (eigenbasis, row means, grand mean) so a later point can be
 // extended into it: Gower's interpolation places a new point from
 // its similarities to the frame's points alone, in the frame's own
 // coordinates, so a position already shown never moves when more
 // points arrive. arithmetic()'s provisional snapshots use this --
 // the expression's own points form the frame before scoring
 // starts, and each scored candidate is extended into it.
 function mdsFrame(points){
  const n=points.length,g=points.map(a=>points.map(b=>hdot(a.vector,b.vector)));
  const mean=g.map(row=>row.reduce((a,b)=>a+b,0)/n),grand=mean.reduce((a,b)=>a+b,0)/n;
  for(let i=0;i<n;i++)for(let j=0;j<n;j++)g[i][j]+=grand-mean[i]-mean[j];
  const basis=[],coordinates=points.map(()=>[0,0,0]);
  const dot=(a,b)=>a.reduce((sum,x,i)=>sum+x*b[i],0);
  for(let k=0;k<3;k++){
   let v=Array.from({length:n},(_,i)=>Math.sin((i+1)*(k+1)*1.618));
   for(let t=0;t<80;t++){
    let next=g.map(row=>dot(row,v));
    for(const b of basis){const d=dot(next,b.v);next=next.map((x,i)=>x-d*b.v[i])}
    const norm=Math.hypot(...next);
    if(norm<1e-10){v=null;break}
    v=next.map(x=>x/norm);
   }
   if(!v)break;
   const lambda=Math.max(0,dot(v,g.map(row=>dot(row,v))));
   if(lambda<1e-10)break;
   const sign=v.find(x=>Math.abs(x)>1e-8)<0?-1:1;
   basis.push({v,lambda,sign});
   v.forEach((x,i)=>coordinates[i][k]=x*Math.sqrt(lambda)*sign);
  }
  return {coordinates,basis,mean,grand};
 }
 function mdsExtend(frame,points,vector){
  const s=points.map(p=>hdot(vector,p.vector)),ms=s.reduce((a,b)=>a+b,0)/points.length;
  const out=[0,0,0];
  frame.basis.forEach((ax,k)=>{out[k]=ax.sign*ax.v.reduce((sum,x,i)=>sum+x*(s[i]-frame.mean[i]-ms+frame.grand),0)/Math.sqrt(ax.lambda)});
  return out;
 }
 // The parser's phrase-key rule (arithmetic.js normalizeName),
 // replicated: NFKC, lowercase, dashes become spaces, whitespace
 // collapsed. embeddings.py phrase_normalise is the third copy; the
 // phrases section's keys are built under this rule.
 const phraseNorm=s=>s.normalize('NFKC').toLowerCase().replace(/[-\u2010-\u2015\u2212]/g,' ').replace(/\s+/g,' ').trim();
 async function arithmetic(ast,directions={},progress=()=>{},options={}){
  const profileSection=manifest.sections.profile_embedding;
  // The encoding gate: a snapshot carrying the old dense profile
  // section (or none) reports the not-published state rather than
  // decoding a sparse block as dense garbage.
  if(!profileSection||profileSection.encoding!=='sparse-topk-b64')return {available:false,reason:'not-published'};
  if(!ast||!ast.base)throw Error('Invalid expression');
  // Fast mode (options.fast): the page's opt-in approximate path.
  // Everything it skips is a fetch, and every cut is declared here:
  // the candidate funnel runs at half width (48 support columns,
  // 6 topology origins, a 48-block budget), scoring is two-stage
  // (a coarse pass with the result vector truncated to its 48
  // strongest entries, then an exact re-score of the top 120, so
  // reported scores stay true cosines), genre areas are one-seed
  // centroids, and the word fill -- projection decoration that
  // costs the grounder download and a 470-artist hydration -- is
  // skipped. The payload carries approximate:true and the result
  // cache keys fast runs separately, so an approximate answer is
  // never served as an exact one. Measured on the live snapshot
  // (reference query, cold client): 3.9 MB and ~500 range requests
  // against the exact path's 13.0 MB and ~1,520; the fast top 10
  // held 8 of the exact top 10, the top 20 held 13 of 20.
  const fast=!!options.fast;
  // Performance prefs (the page's Performance panel, carried here by
  // the client's dispatch; every default IS the shipped behaviour, so
  // an absent or unreadable prefs store changes nothing): expansion
  // scales the candidate-pool constants and rescore is the fast
  // path's exact re-score depth -- both are SEARCH-EFFORT knobs.
  // Profile rows are always full width -- there is no quantisation
  // anywhere in the pipeline -- so exact and fast score against
  // the same single full-fidelity index.
  const expX=Math.min(2,Math.max(.25,Number(options.expansion)||1));
  const rescoreN=Math.max(1,Math.floor(Number(options.rescore)||120));
  const supN=Math.max(1,Math.round((fast?48:96)*expX)),orgN=Math.max(1,Math.round((fast?6:16)*expX));
  const io={blocks:0};ioBlocks=io;
  // Progress for this run, stamped by the wrapper: every event
  // carries the run's current stage (unless it names its own), the
  // counter it reports -- unit, visited, and a total where a real
  // total exists -- and the running block count, so the page can
  // render plain n-of-max counters instead of a bare spinner.
  let stage='operands';
  const prog=p=>progress({...p,phase:p.phase||stage,blocks:io.blocks});
  // The seed universe the grounding counter is read against:
  // distinct seed artists, since the counter (seedIDs) is a set --
  // the catalog's 470 seed slots name 430 distinct artists, and a
  // max the counter can never reach would be a lie. Fast mode
  // loads at most the first seed per area, so there the max is
  // the number of distinct first seeds.
  const seedTotal=fast
   ?new Set(Object.values(directions||{}).map(d=>d?.seeds?.[0]).filter(Boolean)).size
   :new Set(Object.values(directions||{}).flatMap(d=>d?.seeds||[])).size;
  // Phase timings ride the payload so a first-time compute can say
  // where its time went: operands (resolve + apply the expression),
  // pool (candidate block fetches), scoring (the batched cosine
  // loop), finish (hydration, projection, the mixed-class merge).
  // Rounded milliseconds; instrumentation only, results unchanged.
  const t0=performance.now(),timing={};let tMark=t0;
  const phase=name=>{const now=performance.now();timing[name]=Math.round(now-tMark);tMark=now};
  const info=manifest.embeddings||{},sigScale=info.signals?.nn_scale,sigFields=info.signals?.fields||[];
  const useSignals=!!(manifest.sections.signals&&typeof sigScale==='number');
  const sigDim=useSignals?(manifest.sections.signals.dim||sigFields.length):0;
  // The joint vector the neighbours were extracted from, as a hybrid:
  // the sparse profile row plus the signals block scaled to its
  // published share of the norm.
  // Fetch candidate blocks together: the range store coalesces nearby
  // blocks and limits network concurrency. Keep decoded rows per query
  // so plotting the winners never re-fetches their embedding blocks.
  const vectors=new Map();
  async function jointMany(ids){
   const missing=[...new Set(ids)].filter(id=>!vectors.has(id));
   if(missing.length){
    const section='profile_embedding',ps=profileSection.block_size,ss=useSignals?manifest.sections.signals.block_size:1;
    const [pb,sb]=await Promise.all([blocks(section,missing.map(id=>Math.floor(id/ps))),useSignals?blocks('signals',missing.map(id=>Math.floor(id/ss))):[]]);
    missing.forEach((id,i)=>{
     const p=sparseRow(section,id,pb[i]),sig=useSignals?embeddingRow('signals',id,sb[i]):new Float32Array(0);
     if(useSignals)for(let k=0;k<sigDim;k++)sig[k]*=sigScale;
     vectors.set(id,{idx:p.idx,val:p.val,sig});
    });
   }
   // Evaluator mutates its running vector, never a cached artist row.
   return ids.map(id=>hclone(vectors.get(id)));
  }
  const joint=async id=>(await jointMany([id]))[0];
  const warnings=[],resolved=new Map(),doseAdjustments=[],groundings=[],seedIDs=new Set(),sources=new Set();
  // The base artist's local scale rho (see neighbourhoodScale below):
  // assigned once the base is resolved, read by defaultStep.
  let rhoA=null;
  // Operands of the expression, by class, for the mixed-class
  // results merge: direction targets and the areas a concept
  // blended over (operandAreas), and concept surfaces that
  // resolved to phrase points (operandPhrases, phraseNorm keys).
  const operandAreas=new Set(),operandPhrases=new Set();
  const resolveRef=async ref=>{const key=ref.id||ref.name;if(!resolved.has(key))resolved.set(key,resolve(key,prog));return resolved.get(key)};
  const seedCentroid=async name=>{
   const seeds=(directions[name]?.seeds||[]).slice(0,fast?1:undefined);if(!seeds.length)return null;
   let acc=null;const sig=new Float32Array(sigDim);let used=0;
   const ids=(await Promise.all(seeds.map(async seed=>{
    try{return await resolveRef({name:seed})}
    catch(e){if(!/^(?:Artist not found\.|Ambiguous artist;|Special-purpose credit)/.test(e.message))throw e;return null}
   }))).filter(id=>id!==null);
   const seedVectors=await jointMany(ids);
   for(let i=0;i<ids.length;i++){
    const id=ids[i],v=seedVectors[i];if(!hnorm(v))continue;
    seedIDs.add(id);acc=acc?spUnion(acc,v,(x,y)=>x+y):v;
    for(let k=0;k<sigDim;k++)sig[k]+=v.sig[k];used++;
   }
   prog({message:'Grounding the target',unit:'seeds',visited:seedIDs.size,total:seedTotal});
   if(!used)return null;
   for(let k=0;k<acc.val.length;k++)acc.val[k]/=used;
   for(let k=0;k<sigDim;k++)sig[k]/=used;
   return {idx:acc.idx,val:acc.val,sig};
  };
  // An area is used through its centroid point: the mean of its seed
  // artists' vectors, cached per expression.
  const dirCache=new Map();
  const areaCentroid=async name=>{
   if(!dirCache.has(name))dirCache.set(name,seedCentroid(name));
   return dirCache.get(name);
  };
  const concepts=new Map();
  // First-class phrase points: a published snapshot may carry a
  // phrases section (scripts/embeddings.py) -- one sparse point per
  // curated phrase, computed at build time from the same profile rows
  // as every artist point and gated by a minimum-evidence rule
  // (anchor count and resolved anchor mass). A phrase with a
  // published point resolves to that point directly -- the same class
  // of object as an artist point or an area centroid -- and only a
  // phrase WITHOUT one falls through to the grounder blend below.
  // Keys are normalised by phraseNorm (createGraph scope).
  const phraseSection=manifest.sections.phrases;
  async function phrasePoint(surface){
   if(!phraseSection||phraseSection.encoding!=='sparse-topk-b64'||!Array.isArray(phraseSection.keys))return null;
   const key=phraseNorm(surface),keys=phraseSection.keys;
   let lo=0,hi=keys.length-1,row=-1;
   while(lo<=hi){const mid=(lo+hi)>>1;if(keys[mid]===key){row=mid;break}if(keys[mid]<key)lo=mid+1;else hi=mid-1}
   if(row<0)return null;
   const size=phraseSection.block_size,pos=row%size,block=(await blocks('phrases',[Math.floor(row/size)]))[0];
   if(!block)return null;
   const p=sparseRow('phrases',row,block),sig=new Float32Array(sigDim);
   if(useSignals&&block.sig_dim){
    const ints=new Int8Array(b64bytes(block.sig_data).buffer),scale=block.sig_scales[pos]||0;
    for(let k=0;k<Math.min(sigDim,block.sig_dim);k++)sig[k]=ints[pos*block.sig_dim+k]*scale*sigScale;
   }
   const point={idx:p.idx,val:p.val,sig};
   if(!hnorm(point))return null;
   groundings.push({surface,source:'phrase-point',similarity:1,anchorSimilarity:1,weakAnchor:false,coverage:1,anchors:block.anchors[pos]||0,areas:(block.blend[pos]||[]).map(([name,weight])=>({name,weight}))});
   return point;
  }
  // Disclosure floor for concept blends: the grounder returns a
  // full softmax blend for ANY phrase, so a weakly anchored phrase
  // evaluates to a mixture of barely-related areas. That is a
  // legitimate use (loose descriptor phrases are the point of the
  // tab), so the blend evaluates -- but the anchor similarity
  // rides along on the grounding record, anything under this
  // floor is flagged weak, and the UI discloses it. Refusal is
  // reserved for no anchor at all: similarity absent or zero, or
  // no area with profile evidence. Measured anchors (see the
  // grounding fixture in scripts/arithmetic-test.js): exact
  // direction names, aliases and descriptors score 1.0, while
  // ungrounded phrases score at most ~0.57.
  async function conceptPoint(surface){
   operandPhrases.add(phraseNorm(surface));
   if(concepts.has(surface))return concepts.get(surface);
   const published=await phrasePoint(surface);
   if(published){concepts.set(surface,published);return published}
   if(!groundConcept)throw Error('Semantic grounding is not available in this client.');
   const report=await groundConcept(surface,directions);
   const similarity=report.similarity;
   if(!Number.isFinite(similarity)||similarity<=0)
    throw Error('Embedded “'+surface+'”, but it has no musical anchor in this snapshot.');
   let acc=null,total=0;const sig=new Float32Array(sigDim),used=[];
   const areaPoints=await Promise.all(report.areas.map(area=>areaCentroid(area.name)));
   for(let i=0;i<report.areas.length;i++){
    const area=report.areas[i],point=areaPoints[i];
    if(!point){warnings.push('Area has no profile evidence: '+area.name);continue}
    if(!(area.weight>0&&Number.isFinite(area.weight)))continue;
    const w=area.weight,p=hclone(point);
    for(let i=0;i<p.val.length;i++)p.val[i]*=w;
    acc=acc?spUnion(acc,p,(x,y)=>x+y):p;
    for(let i=0;i<sigDim;i++)sig[i]+=w*point.sig[i];
    total+=w;used.push(area);operandAreas.add(area.name);
   }
   if(!acc)throw Error('Embedded “'+surface+'”, but insufficient musical anchor evidence ('+Math.round(total*100)+'% coverage).');
   for(let i=0;i<acc.val.length;i++)acc.val[i]/=total;
   for(let i=0;i<sigDim;i++)sig[i]/=total;
   const point={idx:acc.idx,val:acc.val,sig};
   if(!hnorm(point))throw Error('Empty musical projection for: '+surface);
   concepts.set(surface,point);
   groundings.push({...report,coverage:total,areas:used,anchorSimilarity:similarity,weakAnchor:weakAnchorFor(similarity)});
   return point;
  }
  // The popularity axis is a push along the signals block's popularity
  // coordinate (see the section header): in hybrid terms that is an
  // index into the sig part, or -1 when the axis is unavailable.
  const axisIndex=name=>{
   if(name!=='popularity'||!useSignals)return -1;
   return sigFields.indexOf('popularity');
  };
  // Relative displacement, per part: v += f * (target - v). On the
  // sparse part this is a union merge -- entries only in the target
  // enter with f * target, entries only in v scale by (1 - f) -- so
  // toward with f = 1 lands exactly on the target.
  const moveToward=(v,t,f)=>{
   const u=spUnion(v,t,(a,b)=>a+f*(b-a));v.idx=u.idx;v.val=u.val;
   for(let k=0;k<sigDim;k++)v.sig[k]+=f*(t.sig[k]-v.sig[k]);
  };
  // Verbal similarity degrees are uncertain priors. Balance relative
  // interpolation with absolute displacement using the actual distance
  // relative to orthogonal vectors. Keep the correction inside its
  // lexical band; exact numeric and explicit reference doses never adapt.
  // Unquantified moves (doseSource 'default') are not priors at all --
  // they carry no dose to correct -- and go through defaultStep instead.
  function contextualDose(v,p,op){
   const prior=op.dosePrior,alpha=op.magnitude??1;
   if(op.doseSource!=='lexical'||!prior||alpha<=0||alpha>=1)return alpha;
   const a=hnorm(v),b=hnorm(p),norm2=a*a+b*b;
   if(!a||!b||!norm2)return alpha;
   const d=Math.sqrt(Math.max(0,(norm2-2*hdot(v,p))/norm2));
   const [lo,hi]=prior.interval;
   if(!Number.isFinite(lo)||!Number.isFinite(hi)||lo<0||hi>1||lo>hi||alpha<lo||alpha>hi)return alpha;
   const applied=Math.max(lo,Math.min(hi,alpha/Math.sqrt(Math.max(d,1e-6))));
   doseAdjustments.push({phrase:op.dosePhrase,source:op.doseSource,target:op.target.name||op.target,prior:alpha,applied,distance:d,provisional:!!prior.provisional,method:'bounded-distance-heuristic'});
   return applied;
  }
  // Unquantified moves (doseSource 'default': a bare "more X" /
  // "except X" with no dose phrase, a bare symbolic direction) carry
  // no dose of their own, so the step is derived from the geometry
  // instead of standing at the declared DEFAULT_MAGNITUDE: one local
  // neighbourhood step. The step length -- the share of the A->B
  // displacement actually travelled -- is set equal to rho_A, the
  // base artist A's local scale (the mean cosine distance from A to
  // its top precomputed neighbours; see neighbourhoodScale). With d
  // the cosine distance (1 - cos) from the current point to B,
  // measured in the same metric, alpha = rho_A / d. The step is
  // capped at 1 -- an unquantified move never travels past B -- and
  // floored at DEFAULT_STEP_EPSILON: when B is extremely far the raw
  // share would all but vanish, and a visible small step is the
  // honest reading of the move; the floor is a chosen epsilon,
  // declared at graph scope just as DEFAULT_MAGNITUDE is. When
  // rho_A cannot be estimated (neither a neighbours section nor
  // usable profile support on A) the declared magnitude stands,
  // labelled 'declared-default'. The percentage is an output of
  // this computation, never an input; quantified moves never
  // reach here.
  function defaultStep(v,p,op){
   const alpha=op.magnitude??1,target=op.target.name||op.target;
   const declared=()=>{doseAdjustments.push({phrase:op.dosePhrase||'unquantified move',source:'default',target,prior:alpha,applied:alpha,method:'declared-default'});return alpha};
   if(rhoA===null)return declared();
   const a=hnorm(v),b=hnorm(p);
   if(!a||!b)return declared();
   const d=1-hdot(v,p)/(a*b);
   const applied=d<=0?1:Math.min(1,Math.max(DEFAULT_STEP_EPSILON,rhoA/d));
   doseAdjustments.push({phrase:op.dosePhrase||'unquantified move',source:'default',target,prior:alpha,applied,rho:rhoA,distance:d,relation:op.relation||(op.sign<0?'away':'toward'),method:'neighbourhood-step'});
   return applied;
  }
  function moveDose(v,p,op){return op.doseSource==='default'?defaultStep(v,p,op):contextualDose(v,p,op)}
  async function applyOps(v,ops){
   const scale=hnorm(v);
   for(const op of ops){
    if(op.combine==='scale'){const f=op.magnitude??1;for(let k=0;k<v.val.length;k++)v.val[k]*=f;for(let k=0;k<sigDim;k++)v.sig[k]*=f;continue}
    if(op.kind==='direction'||op.kind==='concept'||op.kind==='axis'){
     if(op.combine&&op.combine!=='add')throw Error('Semantic targets combine with + and -, not '+(op.combine==='hadamard'?'*':'/'));
     if(op.kind==='axis'){
      // The documented exception (see the section header): a push along
      // the popularity coordinate, not movement toward an area.
      const i=axisIndex(op.target);
      if(i<0)throw Error('Direction unavailable in this snapshot: '+op.target);
      const f=(op.magnitude??1)*scale;
      v.sig[i]+=op.sign*f;
      continue;
     }
     if(op.kind==='direction')operandAreas.add(op.target);
     const c=op.kind==='concept'?await conceptPoint(op.target):await areaCentroid(op.target);
     if(!c)throw Error('Direction unavailable in this snapshot: '+op.target);
     // Movement toward / away from the area's centroid: the step is the
     // differential against the running vector, so toward with
     // magnitude 1 lands exactly on the centroid.
     const f=moveDose(v,c,op)*(op.relation==='away'||(op.relation===undefined&&op.sign<0)?-1:1);
     moveToward(v,c,f);
     continue;
    }
    const p=op.kind==='expr'?await evalAST(op.target):await artistPoint(op.target);
    if(op.combine==='hadamard'){
     // Support intersection: an index absent from either side is a
     // zero coordinate, whose product is zero -- dropping it IS the
     // dense result. The signals part multiplies elementwise, as before.
     const idx=[],val=[];let i=0,j=0;
     while(i<v.idx.length&&j<p.idx.length){
      if(v.idx[i]===p.idx[j]){const r=v.val[i]*p.val[j];if(r!==0){idx.push(v.idx[i]);val.push(r)}i++;j++}
      else if(v.idx[i]<p.idx[j])i++;else j++;
     }
     v.idx=Uint32Array.from(idx);v.val=Float32Array.from(val);
     for(let k=0;k<sigDim;k++)v.sig[k]*=p.sig[k];
     hrenorm(v,scale);
    }
    else if(op.combine==='divide'){
     // The literal dense formula, restricted to the running vector's
     // support (dense coordinates outside it contribute 0/d = 0):
     // shared entries divide by p's value, unshared entries divide by
     // the +1e-6 clamp -- i.e. multiply by 1e6 -- and the
     // renormalisation to the entry scale then leaves the unshared
     // support dominant. In dense coordinates the clamp was dormant
     // (coordinates are essentially never near zero); with exact
     // sparse zeros, divide's character changes from a smooth ratio
     // to relative suppression of p's support. The formula itself is
     // preserved exactly -- the behaviour is a property of exact
     // zeros, not of the encoding -- and an evaluator fixture pins
     // it (scripts/arithmetic-test.js).
     let j=0;
     for(let i=0;i<v.idx.length;i++){
      while(j<p.idx.length&&p.idx[j]<v.idx[i])j++;
      const pv=j<p.idx.length&&p.idx[j]===v.idx[i]?p.val[j]:0;
      const d=Math.abs(pv)>1e-6?pv:(pv<0?-1e-6:1e-6);
      v.val[i]/=d;
     }
     for(let k=0;k<sigDim;k++){const pv=p.sig[k];const d=Math.abs(pv)>1e-6?pv:(pv<0?-1e-6:1e-6);v.sig[k]/=d}
     hrenorm(v,scale);
    }
    else if(op.kind==='artist'&&(op.relation==='toward'||op.relation==='away')){
     // Movement toward / away from the artist, not addition: the step is
     // the differential against the running vector, so toward with
     // magnitude 1 lands exactly on the artist's vector.
     const f=moveDose(v,p,op)*(op.relation==='toward'?1:-1);
     moveToward(v,p,f);
    }
    else{
     const f=op.sign*(op.magnitude??1);
     const u=spUnion(v,p,(a,b)=>a+f*b);v.idx=u.idx;v.val=u.val;
     for(let k=0;k<sigDim;k++)v.sig[k]+=f*p.sig[k];
    }
   }
   return v;
  }
  async function artistPoint(ref){const id=await resolveRef(ref);sources.add(id);return joint(id)}
  async function evalAST(node){
   let v;
   if(node.base.kind==='artist')v=await artistPoint(node.base.target);
   else{
    if(node.base.kind==='direction')operandAreas.add(node.base.target);
    v=node.base.kind==='concept'?await conceptPoint(node.base.target):await areaCentroid(node.base.target);
    if(!v)throw Error('Direction unavailable in this snapshot: '+node.base.target);
    v=hclone(v);
   }
   return applyOps(v,node.ops||[]);
  }
  // rho_A: the shared estimator at graph scope, fed by this
  // evaluation's batched joint vectors.
  const neighbourhoodScale=(id,vec)=>neighbourhoodScaleWith(ids=>jointMany(ids),id,vec);
  const baseID=await resolveRef(ast.base),baseVec=await joint(baseID);
  if(!hnorm(baseVec)){ioBlocks=null;return {available:true,results:[],pool:0,limited:!manifest.sections.neighbors,warnings:['That artist has no embedding in this snapshot.']}}
  rhoA=await neighbourhoodScale(baseID,baseVec);
  const origin=hclone(baseVec),v=await applyOps(baseVec,ast.ops||[]);
  phase('operands');stage='pool';
  // Neighbour search: exact cosine over the union of the operands'
  // precomputed neighbourhoods. Blends are dominated by their denser side;
  // that is the geometry, not a bug. (The full matrix stays an optional
  // load, per the design.)
  sources.add(baseID);
  const pool=new Set([baseID,...seedIDs]);
  if(!manifest.sections.neighbors){
   // Budget remote *blocks*, not vector dimensions. Mix strongest
   // support coordinates with each operand's witnessed neighbours.
   // Exact reranking uses the original vectors, not compressed doses.
   const support=[...v.idx.keys()].sort((a,b)=>v.val[b]-v.val[a]).slice(0,supN)
    .map(k=>v.idx[k]).filter(id=>id<manifest.stats.artist);
   const origins=[...new Set([...sources,...[...seedIDs].sort((a,b)=>a-b)])].slice(0,orgN);
   const topology=await rows('topology',origins);
   const lists=[support,...topology.map(row=>{
    const candidates=[...uniqueNeighbors(row||[],31).keys()];
    const stride=Math.max(1,Math.ceil(candidates.length/64));
    return candidates.filter((_,j)=>j%stride===0);
   })];
   const budget=supN,seenBlocks=new Set(),excluded=new Set([...sources,...seedIDs]);
   for(let j=0;j<supN;j++)for(const list of lists){
    const id=list[j];if(id===undefined||excluded.has(id))continue;
    const b=Math.floor(id/profileSection.block_size);
    if(!seenBlocks.has(b)&&seenBlocks.size>=budget)continue;
    seenBlocks.add(b);pool.add(id);
   }
  }
  if(manifest.sections.neighbors){
   const size=manifest.sections.neighbors.block_size;
   const ids=[...new Set([...sources,...seedIDs])],data=await blocks('neighbors',ids.map(src=>Math.floor(src/size)));
   for(let i=0;i<ids.length;i++){
    const src=ids[i];pool.add(src);
    const block=data[i],pos=src%size;
    let off=0;for(let r=0;r<pos;r++)off+=block.counts[r]||0;
    const count=block.counts[pos]||0,bytes=b64bytes(block.indices),ints=new Int32Array(bytes.buffer,0,bytes.length/4);
    for(let j=0;j<count;j++)pool.add(ints[off+j]);
   }
  }
  phase('pool');
  const exclude=new Set([...sources,...seedIDs]),cand=[...pool].filter(id=>!exclude.has(id)),rn=hnorm(v);
  prog({message:'Gathering candidates',unit:'artists',visited:cand.length});
  if(!rn){ioBlocks=null;return {available:true,results:[],pool:cand.length,limited:!manifest.sections.neighbors,warnings:[...warnings,'The expression evaluates to a zero vector.']}}
  const unit={idx:v.idx,val:v.val.map(x=>x/rn),sig:v.sig.map(x=>x/rn)};
  // Progressive results: the expression's own points (origin,
  // targets, concepts, the result) are fixed before scoring
  // starts, so they are built once here -- the final payload
  // below reuses the same array -- and projected into an anchor
  // frame (mdsFrame). Candidates scored later are extended into
  // that frame, so a provisional point's position never moves
  // once shown. The final payload still projects the full point
  // set exactly as before; the frame serves only the snapshots.
  const originArtist=(await artists([baseID]))[0],otherIDs=[...sources].filter(id=>id!==baseID),otherArtists=await artists(otherIDs);
  const staticPoints=[{...originArtist,root:true,role:'origin',vector:origin},
   ...await Promise.all(otherArtists.map(async(a,i)=>({...a,role:'target',vector:await joint(otherIDs[i])}))),
   ...[...concepts].map(([name,vector],i)=>({id:'concept:'+i,name,role:'concept',virtual:true,vector})),
   {id:'expression:result',name:'Result',role:'result',virtual:true,vector:v}];
  const frame=mdsFrame(staticPoints);
  const anchorPoints=staticPoints.map(({vector,...p},i)=>({...p,position:frame.coordinates[i]}));
  // A provisional snapshot of the scan so far, emitted as a
  // progress event the page renders early and grows: the best
  // candidates scored up to now, with their true cosines. First
  // at 40% of the pass, then every further 15 points of it, never
  // on the last batch (the real payload follows immediately),
  // and skipped when the leading set has not changed. A pass
  // scored against a truncated vector (fast mode's rough pass)
  // passes exact=true: its leaders are re-scored exactly against
  // the full result vector from this run's cached rows first, so
  // a shown score is never the rough pass's estimate.
  let partialFrac=0,partialKey='',partialOut=null;
  const emitPartial=async(out,done,total,label='Scoring candidates',exact=false)=>{
   if(out!==partialOut){partialOut=out;partialFrac=0;partialKey=''}
   const frac=total?done/total:0;
   if(frac<.4||done>=total||(partialFrac>0&&frac-partialFrac<.15))return;
   let lead=[...out].sort((a,b)=>b[1]-a[1]).slice(0,20)
    .map(([id,s])=>({id,s}));
   if(!lead.length)return;
   const vecs=await jointMany(lead.map(e=>e.id));
   lead=lead.map((e,i)=>({...e,vec:vecs[i]}));
   if(exact){
    lead=lead.map(e=>{const cn=hnorm(e.vec);return cn?{...e,s:hdot(unit,e.vec)/cn}:null}).filter(Boolean).sort((a,b)=>b.s-a.s);
    if(!lead.length)return;
   }
   const key=lead.map(e=>e.id).join(',');
   if(key===partialKey)return;
   partialFrac=frac;partialKey=key;
   const r4=x=>Math.round(x*10000)/10000,people=await artists(lead.map(e=>e.id));
   prog({partial:true,message:label,unit:'artists',visited:done,total,
    results:people.map((a,i)=>({...a,kind:'artist',score:r4(lead[i].s)})),
    projection:[...anchorPoints,
     ...people.map((a,i)=>({...a,role:'neighbor',score:r4(lead[i].s),position:mdsExtend(frame,staticPoints,lead[i].vec)}))]});
  };
  const scored=[];
  // One batch per group of 48 rows, with progress/cancellation between
  // groups. Batch block calls let the transport exploit its concurrency
  // and range coalescing instead of issuing a request per artist.
  const scoreWith=async(unitVec,ids,out,label='Scoring candidates',partial=null)=>{
   for(let i=0;i<ids.length;i+=48){
    prog({message:label,unit:'artists',visited:i,total:ids.length});
    const batch=await jointMany(ids.slice(i,i+48));
    for(let j=0;j<batch.length;j++){
     const cv=batch[j],cn=hnorm(cv);if(cn)out.push([ids[i+j],hdot(unitVec,cv)/cn]);
    }
    if(partial)await partial(out,Math.min(i+48,ids.length),ids.length);
   }
  };
  stage='scoring';
  if(fast){
   // Coarse pass: the result vector truncated to its strongest
   // profile entries (48 shipped, scaled by the expansion pref --
   // a funnel-width choice, not a data change: the blocks scored
   // against are the shared index, and the re-score below is exact
   // over the same vectors). The coarse ranking only decides who
   // earns a re-score, at the re-score depth pref (120 shipped);
   // reported scores are the re-score's true cosines.
   const coarseKeep=Math.round(48*expX);
   const keep=[...unit.idx.keys()].sort((a,b)=>Math.abs(unit.val[b])-Math.abs(unit.val[a])).slice(0,coarseKeep)
    .map(k=>[unit.idx[k],unit.val[k]]).sort((a,b)=>a[0]-b[0]);
   const coarseUnit={idx:Uint32Array.from(keep.map(p=>p[0])),val:Float32Array.from(keep.map(p=>p[1])),sig:unit.sig};
   const coarse=[];await scoreWith(coarseUnit,cand,coarse,'Scoring candidates (rough pass)',(out,done,total)=>emitPartial(out,done,total,'Scoring candidates (rough pass)',true));
   coarse.sort((a,b)=>b[1]-a[1]);
   await scoreWith(unit,coarse.slice(0,rescoreN).map(([id])=>id),scored,'Scoring candidates (final pass)',emitPartial);
  }else await scoreWith(unit,cand,scored,'Scoring candidates',emitPartial);
  phase('scoring');stage='finish';prog({message:'Finishing the map'});
  scored.sort((a,b)=>b[1]-a[1]);
  // Neighbourhood dispersion of the result, in the full space: the
  // RMS angle between the result direction and its closest
  // candidates (the scored values are cosines to the result, so
  // each angle is acos of a score). It is the honesty check on a
  // result in sparse territory -- a wide angle means the nearest
  // neighbours barely agree on a direction. Uses the top 10, or
  // only those above the results list's relevance floor (a quarter
  // of the top score) when fewer than 10 clear it.
  let dispersion=null;
  if(scored.length){
   const near=scored.slice(0,10).filter(([,s])=>s>=scored[0][1]*.25);
   if(near.length){
    const rms=Math.sqrt(near.reduce((sum,[,s])=>sum+Math.acos(Math.min(1,Math.max(-1,s)))**2,0)/near.length);
    dispersion={halfAngle:Math.round(rms*180/Math.PI),neighbours:near.length};
   }
  }
  const top=scored.slice(0,20),people=await artists(top.map(([id])=>id)),topVectors=await jointMany(top.map(([id])=>id));
  const points=[...staticPoints,
   ...people.map((a,i)=>({...a,role:'neighbor',score:top[i][1],vector:topVectors[i]}))];
  // Word fill (see descriptorFillPoints above): the word
  // class of the projection's neighbourhood. Descriptor
  // blends scored against the result with the same joint
  // cosine as everything else here, positive only, capped at
  // FILL_WORD_CAP, the expression's own operands excluded
  // exactly as the mixed-class merge below excludes them.
  // Tierless, like the computed neighbourhood's artists --
  // the Words density slider governs them. The results list
  // is untouched: fill lives in the projection only.
  stage='words';
  if(!fast){
   const exclude=new Set([...operandPhrases,...[...operandAreas].map(phraseNorm)]);
   const fillScored=[];
   for(const f of await fillWordPoints(directions,exclude,prog)){
    const s=cosOf(v,f.point);
    if(s>0)fillScored.push([f,s]);
   }
   fillScored.sort((a,b)=>b[1]-a[1]||(a[0].key<b[0].key?-1:1));
   for(const [f,s] of fillScored.slice(0,FILL_WORD_CAP))
    points.push({id:'nb-phrase:'+f.key,name:f.key,role:'neighbor',kind:'word',virtual:true,score:Math.round(s*10000)/10000,exploratory:true,anchorSimilarity:Math.round(f.similarity*10000)/10000,weakAnchor:f.weakAnchor,vector:f.point});
  }
  // Area affiliation for the projection: each displayed point's
  // strongest area, by the same joint cosine used everywhere else,
  // over the direction centroids (areaCentroid caches them; the
  // mixed-class merge below reuses the same cache). The floor is
  // the measured between-area mean cosine (~0.045,
  // GEOMETRY-VALIDATION): a point under it belongs to no area the
  // map should shade. The evaluator attaches the label only --
  // renderers decide how (or whether) to draw it.
  stage='areas';
  const areaNames=Object.keys(directions);
  if(areaNames.length){
   const cents=await Promise.all(areaNames.map(async name=>[name,await areaCentroid(name)]));
   for(const p of points){
    const pn=hnorm(p.vector);if(!pn)continue;
    let best=null,bs=.05;
    for(const [name,c] of cents){if(!c)continue;const cn=hnorm(c);if(!cn)continue;const s=hdot(p.vector,c)/(pn*cn);if(s>bs){bs=s;best=name}}
    if(best){p.area=best;p.areaScore=Math.round(bs*10000)/10000}
   }
  }
  const projection=projectPoints(points);
  // Mixed-class results: genre areas and phrase points are the
  // same class of object as artist points in this space, so they
  // are scored with the same joint cosine and merged into the one
  // list by score alone -- no quotas, no class boosting. Areas are
  // scored exhaustively (every direction's centroid, not the
  // artist candidate funnel); phrases likewise, via the
  // inspector's loader for the published points. The expression's
  // own operands are excluded, as artist operands already are:
  // direction targets, concept surfaces, and the areas a concept
  // blended over are inputs, not answers.
  const round4=x=>Math.round(x*10000)/10000;
  const merged=people.map((a,i)=>({...a,kind:'artist',score:round4(top[i][1])}));
  const areaList=Object.keys(directions);
  for(let ai=0;ai<areaList.length;ai++){
   if(ai%8===0)prog({message:'Building genre areas',unit:'areas',visited:ai,total:areaList.length});
   const name=areaList[ai];
   if(operandAreas.has(name))continue;
   const c=await areaCentroid(name),cn=c?hnorm(c):0;
   if(cn)merged.push({kind:'genre',name,score:round4(hdot(unit,c)/cn)});
  }
  const phrasePoints=await inspectPhrases();
  if(phrasePoints){
   const operandSurfaces=new Set([...operandAreas].map(phraseNorm));
   for(const p of phrasePoints){
    if(operandPhrases.has(p.key)||operandSurfaces.has(p.key))continue;
    const cn=hnorm(p.point);
    if(cn)merged.push({kind:'word',name:p.key,score:round4(hdot(unit,p.point)/cn)});
   }
  }
  merged.sort((a,b)=>b.score-a.score);
  phase('finish');stage='finish';prog({message:'Finishing the map'});ioBlocks=null;
  return {available:true,results:merged.slice(0,20),pool:cand.length,limited:!manifest.sections.neighbors,...(fast?{approximate:true}:{}),warnings,doseAdjustments,groundings,projection,dispersion,timing};
 }
 // Disclosure floor for grounder blends, shared by arithmetic()'s
 // grounding records and the inspector's exploratory fallback
 // below: a blend whose best area similarity falls under it is
 // flagged weak and disclosed, never silently trusted. The gated
 // quantity is the grounder's top-area cosine (the max over the
 // area's name/alias/descriptor anchor points), and the gate is
 // applied to the value as displayed -- the similarity rounded to
 // the nearest percent -- so the disclosure line fires exactly
 // when the displayed similarity is below the floor, never at a
 // displayed 60% that merely rounds up to it.
 const ANCHOR_DISCLOSURE_FLOOR=.6;
 const weakAnchorFor=similarity=>Math.round(similarity*100)<Math.round(ANCHOR_DISCLOSURE_FLOOR*100);
 // --- Cross-class inspector ---
 // For any entity -- artist, area, phrase -- the lists that separate
 // it from the others, in the vocabulary of the other classes: an
 // area's most distinctive words (cosine to the area minus the word's
 // best cosine to any other area, so a word near every area earns
 // nothing), a word's areas and artists, an artist's words and areas.
 // Everything is computed from the same published sections as
 // arithmetic(): artist points and seed centroids as there, phrase
 // points from the phrases section. Centroids, phrase points and
 // artist vectors are cached in the closure -- an inspector session
 // computes each at most once. Artist lists for areas and phrases
 // come from support-derived candidates scored exactly (the same
 // candidate discipline the tab discloses for neighbour search);
 // word and area lists for an artist, and area lists for a phrase,
 // are scored against every published point / centroid, globally.
 const inspectState={vectors:new Map(),areas:new Map(),phrases:null};
 const inspectSig=()=>{const info=manifest.embeddings||{},scale=info.signals?.nn_scale,use=!!(manifest.sections.signals&&typeof scale==='number');return {use,scale:use?scale:0,dim:use?(manifest.sections.signals.dim||(info.signals?.fields||[]).length):0}};
 const cosOf=(a,b)=>{const na=hnorm(a),nb=hnorm(b);return na&&nb?hdot(a,b)/(na*nb):0};
 // Inspector fallback for a phrase with no published point: the
 // grounder's exploratory blend over areas, for display only. It
 // is a sketch of where the phrase leans, never a position -- it
 // does not enter arithmetic() or the mixed-class results. Null
 // when the grounder has nothing either (no blend, or a best area
 // similarity that is absent or zero): the true no-evidence case,
 // which keeps the plain dead-end message.
 async function exploratoryBlend(surface,directions){
  if(!groundConcept)return null;
  let report;
  try{report=await groundConcept(surface,directions)}catch{return null}
  const similarity=report?.similarity;
  if(!Number.isFinite(similarity)||similarity<=0)return null;
  const areas=(report.areas||[]).filter(a=>a&&Number.isFinite(a.weight)&&a.weight>0)
   .map(a=>({name:a.name,weight:Math.round(a.weight*10000)/10000})).sort((x,y)=>y.weight-x.weight);
  if(!areas.length)return null;
  return {similarity,weakAnchor:weakAnchorFor(similarity),areas};
 }
 async function inspectVector(id){
  if(inspectState.vectors.has(id))return hclone(inspectState.vectors.get(id));
  const {use,scale,dim}=inspectSig(),ps=manifest.sections.profile_embedding,ss=use?manifest.sections.signals.block_size:1;
  const [pb,sb]=await Promise.all([blocks('profile_embedding',[Math.floor(id/ps.block_size)]),use?blocks('signals',[Math.floor(id/ss)]):[]]);
  const p=sparseRow('profile_embedding',id,pb[0]),sig=use?embeddingRow('signals',id,sb[0]):new Float32Array(0);
  if(use)for(let k=0;k<dim;k++)sig[k]*=scale;
  const v={idx:p.idx,val:p.val,sig};
  inspectState.vectors.set(id,v);
  return hclone(v);
 }
 // Typing-time warm-up (best-effort, results-neutral): resolve the
 // expression's operand artists and pull the blocks a Compute will
 // need -- their profile/signals rows and their precomputed
 // neighbours block -- into the range store's caches, plus the
 // phrases section the mixed-class merge reads. Anything that
 // fails to resolve is skipped; a warm call never throws and
 // never changes what a later compute returns.
 async function warmArtists(values){
  const ps=manifest.sections.profile_embedding;
  if(!ps||ps.encoding!=='sparse-topk-b64')return;
  const jobs=[];
  for(const value of values||[]){
   jobs.push((async()=>{
    let id;try{id=await resolve(value)}catch{return}
    const want=[blocks('profile_embedding',[Math.floor(id/ps.block_size)])];
    if(manifest.sections.signals)want.push(blocks('signals',[Math.floor(id/manifest.sections.signals.block_size)]));
    if(manifest.sections.neighbors)want.push(blocks('neighbors',[Math.floor(id/manifest.sections.neighbors.block_size)]));
    await Promise.all(want);
   })());
  }
  await Promise.all(jobs);
  try{await inspectPhrases()}catch{}
 }
 async function inspectPhrases(){
  if(inspectState.phrases!==null)return inspectState.phrases;
  const section=manifest.sections.phrases;
  if(!section||section.encoding!=='sparse-topk-b64'||!Array.isArray(section.keys)){inspectState.phrases=false;return false}
  const size=section.block_size,count=Math.ceil(section.keys.length/size),{use,scale,dim}=inspectSig();
  const data=await blocks('phrases',Array.from({length:count},(_,i)=>i)),out=[];
  for(let b=0;b<count;b++){
   const block=data[b];if(!block)continue;
   for(let pos=0;pos<block.counts.length;pos++){
    const row=b*size+pos;if(row>=section.keys.length)break;
    const p=sparseRow('phrases',row,block),sig=new Float32Array(dim);
    if(use&&block.sig_dim){const ints=new Int8Array(b64bytes(block.sig_data).buffer),sscale=block.sig_scales[pos]||0;for(let k=0;k<Math.min(dim,block.sig_dim);k++)sig[k]=ints[pos*block.sig_dim+k]*sscale*scale}
    out.push({key:section.keys[row],point:{idx:p.idx,val:p.val,sig},anchors:block.anchors[pos]||0,blend:block.blend[pos]||[]});
   }
  }
  inspectState.phrases=out;return out;
 }
 async function inspectArea(name,directions,progress){
  if(inspectState.areas.has(name))return inspectState.areas.get(name);
  const seeds=directions?.[name]?.seeds||[];
  let centroid=null;
  if(seeds.length){
   const {dim}=inspectSig(),ids=(await Promise.all(seeds.map(async seed=>{try{return await resolve(seed,progress)}catch{return null}}))).filter(id=>id!==null);
   let acc=null;const sig=new Float32Array(dim);let used=0;
   for(const id of ids){
    const v=await inspectVector(id);
    if(!hnorm(v))continue;
    acc=acc?spUnion(acc,v,(x,y)=>x+y):v;
    for(let k=0;k<dim;k++)sig[k]+=v.sig[k];used++;
   }
   if(used){
    for(let k=0;k<acc.val.length;k++)acc.val[k]/=used;
    for(let k=0;k<dim;k++)sig[k]/=used;
    centroid={idx:acc.idx,val:acc.val,sig};
   }
  }
  inspectState.areas.set(name,centroid);
  return centroid;
 }
 async function inspectArtists(point,extra=[]){
  const cand=new Set(extra),order=[...point.idx.keys()].sort((a,b)=>point.val[b]-point.val[a]).slice(0,96);
  for(const k of order){const id=point.idx[k];if(id<manifest.stats.artist)cand.add(id)}
  const scored=[];
  for(const id of cand){const v=await inspectVector(id);if(hnorm(v))scored.push([id,cosOf(point,v)])}
  scored.sort((a,b)=>b[1]-a[1]);
  const top=scored.slice(0,10),people=await artists(top.map(([id])=>id));
  return people.map((a,i)=>({...a,score:Math.round(top[i][1]*10000)/10000}));
 }
 // Suggestion context for one base artist: rho_A and, per catalog
 // direction, the cosine distance from the base point to the area
 // centroid and the step alpha the evaluator's defaultStep would
 // take toward it (alpha = rho_A / d, capped at 1, floored at
 // DEFAULT_STEP_EPSILON -- the same formula, so a suggestion and
 // the compute it leads to agree). The arithmetic tab's dropdown
 // chooses its magnitude rungs and target suggestions against
 // these measured values. Nothing here runs per keystroke: the
 // client fetches the context once per resolved base and caches
 // it, and the centroids ride the inspector's cache above.
 async function arithContext(baseRef,directions={}){
  const profileSection=manifest.sections.profile_embedding;
  if(!profileSection||profileSection.encoding!=='sparse-topk-b64')return {available:false,reason:'not-published'};
  const id=await resolve(baseRef),vec=await inspectVector(id),round=x=>Math.round(x*10000)/10000;
  if(!hnorm(vec))return {available:true,rho:null,dirs:{}};
  const rho=await neighbourhoodScaleWith(ids=>Promise.all(ids.map(x=>inspectVector(x))),id,vec);
  const dirs={};
  for(const name of Object.keys(directions||{})){
   const c=await inspectArea(name,directions);
   if(!c)continue;
   const d=1-cosOf(vec,c);
   dirs[name]={d:round(d),alpha:rho===null?null:round(d<=0?1:Math.min(1,Math.max(DEFAULT_STEP_EPSILON,rho/d)))};
  }
  return {available:true,rho:rho===null?null:round(rho),dirs};
 }
 // --- Bracketed placement ---
 // A bracketed array ([Beck, Jorge Oliva, garage rock]) is a
 // first-class semantic value: a SET of points, placed together
 // and compared, never an expression -- nothing is added, moved
 // or averaged. Inside an array a BARE item is language: it
 // resolves as a word or phrase (a published phrase point, else
 // the grounder blend the expression path uses, disclosed as
 // exploratory with its anchor similarity) -- even when the item
 // happens to name an artist or a genre exactly, because in an
 // array the words are the operands. The prefixes are the only
 // way to force the other classes: `artist:NAME` resolves the
 // artist, `genre:NAME` the genre area. An item no route can
 // place is reported by name in `unresolved`, never silently
 // dropped. The payload carries each point's area affiliations
 // (the same joint cosine arithmetic() attaches to projection
 // points), the pairwise differentials over those affiliations,
 // the set's own centroid affiliations and spread (an array's
 // centre and dispersion are meaningful in this space), the
 // links that keep placed points from arriving alone: pairs at
 // or above PLACEMENT_LINK_FLOOR are linked, and any point with
 // no such pair keeps its single strongest link, marked weak,
 // so no point renders as a lone dot unexplained -- and the
 // set's NEIGHBOURHOOD: the nearest artist and word points to
 // the placed points and their centroid, so a placed set does
 // not render in a vacuum. Neighbourhood points carry a growth
 // tier (see PLACEMENT_NB_TIERS); the client reveals one tier
 // per Grow press.
 const PLACEMENT_LINK_FLOOR=.1;
 // Neighbourhood size rule: candidates are the placed points'
 // and the centroid's precomputed neighbours (when the snapshot
 // publishes a neighbours section) unioned with their strongest
 // profile support columns -- the inspector's candidate
 // discipline -- scored exactly by their best joint cosine to
 // any placed point or the centroid, kept positive-only, and
 // dealt into growth tiers by rank: artists 4 / +6 / +30
 // (cumulative 4, 10, 40), words 1 / +3 / +8 (cumulative 1, 4,
 // 12) -- published phrase points first, topped up with
 // descriptor blends (see descriptorFillPoints) when the
 // published words run short or no phrases section exists.
 const PLACEMENT_NB_TIERS=[4,10,40],PLACEMENT_NB_WORD_TIERS=[1,4,12];
 const nbTier=(rank,caps)=>rank<caps[0]?0:rank<caps[1]?1:2;
 // The grounder blend as a POINT for placement: the same report
 // conceptPoint() consumes for expressions, built here from the
 // inspector's cached area centroids. A blend-placed point is a
 // sketch, disclosed as exploratory with its anchor similarity
 // and weak-anchor flag -- never silently a published point.
 // Refusal is the conceptPoint rule: no usable blend (similarity
 // absent or zero, or no area with profile evidence) is no point.
 async function placementBlend(surface,directions){
  if(!groundConcept)return null;
  let report;
  try{report=await groundConcept(surface,directions)}catch{return null}
  const similarity=report?.similarity;
  if(!Number.isFinite(similarity)||similarity<=0)return null;
  const {dim}=inspectSig();
  let acc=null,total=0;const sig=new Float32Array(dim),used=[];
  for(const area of report.areas||[]){
   if(!(area?.weight>0&&Number.isFinite(area.weight)))continue;
   const c=await inspectArea(area.name,directions);
   if(!c||!hnorm(c))continue;
   const p=hclone(c);
   for(let i=0;i<p.val.length;i++)p.val[i]*=area.weight;
   acc=acc?spUnion(acc,p,(x,y)=>x+y):p;
   for(let k=0;k<dim;k++)sig[k]+=area.weight*c.sig[k];
   total+=area.weight;used.push({name:area.name,weight:Math.round(area.weight*10000)/10000});
  }
  if(!acc||!total)return null;
  for(let i=0;i<acc.val.length;i++)acc.val[i]/=total;
  for(let k=0;k<dim;k++)sig[k]/=total;
  const point={idx:acc.idx,val:acc.val,sig};
  if(!hnorm(point))return null;
  return {point,similarity,weakAnchor:weakAnchorFor(similarity),areas:used};
 }
 // --- Descriptor word fill ---
 // The dictionary the snapshot may not publish: a build with
 // no phrases section carries no word points at all, so
 // projections fill with artists alone and the word class is
 // empty on the map. The lexicon's descriptor inventory --
 // the directions' descriptor lists, 454 distinct surfaces in
 // the shipped catalog -- is already client-side (the worker's
 // concept catalog), and every descriptor can be given the
 // placement blend treatment above: a grounder blend over
 // area centroids, disclosed as exploratory with its anchor
 // similarity, never posing as a published point. The blends
 // are deterministic per directions catalog, so they are
 // built once and cached in the closure (keyed by a signature
 // of the catalog's seeds and descriptors); scoring them
 // against a projection's focus is then one sparse cosine
 // each. Published phrase points WIN: a descriptor whose
 // normalised key has a published point is never filled --
 // the published point serves it, exactly as before.
 const FILL_WORD_CAP=12;
 let fillCache=null;
 function descriptorInventory(directions){
  const byKey=new Map();
  for(const dir of Object.values(directions||{}))
   for(const surface of dir?.descriptors||[]){
    const key=phraseNorm(surface);
    if(key&&!byKey.has(key))byKey.set(key,surface);
   }
  return byKey;
 }
 async function descriptorFillPoints(directions,progress){
  const inventory=descriptorInventory(directions);
  if(!inventory.size)return [];
  const signature=JSON.stringify(Object.keys(directions||{}).sort().map(name=>[name,directions[name]?.seeds||[],directions[name]?.descriptors||[]]));
  if(fillCache?.signature===signature)return fillCache.points;
  const points=[];let wi=0;
  for(const [key,surface] of inventory){
   if(progress&&wi%24===0)progress({message:'Placing words',unit:'words',visited:wi,total:inventory.size});
   wi++;
   const blend=await placementBlend(surface,directions);
   if(blend)points.push({key,point:blend.point,similarity:blend.similarity,weakAnchor:blend.weakAnchor});
  }
  fillCache={signature,points};
  return points;
 }
 // The fill candidates for one projection: every descriptor
 // blend minus the words a published point already serves
 // (dedupe by normalised key) and minus the caller's
 // exclusions (operands, placed points -- inputs, not fill).
 async function fillWordPoints(directions,exclude,progress){
  const published=await inspectPhrases();
  const publishedKeys=published?new Set(published.map(p=>p.key)):null;
  const all=await descriptorFillPoints(directions,progress);
  return all.filter(f=>!(publishedKeys&&publishedKeys.has(f.key))&&!exclude.has(f.key));
 }
 async function placement(values,directions={},progress=()=>{}){
  const profileSection=manifest.sections.profile_embedding;
  if(!profileSection||profileSection.encoding!=='sparse-topk-b64')return {available:false,reason:'not-published'};
  const round=x=>Math.round(x*10000)/10000;
  const areaByKey=new Map();
  for(const [name,dir] of Object.entries(directions||{}))
   for(const alias of [name,...(dir?.aliases||[]),...(dir?.phrase?[dir.phrase]:[])])areaByKey.set(norm(alias),name);
  const items=[],unresolved=[],duplicates=[],seen=new Set();
  for(const raw of values||[]){
   const input=String(raw).trim();if(!input)continue;
   const pm=input.match(/^(artist|genre)\s*:\s*/i),force=pm?pm[1].toLowerCase():null,name=pm?input.slice(pm[0].length).trim():input;
   let placed=null;
   if(force==='artist'&&name){
    try{
     const id=await resolve(name,progress),v=await inspectVector(id);
     if(hnorm(v)){const a=(await artists([id]))[0];placed={input,name:a.name,kind:'artist',ordinal:id,point:{...a,role:'placed',kind:'artist',vector:v}}}
    }catch{}
   }
   if(!placed&&force==='genre'&&name){
    const canon=areaByKey.get(norm(name));
    if(canon){const c=await inspectArea(canon,directions,progress);if(c&&hnorm(c))placed={input,name:canon,kind:'genre',point:{id:'placed-area:'+canon,name:canon,role:'placed',kind:'genre',virtual:true,vector:c}}}
   }
   if(!placed&&!force){
    const phrases=await inspectPhrases(),hit=phrases?phrases.find(p=>p.key===phraseNorm(input)):null;
    if(hit&&hnorm(hit.point))placed={input,name:hit.key,kind:'word',anchors:hit.anchors,point:{id:'placed-phrase:'+hit.key,name:hit.key,role:'concept',kind:'word',virtual:true,vector:hclone(hit.point)}};
    if(!placed){
     const blend=await placementBlend(input,directions);
     if(blend)placed={input,name:phraseNorm(input),kind:'word',exploratory:true,anchorSimilarity:round(blend.similarity),weakAnchor:blend.weakAnchor,blend:blend.areas,point:{id:'placed-phrase:'+phraseNorm(input),name:phraseNorm(input),role:'concept',kind:'word',virtual:true,vector:blend.point}};
    }
   }
   if(!placed){unresolved.push(input);continue}
   if(seen.has(placed.point.id)){duplicates.push(input);continue}
   seen.add(placed.point.id);items.push(placed);
  }
  // Affiliations: every placed point against every area centroid.
  const cents=[];
  for(const name of Object.keys(directions||{})){const c=await inspectArea(name,directions,progress);if(c)cents.push([name,c])}
  for(const it of items){
   it.aff=cents.map(([name,c])=>({name,score:round(cosOf(it.point.vector,c))})).sort((a,b)=>b.score-a.score);
   it.areas=it.aff.slice(0,3);
   const top=it.aff[0];
   if(top&&top.score>.05){it.point.area=top.name;it.point.areaScore=top.score}
  }
  // Pairwise cosines, the links drawn from them, and the
  // not-alone guarantee over the placed set.
  const pairs=[],links=[],linked=new Set();
  for(let i=0;i<items.length;i++)for(let j=i+1;j<items.length;j++){
   const s=round(cosOf(items[i].point.vector,items[j].point.vector));
   pairs.push({from:items[i].point.id,to:items[j].point.id,score:s});
   if(s>=PLACEMENT_LINK_FLOOR){links.push({from:items[i].point.id,to:items[j].point.id,score:s,weak:false});linked.add(items[i].point.id);linked.add(items[j].point.id)}
  }
  for(const it of items){
   if(linked.has(it.point.id)||items.length<2)continue;
   const best=pairs.filter(p=>p.from===it.point.id||p.to===it.point.id).sort((a,b)=>b.score-a.score)[0];
   if(best){links.push({from:best.from,to:best.to,score:best.score,weak:true});linked.add(it.point.id)}
  }
  // Comparative readout: per pair, the areas where the two
  // points' affiliations differ most (at least a percentage
  // point, top two per pair). Past six points the pairs explode,
  // so each later point is compared against the first instead.
  const pairIdx=[];
  if(items.length<=6)for(let i=0;i<items.length;i++)for(let j=i+1;j<items.length;j++)pairIdx.push([i,j]);
  else for(let j=1;j<items.length;j++)pairIdx.push([0,j]);
  const comparisons=[];
  for(const [i,j] of pairIdx){
   const a=items[i],b=items[j],am=new Map(a.aff.map(x=>[x.name,x.score])),bm=new Map(b.aff.map(x=>[x.name,x.score]));
   const diffs=[...new Set([...am.keys(),...bm.keys()])].map(name=>({a:a.name,b:b.name,area:name,delta:round((am.get(name)||0)-(bm.get(name)||0))}))
    .filter(d=>Math.abs(d.delta)>=.01).sort((x,y)=>Math.abs(y.delta)-Math.abs(x.delta)).slice(0,2);
   comparisons.push(...diffs);
   if(comparisons.length>=12)break;
  }
  comparisons.length=Math.min(comparisons.length,12);
  // The set as a value: its centroid's affiliations and the
  // RMS angle of the points around that centroid.
  let centroid=null,spread=null,centroidPoint=null;
  if(items.length){
   let acc=null;const sigDim=items[0].point.vector.sig.length,sig=new Float32Array(sigDim);
   for(const it of items){const v=it.point.vector;acc=acc?spUnion(acc,v,(x,y)=>x+y):hclone(v);for(let k=0;k<sigDim;k++)sig[k]+=v.sig[k]}
   for(let k=0;k<acc.val.length;k++)acc.val[k]/=items.length;
   for(let k=0;k<sigDim;k++)sig[k]/=items.length;
   const c={idx:acc.idx,val:acc.val,sig};
   if(hnorm(c)){
    centroidPoint=c;
    centroid={areas:cents.map(([name,cc])=>({name,score:round(cosOf(c,cc))})).sort((a,b)=>b.score-a.score).slice(0,3)};
    if(items.length>1){
     const rms=Math.sqrt(items.reduce((sum,it)=>sum+Math.acos(Math.min(1,Math.max(-1,cosOf(it.point.vector,c))))**2,0)/items.length);
     spread=Math.round(rms*180/Math.PI);
    }
   }
  }
  // Neighbourhood: the nearest artists and published words to
  // the placed points and their centroid, so the set renders
  // inside its region of the space instead of in a vacuum.
  // Candidates: each placed artist's precomputed neighbours
  // (when the snapshot publishes them) unioned with the
  // strongest support columns of every source point -- support
  // columns are artist ordinals in this geometry -- capped at
  // 512, then scored exactly by best joint cosine to a placed
  // point or the centroid. Placed artists are the set, not its
  // neighbourhood, and are excluded; only positive scores are
  // neighbourhood. Each point carries the placed point it sits
  // nearest (its drawn link) and its growth tier.
  const nbPoints=[];
  if(items.length){
   const placedOrdinals=new Set(items.filter(it=>it.ordinal!==undefined).map(it=>it.ordinal));
   const placedKeys=new Set(items.filter(it=>it.kind==='word').map(it=>it.name));
   const sources=items.map(it=>it.point.vector);if(centroidPoint)sources.push(centroidPoint);
   const cand=new Set();
   if(manifest.sections.neighbors){
    const size=manifest.sections.neighbors.block_size,srcs=[...placedOrdinals];
    const data=await blocks('neighbors',srcs.map(src=>Math.floor(src/size)));
    srcs.forEach((src,i)=>{
     const block=data[i];if(!block)return;
     const pos=src%size;let off=0;for(let r=0;r<pos;r++)off+=block.counts[r]||0;
     const count=block.counts[pos]||0,bytes=b64bytes(block.indices),ints=new Int32Array(bytes.buffer,0,bytes.length/4);
     for(let j=0;j<count;j++)cand.add(ints[off+j]);
    });
   }
   for(const src of sources){
    const order=[...src.idx.keys()].sort((a,b)=>src.val[b]-src.val[a]).slice(0,96);
    for(const k of order){const id=src.idx[k];if(id<manifest.stats.artist)cand.add(id)}
   }
   for(const id of placedOrdinals)cand.delete(id);
   const scoredNb=[];
   for(const id of [...cand].slice(0,512)){
    const v=await inspectVector(id);if(!hnorm(v))continue;
    let best=0,near=null;
    for(const it of items){const s=cosOf(v,it.point.vector);if(s>best){best=s;near=it.point.id}}
    if(centroidPoint){const s=cosOf(v,centroidPoint);if(s>best)best=s}
    if(best>0&&near)scoredNb.push({id,score:best,near,vector:v});
   }
   scoredNb.sort((a,b)=>b.score-a.score||a.id-b.id);
   const nbArtists=scoredNb.slice(0,PLACEMENT_NB_TIERS[2]),people=await artists(nbArtists.map(e=>e.id));
   nbArtists.forEach((e,i)=>{
    const p={...people[i],kind:'artist',role:'neighbor',score:round(e.score),tier:nbTier(i,PLACEMENT_NB_TIERS),near:e.near,vector:e.vector};
    nbPoints.push(p);
   });
   const phrases=await inspectPhrases();
   // The word neighbourhood, published first: published
   // phrase points keep the ranks their scores earn, exactly
   // as before, and descriptor word fill (see
   // descriptorFillPoints) tops up the slots of the same
   // growth tiers they leave -- so a snapshot with no phrases
   // section still gets its 1 / 4 / 12 words, as disclosed
   // blends, and a snapshot with one behaves as it always
   // did unless its published words run short. Fill is
   // scored like the published words: best joint cosine to
   // any placed point, positive only.
   const wordNb=[];
   if(phrases){
    const scoredP=[];
    for(const p of phrases){
     if(placedKeys.has(p.key))continue;
     let best=0,near=null;
     for(const it of items){const s=cosOf(p.point,it.point.vector);if(s>best){best=s;near=it.point.id}}
     if(best>0&&near)scoredP.push({key:p.key,score:best,near,point:p.point,anchors:p.anchors});
    }
    scoredP.sort((a,b)=>b.score-a.score);
    for(const e of scoredP)
     wordNb.push({id:'nb-phrase:'+e.key,name:e.key,role:'neighbor',kind:'word',virtual:true,score:round(e.score),near:e.near,anchors:e.anchors,vector:hclone(e.point)});
   }
   {
    const exclude=new Set([...placedKeys,...items.map(it=>phraseNorm(it.name))]);
    const scoredF=[];
    for(const f of await fillWordPoints(directions,exclude)){
     let best=0,near=null;
     for(const it of items){const s=cosOf(f.point,it.point.vector);if(s>best){best=s;near=it.point.id}}
     if(best>0&&near)scoredF.push({key:f.key,score:best,near,point:f.point,similarity:f.similarity,weakAnchor:f.weakAnchor});
    }
    scoredF.sort((a,b)=>b.score-a.score||(a.key<b.key?-1:1));
    for(const e of scoredF)
     wordNb.push({id:'nb-phrase:'+e.key,name:e.key,role:'neighbor',kind:'word',virtual:true,score:round(e.score),near:e.near,exploratory:true,anchorSimilarity:round(e.similarity),weakAnchor:e.weakAnchor,vector:hclone(e.point)});
   }
   wordNb.slice(0,PLACEMENT_NB_WORD_TIERS[2]).forEach((p,i)=>{p.tier=nbTier(i,PLACEMENT_NB_WORD_TIERS);nbPoints.push(p)});
   // Neighbourhood points carry area affiliations like placed
   // points, so the area shading treats them as citizens.
   for(const p of nbPoints){
    let top=null;
    for(const [name,c] of cents){const s=cosOf(p.vector,c);if(!top||s>top.score)top={name,score:s}}
    if(top&&top.score>.05){p.area=top.name;p.areaScore=round(top.score)}
   }
  }
  const neighbourhood={artists:nbPoints.filter(p=>p.kind==='artist').length,words:nbPoints.filter(p=>p.kind==='word').length,fillWords:nbPoints.filter(p=>p.kind==='word'&&p.exploratory).length,points:nbPoints.length};
  const projection=projectPoints([...items.map(it=>it.point),...nbPoints]);
  return {available:true,placement:true,items:items.map(({point,aff,ordinal,...rest})=>({...rest,id:point.id})),unresolved,duplicates,pairs,links,comparisons,centroid,spread,neighbourhood,projection};
 }
 async function inspect(req,directions={},progress=()=>{}){
  const profileSection=manifest.sections.profile_embedding;
  if(!profileSection||profileSection.encoding!=='sparse-topk-b64')return {available:false,reason:'not-published'};
  const phrases=await inspectPhrases(),phrasesAvailable=!!phrases;
  const allAreas=async()=>{
   const out=new Map();
   for(const name of Object.keys(directions||{})){const c=await inspectArea(name,directions,progress);if(c)out.set(name,c)}
   return out;
  };
  const round=x=>Math.round(x*10000)/10000;
  if(req.kind==='artist'){
   const id=await resolve(req.id||req.name,progress),v=await inspectVector(id),me=(await artists([id]))[0];
   const words=phrasesAvailable?phrases.map(p=>({phrase:p.key,score:round(cosOf(v,p.point))})).sort((a,b)=>b.score-a.score).slice(0,10):[];
   const areas=await allAreas(),areaList=[...areas].map(([name,c])=>({name,score:round(cosOf(v,c))})).sort((a,b)=>b.score-a.score).slice(0,10);
   return {available:true,kind:'artist',name:me?.name||req.name,phrasesAvailable,words,areas:areaList};
  }
  if(req.kind==='area'){
   const c=await inspectArea(req.name,directions,progress);
   if(!c)return {available:true,kind:'area',name:req.name,found:false,phrasesAvailable};
   const areas=await allAreas();
   const words=phrasesAvailable?phrases.map(p=>{
    let best=-Infinity;
    for(const [name,other] of areas){if(name===req.name)continue;const s=cosOf(p.point,other);if(s>best)best=s}
    const own=cosOf(p.point,c);
    return {phrase:p.key,score:round(own-(best===-Infinity?0:best)),cos:round(own)};
   }).sort((a,b)=>b.score-a.score).slice(0,10):[];
   const seedIds=(await Promise.all((directions[req.name]?.seeds||[]).map(async s=>{try{return await resolve(s,progress)}catch{return null}}))).filter(x=>x!==null);
   // The area's ingredients: its defining exemplars -- the lexicon's
   // definingSample for the concept (compiled into directions.json's
   // seeds from data/phrase-grounding/genres.json via
   // exemplars-mbid.json) -- resolved to names. These are the exact
   // artists whose rows the centroid above is the mean of.
   const seedArtists=await artists(seedIds);
   const exemplars=seedArtists.map(a=>({id:a.id,name:a.name}));
   return {available:true,kind:'area',name:req.name,found:true,phrasesAvailable,words,artists:await inspectArtists(c,seedIds),exemplars};
  }
  if(req.kind==='phrase'){
   const hit=phrasesAvailable?phrases.find(p=>p.key===phraseNorm(req.surface)):null;
   if(!hit){
    // No published point: fall back to the grounder's exploratory
    // blend so the popup can list the genres the phrase leans
    // toward instead of dead-ending. Marked exploratory in the
    // payload; the renderer keeps it visibly a sketch.
    const blend=await exploratoryBlend(req.surface,directions);
    if(blend)return {available:true,kind:'phrase',name:req.surface,found:false,phrasesAvailable,exploratory:true,similarity:round(blend.similarity),weakAnchor:blend.weakAnchor,areas:blend.areas};
    return {available:true,kind:'phrase',name:req.surface,found:false,phrasesAvailable};
   }
   const areas=await allAreas(),areaList=[...areas].map(([name,c])=>({name,score:round(cosOf(hit.point,c))})).sort((a,b)=>b.score-a.score).slice(0,10);
   return {available:true,kind:'phrase',name:req.surface,found:true,phrasesAvailable,anchors:hit.anchors,areas:areaList,artists:await inspectArtists(hit.point)};
  }
  throw Error('Unknown inspect kind: '+req.kind);
 }
 return {search,resolve,neighbors,path,evidence,profile,mapLinks,generate,arithmetic,arithContext,placement,inspect,warmArtists,stats:()=>manifest.stats};
}
if(typeof module!=='undefined')module.exports={createGraph};
