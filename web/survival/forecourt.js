// SPDX-License-Identifier: MIT
// Five: the existing survey mesh has a lamp post on the stone path.
// Keep all three components together and refit the foot to the lawn.
function fitWestLamp(land,mesh,groups){
 const g=groups[262];
 if(!g||g[0]<216)return;
 const start=groups.slice(0,262).reduce((s,g)=>s+g[0],0)*14;
 const view=new DataView(mesh.buffer,mesh.byteOffset,mesh.byteLength);
 const at=(i,k)=>g[2+k]+g[k+5]*view.getInt16(i+2*k,true);
 const verts=[];
 let lo=Infinity;
 for(let i=start;i<start+216*14;i+=14){
   const x=at(i,0),y=at(i,1);
   if(x< -952.54||x> -951.38||y< -24.47||y> -24.12)continue;
   verts.push(i);lo=Math.min(lo,at(i,2));
 }
 if(verts.length!==108)return;
 const offset=Math.round(-4.35/g[6]),z=Math.round((land.height(-951.475,-24.24+offset*g[6])-.055-lo)/g[7]);
 for(const i of verts){
   view.setInt16(i+2,view.getInt16(i+2,true)+offset,true);
   view.setInt16(i+4,view.getInt16(i+4,true)+z,true);
 }
}
// Low clipped shrubs either side of the entrance, informed by the university
// film. Spacing and dimensions estimated from the stair width.
function fiveGarden(terrain){
 const data=[];
 let seed=227;
 const rnd=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 for(const side of [-1,1])for(let i=0;i<12;i++){
   const along=i*.57, x=-941.3-along+side*.50,y=-22.36+side*6.6-along*.073;
   const z=terrain.height(x,y),h=.51+rnd()*.12;
   function point(a,b){
     const X=Math.sin(a)*Math.cos(b),Y=Math.sin(a)*Math.sin(b),Z=Math.cos(a);
     const r=.46+rnd()*.08,light=.72+.25*rnd()+.24*Z;
     return [x+X*r,y+Y*r,z+.21+h*.9*Z,43*light,68*light,32*light,0,X,Y,Z];
   }
   let prev;
   for(let row=0;row<=7;row++){
     const ring=Array.from({length:12},(_,j)=>point(.005+row*.38,j*Math.PI/6));
     if(prev)for(let j=0;j<12;j++){
       const k=(j+1)%12;
       data.push(...prev[j],...ring[j],...ring[k],...prev[j],...ring[k],...prev[k]);
     }
     prev=ring;
   }
   // Tangent twig planes use the diffuse + cutout pair packed in R60.1.
   for(let k=0;k<140;k++){
     const a=Math.acos(rnd()*1.46-.46),b=k*2.39996,ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b);
     const X=sa*cb,Y=sa*sb,len=.13+.087*rnd(),r=.514+.064*rnd(),shade=.68+.28*rnd()+.1*ca;
     const vertex=(u,v)=>[x+r*X+len*(-sb*u+ca*cb*v),y+r*Y+len*(cb*u+ca*sb*v),
       z+.21+(r+(h-.57)*.63)*ca-len*sa*v,85+84*u,127+125*v,shade*225,36,X,Y,ca];
     const p=vertex(-1,-1),q=vertex(1,-1),s=vertex(-1,1),t=vertex(1,1);
     data.push(...p,...q,...t,...t,...s,...p);
   }
 }
 return data;
}
// R60.1's teaching building A curtain wall grid, railings and tread strips.
// World-space points are relative to (734,283,12) in millimetres.
function qilinHardware(land,bytes){
 const b=new DataView(bytes),z=land.anchor(734,283);
 let total=0;
 for(let i=0;i<bytes.byteLength;){
   const n=b.getUint32(i,true);
   if(!n||i+8+n*18>bytes.byteLength)throw Error('Invalid Teaching 5 mesh');
   total+=n;i+=8+n*18;
 }
 const data=new Float32Array(total*30);
 let v=0;
 for(let i=0;i<bytes.byteLength;){
   const count=b.getUint32(i,true),rgb=[b.getUint8(i+4),b.getUint8(i+5),b.getUint8(i+6)].map(c=>c/255);
   i+=8;
   for(let j=0;j<count;j++){
     const pt=[];
     for(let k=0;k<3;k++,i+=6)pt.push([734+b.getInt16(i,true)*.001,283+b.getInt16(i+2,true)*.001,z+12+b.getInt16(i+4,true)*.001]);
     const n=cross(subtract(pt[1],pt[0]),subtract(pt[2],pt[0])),len=Math.hypot(...n);
     if(len<1e-8)continue;
     for(const p of pt){
       data.set(p,v);data.set(rgb,v+3);
       for(let a=0;a<3;a++)data[v+7+a]=n[a]/len;
       v+=10;
     }
   }
 }
 return {data:data.subarray(0,v),center:[734,283,12+z],r:51};
}
