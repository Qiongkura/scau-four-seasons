// SPDX-License-Identifier: MIT
// node web/survival/fleet-seeds-check.cjs [number-of-seeds]
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name));
function inflate(name){
 const b=zlib.gunzipSync(read(name));
 return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
}
const code=['src/nav','src/network','src/profile','survival/routes','survival/streetfit',
 'survival/fleet-view','survival/forecourt','survival/simulation','survival/missions','survival/fleet']
 .map(name=>read(name+'.js')).join('\n');
const api=new Function('rad','clamp','roadSource',code+`
 const campusRoads=buildSurvivalRoads(roadSource);
 return {groundModel,rideSurface,expedition,setupJourney,setupFleet,survivalSites,
         survivalClear,survivalZone,bikeClear,canReachBike,syncBike,dismountSpot};`)
 (Math.PI/180,(x,a,b)=>Math.min(b,Math.max(a,x)),JSON.parse(read('src/network.json')));
const land=require('./terrain.js').makeTerrain(api.groundModel(inflate('assets/campus.gz')),
 inflate('survival/terrain.gz'),api.rideSurface);
function start(state){
 api.setupJourney(state);
 const random=state.random;
 api.setupFleet(state,land);
 assert.equal(state.random,random,'Fleet lottery changed the survival event stream');
 return state;
}
function reload(state){
 const json=JSON.stringify(state);
 const restored=start(JSON.parse(json));
 assert.deepEqual(restored,JSON.parse(json),'Reload changed saved game, rider or fleet');
 return restored;
}
const n=Number(process.argv[2]||256);
assert.ok(Number.isSafeInteger(n)&&n>=100,'Use at least 100 seeds');
// Deterministic sample across the full 32-bit seed space, including the
// zeroed lottery state and both unsigned endpoints.
const seeds=new Set([0,0xffffffff,0x49c95c79]);
let next=0x91a4c7d3;
while(seeds.size<n){
 next=(Math.imul(1664525,next)+1013904223)>>>0;
 seeds.add(next);
}
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const location=b=>b.x+','+b.y;
const layouts=new Set(),gateLayouts=new Set(),sides=new Set(),positions=new Set();
const nearby={};
const sites=api.survivalSites;
assert.equal(new Set(sites.map(o=>o.id)).size,18);
let smallest=Infinity,largest=0,spacing=Infinity,nearest=Infinity,farthest=0,gateMax=0;
for(const seed of seeds){
 try{
   const s=start(api.expedition(seed)),{fleet,outside}=s;
   assert.deepEqual(fleet,start(api.expedition(seed)).fleet,'Same seed changed vehicle allocation');
   assert.equal(new Set(fleet.map(b=>b.id)).size,fleet.length,'Duplicate ID');
   smallest=Math.min(smallest,fleet.length);largest=Math.max(largest,fleet.length);
   const close=fleet.filter(b=>distance(b,outside)<=16);
   nearby[close.length]=(nearby[close.length]||0)+1;
   // Separate the two starter rows from the existing kerbside racks.
   const gate=close.filter(b=>Math.abs(b.x-outside.x)<=2);
   assert.deepEqual(gate.map(b=>b.kind).sort(),['blue','pedal'],'South gate needs one vehicle of each type');
   assert.ok((gate[0].x-outside.x)*(gate[1].x-outside.x)<0,'Both vehicles on one side');
   for(const b of gate){
     const p={x:outside.x,y:b.y};
     assert.ok(b.y>outside.y&&api.canReachBike(p,b,land),'Cannot mount from centre walk');
     for(let y=outside.y;y<=p.y;y+=.2){
       assert.ok(api.survivalClear(p.x,y,land)&&api.bikeClear(s,p.x,y,.44),'Blocked approach at '+y);
     }
     gateMax=Math.max(gateMax,distance(b,outside));
   }
   for(const [i,b] of fleet.entries()){
     assert.ok([b.x,b.y,b.yaw].every(Number.isFinite)&&api.survivalClear(b.x,b.y,land)
       &&api.survivalZone(b.x,b.y)!=='water','Invalid bay '+location(b));
     assert.ok(b.kind==='blue'?b.battery>=65&&b.battery<=100:b.kind==='pedal'&&b.battery===0);
     for(let j=0;j<i;j++){
       const d=distance(b,fleet[j]);
       assert.ok(d>=2.35,'Vehicles too close at '+location(b)+' and '+location(fleet[j]));
       spacing=Math.min(spacing,d);
     }
     positions.add(location(b));
   }
   for(const o of sites){
     const d=Math.min(...fleet.map(b=>distance(o,b)));
     assert.ok(d>=3.5&&d<=60,o.name+' nearest bay '+d+' m');
     nearest=Math.min(nearest,d);farthest=Math.max(farthest,d);
   }
   // Ignore order, battery and gate positions when checking campus diversity.
   layouts.add(fleet.filter(b=>!gate.includes(b)).map(location).sort().join('|'));
   gateLayouts.add(gate.map(b=>b.kind+location(b)).sort().join('|'));
   const bike=gate.find(b=>b.kind==='blue');
   sides.add(Math.sign(bike.x-outside.x));
   // A pristine re-roll could pass an unmodified save. Move the mounted
   // vehicle, change its heading and charge, then also test the parked save.
   s.rider=bike.id;s.vehicle=bike.kind;s.battery=32.5;
   Object.assign(outside,{x:bike.x,y:bike.y-.65,yaw:19});
   api.syncBike(s);
   assert.deepEqual([bike.x,bike.y,bike.battery],[outside.x,outside.y,s.battery]);
   assert.ok(Math.abs(bike.yaw-19*Math.PI/180)<1e-10);
   const loaded=reload(s),spot=api.dismountSpot(loaded,land);
   assert.ok(spot,'Cannot dismount near gate');
   Object.assign(loaded.outside,spot);loaded.vehicle='';loaded.rider=null;
   reload(loaded);
 }catch(e){console.error('Failed expedition seed',seed);throw e}
}
assert.equal(sides.size,2,'Blue vehicle never switched sides');
assert.ok(gateLayouts.size>2&&layouts.size>=n*.9,'Too few distinct vehicle layouts');
console.log(JSON.stringify({seeds:n,vehicles:[smallest,largest],uniqueBays:positions.size,
 gateVehicles:2,gateLayouts:gateLayouts.size,gateMaxM:gateMax,within16mHistogram:nearby,nonGateLayouts:layouts.size,
 minSpacingM:spacing,facilityChecks:n*sites.length,nearestBikeRangeM:[nearest,farthest],
 repeatableSeeds:n,saveReloads:n*2},null,2));
