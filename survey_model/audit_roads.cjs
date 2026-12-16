// SPDX-License-Identifier: MIT
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=name=>fs.readFileSync(path.join(__dirname,'../web',name));
const {buildRoadNetwork,groundModel,rideClear,blockedRoads}=vm.runInNewContext(
 ['src/nav.js','src/profile.js','src/network.js'].map(f=>read(f).toString()).join('\n')+
 '\n;({buildRoadNetwork,groundModel,rideClear,blockedRoads})',{atob});
const bytes=require('node:zlib').gunzipSync(read('assets/campus.gz'));
const land=groundModel(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
const {ways}=buildRoadNetwork(JSON.parse(read('src/network.json')));
const active=ways.filter(r=>!r.walk&&!r.separate);
const test=raw=>blockedRoads(ways,(x,y)=>rideClear(x,y,land),raw);
const raw=test(true),adjusted=test(false);
const ids=a=>new Set(a.map(o=>o.id));
const report={tested:ids(active).size,raw:ids(raw).size,adjusted:ids(adjusted).size};
console.log(report);
const entry=ways.filter(o=>!o.outside&&[614119176,854849167].includes(o.id));
const profile=Array.from({length:251},(_,d)=>[-127.7,-540.1+d,land.height(-127.7,-540.1+d)]);
const out=path.join(__dirname,'output');
fs.mkdirSync(out,{recursive:true});
const data={report,entry,profile,conflicts:[...ids(adjusted)].map(id=>{
 const r=active.find(o=>o.id===id);
 return {id,name:r.name,kind:r.kind,xy:adjusted.filter(o=>o.id===id).map(o=>o.xy)}
})};
fs.writeFileSync(path.join(out,'road-audit.json'),JSON.stringify(data));
