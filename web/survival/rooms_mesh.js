// SPDX-License-Identifier: MIT
// Node-side bridge for rooms_blend.py. Capture source quads and furniture groups
// before the runtime generator flattens the same faces to its WebGL vertex buffer.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
const names=new Set(('plant windowWall shell chair table openBook screen studyLamp library stack '+
  'lamp meal moon dining medical door seat bedroom sign vent paddedChair pencil bottle shadeStudy '+
  'referenceLibrary diningRoom huashan').split(' '));

let group,groups,faces,triangles;
function component(name,make,args){
  const parent=group;
  group=groups.push(name)-1;
  try{return make(...args)}finally{group=parent}
}
function record(a,b,c,d,color,kind){
  faces.push(group,d?4:3,color,kind,...a,...b,...c,...(d||c));
  triangles+=d?2:1;
}

// Instrument the local build copy only, with no runtime or bundle overhead.
const src=[read('rooms.js'),read('room-design.js'),read('routes.js')].join('\n')
 .replace(/function\s+(\w+)\s*\(/g,(match,name)=>names.has(name)?
   "function "+name+"(...args){return component('"+name+"',__"+name+",args)}function __"+name+"(":match)
 .replace(/(function face\(a,b,c,d,col,kind=0\)\s*\{)/,'$1 record(a,b,c,d,col,kind);');
const {buildSurvivalRoom,survivalSites}=vm.runInNewContext(src+'\n;({buildSurvivalRoom,survivalSites})',{component,record});
const header=[],chunks=[];
for(const {id,name,type} of survivalSites){
  if(id==='lib-q'||id==='market'){
    header.push({id,name,type});
    continue;
  }
  groups=['base'];group=0;faces=[];triangles=0;
  const room=buildSurvivalRoom(type,name);
  assert.equal(triangles*30,room.triangles.length,'Face hook no longer matches '+id);
  assert(groups.includes('shell')&&groups.includes('windowWall'));
  const {labels,spawn,use,exit,width,height,depth,windows}=room;
  header.push({id,name,type,groups,labels,spawn,use,exit,width,height,depth,windows,faces:faces.length/16});
  chunks.push(Buffer.from(Float32Array.from(faces).buffer));
}
const meta=Buffer.from(JSON.stringify(header)),size=Buffer.alloc(4);
size.writeUInt32LE(meta.length);
for(const chunk of [size,meta,...chunks])process.stdout.write(chunk);
