// SPDX-License-Identifier: MIT
// Reproduce bridge approaches with a mounted bike in a private test save.
const {run}=require('./verify.cjs'),assert=require('node:assert/strict');
run('scau-100',async(p,capture)=>{
 p.setDefaultTimeout(24000);
 await p.evaluate(async()=>{await campusGame.ready});
 await p.locator('#new').click();
 const save=await p.evaluate(()=>campusGame.state);
 const bike=save.fleet.find(b=>b.kind==='blue');
 const state=()=>p.evaluate(()=>campusGame.state);
 for(const [x,y,yaw,minute,sign,shot] of [
   [257,-486.65,90.7,612,1,'riding-up'],
   [496,-484.65,89.16,15,-1,'riding-night'],
   [496,-484.65,89.16,810,-1,'riding-down']]){
   const s=structuredClone(save);
   s.outside={x,y,yaw,pitch:2};s.vehicle='blue';s.rider=bike.id;s.battery=bike.battery;
   s.time=minute;s.weather='晴';
   Object.assign(s.fleet.find(b=>b.id===bike.id),{x,y,yaw:yaw*Math.PI/180});
   // Use the normal save/restore code path before pressing any movement key.
   await p.evaluate(s=>{Object.assign(campusGame.state,s);dispatchEvent(new Event('pagehide'))},s);
   await p.reload();await p.evaluate(async()=>{await campusGame.ready});await p.locator('#continue').click();
   await p.keyboard.down('w');
   try{
     await p.waitForFunction(x=>campusGame.state.outside.x>x+9,x);
     const current=await state();
     assert.equal(current.rider,bike.id);
     assert.ok(current.battery<bike.battery);
     const stats=await p.locator('#rideStats').innerText();
     console.log(shot,current.outside.x.toFixed(1),stats);
     assert.ok(stats.includes(sign>0?'↗':'↘'));
     await capture(shot);
   }finally{await p.keyboard.up('w')}
   await p.keyboard.down('Space');await p.waitForTimeout(900);await p.keyboard.up('Space');
   await p.keyboard.press('r');
   const end=await state(),parked=end.fleet.find(b=>b.id===bike.id);
   assert.equal(end.rider,null);assert.ok(parked.x>x+9);
   assert.equal(end.fleet.length,save.fleet.length);
 }
}).catch(e=>{console.error(e);process.exitCode=1});
