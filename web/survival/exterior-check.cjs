// SPDX-License-Identifier: MIT
// Recheck the actual web archive, the split between foreground and distant
// surfaces, bounds, material channels and the six-character gold inscription.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const {expandCells}=require('../src/decoder.js');
const read=name=>fs.readFileSync(path.join(__dirname,name));
const inflate=name=>{
 const p=zlib.gunzipSync(read(name));
 return p.buffer.slice(p.byteOffset,p.byteOffset+p.byteLength);
};
const lib=new Function(read('exterior.js')+'\nreturn {loadExterior,replaceExterior,exteriorVisible,meta:()=>campusExterior}')();
function checkContacts(){
 const {terrain}=require('./terrain-check.cjs');
 // Verify each wheel at its actual contact point. Sampling the elevation
 // raster alone would miss the raised strip of asphalt below this vehicle.
 const tyres=[];
 for(const x of [-123.025,-120.755])for(const y of [-516.620,-511.964])
   tyres.push({x,y,road:-Infinity,base:Infinity});
 let body=Infinity;
 for(const [id,file] of [['life','life'],['built','sites']]){
   const bytes=expandCells(inflate('../assets/'+file+'.bin.gz'));
   const len=new DataView(bytes).getUint32(0,true);
   const groups=JSON.parse(Buffer.from(bytes,4,len));
   const src=terrain.correct(id,new Uint8Array(bytes,4+len),groups);
   const packed=lib.replaceExterior(id,src,groups);
   const view=new DataView(packed.buffer,packed.byteOffset,packed.byteLength);
   let pos=0;
   for(const g of groups){
     const at=pos;
     pos+=g[0]*14;
     if(Math.abs(g[8]+121.89)>g[11]+3||Math.abs(g[9]+514.292)>g[11]+5)continue;
     const point=i=>[0,1,2].map(j=>g[j+2]+view.getInt16(i+2*j,true)*g[j+5]);
     if(id==='life'){
       for(let i=at;i<pos;i+=14){
         const [x,y,z]=point(i);
         if(Math.abs(x+121.89)>1.56||Math.abs(y+514.292)>4.45)continue;
         const rgb=packed[i+6]<<16|packed[i+7]<<8|packed[i+8];
         if(rgb===0x242c29)body=Math.min(body,z);
         if(rgb!==0x252422)continue;
         for(const q of tyres)if(Math.abs(q.x-x)<.17&&Math.abs(q.y-y)<.21)q.base=Math.min(q.base,z);
       }
       continue;
     }
     for(let i=at;i<pos;i+=42){
       if(packed[i+9]!==5)continue;
       const [x,y,z]=point(i),[u,v,w]=point(i+14),[a,b,c]=point(i+28);
       const area=(u-x)*(b-y)-(v-y)*(a-x);
       if(Math.abs(area)<1e-7)continue;
       for(const q of tyres){
         const s=((q.x-x)*(b-y)-(q.y-y)*(a-x))/area;
         const t=((q.y-y)*(u-x)-(q.x-x)*(v-y))/area;
         if(s>=-1e-6&&t>=-1e-6&&s+t<=1.000001)q.road=Math.max(q.road,z+s*(w-z)+t*(c-z));
       }
     }
   }
 }
 for(const q of tyres){
   assert(Math.abs(q.base-q.road)<.002,'Tyre clearance outside tolerance');
   assert(Math.abs(q.road-terrain.height(q.x,q.y))<.002,'Road displaced from terrain');
   assert(body-q.road>.25&&body-q.road<.27,'Coach body clearance changed');
 }
 console.log(JSON.stringify({tyres,body}));
}
async function check(file){
 await lib.loadExterior(()=>inflate(file));
 const meta=lib.meta(),counts=new Map();
 let added=0,old=0,covers=0,goldMin=[Infinity,Infinity,Infinity],goldMax=goldMin.map(()=>-Infinity),letterSamples=[];
 for(const [id,name] of [['built','sites'],['fine','details']]){
  const bytes=expandCells(inflate('../assets/'+name+'.bin.gz'));
  const len=new DataView(bytes).getUint32(0,true);
  const groups=JSON.parse(Buffer.from(bytes,4,len));
  const src=new Uint8Array(bytes,4+len);
  const packed=lib.replaceExterior(id,src,groups);
  assert.equal(packed.length,groups.reduce((n,c)=>n+c[0]*14,0));
  const v=new DataView(packed.buffer,packed.byteOffset,packed.byteLength);
  let off=0;
  for(const c of groups){
   assert.equal(c[0]%3,0);
   if(c[12]){
    const sample={exterior:c[12]};
    for(const [eye,pass,quality,near] of [
      [[-127.7,-556.65],0,'精细',true],[[-127.7,-556.65],0,'自动',true],
      [[-127.7,-556.65],1,'精细',false],[[-127.7,-556.65],0,'流畅',false],
      [[-400,-241],0,'精细',false]]){
      assert.equal(lib.exteriorVisible(sample,eye,pass,quality),c[12]===(near?1:-1));
    }
   }
   if(c[12]===-1)old+=c[0]/3;
   if(id==='fine'&&!c[12])for(let j=off;j<off+c[0]*14;j+=42){
     if(packed[j+9]!==42)continue;
     const z=c[4]+c[7]*v.getInt16(j+4,true);
     assert(z>.133&&z<.137,'Cover face intersects road');
     covers++;
   }
   if(c[12]===1){
    added+=c[0]/3;
    for(let k=0,j=off;k<c[0];k++,j+=14){
     const x=c[2]+c[5]*v.getInt16(j,true),y=c[3]+c[6]*v.getInt16(j+2,true),z=c[4]+c[7]*v.getInt16(j+4,true);
     if((x-c[8])**2+(y-c[9])**2+(z-c[10])**2>c[11]**2)throw Error('out of bounds');
     const paint=packed[j+9];
     counts.set(paint,1+(counts.get(paint)||0));
     if(paint===14){
      const p=[x,y,z];
      for(let i=0;i<3;i++){
       goldMin[i]=Math.min(goldMin[i],p[i]);goldMax[i]=Math.max(goldMax[i],p[i]);
      }
      letterSamples.push(x);
     }
    }
   }
   off+=c[0]*14;
  }
 }
 assert.equal(added*3,meta.n);
 assert.equal(covers,344,'Four cast-iron covers');
 assert(old>100000&&old<added);
 assert(meta.parts>=22);
 for(const kind of [12,13,14,15,16,17])assert(counts.has(kind),'missing material '+kind);
 assert(goldMax[0]-goldMin[0]>5.2&&goldMax[0]-goldMin[0]<6.1);
 assert(goldMax[1]<-542.674&&goldMin[1]>-542.85);
 assert(goldMin[2]>8.95&&goldMax[2]<10.25);
 for(let i=0;i<6;i++){
  const center=-134.44-2.5+i;
  assert(letterSamples.some(x=>Math.abs(x-center)<.31),'missing glyph '+i);
 }
 console.log(JSON.stringify({file,source:meta.source,parts:meta.parts,added,old,groups:meta.groups.length,goldFaces:counts.get(14)/3,
    min:goldMin.map(x=>x.toFixed(4)),max:goldMax.map(x=>x.toFixed(4))}));
}
(async()=>{
 await check('exterior.gz');
 if(process.argv.includes('--contacts'))checkContacts();
 if(process.argv.includes('--source'))await check('exterior-source.gz');
})().catch(e=>{console.error(e);process.exitCode=1});
