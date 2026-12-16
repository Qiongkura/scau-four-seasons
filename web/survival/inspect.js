// SPDX-License-Identifier: MIT
// Offline environment viewer for reproducible poses, e.g. survey.html#-127.7,-556,1.7,0,0
const opt=campusEnvironment(), exterior=document.getElementById('world'),interior=document.getElementById('inside');
let rooms;
const ready=openWorld(exterior,opt).then(renderer=>{
 const land=renderer.land;
 window.inspectSite=(x,y,h,yaw,pitch,mins=560,weather='晴',rig=1)=>{
    opt.weather=weather;
    exterior.hidden=false;interior.hidden=true;
    const f=[Math.sin(yaw*rad)*Math.cos(pitch*rad),Math.cos(yaw*rad)*Math.cos(pitch*rad),-Math.sin(pitch*rad)];
    const z=survivalSurface(x,y,land)+h;
    renderer.draw([x+f[0]*15,y+f[1]*15,z+f[2]*15,15,yaw,pitch],0,false,rig,mins);
    return {x,y,z,yaw,pitch,clear:rideClear(x,y,land),correction:land.delta(x,y)};
 };
 window.inspectRoom=(type,name)=>{
    renderer.rest();exterior.hidden=true;interior.hidden=false;
    rooms??=interiorView(interior);
    const room=buildSurvivalRoom(type,name);
    rooms.set(room);
    rooms.draw([room.spawn[0],room.spawn[1],1.59],room.spawn[2],5,560);
    return [room.spawn,room.use,room.exit,(room.indices?.length||room.triangles.length/10)/3];
 };
 function inspectHash(){
   const view=location.hash.slice(1).split(',');
   if(view[0]&&isNaN(+view[0]))inspectRoom(view[0]);
   else inspectSite(...(view.length>=5?view.map(Number):[-142.44,-559.55,6.195,.244/rad,.064/rad,560]),'晴',0);
 }
 window.addEventListener('hashchange',inspectHash);
 inspectHash();
 return renderer;
});
