// Evaluator fixtures for the sparse arithmetic geometry (graph.js
// arithmetic() over the sparse-topk-b64 profile section), run against
// a fake in-memory store. Pins, per SPARSE-MIGRATION-DESIGN §3:
//   - base scoring is the joint profile+signals cosine (§4.1),
//   - toward at magnitude 1 lands exactly on the target,
//   - area centroids are seed means over the hybrid vector,
//   - Hadamard is support intersection,
//   - divide keeps the literal clamped formula, whose character under
//     exact sparse zeros is relative suppression of the divisor's
//     support (§3.5) -- this fixture is the pin for that behaviour,
//   - the popularity axis pushes the signals popularity coordinate,
//   - a dense-encoded (or absent) profile section reports the
//     not-published state instead of decoding garbage (Q2 gate).
// All fixture values are exact in float32 (scale 0.5, small integers),
// so scores are deterministic at the client's 4-decimal rounding.
const assert = require('node:assert/strict');
const { createGraph } = require('../web/graph.js');
const { ArithmeticParsers } = require('../web/arithmetic.js');

// Research lexicon parity and scope-reference integrity; modifiers are not runtime rules.
{
  const { Arithmetic } = require('../web/arithmetic.js');
  const lexicon = require('../research/lexicon/quantity-lexicon.json');
  const anchors = new Map(lexicon.entries.map(e => [e.phrase, e]));
  const runtime = [...Arithmetic.INTENSIFIERS, ...Arithmetic.POSTPOSED];
  assert.equal(anchors.size, lexicon.entries.length);
  assert.equal(anchors.size, runtime.length);
  for (const [phrase, magnitude] of runtime) assert.equal(anchors.get(phrase)?.magnitude, magnitude, phrase);
  for (const [phrase] of Arithmetic.POSTPOSED) assert.equal(anchors.get(phrase).frame, 'postposed');
  assert.equal(lexicon.default_magnitude, Arithmetic.DEFAULT_MAGNITUDE);
  const { entries, observations, examples, scale_factors } = lexicon.modifiers;
  const modifiers = new Map(entries.map(m => [m.id, m]));
  assert.equal(modifiers.size, entries.length);
  for (const m of entries) assert(['operand', 'magnitude'].includes(m.scope));
  for (const [form, factor] of Object.entries(scale_factors)) {
    assert(modifiers.get('magnitude.scale').forms.includes(form));
    assert(Number.isFinite(factor) && factor > 0);
  }
  for (const o of observations) {
    const m = modifiers.get(o.modifier);
    assert.equal(m?.scope, 'magnitude');
    assert(m.forms.includes(o.form));
    assert(anchors.has(o.input) && anchors.has(o.output));
    assert(['before', 'after'].includes(o.placement));
    assert.equal(o.output, o.placement === 'before' ? o.form + ' ' + o.input : o.input + ' ' + o.form);
    assert.equal(o.status, 'lexical-candidate');
  }
  for (const example of examples) {
    const refs = new Map(example.operands.map(id => [id, 'operand']));
    for (const m of example.magnitudes) {
      assert(!refs.has(m.id));
      assert.equal(refs.get(m.target), 'operand');
      if ('anchor' in m) {
        if (m.anchor !== null) assert(anchors.has(m.anchor));
        assert([1, -1].includes(m.sign));
      } else assert(Number.isFinite(m.value));
      refs.set(m.id, 'magnitude');
    }
    for (const b of example.unbound || []) {
      assert.equal([...example.text].slice(...b.span).join(''), b.form);
      assert(b.reason);
    }
    for (const b of example.bindings) {
      const m = modifiers.get(b.modifier);
      assert(m?.forms.includes(b.form));
      assert.equal([...example.text].slice(...b.span).join(''), b.form);
      assert(b.refs.length && new Set(b.refs).size === b.refs.length);
      for (const id of b.refs) assert.equal(refs.get(id), m.scope);
    }
  }
  console.log('quantity lexicon and modifier references OK');
}

const NAMES = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta'];
const uuid = i => String(i).padStart(8, '0') + '-0000-4000-8000-000000000000';
const ARTISTS = NAMES.map((name, i) => ({ id: uuid(i), name }));

// Sparse profile rows as [column, int8] pairs at per-row scale 0.5:
//   Alpha {10:.5, 11:1}  Beta {11:1}  Gamma {11:.5}
//   Delta {10:.5}        Epsilon {12:.5}  Zeta {} (no embedding)
const PROFILE = [
  [[10, 1], [11, 2]], [[11, 2]], [[11, 1]], [[10, 1]], [[12, 1]], [],
];
function sparseBlock(rows) {
  const idx = [], val = [];
  for (const r of rows) for (const [c, q] of r) { idx.push(c); val.push(q); }
  return {
    width: 96, counts: rows.map(r => r.length),
    indices: Buffer.from(new Int32Array(idx).buffer).toString('base64'),
    values: Buffer.from(new Int8Array(val)).toString('base64'),
    scales: rows.map(() => 0.5),
  };
}
// Signals: dim 2, fields [cat:collaborations, popularity]; only Delta
// carries popularity (sigma 2.0 at scale 0.5 -> joint 1.0 at nn_scale .5).
const SIGNALS = {
  dim: 2, scales: NAMES.map(() => 0.5),
  data: Buffer.from(new Int8Array([0, 0, 0, 0, 0, 0, 0, 4, 0, 0, 0, 0])).toString('base64'),
};
const NEIGHBORS = {
  counts: [4, 1, 0, 0, 0, 0],
  indices: Buffer.from(new Int32Array([2, 3, 4, 1, 2]).buffer).toString('base64'),
  scores: Buffer.from(new Int8Array(5)).toString('base64'),
};

// Phrase points fixture: two published phrases over the toy geometry.
//   blorp {12:1} -- Epsilon's column, deliberately NOT the grounder's
//   metal blend, so preference for the published point is observable.
//   zap   {11:1} -- Beta's column.
const PHRASES = {
  entry: { block_size: 512, width: 96, encoding: 'sparse-topk-b64', sig_dim: 2,
           keys: ['blorp', 'zap'] },
  block: { ...sparseBlock([[[12, 2]], [[11, 2]]]),
           anchors: [4, 3], blend: [[['metal', 1]], [['metal', 1]]],
           sig_dim: 2, sig_scales: [0.5, 0.5],
           sig_data: Buffer.from(new Int8Array(4)).toString('base64') },
};

function makeStore(profileSection, phrasesSection) {
  const manifest = {
    stats: { artist: NAMES.length },
    sections: {
      artist: { block_size: 512 },
      signals: { block_size: 512, dim: 2, encoding: 'int8-rowscale-b64' },
      neighbors: { block_size: 512, count: 50, encoding: 'topk-pairs-b64' },
      ...(profileSection ? { profile_embedding: profileSection } : {}),
      ...(phrasesSection ? { phrases: phrasesSection.entry } : {}),
    },
    embeddings: { signals: { nn_scale: 0.5, fields: ['cat:collaborations', 'popularity'] } },
  };
  const blocks = {
    artist: [ARTISTS],
    profile_embedding: [sparseBlock(PROFILE)],
    signals: [SIGNALS],
    neighbors: [NEIGHBORS],
    ...(phrasesSection ? { phrases: [phrasesSection.block] } : {}),
  };
  return {
    manifest,
    groundConcept: async (surface,directions) => ({surface,similarity:1,areas:Object.keys(directions).map(name=>({name,weight:1/Object.keys(directions).length}))}),
    rows: async (section, ids) => {
      if(section==='topology')return ids.map(i=>i===0?[1,1,2,1,3,1]:[]);
      assert.equal(section, 'artist');
      return ids.map(i => ARTISTS[i]);
    },
    blocks: async (section, idxs) => idxs.map(i => blocks[section][i]),
    directory: async name => (name === 'artist_starts' ? [uuid(0)] : {}),
    resource: async () => { throw Error('no resources in fixture'); },
  };
}

const graph = createGraph(makeStore(
  { block_size: 512, width: 96, encoding: 'sparse-topk-b64' }));
const byName = out => Object.fromEntries(out.results.map(r => [r.name, r.score]));
const approx = (a, b) => Math.abs(a - b) <= 0.00015;
const ref = i => ({ id: uuid(i), name: NAMES[i] });

(async () => {
  // Base scoring: the joint cosine, signals included in Delta's norm.
  let out = await graph.arithmetic({ base: ref(0), ops: [] });
  assert.equal(out.available, true);
  assert.ok(out.projection.every(p=>p.position.length===3&&p.position.every(Number.isFinite)));
  assert.deepEqual(out.projection.find(p=>p.role==='origin').position,out.projection.find(p=>p.role==='result').position);
  let s = byName(out);
  assert.ok(approx(s.Beta, 0.8944) && approx(s.Gamma, 0.8944), s);
  assert.equal(s.Delta, 0.2);           // 0.25 / (sqrt(1.25) * sqrt(1.25))
  assert.equal(s.Epsilon, 0);

  // Toward at magnitude 1 lands exactly on the target's vector.
  out = await graph.arithmetic({ base: ref(0), ops: [
    { sign: 1, kind: 'artist', target: ref(1), relation: 'toward', magnitude: 1 }] });
  s = byName(out);
  assert.equal(s.Gamma, 1);             // Gamma is parallel to Beta
  assert.equal(s.Delta, 0);

  // Area centroid of one seed = the seed's point; toward 1.0 lands on it.
  out = await graph.arithmetic({ base: ref(0), ops: [
    { sign: 1, kind: 'direction', target: 'metal', relation: 'toward', magnitude: 1 }] },
    { metal: { seeds: [uuid(1)] } });
  assert.equal(byName(out).Gamma, 1);

  // Centroid of two seeds is their hybrid mean (profile + signals):
  // Gamma's 0.6667 only holds if the centroid's norm includes the
  // averaged signals part (0.5), not just the profile mean. Direction
  // seeds are excluded from the results (§3.3), so Delta -- a seed
  // here -- must NOT appear even though the centroid leans on it.
  out = await graph.arithmetic({ base: ref(0), ops: [
    { sign: 1, kind: 'direction', target: 'metal', relation: 'toward', magnitude: 1 }] },
    { metal: { seeds: [uuid(1), uuid(3)] } });
  s = byName(out);
  assert.ok(approx(s.Gamma, 0.6667), s);
  assert.ok(!('Delta' in s), s);
  assert.equal(out.results[0].name, 'Gamma');

  // Area affiliation: every projection point carries its strongest
  // area (joint cosine over the direction centroids), floored at
  // the between-area mean -- Epsilon is orthogonal to both
  // centroids, so it belongs to no area and gets no label.
  out = await graph.arithmetic({ base: ref(0), ops: [] },
    { metal: { seeds: [uuid(1)] }, rock: { seeds: [uuid(3)] } });
  const pt = name => out.projection.find(p => p.name === name);
  assert.equal(pt('Alpha').area, 'metal');   // origin: .894 to Beta's centroid
  assert.equal(pt('Gamma').area, 'metal');   // parallel to Beta
  assert.equal(pt('Delta').area, 'rock');    // Delta is rock's seed
  assert.equal(pt('Epsilon').area, undefined);
  assert.ok(pt('Alpha').areaScore > 0.8 && pt('Delta').areaScore > 0.9);

  // Popularity axis: a push along the signals popularity coordinate,
  // scaled by the entry norm. Delta (the popular candidate) gains
  // exactly the computed amount; Gamma (no popularity) only dilutes.
  out = await graph.arithmetic({ base: ref(0), ops: [
    { sign: 1, kind: 'axis', target: 'popularity', magnitude: 0.65 }] });
  s = byName(out);
  assert.ok(approx(s.Delta, 0.6551), s);
  assert.ok(approx(s.Gamma, 0.7499), s);

  // An artist with an empty profile row has no embedding.
  out = await graph.arithmetic({ base: ref(5), ops: [] });
  assert.deepEqual(out.results, []);
  assert.ok(out.warnings.some(w => w.includes('no embedding')), out.warnings);

  const limitedStore=makeStore({block_size:512,width:96,encoding:'sparse-topk-b64'});
  delete limitedStore.manifest.sections.neighbors;
  const limited=await createGraph(limitedStore).arithmetic({base:ref(0),ops:[]});
  assert.equal(limited.limited,true);
  assert.ok(limited.results.some(a=>a.name==='Gamma'));
  assert.ok(limited.results.every(a=>a.id!==ref(0).id));

  // Parser end-to-end: Hadamard is support intersection.
  const ctx = {
    // The production lookup normalises case (and dashes); mirror that
    // here -- NL clauses reach it lowercased.
    lookupArtist: async name => {
      const i = NAMES.findIndex(n => n.toLowerCase() === name.toLowerCase());
      return i < 0 ? null : ref(i);
    },
    directions: [{ name: 'metal', seeds: ['Beta'] }],
  };
  let parsed = await ArithmeticParsers.parse('Alpha * Beta', ctx);
  assert.ok(parsed.ast, parsed.clauses);
  out = await graph.arithmetic(parsed.ast, {});
  s = byName(out);
  assert.equal(s.Gamma, 1);             // only column 11 survives
  assert.equal(s.Delta, 0);             // column 10 is not in Beta

  // Divide pin (§3.5): the literal clamped formula under exact zeros.
  // Alpha / Beta leaves Alpha's unshared column dominant after
  // renormalisation -- relative suppression of Beta's support, NOT a
  // ratio. If divide is ever redefined, this fixture is the decision
  // record that has to be revisited.
  parsed = await ArithmeticParsers.parse('Alpha / Beta', ctx);
  assert.ok(parsed.ast, parsed.clauses);
  out = await graph.arithmetic(parsed.ast, {});
  s = byName(out);
  assert.ok(approx(s.Delta, 0.4472), s);  // Delta lives on the unshared column
  assert.equal(s.Gamma, 0);               // Gamma lives on Beta's support
  assert.equal(out.results[0].name, 'Delta');

  // NL surface: 'a bit more' is the .18 anchor; displacement is
  // toward the area centroid at that magnitude.
  parsed = await ArithmeticParsers.parse('Alpha but a bit more metal', ctx);
  assert.ok(parsed.ast, parsed.clauses);
  assert.equal(parsed.ast.ops[0].kind, 'concept');
  assert.equal(parsed.ast.ops[0].magnitude, 0.18);
  out = await graph.arithmetic(parsed.ast, { metal: { seeds: [uuid(1)] } });
  assert.ok(approx(byName(out).Gamma, 0.9252), byName(out));

  // Like-clauses compile to toward/away movement, not addition.
  parsed = await ArithmeticParsers.parse('Alpha but more like Beta', ctx);
  assert.equal(parsed.ast.ops[0].relation, 'toward');
  assert.equal(parsed.ast.ops[0].magnitude, 0.3);

  // Explicit signed movements use the existing AST/evaluator; origin
  // may be placed in the middle without becoming another operand.
  parsed = await ArithmeticParsers.parse('toward Beta by 100%, starting from Alpha, then away from Gamma by 25%', ctx);
  assert.equal(parsed.ast.base.name, 'Alpha');
  assert.deepEqual(parsed.ast.ops.map(o => [o.target.name,o.relation,o.magnitude]),
    [['Beta','toward',1],['Gamma','away',.25]]);
  for (const clause of parsed.clauses) assert.ok(clause.ok);
  out = await graph.arithmetic(parsed.ast, {});
  assert.equal(out.available,true);
  parsed = await ArithmeticParsers.parse('Alpha but toward Beta by 150%, then away from the same target by half that amount', ctx);
  assert.deepEqual(parsed.ast.ops.map(o => [o.target.name,o.relation,o.magnitude]),
    [['Beta','toward',1.5],['Beta','away',.75]]);
  parsed = await ArithmeticParsers.parse('Starting from Alpha, move 150% toward Beta, then from the result move half that amount away from the same target', ctx);
  assert.deepEqual(parsed.ast.ops.map(o => [o.target.name,o.relation,o.magnitude]),
    [['Beta','toward',1.5],['Beta','away',.75]]);
  parsed = await ArithmeticParsers.parse('Alpha but toward metal by slightly', ctx);
  assert.equal(parsed.ast.ops[0].kind,'concept');
  assert.equal(parsed.ast.ops[0].magnitude,.1);
  // 'extremely' is a pinned lexicon dose (.90), on both the NL
  // clause path and the explicit-move path: the word the user
  // types is the value the parser applies, doseSource 'lexical'.
  parsed = await ArithmeticParsers.parse('Alpha but extremely more metal', ctx);
  assert.equal(parsed.ast.ops[0].kind,'concept');
  assert.equal(parsed.ast.ops[0].magnitude,.9);
  assert.equal(parsed.ast.ops[0].doseSource,'lexical');
  assert.equal(parsed.ast.ops[0].dosePhrase,'extremely');
  parsed = await ArithmeticParsers.parse('Alpha but toward Beta by extremely', ctx);
  assert.equal(parsed.ast.ops[0].magnitude,.9);
  assert.equal(parsed.ast.ops[0].doseSource,'lexical');
  assert.equal(parsed.ast.ops[0].dosePhrase,'extremely');
  for(const text of [
    'Alpha but toward Beta by half that amount',
    'Alpha but toward the same target by 50%',
    'Alpha but toward Beta by 50%, then away from Gamma by almost',
    'toward Beta by 20%, starting from Alpha, starting from Gamma',
    'Alpha but toward Beta by 50%, then',
    'Alpha but toward Beta by -50%',
    'Starting from Alpha, move 25% toward Beta; independently from the same starting point, move 100% toward Gamma; add the two displacement vectors',
    'Starting from Alpha, from the result move 25% toward Beta',
  ]){
    parsed = await ArithmeticParsers.parse(text,ctx);
    assert.equal(parsed.ast,null,text);
    assert.ok(parsed.clauses.some(c=>!c.ok),text);
  }

  // Bracketed sets: a set operand is the centroid of its members'
  // points (the area construction over a written list), usable as
  // the base and as an operand. Toward the [Alpha, Beta] set at
  // magnitude 1 lands exactly on the centroid {10:.25, 11:1}:
  // Delta scores .125/(sqrt(1.0625)*sqrt(1.25)) = .1085 against
  // it, the members are operands (never results), and the set
  // renders in the projection as a point of its own carrying its
  // spread (the members' RMS angle around the centroid, 13 deg).
  out = await graph.arithmetic({ base: ref(2), ops: [
    { sign: 1, kind: 'set', target: { name: '[Alpha, Beta]', members: [
      { kind: 'artist', target: ref(0) }, { kind: 'artist', target: ref(1) }] },
      relation: 'toward', magnitude: 1 }] });
  s = byName(out);
  assert.ok(approx(s.Delta, 0.1085), s);
  assert.equal(s.Epsilon, 0);
  assert.ok(!('Alpha' in s) && !('Beta' in s), s);
  const setPt = out.projection.find(p => p.kind === 'set');
  assert.ok(setPt && setPt.role === 'target' && setPt.name === '[Alpha, Beta]', out.projection.map(p => p.id));
  assert.equal(setPt.spread, 13);

  // Parser shapes for sets, on both surfaces and in both slots.
  parsed = await ArithmeticParsers.parse('[Alpha, Beta] but more metal', ctx);
  assert.ok(parsed.ast, parsed.clauses);
  assert.equal(parsed.ast.base.kind, 'set');
  assert.deepEqual(parsed.ast.base.target.members.map(m => [m.kind, m.target.name]),
    [['artist', 'Alpha'], ['artist', 'Beta']]);
  assert.equal(parsed.ast.ops[0].kind, 'concept');
  parsed = await ArithmeticParsers.parse('Alpha - [Beta, Gamma]', ctx);
  assert.equal(parsed.ast.base.name, 'Alpha');
  assert.deepEqual([parsed.ast.ops[0].kind, parsed.ast.ops[0].relation], ['set', 'away']);
  assert.deepEqual(parsed.ast.ops[0].target.members.map(m => m.target.name), ['Beta', 'Gamma']);
  parsed = await ArithmeticParsers.parse('Alpha but more like [Beta, Gamma]', ctx);
  assert.deepEqual([parsed.ast.ops[0].kind, parsed.ast.ops[0].relation], ['set', 'toward']);
  parsed = await ArithmeticParsers.parse('[Alpha, Beta] - Gamma', ctx);
  assert.equal(parsed.ast.base.kind, 'set');
  assert.deepEqual([parsed.ast.ops[0].kind, parsed.ast.ops[0].relation], ['artist', 'subtract']);
  // Member classes: bare members resolve as bare operands do
  // (artist first, then a word as a concept); the prefixes force
  // their class, as in placement arrays.
  parsed = await ArithmeticParsers.parse('[Alpha, artist:Beta, genre:metal, zap] but more metal', ctx);
  assert.ok(parsed.ast, parsed.clauses);
  assert.deepEqual(parsed.ast.base.target.members.map(m => m.kind),
    ['artist', 'artist', 'direction', 'concept']);
  assert.equal(parsed.ast.base.target.members[2].target, 'metal');
  assert.equal(parsed.ast.base.target.members[3].target, 'zap');
  // Set failures refuse the whole expression, with the member named.
  for (const text of ['Alpha - []', 'Alpha - [artist:Nope]', '[Alpha, Beta']) {
    parsed = await ArithmeticParsers.parse(text, ctx);
    assert.equal(parsed.ast, null, text);
    assert.ok(parsed.clauses.some(c => !c.ok), text);
  }
  parsed = await ArithmeticParsers.parse('Alpha - [artist:Nope]', ctx);
  assert.ok(parsed.clauses.some(c => !c.ok && /Nope/.test(c.message || '')), parsed.clauses);

  // A set base evaluates from the centroid: the unquantified
  // 'more metal' takes its declared default step (.3, no rho_A
  // for a set base) toward Beta's point, landing at
  // {10:.175, 11:1} -- Gamma .985, Delta .0771 -- and the
  // projection's origin is the set point itself.
  parsed = await ArithmeticParsers.parse('[Alpha, Beta] but more metal', ctx);
  out = await graph.arithmetic(parsed.ast, { metal: { seeds: [uuid(1)] } });
  s = byName(out);
  assert.equal(out.results[0].name, 'Gamma');
  assert.ok(approx(s.Gamma, 0.985), s);
  assert.ok(approx(s.Delta, 0.0771), s);
  assert.ok(!('Alpha' in s) && !('Beta' in s), s);
  const originPt = out.projection.find(p => p.role === 'origin');
  assert.ok(originPt.kind === 'set' && originPt.name === '[Alpha, Beta]', originPt);

  // Encoding gate (Q2): dense-encoded or absent profile sections
  // report the not-published state; nothing decodes garbage.
  const dense = createGraph(makeStore(
    { block_size: 512, dim: 128, encoding: 'int8-rowscale-b64' }));
  assert.deepEqual(await dense.arithmetic({ base: ref(0), ops: [] }),
    { available: false, reason: 'not-published' });
  const absent = createGraph(makeStore(null));
  assert.deepEqual(await absent.arithmetic({ base: ref(0), ops: [] }),
    { available: false, reason: 'not-published' });

  const { Arithmetic } = require('../web/arithmetic.js');
  const directions = require('../web/directions.json').directions;
  const index = Arithmetic.directionIndex(directions);
  assert.equal(index.get('metal').name, 'heavy metal');
  assert.equal(index.get('gospel').name, 'gospel');
  assert.equal(index.get('punk').name, 'punk rock');
  assert.equal(directions.length, require('../research/lexicon/genres.json').genres.length);
  for(const d of directions) assert.ok(d.seeds.length && d.seeds.every(x=>/^[0-9a-f-]{36}$/i.test(x)),d.name);
  const dictionary=require('../web/directions.json');
  assert.ok(dictionary.popularArtists.length>900);
  let seed=17;const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const suggestions=new Set(Array.from({length:100},()=>Arithmetic.suggestExpressions(dictionary.directions,5,rng,dictionary.popularArtists)).flat());
  assert.ok(suggestions.size>450);
  assert.ok(dictionary.popularArtists.filter(a=>[...suggestions].some(s=>s.startsWith(a+' '))).length>200);

  // Suggestion mix: semantic sentences are most of the deck
  // (~68.5%) -- the variety lives in their targets, not the
  // forms; bracketed placement arrays ~20% (the discovery
  // surface); membership ~5% and ALWAYS symbolic; symbolic
  // +/- ~6% beside it, majority compound; explicit percents
  // are a rarity (~0.5% of slots, at most one card in a
  // deal); semantic targets are genre-led with word targets
  // mixed in at roughly a quarter to a third; quantity words
  // come from the lexicon only, and one deal never repeats a
  // dosage rung or a word target.
  const lexiconMap=new Map(Arithmetic.INTENSIFIERS);
  for(const band of Arithmetic.DOSE_BANDS)for(const w of band)
   assert.ok(lexiconMap.has(w),'dose word priced by the lexicon: '+w);
  for(let i=1;i<Arithmetic.DOSE_BANDS.length;i++)
   assert.ok(Math.min(...Arithmetic.DOSE_BANDS[i].map(w=>lexiconMap.get(w)))>
             Math.max(...Arithmetic.DOSE_BANDS[i-1].map(w=>lexiconMap.get(w))),'dose bands ascend the ladder');
  const groupMembers=new Map(Arithmetic.MEMBERSHIP_POOL);
  assert.ok(Arithmetic.MEMBERSHIP_POOL.length>=30,'membership pool breadth');
  for(const [g,ms] of Arithmetic.MEMBERSHIP_POOL){
   assert.ok(ms.length>=2,g);
   for(const n of [g,...ms])assert.ok(!/[,/]/.test(n),'grammar-safe pool name: '+n);
  }
  const poolNames=new Set(Arithmetic.MEMBERSHIP_POOL.flatMap(([g,ms])=>[g,...ms]));
  const membersOf=new Map(),groupsOf=new Map();
  for(const [g,ms] of Arithmetic.MEMBERSHIP_POOL){
   membersOf.set(g,new Set(ms));
   for(const m of ms){if(!groupsOf.has(m))groupsOf.set(m,new Set());groupsOf.get(m).add(g)}
  }
  const poolGroups=new Set(Arithmetic.MEMBERSHIP_POOL.map(([g])=>g));
  let seed2=23;const rng2=()=>((seed2=Math.imul(seed2,1664525)+1013904223>>>0)/4294967296);
  const deals=Array.from({length:400},()=>Arithmetic.suggestExpressions(dictionary.directions,5,rng2,dictionary.popularArtists));
  const dealt=deals.flat();
  // A membership card names a real pool relationship: a group
  // minus/without/except one of its own members, a person minus
  // one of their groups, or a pool group/person joined to a
  // pool person or one of the person's own groups.
  const isMembership=s=>{
   let m;
   if(m=/^(.+?) - (.+?)(?: \+ .+)?$/.exec(s))
    return !!(membersOf.get(m[1])?.has(m[2])||groupsOf.get(m[1])?.has(m[2]));
   if(m=/^(.+?) (?:but without|except) (.+)$/.exec(s))return !!membersOf.get(m[1])?.has(m[2]);
   if(m=/^(.+?) \+ (.+)$/.exec(s))
    return !!(groupsOf.get(m[1])?.has(m[2])||(poolGroups.has(m[1])&&poolNames.has(m[2])));
   return false;
  };
  // Bracketed at both ends: a symbolic card can open with a
  // bracketed artist name ('[unknown] - Tori Amos + ...') and
  // is not an array.
  const isArrayCard=s=>s.startsWith('[')&&s.endsWith(']');
  const isSymbolic=s=>!isArrayCard(s)&&!/\d+%/.test(s)&&(/ - | \+ /.test(s))&&!isMembership(s);
  const isSemantic=s=>!isArrayCard(s)&&!/\d+%/.test(s)&&!isMembership(s)&&!isSymbolic(s);
  const membershipShare=dealt.filter(isMembership).length/dealt.length;
  const symbolicShare=dealt.filter(isSymbolic).length/dealt.length;
  const arrayShare=dealt.filter(isArrayCard).length/dealt.length;
  const semanticShare=dealt.filter(isSemantic).length/dealt.length;
  assert.ok(semanticShare>=.60&&semanticShare<=.74,'semantic sentences are most of the deck, got '+semanticShare);
  assert.ok(membershipShare<=.07,'membership is a sliver, got '+membershipShare);
  assert.ok(membershipShare+symbolicShare>=.06&&membershipShare+symbolicShare<=.18,'membership + symbolic +/- stay a small minority, got '+(membershipShare+symbolicShare));
  assert.ok(arrayShare>=.15&&arrayShare<=.26,'placement arrays are the discovery fifth, got '+arrayShare);
  // Membership renders symbolically, always: glyphs, never
  // the natural-language spellings.
  for(const s of dealt.filter(isMembership))
   assert.ok(/ - | \+ /.test(s)&&!/ but without | except /.test(s),'membership renders symbolically: '+s);
  // Symbolic cards (membership + symbolic proper) lean
  // compound: most carry two or more operators.
  const symbolicCards=dealt.filter(s=>isMembership(s)||isSymbolic(s));
  const multiShare=symbolicCards.filter(s=>(s.match(/ [-+] /g)||[]).length>=2).length/symbolicCards.length;
  console.log('symbolic multi-step share: '+multiShare.toFixed(3)+' of '+symbolicCards.length+' symbolic cards');
  assert.ok(multiShare>=.70,'most symbolic cards carry two or more operators, got '+multiShare);
  console.log('suggestion mix shares: semantic '+semanticShare.toFixed(3)+' membership '+membershipShare.toFixed(3)+' symbolic '+symbolicShare.toFixed(3)+' array '+arrayShare.toFixed(3));
  console.log('example deals: '+JSON.stringify(deals.slice(0,2)));
  // Array cards: small word-led sets. Every bare item comes
  // from the verified pools (pool membership is the
  // groundability check, done at build time); prefixed items
  // follow the placement convention -- artist: a comma-free
  // artist name, genre: a direction name or alias.
  const barePool=new Set([...Arithmetic.ADJECTIVE_POOL,...Arithmetic.ARRAY_PHRASES]);
  const genreSurfaces=new Set(dictionary.directions.flatMap(d=>[d.name,...(d.aliases||[])]));
  const arrayCards=dealt.filter(isArrayCard);
  for(const s of arrayCards){
   assert.ok(/^\[[^\[\]]+\]$/.test(s),'array card is one bracketed list: '+s);
   const items=s.slice(1,-1).split(', ');
   assert.ok(items.length>=1&&items.length<=3,'array card holds a small set: '+s);
   for(const it of items){
    if(it.startsWith('artist:'))assert.ok(it.length>7&&!/[,\[\]]/.test(it.slice(7)),'artist: item names a comma-free artist: '+s);
    else if(it.startsWith('genre:'))assert.ok(genreSurfaces.has(it.slice(6)),'genre: item names a direction surface: '+s);
    else assert.ok(barePool.has(it),'bare array item is a verified pool word: '+s);
   }
  }
  assert.ok(arrayCards.some(s=>s.slice(1,-1).split(', ').length===1),'single-item arrays are dealt (the pure lookup)');
  assert.ok(arrayCards.some(s=>s.includes('artist:')),'some array cards name artists');
  assert.ok(arrayCards.some(s=>s.includes('genre:')),'some array cards name areas');
  // Semantic targets are genre-led again (the adjective tilt
  // was reversed after the user saw the deck live): cards
  // carrying a direction name or alias outnumber cards
  // carrying a pool adjective, and the word-target share of
  // semantic cards sits at roughly a quarter to a third.
  const esc=w=>w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const semanticCards=dealt.filter(isSemantic);
  const adjCards=semanticCards.filter(s=>Arithmetic.ADJECTIVE_POOL.some(w=>new RegExp('\\b'+esc(w)+'\\b','i').test(s))).length;
  const genreCards=semanticCards.filter(s=>[...genreSurfaces].some(w=>new RegExp('\\b'+esc(w)+'\\b','i').test(s))).length;
  console.log('semantic target tilt: adjective cards '+adjCards+' vs genre cards '+genreCards+' of '+semanticCards.length+' semantic');
  assert.ok(adjCards/semanticCards.length>=.22&&adjCards/semanticCards.length<=.38,'word targets are a quarter to a third of semantic cards, got '+(adjCards/semanticCards.length));
  // Target variety is the invariant: across the sweep the
  // semantic family deals a wide spread of distinct targets
  // and no single target dominates. (Pins set from the
  // measured spread logged here.)
  const targetSurfaces=[...new Set([...Arithmetic.ADJECTIVE_POOL,...dictionary.directions.flatMap(d=>[d.name,...(d.aliases||[]),...(d.descriptors||[]),...(d.phrase?[d.phrase]:[])])])];
  const targetRes=targetSurfaces.map(w=>[w,new RegExp('\\b'+esc(w)+'\\b','i')]);
  const targetHits=new Map();
  for(const s of semanticCards)for(const [w,re] of targetRes)
   if(re.test(s))targetHits.set(w,(targetHits.get(w)||0)+1);
  const totalHits=[...targetHits.values()].reduce((a,b)=>a+b,0);
  const topTarget=[...targetHits.entries()].sort((a,b)=>b[1]-a[1])[0];
  const topShare=topTarget?topTarget[1]/totalHits:0;
  console.log('semantic target variety: '+targetHits.size+' distinct targets over '+totalHits+' target slots; most common "'+(topTarget?topTarget[0]:'')+'" at '+(topShare*100).toFixed(1)+'%');
  assert.ok(targetHits.size>=500,'semantic targets spread widely, got '+targetHits.size);
  assert.ok(topShare<=.04,'no single semantic target dominates, got '+topShare);
  const pctCards=dealt.filter(s=>/\d+%/.test(s));
  assert.ok(pctCards.length/dealt.length<=.01,'explicit % is a rarity, got '+pctCards.length+'/'+dealt.length);
  for(const deal of deals)
   assert.ok(deal.filter(s=>/\d+%/.test(s)).length<=1,'at most one % card per deal');
  for(const s of dealt){
   const wo=/^(.+?) but without (.+)$/.exec(s);
   if(wo)assert.ok(groupMembers.get(wo[1])?.includes(wo[2]),'without names a real member: '+s);
   // Membership except cards name a single comma-free member;
   // the semantic except form ('except <genre>, and also
   // <word>') carries a comma tail and is not this check's.
   const ex=/^(.+?) except ([^,]+)$/.exec(s);
   if(ex)assert.ok(groupMembers.get(ex[1])?.includes(ex[2]),'except names a real member: '+s);
  }
  const doseWordsOf=s=>Arithmetic.DOSE_BANDS.flat().filter(w=>new RegExp(' '+w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+' (?:more|less)').test(s));
  const rungOf=w=>Arithmetic.DOSE_BANDS.findIndex(b=>b.includes(w));
  for(const deal of deals){
   const words=deal.flatMap(doseWordsOf);
   assert.equal(new Set(words).size,words.length,'no dose word repeats in a deal: '+deal.join(' | '));
   const rungs=words.map(rungOf);
   for(let i=0;i<rungs.length;i++)
    assert.ok(!rungs.slice(Math.max(0,i-3),i).includes(rungs[i]),'doses walk the rungs before repeating one: '+deal.join(' | '));
  }
  console.log('suggestion mix fixtures passed');

  const fs=require('node:fs');
  const {createGrounder}=require('../web/grounding.js');
  const model=fs.readFileSync(require.resolve('../web/grounding-model.json').replace(/json$/,'bin'));
  let loads=0;
  const realGrounder=createGrounder(async()=>({metadata:require('../web/grounding-model.json'),weights:(loads++,model.buffer.slice(model.byteOffset,model.byteOffset+model.byteLength))}));
  const anchors=Object.fromEntries(dictionary.directions.map(d=>[d.name,d]));
  const targets=['gospel','church music','metal','heavy metal','pooped her pants','recorded underwater','existentially exhausted'];
  const projections=await Promise.all(targets.map(t=>realGrounder(t,anchors)));
  assert.equal(loads,1);
  for(const p of projections){
    assert.ok(p.areas.length===5 && Number.isFinite(p.similarity));
    assert.ok(Math.abs(p.areas.reduce((s,a)=>s+a.weight,0)-1)<1e-6);
    assert.equal(p.surface,targets[projections.indexOf(p)]);
  }
  assert.equal(new Set(projections.map(p=>JSON.stringify(p.embedding))).size,targets.length);
  assert.equal(new Set(projections.map(p=>JSON.stringify(p.areas))).size,targets.length);
  assert.notDeepEqual(projections[0].areas,projections[1].areas);
  assert.notDeepEqual(projections[2].areas,projections[3].areas);
  await assert.rejects(realGrounder('   ',anchors),/No semantic evidence/);
  console.log('open semantic grounding:',projections.map(p=>[p.surface,p.areas[0].name,Number(p.similarity.toFixed(3))]));

  const editorCtx={...ctx,modifiers:dictionary.modifiers};
  const annotated='Alpha but just slightly more like Beta, less like Gamma';
  parsed=await ArithmeticParsers.parse(annotated,editorCtx);
  assert.ok(parsed.ast);
  const spans=role=>parsed.annotations.filter(a=>a.role===role).map(a=>annotated.slice(...a.span));
  assert.deepEqual(spans('origin'),['Alpha']);
  assert.deepEqual(spans('target'),['Beta','Gamma']);
  assert.deepEqual(spans('magnitude'),['just slightly']);
  assert.deepEqual(spans('modifier'),['just']);
  parsed=await ArithmeticParsers.parse('Alpha but more live Beta',editorCtx);
  assert.equal(parsed.ast.ops[0].target,'live Beta');
  assert.equal(parsed.ast.ops[0].kind,'concept');
  for(const input of ['Alpha but','Alpha but more like Beta,','Alpha / 0','Alpha + 1.2.3 Beta']){
    assert.equal((await ArithmeticParsers.parse(input,editorCtx)).ast,null,input);
  }
  const complete=(input,caret=input.length)=>Arithmetic.completion(input,caret,dictionary.directions,dictionary.quantityAliases);
  const replace=(input,item)=>input.slice(0,item.start)+item.value+input.slice(item.end);
  let input='Alpha but a bit more met, less like Gamma';
  let pick=complete(input,input.indexOf('met')+3).items.find(i=>i.value==='metal');
  assert.equal(replace(input,pick),'Alpha but a bit more metal, less like Gamma');
  input='Alpha but more l';
  pick=complete(input).items.find(i=>i.value==='more like');
  assert.equal(replace(input,pick),'Alpha but more like');
  input='Alpha but a bit mo';
  pick=complete(input).items.find(i=>i.value==='a bit more');
  assert.equal(replace(input,pick),'Alpha but a bit more');
  input='Alpha but toward Beta by sli';
  assert.deepEqual(complete(input).items.map(x=>x.value),['slightly']);
  assert.equal(complete(input).artist,false);
  // Suggestion caps and context: magnitude suggestions cap at 3,
  // chosen as the lexical rungs nearest the measured step's
  // {alpha/2, alpha, 2*alpha}; target suggestions cap at 2, chosen
  // from the interesting band of per-direction alphas. Selection
  // is a deterministic function of the context: same context, same
  // suggestions, every render -- no per-keystroke reshuffle.
  const completeCtx=(input,ctx,caret=input.length)=>Arithmetic.completion(input,caret,dictionary.directions,dictionary.quantityAliases,{},ctx);
  const byRole=(out,role)=>out.items.filter(i=>i.role===role).map(i=>i.value);
  const bySlot='Alpha but toward Beta by ';
  const magOf=v=>v.endsWith('%')?Number(v.slice(0,-1))/100:new Map(Arithmetic.INTENSIFIERS).get(v);
  // (a) The caps, with and without context.
  assert.equal(byRole(completeCtx(bySlot,{rho:.5,alpha:.4,key:'Alpha|metal'}),'magnitude').length,3);
  assert.equal(byRole(completeCtx('Alpha but more r',null),'target').length,2);
  // (b) Two base->target distances produce visibly different
  // trios: each carries a rung near the step and a rung near half
  // of it, and the near trio sits far above the far one.
  const trioNear=byRole(completeCtx(bySlot,{rho:.5,alpha:.9,key:'Alpha|metal'}),'magnitude');
  const trioFar=byRole(completeCtx(bySlot,{rho:.5,alpha:.08,key:'Alpha|metal'}),'magnitude');
  assert.notDeepEqual(trioNear,trioFar);
  for(const [trio,alpha] of [[trioNear,.9],[trioFar,.08]]){
   const mags=trio.map(magOf);
   assert.ok(mags.some(m=>Math.abs(m-alpha)<=.12),trio);
   assert.ok(mags.some(m=>Math.abs(m-alpha/2)<=.09),trio);
  }
  // No target resolved yet: the rungs gather around fractions of
  // the base's own neighbourhood scale instead.
  const trioRho=byRole(completeCtx(bySlot,{rho:.5,alpha:null,key:'Alpha'}),'magnitude');
  assert.ok(trioRho.map(magOf).some(m=>Math.abs(m-.5)<=.1),trioRho);
  // (c) Stability: identical inputs and context, identical items.
  assert.deepEqual(completeCtx(bySlot,{rho:.5,alpha:.4,key:'Alpha|metal'}),completeCtx(bySlot,{rho:.5,alpha:.4,key:'Alpha|metal'}));
  assert.deepEqual(completeCtx('Alpha but more met',{rho:.5,alpha:null,dirAlpha:{'heavy metal':.4,'metalcore':.97},key:'Alpha'}),
   completeCtx('Alpha but more met',{rho:.5,alpha:null,dirAlpha:{'heavy metal':.4,'metalcore':.97},key:'Alpha'}));
  // (d) The interesting band reorders and displaces: with steps
  // heavy metal .97 (the base would all but become it) and
  // metalcore .4 (band centre), the band-centred match leads;
  // in a synthetic catalog the boring near match falls off the
  // cap entirely, while the no-context order stays catalog order.
  assert.deepEqual(byRole(completeCtx('Alpha but more met',{rho:.5,alpha:null,dirAlpha:{'heavy metal':.97,'metalcore':.4},key:'Alpha'}),'target'),['metalcore','metal']);
  assert.deepEqual(byRole(complete('Alpha but more met'),'target'),['metal','metalcore']);
  const fakeDirs=[{name:'lanear'},{name:'lamid'},{name:'lafar'}];
  const fakeCtx={rho:.5,alpha:null,dirAlpha:{lanear:.97,lamid:.4,lafar:.03},key:'Alpha'};
  assert.deepEqual(byRole(Arithmetic.completion('Alpha but more la',17,fakeDirs,[],{},fakeCtx),'target'),['lamid','lafar']);
  assert.deepEqual(byRole(Arithmetic.completion('Alpha but more la',17,fakeDirs),'target'),['lanear','lamid']);
  console.log('contextual suggestion fixtures passed');
  // 'except' is deliberately NOT in this generic-hinge loop: it
  // is a distinct operator whose exclusion flips even an explicit
  // like-frame -- see the except fixtures below.
  for(const hinge of ['but','if','as if','with','as']){
    const text='Alpha '+hinge+' more like Beta';
    const result=await ArithmeticParsers.parse(text,editorCtx);
    assert.ok(result.ast,text);
    assert.equal(result.ast.ops[0].magnitude,.3,text);
    assert.equal(result.ast.ops[0].relation,'toward',text);
    assert.ok(result.annotations.some(a=>a.role==='hinge'&&text.slice(...a.span)===hinge));
  }
  for(const predicate of ['he were white','she pooped her pants','they were on the moon']){
    const text='Alpha if '+predicate,result=await ArithmeticParsers.parse(text,editorCtx);
    assert.ok(result.ast);
    assert.equal(result.base.name,'Alpha');
    assert.equal(result.ast.ops[0].kind,'concept');
    assert.equal(result.ast.ops[0].target,predicate.replace(/^(?:he|she|they) (?:were )?/,''));
    assert.ok(result.annotations.some(a=>a.role==='hinge'));
    assert.ok(result.annotations.some(a=>a.role==='target'));
  }
  for(const text of ['Like if Alpha pooped his pants','As if Alpha were on the moon','If Alpha were sad']){
    const result=await ArithmeticParsers.parse(text,editorCtx);
    assert.ok(result.ast,text);
    assert.equal(result.base.name,'Alpha',text);
    assert.equal(result.ast.ops[0].kind,'concept',text);
    assert.ok(result.annotations.some(a=>a.role==='origin'&&text.slice(...a.span)==='Alpha'),text);
  }
  {
    const result=await ArithmeticParsers.parse('Alpha but less stupid',editorCtx);
    assert.ok(result.ast);
    assert.equal(result.ast.ops.at(-1).target,'stupid');
  }
  // The old pair's other half -- 'more gangster rap and
  // depressing' -- no longer ends at 'depressing': the 'and'
  // combines the descriptive target into one mixture (see the
  // 'and' fixtures below).
  const collisionCtx={...editorCtx,lookupArtist:async s=>s.toLowerCase()==='annoying'?{id:'band',name:'Annoying'}:editorCtx.lookupArtist(s)};
  const descriptor=await ArithmeticParsers.parse('Alpha but less annoying',collisionCtx);
  assert.equal(descriptor.ast.ops[0].kind,'concept');
  assert.equal(descriptor.ast.ops[0].target,'annoying');
  const artistReference=await ArithmeticParsers.parse('Alpha but less like Annoying',collisionCtx);
  assert.equal(artistReference.ast.ops[0].kind,'artist');
  assert.equal(artistReference.ast.ops[0].target.id,'band');
  assert.equal((await ArithmeticParsers.parse('As if Alpha were on the moon',editorCtx)).ast.ops[0].target,'on the moon');
  const ambiguous=[{id:'a',name:'Example',matches:4},{id:'b',name:'Other Example'}];
  assert.equal(Arithmetic.chooseArtist('Example',ambiguous),null);
  assert.equal(Arithmetic.chooseArtist('Example',ambiguous,{Example:'a'}).id,'a');
  assert.equal(Arithmetic.chooseArtist('Example',[{...ambiguous[0],chartRank:10}]).id,'a');
  assert.ok(Arithmetic.closeArtistNames('Katie Perry',dictionary.exemplars).includes('Katy Perry'));
  const contextualCtx={...editorCtx,quantityPriors:dictionary.quantityPriors};
  const close=await ArithmeticParsers.parse('Alpha but a bit more like Beta',contextualCtx);
  const distant=await ArithmeticParsers.parse('Alpha but a bit more like Epsilon',contextualCtx);
  assert.equal(close.ast.ops[0].magnitude,.18);
  const closeOut=await graph.arithmetic(close.ast,{});
  const distantOut=await graph.arithmetic(distant.ast,{});
  assert.equal(closeOut.doseAdjustments.length,1);
  assert.equal(distantOut.doseAdjustments.length,1);
  assert.ok(closeOut.doseAdjustments[0].applied>distantOut.doseAdjustments[0].applied);
  assert.ok(closeOut.doseAdjustments[0].applied<=.29);
  assert.equal(distantOut.doseAdjustments[0].applied,.18);
  const exactDose=await ArithmeticParsers.parse('Alpha if 25% more like Beta',contextualCtx);
  assert.equal(exactDose.ast.ops[0].magnitude,.25);
  assert.equal((await graph.arithmetic(exactDose.ast,{})).doseAdjustments.length,0);
  const weak=await ArithmeticParsers.parse('Alpha but a microscopic amount more like Beta',contextualCtx);
  assert.ok(weak.ast.ops[0].dosePrior.provisional);
  assert.ok(approx(weak.ast.ops[0].magnitude,.05));

  // Distance-derived default: an unquantified move travels one local
  // neighbourhood step -- alpha = rho_A / d(A, B), rho_A the mean
  // cosine distance from the base to its top precomputed neighbours,
  // d in the same metric. Alpha's stored neighbours (Gamma, Delta,
  // Epsilon, Beta) sit at distances .1056, .8, 1, .1056, so
  // rho = .5028: a nearer target earns a larger alpha than a farther
  // one, a target already inside one step caps at 1, and the
  // percentage is an output, not the parser's .3.
  const step=(target,base=ref(0),store=graph)=>store.arithmetic({base,ops:[
    {sign:1,kind:'artist',target,relation:'toward',magnitude:.3,doseSource:'default',dosePhrase:'unquantified move'}]});
  const nearStep=await step(ref(3));            // Delta, d = .8
  const farStep=await step(ref(4));             // Epsilon, d = 1
  assert.equal(nearStep.doseAdjustments[0].method,'neighbourhood-step');
  assert.ok(approx(nearStep.doseAdjustments[0].rho,.5028),nearStep.doseAdjustments[0]);
  assert.ok(approx(nearStep.doseAdjustments[0].applied,.6285),nearStep.doseAdjustments[0]);
  assert.ok(approx(farStep.doseAdjustments[0].applied,.5028),farStep.doseAdjustments[0]);
  assert.ok(nearStep.doseAdjustments[0].applied>farStep.doseAdjustments[0].applied);
  // Away uses the same step, sign flipped at the call site.
  const awayStep=await graph.arithmetic({base:ref(0),ops:[
    {sign:-1,kind:'artist',target:ref(3),relation:'away',magnitude:.3,doseSource:'default',dosePhrase:'unquantified move'}]});
  assert.ok(approx(awayStep.doseAdjustments[0].applied,.6285),awayStep.doseAdjustments[0]);
  // Cap: Beta is well inside one step (d = .1056 < rho), so the move
  // arrives -- the result is Beta's vector exactly.
  const capStep=await step(ref(1));
  assert.equal(capStep.doseAdjustments[0].applied,1);
  assert.equal(byName(capStep).Gamma,1);
  // Floor: Beta's only precomputed neighbour is Gamma, parallel to
  // it, so rho = 0 and the raw share is 0 -- the epsilon floor keeps
  // the step visible instead of a silent no-op.
  const floorStep=await step(ref(4),ref(1));
  assert.equal(floorStep.doseAdjustments[0].method,'neighbourhood-step');
  assert.equal(floorStep.doseAdjustments[0].applied,.01);
  // Fallback: when rho cannot be estimated from either source the
  // declared .3 stands, exactly. This toy store's profile columns
  // (10-12) are not artist rows, so even without a neighbours
  // section its support yields no neighbour to estimate from.
  const bareStore=makeStore({block_size:512,width:96,encoding:'sparse-topk-b64'});
  delete bareStore.manifest.sections.neighbors;
  const bareStep=await step(ref(3),ref(0),createGraph(bareStore));
  assert.equal(bareStep.doseAdjustments[0].method,'declared-default');
  assert.equal(bareStep.doseAdjustments[0].applied,.3);
  // Real published shape: the live snapshot is a profile-only
  // embeddings build -- its manifest carries NO neighbours section
  // (embeddings.py --profile-only pops it, and the workflow's
  // default run is profile-only) -- and its profile rows are
  // sparse over ARTIST columns, a W^2 row's support being other
  // artists. The estimator must still engage there, from the base
  // row's own support. Alpha's row is {self:1, Beta:1, Gamma:1}:
  // its support neighbours are Beta and Gamma at cosine 1/sqrt(3),
  // so rho = 1 - 1/sqrt(3) = .4226. The self entry (the row's
  // degree mass) is excluded -- with it, rho would read .2818.
  const profRows=[
    [[0,1],[1,1],[2,1]],  // Alpha: self + Beta + Gamma
    [[1,1]],              // Beta: self only -- no support neighbours
    [[2,1]],              // Gamma
    [[3,1]],              // Delta
    [[4,1]],              // Epsilon
    [],                   // Zeta
  ];
  const profBlock={width:96,counts:profRows.map(r=>r.length),
    indices:Buffer.from(new Int32Array(profRows.flatMap(r=>r.map(([c])=>c))).buffer).toString('base64'),
    values:Buffer.from(new Int8Array(profRows.flatMap(r=>r.map(([,q])=>q)))).toString('base64'),
    scales:profRows.map(()=>1)};
  const profStore={
    manifest:{stats:{artist:NAMES.length},sections:{
      artist:{block_size:512},
      profile_embedding:{block_size:512,width:96,encoding:'sparse-topk-b64'}}},
    groundConcept:async()=>{throw Error('no concepts in this fixture')},
    rows:async(section,ids)=>section==='topology'?ids.map(()=>[]):ids.map(i=>ARTISTS[i]),
    blocks:async(section,idxs)=>idxs.map(()=>section==='profile_embedding'?profBlock:ARTISTS),
    directory:async name=>name==='artist_starts'?[uuid(0)]:{},
    resource:async()=>{throw Error('no resources in fixture')},
  };
  const profGraph=createGraph(profStore);
  const profStepTo=(base,target)=>profGraph.arithmetic({base,ops:[
    {sign:1,kind:'artist',target,relation:'toward',magnitude:.3,doseSource:'default',dosePhrase:'unquantified move'}]});
  const profStep=await profStepTo(ref(0),ref(3));
  assert.equal(profStep.doseAdjustments[0].method,'neighbourhood-step');
  assert.ok(approx(profStep.doseAdjustments[0].rho,.4226),profStep.doseAdjustments[0]);
  assert.ok(approx(profStep.doseAdjustments[0].applied,.4226),profStep.doseAdjustments[0]);  // Delta is orthogonal: d = 1, alpha = rho
  // Beta sits exactly one step away (d = rho), so the move arrives.
  const profCap=await profStepTo(ref(0),ref(1));
  assert.equal(profCap.doseAdjustments[0].applied,1);
  // Genuine absence: Beta's support is its own column alone, so
  // neither source yields a neighbour and the declared .3 stands.
  const profBare=await profStepTo(ref(1),ref(3));
  assert.equal(profBare.doseAdjustments[0].method,'declared-default');
  assert.equal(profBare.doseAdjustments[0].applied,.3);
  console.log('profile-only neighbourhood step fixtures passed');
  // Suggestion context: arithContext reports the same rho and the
  // same step alphas the evaluator itself takes -- the dropdown's
  // numbers and the compute's numbers are one computation. Metal's
  // centroid is Beta (d = .1056, inside one step, alpha caps at
  // 1); jazz's is Delta (d = .8, alpha = rho / .8 = .6285, exactly
  // the applied step of the unquantified move toward Delta above).
  const actx=await graph.arithContext(uuid(0),{metal:{seeds:[uuid(1)]},jazz:{seeds:[uuid(3)]}});
  assert.equal(actx.available,true);
  assert.ok(approx(actx.rho,.5028),actx);
  assert.ok(approx(actx.dirs.metal.d,.1056),actx.dirs);
  assert.equal(actx.dirs.metal.alpha,1);
  assert.ok(approx(actx.dirs.jazz.d,.8),actx.dirs);
  assert.ok(approx(actx.dirs.jazz.alpha,.6285),actx.dirs);
  assert.ok(approx(actx.dirs.jazz.alpha,nearStep.doseAdjustments[0].applied),actx.dirs);
  // An artist with no embedding gets the honest empty context.
  const actxBare=await graph.arithContext(uuid(5),{metal:{seeds:[uuid(1)]}});
  assert.equal(actxBare.rho,null);
  assert.deepEqual(actxBare.dirs,{});
  console.log('suggestion context fixtures passed');
  // A bare negation of an ungrounded phrase abstains at parse time:
  // 'not gay' has no point in the space, and negating an ungrounded
  // phrase does not ground it. A negation whose inner phrase IS a
  // grounded area still mints a concept.
  const negated=await ArithmeticParsers.parse('Alpha except not gay',editorCtx);
  assert.equal(negated.ast,null);
  assert.ok(negated.clauses.some(c=>!c.ok&&/negated phrase/.test(c.message||'')));
  const groundedNegation=await ArithmeticParsers.parse('Alpha but more not metal',editorCtx);
  assert.ok(groundedNegation.ast);
  assert.equal(groundedNegation.ast.ops[0].kind,'concept');
  assert.equal(groundedNegation.ast.ops[0].target,'not metal');

  // 'also' is a clause hinge: ', and also happy' opens a fresh
  // additive clause whose content is 'happy' alone -- the hinge
  // word appears in no clause span -- and the 'except' pivot's
  // own bare clause reads as the exclusion it is (away from
  // country), not a move toward it.
  const ninCtx={...editorCtx,
   lookupArtist:async name=>name.toLowerCase()==='nine inch nails'?{id:uuid(0),name:'Nine Inch Nails'}:editorCtx.lookupArtist(name),
   directions:[{name:'country',seeds:['Delta']}]};
  const ninText='Nine Inch Nails except country, and also happy';
  const nin=await ArithmeticParsers.parse(ninText,ninCtx);
  assert.ok(nin.ast,nin.clauses);
  assert.equal(nin.ast.base.name,'Nine Inch Nails');
  assert.deepEqual(nin.ast.ops.map(o=>[o.target,o.relation]),[['country','away'],['happy','toward']]);
  for(const c of nin.clauses)assert.ok(!/also/i.test(ninText.slice(...c.span)),ninText.slice(...c.span));
  // Mid-sentence ', also X': the also-clause keeps its own
  // explicit frame ('less country' is away by its own sign).
  const midText='Alpha but more metal, also less country';
  const midAlso=await ArithmeticParsers.parse(midText,ninCtx);
  assert.ok(midAlso.ast,midAlso.clauses);
  assert.deepEqual(midAlso.ast.ops.map(o=>[o.target,o.relation]),[['metal','toward'],['country','away']]);
  for(const c of midAlso.clauses)assert.ok(!/also/i.test(midText.slice(...c.span)),midText.slice(...c.span));
  // Regression: an 'also' that is not a segment head is never a
  // hinge -- an artist actually named Also still resolves whole.
  const alsoNameCtx={...editorCtx,lookupArtist:async name=>name.toLowerCase()==='also'?{id:'a1500000-0000-4000-8000-000000000000',name:'Also'}:editorCtx.lookupArtist(name)};
  const alsoName=await ArithmeticParsers.parse('Alpha but more like Also',alsoNameCtx);
  assert.ok(alsoName.ast,alsoName.clauses);
  assert.equal(alsoName.ast.ops[0].kind,'artist');
  assert.equal(alsoName.ast.ops[0].target.name,'Also');
  console.log('also-hinge fixtures passed');

  // Membership suggestion forms parse to the operations they
  // name: each dealt form compiles to subtraction / exclusion /
  // addition of the named artist, never to a concept phrase or a
  // silent default. The lookup resolves exactly the verified
  // pool's names, the way the production lookup resolves them in
  // the atlas.
  const poolCtx={...editorCtx,lookupArtist:async name=>{
   const hit=Arithmetic.MEMBERSHIP_POOL.flatMap(([g,ms])=>[g,...ms]).find(n=>n.toLowerCase()===name.toLowerCase());
   return hit?{id:'pool-'+hit,name:hit}:editorCtx.lookupArtist(name);
  }};
  const memberForms=[
   ['Soundgarden - Chris Cornell','Soundgarden',[['Chris Cornell','subtract']]],
   ['Soundgarden - Chris Cornell + Eddie Vedder','Soundgarden',[['Chris Cornell','subtract'],['Eddie Vedder','add']]],
   ['Queen but without Freddie Mercury','Queen',[['Freddie Mercury','away']]],
   ['The Beatles except John Lennon','The Beatles',[['John Lennon','away']]],
   ['Dave Grohl - Nirvana','Dave Grohl',[['Nirvana','subtract']]],
   ['Chris Cornell + Temple of the Dog','Chris Cornell',[['Temple of the Dog','add']]]
  ];
  for(const [text,base,ops] of memberForms){
   const r=await ArithmeticParsers.parse(text,poolCtx);
   assert.ok(r.ast,text+': '+JSON.stringify(r.clauses));
   assert.equal(r.ast.base.name,base,text);
   assert.deepEqual(r.ast.ops.map(o=>[o.target.name,o.relation]),ops,text);
  }
  console.log('membership suggestion fixtures passed');

  // The 'as' frame is the corpus's whatif phrasing: 'X as a Y' is
  // an unquantified toward move to the role Y, and the article
  // belongs to the frame -- the target and its clause span are
  // the role itself, with or without the article in the text.
  const garyCtx={...editorCtx,lookupArtist:async name=>name.toLowerCase()==='gary numan'?{id:uuid(0),name:'Gary Numan'}:editorCtx.lookupArtist(name)};
  for(const text of ['Gary Numan as a gangster rapper','Gary Numan as gangster rapper']){
    const result=await ArithmeticParsers.parse(text,garyCtx);
    assert.ok(result.ast,text);
    assert.equal(result.ast.base.name,'Gary Numan',text);
    assert.equal(result.ast.ops.length,1,text);
    const op=result.ast.ops[0];
    assert.equal(op.kind,'concept',text);
    assert.equal(op.target,'gangster rapper',text);
    assert.equal(op.relation,'toward',text);
    assert.equal(op.magnitude,Arithmetic.DEFAULT_MAGNITUDE,text);
    assert.equal(op.doseSource,'default',text);
    const targetClause=result.clauses.find(c=>c.role==='target');
    assert.equal(text.slice(...targetClause.span),'gangster rapper',text);
    assert.ok(result.annotations.some(a=>a.role==='hinge'&&text.slice(...a.span)==='as'),text);
  }
  // Completion starts the as-frame clause after the article too:
  // the fragment being completed is the role, not 'a <role>'.
  const asPick=complete('Alpha as a met').items.find(i=>i.value==='metal');
  assert.ok(asPick);
  assert.equal(replace('Alpha as a met',asPick),'Alpha as a metal');
  console.log('as-frame fixtures passed');

  // 'except' is a distinct operator: exclusion. Its bare clause
  // already moved away; now the exclusion governs the whole
  // clause -- positive frames flip with their dose intact, a
  // bare target resolves as an artist first (an exclusion names
  // a thing, not a description), and 'except' works wherever it
  // stands: as the pivot, after a comma, after a toward clause.
  {
    const r=await ArithmeticParsers.parse('Alpha except metal',editorCtx);
    assert.ok(r.ast);
    assert.deepEqual(r.ast.ops.map(o=>[o.target,o.kind,o.relation]),[['metal','concept','away']]);
    const byArtist=await ArithmeticParsers.parse('Alpha except Beta',editorCtx);
    assert.equal(byArtist.ast.ops[0].kind,'artist');
    assert.equal(byArtist.ast.ops[0].target.name,'Beta');
    assert.equal(byArtist.ast.ops[0].relation,'away');
    const dosed=await ArithmeticParsers.parse('Alpha except slightly metal',editorCtx);
    assert.equal(dosed.ast.ops[0].relation,'away');
    assert.equal(dosed.ast.ops[0].magnitude,.1);
    assert.equal(dosed.ast.ops[0].doseSource,'lexical');
    const framed=await ArithmeticParsers.parse('Alpha except a bit more metal',editorCtx);
    assert.equal(framed.ast.ops[0].relation,'away');
    assert.equal(framed.ast.ops[0].magnitude,.18);
    const liked=await ArithmeticParsers.parse('Alpha except more like Beta',editorCtx);
    assert.equal(liked.ast.ops[0].kind,'artist');
    assert.equal(liked.ast.ops[0].relation,'away');
    assert.equal(liked.ast.ops[0].magnitude,.3);
    for(const t of ['Alpha but more metal except punk','Alpha but more metal, except punk']){
      const mid=await ArithmeticParsers.parse(t,editorCtx);
      assert.ok(mid.ast,t);
      assert.deepEqual(mid.ast.ops.map(o=>[o.target,o.relation]),[['metal','toward'],['punk','away']],t);
    }
    // The exclusion continues across its own 'and' list, whose
    // members combine into one excluded mixture (see 'and').
    const list=await ArithmeticParsers.parse('Alpha but more metal except punk and jazz',editorCtx);
    assert.deepEqual(list.ast.ops.map(o=>[o.target,o.relation]),[['metal','toward'],['punk and jazz','away']]);
  }
  console.log('except fixtures passed');

  // 'without X' / 'with no X' are exclusion frames in the except
  // family: the scaffolding ('without', an optional 'any',
  // 'with no') never reaches the target, the remainder resolves
  // artist-first, and the move is away -- never a toward move
  // toward a verbatim 'without ...' concept. (The live defect:
  // 'Nine Inch Nails but without any Mariqueen Maandig' parsed as
  // toward "without any Mariqueen Maandig".)
  {
    const mmCtx={...editorCtx,lookupArtist:async name=>{
      const n=name.toLowerCase();
      if(n==='nine inch nails')return {id:uuid(0),name:'Nine Inch Nails'};
      if(n==='mariqueen maandig')return {id:uuid(1),name:'Mariqueen Maandig'};
      return editorCtx.lookupArtist(name);
    }};
    const mmText='Nine Inch Nails but without any Mariqueen Maandig';
    const mm=await ArithmeticParsers.parse(mmText,mmCtx);
    assert.ok(mm.ast,mm.clauses);
    assert.equal(mm.ast.base.name,'Nine Inch Nails');
    assert.equal(mm.ast.ops.length,1);
    assert.equal(mm.ast.ops[0].kind,'artist');
    assert.equal(mm.ast.ops[0].target.name,'Mariqueen Maandig');
    assert.equal(mm.ast.ops[0].relation,'away');
    assert.equal(mm.ast.ops[0].magnitude,Arithmetic.DEFAULT_MAGNITUDE);
    assert.equal(mm.ast.ops[0].doseSource,'default');
    const mmClause=mm.clauses.find(c=>c.role==='target');
    assert.equal(mmText.slice(...mmClause.span),'Mariqueen Maandig');
    // The frame also works as the pivot itself, with or without
    // the 'any', and in its 'with no' spelling.
    for(const t of ['Nine Inch Nails without any Mariqueen Maandig','Nine Inch Nails without Mariqueen Maandig','Nine Inch Nails with no Mariqueen Maandig']){
      const r=await ArithmeticParsers.parse(t,mmCtx);
      assert.ok(r.ast,t);
      assert.deepEqual(r.ast.ops.map(o=>[o.target.name,o.kind,o.relation]),[['Mariqueen Maandig','artist','away']],t);
    }
    // A remainder that is not an artist is a concept -- away,
    // with none of the scaffolding in the phrase.
    const drums=await ArithmeticParsers.parse('Alpha but without drums',editorCtx);
    assert.ok(drums.ast);
    assert.deepEqual(drums.ast.ops.map(o=>[o.target,o.kind,o.relation]),[['drums','concept','away']]);
    // Mid-expression, the frame cuts like 'except' does.
    const midWo=await ArithmeticParsers.parse('Alpha but more metal without drums',editorCtx);
    assert.ok(midWo.ast);
    assert.deepEqual(midWo.ast.ops.map(o=>[o.target,o.relation]),[['metal','toward'],['drums','away']]);
    // Regression: the additive 'with X' frame is untouched.
    const withBeta=await ArithmeticParsers.parse('Alpha with Beta',editorCtx);
    assert.ok(withBeta.ast);
    assert.deepEqual(withBeta.ast.ops.map(o=>[o.target,o.kind,o.relation]),[['Beta','concept','toward']]);
    // A same-name-ambiguous remainder follows the existing
    // resolution rules -- no silent pick; the clause asks.
    const ambCtx={...editorCtx,
      lookupArtist:async name=>name.toLowerCase()==='twins'?null:editorCtx.lookupArtist(name),
      ambiguousArtist:name=>name.toLowerCase()==='twins'};
    const amb=await ArithmeticParsers.parse('Alpha but without Twins',ambCtx);
    assert.equal(amb.ast,null);
    assert.ok(amb.clauses.some(c=>!c.ok&&/Choose an artist identity/.test(c.message||'')));
  }
  console.log('without fixtures passed');

  // 'and' means something, by position. Between clauses it is an
  // additive continuation: the next clause keeps its own frame,
  // so these stay two operations.
  for(const [t,want] of [
    ['Alpha but more metal and less punk',[['metal','toward'],['punk','away']]],
    ['Alpha but metal and more punk',[['metal','toward'],['punk','toward']]],
  ]){
    const r=await ArithmeticParsers.parse(t,editorCtx);
    assert.ok(r.ast,t);
    assert.deepEqual(r.ast.ops.map(o=>[o.target,o.relation]),want,t);
  }
  // Inside a descriptive target it combines: ONE move toward the
  // mixture, grounded as a single phrase -- the evaluator's
  // concept point is a weighted blend of areas, so the phrase
  // itself is the mixture representation.
  for(const t of ['Alpha but metal and punk','Alpha but more metal and punk']){
    const r=await ArithmeticParsers.parse(t,editorCtx);
    assert.ok(r.ast,t);
    assert.equal(r.ast.ops.length,1,t);
    assert.equal(r.ast.ops[0].kind,'concept',t);
    assert.equal(r.ast.ops[0].target,'metal and punk',t);
    assert.equal(r.ast.ops[0].relation,'toward',t);
  }
  {
    const r=await ArithmeticParsers.parse('Alpha but more gangster rap and depressing',editorCtx);
    assert.equal(r.ast.ops.length,1);
    assert.equal(r.ast.ops[0].target,'gangster rap and depressing');
    // Inside a like-frame the clauses stay separate: a toward
    // op takes a single artist point, so two artist points
    // cannot mix in one operation. Pinned limitation -- the
    // second name falls to the bare-clause reading rather than
    // silently blending (see the report).
    const like=await ArithmeticParsers.parse('Alpha but more like Beta and Gamma',editorCtx);
    assert.deepEqual(like.ast.ops.map(o=>[o.target.name||o.target,o.kind,o.relation]),
      [['Beta','artist','toward'],['Gamma','concept','toward']]);
  }
  console.log('and fixtures passed');

  // A dual base is unsupported, and the failure names the second
  // name: 'Alpha and Beta but ...' fails with a clause failure
  // on 'Beta' itself, not an absorbed or misread base.
  {
    const t='Alpha and Beta but more metal';
    const r=await ArithmeticParsers.parse(t,editorCtx);
    assert.equal(r.ast,null);
    assert.ok(r.clauses.some(c=>!c.ok&&t.slice(...c.span)==='Beta'&&/second base/.test(c.message||'')));
  }
  console.log('dual-base fixtures passed');

  // Hinge precedence audit: at a clause boundary, hinge
  // recognition runs BEFORE target resolution, so a hinge word
  // standing in front of a target frames the clause -- it is
  // never absorbed into the target phrase. The one exception is
  // the artist-name guard: a segment that resolves whole as an
  // artist keeps its name ('As I Lay Dying', 'Without Warning',
  // an artist literally named But). Every cell of the
  // hinge x position matrix is probed; mismatches are collected
  // and reported together, so one run shows the whole table.
  {
    const hingeCtx={...editorCtx,lookupArtist:async name=>{
      const n=name.toLowerCase();
      if(n==='but')return {id:'b0700000-0000-4000-8000-000000000000',name:'But'};
      if(n==='without warning')return {id:'ww000000-0000-4000-8000-000000000000',name:'Without Warning'};
      if(n==='as i lay dying')return {id:'a11d0000-0000-4000-8000-000000000000',name:'As I Lay Dying'};
      return editorCtx.lookupArtist(name);
    }};
    // [text, expected ops as [target, kind, relation], guard]
    // guard=true marks the artist-name exceptions, whose target
    // legitimately begins with a hinge word.
    const cells=[
      // but: pivot reappearing at a clause boundary
      ['Alpha but more metal, but less punk',[['metal','concept','toward'],['punk','concept','away']]],
      ['Alpha but more metal, but punk',[['metal','concept','toward'],['punk','concept','toward']]],
      ['Alpha but more metal but less punk',[['metal','concept','toward'],['punk','concept','away']]],
      ['Alpha except punk, but happy',[['punk','concept','away'],['happy','concept','toward']]],
      ['Alpha but but more metal',[['metal','concept','toward']]],
      ['Alpha with Beta but more metal',[['Beta','concept','toward'],['metal','concept','toward']]],
      ['Alpha but metal and but punk',[['metal','concept','toward'],['punk','concept','toward']]],
      ['Alpha but more like But',[['But','artist','toward']],true],
      // except: after 'and', at a segment head, with 'that'
      ['Alpha but metal and except punk',[['metal','concept','toward'],['punk','concept','away']]],
      ['Alpha but except punk',[['punk','concept','away']]],
      ['Alpha except that metal',[['metal','concept','away']]],
      ['Alpha but more metal, except that punk',[['metal','concept','toward'],['punk','concept','away']]],
      // without: after 'and', after a comma, the name guards
      ['Alpha but metal and without drums',[['metal','concept','toward'],['drums','concept','away']]],
      ['Alpha but more metal, without drums',[['metal','concept','toward'],['drums','concept','away']]],
      ['Alpha but more like Without Warning',[['Without Warning','artist','toward']],true],
      ['Alpha but without Without Warning',[['Without Warning','artist','away']],true],
      // A bare 'Without Warning' target: the hinge cut that opens
      // the segment split a name, not a clause -- it rejoins
      // whole (kind stays the bare-clause concept, by design).
      ['Alpha but more metal, Without Warning',[['metal','concept','toward'],['Without Warning','concept','toward']],true],
      ['Alpha but metal and Without Warning',[['metal','concept','toward'],['Without Warning','concept','toward']],true],
      // with: segment-initial additive frame
      ['Alpha but more metal, with drums',[['metal','concept','toward'],['drums','concept','toward']]],
      ['Alpha but with drums',[['drums','concept','toward']]],
      ['Alpha but metal and with drums',[['metal','concept','toward'],['drums','concept','toward']]],
      // as: segment-initial role frame, and the name guard
      ['Alpha but more metal, as punk',[['metal','concept','toward'],['punk','concept','toward']]],
      ['Alpha but metal and as punk',[['metal','concept','toward'],['punk','concept','toward']]],
      ['Alpha as a gangster rapper',[['gangster rapper','concept','toward']]],
      ['Alpha but more metal, As I Lay Dying',[['metal','concept','toward'],['As I Lay Dying','concept','toward']],true],
      // if / what if: segment-initial conditional frame
      ['Alpha but more metal, if he made jazz',[['metal','concept','toward'],['jazz','concept','toward']]],
      ['Alpha but more metal, if happy',[['metal','concept','toward'],['happy','concept','toward']]],
      ['Alpha but more metal, what if he made jazz',[['metal','concept','toward'],['jazz','concept','toward']]],
      ['Alpha but metal and if happy',[['metal','concept','toward'],['happy','concept','toward']]],
      // also: the standing reset, after 'and'; an 'also' segment
      // carrying its own hinge lets that hinge govern ('also
      // except' is still an exclusion)
      ['Alpha but metal and also punk',[['metal','concept','toward'],['punk','concept','toward']]],
      ['Alpha but more metal, also except punk',[['metal','concept','toward'],['punk','concept','away']]],
    ];
    const hingeHead=/^(?:except|without|with|but|as|what if|if|also)\s/i;
    const failures=[];
    for(const [text,want,guard] of cells){
      const r=await ArithmeticParsers.parse(text,hingeCtx);
      const got=r.ast?r.ast.ops.map(o=>[o.target?.name||o.target,o.kind,o.relation]):null;
      if(JSON.stringify(got)!==JSON.stringify(want))
        failures.push(text+' -> got '+JSON.stringify(got)+', want '+JSON.stringify(want));
      else if(!guard&&got.some(([t])=>hingeHead.test(t)))
        failures.push(text+' -> target begins with a hinge word: '+JSON.stringify(got));
    }
    assert.deepEqual(failures,[],'hinge precedence failures:\n'+failures.join('\n'));
  }
  console.log('hinge precedence fixtures passed');

  // Conditional frames: clause-initial scaffolding -- pronoun,
  // auxiliary, a creation/performance verb from the closed list
  // -- is the frame's grammar and never reaches the target.
  // Evocative verb phrases are content and survive whole, and a
  // strip that would empty the target does not happen.
  for(const [t,want] of [
    ['Alpha if he made jazz','jazz'],
    ['Alpha if she played metal','metal'],
    ['Alpha if they were a punk band','punk band'],
    ['Alpha if he had recorded jazz','jazz'],
    ['Alpha what if he made jazz','jazz'],
    ['Alpha if they smoked crack','smoked crack'],
    ['Alpha if he died young','died young'],
    ['Alpha if he made','made'],
    // Voice: after a BE-auxiliary the listed verb is a passive
    // participle -- content, not scaffolding -- and survives.
    ['Alpha if he were recorded underwater','recorded underwater'],
    ['Alpha if he was made of gold','made of gold'],
  ]){
    const r=await ArithmeticParsers.parse(t,editorCtx);
    assert.ok(r.ast,t);
    assert.equal(r.ast.ops[0].kind,'concept',t);
    assert.equal(r.ast.ops[0].target,want,t);
  }
  // The frame restarts per segment: a second conditional clause
  // carries its own scaffolding, stripped the same way.
  {
    const r=await ArithmeticParsers.parse('Alpha if she sang gospel, and he played piano',editorCtx);
    assert.ok(r.ast);
    assert.deepEqual(r.ast.ops.map(o=>o.target),['gospel','piano']);
  }
  console.log('conditional scaffolding fixtures passed');

  // Evaluator anchor disclosure: a weakly anchored concept still
  // evaluates -- loose descriptor phrases are the tab's best use
  // case -- and the anchor similarity rides along on the grounding
  // record, flagged weak below the disclosure floor. Only a
  // concept with no usable point at all is refused.
  const weakStore=makeStore({block_size:512,width:96,encoding:'sparse-topk-b64'});
  weakStore.groundConcept=async surface=>({surface,similarity:.3,areas:[{name:'metal',weight:1}]});
  const weakGraph=createGraph(weakStore);
  const blorp=await ArithmeticParsers.parse('Alpha but a bit more blorp',ctx);
  assert.ok(blorp.ast);
  const weakOut=await weakGraph.arithmetic(blorp.ast,{metal:{seeds:[uuid(1)]}});
  assert.equal(weakOut.groundings[0].anchorSimilarity,.3);
  assert.equal(weakOut.groundings[0].weakAnchor,true);
  // No anchor at all (similarity zero, no blend) refuses.
  const noneStore=makeStore({block_size:512,width:96,encoding:'sparse-topk-b64'});
  noneStore.groundConcept=async surface=>({surface,similarity:0,areas:[]});
  const noneGraph=createGraph(noneStore);
  await assert.rejects(noneGraph.arithmetic(blorp.ast,{metal:{seeds:[uuid(1)]}}),/no musical anchor/);
  // Gate/display consistency: the disclosure gate reads the
  // similarity as displayed (rounded to the nearest percent), so
  // .596 -- displayed as 60%, at the floor -- does NOT flag weak,
  // while .594 -- displayed 59%, below it -- does. The inspector's
  // exploratory fallback shares the same gate.
  const edgeStore=makeStore({block_size:512,width:96,encoding:'sparse-topk-b64'});
  edgeStore.groundConcept=async surface=>({surface,similarity:.596,areas:[{name:'metal',weight:1}]});
  const edgeGraph=createGraph(edgeStore);
  const edgeOut=await edgeGraph.arithmetic(blorp.ast,{metal:{seeds:[uuid(1)]}});
  assert.equal(edgeOut.groundings[0].anchorSimilarity,.596);
  assert.equal(edgeOut.groundings[0].weakAnchor,false);
  const edgeIns=await edgeGraph.inspect({kind:'phrase',surface:'blorp'},{metal:{seeds:[uuid(1)]}});
  assert.equal(edgeIns.exploratory,true);
  assert.equal(edgeIns.weakAnchor,false);
  const edge2Store=makeStore({block_size:512,width:96,encoding:'sparse-topk-b64'});
  edge2Store.groundConcept=async surface=>({surface,similarity:.594,areas:[{name:'metal',weight:1}]});
  const edge2Out=await createGraph(edge2Store).arithmetic(blorp.ast,{metal:{seeds:[uuid(1)]}});
  assert.equal(edge2Out.groundings[0].weakAnchor,true);
  console.log('weak-anchor display-gate fixtures passed');

  // Phrase points: a published phrase point is preferred over the
  // grounder blend, the lookup normalises like the parser, and a
  // phrase with no published point falls back to the grounder path.
  const phraseStore=makeStore({block_size:512,width:96,encoding:'sparse-topk-b64'},PHRASES);
  const phraseGraph=createGraph(phraseStore);
  out=await phraseGraph.arithmetic({base:ref(0),ops:[
    {sign:1,kind:'concept',target:'Blorp',relation:'toward',magnitude:1}]},{});
  s=byName(out);
  assert.equal(s.Epsilon,1);            // blorp's published point is {12:1}
  assert.equal(s.Gamma,0);              // the grounder blend would land on Beta
  assert.equal(out.groundings[0].source,'phrase-point');
  assert.equal(out.groundings[0].anchors,4);
  out=await phraseGraph.arithmetic({base:ref(0),ops:[
    {sign:1,kind:'concept',target:'metal',relation:'toward',magnitude:1}]},
    {metal:{seeds:[uuid(1)]}});
  assert.equal(byName(out).Gamma,1);    // no 'metal' key: grounder path
  assert.equal(out.groundings[0].source,undefined);

  // Inspector: cross-class differentials over the same fixture.
  const dirs={metal:{seeds:[uuid(1)]},jazz:{seeds:[uuid(3)]}};
  const insArtist=await phraseGraph.inspect({kind:'artist',id:uuid(0),name:'Alpha'},dirs);
  assert.equal(insArtist.phrasesAvailable,true);
  assert.equal(insArtist.words[0].phrase,'zap');
  assert.ok(approx(insArtist.words[0].score,0.8944),insArtist.words);
  assert.equal(insArtist.areas[0].name,'metal');
  assert.ok(approx(insArtist.areas[0].score,0.8944),insArtist.areas);
  assert.ok(approx(insArtist.areas[1].score,0.2),insArtist.areas);
  const insArea=await phraseGraph.inspect({kind:'area',name:'metal'},dirs);
  assert.equal(insArea.words[0].phrase,'zap');
  assert.equal(insArea.words[0].score,1);   // cos 1 to metal, 0 to jazz
  assert.equal(insArea.artists[0].name,'Beta');
  assert.equal(insArea.artists[0].score,1);
  // The area's ingredients: metal's defining exemplar is Beta
  // (its only seed), resolved to a name, shown 'Built from'.
  assert.deepEqual(insArea.exemplars,[{id:uuid(1),name:'Beta'}]);
  const insPhrase=await phraseGraph.inspect({kind:'phrase',surface:'zap'},dirs);
  assert.equal(insPhrase.found,true);
  assert.equal(insPhrase.anchors,3);
  assert.equal(insPhrase.areas[0].name,'metal');
  assert.equal(insPhrase.areas[0].score,1);
  const insBare=await graph.inspect({kind:'artist',id:uuid(0),name:'Alpha'},dirs);
  assert.equal(insBare.phrasesAvailable,false);   // default store: no phrases section
  assert.deepEqual(insBare.words,[]);
  assert.equal(insBare.areas[0].name,'metal');
  console.log('phrase points and inspector fixtures passed');

  // Inspector exploratory fallback: a phrase with no published
  // point but a grounder blend returns the blend, marked
  // exploratory -- a sketch for display, never a position. A
  // phrase with neither point nor blend keeps the plain
  // no-evidence result.
  const insExpl=await phraseGraph.inspect({kind:'phrase',surface:'smoked crack'},dirs);
  assert.equal(insExpl.found,false);
  assert.equal(insExpl.exploratory,true);
  assert.equal(insExpl.weakAnchor,false);          // fixture grounder: similarity 1
  assert.deepEqual(insExpl.areas,[{name:'metal',weight:.5},{name:'jazz',weight:.5}]);
  const insWeak=await weakGraph.inspect({kind:'phrase',surface:'blorp'},dirs);
  assert.equal(insWeak.found,false);
  assert.equal(insWeak.exploratory,true);
  assert.equal(insWeak.weakAnchor,true);           // similarity .3 < disclosure floor
  assert.equal(insWeak.similarity,.3);
  assert.deepEqual(insWeak.areas,[{name:'metal',weight:1}]);
  const insNone=await noneGraph.inspect({kind:'phrase',surface:'blorp'},dirs);
  assert.equal(insNone.found,false);
  assert.equal(insNone.exploratory,undefined);     // no blend either: dead end stands
  console.log('inspector exploratory fallback fixtures passed');

  // Mixed-class results: areas and phrase points are scored with
  // the same joint cosine as artists and merged by score alone.
  // Moving Alpha fully onto Epsilon (an artist operand, so
  // excluded itself) leaves the result on column 12, where the
  // 'wave' area -- seeded by Epsilon -- and the 'blorp' phrase
  // point both sit at cosine 1 and outrank every artist (all 0).
  // The 'metal' area is an operand of the expression, so it is
  // excluded even though its centroid would also be listed; the
  // 'zap' phrase is not an operand and still lists at 0.
  out = await phraseGraph.arithmetic({ base: ref(0), ops: [
    { sign: 1, kind: 'artist', target: ref(4), relation: 'toward', magnitude: 1 },
    { sign: 1, kind: 'direction', target: 'metal', relation: 'toward', magnitude: 0 }] },
    { metal: { seeds: [uuid(3)] }, wave: { seeds: [uuid(4)] } });
  let kinds = Object.fromEntries(out.results.map(r => [r.name, r.kind]));
  assert.equal(out.results[0].name, 'wave');
  assert.equal(out.results[0].kind, 'genre');
  assert.equal(out.results[0].score, 1);
  assert.equal(kinds.blorp, 'word');
  assert.equal(out.results.find(r => r.name === 'blorp').score, 1);
  assert.equal(kinds.zap, 'word');
  assert.ok(!('metal' in kinds), kinds);
  assert.ok(out.results.some(r => r.kind === 'artist'), out.results);

  // A phrase that IS an operand is excluded the same way: 'zap'
  // as a zero-magnitude concept target (the result stays on
  // Epsilon) leaves the list, while 'blorp' ranks first.
  out = await phraseGraph.arithmetic({ base: ref(0), ops: [
    { sign: 1, kind: 'artist', target: ref(4), relation: 'toward', magnitude: 1 },
    { sign: 1, kind: 'concept', target: 'zap', relation: 'toward', magnitude: 0 }] }, {});
  kinds = Object.fromEntries(out.results.map(r => [r.name, r.kind]));
  assert.equal(out.results[0].name, 'blorp');
  assert.equal(out.results[0].kind, 'word');
  assert.equal(out.results[0].score, 1);
  assert.ok(!('zap' in kinds), kinds);
  console.log('mixed-class results fixtures passed');

  // Bracketed placement: a set of points placed together and
  // compared. Inside an array a bare item is LANGUAGE -- a
  // published phrase point, else the grounder blend, disclosed
  // as exploratory -- even when it names a genre or an artist
  // exactly; only the prefixes force the other classes
  // (artist:NAME the artist, genre:NAME the area). Failures
  // are named, pairwise differentials run over the affiliation
  // lists, links leave no placed point alone, and the set's
  // neighbourhood joins the projection in growth tiers.
  // (The fixture store resolves artists by MBID, as the
  // evaluator's own refs do; name resolution is the search
  // layer's, exercised in the browser fixtures.)
  const placed=await phraseGraph.placement(['artist:'+uuid(0),'genre:metal','zap'],dirs);
  assert.equal(placed.available,true);
  assert.deepEqual(placed.items.map(i=>i.kind),['artist','genre','word']);
  assert.deepEqual(placed.items.map(i=>i.name),['Alpha','metal','zap']);
  assert.deepEqual(placed.unresolved,[]);
  assert.equal(placed.items[0].areas[0].name,'metal');
  assert.ok(approx(placed.items[0].areas[0].score,0.8944),placed.items[0].areas);
  // zap's point IS Beta's column and metal's centroid is Beta's
  // point, so that pair sits at cosine 1, above the link floor.
  assert.ok(placed.links.some(l=>l.score===1&&!l.weak),placed.links);
  // Not alone: every placed point appears in at least one link.
  const linkedIds=new Set(placed.links.flatMap(l=>[l.from,l.to]));
  for(const it of placed.items)assert.ok(linkedIds.has(it.id),it.name);
  // Differentials: Alpha leans metal-ward and jazz-ward over
  // zap (zap is orthogonal to Delta's jazz centroid), so a
  // 'more metal than' / 'more jazz than' comparison exists.
  assert.ok(placed.comparisons.some(c=>c.area==='metal'&&Math.abs(c.delta)>=.1),placed.comparisons);
  assert.ok(placed.comparisons.some(c=>c.area==='jazz'&&Math.abs(c.delta)>=.19),placed.comparisons);
  assert.ok(placed.centroid.areas.length>=1&&placed.spread!==null);
  assert.ok(placed.projection.every(p=>p.position.length===3&&p.position.every(Number.isFinite)));
  // Neighbourhood: Alpha's precomputed neighbours join the
  // projection as tier-0 artist points, each hanging off a
  // placed point; Epsilon is orthogonal to the whole set and
  // stays out, the placed artist is not its own neighbour, and
  // 'blorp' -- the only unplaced phrase -- is orthogonal to
  // every placed point, so the word neighbourhood is empty.
  const nb=placed.projection.filter(p=>p.role==='neighbor');
  assert.deepEqual(nb.map(p=>p.name),['Beta','Gamma','Delta']);
  assert.ok(nb.every(p=>p.kind==='artist'&&p.tier===0&&placed.items.some(it=>it.id===p.near)),nb);
  assert.deepEqual(placed.neighbourhood,{artists:3,words:0,fillWords:0,points:3});
  // Bare items are language even when they name a genre
  // exactly: 'metal' places as a WORD via the grounder blend
  // (the fixture grounder blends metal/jazz evenly), not as
  // the metal area, and the point is classed as a word.
  const lang=await phraseGraph.placement(['metal','annoying'],dirs);
  assert.deepEqual(lang.items.map(i=>i.kind),['word','word']);
  assert.equal(lang.items[0].name,'metal');
  assert.equal(lang.items[0].exploratory,true);
  assert.equal(lang.items[0].anchorSimilarity,1);
  assert.equal(lang.items[0].weakAnchor,false);
  assert.ok(lang.projection.filter(p=>p.id.startsWith('placed-')).every(p=>p.role==='concept'&&p.kind==='word'));
  // A weak blend still places, flagged weak -- compute-and-
  // disclose, as expressions treat it; refusal is reserved
  // for no evidence at all (similarity zero, no blend).
  const weakPlaced=await weakGraph.placement(['blorp'],{metal:{seeds:[uuid(1)]}});
  assert.equal(weakPlaced.items.length,1);
  assert.equal(weakPlaced.items[0].kind,'word');
  assert.equal(weakPlaced.items[0].exploratory,true);
  assert.equal(weakPlaced.items[0].anchorSimilarity,.3);
  assert.equal(weakPlaced.items[0].weakAnchor,true);
  const nonePlaced=await noneGraph.placement(['blorp'],{metal:{seeds:[uuid(1)]}});
  assert.deepEqual(nonePlaced.items,[]);
  assert.deepEqual(nonePlaced.unresolved,['blorp']);
  // Forced routes fail on their own terms, and the item is
  // reported as typed, prefix and all.
  const forced=await phraseGraph.placement(['artist:No Such Thing','genre:No Such Genre'],dirs);
  assert.deepEqual(forced.items,[]);
  assert.deepEqual(forced.unresolved,['artist:No Such Thing','genre:No Such Genre']);
  // A repeated item is placed once and reported as a duplicate.
  const dup=await phraseGraph.placement(['artist:'+uuid(0),'artist:'+uuid(0)],dirs);
  assert.equal(dup.items.length,1);
  assert.deepEqual(dup.duplicates,['artist:'+uuid(0)]);
  console.log('placement fixtures passed');

  // Word fill: the lexicon's descriptors as disclosed blends
  // fill the word class of projections whose snapshot
  // publishes no phrase points (the live condition), scored
  // against the focus and governed as neighbourhood, never
  // as operands. With the fixture grounder every descriptor
  // blends metal/jazz evenly, so all four fixture descriptors
  // share one blend point and one score (~0.7454 against
  // Alpha) and ties break by key. Published points win: on
  // the phrases store, 'blorp' and 'zap' are served by their
  // published points and never appear as blends.
  const fillDirs={metal:{seeds:[uuid(1)],descriptors:['angular','blorp','zap']},jazz:{seeds:[uuid(3)],descriptors:['smooth']}};
  const fillWordsOf=o=>o.projection.filter(p=>p.role==='neighbor'&&p.kind==='word');
  const fillOut=await graph.arithmetic({base:ref(0),ops:[]},fillDirs);
  assert.deepEqual(fillWordsOf(fillOut).map(p=>p.name),['angular','blorp','smooth','zap']);
  assert.ok(fillWordsOf(fillOut).every(p=>p.exploratory===true&&p.anchorSimilarity===1&&p.weakAnchor===false&&p.score>0.7&&p.score<0.8),fillWordsOf(fillOut));
  // The results list is untouched by fill: identical to the
  // same compute over directions carrying no descriptors,
  // whose projection has no fill words at all.
  const bareOut=await graph.arithmetic({base:ref(0),ops:[]},{metal:{seeds:[uuid(1)]},jazz:{seeds:[uuid(3)]}});
  assert.deepEqual(fillOut.results,bareOut.results);
  assert.deepEqual(fillWordsOf(bareOut),[]);
  // An operand word is an input, not fill: 'angular' as a
  // concept operand appears as the concept point only.
  const opOut=await graph.arithmetic({base:ref(0),ops:[
   {sign:1,kind:'concept',target:'angular',relation:'toward',magnitude:0}]},fillDirs);
  assert.ok(opOut.projection.some(p=>p.role==='concept'),'the concept operand is on the graph');
  assert.ok(!fillWordsOf(opOut).some(p=>p.name==='angular'),fillWordsOf(opOut));
  // Published points win on the phrases store: computed fill
  // keeps only the descriptors with no published point.
  const pubFillOut=await phraseGraph.arithmetic({base:ref(0),ops:[]},fillDirs);
  assert.deepEqual(fillWordsOf(pubFillOut).map(p=>p.name),['angular','smooth']);
  console.log('computed word fill fixtures passed');

  // Placement word fill: with no phrases section the word
  // tiers fill from the dictionary instead of staying empty;
  // with one, published words keep their ranks and fill tops
  // up behind them, never duplicating a key. 'blorp' is
  // orthogonal to the placed set and earns no published slot;
  // 'zap' sits on Beta's column at cosine ~0.8944 to Alpha.
  const fillPlaced=await graph.placement(['artist:'+uuid(0)],fillDirs);
  const fillNb=fillPlaced.projection.filter(p=>p.role==='neighbor'&&p.kind==='word');
  assert.deepEqual(fillNb.map(p=>p.name),['angular','blorp','smooth','zap']);
  assert.deepEqual(fillNb.map(p=>p.tier),[0,1,1,1]);
  assert.ok(fillNb.every(p=>p.exploratory===true&&p.anchorSimilarity===1&&p.near===uuid(0)),fillNb);
  assert.equal(fillPlaced.neighbourhood.words,4);
  assert.equal(fillPlaced.neighbourhood.fillWords,4);
  const pubPlaced=await phraseGraph.placement(['artist:'+uuid(0)],fillDirs);
  const pubNb=pubPlaced.projection.filter(p=>p.role==='neighbor'&&p.kind==='word');
  assert.deepEqual(pubNb.map(p=>p.name),['zap','angular','smooth']);
  assert.deepEqual(pubNb.map(p=>p.tier),[0,1,1]);
  assert.equal(pubNb[0].anchors,3);
  assert.equal(pubNb[0].exploratory,undefined);
  assert.ok(pubNb.slice(1).every(p=>p.exploratory===true));
  assert.equal(pubPlaced.neighbourhood.words,3);
  assert.equal(pubPlaced.neighbourhood.fillWords,2);
  console.log('placement word fill fixtures passed');
  // Item 5 instrumentation: the payload carries the phase split
  // (finite rounded milliseconds; the in-memory fixture store
  // makes them ~0 -- they are structural here, not a benchmark),
  // and the typing-time warm-up resolves what it can, swallows
  // what it cannot, and leaves later computes untouched.
  for(const k of ['operands','pool','scoring','finish'])assert.ok(Number.isFinite(out.timing?.[k]),out.timing);
  console.log('arithmetic timing (fixture store):',out.timing);
  await phraseGraph.warmArtists([uuid(0),'Alpha']);
  await phraseGraph.warmArtists(['No Such Artist']);
  const warmed=await phraseGraph.arithmetic({base:ref(0),ops:[]},{});
  assert.ok(warmed.results.length,'compute after warm-up still returns results');
  console.log('contextual dose',closeOut.doseAdjustments[0],distantOut.doseAdjustments[0]);
  console.log('arithmetic sparse evaluator fixtures passed');
})().catch(e => { console.error(e); process.exitCode = 1; });
