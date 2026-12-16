// SPDX-License-Identifier: MIT
// State is plain JSON. All gameplay randomness comes from the saved expedition seed.
const techniques=[
 ['野外营养','每级减少 12% 的饱腹消耗'],
 ['体能训练','每级减少 15% 的行走与奔跑消耗'],
 ['急救基础','每级使药包多恢复 10 点生命']
];
const seasons=['春','夏','秋','冬'];
const seasonOf=s=>Math.min(3,Math.floor((s.day-1)/25));
const dateTime=m=>[Math.floor(m/60)%24,Math.floor(m)%60].map(x=>('0'+x).slice(-2)).join(':');
function drawRandom(s,n){
 let x=s.random;
 x^=x<<13;x^=x>>>17;x^=x<<5;
 s.random=x>>>0;
 return Math.floor(s.random/4294967296*n);
}
function note(s,line){
 s.log.unshift('第 '+Math.min(s.day,100)+' 天　'+dateTime(s.time)+'　'+line);s.log.length=Math.min(12,s.log.length);
}
function daily(s){
 const forecast=[['晴','阵雨','阴','雾','晴'],['暴雨','晴','阵雨','晴','阴'],['晴','晴','阴','阵雨','雾'],['阴','晴','雾','晴','阴']];
 const weather=forecast[seasonOf(s)];
 s.weather=weather[drawRandom(s,weather.length)];
 if(s.day===1)s.weather='晴';
 s.weatherTime=780+drawRandom(s,250);
 s.stores={};
 for(const o of survivalSites){
   if(o.type==='food')s.stores[o.id]=1+drawRandom(s,3);
   if(o.type==='medical')s.stores[o.id]=1+drawRandom(s,2);
 }
 const dining=survivalSites.filter(x=>x.type==='food');
 const bonus=dining[drawRandom(s,dining.length)];
 s.stores[bonus.id]+=2;
 s.headline=bonus.name+' 今天有额外餐食';
 const what=s.day===1?6:drawRandom(s,7);
 s.condition=what;
 if(what===0){s.meals++;s.headline='遇见送餐志愿者，餐食 +1'}
 if(what===1){s.meds++;s.headline='义诊日，领到 1 份药包'}
 if(what===2){s.headline='闷热天气，今日体力消耗增加'}
 if(what===3){s.headline='新书到馆，今天学习时间减半'}
 if(what===4){s.headline='饭堂检修，'+bonus.name+' 暂停供应';s.stores[bonus.id]=0}
 if(what===5){s.headline='夜里蚊虫多，生命 −6';s.hp=Math.max(1,s.hp-6)}
 if(s.day===1){s.headline=bonus.name+' 今天有额外餐食，南门两侧有车可骑';s.condition=6}
 note(s,s.headline);
}
function expedition(seed){
 const s={version:1,day:1,time:510,seed,random:seed||7,hp:100,food:78,energy:94,meals:1,meds:1,
   skills:[0,0,0],studied:0,log:[],heading:null,visited:[],collected:0,steps:0,ended:'',
   outside:{x:-127.7,y:-563.5,yaw:0,pitch:-4},inside:null,site:null,torch:false};
 daily(s);return s;
}
function tick(s,minutes,mode='walk',effort=0){
 if(s.ended)return;
 const sleep=mode==='sleep',indoors=mode==='room';
 const rate=(1-s.skills[0]*.12)*(sleep?.87:1);
 const fatigue=(1-s.skills[1]*.15)*(s.condition===2?1.23:1);
 let remaining=minutes;
 while(remaining>1e-7){
   const dt=Math.min(1440-s.time,remaining),hours=dt/60;
   const hunger=(hours*2.48+effort*dt/minutes*.12)*rate;
   const load=effort*dt/minutes*fatigue;
   const hungry=Math.max(0,hunger-s.food)/Math.max(.00001,hunger);
   s.food=Math.max(0,s.food-hunger);
   s.energy=clamp(s.energy+(sleep?hours*5.6:-(indoors?.8:1.48)*hours)-load,0,100);
   s.hp=clamp(s.hp+hours*((sleep&&s.food>12?.76:0)-hungry*5-(s.energy<=0?3:0)
       -(!sleep&&!indoors&&s.weather==='暴雨'?1.9:0)),0,100);
   s.time+=dt;remaining-=dt;
   if(s.hp<=0){s.ended='lost';return}
   if(s.time>=1440){
     if(s.day===100){s.ended='won';s.time=1439;return}
     s.day++;s.time=0;daily(s);
   }
   if(s.time>=s.weatherTime){
     s.weather=['晴','阴','阵雨','暴雨','雾'][drawRandom(s,5)];s.weatherTime=1441;
     note(s,'天气变化 · '+s.weather);
   }
 }
}
function consume(s,kind){
 const meal=kind==='eat',key=meal?'meals':'meds';
 if(!s[key])return meal?'没有餐食了，可以去饭堂补给':'药包用完了，可以去校医院补给';
 if((meal?s.food:s.hp)>99)return meal?'已经吃饱了':'生命值已满';
 s[key]--;
 if(meal){s.food=Math.min(100,s.food+48);s.energy=Math.min(100,s.energy+8)}
 else s.hp=Math.min(100,s.hp+36+10*s.skills[2]);
 return meal?'吃了一份餐食，恢复饱腹与体力':'使用了一份药包';
}
function collect(s,site){
 const n=s.stores[site.id];
 if(!n)return '今天已无库存，次日零点补货';
 const food=site.type==='food',key=food?'meals':'meds';
 const take=Math.min(n,(food?12:8)-s[key]);
 if(take<=0)return '背包里这类物品已经装满';
 s.stores[site.id]-=take;s[key]+=take;
 if(food)s.collected+=take;
 if(s.journey)s.journey[food?'gotMeal':'gotMed']=true;
 const text=site.name+' · '+(food?'餐食':'药包')+' +'+take;
 note(s,text);tick(s,18,'room');return text;
}
function learn(s,i){
 if(s.studied===s.day)return '今天已经学习过了';
 if(s.skills[i]===3)return '这项技能已满级';
 s.studied=s.day;s.skills[i]++;
 const text=techniques[i][0]+' 升到 '+s.skills[i]+' 级';
 note(s,text);tick(s,s.condition===3?45:90,'room');return text;
}
function sleepUntilMorning(s){
 note(s,'在宿舍休息到次日 07:00');
 tick(s,1440-s.time+420,'sleep');
 if(s.journey&&s.ended!=='lost'){s.journey.slept=true;recharge(s)}
}
function travelCost(s,track){
 const rain=s.weather==='暴雨'?1.5:s.weather==='阵雨'?1.2:1;
 return {minutes:Math.max(1,Math.ceil(track.effort*rain/36)),effort:track.effort*.011*rain};
}
