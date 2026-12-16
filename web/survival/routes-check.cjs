// SPDX-License-Identifier: MIT
// Run from the repository with node web/survival/routes-check.cjs
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),zlib=require('node:zlib');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name));
const unpack=name=>{const a=zlib.gunzipSync(read(name));return a.buffer.slice(a.byteOffset,a.byteOffset+a.byteLength)};
const src=['src/nav.js','src/profile.js','src/network.js','survival/routes.js'].map(name=>read(name).toString()).join('\n');
const {groundModel,buildRoadNetwork,blockedRoads,rideClear,buildSurvivalRoads,survivalClear,survivalZone,survivalSites,
  survivalSurface,campusCrossings,buildSurvivalBridges,prepareRoadOpening}=new Function(src+'\nreturn {groundModel,buildRoadNetwork,blockedRoads,rideClear,buildSurvivalRoads,survivalClear,survivalZone,survivalSites,survivalSurface,campusCrossings,buildSurvivalBridges,prepareRoadOpening}')();
const bytes=unpack('assets/campus.gz'),base=groundModel(bytes);
const [width,rows,step,scale,x0,y0]=new Uint16Array(bytes,0,6);
const land=require('./terrain.js').makeTerrain(base,unpack('survival/terrain.gz'));
const data=JSON.parse(read('src/network.json')),before=buildRoadNetwork(data),after=buildSurvivalRoads(data);
const clear=(x,y)=>survivalClear(x,y,land);
const area=require('../src/decoder.js').expandCells(unpack('assets/area.bin.gz'));
const size=new DataView(area).getUint32(0,true);
const packed=new Uint8Array(area,4+size);
assert(prepareRoadOpening(packed,JSON.parse(Buffer.from(area,4,size))),'Teaching 5 opening must match the current mesh');
const blocked=(ways,ok)=>[...new Set(blockedRoads(ways,ok).map(r=>r.id))];
const conflicts=blocked(before.ways,(x,y)=>rideClear(x,y,base)),remaining=blocked(after.ways,clear);
console.log('Vehicle ways (at grade, sampled every 0.25 m or less)',before.ways.filter(r=>!r.walk&&!r.separate).length,
    'conflicts before',conflicts.length,'after',remaining.length,remaining.join(','));
assert.equal(remaining.length,0);
let samples=0;
for(const r of after.ways){
 if(r.walk||r.separate&&r.name!=='紫荆桥')continue;
 for(let i=1;i<r.xy.length;i++){
  const [x,y]=r.xy[i-1],[X,Y]=r.xy[i],n=Math.ceil(Math.hypot(X-x,Y-y)*50);
  assert(n>0);
  for(let j=0;j<=n;j++){
   const a=x+(X-x)*j/n,b=y+(Y-y)*j/n;
   if(!clear(a,b))throw Error('obstruction on '+r.id+' at '+a+', '+b);
   samples++;
  }
 }
}
console.log('2 cm centreline recheck (including purple bridge)',samples,'points');
for(const p of [[-320.5,246],[162.4,328.1],[-577.5,339],[-772.3,-196.3],[-1229.3,344.4]]){
 assert.equal(survivalZone(...p),'water');
 assert(!clear(...p));
}
for(const p of [[-587,335],[-1226,361],[-127.7,-546]]){
 assert.equal(survivalZone(...p),'road');
 assert(clear(...p));
}
assert.equal(survivalZone(-32,-100),'forest');
assert(clear(-127.7,-563.5));
for(const [x,y] of [[-134.23,-522.22],[-132,-522],[-121.89,-514.29],[-135.18,-556.45],[-138.15,-546.45],[-951.47,-28.59]])assert(!clear(x,y),'missing obstacle '+[x,y]);
for(let y=-563.5;y<=-520;y+=.125)assert(clear(-127.7,y),'entrance rider '+y);
for(const x of [-127.7,-141.5])for(let y=-551;y<=-528;y+=.125)assert(clear(x,y),'gate '+x+' '+y);
const mesh=buildSurvivalBridges(land);
assert(mesh.length&&mesh.length%30===0&&mesh.every(Number.isFinite));
for(const b of campusCrossings){
 let last,peak=0,wet=0;
 for(let i=-1;i<=b.n+1;i+=.125){
  const x=b.x+i*b.dx,y=b.y+i*b.dy,h=survivalSurface(x,y,land);
  assert(clear(x,y),'blocked bridge '+b.id);
  if(!land.walkable(x,y))wet++;
  if(last!==undefined)peak=Math.max(peak,Math.abs(h-last)*8);
  last=h;
 }
 console.log(b.id,'restored crossing length',wet/8,'m, peak grade',peak.toFixed(3));
 assert(peak<.08&&wet>0);
 const x=b.x+b.dx*b.n/2,y=b.y+b.dy*b.n/2;
 assert(!clear(x-b.dy*(b.w/2-.15),y+b.dx*(b.w/2-.15)),'rail');
 assert(!clear(x-b.dy*8,y+b.dx*8),'water outside bridge');
}
if(process.argv.includes('--short'))process.exit(0);
// Flood only along axis-aligned edges of the native 0.5 m mask; no jumps across diagonals.
function flood(){
 const dist=new Int32Array(width*rows),queue=new Uint32Array(width*rows);
 const cell=(x,y)=>Math.round(2*(x+x0))+Math.round(2*(y+y0))*width;
 const spawn=cell(-127.7,-563.5);
 let n=1;
 queue[0]=spawn;dist[spawn]=1;
 function visit(i,d){
  if(dist[i]!==0)return;
  const x=(i%width)/2-x0,y=Math.floor(i/width)/2-y0;
  if(!clear(x,y)){dist[i]=-1;return}
  dist[i]=d;queue[n++]=i;
 }
 for(let j=0;j<n;j++){
  const p=queue[j],d=dist[p]+1;
  visit(p+1,d);visit(p-1,d);visit(p+width,d);visit(p-width,d);
 }
 console.log('reachable 0.5 m cells',n);
 for(const p of survivalSites){
  const d=dist[cell(p.x,p.y)];
  console.log(p.name,p.x,p.y,survivalZone(p.x,p.y),d>0?(d-1)/2+' m':'unreachable');
  assert(clear(p.x,p.y)&&d>0,'unreachable '+p.name);
 }
}
flood();
// The planner stores 1 m nodes. Check *between* consecutive nodes as well,
// especially where routes leave a bridge or graze a sloping curb.
if(process.argv.includes('--paths')){
 const getPlanner=new Function(read('survival/planner.js')+'\nreturn walkPlanner');
 const plan=getPlanner()(unpack('survival/paths.gz'),land,survivalClear);
 let routes=0,checks=0;
 for(const p of [...survivalSites,{x:-127.7,y:-563.5,name:'南门'}]){
  for(const q of survivalSites){
   if(p===q)continue;
   const result=plan(p,q);
   assert(result,p.name+' cannot reach '+q.name);
   routes++;
   for(let i=1;i<result.xy.length;i++){
    const [x,y]=result.xy[i-1],[X,Y]=result.xy[i],n=Math.ceil(Math.hypot(X-x,Y-y)*10);
    for(let j=1;j<=n;j++){
     const a=x+(X-x)*j/n,b=y+(Y-y)*j/n;
     if(!clear(a,b))throw Error(p.name+' to '+q.name+' obstruction at '+a+', '+b);
     checks++;
    }
   }
  }
 }
 console.log(routes,'routes including ordered pairs of destinations,',checks,'collision checks at <= 10 cm');
}

