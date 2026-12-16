// SPDX-License-Identifier: MIT
// Probe the decoded web meshes directly. These are internal vertical checks,
// not a comparison with real-world measurements.
const {terrain}=require('./terrain-check.cjs');
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const {expandCells}=require('../src/decoder.js');
const assert=require('node:assert/strict');
const sites=[
 {name:'Teaching 5',x:731,y:290,box:[714,277,750,307],paint:[[153,153,147]],points:[]},
 {name:'Green Banyan',x:-373,y:-101,box:[-381,-111,-365,-94],paint:[[128,126,124],[203,200,194],[198,195,187]],points:[]},
 {name:'Central library',x:-498,y:-22,box:[-510,-38,-486,-12],paint:[[185,179,172],[203,193,177],[142,135,124]],points:[]}
];
function add(site,x,y){
 site.points.push({x,y,h:terrain.height(x,y),top:-Infinity,floor:-Infinity});
}
for(let i=0;i<22;i++)for(let a=26;a<=56;a+=3){
 const r=22.878+i*.324,ang=a*Math.PI/180;
 add(sites[0],750.92-r*Math.cos(ang),273.604+r*Math.sin(ang));
}
for(const d of [.16,.5,.83])for(let s=-3;s<=3;s+=.5){
 add(sites[1],(d+s)*Math.SQRT1_2-373.08,(s-d)*Math.SQRT1_2-101.17);
}
for(let d=-9;d<=5;d+=.5)for(let s=-1;s<=1;s+=.5){
 add(sites[2],-498-.203*d+.979*s,-22+.979*d+.203*s);
}
const market={name:'Triangle Market',x:-343,y:-80,box:[-349,-86,-333,-73],paint:[[185,167,131],[192,191,181],[215,212,201],[148,151,148]],points:[]};
sites.push(market);
for(let i=-3;i<=6.5;i+=.25)add(market,-343.5+.848*i,-80+.53*i);
const museum={name:'Museum forecourt',x:-943,y:-22,box:[-961,-29,-920,-16],points:[],
 paint:[[151,143,130],[164,155,138],[156,142,126],[114,103,90],[105,98,87]]};
const stair={name:'Museum stairs',x:-925,y:-21,box:[-931,-41,-916,1],points:[],
 paint:[[224,216,200],[217,182,134]]};
sites.push(museum,stair);
// One probe at each of the four original brick colours, including every
// small end cut which has a different length from the main courses.
{
 const raw=zlib.gunzipSync(fs.readFileSync(path.join(__dirname,'../assets/life.bin.gz')));
 const b=expandCells(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));
 const n=new DataView(b).getUint32(0,true),g=JSON.parse(Buffer.from(b,4,n))[0],v=new DataView(b,4+n);
 for(let j=0;j<442;j++){
  const offset=j*36*14;
  const x=(v.getInt16(offset,true)+v.getInt16(offset+28,true))*.5*g[5]+g[2];
  const y=(v.getInt16(offset+2,true)+v.getInt16(offset+30,true))*.5*g[6]+g[3];
  add(museum,x,y);
 }
}
for(let x=-929.9;x< -928.3;x+=.25)for(let y=-26.3;y< -18.5;y+=.65)add(museum,x,y);
for(let s=-15;s<=15;s+=2){
 for(let j=0;j<6;j++)add(stair,-927.89-.07245*s+.235+.468*j,-21.455+s);
 if(Math.abs(s)<5.9)for(let j=0;j<6;j++)add(stair,-923.15-.07245*s+.218+.433*j,-21.11+s);
}
for(const q of terrain.doors){
 const [x,y,dx,dy,width,base,code]=q;
 const door={name:'Entry '+code,x,y,box:[x-12,y-12,x+12,y+12],paint:[[218,213,200],[201,186,167],[143,134,121],[195,183,166]],points:[],door:true};
 sites.push(door);
 for(const d of [0,.45,1])for(const s of [-.4,0,.4])add(door,x+dx*d-dy*s,y+dy*d+dx*s);
 for(let i=0;i<q.count;i++){
  const d=-.915-i*.31;
  for(const s of [-.4,0,.4])add(door,x+dx*d-dy*s,y+dy*d+dx*s);
 }
}
function load(file,id){
 const raw=zlib.gunzipSync(fs.readFileSync(path.join(__dirname,'../assets',file+'.bin.gz')));
 const b=expandCells(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));
 const n=new DataView(b).getUint32(0,true),groups=JSON.parse(Buffer.from(b,4,n));
 const original=groups.map(g=>g.slice());
 let before=['walls','urban','urban_near'].includes(id)?new Uint8Array(b,4+n).slice():null;
 if(id==='urban')before=terrain.stairCaps(before,original);
 const packed=terrain.correct(id,new Uint8Array(b,4+n),groups);
 const data=new DataView(packed.buffer,packed.byteOffset,packed.byteLength);
 const floor=id==='ground',channel=floor?'floor':'top';
 if(before){
  const b=new DataView(before.buffer,before.byteOffset,before.byteLength);
  let at=0,total=0,warped=0,peak=0,uncorrected=0;
  const z=(g,d,p)=>d.getInt16(p+4,true)*g[7]+g[4];
  for(let j=0;j<original.length;j++){
   const g=groups[j],q=original[j];
   const end=at+g[0]*14;
   for(;at<end;at+=42){
    const old=z(q,b,at);
    if(Math.abs(z(q,b,at+14)-old)>.02||Math.abs(z(q,b,at+28)-old)>.02)continue;
    let lo=Infinity,hi=-Infinity,low=Infinity,high=-Infinity;
    for(let i=at;i<at+42;i+=14){
     const lift=z(g,data,i)-z(q,b,i);
     lo=Math.min(lo,lift);hi=Math.max(hi,lift);
     const x=b.getInt16(i,true)*q[5]+q[2],y=b.getInt16(i+2,true)*q[6]+q[3];
     const raw=terrain.rigidShift(x,y);
     low=Math.min(low,raw);high=Math.max(high,raw);
    }
    total++;
    if(high-low>.18)uncorrected++;
    if(hi-lo>.18)warped++;
    peak=Math.max(peak,hi-lo);
   }
  }
  console.log('Flat faces',file,total,'spread over 18cm before',uncorrected,'after',warped,'max m',peak.toFixed(3));
  assert.ok(!warped&&peak<.025,'Facade warp in '+file);
 }
 let p=0;
 for(const g of groups){
  const end=p+g[0]*14;
  for(;p<end;p+=42){
   const x=data.getInt16(p,true)*g[5]+g[2],y=data.getInt16(p+2,true)*g[6]+g[3];
   for(const site of sites){
    if(id==='life'&&site!==museum||id==='built'&&site!==stair)continue;
    if(Math.abs(x-site.x)>55||Math.abs(y-site.y)>55)continue;
    if(!floor&&!site.paint.some(rgb=>rgb.every((v,k)=>packed[p+6+k]===v)))continue;
    const a=data.getInt16(p+14,true)*g[5]+g[2],b=data.getInt16(p+16,true)*g[6]+g[3];
    const c=data.getInt16(p+28,true)*g[5]+g[2],d=data.getInt16(p+30,true)*g[6]+g[3];
    const [l,r,u,t]=[Math.min(x,a,c),Math.max(x,a,c),Math.min(y,b,d),Math.max(y,b,d)];
    if(l>site.box[2]||r<site.box[0]||u>site.box[3]||t<site.box[1])continue;
    const dx=a-x,dy=b-y,ux=c-x,uy=d-y,det=dx*uy-dy*ux;
    if(Math.abs(det)<1e-7)continue;
    for(let pt of site.points){
      if(pt.x<l||pt.x>r||pt.y<u||pt.y>t)continue;
      const m=((pt.x-x)*uy-(pt.y-y)*ux)/det,n=((pt.y-y)*dx-(pt.x-x)*dy)/det;
      if(m< -1e-5||n< -1e-5||m+n>1.00001)continue;
      const z=(data.getInt16(p+4,true)*(1-m-n)+data.getInt16(p+18,true)*m+data.getInt16(p+32,true)*n)*g[7]+g[4];
      // area.bin also includes roofs over entrance stairs and a backdrop
      // at z=-8 m. A long flight may clear the actual ground by >3 m.
      const near=floor ? z<pt.h+3&&!(packed[p+9]===9&&Math.abs(z+8)<.001) : Math.abs(z-pt.h)<1;
      if(near&&z>pt[channel])pt[channel]=z;
    }
   }
  }
 }
}
load('area','ground');load('walls','walls');load('urban','urban');load('urban_near','urban_near');
load('life','life');load('sites','built');
for(const s of sites){
 const pts=s.points.filter(p=>Number.isFinite(p.top)&&Number.isFinite(p.floor));
 const errors=pts.map(p=>Math.abs(p.top-p.h)).sort((a,b)=>a-b);
 const high=pts.filter(p=>p.floor>p.top+.015);
 const max=errors.at(-1);
 if(!s.door||process.argv.includes('review')||process.argv.includes('verbose'))console.log(s.name,'probes',pts.length,'/',s.points.length,'p95 m',errors[Math.floor(.95*pts.length)]?.toFixed(3),'max m',max?.toFixed(3),'terrain above paving',high.length);
 if(!process.argv.includes('review')){
  assert.equal(pts.length,s.points.length,'Missing tread or entrance paving in '+s.name);
  assert.ok(max<(s===market ? .088 : .035)&&!high.length,'Stair or entrance mismatch in '+s.name);
 }
 if(process.argv.includes('verbose'))console.log('worst',pts.sort((a,b)=>Math.abs(b.top-b.h)-Math.abs(a.top-a.h)).slice(0,2),'high',high.slice(0,2),'missing',s.points.filter(p=>!Number.isFinite(p.top)||!Number.isFinite(p.floor)).slice(0,2));
}
const entry=sites.filter(s=>s.door).flatMap(s=>s.points);
console.log('Entrances',terrain.doors.length,'incl. added treads',terrain.doors.reduce((n,q)=>n+q.count,0),
 'probes',entry.filter(p=>Number.isFinite(p.top)&&Number.isFinite(p.floor)).length,'/',entry.length,
 'max m',Math.max(...entry.map(p=>Math.abs(p.top-p.h))).toFixed(3),'terrain above paving',entry.filter(p=>p.floor>p.top+.015).length);
