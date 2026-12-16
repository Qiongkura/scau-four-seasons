// SPDX-License-Identifier: MIT
// Browser regression using the same keyboard, menus and save data as real play.
const {run}=require('./verify.cjs'),assert=require('node:assert/strict');
run('scau-100',async(p,capture)=>{
 p.setDefaultTimeout(14000);
 const click=action=>p.locator('[data-do="'+action+'"]:visible').first().click();
 const key=k=>p.keyboard.press(k);
 const state=()=>p.evaluate(()=>campusGame.state);
 async function visit(id){
   await key('m');await click('pick-'+id);await click('travel');
   await p.waitForSelector('#prompt:visible');
   if(id==='green')await capture('dining');
   await key('f');assert.equal((await state()).site,id);
   await capture('room-'+id);
   await p.keyboard.down('w');
   try{
     await p.waitForFunction(()=>{
       const a=campusGame.state.inside,[x,y]=campusGame.room.use;
       return Math.hypot(x-a.x,y-a.y)<1.65;
     },null,{timeout:12000});
   }finally{await p.keyboard.up('w')}
   await key('f');
 }
 await p.evaluate(async()=>{await campusGame.ready});
 await capture('title');
 await click('new');
 await capture('play');
 await p.keyboard.down('w');
 await p.waitForFunction(()=>campusGame.state.outside.y>-552);
 await p.keyboard.up('w');
 await click('map');await capture('map');await key('Escape');
 await visit('green');assert.ok((await state()).meals>=2);
 await key('1');assert.ok((await state()).food>97);
 await visit('hospital');assert.ok((await state()).meds>=2);
 await visit('library');await click('study-0');assert.equal((await state()).skills[0],1);
 await visit('black');await click('sleep');assert.equal((await state()).day,2);
 await key('b');await capture('bag');await key('Escape');
 console.log('Passed outdoor movement, map, four interior goals, collection, healing supplies, skills and overnight stay.');
 const prev=await state();
 await p.reload();await p.evaluate(async()=>{await campusGame.ready});await click('continue');
 const loaded=await state();assert.equal(loaded.day,2);assert.equal(loaded.site,'black');assert.equal(loaded.seed,prev.seed);
 await click('leave');await p.evaluate(()=>{const s=campusGame.state;s.time=1250;s.weatherTime=1441;s.weather='暴雨';s.torch=true;
   Object.assign(s.outside,{x:-127.7,y:-556.65,yaw:0,pitch:-5})});
 await key('l');await key('l');await capture('night');
 await p.setViewportSize({width:390,height:844});
 await capture('mobile');await key('m');await capture('mobile-map');await key('Escape');
 await p.evaluate(()=>{const s=campusGame.state;s.day=100;s.time=1439.97;s.energy=56;s.food=54});
 await p.waitForFunction(()=>campusGame.panel==='end');assert.equal((await state()).ended,'won');
 await click('restart');assert.equal((await state()).day,1);assert.notEqual((await state()).seed,prev.seed);
 await p.evaluate(()=>{const s=campusGame.state;s.hp=.001;s.food=0});
 await p.waitForFunction(()=>campusGame.panel==='end');assert.equal((await state()).ended,'lost');
 console.log('Passed saved game, portrait layout, win / restart / loss.');
}).catch(e=>{console.error(e);process.exitCode=1})
