// SPDX-License-Identifier: MIT
// Local, offline browser smoke tests. Set PLAYWRIGHT_CORE if not installed in the current project.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),url=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_CORE||'playwright-core');
const out=path.resolve(__dirname,'../dist/checks');
fs.mkdirSync(out,{recursive:true});
async function run(name,fn){
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true});
 try{
   const p=await browser.newPage({viewport:{width:1366,height:768},reducedMotion:'reduce'});
   const errors=[];
   p.on('pageerror',e=>{console.log('ERROR',(e.stack||e.message).slice(0,500));errors.push(e.message)});
   p.on('console',e=>{if(['warning','error'].includes(e.type()))console.log(e.text().slice(0,250))});
   await p.goto(url.pathToFileURL(path.resolve(__dirname,'../dist',name+'.html')).href);
   async function capture(label){
     await p.waitForTimeout(350);
     await p.screenshot({path:path.join(out,label+'.jpg'),quality:90});
   }
   await fn(p,capture);
   assert.equal(errors.length,0);
 }finally{await browser.close()}
}
module.exports={run};
if(require.main===module)run('survey',async(p,capture)=>{
 console.log(await p.evaluate(async()=>{const r=await ready;return Object.keys(r.land)}));
 await capture('gate');
 for(const [name,x,y,h,yaw,pitch,t,w] of [['approach',-127.7,-556.65,1.65,0,0,560,'晴'],['slope',-127.7,-467,1.7,1,-3,660,'晴'],['avenue',-127.7,-422,1.65,1,0,1015,'晴'],['evening',-127.7,-536,1.67,0,0,1260,'阵雨']]){
   console.log(name,await p.evaluate(args=>inspectSite(...args),[x,y,h,yaw,pitch,t,w]));
   await capture(name);
 }
 if(await p.evaluate(()=>typeof buildSurvivalRoom==='function'&&typeof interiorView==='function'))
 for(const type of ['food','library','medical','dorm']){
   console.log(type,await p.evaluate(type=>inspectRoom(type),type));
   await capture(type)
 }
}).catch(e=>{console.error(e);process.exitCode=1});
