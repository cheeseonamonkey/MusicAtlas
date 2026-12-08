importScripts(...['relationships.js','grounding.js','graph.js','graph-client.js'].map(p=>p+self.location.search));
// Construct the client at worker start (page open), not at the first
// query: the manifest fetch, the snapshot cache sweep and the background
// warm-up all begin immediately. A failed construction still retries
// lazily on the next message via the ||= below.
let client=graphClient(new URL('api/v1/manifest.json',self.location.href)).catch(e=>{client=undefined;throw e});
const active=new Map();
self.onmessage=async ({data:{id,path,params,cancel}})=>{
 if(cancel!==undefined){const state=active.get(cancel);if(state)state.cancelled=true;return}
 const state={cancelled:false};active.set(id,state);
 try{
  client ||= graphClient(new URL('api/v1/manifest.json',self.location.href)).catch(e=>{client=undefined;throw e});
  const value=await (await client)(path,params,progress=>{
   if(state.cancelled)throw Error('Cancelled');
   self.postMessage({id,progress})
  });
  if(!state.cancelled)self.postMessage({id,value});
 }catch(e){if(!state.cancelled)self.postMessage({id,error:e.message})}
 finally{active.delete(id)}
};
