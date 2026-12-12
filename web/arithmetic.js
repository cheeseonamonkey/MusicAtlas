// Artist arithmetic: turns a free-text expression ("Taylor Swift but a bit
// more metal", "Slayer - Metallica + ABBA", "Katy Perry + 10% funk") into an
// AST the graph layer can evaluate over the embedding sections.
//
// Points and areas: the embedding space has no absolute directions, only
// points and areas, and all motion is relative. An operand names a target
// point — an artist is a point (their own vector); a concept is a phrase projected onto a mixture of musical areas.
// Each area is represented by the centroid of its seed artists.
//
//   parse(text, context) -> {ast, clauses}
//   ast     = {base: {id, name}, ops: [{sign, kind, target, magnitude, combine?}]}
//             kind is 'artist' (target {id, name}), 'concept' (the original
//             semantic phrase), 'axis' (a named signal), 'set' (target
//             {name, members}: a bracketed [...] list whose members are
//             themselves operands -- the set's point is the centroid of
//             its members' points, the area construction applied to a
//             written list; a set may also be the base, where the ast's
//             base is {kind: 'set', target} instead of an artist ref),
//             or 'expr' (a nested
//             AST whose base is {kind, target}); combine is 'add' (default),
//             'hadamard', 'divide' or 'scale'. PEMDAS groupings that cannot
//             flatten into base + ops become 'expr' ops.
//             Ops also carry a relation. 'toward' / 'away' is relative
//             movement toward or away from the target point — toward is
//             v + m*(T - v), so m = 1 arrives at T — and away takes the
//             same step in the opposite direction. Artist like-clauses
//             ("more like B", "less like B", "similar to B") and direction
//             clauses ("more metal", "less metal") compile to toward /
//             away; plain symbolic + / - on an artist is 'add' /
//             'subtract', the raw vector sum and difference (the
//             composer's form).
//   clauses = [{span: [start, end], ok, confidence, message?}] — one entry
//             per operand segment, in source order. Failed clauses drive the
//             red underlines in the UI; nothing fails silently.
//
// Parsing is a chain of parsers (the scaffolding for the tiny learned model
// the project plans to drop in later): ModelParser first — it delegates to
// whatever model gets registered via ArithmeticParsers.registerModel(fn) and
// reports UnavailableError until then — then RuleParser, the hand-written
// grammar-guided parser that does the work today. A model only has to
// honour the same contract (it may return a value or a promise) and the UI
// never changes.
//
// RuleParser is grammar-guided, never a naive split on '-': artist names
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
// (242 entries in five bands — clause-initial phrases, spelling aliases
// and postposed forms — per-phrase origin — anchor / literature /
// interpolated / alias — dialect and register notes, an elongation
// rule for spellings like 'wayyyyy', and the deliberate exclusions,
// 'quite' among them) is QUANTITY-LEXICON.md and
// quantity-lexicon.json in the project's musicatlas-marketing folder;
// this table is generated from that lexicon, and its 15 original values
// are frozen anchors within it. Matching is longest-phrase-first.
const INTENSIFIERS=[
 // minimizer
 ['scarcely',.02],['barely',.02],['just barely',.02],['negligibly',.02],
 ['a scintilla',.02],['a speck',.02],['barly',.02],['an iota',.03],
 ['a jot',.03],['a fraction',.03],['a trace',.03],['hardly',.03],
 ['a teeny tiny bit',.03],['a hair',.04],['a whisker',.04],['a smidge',.04],
 ['a smidgen',.04],['a drop',.04],['ever so slightly',.04],['a teeny bit',.04],
 ['a tiny bit',.05],['a dab',.05],['a pinch',.05],['a hint',.05],
 ['a soupçon',.05],['a tiny bit more',.05],['just a touch',.05],['a touch',.06],
 ['a shade',.06],['faintly',.06],['a smidge more',.06],['a wee bit',.07],
 ['a notch',.07],['a trifle',.07],['a wee bit more',.07],['a rung',.07],
 ['just a tad',.07],['a tad',.08],['a tad bit',.08],['marginally',.08],
 ['only slightly',.08],['a touch more',.08],['merely',.08],['just slightly',.08],
 ['a shade more',.08],
 // small
 ['slightly',.10],['a tad more',.10],['just',.10],['a step',.10],
 ['slighly',.10],['slighty',.10],['a little bit',.12],['just a little',.12],
 ['a lil bit',.12],['a small bit',.13],['just a bit',.13],['a bit',.15],
 ['a little',.15],['mildly',.15],['a little bit more',.15],['a small bit more',.15],
 ['lil',.15],['lightly',.16],['gently',.16],['a small amount',.18],
 ['a bit more',.18],['a little more',.18],['kind of',.20],['kinda',.20],
 ['sort of',.20],['modestly',.20],['partly',.20],['sorta',.20],
 ['in part',.22],['partially',.22],['to some extent',.25],['relatively',.25],
 ['comparatively',.25],['lowkey',.25],['low key',.25],
 // medium
 ['somewhat',.30],['somewat',.30],['fairly',.32],['to a moderate degree',.35],
 ['moderately',.35],['distinctly',.35],['a moderate amount',.36],['reasonably',.36],
 ['rather',.38],['noticeably',.40],['decently',.40],['a fair amount',.40],
 ['ever so',.40],['a fair bit',.42],['notably',.42],['a good bit',.44],
 ['pretty',.45],['a fair bit more',.45],['markedly',.45],['prety',.45],
 ['appreciably',.46],['materially',.46],['a good bit more',.47],['considerably',.48],
 // large
 ['even more',.50],['decidedly',.50],['a bunch',.52],['particularly',.52],
 ['deeply',.54],['very',.55],['significantly',.55],['so',.55],
 ['ever so much',.55],['uncommonly',.55],['verry',.55],['strongly',.57],
 ['awfully',.58],['a load',.58],['a large amount',.58],['terribly',.59],
 ['really',.60],['much',.60],['highly',.60],['a good deal',.60],
 ['substantially',.60],['more and more',.60],['a slew',.60],['realy',.60],
 ['relly',.60],['plenty',.61],['greatly',.62],['lots',.62],
 ['truly',.62],['so much',.63],['seriously',.64],['super',.64],
 ['seriusly',.64],['a great deal',.65],['a lot',.65],['loads',.65],
 ['oodles',.65],['much more',.65],['alot',.65],['a lott',.65],
 ['extra',.66],['a ton',.66],['a good deal more',.66],['so very',.66],
 ['a boatload',.66],['bucketloads',.67],['tons',.68],['heaps',.68],
 ['hecka',.68],['mightily',.68],['an awful lot',.68],['a truckload',.68],
 ['so much more',.68],['loads more',.68],['far',.70],['massively',.70],
 ['a whole lot',.70],['tremendously',.70],['mega',.70],['a lot more',.70],
 ['all the more',.70],['highkey',.70],['high key',.70],['mad',.70],
 ['hugely',.71],['tons more',.71],['enormously',.72],['immensely',.72],
 ['very much more',.72],['hella',.72],['wicked',.72],['freaking',.72],
 ['a great deal more',.72],['a huge amount',.72],['hela',.72],['vastly',.73],
 ['a whole lot more',.74],['way',.75],['far more',.75],['miles',.75],
 ['exceptionally',.76],['a hell of a lot',.76],['too much',.78],['a shitload',.78],
 ['dumb',.78],['crazy',.78],
 // extreme
 ['dramatically',.80],['way more',.80],['exceedingly',.80],['stupid',.80],
 ['laughably',.81],['incredibly',.82],['wildly',.82],['unreasonably',.82],
 ['a fuckton',.82],['incredably',.82],['crazily',.83],['ridiculously',.84],
 ['unbelievably',.84],['absurdly',.84],['thoroughly',.85],['by far',.85],
 ['downright',.85],['insanely',.85],['outrageously',.85],['phenomenally',.86],
 ['drastically',.86],['radically',.86],['obscenely',.86],['extraordinarily',.88],
 ['utterly',.88],['immeasurably',.88],['extremely',.90],['supremely',.90],
 ['infinitely',.90],['extemely',.90],['extremly',.90],['overwhelmingly',.91],
 ['absolutely',.92],['totally',.92],['absolutly',.92],['totaly',.92],
 ['completely',.95],['entirely',.95],['fully',.95],['all the way',.95],
 ['completly',.95],['to the max',.96],['completely and utterly',.97],['as much as possible',.98],
 ['maximally',.98]
];
// The declared default degree for an unquantified move (a bare
// "more X" / "less X" / "except X" with no dose phrase, or a bare
// symbolic direction): a chosen default, not an estimate. When the
// snapshot carries precomputed neighbours the evaluator derives
// the step from the base artist's local scale instead (one
// neighbourhood step, graph.js defaultStep); this value is the
// fallback for when that scale cannot be estimated.
const DEFAULT_MAGNITUDE=.3;

// Postposed intensifiers: they follow the direction instead of leading
// the clause, and 'af' brings its own frame with no 'more' at all
// ('metal af'). Same dosage scale as INTENSIFIERS; a clause carrying
// both a leading and a postposed intensifier takes the larger dose.
const POSTPOSED=[
 ['by a hair',.05],['by a whisker',.05],['by a mile',.80],['as hell',.82],
 ['by miles',.83],['af',.85],['asf',.85]
];

const INTENSIFIER_MAP=new Map(INTENSIFIERS);

// Elongation: 'wayyyyy' is 'way' typed harder, not a new word. A run of
// 3+ identical letters collapses toward the base spelling and each extra
// letter adds a step of dosage, saturating at ELONGATION_CAP. Only the
// base forms in ELONGATABLE stretch; canonical doubles ('ll' in
// 'really') are spelling, not elongation — collapse lands those on
// their alias entries ('realy', 'hela'), which carry the same values.
const ELONGATION_STEP=.04,ELONGATION_CAP=.97;
const ELONGATABLE=new Set(['way','so','very','really','realy','super','crazy','mad','stupid','dumb','hella','hela','far']);
function elongateWord(word){
 let base='',extra=0,i=0;
 while(i<word.length){
  let j=i;while(j<word.length&&word[j]===word[i])j++;
  if(j-i>=3){extra+=j-i-1;base+=word[i]}else base+=word.slice(i,j);
  i=j;
 }
 return extra?{base,extra}:null;
}


const normalizeName=s=>s.normalize('NFKC').toLowerCase().replace(/[-\u2010-\u2015\u2212]/g,' ').replace(/\s+/g,' ').trim();

// Fallback directions if web/directions.json cannot be loaded. The canonical
// copy is directions.json; this subset keeps the parser useful standalone.
const DEFAULT_DIRECTIONS=[
 {"name":"heavy metal","seeds":["5182c1d9-c7d2-4dad-afa0-ccfeada921a8","ca891d65-d9b0-4258-89f7-e6ba29d83767","6b335658-22c8-485d-93de-0bc29a1d0349","57961a97-3796-4bf7-9f02-a985a8979ae9"],"descriptors":["distorted","galloping","theatrical","high-gain","leather-and-studs","heavy"],"aliases":["metal","traditional metal","NWOBHM"]},
 {"name":"jazz","seeds":["561d854a-6a28-4aa7-8c99-323e6ce46c2a","b625448e-bf4a-41c3-a421-72ad46cdb831","3af06bc4-68ad-4cae-bb7a-7eeeb45e411f","8e8c7417-c905-46b1-b42a-5260b4274ed4"],"descriptors":["improvisational","swinging","harmonically rich","ensemble","soloing"],"phrase":"jazzy"},
 {"name":"classical","seeds":["24f1766e-9635-4d58-a4d4-9413f9f98a4c","1f9df192-a621-4f54-8850-2c5373b7eac9","b972f589-fb0e-474e-b64a-803b0364fa75","09ff1fe8-d61c-4b98-bb82-18487c74d7b7"],"descriptors":["orchestral","composed","acoustic","formal","concert-hall","scored"],"aliases":["classical music"]},
 {"name":"funk","seeds":["20ff3303-4fe2-4a47-a1b6-291e26aa3438","d1947987-9614-49ae-bd36-8000e6b6f7d0","cf042013-3edd-46c4-9b0e-a62faac98d0b","b7ec4c54-1f93-4bf2-957f-7b9921ab84ea"],"descriptors":["groove-first","syncopated","bass-led","on the one","danceable"],"phrase":"funky"},
 {"name":"gospel","seeds":["1bebb19e-9305-4da8-a3fd-5dd40a6e517e","3d49e36a-cc9e-411e-93c6-d1646ba5bd3a","685332a4-12ed-4c3b-8d0e-04e6a37e28f0","2f9ecbed-27be-40e6-abca-6de49d50299e"],"descriptors":["ecstatic","choir-led","organ-and-piano","worshipful","call-and-response"],"aliases":["church music","church","gospel music"]},
 {"name":"novelty","seeds":["7746d775-9550-4360-b8d5-c37bd448ce01","469766dd-1b1b-4c66-af3d-d443e6d49be0","359363a8-1dc7-40c9-9337-f5aa507000b6","140220f3-95fe-417a-8b66-4102d2deacb9"],"descriptors":["humorous","parodic","joke-first","spoken bits","silly"],"aliases":["comedy","novelty songs","parody","comedy music"]},
 {"name":"pop","seeds":["d87e52c5-bb8d-4da8-b941-9f4928627dc8","f27ec8db-af05-4f36-916e-3d57f91ecf5e","20244d07-534f-4eff-b4d4-930878889970","122d63fc-8671-43e4-9752-34e846d62a9c"],"descriptors":["hook-first","polished","concise","radio-ready","earworm","catchy"],"aliases":["pop music","popular music"]},
 {"name":"hip-hop","seeds":["381086ea-f511-4aba-bdf9-71c753dc5077","f82bcf78-5b69-4622-a5ef-73800768d9ac","cfbc0924-0035-4d6c-8197-f024653af823","bf2e15d0-4b77-469e-bfb4-f8414415baca"],"descriptors":["beat-driven","rhythmic speech","sampled","boastful","storytelling","MC-led"],"aliases":["rap","hip hop"]},
 {"name":"electronic","seeds":["5700dcd4-c139-4f31-aa3e-6382b9af9032","056e4f3e-d505-4dad-8ec1-d04f521cbb56","f22942a1-6f70-4f48-866e-238cb2308fbd","1946a82a-f927-40c2-8235-38d64f50d043"],"descriptors":["synthesised","machine-made","programmed","texture-first","studio-built"],"aliases":["electronica","electronic music"]},
 {"name":"country","seeds":["d43d12a1-2dc9-4257-a2fd-0a3bb1081b86","1d543e07-d0d2-4834-a8db-d65c50c2a856","906bddec-bc73-49f8-ac1e-eaee691c6cf9","668fd73c-bf54-4310-a139-305517f05311"],"descriptors":["twangy","storytelling","fiddle-and-steel","heartland","three chords and the truth"],"aliases":["country music"]},
 {"name":"punk rock","seeds":["d6ed7887-a401-47a8-893c-34b967444d26","e5db18cb-4b1f-496d-a308-548b611090d3","8f92558c-2baa-4758-8c38-615519e9deda","084308bd-1654-436f-ba03-df6697104e19"],"descriptors":["fast","short songs","three-chord","confrontational","DIY","snotty","stripped-down"],"aliases":["punk"]},
 {"name":"blues","seeds":["dcb03ce3-67a5-4eb3-b2d1-2a12d93a38f3","f86f1f07-d182-45ce-ae93-ef610880ca72","436742b2-eb19-484e-86f3-a83dfa817f76","ca5b38c2-f39d-45a4-ad3d-daf4448846ef"],"descriptors":["twelve-bar","soulful","call-and-response","blue notes","guitar-and-voice"]},
 {"name":"rock","seeds":["b10bbbfc-cf9e-42e0-be17-e2c3e1d2600d","678d88b2-87b0-403b-b63d-5da7465aecc3","b071f9fa-14b0-4217-8e97-eb41da73f598","83d91898-7763-47d7-b03b-b92132375c47"],"descriptors":["guitar-driven","riff-heavy","anthemic","raw","loud","rebellious","band-in-a-room"],"aliases":["rock music","rock and roll","rock & roll"]},
 {"name":"popularity","aliases":["popular","fame"],"kind":"axis"}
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
// on commas and 'and', each clause is one operation. A segment-initial
// 'also' is a hinge of its own (see splitSegments), and the 'except'
// pivot lends its bare clause an away sign (see parseNL). 'except' is
// a hinge wherever it stands, not only as the pivot: splitSegments
// cuts at it mid-expression too, and the segments it governs carry
// except:true (an 'also' segment resets that, like it resets the
// bare-clause sign). 'without X' and 'with no X' are exclusion
// frames of the same family: splitSegments cuts at them too, and
// parseNL strips their scaffolding at a segment head, so the
// remainder is governed by the same except state. An 'and' does not always cut: inside a
// descriptive target it combines ('metal and punk' is ONE target --
// a mixture, grounded as a single phrase) instead of opening a new
// clause; see andJoinsTarget. 'but' reappearing mid-expression
// cuts too, and the segment it opens resets the except state, like
// an 'also' segment.

// Does the 'and' at this point join the current segment's target
// rather than open a new clause? It joins when the segment so far
// is a descriptive target (not a like-frame: a like-frame's 'and'
// joins artist NAMES, and a toward op takes a single artist point,
// so those clauses stay separate) and what follows the 'and' does
// not itself open a clause -- no frame word, no dose, and no hinge
// word: an 'and' never joins a target across a hinge (the hinge
// precedence principle in parseNL). A following 'more' / 'less' /
// dose is an additive continuation with its own frame and always
// cuts.
function andJoinsTarget(text,segStart,cutStart,andLen){
 const current=text.slice(segStart,cutStart).trim().toLowerCase();
 if(!current)return false;
 if(/\blike\b|\bsimilar\b/.test(current))return false;
 const following=text.slice(cutStart+andLen).trimStart().toLowerCase();
 if(!following)return false;
 if(/^(?:more|less|like|similar\s+to|sounds?\s+like|not|also|towards?|away\s+from|except|without|with|but|as|what\s+if|if)\b/.test(following))return false;
 if(/^[\d.]+%/.test(following))return false;
 for(const [phrase] of INTENSIFIERS)if(following===phrase||following.startsWith(phrase+' '))return false;
 return true;
}

function splitSegments(text,start){
 const raw=[];let segStart=start,i=start,nextExcept=false,nextReset=false,nextOpener=null,depth=0;
 const push=end=>{raw.push({span:[segStart,end],except:nextExcept,reset:nextReset,opener:nextOpener});nextExcept=false;nextReset=false;nextOpener=null};
 // A hinge cut never fires when the hinge word is already the
 // whole segment so far ('without Without Warning': the first
 // 'without' is the frame at the head, which parseNL strips,
 // and the second word begins the artist's name, not a frame).
 // The same holds for a lone 'also' at the head (', also except
 // punk'): the cut would orphan it into a segment of its own,
 // where it would parse as a target; left whole, the segment
 // strips 'also' first and the 'except' at its head governs.
 const headIs=word=>text.slice(segStart,i).trim().toLowerCase().replace(/\s+/g,' ')===word;
 // A like-frame's target is one artist name and may itself begin
 // with a hinge word ('more like Without Warning'), so a
 // like-frame segment -- one whose text so far names a
 // comparison -- never cuts at the exclusion/additive hinges.
 const inLike=()=>/\blike\b|\bsimilar\b/.test(text.slice(segStart,i).toLowerCase());
 while(i<text.length){
  // Inside a bracketed set, commas separate members, not clauses,
  // and no hinge cuts: the whole list stays one segment and the
  // clause parser resolves it as a set operand.
  if(text[i]==='['){depth++;i++;continue}
  if(text[i]===']'){depth=Math.max(0,depth-1);i++;continue}
  if(depth>0){i++;continue}
  if(text[i]===','){push(i);i++;segStart=i;nextOpener=',';continue}
  const ex=/^\s+except(?:\s+that)?\s+/i.exec(text.slice(i));
  if(ex&&!headIs('except')&&!headIs('except that')&&!headIs('also')){push(i);i+=ex[0].length;segStart=i;nextExcept=true;nextOpener='except';continue}
  // 'without' / 'with no' cut like 'except', above.
  const wo=/^\s+(without|with\s+no)\s+/i.exec(text.slice(i));
  if(wo&&!headIs(wo[1].toLowerCase().replace(/\s+/g,' '))&&!headIs('also')&&!inLike()){push(i);i+=wo[0].length;segStart=i;nextExcept=true;nextOpener=wo[1].toLowerCase().replace(/\s+/g,' ');continue}
  // 'but' cuts too: the pivot reappearing mid-expression opens a
  // fresh clause, and the segment it opens resets the except
  // state, like an 'also' segment.
  const bt=/^\s+but\s+/i.exec(text.slice(i));
  if(bt&&!headIs('but')&&!headIs('also')&&!inLike()){push(i);i+=bt[0].length;segStart=i;nextReset=true;nextOpener='but';continue}
  const and=/^\s+and\s+/i.exec(text.slice(i));
  if(and&&!andJoinsTarget(text,segStart,i,and[0].length)){push(i);i+=and[0].length;segStart=i;nextOpener='and';continue}
  i++;
 }
 push(text.length);
 // 'also' at the head of a segment (', also X', ', and also X') is
 // a hinge, not part of the clause: it closes the current clause
 // and opens a fresh one whose content is what follows it. Only
 // the head is stripped -- an 'also' inside a segment (an artist
 // named Also, a phrase that happens to contain the word) is
 // left exactly as written. The except state an 'except' cut
 // starts persists across the segments that follow it, until an
 // 'also' segment (or a 'but' cut) resets it.
 let exceptState=false;
 return raw.map(({span,except,reset,opener})=>{
  if(except)exceptState=true;
  if(reset)exceptState=false;
  const [s,e]=trimSpan(text,span);
  const m=/^also\s+/i.exec(text.slice(s,e));
  if(m){exceptState=false;return {span:trimSpan(text,[s+m[0].length,e]),also:true,except:false,reset:true,opener}}
  return {span:[s,e],also:false,except:exceptState,reset,opener};
 }).filter(({span})=>span[1]>span[0]);
}

async function resolveArtist(cx,segment,span){
 const ref=segment?await cx.context.lookupArtist(segment):null;
 if(ref)cx.base=ref;
 cx.clauses.push({span,role:'origin',ref,ok:!!ref,confidence:ref?.9:0,...(ref?{}:{message:'Artist not found: '+segment})});
 return ref;
}
async function resolveTarget(cx,segment,span,prefer){
 const hit=cx.directions.get(normalizeName(segment));
 // Only genuine named signals are axes. Every other non-artist phrase
 // survives verbatim and is independently embedded at evaluation time.
 const asAxis=()=>hit?.kind==='axis'?{kind:'axis',target:hit.name}:null;
 const asArtist=async()=>{const ref=await cx.context.lookupArtist(segment);return ref?{kind:'artist',target:ref}:null};
 let found=prefer==='concept'?asAxis():prefer==='direction'?(asAxis()||(hit?null:await asArtist())):(await asArtist()||asAxis());
 const ambiguous=prefer!=='concept'&&!found&&!hit&&cx.context.ambiguousArtist?.(segment);
 // A bare negation does not ground its inner phrase: 'not gay' has
 // no point in the space when 'gay' is not itself a grounded area,
 // and minting it as a verbatim concept would evaluate to a
 // confident blend of unrelated areas. Refuse the fallback so the
 // clause underlines as unresolved. A negation of a grounded area
 // ('not metal') still mints: its inner phrase has an anchor.
 const negation=/^not\s+(.+)$/i.exec(segment.trim());
 const ungroundedNegation=!!(negation&&!cx.directions.get(normalizeName(negation[1].trim())));
 if(!found&&!ambiguous&&!ungroundedNegation&&/[\p{L}\p{N}]/u.test(segment))
  found={kind:'concept',target:segment};
 cx.clauses.push({span,role:'target',ref:found?.kind==='artist'?found.target:null,ok:!!found,
  confidence:found?(found.kind==='concept'?null:.95):0,...(!found?{message:ambiguous?'Choose an artist identity: '+segment:ungroundedNegation?'No grounded meaning for the negated phrase: '+segment:'Expected a target concept'}:{})});
 return found;
}

// --- bracketed sets -------------------------------------------------------
// A bracketed list inside an expression -- [A, B, ...] -- is a SET
// operand: an area-like value whose point is the centroid of its
// members' points (the construction an area applies to its seeds,
// applied to a written list). It is not the whole-input placement
// array: placement owns a bracketed list that IS the whole input
// (app.js placementList) and compares its points without evaluating;
// a set inside an expression is one operand among others and
// evaluates like any other. Members are operands, resolved at the
// operand level: 'artist:NAME' forces the artist, 'genre:NAME' the
// genre area, a nested [...] is a set again, and a bare member
// resolves exactly as a bare operand does elsewhere in this
// language (an artist name first, then a named signal -- refused,
// an axis has no point -- then a word or phrase as a concept).
// That bare-member rule is the expression language's own; the
// placement arrays keep their different rule (bare items are
// language there) untouched.
function bracketSpan(text,span){
 const [s,e]=trimSpan(text,span);
 if(s>=e||text[s]!=='[')return null;
 let depth=0;
 for(let i=s;i<e;i++){
  if(text[i]==='[')depth++;
  else if(text[i]===']'){depth--;if(depth===0)return i===e-1?[s,e]:null}
 }
 return null;
}
function setMemberSpans(text,start,end){
 const spans=[];let depth=0,segStart=start;
 for(let i=start;i<end;i++){
  const c=text[i];
  if(c==='[')depth++;
  else if(c===']')depth--;
  else if(c===','&&depth===0){spans.push([segStart,i]);segStart=i+1}
 }
 spans.push([segStart,end]);
 return spans.map(s=>trimSpan(text,s));
}
async function resolveSetMember(cx,text,span){
 const raw=text.slice(...span);
 const nested=bracketSpan(text,span);
 if(nested)return resolveSet(cx,text,nested,setMemberSpans(text,nested[0]+1,nested[1]-1));
 if(!/\p{L}/u.test(raw)){
  cx.clauses.push({span,role:'target',ok:false,confidence:0,message:'A set member names an artist, a genre or a phrase: '+raw});
  return null;
 }
 const pm=/^(artist|genre)\s*:\s*/i.exec(raw);
 if(pm){
  const name=raw.slice(pm[0].length).trim();
  if(pm[1].toLowerCase()==='artist'){
   const ref=name?await cx.context.lookupArtist(name):null;
   cx.clauses.push({span,role:'target',ref,ok:!!ref,confidence:ref?.9:0,...(ref?{}:{message:'Artist not found: '+name})});
   return ref?{kind:'artist',target:ref}:null;
  }
  const hit=name?cx.directions.get(normalizeName(name)):null;
  if(hit&&hit.kind!=='axis'){
   cx.clauses.push({span,role:'target',ok:true,confidence:.95});
   return {kind:'direction',target:hit.name};
  }
  cx.clauses.push({span,role:'target',ok:false,confidence:0,message:hit?'An axis is not a point: '+name:'Genre not found: '+name});
  return null;
 }
 const found=await resolveTarget(cx,raw,span);
 if(!found)return null;
 if(found.kind==='axis'){
  cx.clauses.push({span,role:'target',ok:false,confidence:0,message:'An axis is not a point: '+raw});
  return null;
 }
 return found;
}
async function resolveSet(cx,text,span,memberSpans,role='target'){
 if(!memberSpans.length){
  cx.clauses.push({span,role,ok:false,confidence:0,message:'An empty set names no points'});
  return null;
 }
 const members=[];let ok=true;
 for(const ms of memberSpans){
  if(ms[1]<=ms[0]){cx.clauses.push({span:ms,role:'target',ok:false,confidence:0,message:'Empty set member'});ok=false;continue}
  const m=await resolveSetMember(cx,text,ms);
  if(m)members.push(m);else ok=false;
 }
 cx.clauses.push({span,role,ok,confidence:ok?.9:0,...(ok?{}:{message:'A set member could not be resolved'})});
 return ok?{kind:'set',target:{name:text.slice(...span).replace(/\s+/g,' '),members}}:null;
}

// Explicit signed movement is deterministic evidence. Keep it in the
// existing rule parser, rather than asking the learned compiler to guess
// known numeric values or to reinterpret unsupported transformations.
const EXPLICIT_MOVE=/^(towards?|away from)\s+(.+)\s+by\s+(.+)$/i;
const PREFIXED_MOVE=/^(from the result\s+)?move\s+(.+?)\s+(towards?|away from)\s+(.+)$/i;
const EXPLICIT_PERCENT=/^(\d+(?:\.\d+)?|\.\d+)%$/;
const DOSE_REFERENCE=new Map([['the same amount',1],['that amount',1],
 ['half that amount',.5],['twice that amount',2],['double that amount',2]]);
const explicitStart=s=>/^(?:towards?|away from|move|from the result move|starting from)\s+/i.test(s);

function invalidClause(cx,span,message){
 cx.invalid++;
 cx.clauses.push({span,ok:false,confidence:0,message});
 return null;
}

function annotate(cx,role,span,extra={}){
 if(span[1]>span[0])cx.annotations.push({role,span,...extra});
}
function annotateMagnitude(cx,text,span){
 annotate(cx,'magnitude',span);
 const phrase=text.slice(...span).toLowerCase();
 // Only a modifier inside a recognised compound dose is confirmed here.
 // Unresolved operand modifiers are proposals, never applied as transforms.
 const matches=(cx.context.modifiers||[]).filter(m=>m.scope==='magnitude'&&phrase.startsWith(m.form.toLowerCase()+' ')&& !/^(?:more|less)$/.test(phrase.slice(m.form.length).trim()));
 const best=matches.sort((a,b)=>b.form.length-a.form.length)[0];
 if(best)annotate(cx,'modifier',[span[0],span[0]+best.form.length]);
}

async function parseExplicitMove(cx,text,span,previous){
 const [s,e]=span,raw=text.slice(s,e),post=EXPLICIT_MOVE.exec(raw),pre=PREFIXED_MOVE.exec(raw);
 if(raw.includes(';')||(!post&&!pre))return invalidClause(cx,span,'Expected one explicit movement and dose.');
 if(pre?.[1]&&!previous)return invalidClause(cx,span,'No previous result to move from.');
 const [direction,target,dose]=post?[post[1],post[2],post[3]]:[pre[3],pre[4],pre[2]];
 const sign=/^away/i.test(direction)?-1:1;
 const phrase=dose.trim().toLowerCase();
 const doseStart=post?e-dose.length:s+raw.indexOf(dose,/^(?:from the result\s+)?move\s+/i.exec(raw)[0].length);
 const numeric=EXPLICIT_PERCENT.exec(phrase);
 let magnitude=numeric?Number(numeric[1])/100:INTENSIFIER_MAP.get(phrase);
 if(DOSE_REFERENCE.has(phrase)){
  if(!previous)return invalidClause(cx,span,'No previous magnitude to reference.');
  magnitude=previous.magnitude*DOSE_REFERENCE.get(phrase);
 }
 if(!Number.isFinite(magnitude)||magnitude<0)
  return invalidClause(cx,trimSpan(text,[doseStart,doseStart+dose.length]),'Unresolved magnitude: '+dose);
 annotateMagnitude(cx,text,trimSpan(text,[doseStart,doseStart+dose.length]));
 const targetText=target.trim();
 const targetStart=s+(post?post[1].length+raw.slice(post[1].length).search(/\S/):raw.length-target.length);
 const targetSpan=trimSpan(text,[targetStart,targetStart+target.length]);
 let found;
 if(normalizeName(targetText)==='the same target'){
  if(!previous)return invalidClause(cx,targetSpan,'No previous target to reference.');
  found={kind:previous.kind,target:previous.target};
  cx.clauses.push({span:targetSpan,role:'target',ok:true,confidence:1});
 }else{
  const bracket=bracketSpan(text,targetSpan);
  found=bracket?await resolveSet(cx,text,bracket,setMemberSpans(text,bracket[0]+1,bracket[1]-1)):await resolveTarget(cx,targetText,targetSpan,'artist');
  if(!found){cx.invalid++;return null}
 }
 if(found.kind==='axis')return invalidClause(cx,targetSpan,'An axis is not a target point.');
 return {sign,kind:found.kind,target:found.target,magnitude,doseSource:numeric?'numeric':DOSE_REFERENCE.has(phrase)?'reference':'lexical',dosePhrase:phrase,...(!numeric&&!DOSE_REFERENCE.has(phrase)&&cx.context.quantityPriors?.[phrase]?{dosePrior:cx.context.quantityPriors[phrase]}:{}),relation:sign>0?'toward':'away'};
}

// Recognise only a complete, explicitly introduced origin and ordered
// movement clauses. No partial AST on failure. Keep offsets in the
// original text so the existing UI can underline unresolved operands.
async function parseExplicitSequence(cx,text,baseSpan,start){
 const segments=[];let at=start;
 const separators=/(?:,\s*(?:then\s+)?|\s+then\s+)(?=(?:starting from|towards?|away from|move|from the result move)\s+)/gi;
 separators.lastIndex=start;
 for(let m;(m=separators.exec(text));){
  segments.push(trimSpan(text,[at,m.index]));at=m.index+m[0].length;
 }
 segments.push(trimSpan(text,[at,text.length]));
 if(segments.some(([a,b])=>a===b))return invalidClause(cx,[start,text.length],'Empty movement clause.');
 const origins=segments.filter(([a,b])=>/^starting from\s+/i.test(text.slice(a,b)));
 if(baseSpan?origins.length!==0:origins.length!==1)
  return invalidClause(cx,[0,text.length],'Specify exactly one origin.');
 if(!baseSpan){
  const [a,b]=origins[0],prefix=/^starting from\s+/i.exec(text.slice(a,b));
  baseSpan=trimSpan(text,[a+prefix[0].length,b]);
 }
 const base=await resolveArtist(cx,text.slice(...baseSpan),baseSpan);
 if(!base){cx.invalid++;return null}
 const ops=[];
 for(const span of segments){
  if(origins.includes(span))continue;
  const op=await parseExplicitMove(cx,text,span,ops.at(-1));
  if(!op)return null;
  ops.push(op);
 }
 return ops.length?{base,ops}:invalidClause(cx,[start,text.length],'No movement specified.');
}

async function parseNLClause(cx,text,span,bareSign=1,underExcept=false){
 const [s,e]=span,raw=text.slice(s,e),lower=raw.toLowerCase();
 let mag=null,rest=lower,dosePhrase=null,doseExact=false;
 const byLength=(a,b)=>b[0].length-a[0].length;
 const priors=cx.context.quantityPriors||{};
 const numeric=/^(\d+(?:\.\d+)?|\.\d+)%\s+(?=(?:more|less|like|similar to)\b)/i.exec(rest);
 if(numeric){
  mag=Number(numeric[1])/100;doseExact=true;
  if(!Number.isFinite(mag))return invalidClause(cx,span,'Invalid magnitude');
  annotateMagnitude(cx,text,[s,s+numeric[1].length+1]);rest=rest.slice(numeric[0].length);
 }else{
  const entries=[...INTENSIFIERS,...Object.entries(priors).filter(([,p])=>p.provisional).map(([w,p])=>[w,(p.interval[0]+p.interval[1])/2])];
  for(const [phrase,value] of entries.sort(byLength)){
   if(rest!==phrase&&!rest.startsWith(phrase+' '))continue;
   // Weak ordinal candidates only count as doses in an explicit
   // comparative frame, not inside an ordinary artist or concept name.
   const tail=rest.slice(phrase.length).trim();
   if(priors[phrase]?.provisional&&!/^(?:more|less|like|similar to)\b/.test(tail))continue;
   mag=value;dosePhrase=phrase;annotateMagnitude(cx,text,[s,s+phrase.length]);rest=tail;break
  }
 }
 if(mag===null){
  // Elongated spellings ('wayyyyy', 'sooo', 'veeery') are not table
  // entries: collapse the first word's 3+ letter runs to the base form
  // and scale its magnitude by the number of extra letters.
  const cut=rest.indexOf(' '),word=cut<0?rest:rest.slice(0,cut);
  const el=elongateWord(word);
  if(el&&ELONGATABLE.has(el.base)&&INTENSIFIER_MAP.has(el.base)){
   mag=Math.min(ELONGATION_CAP,INTENSIFIER_MAP.get(el.base)+ELONGATION_STEP*el.extra);dosePhrase=el.base;
   annotateMagnitude(cx,text,[s,s+word.length]);
   rest=rest.slice(word.length).trim();
  }
 }
 // Comparative lexicon entries end in 'more' ('a bit more', 'a lot
 // more'): stripping one in front of a like-clause eats the clause's
 // own comparative ('a bit more like ABBA' would leave 'like ABBA'),
 // so put it back. A bare 'like ABBA' clause gains the same reading.
 if(rest.startsWith('like ')||rest.startsWith('similar to '))rest='more '+rest;
 // Postposed intensifiers ('metal af', 'more metal by a mile') follow
 // the direction rather than leading the clause. Strip one before
 // pattern matching and remember its length, so the target span still
 // points at the target and not at the suffix.
 let suffixLen=0;
 for(const [phrase,value] of [...POSTPOSED].sort(byLength)){
  if(rest.endsWith(' '+phrase)){
   if(mag===null||(!doseExact&&value>mag)){mag=value;dosePhrase=phrase}
   suffixLen=phrase.length+1;annotateMagnitude(cx,text,[e-phrase.length,e]);
   rest=rest.slice(0,rest.length-suffixLen).trim();
   break;
  }
 }
 // The like-clauses (flagged in the last column) are movement toward or
 // away from the artist's point, not vector addition: they compile to a
 // 'toward' / 'away' relation (see the header). Plain descriptive
 // clauses stay concepts (or an explicit named signal): a word can
 // also happen to be an artist's name. Use 'like' for an artist and
 // symbolic +/- for literal vector addition/subtraction.
 if(!rest||/^(?:more|less|more like|less like|like|similar to|more similar to|less similar to)$/.test(rest))
  return invalidClause(cx,span,'Expected a target concept.');
 const patterns=[
  [/^more similar to (.+)$/,1,.6,'artist',true],[/^less similar to (.+)$/,-1,.6,'artist',true],
  [/^similar to (.+)$/,1,.6,'artist',true],
  [/^(?:sounds? like|sounded like|were to sound like) (.+)$/,1,null,'artist',true],
  [/^more like (.+)$/,1,null,'artist',true],[/^less like (.+)$/,-1,null,'artist',true],
  [/^more (.+)$/,1,null,'concept',false],[/^less (.+)$/,-1,null,'concept',false],
  // The bare catch-all carries no frame of its own, so it inherits
  // the hinge sign (bareSign): under 'except' a bare target is an
  // exclusion (away); under any other pivot -- and after an 'also'
  // hinge -- it is the additive default (toward). The explicit
  // frames above keep their own sign -- except under 'except',
  // whose exclusion governs the whole clause: a positive frame
  // under it flips to exclusion, so 'except more metal' and
  // 'except more like Beta' move AWAY, with their dose intact.
  // A bare target under 'except' also resolves as an artist
  // first: an exclusion names a thing (an artist, an area), not
  // a description, and a bare artist there moves away like a
  // 'less like' clause, not a symbolic subtraction. 'without X'
  // and 'with no X' clauses arrive under this same state (their
  // scaffolding stripped in parseNL / splitSegments).
  [/^(.+)$/,bareSign,null,underExcept?'artist':'concept',false]
 ];
 for(const [re,frameSign,fallback,prefer,like] of patterns){
  const m=re.exec(rest);if(!m)continue;
  const sign=underExcept?-Math.abs(frameSign):frameSign;
  const targetText=m[1].trim(),targetSpan=trimSpan(text,[e-suffixLen-targetText.length,e-suffixLen]);
  const bracket=bracketSpan(text,targetSpan);
  const found=bracket?await resolveSet(cx,text,bracket,setMemberSpans(text,bracket[0]+1,bracket[1]-1)):await resolveTarget(cx,text.slice(...targetSpan),targetSpan,prefer);
  if(!found){cx.invalid++;return null;}
  const op={sign,kind:found.kind,target:found.target,magnitude:mag??fallback??DEFAULT_MAGNITUDE};
  op.doseSource='default';
  if(!doseExact&&!dosePhrase){op.dosePrior={interval:[Math.max(0,op.magnitude*.5),Math.min(1,op.magnitude*1.5)],provisional:true};op.dosePhrase='unquantified move';}
  if(doseExact)op.doseSource='numeric';
  else if(dosePhrase){
   op.doseSource='lexical';op.dosePhrase=dosePhrase;
   const prior=priors[dosePhrase];
   if(prior)op.dosePrior=prior;
  }
  if(found.kind==='artist')op.relation=like?(sign>0?'toward':'away'):underExcept?'away':(sign>0?'add':'subtract');
  else op.relation=sign>0?'toward':'away';
  return op;
 }
 cx.invalid++;
 cx.clauses.push({span,ok:false,confidence:0,message:'Could not understand: '+raw});
 return null;
}

// Shared hinge recognition for parsing and completion. The predicate
// remains meaningful even when its destination is not yet grounded.
// Bare 'as' is the role frame ('X as a Y'); 'as if' stays first in
// the alternation so the counterfactual wins where both could match,
// and 'what if' is the same conditional frame asked as a question.
// 'without' precedes 'with' in the alternation so the longer word
// wins: as a pivot it is the exclusion frame (see parseNL), where
// bare 'with' is the additive one.
const HINGE=/\s+(what if|as if|if(?:\s+only)?|but|except(?:\s+that)?|without|with|as)(?:\s+|$)/gi;
const SUBJECT=/^(?:he|she|they|it|we)\s+/i;
const STATE=/^(?:had been|would be|could be|were|was|is|are)\s+/i;
function hinges(text){
 return [...text.matchAll(HINGE)].map(m=>({index:m.index,end:m.index+m[0].length,word:m[1].toLowerCase(),span:trimSpan(text,[m.index,m.index+m[0].length])}));
}
function predicateStart(text,start){
 start+=text.slice(start).match(/^\s*/)[0].length;
 let tail=text.slice(start),m=SUBJECT.exec(tail);
 if(m){start+=m[0].length;tail=text.slice(start)}
 m=STATE.exec(tail);if(m)start+=m[0].length;
 return start;
}
// The 'as' frame names a role ('X as a gangster rapper'): the
// predicate's leading article is frame syntax, not part of the
// target, so parsing and completion both start the clause after it.
function articleEnd(text,start){
 const m=/^(?:a|an)\s+/i.exec(text.slice(start));
 return m?start+m[0].length:start;
}
// Conditional-frame scaffolding ('if he made jazz', 'if she played
// metal', 'if they were a punk band'): a subject pronoun, an
// auxiliary and a creation/performance verb at the head of a
// conditional clause are the frame's grammar, not the target.
// FRAME_VERBS is a CLOSED list and only the clause-initial
// position strips: evocative verb phrases are content and survive
// whole ('if they smoked crack' keeps 'smoked crack', 'if he died
// young' keeps 'died young' -- neither verb is on the list). Each
// step strips only when something remains after it, so a strip
// never empties the target ('if he made' keeps 'made').
// Voice matters: after a BE-auxiliary the verb is a passive
// participle and part of the predicate's content, so the verb
// step stops -- 'if he were recorded underwater' keeps 'recorded
// underwater' whole. After a HAVE-auxiliary the perfect is still
// the frame's own verb: 'if he had recorded jazz' -> 'jazz'.
const SCAFFOLD_AUX=/^(?:had been|would be|could be|were|was|is|are|had|did|would|could|’d|'d)\s+/i;
const SCAFFOLD_BE=/^(?:had been|would be|could be|were|was|is|are)\b/i;
const FRAME_VERBS=new Set(['made','recorded','played','sang','wrote','becomes','became','goes','went']);
function stripScaffold(text,start){
 let s=start,passive=false;
 for(let n=0;n<4;n++){
  const tail=text.slice(s);
  let m=SUBJECT.exec(tail);
  if(m&&tail.slice(m[0].length).trim()){s+=m[0].length;continue}
  m=SCAFFOLD_AUX.exec(tail);
  if(m&&tail.slice(m[0].length).trim()){
   if(SCAFFOLD_BE.test(m[0]))passive=true;
   s+=m[0].length;continue;
  }
  m=/^([A-Za-z]+)\s+/.exec(tail);
  if(!passive&&m&&FRAME_VERBS.has(m[1].toLowerCase())&&tail.slice(m[0].length).trim()){s+=m[0].length;continue}
  m=/^(?:a|an)\s+/i.exec(tail);
  if(m&&tail.slice(m[0].length).trim()){s+=m[0].length;continue}
  break;
 }
 return s;
}
async function parseNL(cx,text,pivot){
 const baseSpan=pivot.baseSpan||trimSpan(text,[0,pivot.index]);
 // A bracketed base is a set: the expression moves from the
 // set's centroid, and the artist failure paths below never see
 // it. ('[A, B] but more X' -- the commas are the set's own.)
 const baseBracket=bracketSpan(text,baseSpan);
 let base=null;
 if(baseBracket){
  const set=await resolveSet(cx,text,baseBracket,setMemberSpans(text,baseBracket[0]+1,baseBracket[1]-1),'origin');
  if(set){base={kind:'set',target:set.target};cx.base=base}
  else cx.invalid++;
 }else{
  base=await resolveArtist(cx,text.slice(baseSpan[0],baseSpan[1]),baseSpan);
  if(!base)cx.invalid++;
  // A dual base ('Alpha and Beta but ...') is not supported. When
  // the whole base fails but its head resolves, fail on the second
  // name itself, so the underline names what is unsupported rather
  // than the second artist being absorbed anywhere downstream.
  if(!base){
   const dual=/^(.+?)\s+and\s+(.+)$/i.exec(text.slice(...baseSpan));
   if(dual&&await cx.context.lookupArtist(dual[1].trim()))
    cx.clauses.push({span:[baseSpan[0]+dual[0].length-dual[2].length,baseSpan[1]],role:'origin',ok:false,confidence:0,message:'One base artist at a time: '+dual[2].trim()+' is a second base'});
  }
 }
 const ops=[];
 annotate(cx,'hinge',pivot.span);
 // Conditional predicates keep their scaffolding for
 // stripScaffold, which needs the whole pronoun + auxiliary
 // sequence in view (a BE-auxiliary makes the following verb a
 // passive participle -- content, not scaffolding); every other
 // pivot takes the shared predicateStart as before.
 const conditional=/\bif\b/.test(pivot.word);
 let start=conditional?pivot.end:predicateStart(text,pivot.end);
 if(pivot.word==='as')start=articleEnd(text,start);
 const segments=splitSegments(text,start);
 if(/(?:,\s*|\s+and\s+)$/i.test(text))invalidClause(cx,[text.length,text.length],'Expected another movement.');
 if(!segments.length)invalidClause(cx,[text.length,text.length],'Expected a movement after but.');
 // Hinge polarity: 'except' is a distinct operator, not a generic
 // pivot -- its exclusion governs every clause it reaches, whether
 // it is the pivot, a mid-expression hinge (seg.except, cut by
 // splitSegments) or a segment-initial word left by a comma cut.
 // A bare target under it moves away, and parseNLClause flips the
 // framed clauses too. An 'also' hinge resets the exclusion to
 // the additive default for its own clause and everything after,
 // and so does a 'but' cut (seg.reset). The 'without' pivot
 // carries the same exclusion from the start.
 let bareSign=/^except/i.test(pivot.word)||pivot.word==='without'?-1:1;
 let underExcept=bareSign<0;
 let firstSegment=true;
 for(const seg of segments){
  let span=seg.span;
  const preSign=bareSign,preExcept=underExcept;
  if(seg.also){bareSign=1;underExcept=false}
  if(seg.except){bareSign=-1;underExcept=true}
  else if(seg.reset){bareSign=1;underExcept=false}
  // Hinge precedence at a clause boundary: hinge recognition
  // runs BEFORE target resolution. A segment that opens with a
  // hinge word is framed by it -- the word is stripped here and
  // governs the clause (the exclusion hinges set the except
  // state, the additive hinges 'but' / 'with' reset it, 'as'
  // sheds its article, an 'if' head makes the segment
  // conditional) -- and is never absorbed into the target
  // phrase. The one exception is the artist-name guard: when
  // the WHOLE segment resolves as an artist, the name stands
  // ('As I Lay Dying' after a comma is the band, not a role
  // frame), exactly as an artist named Also or Without Warning
  // resolves whole elsewhere in this parser.
  let segConditional=conditional;
  const segText=text.slice(...span);
  const bh=/^(except(?:\s+that)?|without(?:\s+any)?|with\s+no|but|with|as|what\s+if|if)\s+/i.exec(segText);
  if(bh&&!(await cx.context.lookupArtist(segText))){
   const word=bh[1].toLowerCase().replace(/\s+/g,' ');
   annotate(cx,'hinge',trimSpan(text,[span[0],span[0]+bh[0].length]));
   span=trimSpan(text,[span[0]+bh[0].length,span[1]]);
   if(word.startsWith('except')||word.startsWith('without')||word==='with no'){bareSign=-1;underExcept=true}
   else if(word==='but'||word==='with'){bareSign=1;underExcept=false}
   else if(word==='as')span=[articleEnd(text,span[0]),span[1]];
   else segConditional=true;
  }else if(!bh&&seg.opener&&/^(?:except|without|with no|but)$/.test(seg.opener)){
   // The segment was opened by a hinge cut, so the hinge word
   // sits immediately before it in the text. If hinge + segment
   // is an artist's name, the cut split a name, not a clause
   // ('..., Without Warning' as a bare target): rejoin it and
   // restore the polarity from before the hinge.
   const w=seg.opener,back=span[0]-w.length-1;
   if(back>=0&&text[span[0]-1]===' '&&text.slice(back,span[0]-1).toLowerCase()===w
    &&await cx.context.lookupArtist(text.slice(back,span[1]))){
    span=[back,span[1]];bareSign=preSign;underExcept=preExcept;
   }
  }
  // A pivot's own frame can leave a word behind on the first
  // segment: 'any' after a 'without' pivot, 'no' after a 'with'
  // pivot. Strip those too, on the first segment only; the
  // remainder resolves artist-first under parseNLClause like a
  // bare 'except' target.
  const leftover=firstSegment?(pivot.word==='without'?/^any\s+/i:pivot.word==='with'?/^no\s+/i:null):null;
  const lh=leftover?.exec(text.slice(...span));
  if(lh){
   annotate(cx,'hinge',trimSpan(text,[span[0],span[0]+lh[0].length]));
   span=trimSpan(text,[span[0]+lh[0].length,span[1]]);
   bareSign=-1;underExcept=true;
  }
  firstSegment=false;
  // Conditional clauses restart their frame per segment: strip
  // each segment's own scaffolding (see stripScaffold).
  if(segConditional){
   const stripped=stripScaffold(text,span[0]);
   if(stripped>span[0]&&stripped<span[1])span=[stripped,span[1]];
  }
  const op=await parseNLClause(cx,text,span,bareSign,underExcept);
  if(op)ops.push(op);
 }
 return base?{base,ops}:null;
}

// --- symbolic surface -----------------------------------------------------
// expr := term (('+'|'-'|',') term)* ; term := factor (('*'|'/') factor)* ;
// factor := '(' expr ')' | number ['%'] [factor] | '[' set ']' | operand.
// A set's commas are its own (consumed inside the factor), never the
// expr-level additive comma.

const MINUS=/[-−–]/;
function tokenize(text){
 const tokens=[];let i=0;
 const alnum=c=>/[\p{L}\p{N}]/u.test(c||'');
 while(i<text.length){
  const c=text[i];
  if(/\s/.test(c)){i++;continue}
  if(/[0-9]/.test(c)||(c==='.'&&/[0-9]/.test(text[i+1]||''))){
   const s=i;while(i<text.length&&/[0-9.]/.test(text[i]))i++;
   tokens.push({t:'num',value:Number(text.slice(s,i)),span:[s,i]});continue;
  }
  if(c==='%'){tokens.push({t:'pct',span:[i,i+1]});i++;continue}
  if('()+*/,[]'.includes(c)){tokens.push({t:'op',op:c,span:[i,i+1]});i++;continue}
  if(MINUS.test(c)&&!(alnum(text[i-1])&&alnum(text[i+1]))){tokens.push({t:'op',op:'-',span:[i,i+1]});i++;continue}
  const s=i;
  while(i<text.length){
   const ch=text[i];
   if(/\s/.test(ch)||'()+*/,[]%'.includes(ch))break;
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
  if(tok.t==='op'&&tok.op==='['){
   at++;
   // A bracketed set: member token runs separated by commas at
   // this bracket's own depth (a nested set keeps its commas).
   // The token walk only finds the boundaries; the members
   // resolve from their source spans through resolveSet,
   // exactly as the text path resolves them.
   const memberSpans=[];let depth=1,first=null,last=null,closed=false;
   const flush=()=>{if(first)memberSpans.push([first.span[0],last.span[1]]);first=null;last=null};
   while(at<tokens.length){
    const t=tokens[at];
    if(t.t==='op'&&t.op===']'&&depth===1){flush();at++;closed=true;break}
    if(t.t==='op'&&t.op===','&&depth===1){
     if(first)flush();else memberSpans.push([t.span[0],t.span[0]]);
     at++;continue;
    }
    if(t.t==='op'&&t.op==='[')depth++;
    else if(t.t==='op'&&t.op===']')depth--;
    if(!first)first=t;
    last=t;at++;
   }
   if(!closed){cx.invalid++;cx.clauses.push({span:tok.span,ok:false,confidence:0,message:'Missing closing bracket'});return {form:'invalid',span:tok.span}}
   const span=[tok.span[0],tokens[at-1].span[1]];
   const found=await resolveSet(cx,text,span,memberSpans);
   if(!found){cx.invalid++;return {form:'invalid',span}}
   return {form:'operand',kind:'set',target:found.target,mag:null,span};
  }
  if(tok.t==='num'){
   at++;let value=tok.value,pct=false;
   if(peek()?.t==='pct'){at++;pct=true;value/=100}
   annotate(cx,'magnitude',[tok.span[0],tokens[at-1].span[1]]);
   if(!Number.isFinite(value)){invalidClause(cx,tok.span,'Invalid number');return {form:'invalid',span:tok.span}}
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
 if(flat.base.kind!=='artist'&&flat.base.kind!=='set'){
  cx.invalid++;
  cx.clauses.push({span:root.span||[0,text.length],ok:false,confidence:0,message:'Start with an artist or a set'});
  return null;
 }
 return {base:flat.base.kind==='set'?flat.base:flat.base.target,ops:flat.ops};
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
 if(node.form==='operand'){
  const op={sign,kind:node.kind,target:node.target,magnitude:node.mag??(node.kind==='artist'?1:DEFAULT_MAGNITUDE)};
  // Symbolic + / - on an artist is the composer's form: raw addition /
  // subtraction, never movement toward or away (that is the like-clauses).
  // On a direction it is movement toward / away from the area's centroid.
  op.doseSource=node.mag!==null&&node.mag!==undefined?'numeric':node.kind==='artist'?'symbolic':'default';
  if(node.kind==='artist')op.relation=sign>0?'add':'subtract';
  else op.relation=sign>0?'toward':'away';
  ast.ops.push(op);return;
 }
 if(node.form==='bin'&&(node.op==='+'||node.op==='-')){
  appendTerm(cx,ast,node.l,sign);appendTerm(cx,ast,node.r,node.op==='-'?-sign:sign);return;
 }
 if(node.form==='bin'){ast.ops.push({sign,kind:'expr',target:flatten(cx,node),magnitude:1,combine:node.op==='*'?'hadamard':'divide'});return}
 if(node.form==='scalar'){cx.invalid++;cx.clauses.push({span:node.span,ok:false,confidence:0,message:'A number needs an artist or direction to act on'})}
}
function combineWith(cx,ast,node,combine){
 if(node.form==='scalar'){if(combine==='divide'&&node.value===0){invalidClause(cx,node.span,'Cannot divide by zero');return}ast.ops.push({sign:1,kind:'scalar',target:null,magnitude:combine==='divide'?1/node.value:node.value,combine:'scale'});return}
 if(node.form==='operand'){ast.ops.push({sign:1,kind:node.kind,target:node.target,magnitude:node.mag??1,combine});return}
 if(node.form==='bin'){ast.ops.push({sign:1,kind:'expr',target:flatten(cx,node),magnitude:1,combine})}
}

const RuleParser={
 name:'rules',
 async parse(text,context){
  const clauses=[];
  if(!text.trim())return {ast:null,clauses};
  const cx={context,clauses,annotations:[],directions:directionIndex(context.directions||DEFAULT_DIRECTIONS),invalid:0};
  const candidates=hinges(text);
  let pivot=candidates[0];
  // A leading counterfactual ('like if John Mayer ...') places the
  // hinge before the subject. Resolve the longest exact artist prefix,
  // keeping the rest of the predicate verbatim. Never treat 'Like' as
  // the origin just because an artist of that name exists.
  const introductory=/^\s*(?:like\s+if|as\s+if|if)\s+/i.exec(text);
  if(introductory){
   const start=introductory[0].length,tail=text.slice(start);
   const boundaries=[...tail.matchAll(/\s+/g)].map(m=>start+m.index).slice(0,8).reverse();
   for(const end of boundaries){
    if(await context.lookupArtist(text.slice(start,end))){
     pivot={index:0,end,word:introductory[0].trim(),span:trimSpan(text,[0,start]),baseSpan:[start,end]};
     break;
    }
   }
   if(!pivot?.baseSpan){
    const span=trimSpan(text,[start,text.length]);
    return {ast:null,clauses:[{span,role:'origin',ok:false,message:'Identify the artist after '+introductory[0].trim()}],annotations:[{span:trimSpan(text,[0,start]),role:'hinge'}]};
   }
  }
  // Full exact names win over hinge-like words embedded in artist names.
  // Then try the longest viable prefix (e.g. an artist named X with Y).
  if(pivot&&!pivot.baseSpan){
   const full=text.length<=200?await context.lookupArtist(text.trim()):null;
   if(full){
    const span=trimSpan(text,[0,text.length]);
    return {ast:{base:full,ops:[]},base:full,clauses:[{span,role:'origin',ok:true,ref:full}],annotations:[{span,role:'origin'}]};
   }
   for(const candidate of [...candidates].reverse()){
    if(await context.lookupArtist(text.slice(0,candidate.index).trim())){pivot=candidate;break}
   }
  }
  const start=pivot?pivot.end:0;
  const explicit=explicitStart(text.slice(start).trimStart())&&(pivot||/\bstarting from\s+/i.test(text));
  if(explicit&&pivot)annotate(cx,'hinge',pivot.span);
  const ast=explicit?await parseExplicitSequence(cx,text,pivot?trimSpan(text,[0,pivot.index]):null,start)
   :pivot?await parseNL(cx,text,pivot):await parseSymbolic(cx,text);
  clauses.sort((a,b)=>a.span[0]-b.span[0]);
  if(!pivot&&!explicit){
   const first=clauses.find(c=>c.role==='target');
   if(first){first.role='origin';if(first.ref)cx.base=first.ref;}
  }
  // An incomplete clause can contain an apparent modifier, but don't
  // label parts of successfully resolved artist names as modifiers.
  for(const c of clauses){
   if(c.role)annotate(cx,c.role,c.span);
   if(!c.ok&&c.role==='target'){
    const raw=text.slice(...c.span).toLowerCase();
    const m=(context.modifiers||[]).filter(m=>m.scope==='operand'&&raw.startsWith(m.form.toLowerCase()+' ')).sort((a,b)=>b.form.length-a.form.length)[0];
    if(m)annotate(cx,'modifier',[c.span[0],c.span[0]+m.form.length],{tentative:true});
   }
  }
  return {ast:cx.invalid?null:ast,base:cx.base||ast?.base||null,clauses,annotations:cx.annotations};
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
// Dealt fresh on every regenerate, in two leading families:
// semantic sentences (a real artist, a predicate, a genre or
// word target -- tilted toward vivid adjectives) and bracketed
// placement arrays, the discovery surface that teaches the
// word lookup. Membership arithmetic from the verified pool
// below and symbolic +/- forms are minority flavours.

const ARTIST_POOL=[
 ['Taylor Swift','pop'],['Katy Perry','pop'],['Metallica','metal'],['Slayer','metal'],
 ['ABBA','pop'],['The Beatles','rock'],['Beyoncé','pop'],['Kendrick Lamar','hip-hop'],
 ['The Killers','rock'],['Miles Davis','jazz'],['Johnny Cash','country'],['Daft Punk','electronic'],
 ['Ramones','punk'],['James Brown','funk'],['Mahalia Jackson','church music'],
 ['Ludwig van Beethoven','classical'],['Pinkfong','novelty'],['The Wiggles','novelty']
];
// Membership suggestions are built only from memberships the atlas
// itself asserts: every (group, member) pair below was verified
// against the published snapshot (topology membership edges,
// person -> group; group and members resolved to their famous
// bearers; snapshot 2d1470deb437511be747), and names are spelled as
// the atlas stores them. Deliberately absent: AC/DC (its '/' is
// the divide operator in the symbolic grammar, so a dealt card
// naming it could not parse as written), any name carrying a comma
// (a clause separator), and ABBA's 'Frida' (a bare first name the
// lookup cannot resolve unambiguously).
const MEMBERSHIP_POOL=[
 ["The Beatles",["Paul McCartney","John Lennon","George Harrison","Ringo Starr","Pete Best"]],
 ["Queen",["Freddie Mercury","Brian May","Roger Taylor","John Deacon"]],
 ["ABBA",["Benny Andersson","Björn Ulvaeus","Agnetha Fältskog"]],
 ["Metallica",["James Hetfield","Lars Ulrich","Kirk Hammett","Robert Trujillo","Jason Newsted","Dave Mustaine","Cliff Burton"]],
 ["Megadeth",["Dave Mustaine","David Ellefson","Marty Friedman","Kiko Loureiro"]],
 ["Slayer",["Tom Araya","Kerry King","Jeff Hanneman","Dave Lombardo"]],
 ["Soundgarden",["Chris Cornell","Kim Thayil","Ben Shepherd","Matt Cameron","Jason Everman"]],
 ["Audioslave",["Chris Cornell","Tom Morello","Tim Commerford","Brad Wilk"]],
 ["Rage Against the Machine",["Zack de la Rocha","Tom Morello","Tim Commerford","Brad Wilk"]],
 ["Pearl Jam",["Eddie Vedder","Stone Gossard","Jeff Ament","Mike McCready","Matt Cameron","Jack Irons"]],
 ["Temple of the Dog",["Chris Cornell","Eddie Vedder","Stone Gossard","Jeff Ament","Mike McCready","Matt Cameron"]],
 ["Pink Floyd",["David Gilmour","Roger Waters","Nick Mason","Richard Wright","Syd Barrett"]],
 ["Led Zeppelin",["Jimmy Page","Robert Plant","John Paul Jones","John Bonham"]],
 ["Black Sabbath",["Ozzy Osbourne","Tony Iommi","Geezer Butler","Bill Ward","Ronnie James Dio","Ian Gillan"]],
 ["Dio",["Ronnie James Dio","Vivian Campbell","Jimmy Bain","Vinny Appice"]],
 ["Heaven & Hell",["Ronnie James Dio","Tony Iommi","Geezer Butler","Vinny Appice"]],
 ["Genesis",["Peter Gabriel","Phil Collins","Tony Banks","Mike Rutherford","Steve Hackett"]],
 ["Van Halen",["Edward Van Halen","Alex Van Halen","David Lee Roth","Sammy Hagar","Michael Anthony"]],
 ["Nirvana",["Kurt Cobain","Krist Novoselic","Dave Grohl","Jason Everman"]],
 ["Foo Fighters",["Dave Grohl","Taylor Hawkins","Nate Mendel","Pat Smear","Chris Shiflett"]],
 ["The Smiths",["Morrissey","Johnny Marr","Andy Rourke","Mike Joyce"]],
 ["The Rolling Stones",["Mick Jagger","Keith Richards","Ronnie Wood","Charlie Watts","Bill Wyman","Brian Jones"]],
 ["Deep Purple",["Ian Gillan","Ritchie Blackmore","Jon Lord","Roger Glover","Ian Paice","David Coverdale"]],
 ["U2",["Bono","The Edge","Adam Clayton"]],
 ["The Who",["Pete Townshend","Roger Daltrey","John Entwistle","Keith Moon"]],
 ["Rush",["Geddy Lee","Alex Lifeson","Neil Peart"]],
 ["Iron Maiden",["Bruce Dickinson","Steve Harris","Dave Murray","Adrian Smith","Nicko McBrain","Paul Di’Anno"]],
 ["Alice in Chains",["Layne Staley","Jerry Cantrell","Sean Kinney","Mike Starr","William DuVall"]],
 ["Stone Temple Pilots",["Scott Weiland","Dean DeLeo","Robert DeLeo","Eric Kretz","Chester Bennington"]],
 ["Red Hot Chili Peppers",["Anthony Kiedis","Flea","Chad Smith","John Frusciante","Josh Klinghoffer","Dave Navarro","Jack Irons","Hillel Slovak"]],
 ["Joy Division",["Ian Curtis","Bernard Sumner","Peter Hook","Stephen Morris"]],
 ["New Order",["Bernard Sumner","Peter Hook","Stephen Morris","Gillian Gilbert"]],
 ["Cream",["Eric Clapton","Jack Bruce","Ginger Baker"]],
 ["The Yardbirds",["Eric Clapton","Jeff Beck","Jimmy Page","Keith Relf","Chris Dreja"]],
 ["Blind Faith",["Eric Clapton","Steve Winwood","Ginger Baker","Ric Grech"]],
 ["Nine Inch Nails",["Trent Reznor","Atticus Ross"]]
];
const MEMBER_OF=new Map();
for(const [g,ms] of MEMBERSHIP_POOL)for(const m of ms){
 if(!MEMBER_OF.has(m))MEMBER_OF.set(m,[]);
 MEMBER_OF.get(m).push(g);
}
const POOL_PEOPLE=[...MEMBER_OF.keys()];
const BRIDGE_PEOPLE=POOL_PEOPLE.filter(p=>MEMBER_OF.get(p).length>1);
// Quantity words for suggestions, grouped by rung of the dosage
// ladder. Every word is an INTENSIFIERS entry, so the parser
// prices any dealt dose at its pinned lexicon value; a deal walks
// the rungs (see dose() in suggestExpressions) instead of
// repeating one degree.
const DOSE_BANDS=[
 ['a tiny bit','slightly','a bit'],
 ['somewhat','a fair bit','a good bit'],
 ['much','a lot','a great deal'],
 ['way','insanely','extremely']
];
// Vivid affect/texture adjectives for semantic targets and
// array bare items, curated for entertainment value and verified
// groundable before inclusion, in two tiers. Tier one appears in
// the lexicon's descriptor inventory, the grounding records, the
// verb-phrase harvest or the SPLADE expansion set (bright,
// brooding, burning, calm, dark, dramatic, dreamy, dusty,
// earnest, ecstatic, euphoric, gentle, happy, heavy, howling,
// joyful, mellow, nostalgic, playful, rebellious, romantic, sad,
// silly, smoky, swampy, tender, twangy). Tier two is attested in
// the folk word harvest with at least three artist/track anchor
// records each (annoying 196, angry 932, bitter 64, cheerful 341,
// cocky 4, cosmic 537, eerie 329, frantic 35, fuzzy 96, gloomy
// 228, gritty 105, haunted 66, lonely 121, manic 54, melancholy
// 5083, shrill 3, sleepy 242, sweaty 18, weird 1780, wild 82,
// sweet 1799). Candidates that grounded nowhere (feral, furious,
// wicked, soft-spoken neutrals like pleasant or nice) were
// dropped, not padded in.
const ADJECTIVE_POOL=[
 'bright','brooding','burning','calm','dark','dramatic','dreamy','dusty',
 'earnest','ecstatic','euphoric','gentle','happy','heavy','howling','joyful',
 'mellow','nostalgic','playful','rebellious','romantic','sad','silly','smoky',
 'swampy','tender','twangy',
 'angry','annoying','bitter','cheerful','cocky','cosmic','eerie','frantic',
 'fuzzy','gloomy','gritty','haunted','lonely','manic','melancholy','shrill',
 'sleepy','sweaty','sweet','weird','wild'
];
// Evocative attested phrases for array bare items: 'smoke weed'
// and 'died young' clear the verb-phrase evidence rule, 'sold my
// soul' is attested in the same harvest, and the scene phrases
// are grounding records. ('smoked crack' grounds nowhere and is
// not here.)
const ARRAY_PHRASES=[
 'smoke weed','died young','sold my soul','a dive bar','a mosh pit','a funeral',
 'a honky-tonk','a roller disco','a block party','a protest march','a rave','a wedding'
];
function suggestExpressions(directions,count=6,rng=Math.random,popularArtists=[]){
 const dirs=(directions||DEFAULT_DIRECTIONS).filter(d=>d.kind!=='axis');
 const pool=popularArtists.length?popularArtists:ARTIST_POOL.map(a=>a[0]);
 const pick=list=>list[Math.floor(rng()*list.length)];
 // Prefer the top half of the chart without confining examples to it.
 const artist=()=>pool[Math.min(pool.length-1,Math.floor(Math.pow(rng(),1.65)*pool.length))];
 const descriptor=d=>pick([d.name,...(d.aliases||[]),...(d.descriptors||[]),...(d.phrase?[d.phrase]:[])]);
 // Differentiated doses: a deal starts on a random rung and steps
 // to the next rung for each dosed card, so one deal's degrees
 // spread across the ladder -- a slight one, a moderate one, an
 // extreme one -- rather than repeating a favourite.
 const usedDoses=new Set();let rung=Math.floor(rng()*DOSE_BANDS.length);
 const dose=()=>{
  for(let k=0;k<DOSE_BANDS.length;k++){
   const band=DOSE_BANDS[(rung+k)%DOSE_BANDS.length].filter(w=>!usedDoses.has(w));
   if(band.length){rung=(rung+k+1)%DOSE_BANDS.length;const w=pick(band);usedDoses.add(w);return w}
  }
  return pick(DOSE_BANDS.flat());
 };
 // Semantic targets are genre-led, as the deck originally
 // was: a clause's genre/word slot lands on the direction's
 // own surfaces about 71% of the time and on a word from the
 // adjective pool about 29% of the time -- words are in
 // there, at roughly a quarter to a third of targets, without
 // taking the family over. Targets never repeat within a
 // deal -- semantic and array draws share the used set, so
 // the variety is visible in every hand.
 const usedTargets=new Set();
 const target=d=>{
  for(let k=0;k<4;k++){
   const w=rng()<.29?pick(ADJECTIVE_POOL):descriptor(d);
   if(!usedTargets.has(w)){usedTargets.add(w);return w}
  }
  const w=descriptor(d);usedTargets.add(w);return w;
 };
 const arrayBare=()=>{
  for(let k=0;k<5;k++){
   const w=rng()<.72?pick(ADJECTIVE_POOL):pick(ARRAY_PHRASES);
   if(!usedTargets.has(w)){usedTargets.add(w);return w}
  }
  return null;
 };
 const outsider=g=>{const cand=POOL_PEOPLE.filter(p=>!g[1].includes(p));return cand.length?pick(cand):null};
 // Membership cards are ALWAYS symbolic -- G - M, G - M + P,
 // P - G, G + P, glyphs only. The natural-language spellings
 // ('but without', 'except') belong to the semantic family;
 // a membership relationship is drawn as arithmetic. Compound
 // forms are weighted first, so most membership cards carry
 // two operators.
 const makeMembership=()=>{
  const g=pick(MEMBERSHIP_POOL),m=pick(g[1]);
  const form=pick(['minusAdd','minusAdd','minusAdd','minusAdd','minus','plus','personMinus','personPlus']);
  if(form==='minus')return {base:g[0],text:g[0]+' - '+m};
  if(form==='minusAdd'){const q=outsider(g);return q?{base:g[0],text:g[0]+' - '+m+' + '+q}:{base:g[0],text:g[0]+' - '+m}}
  if(form==='plus'){const q=outsider(g);return q?{base:g[0],text:g[0]+' + '+q}:{base:g[0],text:g[0]+' - '+m}}
  if(form==='personMinus'){const p=pick(POOL_PEOPLE);return {base:p,text:p+' - '+pick(MEMBER_OF.get(p))}}
  // personPlus: a bridge person (two or more pool groups) paired
  // with one of their other bands.
  const p=pick(BRIDGE_PEOPLE);return {base:p,text:p+' + '+pick(MEMBER_OF.get(p))};
 };
 // A real artist, a semantic predicate, a genre or word
 // target -- one clause or two, dosed from the lexicon ladder,
 // genre-led with word targets mixed in from the adjective
 // pool (see target()). (The symbolic A - B + C form that
 // used to ride along here moved to makeSymbolic.)
 const makeSemantic=()=>{
  const a=artist(),b=artist(),d=pick(dirs),d2=pick(dirs);
  if(!a||a===b)return null;
  const t=pick([
   ()=>a+' but '+dose()+' more '+target(d),
   ()=>a+' but less '+target(d),
   ()=>a+' but '+dose()+' less like '+b,
   ()=>a+' but more like '+b,
   ()=>a+' but less popular',
   ()=>a+' if they were '+target(d),
   ()=>a+' but more '+target(d)+', less like '+b,
   ()=>a+' but more like '+b+' and less '+target(d),
   ()=>a+' but '+target(d)+' and '+target(d2),
   ()=>a+' but '+dose()+' more '+target(d)+', less '+target(d2),
   ()=>a+' except '+d.name+', and also '+target(d2)
  ])();
  return t?{base:a,text:t}:null;
 };
 // Symbolic +/- on artists alone: one compound form, kept as a
 // minority flavour beside the membership cards.
 const makeSymbolic=()=>{
  const a=artist(),b=artist(),c=artist();
  if(!a||a===b||!c||c===a||c===b)return null;
  return {base:a,text:a+' - '+b+' + '+c};
 };
 // Bracketed placement arrays: the discovery family -- small,
 // word-led sets that teach the lookup by example ([gay],
 // [annoying], [smoke weed]). Bare items are language, drawn
 // from the same verified pools as the semantic targets;
 // occasionally one prefixed item rides along (artist: names
 // an artist, genre: names an area) so the cards also teach
 // the prefix convention. A single-item array is a common,
 // legitimate shape here: the pure lookup. Item text may not
 // carry a comma or a bracket -- commas are the item
 // separator, so comma-bearing artist names in the chart pool
 // are filtered out here rather than dealt broken.
 const arraySafe=s=>!/[,\[\]]/.test(s);
 const arrayArtist=()=>{
  for(let k=0;k<6;k++){const a=artist();if(a&&arraySafe(a))return a}
  const safe=ARTIST_POOL.map(x=>x[0]).filter(arraySafe);
  return safe.length?pick(safe):null;
 };
 const arrayGenre=()=>{
  const d=pick(dirs),forms=[d.name,...(d.aliases||[])].filter(arraySafe);
  return 'genre:'+pick(forms.length?forms:[d.name]);
 };
 const makeArray=()=>{
  const form=pick(['single','single','pair','pair','triple','wordGenre','wordArtist']);
  const items=[];
  const bare=()=>{const w=arrayBare();if(w)items.push(w)};
  if(form==='single')bare();
  else if(form==='pair'){bare();bare()}
  else if(form==='triple'){bare();bare();bare()}
  else if(form==='wordGenre'){bare();items.push(arrayGenre())}
  else{bare();const a=arrayArtist();if(a)items.push('artist:'+a)}
  if(!items.length)return null;
  const text='['+items.join(', ')+']';
  const lead=items.find(i=>i.startsWith('artist:'));
  return {base:lead?lead.slice(7):text,text};
 };
 const makePercent=()=>{
  const a=artist(),d=pick(dirs);
  if(!a)return null;
  return {base:a,text:a+' + '+pick([10,15,25,50,75])+'% '+d.name};
 };
 // The deal's mix (slot weights per mille): semantic sentences
 // are most of the deck (~68.5%) -- the variety lives in their
 // targets, not in the forms -- with bracketed placement
 // arrays ~20% as the discovery surface, membership ~5%
 // (always symbolic) and symbolic +/- ~6% beside it, together
 // a small minority. Explicit-percent cards are a rarity:
 // 0.5% of slots, still capped at one per deal, so a % card
 // shows up in roughly one deal in several.
 const families=[[685,makeSemantic],[200,makeArray],[50,makeMembership],[60,makeSymbolic],[5,makePercent]];
 const drawFamily=()=>{let r=rng()*1000;for(const [w,f] of families){if((r-=w)<0)return f}return makeSemantic};
 const out=new Set(),used=new Set();let guard=0,pctDealt=false;
 while(out.size<count&&guard++<200&&dirs.length){
  const make=drawFamily();
  if(make===makePercent&&pctDealt)continue;
  const card=make();
  if(!card||used.has(card.base)||out.has(card.text))continue;
  if(make===makePercent)pctDealt=true;
  used.add(card.base);out.add(card.text);
 }
 return [...out];
}

// Suggestion selection against measured context. The context (built
// by the client from the evaluator's arithContext, never per
// keystroke) carries the base artist's neighbourhood scale rho, the
// step alpha toward the current clause's resolved direction, and a
// per-direction alpha table. Magnitude suggestions are capped at 3:
// the lexical rungs nearest {alpha/2, alpha, min(2*alpha, 1)} -- a
// finer, the standard and a bolder step for THIS base->target
// distance, so a far target and a near one offer visibly different
// trios. With no resolved target the rungs gather around fractions
// of rho instead; with no context at all, around a fixed spread of
// the ladder. Target suggestions are capped at 2, one per direction:
// with alphas known, directions in the interesting band win -- a
// step in [0.15, 0.65] changes the base meaningfully without
// arriving at (alpha ~ 1) or barely moving toward (alpha ~ 0) the
// target -- and nearer the band centre first; without, the first
// two in catalog order, as before. Variety is deterministic: a hash
// of the context key breaks near-ties between rungs and rotates the
// trio's presentation order, stable for a given base+target+slot --
// never a per-keystroke reshuffle, never Math.random.
const ctxHash=s=>{let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return (h>>>0)/4294967296};
function selectMagnitudes(pool,context,slot){
 const item=c=>({value:c.value,role:'magnitude',start:c.start,end:c.end});
 if(pool.length<=3&&!context)return pool.map(item);
 const points=context?.alpha!=null?[context.alpha/2,context.alpha,Math.min(2*context.alpha,1)]
  :context?.rho!=null?[context.rho/2,context.rho,Math.min(2*context.rho,1)].map(x=>Math.min(1,Math.max(.02,x)))
  :[.25,.5,.85];
 const key=(context?.key||'static')+'|'+slot,chosen=[],used=new Set();
 for(const t of points){
  let best=null,bestScore=Infinity;
  for(const c of pool){
   if(c.mag==null||used.has(c))continue;
   const score=Math.abs(c.mag-t)+ctxHash(key+'|'+c.value)*.001;
   if(score<bestScore){bestScore=score;best=c}
  }
  if(best){used.add(best);chosen.push(best)}
 }
 const rot=Math.floor(ctxHash(key+'|order')*3);
 if(rot===1)chosen.reverse();
 else if(rot===2&&chosen.length===3)chosen.push(chosen.shift());
 for(const c of pool){if(chosen.length>=3)break;if(!used.has(c)){used.add(c);chosen.push(c)}}
 return chosen.slice(0,3).map(item);
}
function selectTargets(pool,context){
 const byDir=new Map();
 for(const c of pool){if(!byDir.has(c.dir))byDir.set(c.dir,[]);byDir.get(c.dir).push(c)}
 let groups=[...byDir.entries()].map(([dir,cs],i)=>({rep:cs.find(c=>c.value===dir)||cs[0],alpha:context?.dirAlpha?.[dir]??null,i}));
 if(context?.dirAlpha){
  const band=a=>a==null?Infinity:a<.15?.15-a:a>.65?a-.65:0;
  const centre=a=>a==null?Infinity:Math.abs(a-.4);
  const cmp=(x,y)=>x<y?-1:x>y?1:0;
  groups.sort((x,y)=>cmp(band(x.alpha),band(y.alpha))||cmp(centre(x.alpha),centre(y.alpha))||x.i-y.i);
 }
 return groups.slice(0,2).map(g=>({value:g.rep.value,role:'target',start:g.rep.start,end:g.rep.end}));
}

// Caret-local completion. Ranges are in original UTF-16 offsets; only
// the selected fragment is replaced. Names may contain spaces/hyphens.
function completion(text,caret,directions=DEFAULT_DIRECTIONS,aliases=[],priors={},context=null){
 caret=Math.max(0,Math.min(text.length,caret));
 const before=text.slice(0,caret);
 let start=0;
 const cuts=/(?:\bthen\s+|[,;+*/(]|\s[-−–]\s)/gi;
 for(const m of before.matchAll(cuts))start=m.index+m[0].length;
 const pivot=hinges(before).at(-1);
 if(pivot&&pivot.end>=start){start=predicateStart(before,pivot.end);if(pivot.word==='as')start=articleEnd(before,start)}
 while(start<caret&&/\s/.test(text[start]))start++;
 const clause=before.slice(start);
 const cue=/^(?:(?:from the result\s+)?move\s+)?(?:(?:[\d.]+%|half that amount|the same amount)\s+)?(?:starting from|towards?|away from|more similar to|less similar to|similar to|more like|less like|more|less)\s+/i;
 const quantities=[...INTENSIFIERS,...Object.entries(priors).filter(([,p])=>p.provisional).map(([w,p])=>[w,(p.interval[0]+p.interval[1])/2])].sort((a,b)=>b[0].length-a[0].length);
 let body=clause,at=start,slot=start===0?'origin':'clause';
 const by=/\s+by\s+/gi;let lastBy;
 for(const m of body.matchAll(by))lastBy=m;
 if(lastBy){at+=lastBy.index+lastBy[0].length;body=body.slice(lastBy.index+lastBy[0].length);slot='magnitude'}
 else{
  const numeric=/^[\d.]+%\s+/.exec(body);
  if(numeric){at+=numeric[0].length;body=body.slice(numeric[0].length);slot='target'}
  const q=quantities.find(([w])=>body.toLowerCase().startsWith(w+' '));
  if(q&&slot!=='origin'){at+=q[0].length+1;body=body.slice(q[0].length+1);slot='target'}
  const c=cue.exec(body)||(/^(?:like|similar to)\s+/i.exec(body));
  if(c){at+=c[0].length;body=body.slice(c[0].length);slot=/^starting from/i.test(c[0])?'origin':'target'}
 }
 while(at<caret&&/\s/.test(text[at]))at++;
 const fragment=text.slice(at,caret);
 // Extend only through the current unfinished word (not the following clause).
 let end=caret;
 while(end<text.length&&/[\p{L}\p{N}'’%.-]/u.test(text[end]))end++;
 const seen=new Set(),relItems=[],magPool=[],tgtPool=[];
 const matches=(value,from)=>{
  const k=normalizeName(value),key=normalizeName(text.slice(from,caret));
  return k!==key&&!seen.has(k)&&k.startsWith(key)?k:null;
 };
 const add=(value,role,from=at)=>{
  const k=matches(value,from);if(!k)return;
  seen.add(k);relItems.push({value,role,start:from,end});
 };
 // Magnitude and target candidates are collected rather than
 // appended: each group is capped and chosen against the measured
 // context (selectMagnitudes / selectTargets above), then the
 // groups assemble in the order the dropdown has always shown --
 // relations, magnitudes, targets.
 const magValue=value=>{
  const numeric=/^([\d.]+)%$/.exec(value);
  if(numeric)return Number(numeric[1])/100;
  if(INTENSIFIER_MAP.has(value))return INTENSIFIER_MAP.get(value);
  const prior=priors[value];
  return prior&&Array.isArray(prior.interval)?(prior.interval[0]+prior.interval[1])/2:null;
 };
 const addMag=(value,from=at)=>{
  const k=matches(value,from);if(!k)return;
  seen.add(k);magPool.push({value,start:from,end,mag:magValue(value)});
 };
 const addTgt=(value,dir)=>{
  const k=matches(value,at);if(!k)return;
  seen.add(k);tgtPool.push({value,dir,start:at,end});
 };
 const common=['slightly','a bit more','somewhat','a lot more','very','extremely'];
 const lexical=[...new Set([...common,...quantities.map(([w])=>w),...Object.keys(priors)])].filter(w=>!aliases.includes(w));
 const relations=['more like','less like','toward','away from','more similar to','less similar to'];
 if(slot==='clause'||slot==='magnitude'){
  if(slot==='clause')for(const value of relations)add(value,'relation');
  for(const value of [...(slot==='magnitude'?['10%','25%','50%','100%','150%']:[]),...lexical,...DOSE_REFERENCE.keys()])addMag(value);
 }
 // A shorter recognised quantity may be the prefix of a longer one.
 // Offer the longer phrase without eating the already typed prefix.
 if(slot==='target'&&start>0){
  for(const value of [...relations,...lexical]){if(relations.includes(value))add(value,'relation',start);else addMag(value,start)}
  if(!/\b(?:more|less|like|towards?|away from|similar to)\s*$/i.test(text.slice(start,at)))for(const value of relations)add(value,'relation',at);
 }
 if(slot!=='origin'&&slot!=='magnitude'){
  for(const d of directions){
   for(const value of [d.name,d.phrase,...(d.aliases||[])].filter(Boolean))addTgt(value,d.name);
  }
 }
 const items=[...relItems,...selectMagnitudes(magPool,context,slot),...selectTargets(tgtPool,context)];
 return {start:at,end,fragment,slot,items:items.slice(0,8),artist:slot!=='magnitude'&&fragment.trim().length>=2};
}

function chooseArtist(name,hits,exemplars={}){
 const key=normalizeName(name);
 const exact=hits.filter(a=>normalizeName(a.name)===key||a.exactMatch===true);
 const curated=Object.entries(exemplars).find(([n])=>normalizeName(n)===key)?.[1];
 const chosen=curated&&exact.find(a=>a.id===curated);
 if(chosen)return chosen;
 if(exact.length===1&&(exact[0].matches??1)===1)return exact[0];
 // A charted top result is only a preferred proposal; the UI exposes
 // alternatives whenever the name is shared.
 if(exact.length&&Number.isFinite(exact[0].chartRank))return exact[0];
 return null;
}
function closeArtistNames(name,exemplars){
 const key=normalizeName(name);
 if(key.length<5)return [];
 const distance=(a,b)=>{
  let prev=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=0;i<a.length;i++){
   const row=[i+1];for(let j=0;j<b.length;j++)row.push(Math.min(row[j]+1,prev[j+1]+1,prev[j]+Number(a[i]!==b[j])));
   prev=row;
  }return prev[b.length];
 };
 return Object.keys(exemplars).filter(n=>Math.abs(normalizeName(n).length-key.length)<=2)
  .map(n=>[n,distance(key,normalizeName(n))]).filter(([,d])=>d>0&&d<=2)
  .sort((a,b)=>a[1]-b[1]||a[0].localeCompare(b[0])).slice(0,4).map(([n])=>n);
}

// Completion events (GoatCounter): fired by app.js's runArith when
// a computation COMPLETES -- never on start, keystroke, prefetch or
// cache replay (the site's rule: nothing counts until a calculation
// has finished). The event path carries the expression as typed
// (the user's explicit decision: the dashboard shows the real
// queries), whitespace-collapsed and capped at 500 chars. The
// guard and the try/catch are load-bearing: an adblocker that eats
// the analytics script must never break a computation.
function noteSearchCompleted(fast,expression){
 // The event path carries the expression as typed (the user's
 // explicit call: the dashboard should show the real queries),
 // whitespace-collapsed for the path field and capped at 500
 // chars with an ellipsis marker when truncated.
 const q=String(expression??'').replace(/\s+/g,' ').trim();
 const clipped=q.length>500?q.slice(0,500)+'…':q;
 try{window.goatcounter&&window.goatcounter.count({path:(fast?'search-fast: ':'search: ')+clipped,title:fast?'Search completed (fast)':'Search completed',event:true,no_session:true})}catch{}
}
const Arithmetic={chooseArtist,closeArtistNames,completion,INTENSIFIERS,POSTPOSED,DEFAULT_MAGNITUDE,DEFAULT_DIRECTIONS,normalizeName,directionIndex,suggestExpressions,MEMBERSHIP_POOL,DOSE_BANDS,ADJECTIVE_POOL,ARRAY_PHRASES,UnavailableError};
if(typeof module!=='undefined')module.exports={Arithmetic,ArithmeticParsers,ModelParser,RuleParser};
