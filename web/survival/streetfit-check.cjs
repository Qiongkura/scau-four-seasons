// SPDX-License-Identifier: MIT
// Run with node web/survival/streetfit-check.cjs after terrain-check.cjs.
const {terrain,roads}=require('./terrain-check.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),zlib=require('node:zlib');
const {expandCells}=require('../src/decoder.js');
const read=file=>fs.readFileSync(__dirname+'/'+file);
const lib=['../src/profile.js','routes.js','forecourt.js','streetfit.js'].map(file=>read(file).toString()).join('\n');
const {streetFit,streetDashes,streetInk,streetTree,streetTreeRows,streetMaterials,fitWestLamp,survivalSurface,survivalClear}=
 new Function(lib+'\nreturn {streetFit,streetDashes,streetInk,streetTree,streetTreeRows,streetMaterials,fitWestLamp,survivalSurface,survivalClear}')();
const report={};
function model(id){
 const a=zlib.gunzipSync(read('../assets/'+id+'.bin.gz'));
 const b=expandCells(a.buffer.slice(a.byteOffset,a.byteOffset+a.byteLength));
 const n=new DataView(b).getUint32(0,true);
 const groups=JSON.parse(Buffer.from(b,4,n));
 const packed=terrain.correct(id,new Uint8Array(b,4+n),groups);
 if(id==='urban_near')fitWestLamp(terrain,packed,groups);
 const result=streetFit(terrain,id,packed,groups,report);
 const buf=Buffer.from(result.buffer,result.byteOffset,result.byteLength);
 const pt=(g,i,source=buf)=>[0,1,2].map(j=>g[2+j]+g[5+j]*source.readInt16LE(i+j*2));
 function scan(colors,fn){
   let off=0;
   for(const g of groups){
     const end=off+g[0]*14;
     for(;off<end;off+=42){
       const col=buf.readUIntBE(off+6,3);
       if(colors.includes(col))fn(g,off,col,[0,14,28].map(j=>pt(g,off+j)));
     }
   }
   assert.equal(off,result.byteLength);
 }
 return {pt,scan};
}
const near=model('urban_near');
let original=0,bridge=0;
near.scan([0xe2dfa9],(g,i,c,[[x,y],[u,v],[s,t]])=>{
 original++;
 if(u===x&&v===y&&s===x&&t===y)return;
 assert.ok(x>310&&x<560&&y> -503&&y< -462,'Unfitted at-grade paint');
 bridge++;
});
const signatures=new Set(streetDashes.map(q=>[0,2,4].map(i=>q.slice(i,i+2)
 .map(n=>n.toFixed(3)).join(',')).sort().join(';')));
assert.equal(signatures.size,streetDashes.length,'Duplicate face at mm precision');
assert.equal(streetDashes.length,original-bridge-4);
assert.equal(bridge,45);
let arrows=0;
for(const r of roads.filter(r=>[614119176,854849167].includes(r.id))){
 for(let i=1;i<r.xy.length;i++){
   const [a,b]=r.xy[i-1],[u,v]=r.xy[i];
   if((-506-b)*(-506-v)>=0)continue;
   arrows++;
   const x=a+(u-a)*(-506-b)/(v-b);
   assert.ok(!streetDashes.some(q=>[0,2,4].some(j=>Math.abs(q[j]-x)<.72&&Math.abs(q[j+1]+506)<1.85)),'Gate arrow clash');
 }
}
assert.equal(arrows,2);
for(const [x,y] of [[-128,-467],[-395,-100],[-363,-83]]){
 let n=0;
 const ctx={save(){},restore(){},beginPath(){},moveTo(){n++},lineTo(){},closePath(){},fill(){}};
 streetInk(ctx,x,y,256);
 assert.ok(n>0);
 assert.equal(ctx.fillStyle,'#00f');
 assert.equal(ctx.globalCompositeOperation,'lighter');
}
const gl=streetMaterials(read('../src/gl.js').toString());
for(const key of ['laneInk=0.;','vec3 road=textureLod','1.25)).rgb;','laneInk=k==5?','laneInk*.95','bool apron='])
 assert.ok(gl.includes(key),'Street material hook missing '+key);
console.log({original,projected:streetDashes.length,bridge,arrows});
assert.equal(report.lamps.length,1408);
let err=0;
for(const p of report.lamps){
 const target=terrain.height(p.x,p.y)-.145;
 for(const [part,lo,hi] of [[p.points,0,5.98],[p.head,5.971,6.101],[p.panel,5.921,5.997]]){
   assert.equal(part.length,36);
   const zs=part.map(([g,i])=>near.pt(g,i)[2]-target);
   err=Math.max(err,Math.abs(Math.min(...zs)-lo),Math.abs(Math.max(...zs)-hi));
 }
}
console.log({lamps:report.lamps.length,maxLampErrorM:err});
assert.ok(err<.001);
const forest=zlib.gunzipSync(read('../assets/forest.gz'));
let moved=0;
for(let i=0;i<forest.length;i+=12){
 const [x,y,z]=terrain.tree(forest.readInt16LE(i)/10,forest.readInt16LE(i+2)/10,forest.readInt16LE(i+4)/100);
 const [u,v,h]=streetTree(terrain,x,y,z,forest[i+6]%16);
 if(u!==x||v!==y){
   moved++;
   assert.equal(h,terrain.height(u,v)-.14);
   assert.equal(survivalClear(u,v,terrain),false);
 }
 if(u> -386.7&&u< -354.4&&v> -117.1&&v< -64){
   const a=(u-v+271.91)*Math.SQRT1_2,b=(u+v+474.25)*Math.SQRT1_2;
   const walk=Math.abs(b)<3.64&&v< -85.6;
   const red=u> -381.5&&v< -87.35&&a> -16.91&&b> -15&&b<9.12;
   const market=u> -360.98&&v> -76.8&&u< -354.65;
   assert.ok(!(market||((red||walk)&&a<7.25)),'Tree in paving '+[u,v]);
 }
}
console.log({moved});
assert.equal(moved,streetTreeRows.length);
const big=model('urban');
let panels=0;
big.scan([0x54504b,0xb18474,0xaaa49b,0xc6c3bb],(g,i,c,[[x,y,z],[u,v,w],[s,t,r]])=>{
 if(x> -396&&x< -357&&y> -117&&y< -78&&x===u&&x===s&&y===v&&y===t&&z===r&&z===w)panels++;
});
console.log({panels});
assert.equal(panels,52);
const tri=[];
big.scan([0x352e26,0x4e3933,0x949794],(g,i,c,points)=>{
 const [x,y]=points[0];
 if(x> -364&&x< -323&&y> -71&&y< -26)tri.push({c,points});
});
function sample(u,v,col){
 const x=(u-.0254*v)/1.00064516-354.67,y=(v+.0254*u)/1.00064516-66.72;
 let h=-Infinity;
 for(const {c,points} of tri){
   if(c!==col)continue;
   const [[a,b,z],[d,e,f],[i,j,k]]=points;
   const det=(d-a)*(j-b)-(i-a)*(e-b);
   if(Math.abs(det)<1e-8)continue;
   const s=((x-a)*(j-b)-(i-a)*(y-b))/det,t=((d-a)*(y-b)-(x-a)*(e-b))/det;
   if(s>=0&&t>=0&&s+t<=1)h=Math.max(h,z+s*(f-z)+t*(k-z));
 }
 const camera=survivalSurface(x,y,terrain);
 return {x,y,h,camera,err:Math.abs(camera-h),clear:survivalClear(x,y,terrain)};
}
const treads=Array.from({length:14},(_,j)=>sample(5.1,-1.304+(j+.5)*.3255,0x352e26));
const ramps=[-3.1,11.15].flatMap(u=>Array.from({length:18},(_,i)=>sample(u,u<0?-2.6+i*.32:-1.76+i*.27,0x4e3933)));
const top=sample(2.66,5.4,0x949794);
const largest=a=>a.reduce((x,y)=>x.err>y.err?x:y);
console.log({treads:largest(treads),ramps:largest(ramps),top});
assert.ok(treads.every(p=>p.clear&&p.err<.008));
assert.ok(ramps.every(p=>p.clear&&p.err<.005));
assert.ok(top.clear&&top.err<.005);
