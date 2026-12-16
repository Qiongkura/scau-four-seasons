// SPDX-License-Identifier: MIT
// Wheelbase, rig conventions and steering adapted from web/src/ride.js.
const bikePaint=[3/255,123/255,223/255];
function createVehicle(kind){
 return {kind,speed:0,steer:0,lean:0,phase:0,crank:0,total:0,blocked:false};
}
function rideStep(s,c,land,dt,axis,power,brake,zone,weather){
 const p=s.outside,electric=c.kind==='blue';
 const scale=zone==='forest'?.36:zone==='open'?.74:zone==='water'?.56:1;
 // Estimate grade along the wheels instead of the camera pitch. The same
 // slope works in reverse when descending the opposite side of a bridge.
 const ux=Math.sin(p.yaw*rad),uy=Math.cos(p.yaw*rad);
 const grade=clamp((survivalSurface(p.x+ux,p.y+uy,land)-survivalSurface(p.x-ux,p.y-uy,land))*.5,-.12,.12);
 c.grade=(c.grade??grade)+(grade-(c.grade??grade))*(1-Math.exp(-6*dt));
 const climb=c.grade*(power<0?-1:1);
 const limit=(electric?11.8:7.5)*weather*scale*(s.energy<1&&!electric?.53:1)*clamp(1-climb*(electric?2.4:4.7),.52,1.13);
 const v=c.speed;
 c.steer+=(clamp(axis,-1,1)*.59/(1+Math.abs(v)*.29)-c.steer)*(1-Math.exp(-11*dt));
 const target=power>0?power*limit:power*1.9;
 const acceleration=brake?16:v*power<0?10:power===0?3.8:Math.abs(target)<Math.abs(v)?7:electric?5.2:3.9;
 c.speed=v+clamp((brake?0:target)-v,-dt*acceleration,dt*acceleration);
 const arc=Math.tan(c.steer)/1.04,d=(c.speed+v)*.5*dt;
 const turn=d*arc/rad+axis*dt*66*(1-clamp(Math.abs(v)/1.65,0,1));
 p.yaw+=turn;
 c.lean+=(clamp(Math.atan(c.speed*c.speed*arc/9.81)*.42,-.147,.147)-c.lean)*(1-Math.exp(-7*dt));
 const sn=Math.sin(p.yaw*rad),cs=Math.cos(p.yaw*rad);
 const n=Math.ceil(Math.abs(d)/.105)||1;
 let stride=0;
 if(Math.abs(d)>.00001){
   c.blocked=false;
   for(let i=0;i<n;i++){
     const x=p.x+sn*d/n,y=p.y+cs*d/n,ahead=d>0?.52:-.53;
     if(!survivalClear(x,y,land)||!survivalClear(x+sn*ahead,y+cs*ahead,land)||
        !bikeClear(s,x,y,.57)||!bikeClear(s,x+sn*ahead,y+cs*ahead,.57)){
       c.blocked=true;c.speed=0;break;
     }
     p.x=x;p.y=y;stride+=d/n;
   }
 }
 c.phase=(c.phase+stride/.19)%(Math.PI*2);
 if(power!==0)c.crank=(c.crank+stride/.19*.42)%(Math.PI*2);
 const meters=Math.abs(stride);
 s.steps+=meters;c.total+=meters;s.journey.m+=meters;
 const cost=1+Math.max(0,c.grade*Math.sign(stride))*7;
 if(electric)s.battery=Math.max(0,s.battery-cost*meters/45);
 return {meters,effort:meters*(electric?.0012:.0065*cost)/scale,moving:!!(meters||axis||Math.abs(c.steer)>.004||Math.abs(c.lean)>.003)};
}
function vehiclePose(c,p,land,dt){
 const a=p.yaw*rad,ux=Math.sin(a),uy=Math.cos(a);
 const floor=u=>survivalSurface(p.x+ux*u,p.y+uy*u,land);
 const front=floor(.51072),rear=floor(-.52934),base=rear+(front-rear)*.52934/1.04006;
 const pitch=clamp(Math.atan2(front-rear,1.04),-.26,.26);
 const damp=1-Math.exp(-15*dt);
 c.pitch=(c.pitch??pitch)+damp*(pitch-(c.pitch??pitch));
 c.lift=(c.lift??base)+damp*(base-(c.lift??base));
 const slope=pitch*.6+c.pitch*.4;
 const F=[ux*Math.cos(slope),uy*Math.cos(slope),Math.sin(slope)],R=[uy,-ux,0],Z=cross(R,F);
 const right=R.map((r,i)=>r*Math.cos(c.lean)-Z[i]*Math.sin(c.lean)),up=cross(right,F);
 const origin=up.map((v,i)=>[p.x,p.y,base][i]+v*1.52763);
 c.basis={bikeRight:right,bikeFront:F,bikeUp:up,bikeOrigin:origin,bikeAngles:[c.steer,c.phase]};
 const slim=clamp((.91-innerWidth/innerHeight)*2.24,0,1);
 const eye=origin.map((v,i)=>v-(.154+.089*slim)*F[i]-.066*(1-slim)*up[i]);
 eye[2]+=clamp((c.lift-base)*.8,-.095,.095);
 const tilt=clamp(17.5-9*slim+p.pitch-c.pitch*34,-34,62);
 return [...eye,p.yaw,tilt];
}
