// SPDX-License-Identifier: MIT
// Make a compact walk graph from the same collision mask as first-person play.
// A connection touches three native 0.5 m cells, including both ends. Diagonals
// must also clear both adjacent corners. Store only the four forward edges.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name));
const unpack=name=>{const a=zlib.gunzipSync(read(name));return a.buffer.slice(a.byteOffset,a.byteOffset+a.byteLength)};
const src=['src/nav.js','src/profile.js','src/network.js','survival/routes.js'].map(name=>read(name).toString()).join('\n');
const {groundModel,buildSurvivalRoads,survivalClear,survivalZone,survivalSites}=new Function(src+'\nreturn {groundModel,buildSurvivalRoads,survivalClear,survivalZone,survivalSites}')();
const bytes=unpack('assets/campus.gz'),base=groundModel(bytes);
const [width,rows,step,scale,x0,y0]=new Uint16Array(bytes,0,6);
const land=require('./terrain.js').makeTerrain(base,unpack('survival/terrain.gz'));
buildSurvivalRoads(JSON.parse(read('src/network.json')));
const w=width/2,h=rows/2,grid=new Uint8Array(w*h),free=new Uint8Array(width*rows);
for(let j=0,k=0;j<rows;j++)for(let i=0;i<width;i++)free[k++]=survivalClear(i/2-x0,j/2-y0,land)?1:0;
const weights={road:16,open:32,forest:48,water:64};
for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
 const i=y*w+x,k=y*2*width+2*x;
 if(!free[k])continue;
 let b=weights[survivalZone(x-x0,y-y0)];
 if(free[k+1]&&free[k+2])b|=1;
 if(free[k+width]&&free[k+2*width])b|=2;
 for(const d of [-1,1]){
   const p=k+width+d;
   if(free[k+d]&&free[k+width]&&free[p]&&free[p+d]&&free[p+width]&&free[p+width+d])b|=d>0?4:8;
 }
 grid[i]=b;
}
const buf=Buffer.concat([Buffer.from(new Uint16Array([w,h,x0,y0]).buffer),Buffer.from(grid)]);
fs.writeFileSync(path.join(__dirname,'paths.gz'),zlib.gzipSync(buf,{level:9}));
console.log(w,h,'nodes mapped');
if(fs.existsSync(path.join(__dirname,'planner.js'))){
 const plan=new Function(read('survival/planner.js')+'\nreturn walkPlanner')()(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength),land,survivalClear);
 const start={x:-127.7,y:-563.5};
 for(const d of survivalSites){
   const route=plan(start,d);
   if(!route)throw Error(d.name+' unreachable');
   for(const [x,y] of route.xy)if(!survivalClear(x,y,land))throw Error('obstruction '+x+','+y);
   console.log(d.name,route.m+' m');
 }
}
