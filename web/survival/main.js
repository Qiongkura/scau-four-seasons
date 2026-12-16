// SPDX-License-Identifier: MIT
const campusGame=(()=>{
 const $=id=>document.getElementById(id),env=campusEnvironment(),world=$('world'),interior=$('inside');
 const storageKey='scau.wushan.100.v1';
 const site=id=>survivalSites.find(o=>o.id===id)||s?.fleet?.find(b=>b.id===id&&id!==s.rider);
 const bikes=()=>s.fleet.filter(b=>b.id!==s.rider);
 function closestBike(near=false){
   let best=null,d=Infinity;
   for(const b of s.fleet){
     if(b.id===s.rider||b.kind==='blue'&&b.battery<=0)continue;
     const r=len(s.outside,b);
     if(r<d&&(!near||canReachBike(s.outside,b,land))){best=b;d=r}
   }
   return best;
 }
 function targetPin(){
   return site(s.heading)||(!ride&&!room&&!s.journey.done.includes('ride')?closestBike():null);
 }
 const held=new Set(),stick={x:0,y:0};
 let renderer,land,plan,paint,roomView,room,s,existing,panel='',dirty=true,moving=false;
 let ride=null,braking=false,eyeHeight,lastPose=0,manualPin=false,goalKey='',taskTarget='',rerouteAt=0;
 let chosen,filter='',pins=[],track,direction,drag,toastID,slowFrame=0,lastDraw=0,lastSaved=0,tipUntil=0;
 const len=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 const at=(a,xy)=>Math.hypot(a.x-xy[0],a.y-xy[1]);
 const player=()=>s.inside||s.outside;
 const button=(action,label,style='solid')=>'<button class="'+style+'" data-do="'+action+'">'+label+'</button>';
 for(const node of document.querySelectorAll('[data-icon]'))node.innerHTML=icon(node.dataset.icon);
 function html(id,v){const el=$(id);if(el._v!==v){el.innerHTML=v;el._v=v}}
 function toast(t,ms=3200){
   clearTimeout(toastID);$('toast').textContent=t;$('toast').hidden=false;
   toastID=setTimeout(()=>$('toast').hidden=true,ms);
 }
 function readSave(){
   try{
     const v=JSON.parse(localStorage.getItem(storageKey));
     if(v&&v.version===1&&v.day>=1&&v.day<=100&&!v.ended&&v.outside&&(!v.site||site(v.site)))return v;
   }catch{}
   return null;
 }
 function save(){
   if(!s)return;
   s.manualPin=manualPin;
   try{localStorage.setItem(storageKey,JSON.stringify(s))}
   catch{if(!save.warned){toast('浏览器没有开放本地存储，本局暂时无法存档');save.warned=true}}
   lastSaved=performance.now();
 }
 function resetKeys(){
   held.clear();drag=null;stick.x=stick.y=0;braking=false;$('joystick').firstChild.style.transform='';
 }
 function pose(x,y,z,yaw,pitch,mins,season,fast,rig,vehicle=null){
   const a=yaw*rad,b=pitch*rad;
   const f=[Math.sin(a)*Math.cos(b),Math.cos(a)*Math.cos(b),-Math.sin(b)];
   return renderer.draw([x+f[0]*15,y+f[1]*15,z+f[2]*15,15,yaw,pitch],season,fast,rig,mins,vehicle);
 }
 function cover(){
   existing=readSave();s=null;room=null;ride=null;panel='';resetKeys();renderer.parkFleet([]);
   $('cover').hidden=false;$('modal').hidden=true;$('hud').hidden=true;$('toast').hidden=true;
   world.hidden=false;interior.hidden=true;
   env.torch=false;env.weather='晴';
   pose(-142.44,-559.55,land.height(-142.44,-559.55)+6.195,.244/rad,.064/rad,560,0,false,0);
   $('new').disabled=false;$('continue').hidden=!existing;
   $('new').className=existing?'plain':'gold';
   $('new').innerHTML=existing?'新游戏':'开始生存 '+icon('arrow');
   $('continue').innerHTML='继续 · 第 '+(existing?.day||1)+' 天 '+icon('arrow');
   $('continue').style.order=-1;
   $('status').textContent=existing?'已保存　'+(site(existing.site)?.name||'五山校区')+'　'+dateTime(existing.time):'';
 }
 function enter(id,restore=false){
   const o=site(id);
   park(false);
   renderer.rest();world.hidden=true;interior.hidden=false;
   roomView??=interiorView(interior);
   room=buildSurvivalRoom(o.type,o.name);roomView.set(room);
   s.site=id;
   if(!restore||!s.inside||!room.clear(s.inside.x,s.inside.y)){
     const [x,y,yaw]=room.spawn;s.inside={x,y,yaw,pitch:4};
     if(!s.visited.includes(id))s.visited.push(id);
     if(s.heading===id)s.heading=null;
     note(s,'进入'+o.name);
   }
   if(s.heading===id){s.heading=null;manualPin=false;direction=null}
   resetKeys();dirty=true;checkGoals();save();
 }
 function leave(){
   if(!room)return;
   s.outside.yaw=(site(s.site).yaw+180)%360;s.outside.pitch=0;
   room=null;s.inside=null;s.site=null;
   world.hidden=false;interior.hidden=true;resetKeys();dirty=true;goalKey='';checkGoals();save();
 }
 function resume(){
   panel='';$('modal').hidden=true;$('card').replaceChildren();dirty=true;resetKeys();
 }
 function start(fresh){
   s=fresh?expedition(crypto.getRandomValues(new Uint32Array(1))[0]):existing;
   setupJourney(s);
   setupFleet(s,land);
   if(!fresh)recoverLiuyiSave(s,land);
   renderer.parkFleet(s.fleet,s.rider);
   ride=s.vehicle?createVehicle(s.vehicle):null;
   goalKey='';eyeHeight=null;manualPin=s.manualPin??!!s.heading;rerouteAt=0;
   $('hud').hidden=false;$('cover').hidden=true;world.hidden=false;interior.hidden=true;
   room=null;direction=null;resume();
   if(s.site)enter(s.site,true);
   if(s.heading)direction=plan(s.outside,site(s.heading));
   tipUntil=performance.now()+15000;
   checkGoals();save();display(false);updateHUD();
 }
 function modal(key,title,content){
   $('toast').hidden=true;
   panel=key;resetKeys();renderer?.rest();$('modal').hidden=false;
   $('card').className=key==='map'?'map':'';
   $('card').innerHTML='<header><h2>'+title+'</h2>'+(key==='end'?'':'<button aria-label="关闭" data-do="close">'+icon('close')+'</button>')+'</header>'+content;
   $('card').scrollTop=0;
 }
 function park(stepAside=true){
   if(!ride)return;
   syncBike(s);
   const spot=dismountSpot(s,land);
   if(stepAside&&!spot){toast('车旁空间不足，请挪到开阔处再停');return}
   if(spot)Object.assign(s.outside,spot);
   s.vehicle='';s.rider=null;ride=null;eyeHeight=null;dirty=true;
   renderer.parkFleet(s.fleet,null);resetKeys();
 }
 function mount(){
   if(room)return;
   if(ride){park();if(!ride)toast('已停车，车辆留在原地');return}
   const b=closestBike(true);
   if(!b){toast('走到车旁按 R 骑行，按 M 查看停放位置');return}
   if(site(s.heading)?.type==='bike'){s.heading=null;direction=null;manualPin=false;goalKey=''}
   s.vehicle=b.kind;s.rider=b.id;
   if(b.kind==='blue')s.battery=b.battery;
   Object.assign(s.outside,{x:b.x,y:b.y,yaw:b.yaw/rad,pitch:-2});
   ride=createVehicle(b.kind);dirty=true;resetKeys();
   renderer.parkFleet(s.fleet,s.rider);
   tipUntil=performance.now()+12000;
 }
 function active(){
   const goals=mainGoals(s);
   return goals.find(a=>!a.done&&!(a.id==='help'&&s.journey.job.done))||goals.at(-1);
 }
 function checkGoals(){
   const results=resolveGoals(s);
   if(results.length)toast('✓  '+results.join('　·　'),3600);
   const a=active(),key=s.day+'/'+a.id+'/'+a.target;
   if(key!==goalKey){
     goalKey=key;taskTarget=a.target;
     if(!room&&!manualPin){
       s.heading=a.target||null;
       direction=s.heading?plan(s.outside,site(s.heading)):null;
     }
     dirty=true;
   }
 }
 function missions(){
   const goals=mainGoals(s),a=active(),q=s.journey,j=q.job,t=site(j.id),meal=j.kind==='送餐';
   const go=(o,label='查看路线')=>button('locate-'+o,label+' '+icon('arrow'),'outline');
   const here=s.site===j.id;
   const prize=meal?'药包 ×1':'餐食 ×2';
   const rows=goals.map((item,i)=>{
     const chosen=item.id===a.id;
     const row='<b>'+(item.done?'✓':String(i+1).padStart(2,'0'))+'</b><span><strong>'+item.title+'</strong><small>'+item.action+' · '+item.reward+'</small></span><em>'+item.value+' / '+item.total+'</em>';
     const style='objective '+(item.done?'complete':chosen?'current':'');
     return item.target&&!item.done?button('locate-'+item.target,row,style):'<div class="'+style+'">'+row+'</div>';
   }).join('');
   const shortcut=a.id==='ride'&&!ride&&!room&&closestBike()?go(closestBike().id,'查看附近车辆'):
     a.target&&s.site!==a.target?go(a.target,site(a.target).name):'';
   modal('missions','任务手册','<div class="questTop"><strong>'+icon('flag')+' '+a.title+'</strong><p>'+a.action+'　'+a.value+' / '+a.total+'</p>'+shortcut+'</div>'+
     '<h3>今日委托　<small>累计完成 '+q.jobs+' 次</small></h3><div class="order"><strong>'+t.name+' · '+j.kind+'</strong>'+
     '<p>送去 1 份'+(meal?'餐食':'药包')+'，获得'+prize+' 和 15 点体力。每天零点换单。</p>'+
     (j.done?'<strong>✓ 今天已送达</strong>':here?button('handoff','交付物资'):go(j.id,'去送达'))+'</div>'+
     '<h3>主线任务　<small>'+q.done.length+' / '+goals.length+'　按任意顺序完成，自动领奖</small></h3>'+rows);
 }
 function taskHUD(){
   const a=active(),o=site(s.site),dest=site(taskTarget),job=s.journey.job;
   const send=!job.done&&s.site===job.id;
   const first=a.id==='ride';
   const close=!room&&!ride&&closestBike(true);
   let tip=first?(ride?'按 W 骑行，A / D 转向':close?'按 R 骑上'+bikeName(close):'沿标记找车，走到车旁按 R'):dest?dest.name+' · '+Math.round(len(s.outside,dest))+' m':a.action;
   if(room)tip=send?'打开任务手册交付物资':category[o.type].use+(s.stores[o.id]!=null?' · 剩余 '+s.stores[o.id]+' 份':'');
   const qty=a.value+' / '+a.total+(first?' m':'');
   const target=site(s.heading);
   $('quick').hidden=!!(room||!target||target.type==='bike'||len(s.outside,target)<=target.radius);
   if(!$('quick').hidden)html('quick',icon('map')+' 赶路至'+target.name+' <kbd>T</kbd>');
   const title=first?(ride?'骑行 25 米':'找车骑行 25 米'):a.action;
   html('task','<span class="questTag">'+icon('flag')+' 主线任务　·　'+a.title+'<kbd>J</kbd></span>'+
      '<span class="questTitle">'+title+' <em>'+qty+'</em></span><span class="prog"><b style="width:'+a.value/a.total*100+'%"></b></span>'+
      '<span class="next">'+tip+'</span>');
   $('wheels').hidden=!ride&&!close;$('brake').hidden=!ride;$('rideStats').hidden=!ride;
   if(ride||close)html('rideButton',icon((ride||close).kind==='blue'?'energy':'bike')+(ride?'停车下车':'骑'+bikeLabel(close))+' <kbd>R</kbd>');
   if(ride){
     const grade=ride.grade||0;
     const slope=Math.abs(grade)>.009?'　'+(grade>0?'↗':'↘')+' '+Math.abs(100*grade).toFixed(1)+'%':'';
     html('rideStats','<b>'+Math.round(Math.abs(ride.speed)*3.6)+'</b> km/h　'+(ride.kind==='blue'?'小蓝 · 电量 '+Math.ceil(s.battery)+'%':'单车 · '+Math.floor(ride.total)+' m')+slope);
   }
 }
 function help(){
   modal('help','生存手册',
    '<p>穿过牌坊，从第 1 天早晨活到第 100 天结束。每 25 天换季，餐食、药包、天气与每日事件随每局变化。</p>'+
    '<h3>南门出发</h3><p>在地图「车辆」里找车。走到车旁按 R 骑行，再按 R 下车。W 加速，A / D 转弯，S 减速倒车，空格刹车。每局只在开始时随机停放，进楼或赶路会把车留在出发处。小蓝每辆独立计电，满电约 4.5 公里。宿舍过夜充电，脚踏车靠体力。</p>'+
    '<p>J 打开任务手册，查看主线与每日互助委托。骑出 25 米就能领到第一份餐食。完成目标自动领奖，可以自由选择完成顺序。</p>'+
    '<h3>走进校园</h3><p>WASD 或方向键移动，拖动画面看四周，Q / E 转身，Shift 奔跑。手机用左侧摇杆移动或骑行。道路走得快，林地减速，过湖需找桥。夜间按 L 打开手电筒。</p>'+
    '<p>M 打开校园地图。沿橙线骑行或步行，白色箭头指向下一段。室外按 T 直接消耗游戏时间和体力沿路抵达标记点。靠近入口按 F 进楼，再走近室内标记按 F 互动。也可直接点提示。</p>'+
    '<h3>安排一天</h3><p>饭堂补充餐食，校医院领取药包，图书馆每天可学习一次。B 打开背包，1 吃饭，2 用药。宿舍可睡到次日早上 7 点，睡前记得吃饱。饥饿、耗尽体力和户外暴雨都会损失生命。菜单打开时暂停计时。</p>'+
    '<h3>资料与版本</h3><p>本机自动存档。四季校园原作 KevinYoung-Kw，地形结合 R74-J 与公开高程。南门、三角市超市和 A702 自修室使用项目模型。其余室内参考公开资料，部分布局为推定。建筑入口和树木未经现场测量。</p>'+
    '<small>© OpenStreetMap 贡献者 · ODbL　/　FABDEM V1-2 · CC BY-NC-SA 4.0　/　GEDTM30 · CC BY 4.0　/　非商业预览</small>'+
    '<div class="actions">'+button('close','知道了')+'</div>');
 }
 function pause(){
   save();modal('pause','暂停探索','<small>'+$('edition').textContent+'　·　本局 '+s.fleet.length+' 辆车</small><p>第 '+s.day+' 天　'+dateTime(s.time)+'　已探索 '+s.visited.length+' / '+survivalSites.length+' 处设施</p>'+
   button('missions','任务手册　J','row')+button('quality','画面质量　'+env.quality+'　↻','row')+button('help','生存手册','row')+button('home','保存并返回标题','row')+
   '<div class="actions">'+button('close','继续探索 '+icon('arrow'))+'</div>');
 }
 function bag(){
   modal('bag','随身背包','<p>'+s.headline+'</p>'+
    button('eat',icon('food')+' 餐食　'+s.meals+' 份 <small>饱腹 +48　体力 +8</small> 吃饭','row')+
    button('heal',icon('medical')+' 药包　'+s.meds+' 份 <small>生命 +'+(36+10*s.skills[2])+'</small> 用药','row')+
    '<h3>生存技能</h3>'+techniques.map(([name],i)=>'<div class="row">'+name+'<small>'+s.skills[i]+' / 3 级</small></div>').join('')+
    '<h3>校园日志</h3><p class="journal">'+s.log.slice(0,6).join('<br>')+'</p><small>本局编号 '+s.seed.toString(16).toUpperCase()+'　已前进 '+Math.floor(s.steps)+' 米</small>');
 }
 function study(){
   modal('study','选择一项技能','<p>学习用时 '+(s.condition===3?45:90)+' 分钟。每天可学一次。</p>'+
    techniques.map(([name,desc],i)=>button('study-'+i,'<span>'+name+'　'+s.skills[i]+'/3<br><small>'+desc+'</small></span>'+icon('arrow'),'row')).join(''));
 }
 function done(){
   if(!s.ended)return;
   save();const won=s.ended==='won';
   modal('end',won?'在华农度过了 100 天':'旅程止于第 '+s.day+' 天',
     '<p>'+(won?'春夏秋冬都已走过。':'生命耗尽。下一次记得准备好餐食，暴雨时尽量在室内停留。')+'</p>'+
     '<h3>这一程</h3><p>探索 '+s.visited.length+' 处设施　前进 '+Math.round(s.steps)+' 米<br>搜集了 '+s.collected+' 份餐食　学到 '+s.skills.reduce((a,b)=>a+b,0)+' 级技能</p><div class="actions">'+button('restart','再来一局')+button('home','返回标题','outline')+'</div>');
 }
 function nearest(type=''){
   return (type==='bike'?bikes():survivalSites.filter(o=>!type||o.type===type)).sort((a,b)=>len(a,s.outside)-len(b,s.outside))[0];
 }
 function map(destination){
   chosen=destination||s.heading||nearest(s.food<36?'food':'').id;filter=site(chosen).type==='bike'?'bike':'';
   modal('map','五山校区','<div class="layout"><div class="chart"><canvas id="chart"></canvas><b>↑ 北</b><small>© OpenStreetMap 贡献者　 /　路线为模型内可通行路径</small></div><aside><div class="tabs"></div><div class="choices"></div><div id="trip"></div></aside></div>');
   $('chart').onclick=e=>{
     const hit=pins.filter(pt=>Math.hypot(pt.x-e.offsetX,pt.y-e.offsetY)<20)
       .sort((a,b)=>Math.hypot(a.x-e.offsetX,a.y-e.offsetY)-Math.hypot(b.x-e.offsetX,b.y-e.offsetY))[0];
     if(hit)select(hit.site.id,true);
   };
   select(chosen,true);
 }
 function showMap(){
   pins=paint($('chart'),s.outside,chosen,track,false,filter,bikes());
 }
 function select(id,scroll=false){
   chosen=id;
   const t=site(id),list=document.querySelector('.choices');
   const kind=category[t.type];
   document.querySelector('.tabs').innerHTML=['',...Object.keys(category)].map(k=>button('filter-'+k,k?category[k].name:'全部',k===filter?'on':'')).join('');
   const old=list.scrollTop;
   const options=filter==='bike'?bikes():survivalSites.filter(o=>!filter||o.type===filter);
   list.innerHTML=options.sort((a,b)=>len(s.outside,a)-len(s.outside,b)).map(o=>
    button('pick-'+o.id,'<i style="color:'+category[o.type].color+'">'+icon(o.type)+'</i>'+o.name+'<small>'+Math.round(len(o,s.outside))+' m</small>',chosen===o.id?'on':'')).join('');
   list.scrollTop=old;
   if(scroll)list.querySelector('.on')?.scrollIntoView({block:'nearest'});
   track=plan(s.outside,t);
   if(t.type==='bike'){
     $('trip').innerHTML='<strong>'+t.name+'</strong><p>'+bikeLabel(t)+'　'+(track?'步行约 '+track.m+' 米':'直线 '+Math.round(len(t,s.outside))+' 米')+
       '</p><p>走到车旁按 R 骑行</p>'+button('pin',s.heading===id?'取消标记':'标记停车处','outline');
     showMap();return;
   }
   const here=len(t,s.outside)<=t.radius,near=here&&s.site!==t.id;
   const q=track?travelCost(s,track):null;
   const stock=s.stores[id]!==undefined?'　剩余 '+s.stores[id]+' 份':'';
   $('trip').innerHTML='<strong>'+t.name+'</strong><p>'+kind.use+stock+'</p><p>'+
    (here?'已到设施入口':track?'步行约 '+track.m+' 米 · 赶路 '+q.minutes+' 分钟':'当前位置没有连通路线')+'</p>'+
    '<div class="split">'+button('pin',s.heading===id?'取消标记':'标记','outline')+
    (near?button('enter','进入'):here?button('close','返回室内'):track?button('travel','沿路赶路'):'')+'</div>';
   showMap();
 }
 function travel(){
   if(!track||site(chosen)?.type==='bike')return;
   const t=site(chosen),cost=travelCost(s,track);
   if(s.energy<1){toast('体力不足，吃点东西再赶路');return}
   leave();park(false);
   tick(s,cost.minutes,'travel',cost.effort);s.steps+=track.m;
   const tilt={green:-20,west:-3,xin:-1,zhi:-6,he:-4,hospital:-5,'lib-q':-18};
   s.outside={x:t.x,y:t.y,yaw:t.yaw,pitch:tilt[t.id]??-6};
   s.heading=chosen;direction=null;manualPin=true;
   const msg='抵达'+t.name+'，用时 '+cost.minutes+' 分钟';
   note(s,msg);resume();toast(msg);checkGoals();save();updateHUD();done();
 }
 function nearbyAction(){
   if(!room){
     const q=nearest();
     const hint={green:'上楼前往绿榕园饭堂','lib-q':'上教五七楼 · 启林分馆'};
     if(len(q,s.outside)<=q.radius)return [hint[q.id]||'进入'+q.name,()=>enter(q.id)];
   }else{
     const t=site(s.site);
     if(at(s.inside,room.use)<1.88){
       return [category[t.type].use,()=>{
         if(t.type==='dorm'){
           modal('sleep','休息到明早','<p>将睡到次日 07:00，期间继续消耗饱腹。现在的饱腹值为 '+Math.ceil(s.food)+'。</p><div class="actions">'+button('sleep','确认休息')+button('close','再逛逛','outline')+'</div>');
         }else if(t.type==='library')study();
         else toast(collect(s,t));
       }];
     }
     if(at(s.inside,room.exit)<.64)return ['离开'+t.name,leave];
   }
   return null;
 }
 function act(a){
   if(a==='help'){help();return}
   if(a==='close'){if(panel!=='end')resume();return}
   if(a==='new'){
     if(existing)modal('new','重新开始','<p>开始新一局会替换本机第 '+existing.day+' 天的进度。</p><div class="actions">'+button('restart','开始新一局')+button('close','保留原存档','outline')+'</div>');
     else start(true);return;
   }
   if(a==='restart'||a==='continue'){start(a==='restart');return}
   if(!s)return;
   if(a==='home'){save();cover();return}
   if(a==='pause'){pause();return}
   if(a==='quality'){env.quality=({'自动':'精细','精细':'流畅','流畅':'自动'})[env.quality];pause();return}
   if(a==='map'){map();return}
   if(a==='missions'){missions();return}
   if(a.startsWith('locate-')){map(a.slice(7));return}
   if(a==='handoff'){resume();toast(turnInJob(s))}
   if(a==='ride')mount();
   if(a==='bag'){bag();return}
   if(a.startsWith('filter-')){filter=a.slice(7);select(nearest(filter).id,true);return}
   if(a.startsWith('pick-')){select(a.slice(5));return}
   if(a==='pin'){s.heading=chosen===s.heading?null:chosen;manualPin=!!s.heading;direction=s.heading?track:null;resume()}
   if(a==='travel'){travel();return}
   if(a==='quick'){
     if(room||!s.heading||$('quick').hidden)return;
     chosen=s.heading;track=plan(s.outside,site(chosen));
     if(track)travel();else toast('暂时找不到通路，请回到附近道路重试');
     return;
   }
   if(a==='enter'&&site(chosen)?.type!=='bike'){leave();enter(chosen);resume()}
   if(a==='torch'){s.torch=!s.torch;if(room)toast('室内灯光已开启，手电筒在室外生效')}
   if(a==='leave')leave();
   if(a==='eat'||a==='heal'){toast(consume(s,a));if(panel==='bag')bag()}
   if(a==='interact')nearbyAction()?.[1]();
   if(a.startsWith('study-')){toast(learn(s,+a.slice(6)));resume()}
   if(a==='sleep'){sleepUntilMorning(s);resume();if(!s.ended)toast('第 '+s.day+' 天 · '+s.headline,5200)}
   dirty=true;checkGoals();save();updateHUD();done();
 }
 function move(dt){
   const p=player();
   const key=k=>held.has(k)?1:0;
   const turn=key('KeyE')-key('KeyQ')+key('ArrowRight')-key('ArrowLeft');
   if(!ride)p.yaw+=turn*94*dt;
   const side=key('KeyD')-key('KeyA')+stick.x;
   const front=key('KeyW')-key('KeyS')+key('ArrowUp')-key('ArrowDown')-stick.y;
   const mag=Math.hypot(side,front);
   const fast=!room&&(held.has('ShiftLeft')||held.has('ShiftRight')||Math.hypot(stick.x,stick.y)>.93)&&s.energy>1;
   const zone=room?'open':survivalZone(p.x,p.y);
   const weather=s.weather==='暴雨'?.76:s.weather==='阵雨'?.92:1;
   const terrain=({road:1.2,forest:.62,water:.52,open:.93})[zone];
   const speed=room?2.5:(fast?8.5:4.8)*terrain*weather*(s.energy<=0?.5:1);
   let delta=0;
   let drive=null;
   if(ride){
     const before=s.journey.m;
     drive=rideStep(s,ride,land,dt,clamp(turn+side,-1,1),clamp(front,-1,1),held.has('Space')||braking,zone,weather);
     syncBike(s);
     if(before<25&&s.journey.m>=25){checkGoals();save()}
     if(ride.kind==='blue'&&s.battery<=0){park(false);toast('小蓝已停在原地，按 M 找附近的车');save()}
   }else if(mag>.03){
     const step=dt*speed/Math.max(mag,1),theta=p.yaw*rad;
     const n=Math.ceil(speed*dt/.11)||1;
     const dx=step*(Math.sin(theta)*front+Math.cos(theta)*side)/n;
     const dy=step*(Math.cos(theta)*front-Math.sin(theta)*side)/n;
     const ok=room?room.clear:(x,y)=>survivalClear(x,y,land)&&bikeClear(s,x,y,.44);
     for(let i=0;i<n;i++){
       const x=p.x,y=p.y;
       if(ok(x+dx,y+dy)){p.x+=dx;p.y+=dy}
       else if(ok(x+dx,y))p.x+=dx;else if(ok(x,y+dy))p.y+=dy;
       delta+=Math.hypot(p.x-x,p.y-y);
     }
     s.steps+=delta;
   }
   const day=s.day,w=s.weather;
   tick(s,dt*2.7,room?'room':'walk',drive?drive.effort:delta*(fast?.031:.009)/terrain);
   if(s.day!==day){toast('第 '+s.day+' 天 · '+s.headline,5200);checkGoals();save()}
   else if(w!==s.weather)toast('天气变化 · '+s.weather);
   if(s.ended){checkGoals();done()}
   return delta>0||!!turn||!!drag||drive?.moving||false;
 }
 function guide(p,project,now){
   const el=$('trail');el.hidden=true;
   const target=site(s.heading);
   if(room||!target||len(p,target)<=target.radius)return;
   let best=Infinity,at=0;
   // Rejoin the same A* path used by the minimap, even when the rider
   // cut a corner. Replan only after a significant deviation.
   if(direction)for(let i=0;i<direction.xy.length;i++){
     const [x,y]=direction.xy[i],d=(p.x-x)**2+(p.y-y)**2;
     if(d<best){best=d;at=i}
   }
   if(best>14**2&&now>rerouteAt){
     direction=plan(p,target);at=0;rerouteAt=now+2000;
   }
   if(!direction||at+10>=direction.xy.length)return;
   const [x,y]=direction.xy[Math.min(direction.xy.length-1,at+(ride?18:13))];
   const pt=project([x,y,survivalSurface(x,y,land)+.38]);
   if(!pt||pt[2]<3||pt[0]<26||pt[0]>innerWidth-26||pt[1]<innerHeight*.25||pt[1]>innerHeight*.76)return;
   el.style.left=pt[0]+'px';el.style.top=pt[1]+'px';
   el.style.transform='translate(-50%,-50%) rotate('+(Math.atan2(x-p.x,y-p.y)/rad-p.yaw)+'deg)';
   el.hidden=false;
 }
 function display(fast){
   const p=player(),m=Math.floor(s.time);
   env.weather=s.weather;env.torch=s.torch;
   const now=performance.now(),dt=clamp((now-lastPose)/1000,.002,1);lastPose=now;
   let project;
   if(room)project=roomView.draw([p.x,p.y,1.59],p.yaw,p.pitch,m);
   else if(ride)project=pose(...vehiclePose(ride,p,land,dt),m,seasonOf(s),fast,1,ride);
   else{
     const h=survivalSurface(p.x,p.y,land)+1.64;
     eyeHeight=h+clamp((eyeHeight??h)-h,-.15,.15)*Math.exp(-17*dt);
     project=pose(p.x,p.y,eyeHeight,p.yaw,p.pitch,m,seasonOf(s),fast,1);
   }
   guide(p,project,now);
   const mark=$('mark'),t=room?site(s.site):targetPin();
   mark.hidden=true;
   if(t){
     const [x,y]=room?room.use:[t.x,t.y],d=Math.hypot(x-p.x,y-p.y);
     if(d>(room?1.88:t.radius)){
       const pt=project([x,y,room?1.56:survivalSurface(x,y,land)+(t.type==='bike'?1.56:3)]);
       const angle=Math.sin(Math.atan2(x-p.x,y-p.y)-p.yaw*rad);
       const side=angle>0?1:-1;
       const off=!pt||pt[0]<77||pt[0]>innerWidth-77;
       mark.style.left=(off?innerWidth*.5+side*Math.max(10,innerWidth*.5-89):pt[0])+'px';
       const minY=!room&&(!pt||pt[0]<340)?Math.max(innerHeight*.41,Math.min(innerHeight*.6,332)):innerHeight*.26;
       mark.style.top=(off?innerHeight*.5:clamp(pt[1]-12,minY,innerHeight*.65))+'px';
       mark.textContent=(off&&side<0?'‹  ':'')+(room?category[t.type].use:t.name)+'　'+Math.round(d)+' m'+(off&&side>0?'  ›':'');
       mark.hidden=false;
     }
   }
   dirty=false;
 }
 function updateHUD(){
   const w=s.weather,night=s.time<365||s.time>1110;
   html('day','第 <b>'+s.day+'</b> / 100 天　'+seasons[seasonOf(s)]);
   html('hour',dateTime(s.time)+icon(w==='晴'?(night?'moon':'sun'):w.endsWith('雨')?'rain':'cloud')+w);
   const p=s.outside,zone=survivalZone(p.x,p.y);
   const road=campusRoads.nearest(p.x,p.y);
   html('place',room?site(s.site).name+' · 室内':road?.name||(p.y< -510&&Math.abs(p.x+134)<48?'南门牌坊':({road:'校园道路',water:'水岸',open:'五山校区',forest:'林地'})[zone]));
   html('meters',[['heart','生命',s.hp,'#fb9074'],['food','饱腹',s.food,'#ffcf71'],['energy','体力',s.energy,'#90d6ac']].map(([k,name,n,color])=>'<span title="'+name+'" style="color:'+color+'">'+icon(k)+'</span><i><b style="background:'+color+';width:'+Math.ceil(n)+'%"></b></i>'+Math.ceil(n)).join(''));
   html('eat',icon('food')+s.meals+' <kbd>1</kbd>');html('heal',icon('medical')+s.meds+' <kbd>2</kbd>');
   $('torch').classList.toggle('active',s.torch);$('leave').hidden=!room;
   const use=nearbyAction();$('prompt').hidden=!use;
   if(use)html('prompt','<kbd>F</kbd>'+use[0]);
   taskHUD();
   const reminder=s.food<18?'饥饿 · 按 1 吃饭':s.energy<15?'疲劳 · 去宿舍休息':'';
   html('hint',use?'':reminder||(room?'向标记走近　·　F 互动　·　右下角出门':ride?.blocked?'前方不通　S 后退　A / D 转向':ride?'W 前进　A / D 转向　空格刹车　M 地图':performance.now()<tipUntil?'WASD 移动　拖动环视　J 任务　M 地图':''));
   paint($('local'),s.outside,targetPin()?.id,room?null:direction,true,'',bikes());
 }
 let last=0;
 function frame(now){
   const dt=Math.min(.12,Math.max(0,(now-last)*.001));last=now;
   if(s&&!panel&&!document.hidden){
     const motion=move(dt);
     const regen=room?2500:s.weather.endsWith('雨')?90:1600;
     if(motion||moving||dirty||now-lastDraw>regen){
       display(motion);lastDraw=now;
     }
     moving=motion;
     if(now-slowFrame>118){updateHUD();slowFrame=now}
     if(now-lastSaved>6500)save();
   }
   requestAnimationFrame(frame);
 }
 document.addEventListener('click',e=>{
   const b=e.target.closest('[data-do]');if(!b||b.disabled)return;
   if(panel&&!b.closest('#card'))return;
   b.blur();act(b.dataset.do);
 });
 window.addEventListener('keydown',e=>{
   if(e.ctrlKey||e.altKey||e.metaKey)return;
   const key=e.code;
   if(key==='Escape'&&!e.repeat){if(panel)act('close');else if(s)pause();return}
   if(!s)return;
   if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space'].includes(key))e.preventDefault();
   if(e.repeat)return;
   const a=({KeyF:'interact',KeyM:'map',KeyB:'bag',KeyJ:'missions',KeyR:'ride',KeyT:'quick',Digit1:'eat',Digit2:'heal',KeyL:'torch'})[key];
   if(panel){if(a===panel)resume();return}
   if(a)act(a);else held.add(key);
 });
 window.addEventListener('keyup',e=>held.delete(e.code));
 for(const canvas of [world,interior]){
   canvas.onpointerdown=e=>{
     if(!s||panel)return;drag={x:e.clientX,y:e.clientY,id:e.pointerId};canvas.setPointerCapture(e.pointerId);
   };
   canvas.onpointermove=e=>{
     if(!s||!drag||e.pointerId!==drag.id)return;
     const p=player();p.yaw+=(e.clientX-drag.x)*.21;p.pitch=clamp(p.pitch+(e.clientY-drag.y)*.18,-74,76);
     drag.x=e.clientX;drag.y=e.clientY;dirty=true;
   };
   canvas.onlostpointercapture=e=>{if(e.pointerId===drag?.id){drag=null;dirty=true}};
 }
 const joy=$('joystick');
 $('brake').onpointerdown=e=>{braking=true;$('brake').setPointerCapture(e.pointerId)};
 $('brake').onlostpointercapture=()=>{braking=false};
 joy.onpointerdown=e=>{joy.setPointerCapture(e.pointerId);joy.onpointermove(e)};
 joy.onpointermove=e=>{
   if(!joy.hasPointerCapture(e.pointerId))return;
   const r=joy.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2;
   const n=Math.max(39,Math.hypot(x,y));stick.x=x/n;stick.y=y/n;
   joy.firstChild.style.transform='translate('+31*stick.x+'px,'+31*stick.y+'px)';
 };
 joy.onlostpointercapture=()=>{stick.x=stick.y=0;joy.firstChild.style.transform=''};
 window.addEventListener('resize',()=>{dirty=true;if(!s&&renderer)cover();if(panel==='map')showMap()});
 window.addEventListener('pagehide',save);
 document.addEventListener('visibilitychange',()=>{if(document.hidden){save();resetKeys()}else{last=performance.now();dirty=true}});
 window.addEventListener('blur',resetKeys);
 const ready=Promise.all([openWorld(world,env),unpack('paths')]).then(([r,bytes])=>{
   renderer=r;land=r.land;plan=walkPlanner(bytes,land,survivalClear);paint=atlasPainter();cover();requestAnimationFrame(frame);
 }).catch(e=>{$('status').textContent='无法打开地图，请用支持 WebGL 2 的新版浏览器并开启硬件加速。'+e.message;console.error(e);throw e});
 return {ready,get state(){return s},get room(){return room},get panel(){return panel}};
})();
