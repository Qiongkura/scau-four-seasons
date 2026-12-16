// SPDX-License-Identifier: MIT
// Run the same offline collision code used by the web client.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict');
const read=file=>fs.readFileSync(path.join(__dirname,file));
const json=file=>JSON.parse(read(file));
const {buildRoadNetwork,groundModel,rideClear,blockedRoads}=vm.runInNewContext(
 ['src/nav.js','src/profile.js','src/network.js'].map(f=>read(f).toString()).join('\n')+
 '\n;({buildRoadNetwork,groundModel,rideClear,blockedRoads})',{atob});
const buf=require('node:zlib').gunzipSync(read('assets/campus.gz'));
const land=groundModel(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength));
const clear=(x,y)=>rideClear(x,y,land);
const {ways,nearest}=buildRoadNetwork(json('src/network.json'));
function conflicts(original){
 const hits=blockedRoads(ways,clear,original);
 const ids=new Set(hits.map(hit=>hit.id));
 const gate=hits.filter(hit=>[614119176,854849167,914308010].includes(hit.id));
 console.log(original?'OSM':'Model',ids.size,'way IDs blocked somewhere,',gate.length,'conflicts on entry roads');
 return gate;
}
assert.ok(ways.length>500);
assert.ok(conflicts(true).length);
assert.equal(conflicts(false).length,0);
for(const r of ways){
 assert.ok(r.xy.length>=2&&r.width>0);
 assert.ok(r.xy.every(p=>p.length===2&&p.every(Number.isFinite)));
}
function testRide([x,y,angle],length,name){
 const a=angle*Math.PI/180;
 for(let i=-.55;i<=length+.55;i+=.05){
  const u=x+Math.sin(a)*i,v=y+Math.cos(a)*i;
  assert.ok(clear(u,v),name+' blocked at '+i);
  if(i>5&&i<length-5)assert.ok(nearest(u,v),name+' off road at '+i);
 }
 assert.equal(nearest(x,y)?.name,name);
 console.log(name,length,'m clear');
}
testRide(json('customize.json').landmarks.find(r=>r.id==='gate').position,250,'岳洲路');
testRide(json('src/roads.json').find(r=>r[0]==='西南门')[2],154,'粤汉路');
