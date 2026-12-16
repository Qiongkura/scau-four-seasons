// SPDX-License-Identifier: MIT
// Test actual post-deformation triangles at tree XY coordinates. Isolated
// roots with no matching visible ground are intentionally left untouched.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const {expandCells}=require('../src/decoder.js');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name));
const unzip=name=>{const b=zlib.gunzipSync(read('assets/'+name));return b.buffer.slice(b.byteOffset,b.byteOffset+b.length)};
function roots(terrain,check=false){
 const raw=new DataView(unzip('forest.gz')),all=[],index=new Map();
 const key=(i,j)=>i*4096+j;
 let moved=0,high=0,deep=0;
 for(let i=0;i<raw.byteLength;i+=12){
  const x=raw.getInt16(i,true),y=raw.getInt16(i+2,true),z=raw.getInt16(i+4,true);
  // A single trunk is inside both the information wing's OSM polygon and
  // its closed wall mesh (slabs 0.47 m and 13.36 m). The nearest open lawn
  // clear of roof and paving lies on the library side of the same courtyard.
  let [u,v,w]=check?terrain.tree(x/10,y/10,z/100):[x/10,y/10,z/100+terrain.delta(x/10,y/10)];
  if(!check&&x===-5100&&y===-230){u=-499;v=-36}
  const item={x,y,z,u,v,w,h:terrain.height(u,v),ground:-Infinity};
  all.push(item);
  const id=key(Math.floor(u/8),Math.floor(v/8));
  if(!index.has(id))index.set(id,[]);
  index.get(id).push(item);
 }
 for(const [id,file] of [['ground','area'],['built','sites'],['streets','streets']]){
  const b=expandCells(unzip(file+'.bin.gz')),n=new DataView(b).getUint32(0,true);
  const groups=JSON.parse(Buffer.from(b,4,n)),out=terrain.correct(id,new Uint8Array(b,4+n),groups);
  const view=new DataView(out.buffer,out.byteOffset,out.byteLength);
  let p=0;
  for(const g of groups){
   const end=p+g[0]*14;
   for(;p<end;p+=42){
    const k=out[p+9];
    if(k!==4&&k!==5&&k!==7&&k!==8&&k!==9&&k!==0)continue;
    if(view.getInt8(p+12)<60)continue;
    const x=view.getInt16(p,true)*g[5]+g[2],y=view.getInt16(p+2,true)*g[6]+g[3];
    const a=view.getInt16(p+14,true)*g[5]+g[2],b=view.getInt16(p+16,true)*g[6]+g[3];
    const c=view.getInt16(p+28,true)*g[5]+g[2],d=view.getInt16(p+30,true)*g[6]+g[3];
    const left=Math.floor(Math.min(x,a,c)/8),right=Math.floor(Math.max(x,a,c)/8);
    const bottom=Math.floor(Math.min(y,b,d)/8),top=Math.floor(Math.max(y,b,d)/8);
    if(right-left>30||top-bottom>30)continue;
    const dx=a-x,dy=b-y,ux=c-x,uy=d-y,det=dx*uy-dy*ux;
    if(Math.abs(det)<1e-7)continue;
    for(let i=left;i<=right;i++)for(let j=bottom;j<=top;j++){
     const list=index.get(key(i,j));if(!list)continue;
     for(const r of list){
      const s=((r.u-x)*uy-(r.v-y)*ux)/det,t=((r.v-y)*dx-(r.u-x)*dy)/det;
      if(s< -1e-6||t< -1e-6||s+t>1.000001)continue;
      const z=(view.getInt16(p+4,true)*(1-s-t)+view.getInt16(p+18,true)*s+view.getInt16(p+32,true)*t)*g[7]+g[4];
      if(Math.abs(z-r.h)<.45)r.ground=Math.max(r.ground,z);
     }
    }
   }
  }
 }
 const table=[0,0];
 for(const a of all){
  if(!Number.isFinite(a.ground))continue;
  const shift=a.u!==a.x/10||a.v!==a.y/10;
  if(shift)moved++;
  const gap=a.w-a.ground;
  if(gap>.025)high++;
  if(gap<-.6)deep++;
  if(!shift&&gap<=.025&&gap>=-.6)continue;
  table.push(a.x,a.y,a.z,Math.round(a.u*10),Math.round(a.v*10),Math.round((a.ground-.14)*1000));
 }
 const matched=all.filter(a=>Number.isFinite(a.ground)).length;
 console.error('Tree roots',all.length,'ground hits',matched,'high',high,'deep',deep,'relocated',moved);
 if(check&&(!moved||high||deep||matched<.97*all.length))throw Error('Tree root check failed');
 const data=Buffer.from(new Int16Array(table).buffer);
 data.writeUInt32LE(data.length,0);
 return data;
}
if(require.main===module)roots(require('./terrain-check.cjs').terrain,true);
module.exports=roots;
