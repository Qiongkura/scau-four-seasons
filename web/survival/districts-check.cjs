// SPDX-License-Identifier: MIT
// Verify the actual DS01 upload bytes and the new obstacles in old saves.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto'),z=require('node:zlib');
const read=name=>fs.readFileSync(path.join(__dirname,name));
const {terrain}=require('./terrain-check.cjs');
const book=JSON.parse(read('districts.json'));
const raw=Uint8Array.from(z.gunzipSync(read('districts.gz'))).buffer;
const {survivalDistricts}=require('./districts.js');
assert.throws(()=>survivalDistricts(raw.slice(0,-1),book,terrain));
const {packed,groups}=survivalDistricts(raw,book,terrain);
let start=0;
for(const [i,[key,site]] of Object.entries(book.sites).entries()){
  const g=groups[i],end=start+site.triangles*42;
  assert.equal(createHash('sha256').update(packed.subarray(start,end)).digest('hex'),site.sha256,key);
  assert.deepEqual(g.slice(2,5),g.slice(8,11));
  assert.ok(Math.abs(g[4]-terrain.height(g[2],g[3]))<g[11],key);
  start=end;
}
assert.equal(start,packed.length);
assert.equal(start/42,94204);
const source=['../src/nav.js','../src/profile.js','../src/network.js','routes.js','districts.js'].map(read).join('\n');
const {buildSurvivalRoads,survivalClear,recoverLiuyiSave}=new Function(source+
  '\nreturn {buildSurvivalRoads,survivalClear,recoverLiuyiSave}')();
buildSurvivalRoads(JSON.parse(read('../src/network.json')));
const s={outside:{x:-234.2,y:626.657},rider:'A',fleet:[
  {id:'A',x:-234.2,y:626.657,battery:23},
  {id:'B',x:-240.85,y:706.3,battery:85},
  {id:'C',x:-127.7,y:-553.35,battery:100}
]};
for(const b of s.fleet.slice(0,2))assert.ok(!survivalClear(b.x,b.y,terrain));
assert.ok(survivalClear(-241,627,terrain),'track blocked');
recoverLiuyiSave(s,terrain);
for(const b of s.fleet)assert.ok(survivalClear(b.x,b.y,terrain),b.id);
assert.deepEqual(s.fleet[0],{id:'A',...s.outside,battery:23});
assert.deepEqual(s.fleet[2],{id:'C',x:-127.7,y:-553.35,battery:100});
const once=structuredClone(s);
recoverLiuyiSave(s,terrain);
assert.deepEqual(s,once);
console.log('6 district meshes verified, 94204 triangles. Save migration and track access passed.');
