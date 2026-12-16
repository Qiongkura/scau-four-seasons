// SPDX-License-Identifier: MIT
// Persist objectives independently of the selected map pin. Progress can be
// earned in any order. Only successful interactions credit an objective.
function setupJourney(s){
 if(!s.journey){
   const veteran=!!(s.day>1||s.visited.length||s.steps>60);
   s.journey={m:0,gotMeal:s.collected>0,gotMed:false,slept:false,done:[],jobs:0};
   if(!veteran&&s.heading==='green')s.heading=null;
 }
 s.vehicle??='';s.battery??=100;
 if(s.site)s.vehicle='';
 rollJob(s);
}
function rollJob(s){
 const q=s.journey;
 if(q.job?.day===s.day)return;
 const places=survivalSites.filter(o=>o.type==='dorm'||o.type==='library');
 // Separate stream, so a change to the task board never changes loot.
 const k=Math.imul(s.seed^0x85ebca6b,2654435761)>>>0;
 const target=places[(k+7*s.day)%places.length];
 q.job={day:s.day,id:target.id,kind:target.type==='dorm'?'送餐':'送药',done:false};
}
function mainGoals(s){
 const q=s.journey;
 const nearest=(type,preferUnvisited=false)=>survivalSites.filter(o=>(!type||o.type===type)&&
    (!preferUnvisited||!s.visited.includes(o.id))&&s.stores[o.id]!==0).sort((a,b)=>
    Math.hypot(a.x-s.outside.x,a.y-s.outside.y)-Math.hypot(b.x-s.outside.x,b.y-s.outside.y))[0]?.id;
 const a=[
   ['ride','校园初骑','找到一辆车，骑行 25 米',Math.floor(q.m),25,'餐食 +1'],
   ['food','备好口粮','在饭堂或超市搜集食物',+q.gotMeal,1,'电量补满',nearest('food')],
   ['study','第一堂生存课','到图书馆学习技能',+s.skills.some(Boolean),1,'药包 +1',nearest('library')],
   ['sleep','安顿下来','在任一宿舍过夜',+q.slept,1,'体力补满',nearest('dorm')],
   ['med','急救储备','到校医院领取药包',+q.gotMed,1,'生命补满','hospital'],
   ['visit','熟悉五山','走进 8 处不同设施',s.visited.length,8,'餐食 +2',nearest(null,true)],
   ['help','同学互助','完成 3 次每日委托',q.jobs,3,'电量补满',q.job.done?null:q.job.id],
   ['all','校园足迹','探索全部可进入设施',s.visited.length,survivalSites.length,'体力补满',nearest(null,true)]
 ];
 for(const n of [25,50,75,100])a.push(['season'+n,seasons[n/25-1]+'季生存','度过第 '+n+' 天',s.ended==='won'?100:s.day-1,n,n===100?'百日生存':'餐食 +2']);
 return a.map(([id,title,action,value,total,reward,target])=>({id,title,action,value:Math.min(total,value),total,reward,target,done:q.done.includes(id)}));
}
function resolveGoals(s){
 rollJob(s);
 const results=[];
 for(const a of mainGoals(s)){
   if(a.done||a.value<a.total)continue;
   s.journey.done.push(a.id);
   const text=a.title+' · '+grant(s,a.reward);
   results.push(text);note(s,'任务完成　'+text);
 }
 return results;
}
function grant(s,reward){
 if(reward==='电量补满')recharge(s);
 if(reward==='体力补满')s.energy=100;
 if(reward==='生命补满')s.hp=100;
 if(reward.startsWith('餐食')||reward.startsWith('药包')){
   const meal=reward.startsWith('餐食'),key=meal?'meals':'meds',cap=meal?12:8;
   const n=Math.max(0,Math.min(+reward.slice(-1),cap-s[key]));
   if(!n){s.energy=100;return '背包已满，改为回满体力'}
   s[key]+=n;return (meal?'餐食':'药包')+' +'+n;
 }
 return reward;
}
function turnInJob(s){
 rollJob(s);
 const q=s.journey,job=q.job,meal=job.kind==='送餐',key=meal?'meals':'meds';
 if(job.done||s.site!==job.id)return '';
 if(!s[key])return meal?'需要准备 1 份餐食':'需要准备 1 份药包';
 s[key]--;job.done=true;q.jobs++;
 const message='委托完成 · '+grant(s,meal?'药包 +1':'餐食 +2')+'，体力 +15';
 s.energy=clamp(s.energy+15,0,100);note(s,message);
 return message;
}
