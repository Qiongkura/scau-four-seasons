// SPDX-License-Identifier: MIT
// A run owns its fleet. Only a new run (or importing a pre-fleet v1 save)
// may call the lottery. Positions are metres, parked yaw radians clockwise from north.
function bikeDistance(a,b){return Math.hypot(a.x-b.x,a.y-b.y)}
function bikeName(b){return b.kind==='blue'?'小蓝':'脚踏单车'}
function bikeLabel(b){return bikeName(b)+(b.kind==='blue'?' · '+Math.ceil(b.battery)+'%':'')}

function setupFleet(s,land){
 if(Array.isArray(s.fleet))return;
 const lottery={random:(s.seed^0x49c95c79)>>>0||11};
 const draw=n=>drawRandom(lottery,n);
 function shuffle(a){
   for(let i=a.length-1;i>0;i--){const k=draw(i+1);[a[k],a[i]]=[a[i],a[k]]}
   return a;
 }
 s.fleet=[];s.rider=null;
 function add(p,kind=p.kind){
   const id='cycle'+s.fleet.length;
   const bike={id,type:'bike',kind,name:bikeName({kind})+' '+String(s.fleet.length+1).padStart(2,'0'),
     x:p.x,y:p.y,yaw:p.yaw,radius:2.1,battery:kind==='blue'?65+draw(36):0};
   s.fleet.push(bike);
   return bike;
 }
 if(s.vehicle){
   // Preserve the actual mounted bike when migrating an older save.
   const b=add({...s.outside,yaw:s.outside.yaw*rad},s.vehicle);
   if(b.kind==='blue')b.battery=s.battery;
   s.rider=b.id;
 }
 function vacant(p){
   if(!s.vehicle&&bikeDistance(p,s.outside)<1.2)return false;
   const {x,y,yaw}=p,sn=Math.sin(yaw),cs=Math.cos(yaw);
   if(s.fleet.some(b=>bikeDistance(b,p)<2.35)||survivalSites.some(t=>bikeDistance(t,p)<3.5))return false;
   const h=survivalSurface(x,y,land);
   for(const forward of [-.86,0,.86])for(const right of [-.32,0,.32]){
     const u=x+sn*forward+cs*right,v=y+cs*forward-sn*right;
     if(!survivalClear(u,v,land)||survivalZone(u,v)==='water'||Math.abs(survivalSurface(u,v,land)-h)>.12)return false;
   }
   return true;
 }
 // Leave the centre clear. The two initial choices are beside opposite rows
 // of bollards. Randomise both the side and the gap along the kerb.
 const side=draw(2)?1:-1;
 for(const [sign,kind] of [[side,'blue'],[-side,'pedal']]){
   const points=shuffle([-556.1,-553.35,-550.6,-547.95].map(y=>({x:-127.7+sign,y,yaw:0})));
   const p=points.find(vacant);
   if(p)add(p,kind);
 }
 // Sample existing parking bays without replacement. Avoid filling a single
 // large rack before all districts have a chance to get a vehicle.
 const groups=new Map(),reserve=[];
 for(const p of fleetParkingSlots()){
   if(p.facility){reserve.push(p);continue}
   if(!groups.has(p.site))groups.set(p.site,[]);
   groups.get(p.site).push(p);
 }
 const racks=shuffle([...groups.values()]).map(shuffle);
 for(const rack of racks){
   if(s.fleet.length>=40)break;
   const p=rack.find(vacant);
   if(p)add(p);
 }
 // Only tested, reachable parking bays. Keep facilities within walking distance.
 shuffle(reserve);
 for(const o of survivalSites){
   if(s.fleet.some(b=>bikeDistance(b,o)<=60))continue;
   const p=reserve.find(p=>p.facility===o.id&&bikeDistance(o,p)<=60&&vacant(p));
   if(p)add(p);
 }
}
function carriedBike(s){return s.fleet.find(b=>b.id===s.rider)}
function syncBike(s){
 const b=carriedBike(s);
 if(!b)return;
 b.x=s.outside.x;b.y=s.outside.y;b.yaw=s.outside.yaw*rad;
 if(b.kind==='blue')b.battery=s.battery;
}
function recharge(s){
 s.battery=100;
 for(const b of s.fleet||[])if(b.kind==='blue')b.battery=100;
}
function bikeClear(s,x,y,padding){
 for(const b of s.fleet){
   if(b.id===s.rider||Math.abs(x-b.x)>2||Math.abs(y-b.y)>2)continue;
   const sn=Math.sin(b.yaw),cs=Math.cos(b.yaw),dx=x-b.x,dy=y-b.y;
   const along=clamp(dx*sn+dy*cs,-.59,.59);
   if((dx-along*sn)**2+(dy-along*cs)**2<padding*padding)return false;
 }
 return true;
}
function canReachBike(p,b,land){
 const d=bikeDistance(p,b);
 if(d>b.radius||Math.abs(survivalSurface(b.x,b.y,land)-survivalSurface(p.x,p.y,land))>.55)return false;
 for(let t=.1;t<1;t+=.1)if(!survivalClear(p.x+(b.x-p.x)*t,p.y+(b.y-p.y)*t,land))return false;
 return true;
}
function dismountSpot(s,land){
 const b=carriedBike(s),sn=Math.sin(b.yaw),cs=Math.cos(b.yaw);
 for(const step of [1.35,1,.72])for(const [u,v] of [[1,0],[-1,0],[1,-.72],[-1,-.72],[0,-1.15],[0,1.15]]){
   const x=b.x+step*(cs*u+sn*v),y=b.y+step*(cs*v-sn*u);
   if(canReachBike({x,y},b,land)&&bikeClear(s,x,y,.5)&&survivalClear(x,y,land)){
     return {x,y,yaw:Math.atan2(b.x-x,b.y-y)/rad,pitch:23};
   }
 }
 return null;
}

