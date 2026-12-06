// Artist arithmetic: turns a free-text expression ("Taylor Swift but a bit
// more metal", "Slayer - Metallica + ABBA", "Katy Perry + 10% funk") into an
// AST the graph layer can evaluate over the embedding sections.
//
//   parse(text, context) -> {ast, clauses}
//   ast     = {base: {id, name}, ops: [{sign, kind, target, magnitude, combine?}]}
//             kind is 'artist' (target {id, name}), 'direction' / 'axis'
//             (target is a dictionary name) or 'expr' (target is a nested
//             AST whose base is {kind, target}); combine is 'add' (default),
//             'hadamard', 'divide' or 'scale'. PEMDAS groupings that cannot
//             flatten into base + ops become 'expr' ops.
//   clauses = [{span: [start, end], ok, confidence, message?}] — one entry
//             per operand segment, in source order. Failed clauses drive the
//             red underlines in the UI; nothing fails silently.
//
// Parsing is a chain of parsers (the scaffolding for the tiny learned model
// the project plans to drop in later): ModelParser first — it delegates to
// whatever model gets registered via ArithmeticParsers.registerModel(fn) and
// reports UnavailableError until then — then RuleParser, the hand-written
// dictionary-guided parser that does the work today. A model only has to
// honour the same contract (it may return a value or a promise) and the UI
// never changes.
//
// RuleParser is dictionary-guided, never a naive split on '-': artist names
// contain hyphens (Jay-Z, Blink-182, Yo-Yo Ma — whose stored form uses
// U+2010). A '-' is an operator only when it is not glued between two
// letters/digits, and operand segments are resolved whole against the
// search index (context.lookupArtist) and the directions dictionary.

// Intensifier -> dosage. Seeded from the verbal-quantifier literature:
// magnitude words ("slightly", "a bit", "somewhat", "a lot") have strong
// population-consensus values in the psycholinguistics studies of vague
// quantifiers — the same tradition as calibrated verbal probability — so
// the ordering follows those consensus values rather than invention.
// 'quite' is deliberately absent: it is a downtoner in BrE and an
// intensifier in AmE, and no single value is defensible. The full lexicon
// (148 phrases in five bands, per-phrase origin — anchor / literature /
// interpolated — dialect and register notes, and the deliberate
// exclusions, 'quite' among them) is QUANTITY-LEXICON.md and
// quantity-lexicon.json in the project's musicatlas-marketing folder;
// this table is generated from that lexicon, and its 15 original values
// are frozen anchors within it. Matching is longest-phrase-first.
const INTENSIFIERS=[
 // minimizer
 ['scarcely',.02],['barely',.02],['just barely',.02],['negligibly',.02],
 ['a scintilla',.02],['a speck',.02],['an iota',.03],['a jot',.03],
 ['a fraction',.03],['a trace',.03],['hardly',.03],['a hair',.04],
 ['a whisker',.04],['a smidge',.04],['a smidgen',.04],['a drop',.04],
 ['ever so slightly',.04],['a tiny bit',.05],['a dab',.05],['a pinch',.05],
 ['a hint',.05],['a soupçon',.05],['a tiny bit more',.05],['a touch',.06],
 ['a shade',.06],['faintly',.06],['a wee bit',.07],['a notch',.07],
 ['a trifle',.07],['a wee bit more',.07],['a tad',.08],['a tad bit',.08],
 ['marginally',.08],['only slightly',.08],['a touch more',.08],
 // small
 ['slightly',.10],['a tad more',.10],['a little bit',.12],['just a little',.12],
 ['a small bit',.13],['just a bit',.13],['a bit',.15],['a little',.15],
 ['mildly',.15],['lightly',.16],['gently',.16],['a small amount',.18],
 ['a bit more',.18],['a little more',.18],['kind of',.20],['kinda',.20],
 ['sort of',.20],['modestly',.20],['partly',.20],['in part',.22],
 ['partially',.22],['to some extent',.25],['relatively',.25],['comparatively',.25],
 // medium
 ['somewhat',.30],['fairly',.32],['to a moderate degree',.35],['moderately',.35],
 ['a moderate amount',.36],['reasonably',.36],['rather',.38],['noticeably',.40],
 ['decently',.40],['a fair amount',.40],['a fair bit',.42],['a good bit',.44],
 ['pretty',.45],['appreciably',.46],['materially',.46],['considerably',.48],
 // large
 ['even more',.50],['a bunch',.52],['deeply',.54],['very',.55],
 ['significantly',.55],['strongly',.57],['awfully',.58],['a load',.58],
 ['terribly',.59],['really',.60],['much',.60],['highly',.60],
 ['a good deal',.60],['substantially',.60],['more and more',.60],['plenty',.61],
 ['greatly',.62],['lots',.62],['so much',.63],['seriously',.64],
 ['super',.64],['a great deal',.65],['a lot',.65],['loads',.65],
 ['oodles',.65],['much more',.65],['extra',.66],['a ton',.66],
 ['tons',.68],['heaps',.68],['far',.70],['massively',.70],
 ['a whole lot',.70],['tremendously',.70],['mega',.70],['a lot more',.70],
 ['hugely',.71],['enormously',.72],['immensely',.72],['very much more',.72],
 ['vastly',.73],['way',.75],['far more',.75],['exceptionally',.76],
 ['a hell of a lot',.76],
 // extreme
 ['dramatically',.80],['way more',.80],['incredibly',.82],['wildly',.82],
 ['crazily',.83],['ridiculously',.84],['unbelievably',.84],['thoroughly',.85],
 ['by far',.85],['downright',.85],['phenomenally',.86],['drastically',.86],
 ['radically',.86],['extraordinarily',.88],['utterly',.88],['extremely',.90],
 ['supremely',.90],['overwhelmingly',.91],['absolutely',.92],['totally',.92],
 ['completely',.95],['entirely',.95],['fully',.95],['all the way',.95],
 ['to the max',.96],['completely and utterly',.97],['as much as possible',.98],['maximally',.98]
];
const DEFAULT_MAGNITUDE=.3; // unmarked "more X" / a bare symbolic direction

const normalizeName=s=>s.normalize('NFKC').toLowerCase().replace(/[-\u2010-\u2015\u2212]/g,' ').replace(/\s+/g,' ').trim();

// Fallback directions if web/directions.json cannot be loaded. The canonical
// copy is directions.json; this subset keeps the parser useful standalone.
const DEFAULT_DIRECTIONS=[
 {name:'metal',seeds:['Metallica','Slayer','Black Sabbath','Iron Maiden']},
 {name:'jazz',phrase:'jazzy',seeds:['Miles Davis','John Coltrane','Duke Ellington','Thelonious Monk']},
 {name:'classical',seeds:['Ludwig van Beethoven','Johann Sebastian Bach','Wolfgang Amadeus Mozart','Frédéric Chopin']},
 {name:'funk',phrase:'funky',seeds:['James Brown','Parliament','Funkadelic','Sly & The Family Stone']},
 {name:'church music',aliases:['church','gospel'],seeds:['Mahalia Jackson','The Staple Singers','Kirk Franklin','Mormon Tabernacle Choir']},
 {name:'novelty',aliases:['comedy'],seeds:['"Weird Al" Yankovic','Spike Jones','Tom Lehrer','Ray Stevens']},
 {name:'pop',seeds:['Taylor Swift','Katy Perry','ABBA','Michael Jackson']},
 {name:'hip-hop',aliases:['hip hop','rap'],seeds:['Kendrick Lamar','Jay-Z','Nas','Public Enemy']},
 {name:'electronic',aliases:['electronica'],seeds:['Daft Punk','Kraftwerk','Aphex Twin','The Chemical Brothers']},
 {name:'country',seeds:['Johnny Cash','Dolly Parton','Hank Williams','Willie Nelson']},
 {name:'punk',seeds:['Ramones','Sex Pistols','The Clash','Blink-182']},
 {name:'blues',seeds:['B.B. King','Muddy Waters','Robert Johnson',"Howlin' Wolf"]},
 {name:'rock',seeds:['The Beatles','Led Zeppelin','Pink Floyd','The Rolling Stones']},
 {name:'popularity',kind:'axis',aliases:['popular','fame']}
];

function directionIndex(directions){
 const map=new Map();
 for(const d of directions||[]){
  const entry={name:d.name,kind:d.kind||'direction'};
  map.set(normalizeName(d.name),entry);
  if(d.phrase)map.set(normalizeName(d.phrase),entry);
  for(const a of d.aliases||[])map.set(normalizeName(a),entry);
 }
 return map;
}

class UnavailableError extends Error{}

// The learned-model slot. Until a model is registered this reports
// unavailable and the chain falls through to RuleParser.
const ModelParser={
 name:'model',
 _fn:null,
 register(fn){this._fn=fn},
 async parse(text,context){
  if(!this._fn)throw new UnavailableError('No arithmetic model is loaded.');
  return this._fn(text,context);
 }
};

const trimSpan=(text,[s,e])=>{while(s<e&&/\s/.test(text[s]))s++;while(e>s&&/\s/.test(text[e-1]))e--;return [s,e]};

// --- natural-language surface -------------------------------------------
// "Base but clause, clause and clause": 'but' is the pivot, clauses split
// on commas and 'and', each clause is one operation.

function splitSegments(text,start){
 const out=[];let segStart=start,i=start;
 const isCut=j=>{
  if(text[j]===',')return 1;
  const m=/^\s+and\s+/i.exec(text.slice(j));return m?m[0].length:0;
 };
 while(i<text.length){
  const cut=isCut(i);
  if(cut){out.push([segStart,i]);i+=cut;segStart=i}
  else i++;
 }
 out.push([segStart,text.length]);
 return out.map(sp=>trimSpan(text,sp)).filter(([s,e])=>e>s);
}

async function resolveArtist(cx,segment,span){
 const ref=segment?await cx.context.lookupArtist(segment):null;
 cx.clauses.push({span,ok:!!ref,confidence:ref?.9:0,...(ref?{}:{message:'Artist not found: '+segment})});
 return ref;
}
async function resolveTarget(cx,segment,span,prefer){
 const dirs=cx.directions;
 const asDirection=()=>{const hit=dirs.get(normalizeName(segment));return hit?{kind:hit.kind,target:hit.name}:null};
 const asArtist=async()=>{const ref=await cx.context.lookupArtist(segment);return ref?{kind:'artist',target:ref}:null};
 const order=prefer==='direction'?[asDirection,asArtist]:[asArtist,asDirection];
 let found=null;
 for(const step of order){found=await step();if(found)break}
 cx.clauses.push({span,ok:!!found,confidence:found?(found.kind==='artist'?.9:.95):0,...(found?{}:{message:'Unknown artist or direction: '+segment})});
 return found;
}

async function parseNLClause(cx,text,span){
 const [s,e]=span,raw=text.slice(s,e),lower=raw.toLowerCase();
 let mag=null,rest=lower;
 for(const [phrase,value] of [...INTENSIFIERS].sort((a,b)=>b[0].length-a[0].length)){
  if(rest===phrase||rest.startsWith(phrase+' ')){mag=value;rest=rest.slice(phrase.length).trim();break}
 }
 const patterns=[
  [/^more similar to (.+)$/,1,.6,'artist'],[/^less similar to (.+)$/,-1,.6,'artist'],
  [/^more like (.+)$/,1,null,'artist'],[/^less like (.+)$/,-1,null,'artist'],
  [/^more (.+)$/,1,null,'direction'],[/^less (.+)$/,-1,null,'direction'],
  [/^(.+)$/,1,null,'direction']
 ];
 for(const [re,sign,fallback,prefer] of patterns){
  const m=re.exec(rest);if(!m)continue;
  const targetText=m[1].trim(),targetSpan=trimSpan(text,[e-targetText.length,e]);
  const found=await resolveTarget(cx,targetText,targetSpan,prefer);
  if(!found){cx.invalid++;return null}
  return {sign,kind:found.kind,target:found.target,magnitude:mag??fallback??DEFAULT_MAGNITUDE};
 }
 cx.invalid++;
 cx.clauses.push({span,ok:false,confidence:0,message:'Could not understand: '+raw});
 return null;
}

async function parseNL(cx,text){
 const pivot=/\s+but\s+/i.exec(text);
 const baseSpan=trimSpan(text,[0,pivot.index]);
 const base=await resolveArtist(cx,text.slice(baseSpan[0],baseSpan[1]),baseSpan);
 if(!base)cx.invalid++;
 const ops=[];
 for(const span of splitSegments(text,pivot.index+pivot[0].length)){
  const op=await parseNLClause(cx,text,span);
  if(op)ops.push(op);
 }
 return base?{base,ops}:null;
}

// --- symbolic surface -----------------------------------------------------
// expr := term (('+'|'-'|',') term)* ; term := factor (('*'|'/') factor)* ;
// factor := '(' expr ')' | number ['%'] [factor] | operand.

const MINUS=/[-−–]/;
function tokenize(text){
 const tokens=[];let i=0;
 const alnum=c=>/[0-9A-Za-z]/.test(c||'');
 while(i<text.length){
  const c=text[i];
  if(/\s/.test(c)){i++;continue}
  if(/[0-9]/.test(c)||(c==='.'&&/[0-9]/.test(text[i+1]||''))){
   const s=i;while(i<text.length&&/[0-9.]/.test(text[i]))i++;
   tokens.push({t:'num',value:parseFloat(text.slice(s,i)),span:[s,i]});continue;
  }
  if(c==='%'){tokens.push({t:'pct',span:[i,i+1]});i++;continue}
  if('()+*/,'.includes(c)){tokens.push({t:'op',op:c,span:[i,i+1]});i++;continue}
  if(MINUS.test(c)&&!(alnum(text[i-1])&&alnum(text[i+1]))){tokens.push({t:'op',op:'-',span:[i,i+1]});i++;continue}
  const s=i;
  while(i<text.length){
   const ch=text[i];
   if(/\s/.test(ch)||'()+*/,%'.includes(ch))break;
   if(MINUS.test(ch)){if(alnum(text[i-1])&&alnum(text[i+1])){i++;continue}break}
   i++;
  }
  tokens.push({t:'word',text:text.slice(s,i),span:[s,i]});
 }
 return tokens;
}

async function parseSymbolic(cx,text){
 const tokens=tokenize(text);let at=0;
 const peek=()=>tokens[at];
 async function parseFactor(prefer='artist'){
  const tok=peek();
  if(!tok){cx.invalid++;cx.clauses.push({span:[text.length,text.length],ok:false,confidence:0,message:'Expected an artist or direction here'});return {form:'invalid',span:[text.length,text.length]}}
  if(tok.t==='op'&&tok.op==='('){
   at++;const inner=await parseExpr();
   if(peek()?.op===')')at++;
   else{cx.invalid++;cx.clauses.push({span:tok.span,ok:false,confidence:0,message:'Missing closing parenthesis'})}
   return inner;
  }
  if(tok.t==='num'){
   at++;let value=tok.value,pct=false;
   if(peek()?.t==='pct'){at++;pct=true;value/=100}
   const next=peek();
   if(next&&(next.t==='word'||(next.t==='op'&&next.op==='('))){
    // A % coefficient is dosage syntax: it names a direction first, and
    // only falls back to an artist (whose blend coefficient it then is).
    const f=await parseFactor(pct?'direction':'artist');
    if(f.form==='operand'){f.mag=value;return f}
    if(f.form==='scalar')return {form:'scalar',value:value*f.value,span:tok.span};
    return {form:'bin',op:'*',l:{form:'scalar',value,span:tok.span},r:f,span:tok.span};
   }
   return {form:'scalar',value,span:tok.span};
  }
  if(tok.t==='word'){
   const start=tok.span[0];let end=tok.span[1];
   while(peek()?.t==='word'){end=peek().span[1];at++}
   const span=[start,end],segment=text.slice(start,end);
   const found=await resolveTarget(cx,segment,span,prefer);
   if(!found){cx.invalid++;return {form:'invalid',span}}
   return {form:'operand',kind:found.kind,target:found.target,mag:null,span};
  }
  cx.invalid++;
  cx.clauses.push({span:tok.span,ok:false,confidence:0,message:tok.op==='-'||tok.op==='+'?'An expression is a base artist, then operators':'Unexpected "'+tok.op+'"'});
  at++;
  return {form:'invalid',span:tok.span};
 }
 async function parseTerm(){
  let l=await parseFactor();
  while(peek()?.t==='op'&&(peek().op==='*'||peek().op==='/')){
   const op=peek().op;at++;const r=await parseFactor();
   l={form:'bin',op,l,r,span:l.span};
  }
  return l;
 }
 async function parseExpr(){
  let l=await parseTerm();
  while(peek()?.t==='op'&&(peek().op==='+'||peek().op==='-'||peek().op===',')){
   const op=peek().op==='-'?'-':'+';at++;const r=await parseTerm();
   l={form:'bin',op,l,r,span:l.span};
  }
  return l;
 }
 const root=await parseExpr();
 if(at<tokens.length){
  cx.invalid++;
  cx.clauses.push({span:tokens[at].span,ok:false,confidence:0,message:'Unexpected trailing input'});
 }
 const flat=flatten(cx,root);
 if(!flat)return null;
 if(flat.base.kind!=='artist'){
  cx.invalid++;
  cx.clauses.push({span:root.span||[0,text.length],ok:false,confidence:0,message:'Start with an artist'});
  return null;
 }
 return {base:flat.base.target,ops:flat.ops};
}

// Flatten a parse tree into {base: {kind, target}, ops}. Additive terms
// flatten fully; multiplicative groupings keep their shape as 'expr' ops.
function flatten(cx,node){
 if(node.form==='operand')return {base:{kind:node.kind,target:node.target},ops:[]};
 if(node.form==='scalar'){cx.invalid++;cx.clauses.push({span:node.span,ok:false,confidence:0,message:'A number needs an artist or direction to act on'});return null}
 if(node.form==='invalid')return null;
 const left=flatten(cx,node.l);if(!left)return null;
 if(node.op==='+'||node.op==='-')appendTerm(cx,left,node.r,node.op==='-'?-1:1);
 else combineWith(cx,left,node.r,node.op==='*'?'hadamard':'divide');
 return left;
}
function appendTerm(cx,ast,node,sign){
 if(node.form==='operand'){ast.ops.push({sign,kind:node.kind,target:node.target,magnitude:node.mag??(node.kind==='artist'?1:DEFAULT_MAGNITUDE)});return}
 if(node.form==='bin'&&(node.op==='+'||node.op==='-')){
  appendTerm(cx,ast,node.l,sign);appendTerm(cx,ast,node.r,node.op==='-'?-sign:sign);return;
 }
 if(node.form==='bin'){ast.ops.push({sign,kind:'expr',target:flatten(cx,node),magnitude:1,combine:node.op==='*'?'hadamard':'divide'});return}
 if(node.form==='scalar'){cx.invalid++;cx.clauses.push({span:node.span,ok:false,confidence:0,message:'A number needs an artist or direction to act on'})}
}
function combineWith(cx,ast,node,combine){
 if(node.form==='scalar'){ast.ops.push({sign:1,kind:'scalar',target:null,magnitude:combine==='divide'?1/node.value:node.value,combine:'scale'});return}
 if(node.form==='operand'){ast.ops.push({sign:1,kind:node.kind,target:node.target,magnitude:node.mag??1,combine});return}
 if(node.form==='bin'){ast.ops.push({sign:1,kind:'expr',target:flatten(cx,node),magnitude:1,combine})}
}

const RuleParser={
 name:'rules',
 async parse(text,context){
  const clauses=[];
  if(!text.trim())return {ast:null,clauses};
  const cx={context,clauses,directions:directionIndex(context.directions||DEFAULT_DIRECTIONS),invalid:0};
  const ast=/\s+but\s+/i.test(text)?await parseNL(cx,text):await parseSymbolic(cx,text);
  return {ast:cx.invalid?null:ast,clauses};
 }
};

const ArithmeticParsers={
 parsers:[ModelParser,RuleParser],
 registerModel(fn){ModelParser.register(fn)},
 async parse(text,context){
  let last=null;
  for(const p of this.parsers){
   try{return await p.parse(text,context)}
   catch(e){if(e instanceof UnavailableError){last=e;continue}throw e}
  }
  throw last||new Error('No arithmetic parser is available');
 }
};

// --- example suggestions --------------------------------------------------
// Semantic sentences, not operator demos: a real artist dragged toward a
// direction that is not their home turf, dealt fresh on every regenerate.

const ARTIST_POOL=[
 ['Taylor Swift','pop'],['Katy Perry','pop'],['Metallica','metal'],['Slayer','metal'],
 ['ABBA','pop'],['The Beatles','rock'],['Beyoncé','pop'],['Kendrick Lamar','hip-hop'],
 ['The Killers','rock'],['Miles Davis','jazz'],['Johnny Cash','country'],['Daft Punk','electronic'],
 ['Ramones','punk'],['James Brown','funk'],['Mahalia Jackson','church music'],
 ['Ludwig van Beethoven','classical'],['Pinkfong','novelty'],['The Wiggles','novelty']
];
function suggestExpressions(directions,count=6,rng=Math.random){
 const dirs=(directions||DEFAULT_DIRECTIONS).filter(d=>d.kind!=='axis');
 const phrase=d=>d.phrase||d.name;
 const pick=list=>list[Math.floor(rng()*list.length)];
 const templates=[
  ([a],[d])=>a+' but a bit more '+phrase(d),
  ([a],[d])=>a+' but somewhat more '+phrase(d),
  ([a],[d])=>a+' but less '+phrase(d),
  ([a],[d])=>a+' but a lot more '+phrase(d),
  ([a,b])=>a+' but less like '+b,
  ([a,b])=>a+' but more like '+b,
  ([a])=>a+' but less popular',
  ([a],[d])=>a+' + 10% '+d.name,
  ([a,b],[d])=>a+' but more '+phrase(d)+', less like '+b
 ];
 const out=new Set();let guard=0;
 while(out.size<count&&guard++<200){
  const [name,home]=pick(ARTIST_POOL);
  const away=dirs.filter(d=>d.name!==home);
  const d=pick(away.length?away:dirs);if(!d)break;
  let other=pick(ARTIST_POOL)[0];if(other===name)other='The Smiths';
  out.add(pick(templates)([name,other],[d]));
 }
 return [...out];
}

const Arithmetic={INTENSIFIERS,DEFAULT_MAGNITUDE,DEFAULT_DIRECTIONS,normalizeName,directionIndex,suggestExpressions,UnavailableError};
if(typeof module!=='undefined')module.exports={Arithmetic,ArithmeticParsers,ModelParser,RuleParser};
