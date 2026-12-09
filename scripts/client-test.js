const assert=require('node:assert/strict');
const {graphClient,warmLinkTier}=require('../web/graph-client.js');
// Warm-up link tiers (the gate the browser harness cannot stub in the
// worker): saveData skips outright, 2g/3g-class links and sub-2 Mbps
// downlink estimates shrink to structures-only, everything else --
// including no exposed signal -- is normal.
assert.equal(warmLinkTier(null),'normal');
assert.equal(warmLinkTier({}),'normal');
assert.equal(warmLinkTier({saveData:true,effectiveType:'4g'}),'skip');
assert.equal(warmLinkTier({effectiveType:'slow-2g'}),'slow');
assert.equal(warmLinkTier({effectiveType:'2g'}),'slow');
assert.equal(warmLinkTier({effectiveType:'3g'}),'slow');
assert.equal(warmLinkTier({effectiveType:'4g',downlink:1.5}),'slow');
assert.equal(warmLinkTier({effectiveType:'4g',downlink:10}),'normal');
assert.equal(warmLinkTier({effectiveType:'4g'}),'normal');
(async()=>{
 const query=await graphClient(new URL(process.argv[2]));
 const stats=await query('/api/stats');
 assert.ok(stats.artist>=773);
 assert.ok((await query('/api/artists',{q:'Tom Morello'})).some(a=>a.name==='Tom Morello'));
 const path=await query('/api/path',{from:'Tom Morello',to:'David Bowie'});
 assert.ok(path.found&&path.degrees<=3);
 const neighborhood=await query('/api/neighbors',{artist:'Tom Morello'});
 assert.ok(neighborhood.total>=1&&neighborhood.steps.every(e=>e.source.startsWith('https://')));
 console.log(stats,'HTTP client passed');
})().catch(e=>{console.error(e);process.exitCode=1});
