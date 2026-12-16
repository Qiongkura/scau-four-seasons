// SPDX-License-Identifier: MIT
// Use the repository's own decoder and tree LOD functions without a WebGL context.
const fs = require('node:fs'), path = require('node:path'), zlib = require('node:zlib');
const {expandCells} = require('../web/src/decoder.js');
const assets = path.join(__dirname,'../web/assets'), out = path.join(__dirname,'work/web');
fs.mkdirSync(out,{recursive:true});
for (const file of fs.readdirSync(assets)) {
  if (!file.endsWith('.bin.gz') || file==='blue.bin.gz') continue;
  const buf=zlib.gunzipSync(fs.readFileSync(path.join(assets,file)));
  const b=Buffer.from(expandCells(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength)));
  const h=b.readUInt32LE(0)+4, cells=JSON.parse(b.toString('utf8',4,h));
  const n=cells.reduce((sum,c)=>sum+c[0],0);
  if (h+n*14!==b.length) throw Error(file);
  console.log(file,n/3);
  fs.writeFileSync(path.join(out,file.slice(0,-3)),b);
}
const src=fs.readFileSync(path.join(__dirname,'../web/src/gl.js'),'utf8');
const section=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b));
const crown=require('node:vm').runInNewContext(
  section('const clamp=', 'const basic=')+
  section('function randStream(', 'function foliageTexture(')+
  section('function crown(', 'async function unpack(')+'\ncrown');
for(const q of [1,4]) fs.writeFileSync(path.join(out,'tree'+q),Buffer.from(crown(q).buffer));
const shoots=zlib.gunzipSync(fs.readFileSync(path.join(assets,'shoots.gz')));
const growTrees=require('node:vm').runInNewContext(
  section('const clamp=', 'const basic=')+
  section('function randStream(', 'function foliageTexture(')+
  fs.readFileSync(path.join(__dirname,'../web/src/sprigs.js'),'utf8')+'\ngrowTrees');
const crowns=growTrees(shoots.buffer.slice(shoots.byteOffset,shoots.byteOffset+shoots.byteLength));
crowns.forEach((arr,i)=>fs.writeFileSync(path.join(out,'tree'+(5+i)),Buffer.from(arr.buffer)));
