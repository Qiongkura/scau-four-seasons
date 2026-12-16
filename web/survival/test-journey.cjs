// SPDX-License-Identifier: MIT
// Real key events, a real file:// browser session, and save/reload.
const {run}=require('./verify.cjs'),assert=require('node:assert/strict');
run('scau-100',async (p,capture)=>{
 p.setDefaultTimeout(26000);
 const key=k=>p.keyboard.press(k),click=a=>p.locator('#card [data-do="'+a+'"]').first().click();
 const state=()=>p.evaluate(()=>campusGame.state);
 const load=async()=>{await p.reload();await p.evaluate(async()=>{await campusGame.ready});await p.locator('#continue').click()};
 await p.evaluate(async()=>{await campusGame.ready});
 assert.equal(await p.locator('#blueRide,#pedalRide').count(),0);
 assert.match(await p.locator('#edition').innerText(),/校园寻车/);
 await p.locator('#new').click();await capture('play');
 assert.equal(await p.locator('#wheels').isVisible(),false);
 const initial=await state(),[a,b]=initial.fleet;
 assert.equal(a.kind,'blue');assert.equal(b.kind,'pedal');
 assert.ok(initial.fleet.length>=38);
 await key('r');await key('v');
 assert.equal((await state()).vehicle,'');assert.deepEqual((await state()).fleet,initial.fleet);
 await key('j');await capture('tasks');
 await p.locator('#card .questTop button').click();
 await capture('fleet-map');assert.equal(await p.locator('#trip [data-do="travel"]').count(),0);
 await click('pin');await key('t');assert.deepEqual((await state()).outside,initial.outside);
 // Both bikes stand 1 m to the side of the user's straight walk through the gate.
 await p.keyboard.down('w');
 try{await p.waitForSelector('#rideButton:visible')}
 finally{await p.keyboard.up('w')}
 await capture('at-bike');await key('r');
 const start=await state(),id=start.rider;
 assert.ok([a.id,b.id].includes(id));assert.equal(start.vehicle,start.fleet.find(q=>q.id===id).kind);
 assert.equal(start.fleet.length,initial.fleet.length);
 await capture(start.vehicle==='blue'?'ride':'pedal');
 await p.keyboard.down('w');
 try{await p.waitForFunction(()=>campusGame.state.journey.m>=25)}
 finally{await p.keyboard.up('w')}
 await p.keyboard.down('Space');
 await p.waitForTimeout(1300);await capture('ride-25');await p.keyboard.up('Space');
 const first=await state();
 assert.equal(first.meals,2);assert.ok(first.heading==='green');
 await key('v');assert.equal((await state()).rider,id);
 await load();
 const next=await state();assert.equal(next.seed,first.seed);assert.equal(next.rider,id);
 assert.deepEqual(next.journey.done,['ride']);assert.equal(next.meals,2);
 assert.equal(next.fleet.length,first.fleet.length);
 await key('r');await capture('parked');
 const dismounted=await state(),parked=dismounted.fleet.find(q=>q.id===id);
 assert.equal(dismounted.rider,null);
 assert.ok(Math.hypot(parked.x-next.outside.x,parked.y-next.outside.y)<.01);
 for(const v of initial.fleet)if(v.id!==id)assert.deepEqual(dismounted.fleet.find(q=>q.id===v.id),v);
 await p.locator('#rideButton:visible').click();
 assert.equal((await state()).rider,id);await key('r');
 // Position the camera next to the second vehicle to test its first-person model.
 await p.evaluate(v=>Object.assign(campusGame.state.outside,{x:-127.7,y:v.y,yaw:0,pitch:6}),id===a.id?b:a);
 await key('r');const other=await state();assert.notEqual(other.rider,id);assert.notEqual(other.vehicle,'');
 await capture(other.vehicle==='blue'?'ride':'pedal');
 await p.keyboard.down('w');
 try{await p.waitForFunction(v=>campusGame.state.journey.m>v+4,first.journey.m)}
 finally{await p.keyboard.up('w')}
 await p.keyboard.down('Space');await p.waitForTimeout(1200);await p.keyboard.up('Space');
 await p.setViewportSize({width:390,height:844});await capture('mobile-ride');
 const prev=await state();
 assert.ok(prev.fleet[0].battery<initial.fleet[0].battery);
 await p.setViewportSize({width:1366,height:768});
 await key('t');const afterTrip=await state();
 assert.equal(afterTrip.rider,null);
 assert.deepEqual(afterTrip.fleet,prev.fleet);
 await p.waitForSelector('#prompt:visible');await key('f');
 assert.equal((await state()).site,'green');assert.equal((await state()).vehicle,'');
 await p.keyboard.down('w');
 try{await p.waitForFunction(()=>Math.hypot(campusGame.state.inside.x-campusGame.room.use[0],campusGame.state.inside.y-campusGame.room.use[1])<1.72)}
 finally{await p.keyboard.up('w')}
 await key('f');assert.ok((await state()).journey.done.includes('food'));
 await key('j');const job=(await state()).journey.job;
 await p.locator('#card .order button').click();await click('travel');
 await p.waitForSelector('#prompt:visible');await key('f');assert.equal((await state()).site,job.id);
 await key('j');await click('handoff');
 assert.equal((await state()).journey.jobs,1);
 await key('j');assert.equal(await p.locator('[data-do="handoff"]').count(),0);
 await capture('handed-in');
 const here=await state();await load();assert.deepEqual((await state()).fleet,here.fleet);
 // Import an old game without a fleet and verify that the legacy rider stays in place.
 // Stop the indoor renderer before substituting the synthetic outdoor state.
 await key('Escape');assert.equal(await p.evaluate(()=>campusGame.panel),'pause');
 await p.evaluate(()=>{
   const s=campusGame.state;
   delete s.fleet;delete s.rider;s.battery=19;s.vehicle='blue';s.site=null;s.inside=null;
   s.outside={x:-127.7,y:-552,yaw:0,pitch:0};
   dispatchEvent(new Event('pagehide'));
 });
 await load();const migrated=await state();assert.equal(migrated.battery,19);
 assert.equal(migrated.fleet.find(b=>b.id===migrated.rider).y,-552);
 await p.evaluate(()=>campusGame.state.battery=0);
 await p.waitForFunction(()=>!campusGame.state.vehicle);
 const flat=await state();
 assert.equal(flat.rider,null);assert.equal(flat.fleet[0].battery,0);
 assert.equal(flat.fleet.length,migrated.fleet.length);
 await load();assert.deepEqual((await state()).fleet,flat.fleet);
 console.log('Passed',initial.fleet.length,'parked bikes, walk-up only, both rides, migration, parking, battery, pin, travel, reload, quests and daily handoff.');
}).catch(e=>{console.error(e);process.exitCode=1});
