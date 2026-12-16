// SPDX-License-Identifier: MIT
// Stdin contains two height grids and the door profiles from terrain.py.
// Send facade shifts and tree corrections to stdout, diagnostics to stderr.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const {makeTerrain}=require('./terrain.js'),{expandCells}=require('../src/decoder.js');
const input=fs.readFileSync(0);
const src=name=>fs.readFileSync(path.join(__dirname,'..',name));
const nav=new Function(src('src/nav.js')+'\n'+src('src/profile.js')+'\nreturn {groundModel,rideSurface}')();
const land=zlib.gunzipSync(src('assets/campus.gz'));
const terrain=makeTerrain(nav.groundModel(land.buffer.slice(land.byteOffset,land.byteOffset+land.length)),
 input.buffer.slice(input.byteOffset,input.byteOffset+input.length),nav.rideSurface);
const files=['walls','urban','urban_near'];
const offsets=[0],meshes=[];
for(const id of files){
 const b=zlib.gunzipSync(fs.readFileSync(path.join(__dirname,'../assets',id+'.bin.gz')));
 const raw=expandCells(b.buffer.slice(b.byteOffset,b.byteOffset+b.length)),n=new DataView(raw).getUint32(0,true);
 const groups=JSON.parse(Buffer.from(raw,4,n));
 let packed=new Uint8Array(raw,4+n);
 if(id==='urban')packed=terrain.stairCaps(packed,groups);
 offsets.push(offsets.at(-1)+packed.length/42);
 meshes.push({groups,packed});
}
const count=offsets.at(-1),parent=new Int32Array(count).fill(-1);
function root(i){
 while(parent[i]>=0){
   const a=parent[i];
   if(parent[a]>=0)parent[i]=parent[a];
   i=a;
 }
 return i;
}
function link(i,j){
 i=root(i);j=root(j);
 if(i===j)return;
 if(parent[i]>parent[j]){const z=i;i=j;j=z}
 parent[i]+=parent[j];parent[j]=i;
}
// Shared XY corners bind the vertically stacked storeys and both near/far
// layers. A point has the same elevation shift whichever side sees it first.
const first=new Map(),values=new Int16Array(count*3);
let t=0;
for(const {groups,packed} of meshes){
 const d=new DataView(packed.buffer,packed.byteOffset,packed.byteLength);
 let p=0;
 for(const g of groups){
  for(let j=0;j<g[0];j++,p+=14,t++){
   const x=d.getInt16(p,true)*g[5]+g[2],y=d.getInt16(p+2,true)*g[6]+g[3];
   values[t]=Math.round(terrain.rigidShift(x,y)*500);
   const f=(t/3)|0;
   const key=Math.round(x*50)*524288+Math.round(y*50);
   const last=first.get(key);
   if(last===undefined)first.set(key,f);
   else link(f,last);
  }
 }
}
console.error('building corners',first.size,'triangles',count);
first.clear();
const low=new Int16Array(count).fill(32767),high=new Int16Array(count).fill(-32767);
const cursor=new Int32Array(count),order=new Int16Array(values.length);
let free=0;
for(let i=0;i<count;i++){
 if(parent[i]<0){
   cursor[i]=free;
   free-=parent[i]*3;
 }
}
for(let i=0;i<count;i++){
 const group=root(i);
 for(let j=0;j<3;j++){
   const a=values[i*3+j];
   low[group]=Math.min(low[group],a);
   high[group]=Math.max(high[group],a);
   order[cursor[group]++]=a;
 }
}
const none=-32768,replacement=new Int16Array(count).fill(none);
let n=0,largest=0;
for(let i=0;i<count;i++)if(parent[i]<0&&high[i]-low[i]>6){
 const part=order.subarray(cursor[i]+3*parent[i],cursor[i]);
 part.sort();
 replacement[i]=part[part.length>>1];
 largest=Math.max(largest,part.length/3);n++;
}
console.error('rigid assemblies',n,'largest',largest);
for(let k=0;k<files.length;k++){
 const size=offsets[k+1]-offsets[k],table=Buffer.allocUnsafe(8+8*size);
 let i=0,head=8;
 while(i<size){
  const v=replacement[root(i+offsets[k])];
  if(v===none){i++;continue}
  let j=i+1;
  while(j<size&&j-i<65535&&replacement[root(j+offsets[k])]===v)j++;
  table.writeUInt32LE(i,head);
  table.writeUInt16LE(j-i,head+4);
  table.writeInt16LE(v,head+6);
  head+=8;i=j;
 }
 table.writeUInt32LE(size,0);
 table.writeUInt32LE(head,4);
 console.error(files[k],(head-8)/8,'runs');
 process.stdout.write(table.subarray(0,head));
}
process.stdout.write(require('./terrain-roots.cjs')(terrain));
