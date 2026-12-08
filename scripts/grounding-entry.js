// Open vocabulary: a learned text point, followed by a soft projection onto
// measured artist-area centroids. Suggestions are not consulted.
const {Tokenizer}=require('@huggingface/tokenizers');
const dot=(a,b)=>a.reduce((sum,x,i)=>sum+x*b[i],0);
function unit(v){
 const norm=Math.sqrt(dot(v,v));
 return norm?Float32Array.from(v,x=>x/norm):null;
}
function createGrounder(load){
 let model,anchors,key;
 async function encoder(){
  model??=Promise.resolve().then(load).then(({metadata,weights})=>{
   const {tokenizer,config,rows,dim}=metadata;
   const bytes=rows*dim;
   if(weights.byteLength!==bytes+4*rows||bytes%4)throw Error('Invalid grounding model');
   const table=new Int8Array(weights,0,bytes),scales=new DataView(weights,bytes);
   const t=new Tokenizer(tokenizer,config),unk=tokenizer.model.vocab[tokenizer.model.unk_token];
   return text=>{
    const ids=t.encode(text,{add_special_tokens:false}).ids.filter(id=>id!==unk);
    const v=new Float32Array(dim);
    for(const id of ids){
     if(id<0||id>=rows)throw Error('Invalid grounding token');
     const scale=scales.getFloat32(id*4,true);
     for(let j=0;j<dim;j++)v[j]+=table[id*dim+j]*scale;
    }
    return unit(v);
   };
  }).catch(error=>{model=null;throw error});
  return model;
 }
 return async function ground(text,directions){
  const encode=await encoder(),v=encode(text);
  if(!v)throw Error('No semantic evidence for: '+text);
  const nextKey=JSON.stringify(directions);
  if(key!==nextKey){
   anchors=Object.entries(directions).filter(([,d])=>d.seeds?.length).map(([name,d])=>({
    name,points:[...new Set([name,...(d.aliases||[]),...(d.descriptors||[])])].map(encode).filter(Boolean)
   }));
   key=nextKey;
  }
  const ranked=anchors.filter(a=>a.points.length).map(a=>({name:a.name,similarity:Math.max(...a.points.map(p=>dot(v,p)))}))
   .sort((a,b)=>b.similarity-a.similarity||a.name.localeCompare(b.name)).slice(0,5);
  if(!ranked.length)throw Error('No musical anchors available for: '+text);
  const max=ranked[0].similarity;
  // A deliberately provisional projection, not a calibrated posterior.
  const mass=ranked.map(a=>Math.exp(8*(a.similarity-max)));
  const total=mass.reduce((a,b)=>a+b,0);
  return {surface:text,embedding:Array.from(v),similarity:max,areas:ranked.map((a,i)=>({...a,weight:mass[i]/total})),method:'potion-base-2m/soft-area-projection'};
 };
}
module.exports={createGrounder};
