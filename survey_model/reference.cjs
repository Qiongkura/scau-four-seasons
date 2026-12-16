// SPDX-License-Identifier: MIT
// Render the stock viewer from a fixed Blender pose, without the riding UI.
const fs=require('node:fs'), path=require('node:path'), {pathToFileURL}=require('node:url');
const {chromium}=require('./work/node_modules/playwright-core');
const root=path.join(__dirname,'..'), work=path.join(__dirname,'work');
const original=path.join(root,'web/dist/original.html');
const page=fs.readFileSync(fs.existsSync(original)?original:path.join(root,'web/dist/wushan-ride.html'),'utf8');
const start=page.indexOf('<script id="land"'), end=page.indexOf('const $=id=>document.getElementById');
if(start<0 || end<start)throw Error('Expected original offline viewer');
const html='<!doctype html><meta charset=utf-8><style>body{margin:0}canvas{width:100vw;height:100vh;display:block}</style><canvas id="stage"></canvas>'+
 page.slice(start,end)+
 'const $=id=>document.getElementById(id);'+
 (page.slice(start,end).includes('roadSurfaceTile(gl,campusRoads)')?
   'const campusRoads=buildRoadNetwork('+fs.readFileSync(path.join(root,'web/src/network.json'),'utf8')+');campusRoads.enabled=false;':'')+
 'window.start=openWorld($("stage"));</script>';
const file=path.join(work,'stock.html');
fs.writeFileSync(file,html);
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
  const p=await browser.newPage({viewport:{width:1365,height:785},reducedMotion:'reduce'});
  p.on('pageerror',e=>console.error(e.message.slice(0,250)));
  p.on('console',e=>console.log(e.text().slice(0,190)));
  await p.goto(pathToFileURL(file).href);
  for(const mins of (process.argv.length>2?process.argv.slice(2).map(Number):[560])){
   const sun=await p.evaluate(async mins=>{
    const renderer=await window.start;
    const a=.244,b=.064,d=19,eye=[-142.44,-559.55,6.32];
    const dir=[Math.sin(a)*Math.cos(b),Math.cos(a)*Math.cos(b),-Math.sin(b)];
    let view=[...eye.map((x,i)=>x+d*dir[i]),d,a/rad,b/rad];
    renderer.draw(view,0,false,0,mins);
    return solarPosition(0,mins);
   },mins);
   console.log(mins,sun);
   await p.screenshot({path:path.join(__dirname,'output','reference-'+mins+'.png')});
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,500));process.exitCode=1});
