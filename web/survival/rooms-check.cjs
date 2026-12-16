// SPDX-License-Identifier: MIT
// node web/survival/rooms-check.cjs
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
const {buildSurvivalRoom,survivalSites,initRoomAssets,roomModels}=vm.runInNewContext(
  read('rooms.js')+'\n'+read('room-design.js')+'\n'+read('routes.js')+'\n;({buildSurvivalRoom,survivalSites,initRoomAssets,roomModels})',
  {TextDecoder}
);

// Walk a 10 cm grid from the entry. The entire player body is accounted for in clear().
function checkPath(room){
  const {width,depth,spawn,clear,use,exit}=room;
  for(const p of [spawn,use,exit])assert(clear(p[0],p[1]),'Blocked point at '+p);
  // Walk forward with the default camera heading. Leave a margin below the game's 1.88 m prompt.
  const yaw=spawn[2]*Math.PI/180;
  let nearest=Infinity;
  for(let d=0;d<Math.hypot(width,depth);d+=.05){
    const x=spawn[0]+d*Math.sin(yaw),y=spawn[1]+d*Math.cos(yaw);
    if(!clear(x,y))break;
    nearest=Math.min(nearest,Math.hypot(x-use[0],y-use[1]));
  }
  assert(nearest<1.5,'Straight approach blocked before use, margin '+nearest);
  const W=1+Math.round(width*10),H=1+Math.round(depth*10);
  const key=([x,y])=>Math.round(y*10)*W+Math.round((x+width*.5)*10);
  const visited=new Uint8Array(W*H),queue=[key(spawn)];
  visited[queue[0]]=1;
  for(let i=0;i<queue.length;i++){
    for(let offset of [-W,-1,1,W]){
      const k=queue[i]+offset;
      if(!visited[k]&&clear(k%W*.1-width*.5,Math.floor(k/W)*.1)){
        visited[k]=1;
        queue.push(k);
      }
    }
  }
  assert(visited[key(use)],'No path to use');
  assert(visited[key(exit)],'No path to exit');
  if(room.id==='a702'){
    assert(visited[key([1.55,27.4])],'A702 south end is unreachable');
    assert(visited[key([-4.7,4.65])],'A702 entry sign is unreachable');
  }
  for(const route of Object.values(room.routes||{})){
    for(const [x,y] of route)if(y>.3)assert(visited[key([x,y])],'Unreachable Blender waypoint '+[x,y]);
  }
}
for(const {type,name} of [...survivalSites,...['library','dorm','medical','food'].map(type=>({type}))]){
  const room=buildSurvivalRoom(type,name);
  const t=room.triangles;
  assert(t.length>0&&t.length%30===0);
  for(let i=0;i<t.length;i+=10){
    assert(Number.isFinite(t[i]+t[i+1]+t[i+2]));
    for(let j=3;j<=5;j++)assert(t[i+j]>=0&&t[i+j]<=255);
    assert([0,1,2,4,6,12,13,14].includes(t[i+6]));
    assert(Math.abs(Math.hypot(t[i+7],t[i+8],t[i+9])-1)<.0001);
  }
  checkPath(room);
  console.log(name||type,t.length/30,'triangles,',room.labels.length,'labels, path OK');
}

const file=path.join(__dirname,'rooms.gz');
if(fs.existsSync(file)){
  const a=require('node:zlib').gunzipSync(fs.readFileSync(file));
  initRoomAssets(a.buffer.slice(a.byteOffset,a.byteOffset+a.byteLength));
  for(const [id,r] of roomModels){
    assert(r.indices.length%3===0);
    assert.equal(r.draws.reduce((sum,row)=>sum+row[0],0)+r.glass,r.indices.length);
    for(const index of r.indices)assert(index<r.vertices);
    const n=new Int8Array(r.packed.buffer);
    for(let i=0;i<n.length;i+=r.stride||14){
      assert(Math.abs(Math.hypot(n[i+10],n[i+11],n[i+12])-127)<1);
    }
    checkPath(r);
    console.log(id,r.source,r.indices.length/3,'triangles,',r.vertices,'vertices, path OK');
  }
  assert.equal(buildSurvivalRoom('library','启林分馆 · A702 自修室').id,'a702');
  assert.equal(buildSurvivalRoom('library','启林分馆 A704').id,undefined);
  assert.equal(buildSurvivalRoom('food','三角市校园超市').id,'market');
  for(const s of survivalSites){
    const room=buildSurvivalRoom(s.type,s.name);
    checkPath(room);
    if(s.id==='lib-q')assert.equal(room.id,'a702');
    if(s.id==='market')assert.equal(room.id,'market');
  }
  console.log(survivalSites.length,'live interiors: all can walk forward to interaction and return to exit');
}
