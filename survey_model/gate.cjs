// SPDX-License-Identifier: MIT
// Retrieve the existing arch inscription, pavement marks and planters from the viewer.
const fs=require('node:fs'),zlib=require('node:zlib'),path=require('node:path');
const {expandCells}=require('../web/src/decoder.js');
const buf=zlib.gunzipSync(fs.readFileSync(path.resolve(__dirname,'../web/assets/sites.bin.gz')));
const b=Buffer.from(expandCells(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength)));
const h=b.readUInt32LE(0)+4,groups=JSON.parse(b.toString('utf8',4,h));
let i=h,ink=[];
for(const c of groups){
 for(let j=0;j<c[0];j+=3,i+=42){
  if(b[i+6]!==255||b[i+7]!==203||b[i+8]!==88)continue;
  const f=[0,14,28].map(d=>[0,1,2].map(k=>+(b.readInt16LE(i+d+k*2)*c[k+5]+c[k+2]).toFixed(5)));
  if(f.every(([x,y,z])=>Math.abs(x+134.44)<4.5&&Math.abs(y+542.3)<.7&&z>8.3&&z<10.6))ink.push(f);
 }
}
console.log(ink.length,ink[0]);
if(!ink.length)throw Error('No gate inscription');
fs.writeFileSync(path.resolve(__dirname,'work/gold.json'),JSON.stringify(ink));
const detail=zlib.gunzipSync(fs.readFileSync(path.resolve(__dirname,'../web/assets/details.bin.gz')));
const d=Buffer.from(expandCells(detail.buffer.slice(detail.byteOffset,detail.byteOffset+detail.byteLength)));
const start=d.readUInt32LE(0)+4;
let trim=[],j=start;
for(const c of JSON.parse(d.toString('utf8',4,start))){
 for(let k=0;k<c[0];k+=3,j+=42){
  const x=d.readInt16LE(j)*c[5]+c[2],y=d.readInt16LE(j+2)*c[6]+c[3];
  if(Math.abs(x+134.44)>17||y< -559||y> -498)continue;
  const f=[0,14,28].map(o=>[0,1,2].map(l=>+(d.readInt16LE(j+o+l*2)*c[l+5]+c[l+2]).toFixed(5)));
  if(!f.every(([a,b,z])=>z>=.04&&z<1.37&&Math.abs(a+134.44)<17.5&&b> -560&&b< -497))continue;
  const color=d.toString('hex',j+6,j+9);
  if(['b69d77','d4caaf','dbccb3'].includes(color))continue;
  trim.push([color,...f]);
 }
}
fs.writeFileSync(path.resolve(__dirname,'work/trim.json'),JSON.stringify(trim));
console.log('street details',trim.length);
