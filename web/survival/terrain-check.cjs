// SPDX-License-Identifier: MIT
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const load=name=>fs.readFileSync(path.join(__dirname,'..',name));
const gunzip=name=>{const a=zlib.gunzipSync(load(name));return a.buffer.slice(a.byteOffset,a.byteOffset+a.byteLength)};
const {expandCells}=require('../src/decoder.js');
const {makeTerrain}=require('./terrain.js');
const js=['src/nav.js','src/network.js','src/profile.js','survival/routes.js','survival/forecourt.js','survival/streetfit.js','survival/environment.js']
 .map(name=>load(name).toString()).join('\n');
const {groundModel,buildRoadNetwork,buildSurvivalRoads,campusEnvironment,rideSurface,survivalClear}=vm.runInNewContext(
 js+'\n;({groundModel,buildRoadNetwork,buildSurvivalRoads,campusEnvironment,rideSurface,survivalClear})',{Math,atob});
const env=campusEnvironment();
const land=groundModel(gunzip('assets/campus.gz'));
const terrain=makeTerrain(land,gunzip('survival/terrain.gz'),rideSurface);
const network=process.argv.includes('legacy')?buildRoadNetwork:buildSurvivalRoads;
const roads=network(JSON.parse(load('src/network.json'))).ways;
const samples=[],zijing=[];
for(const r of roads){
 const bridge=r.id===188244779||r.id===853584765;
 if(!bridge&&(r.walk||r.separate))continue;
 for(let i=1;i<r.xy.length;i++){
   const [a,b]=r.xy[i-1],[c,d]=r.xy[i],len=Math.hypot(c-a,d-b);
   if(len<.05)continue;
   const n=Math.ceil(len/.5),ux=(c-a)/len,uy=(d-b)/len;
   for(let j=0;j<=n;j++){
     const x=a+(c-a)*j/n,y=b+(d-b)*j/n;
     (bridge?zijing:samples).push({r,x,y,ux,uy});
   }
 }
}
const per=(a,b)=>(a-b);
function probe(targets){
 const buckets=new Map(),key=(i,j)=>i*4096+j;
 for(const p of targets){
  const k=key(Math.floor(p.x/8),Math.floor(p.y/8));
  if(!buckets.has(k))buckets.set(k,[]);
  p.top=-Infinity;p.h=terrain.height(p.x,p.y);
  buckets.get(k).push(p);
 }
 function add(id,packed,groups){
  const b=new DataView(packed.buffer,packed.byteOffset,packed.byteLength);
  let offset=0;
  for(const g of groups){
   const end=offset+g[0]*14;
   for(;offset<end;offset+=42){
    const f=offset,kind=packed[f+9];
    if(![0,4,5,7,8,9].includes(kind))continue;
    if(id==='streets'&&kind!==5&&kind!==4)continue;
    const x=b.getInt16(f,true)*g[5]+g[2],y=b.getInt16(f+2,true)*g[6]+g[3];
    const u=b.getInt16(f+14,true)*g[5]+g[2],v=b.getInt16(f+16,true)*g[6]+g[3];
    const a=b.getInt16(f+28,true)*g[5]+g[2],c=b.getInt16(f+30,true)*g[6]+g[3];
    const m=u-x,n=v-y,h=a-x,l=c-y,s=m*l-n*h;
    if(Math.abs(s)<1e-7)continue;
    const left=Math.floor(Math.min(x,u,a)/8),bottom=Math.floor(Math.min(y,v,c)/8);
    const right=Math.floor(Math.max(x,u,a)/8),top=Math.floor(Math.max(y,v,c)/8);
    if(right-left>70||top-bottom>70)continue;
    for(let i=left;i<=right;i++)for(let j=bottom;j<=top;j++){
     const list=buckets.get(key(i,j));
     if(!list)continue;
     for(const point of list){
      const dx=point.x-x,dy=point.y-y;
      const p=(dx*l-dy*h)/s,q=(dy*m-dx*n)/s;
      if(p< -1e-7||q< -1e-7||p+q>1.0000001)continue;
      const z=(b.getInt16(f+4,true)*(1-p-q)+b.getInt16(f+18,true)*p+b.getInt16(f+32,true)*q)*g[7]+g[4];
      if(z>point.top&&Math.abs(z-point.h)<1.6){
       point.top=z;point.kind=kind;point.id=id;
      }
     }
    }
   }
  }
 }
 function report(label,filter){
   const pts=targets.filter(filter),found=pts.filter(p=>Number.isFinite(p.top));
   const error=p=>Math.abs(p.top-p.h);
   found.sort((a,b)=>error(a)-error(b));
   console.log(label,'hits',found.length,'/',pts.length,'error m',[.5,.9,.95,.99,.999,1].map(v=>+error(found[Math.floor(v*(found.length-1))]).toFixed(3)));
   if(process.argv.includes('verbose')){
    console.log('outliers',found.slice(-6).map(p=>[p.x,p.y,p.top,p.h,p.id,p.kind,p.r.id]));
    console.log('missing',pts.filter(p=>!Number.isFinite(p.top)).slice(0,3).map(p=>[p.x,p.y,p.r.id]));
   }
   if(process.argv.includes('problems')){
    const issues=new Map();
    for(const p of found)if(error(p)>.072)issues.set(p.r.id,p);
    console.log('Local errors > 72mm',Array.from(issues.values(),p=>[p.r.id,p.id,p.kind,+p.x.toFixed(2),+p.y.toFixed(2),+error(p).toFixed(3)]));
   }
   return {hits:found.length,total:pts.length,p99:error(found[Math.floor(.99*(found.length-1))]),max:error(found.at(-1))};
 }
 return {add,report};
}
function stats(grid){
 let maxSlope=0,maxCurvature=0,worst;
 const grades=[],curves=[];
 for(const item of samples){
  const {x,y,ux,uy}=item;
  const a=grid.height(x-ux,y-uy),b=grid.height(x,y),c=grid.height(x+ux,y+uy);
  const s=Math.abs(c-a)*.5,k=Math.abs(c+a-2*b);
  assert.ok(Number.isFinite(s)&&Number.isFinite(k));
  grades.push(s);curves.push(k);
  if(s>maxSlope){maxSlope=s;worst=item}
  maxCurvature=Math.max(maxCurvature,k);
 }
 function q(v){v.sort(per);return [.5,.95,.99,.999,1].map(p=>+v[Math.floor(p*(v.length-1))].toFixed(5))}
 console.log('samples',samples.length,'slope',q(grades),'curvature',q(curves),'worst',worst.r.id,worst.x,worst.y);
 return {maxSlope,maxCurvature};
}
function checkProfile(ids){
 const z=[];
 for(const id of ids){
  const xy=roads.find(r=>r.id===id).xy.slice();
  if(xy[0][0]>xy.at(-1)[0])xy.reverse();
  for(let i=1;i<xy.length;i++){
   const [x,y]=xy[i-1],[a,b]=xy[i];
   const n=Math.ceil((a-x)*2);
   for(let j=0;j<n;j++)z.push(terrain.height(x+(a-x)*j/n,y+(b-y)*j/n));
  }
 }
 const crest=Math.max(...z),top=z.indexOf(crest),gate=terrain.height(-129.198,-539.973);
 let reverse=0;
 for(let i=1;i<z.length;i++)reverse=Math.max(reverse,(z[i]-z[i-1])*(i>top?1:-1));
 console.log('Zijing profile',ids[1],z.length,'gate to crest',+(crest-gate).toFixed(3),'largest reversal',+reverse.toFixed(5));
 assert.ok(crest-gate>=30&&reverse<.001,'Check corridor grade or crest height');
}
function checkSports(bytes,groups){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const paint=new Set([0xbb5842,0xc6634b,0xaf4937,0x689747,0x73a54d,0x6e9d4b,0xad5943,0x538575,0x934d42]);
 let p=0,checked=0,peak=0,rails=0,lanes=0,painted=0;
 for(const g of groups){
  const end=p+14*g[0];
  for(;p<end;p+=14){
   if(bytes[p+9]!==0)continue;
   const colour=bytes[p+6]*65536+bytes[p+7]*256+bytes[p+8];
   if(colour===0xbb5842||colour===0xece9d9){
     const x=view.getInt16(p,true)*g[5]+g[2],y=view.getInt16(p+2,true)*g[6]+g[3];
     if(x> -340&&x< -236&&y>536&&y<717){
       const z=view.getInt16(p+4,true)*g[7]+g[4],gap=z-terrain.height(x,y);
       if(colour===0xbb5842){
         assert.ok(Math.abs(gap)<.003,'Liuyi track height');lanes++;
       }else if(gap<.5){
         assert.ok(gap>.005&&gap<.055,'Liuyi line height');painted++;
       }
     }
   }
   if(!paint.has(colour)&&colour!==0xb5bbb4)continue;
   const x=view.getInt16(p,true)*g[5]+g[2],y=view.getInt16(p+2,true)*g[6]+g[3],z=view.getInt16(p+4,true)*g[7]+g[4];
   if(colour===0xb5bbb4){
    if(x>310&&x<556&&Math.abs(y+483.92-(x-311)*.0118)<7.1){
      const high=z-terrain.height(x,y);
      if(high>.5){assert.ok(high>.58&&high<1.21,'Zijing parapet height');rails++}
    }
   }else if(x>508&&x<668&&y> -465&&y< -231){
     const h=terrain.height(x,y);
     checked++;peak=Math.max(peak,Math.abs(z-h));
   }
  }
 }
 console.log('Sports surface vertices',checked,'max m',peak.toFixed(3),'bridge rail vertices',rails);
 assert.ok(lanes===1800&&painted>=4100,'Missing Liuyi lanes or markings');
 console.log('Liuyi lane and marking vertices',lanes,painted);
 assert.ok(checked>=2400&&peak<.05&&rails>900,'Track, pitch or bridge guardrails');
}
if(require.main===module){
 checkProfile([852603759,188244779,852603757]);
 checkProfile([853584766,853584765,853584763]);
 console.log('Original');stats(land);
 console.log('New');const current=stats(terrain);
 const side=zijing.flatMap(({x,y,r,ux,uy})=>[-1.9,1.9].map(d=>({x:x-d*uy,y:y+d*ux,r,ux,uy,side:true})));
 const mesh=probe(samples.filter(p=>survivalClear(p.x,p.y,terrain)).concat(zijing,side));
 for(const [id,file] of Object.entries({ground:'area',built:'sites',fine:'details',walls:'walls',urban:'urban',urban_near:'urban_near',life:'life',streets:'streets'})){
   if(process.argv.includes('surface')&&!['ground','built','streets'].includes(id))continue;
   let b=expandCells(gunzip('assets/'+file+'.bin.gz')),h=4+new DataView(b).getUint32(0,true);
   let groups=JSON.parse(Buffer.from(b,4,h-4)),packed=new Uint8Array(b,h);
   const t=Date.now(),n=packed.length/42;
   packed=env.geometry(terrain,id,packed,groups);
   if(id==='ground')checkSports(packed,groups);
   console.log(id,n,packed.length/42,'ms',Date.now()-t);
   assert.equal(groups.reduce((n,g)=>n+g[0],0)*14,packed.length);
   if(['ground','built','streets'].includes(id))mesh.add(id,packed,groups);
   if(process.argv.includes('ground')&&id==='built')break;
 }
 const campus=mesh.report('Road surface',p=>!p.r.separate);
 if(!process.argv.includes('ground'))mesh.report('R69',p=>p.id==='streets');
 const deck=mesh.report('Zijing bridge',p=>p.r.separate&&!p.side);
 const edge=mesh.report('Zijing deck +-1.9 m',p=>p.side);
 const climb=Math.max(...zijing.concat(side).map(({x,y,ux,uy})=>
   Math.abs(terrain.height(x+ux*.5,y+uy*.5)-terrain.height(x-ux*.5,y-uy*.5))));
 console.log('Zijing peak grade',climb.toFixed(4));
 const gate=mesh.report('Yuezhou',p=>p.r.name==='岳洲路'&&p.y< -300);
 assert.ok(current.maxSlope<.12&&current.maxCurvature<.025,'Road profile outside smoothing limits');
 assert.ok(campus.hits/campus.total>.98&&campus.p99<.05,'Roadway coverage or surface error');
 if(!process.argv.includes('ground')&&!process.argv.includes('legacy')){
   assert.equal(campus.hits,samples.length,'One or more vehicle samples are unreachable or have a missing road mesh');
   assert.ok(campus.max<.08,'Road mesh mismatch');
 }
 assert.ok(deck.hits===deck.total&&deck.max<.08,'Zijing deck mismatch');
 assert.ok(edge.hits===edge.total&&edge.max<.105&&climb<.11,'Zijing edge or grade mismatch');
 assert.ok(gate.hits===gate.total&&gate.max<.035,'Southern gate surface mismatch');
}
module.exports={terrain,land,samples,roads,stats};
