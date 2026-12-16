// SPDX-License-Identifier: MIT
// Local XY in metres. Keep the OSM traces intact for comparison.
// Only the approach to the two outer arch openings follows the model mask.
function buildRoadNetwork(source) {
 const circle=source.ways.find(r=>r.id===205482909);
 function joinCircle(x){
  const p=circle.xy;
  for(let i=1;i<p.length;i++){
   const [a,b]=p[i-1],[u,v]=p[i];
   if(b>-560&&v>-560&&x>=Math.min(a,u)&&x<=Math.max(a,u))return [x,b+(v-b)*(x-a)/(u-a)];
  }
  throw Error('牌坊门外道路有变化，请复核接入点');
 }
 const ways=source.ways.map(raw=>{
  const r={...raw};
  if(r.id===614119176){
   r.xy=r.outside?[joinCircle(-127.7),[-127.7,-546]]:
    [[-127.7,-546],[-127.7,-536],[-128.45,-522],...r.xy.slice(2)];
  }
  if(r.id===854849167){
   r.xy=r.outside?[[-141.5,-546],joinCircle(-141.5)]:
    [...r.xy.slice(0,2),[-139.75,-522],[-141.5,-536],[-141.5,-546]];
  }
  r.raw=raw.xy;
  const x=r.xy.map(p=>p[0]),y=r.xy.map(p=>p[1]);
  r.bounds=[Math.min(...x),Math.min(...y),Math.max(...x),Math.max(...y)];
  return r;
 });
 function nearby(x,y,radius){
  return ways.filter(({bounds:[a,b,c,d]})=>a<=x+radius&&b<=y+radius&&c>=x-radius&&d>=y-radius);
 }
 function nearest(x,y){
  let best=Infinity,road=null;
  for(const r of nearby(x,y,14)){
   if(!r.name||r.walk)continue;
   for(let i=1;i<r.xy.length;i++){
    const [a,b]=r.xy[i-1],dx=r.xy[i][0]-a,dy=r.xy[i][1]-b;
    const u=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)));
    const d=Math.hypot(x-a-u*dx,y-b-u*dy);
    if(d<best&&d<=r.width/2+3){best=d;road=r}
   }
  }
  return road;
 }
 return {ways,nearby,nearest,enabled:true};
}
// Sample the existing collision mask without clearing obstacles or joining grade-separated roads.
function blockedRoads(ways,clear,original=false){
 const hits=[];
 for(const r of ways){
  if(r.walk||r.separate)continue;
  const p=original?r.raw:r.xy;
  for(let i=1;i<p.length;i++){
   const [a,b]=p[i-1],[u,v]=p[i],n=Math.ceil(Math.hypot(u-a,v-b)*4);
   let start=null;
   for(let j=0;j<=n;j++){
    const t=j/n,x=a+(u-a)*t,y=b+(v-b)*t;
    const blocked=!clear(x,y);
    if(blocked&&!start)start=[x,y];
    if(start&&(!blocked||j===n)){
     hits.push({id:r.id,xy:[start,[x,y]]});start=null;
    }
   }
  }
 }
 return hits;
}
function traceRoad(ctx,path){
 ctx.beginPath();
 for(const [x,y] of path)ctx.lineTo(x,y);
 ctx.stroke();
}
function roadArrow(ctx,x,y,angle,width,length){
 ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(length,width);
 ctx.beginPath();ctx.moveTo(.5,0);ctx.lineTo(.05,.5);ctx.lineTo(.05,.15);
 ctx.lineTo(-.5,.15);ctx.lineTo(-.5,-.15);ctx.lineTo(.05,-.15);ctx.lineTo(.05,-.5);
 ctx.closePath();ctx.fill();ctx.restore();
}
// Small moving texture projected in world space. Red = pavement, green = lane paint.
// Canvas row 0 is south, the first row uploaded to WebGL. No height changes.
function roadSurfaceTile(gl,roads){
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false});
 const size=typeof streetInk==='function'?3072:1536,span=256;
 canvas.width=canvas.height=size;
 const slot=16;
 gl.activeTexture(gl.TEXTURE0+slot);
 gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 let origin=null;
 function update(eye){
  const x=Math.round(eye[0]/48)*48,y=Math.round(eye[1]/48)*48;
  if(origin&&origin[0]===x&&origin[1]===y)return origin;
  origin=[x,y];
  ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='black';ctx.fillRect(0,0,size,size);
  ctx.setTransform(size/span,0,0,size/span,size/2-x*size/span,size/2-y*size/span);
  const local=roads.nearby(x,y,span/2+12).filter(r=>!r.walk&&!r.separate&&!r.outside);
  ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle='#f00';
  for(const r of local){
   ctx.lineWidth=r.width;traceRoad(ctx,r.xy);
  }
  // Keep the original dashed markings on roads that already have them.
  ctx.lineCap='butt';ctx.strokeStyle=ctx.fillStyle='#ff0';
  // The gate mesh already has arrows at -552 and -533. Add one beyond the crossing.
  for(const r of local){
   if(![614119176,854849167].includes(r.id))continue;
   const at=-506;
   for(let i=1;i<r.xy.length;i++){
    const [a,b]=r.xy[i-1],[u,v]=r.xy[i];
    if(at<=Math.min(b,v)||at>=Math.max(b,v))continue;
    roadArrow(ctx,a+(u-a)*(at-b)/(v-b),at,Math.atan2(v-b,u-a),1.15,3.6);
   }
  }
  if(typeof streetInk==='function')streetInk(ctx,x,y,span);
  gl.activeTexture(gl.TEXTURE0+slot);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,canvas);
  gl.generateMipmap(gl.TEXTURE_2D);
  return origin;
 }
 return {update,slot};
}
