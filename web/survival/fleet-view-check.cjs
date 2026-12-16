// SPDX-License-Identifier: MIT
// node web/survival/fleet-view-check.cjs
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const src=n=>fs.readFileSync(path.join(__dirname,'..',n));
const unzip=n=>{const b=zlib.gunzipSync(src(n));return b.buffer.slice(b.byteOffset,b.byteOffset+b.length)};
const {expandCells}=require('../src/decoder.js'),{makeTerrain}=require('./terrain.js');
const js=['src/nav','src/profile','src/network','survival/routes','survival/pedal','survival/fleet-view','survival/forecourt','survival/environment','survival/streetfit'].map(n=>src(n+'.js')).join('\n');
const {groundModel,rideSurface,fleetSpots,fleetStations,survivalClear,survivalSurface,fleetParkingSlots,fleetRanges,createFleetView,campusEnvironment,streetTree,survivalSites,buildSurvivalRoads,survivalZone}=new Function(js+'\nreturn {groundModel,rideSurface,fleetSpots,fleetStations,survivalClear,survivalSurface,fleetParkingSlots,fleetRanges,createFleetView,campusEnvironment,streetTree,survivalSites,buildSurvivalRoads,survivalZone}')();
const roads=buildSurvivalRoads(JSON.parse(src('src/network.json')));
const terrain=makeTerrain(groundModel(unzip('assets/campus.gz')),unzip('survival/terrain.gz'),rideSurface);
const env=campusEnvironment(),fleet=env.fleet=createFleetView({...terrain});
const candidates=[];
for(const [idx,[x,y,yaw,e,k]] of fleetSpots.entries()){
 const sn=Math.sin(yaw),cs=Math.cos(yaw);
 // The occupancy raster still has a few original bikes burned in. Search for
 // a free bay along the original axle, offsetting sideways only near a wall.
 for(const left of [0,-.95,.95])for(const sign of [1,-1]){
  for(let d=0;d<=6;d+=.5){
   if(!d&&sign===-1)continue;
   const a=+(x+sign*sn*d+cs*left).toFixed(3),b=+(y+sign*cs*d-sn*left).toFixed(3);
   const p={idx,x:a,y:b,yaw,site:fleetStations[k],kind:e?'blue':'pedal',score:d+1.33*Math.abs(left)};
   let ok=true;
   for(const i of [-.86,0,.86])for(const j of [-.32,0,.32]){
    const u=a+i*sn+j*cs,v=b+i*cs-j*sn;
    if(!survivalClear(u,v,terrain)||Math.abs(survivalSurface(u,v,terrain)-survivalSurface(a,b,terrain))>.12)ok=false;
   }
   if(ok)candidates.push(p);
  }
 }
}

// Supplement the original racks near each entrance, using a road shoulder
// and testing it against the same physical meshes before it can be sampled.
for(const [k,o] of survivalSites.entries()){
 for(const r of roads.nearby(o.x,o.y,61)){
  if(r.walk||r.outside||r.separate||r.width<4)continue;
  for(let j=1;j<r.xy.length;j++){
   const [x,y]=r.xy[j-1],[u,v]=r.xy[j],n=Math.hypot(u-x,v-y),sn=(u-x)/n,cs=(v-y)/n;
   for(let t=3;t<n-2.9;t+=3)for(const dir of [-1,1]){
    const a=(r.width/2-.75)*dir;
    const px=+(x+t*sn+a*cs).toFixed(3),py=+(y+t*cs-a*sn).toFixed(3);
    const d=Math.hypot(o.x-px,o.y-py);
    if(d>60||survivalSites.some(s=>Math.hypot(px-s.x,py-s.y)<4)||survivalZone(px,py)!=='road')continue;
    candidates.push({idx:candidates.length+1000,road:k,x:px,y:py,site:'附近 · '+o.name,
        yaw:+Math.atan2(sn*dir,cs*dir).toFixed(5),score:d});
   }
  }
 }
}
const gate=[-556.1,-553.35,-550.6,-547.95].flatMap(y=>[-126.7,-128.7].map((x,j)=>({x,y,yaw:0,kind:j?'blue':'pedal',site:'Gate'})));
const park=[...candidates,...gate];
const samples=new Map(),key=(i,j)=>i*65536+j;
for(const p of park){
 const sn=Math.sin(p.yaw),cs=Math.cos(p.yaw);
 p.trip=[-.52934,0,.51072].map(t=>{
  const x=p.x+t*sn,y=p.y+t*cs,h=survivalSurface(x,y,terrain);
  const data={x,y,h,top:-Infinity,source:null};
  const k=key(Math.floor(x/8),Math.floor(y/8));
  if(!samples.has(k))samples.set(k,[]);
  samples.get(k).push(data);
  return data;
 });
 p.vacant=true;
 for(const i of [-.86,0,.86])for(const j of [-.32,0,.32]){
  const x=p.x+i*sn+j*cs,y=p.y+i*cs-j*sn;
  if(!survivalClear(x,y,terrain)||survivalZone(x,y)==='water'||Math.abs(survivalSurface(x,y,terrain)-p.trip[1].h)>.12)p.vacant=false;
 }
}
// Only consider native blocked cells physically touched by the removed models.
// Check every such point against the surviving meshes and the tree instances.
const blocked=new Map(),cell=(x,y)=>Math.round(x*2)*65536+Math.round(y*2);
for(const [id,[,ranges]] of Object.entries(fleetRanges)){
 const raw=expandCells(unzip('assets/'+id+'.bin.gz')),n=new DataView(raw).getUint32(0,true);
 const g=JSON.parse(Buffer.from(raw,4,n)),view=new DataView(raw,4+n);
 let k=0,end=g[0][0]*14;
 for(const [first,count] of ranges)for(let p=first*42;p<(first+count)*42;p+=14){
  while(p>=end)end+=g[++k][0]*14;
  const q=g[k];
  const x=Math.round((q[2]+view.getInt16(p,true)*q[5])*2)*.5,y=Math.round((q[3]+view.getInt16(p+2,true)*q[6])*2)*.5;
  const id=cell(x,y);
  if(blocked.has(id)||terrain.walkable(x,y))continue;
  const slot={x,y,h:survivalSurface(x,y,terrain),id,blocked:false,top:-Infinity};
  blocked.set(id,slot);
  const key0=key(Math.floor(x/8),Math.floor(y/8));
  if(!samples.has(key0))samples.set(key0,[]);
  samples.get(key0).push(slot);
 }
}
{
 const data=new DataView(unzip('assets/forest.gz'));
 assert.equal(data.byteLength%12,0);
 for(let i=0;i<data.byteLength;i+=12){
  const [x,y]=streetTree(terrain,...terrain.tree(data.getInt16(i,true)/10,data.getInt16(i+2,true)/10,data.getInt16(i+4,true)/100),data.getUint8(i+6)%16);
  const a=Math.round(x*2),b=Math.round(y*2);
  for(let dx=-2;dx<=2;dx++)for(let dy=-2;dy<=2;dy++){
   const p=blocked.get((a+dx)*65536+b+dy);
   if(p&&Math.hypot(x-p.x,y-p.y)<.87)p.blocked=true;
  }
  for(let ix=Math.floor((x-1)/8);ix<=Math.floor((x+1)/8);ix++){
   for(let iy=Math.floor((y-1)/8);iy<=Math.floor((y+1)/8);iy++){
    const row=samples.get(key(ix,iy));
    if(row)for(const pt of row)if((x-pt.x)**2+(y-pt.y)**2<.87**2)pt.tree=true;
   }
  }
 }
}
function distanceToSegment(x,y,ax,ay,bx,by){
 const dx=bx-ax,dy=by-ay;
 const t=Math.min(1,Math.max(0,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1)));
 return (ax+t*dx-x)**2+(ay+t*dy-y)**2;
}

let disabled=0;
for(const [id,file] of Object.entries({ground:'area',built:'sites',fine:'details',urban:'urban',urban_near:'urban_near',walls:'walls',life:'life',streets:'streets'})){
 const raw=expandCells(unzip('assets/'+file+'.bin.gz')),n=new DataView(raw).getUint32(0,true);
 const g=JSON.parse(Buffer.from(raw,4,n)),b=env.geometry(terrain,id,new Uint8Array(raw,4+n),g);
 const view=new DataView(b.buffer,b.byteOffset,b.byteLength);
 if(fleetRanges[id]){
  for(const [i,count] of fleetRanges[id][1]){
   for(let j=i*42,end=(i+count)*42;j<end;j+=14){
    if(view.getUint32(j,true)!==view.getUint32(i*42,true)||view.getUint16(j+4,true)!==view.getUint16(i*42+4,true))throw Error('Residual vehicle geometry '+id+' '+j/42);
   }
   disabled+=count;
  }
 }
 let p=0;
 for(const cell of g){
  const [n,_,x,y,z,u,v,w]=cell;
  for(const end=p+14*n;p<end;p+=42){
   const ax=x+u*view.getInt16(p,true),ay=y+v*view.getInt16(p+2,true),
         bx=x+u*view.getInt16(p+14,true),by=y+v*view.getInt16(p+16,true),
         cx=x+u*view.getInt16(p+28,true),cy=y+v*view.getInt16(p+30,true);
   const den=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
   if(ax===bx&&bx===cx&&ay===by&&by===cy)continue;
   const minX=Math.floor((Math.min(ax,bx,cx)-.43)/8),maxX=Math.floor((Math.max(ax,bx,cx)+.43)/8),
         minY=Math.floor((Math.min(ay,by,cy)-.43)/8),maxY=Math.floor((Math.max(ay,by,cy)+.43)/8);
   for(let i=minX;i<=maxX;i++)for(let j=minY;j<=maxY;j++){
    const row=samples.get(key(i,j));if(!row)continue;
    for(const pt of row){
     {
      if(pt.blocked)continue;
      const A=z+w*view.getInt16(p+4,true),B=z+w*view.getInt16(p+18,true),C=z+w*view.getInt16(p+32,true);
      if(Math.max(A,B,C)>=pt.h+.105&&Math.min(A,B,C)<=pt.h+2.04){
       const r=pt.id!=null?.43*.43:.32*.32;
       if(distanceToSegment(pt.x,pt.y,ax,ay,bx,by)<r||distanceToSegment(pt.x,pt.y,bx,by,cx,cy)<r||
          distanceToSegment(pt.x,pt.y,cx,cy,ax,ay)<r)pt.blocked=true;
      }
      if(Math.abs(den)<1e-8)continue;
     }
     const a=((pt.x-ax)*(cy-ay)-(pt.y-ay)*(cx-ax))/den;
     const d=((bx-ax)*(pt.y-ay)-(by-ay)*(pt.x-ax))/den;
     if(a<-.00001||d<-.00001||a+d>1.00001)continue;
     const h=z+w*((1-a-d)*view.getInt16(p+4,true)+a*view.getInt16(p+18,true)+d*view.getInt16(p+32,true));
     if(h<=pt.top||h-pt.h>2.55)continue;
     if(pt.id!=null&&h>=pt.h+.105)pt.blocked=true;
     pt.top=h;
     pt.source=id+'-'+b[p+9]+'-'+(b[p+6]*65536+b[p+7]*256+b[p+8]).toString(16).padStart(6,'0');
    }
   }
  }
 }
}
assert.equal(disabled,590996);
console.log('Removed',disabled,'static triangles');
const valid=candidates.filter(p=>p.vacant);
const full=new Map();
for(const q of valid){
 const dh=q.trip.map(t=>t.top-t.h);
 const high=Math.max(...dh.map(Math.abs));
 const worst=Math.max(Math.abs(dh[0]-dh[1]),Math.abs(dh[1]-dh[2]));
 if(!Number.isFinite(high)||high>.024||worst>.024||q.trip.some(t=>t.tree||t.blocked))continue;
 q.score+=high*42+worst*15+(q.trip[1].source.startsWith('ground-4-')?3.2:0);
 const prev=full.get(q.idx);
 if(!prev||prev.score>q.score)full.set(q.idx,q);
}
const vacated=[...blocked.values()].filter(p=>!p.blocked&&p.top!=null&&Math.abs(p.top-p.h)<.04).map(p=>p.id).sort((a,b)=>a-b);
const slotsByDoor=[];
for(const [k,o] of survivalSites.entries()){
 const options=[...full.values()].filter(p=>p.road===k).sort((a,b)=>a.score-b.score);
 const chosen=[];
 for(const p of options){
  if(chosen.length<4&&!slotsByDoor.some(t=>Math.hypot(t.x-p.x,t.y-p.y)<3)){
    chosen.push(p);slotsByDoor.push(p);
  }else full.delete(p.idx);
 }
 assert.equal(chosen.length,4,'Incomplete parking options near '+o.name);
 console.log(o.name,chosen.length,'nearby, distance',chosen.map(p=>Math.round(Math.hypot(p.x-o.x,p.y-o.y))).join('/'));
}
const lifts=p=>[p.trip[0],p.trip[2]].map(t=>Math.round((t.top-t.h)*1000));
const doorBays=slotsByDoor.map(p=>[p.road,p.x,p.y,p.yaw,...lifts(p)]);
const bays=[...full.values()].filter(p=>p.road==null).sort((a,b)=>a.idx-b.idx).map(p=>[p.idx,p.x,p.y,...lifts(p)]);
console.log('Safe bays',bays.length,'station +',doorBays.length,'near facilities +',gate.length,'gate;',vacated.length,'clear cells of',blocked.size);
const target=path.join(__dirname,'fleet-view.js');
const data=['// BEGIN fleet-view-check.cjs','const fleetBays=['];
for(let i=0;i<bays.length;i+=5)data.push(' '+JSON.stringify(bays.slice(i,i+5)).slice(1,-1)+',');
const gateHeights=gate.map(p=>[p.x,p.y,...[p.trip[0],p.trip[2]].map(t=>Math.round((t.top-t.h)*1000))]);
data.push('];','const fleetRoadBays=[');
for(let i=0;i<doorBays.length;i+=4)data.push(' '+JSON.stringify(doorBays.slice(i,i+4)).slice(1,-1)+',');
data.push('];','const fleetEntry='+JSON.stringify(gateHeights)+';','const fleetVacated=[');
for(let i=0;i<vacated.length;i+=20)data.push(' '+vacated.slice(i,i+20).join(',')+',');
data.push('];','// END fleet-view-check.cjs');
const original=fs.readFileSync(target,'utf8').replace(/\r\n/g,'\n');
const updated=original.replace(/\/\/ BEGIN fleet-view-check\.cjs[\s\S]*?\/\/ END fleet-view-check\.cjs/,data.join('\n'));
if(process.argv.includes('--write'))fs.writeFileSync(target,updated);
else assert.ok(original===updated,'Recheck bays with node web/survival/fleet-view-check.cjs --write');
if(!process.argv.includes('--write')){
 const slots=fleetParkingSlots();
 assert.equal(slots.length,bays.length+doorBays.length);
 assert(slots.length>=150);
 assert(new Set(slots.map(b=>b.site)).size>=40);
 for(const o of survivalSites){
  const near=slots.filter(p=>p.facility===o.id&&Math.hypot(o.x-p.x,o.y-p.y)<=60);
  assert.equal(near.length,4,o.name);
 }
 const pairs=[...full.values(),...gate];
 let peak=0,peakGate=0,worstTilt=0;
 for(const spot of pairs){
  const {x,y,yaw}=spot,sn=Math.sin(yaw),cs=Math.cos(yaw);
  for(const kind of ['blue','pedal']){
   const mesh=fleet.build([{x,y,yaw,kind}]);
   assert(mesh.length%30===0&&mesh.length>250000&&mesh.length<340000);
   const depths=[Infinity,Infinity];
   for(let i=0;i<mesh.length;i+=10){
    const X=mesh[i]-x,Y=mesh[i+1]-y,f=X*sn+Y*cs;
    const t=f<-.36?0:f>.36?1:-1;
    if(t>=0)depths[t]=Math.min(depths[t],mesh[i+2]-spot.trip[2*t].top);
    if(!Number.isFinite(mesh[i]+mesh[i+1]+mesh[i+2]))throw Error('Invalid position');
    if(Math.abs(Math.hypot(mesh[i+7],mesh[i+8],mesh[i+9])-1)>.001)throw Error('Invalid frame normal');
   }
   const high=Math.max(...depths.map(Math.abs));
   if(spot.idx==null)peakGate=Math.max(peakGate,high);
   else peak=Math.max(peak,high);
   worstTilt=Math.max(worstTilt,Math.abs(depths[0]-depths[1]));
  }
 }
 console.log('Wheel gap vs visible mesh, candidate/gate peak (mm)',(1000*peak).toFixed(2),(1000*peakGate).toFixed(2),'worst front-to-rear residual',(1000*worstTilt).toFixed(2));
 assert(peak<.006&&peakGate<.006&&worstTilt<.006);
 const origin=slots[0],eye=[origin.x,origin.y,survivalSurface(origin.x,origin.y,terrain)+1.59];
 fleet.park([{...origin,id:'bike'}],null);
 assert.equal(fleet.contacts(eye).parkCount,1);
 fleet.park([{...origin,id:'bike'}],'bike');
 assert.equal(fleet.contacts(eye).parkCount,0);
 if(process.argv.includes('--routes')){
  const planner=new Function(src('survival/planner.js')+'\nreturn walkPlanner')();
  const plan=planner(unzip('survival/paths.gz'),terrain,survivalClear);
  const failed=[];
  for(const p of [...slots,...gate]){
   const route=plan({x:-127.7,y:-563.5},p);
   if(!route)failed.push([p.x,p.y,p.site]);
  }
  assert.deepEqual(failed,[]);
  console.log('Reachable from the main gate',slots.length+gate.length);
 }
}
