// SPDX-License-Identifier: MIT
const fs=require('node:fs'),p=require('node:path'),assert=require('node:assert/strict');
const code=['routes','simulation','fleet'].map(n=>fs.readFileSync(p.join(__dirname,n+'.js'),'utf8')).join('\n');
const {expedition,tick,sleepUntilMorning,collect,consume,learn,survivalSites,seasonOf}=new Function('clamp',code+'\nreturn {expedition,tick,sleepUntilMorning,collect,consume,learn,survivalSites,seasonOf}')((v,a,b)=>Math.max(a,Math.min(b,v)));
const meals=survivalSites.filter(o=>o.type==='food');
const s1=expedition(42);
assert.deepEqual(s1,expedition(42));assert.notDeepEqual(s1.stores,expedition(837452).stores);
tick(s1,72*60,'room');assert.equal(s1.ended,'lost');
const s2=expedition(38);
learn(s2,2);learn(s2,2);assert.equal(s2.skills[2],1);
const s3=expedition(13);
collect(s3,meals[0]);const m=s3.meals;collect(s3,meals[0]);assert.equal(s3.meals,m);
const weather=new Set(),seasons=new Set(),events=new Set();
for(let i=1;i<=100;i++){
 const s=expedition(i*334745);
 for(let d=1;d<=100;d++){
    assert.equal(s.day,d);assert.ok(!s.ended);
    seasons.add(seasonOf(s));events.add(s.condition);weather.add(s.weather);
    if(s.meals<4){
      tick(s,32,'travel',12);
      const best=meals.slice().sort((a,b)=>s.stores[b.id]-s.stores[a.id])[0];collect(s,best);
      tick(s,32,'travel',12);
    }
    if(d<4)learn(s,0);
    if(s.hp<70&&s.meds)consume(s,'heal');
    tick(s,115,'room');
    while(s.food<57&&s.meals)consume(s,'eat');
    sleepUntilMorning(s);
 }
 assert.equal(s.ended,'won');
}
assert.equal(weather.size,5);assert.equal(seasons.size,4);assert.equal(events.size,7);
console.log('100 complete expeditions, 10,000 days. Five weather types, four seasons, seven events, collection, exhaustion, starvation, and study limits passed.');
