// SPDX-License-Identifier: MIT
// Local coordinates are (east,north), the plan image uses (east,south).
function drawNetwork(ctx,x,y,radius,zoom,layer,mini=false){
 const rows=campusRoads.nearby(x,y,radius);
 const paths=r=>layer==='osm'?r.raw:r.xy;
 ctx.save();ctx.scale(1,-1);ctx.lineJoin=ctx.lineCap='round';
 const thin=mini?.85:1.3;
 for(const walk of [true,false]){
  for(const r of rows){
   if(!!r.walk!==walk)continue;
   ctx.lineWidth=Math.max(thin/zoom,walk?r.width*.65:r.width*.84);
   ctx.strokeStyle=walk?(r.kind==='steps'?'#ffad71':'#f9d78e'):mini?'#b7ede3':'#7edcc9';
   if(walk&&zoom>1)ctx.setLineDash([2.4/zoom,2/zoom]);
   traceRoad(ctx,paths(r));ctx.setLineDash([]);
  }
 }
 if(zoom>.85)for(const r of rows){
  if(!r.oneway||r.walk)continue;
  const p=paths(r);
  ctx.fillStyle='#205d54';
  for(let i=1;i<p.length;i++){
   const [a,b]=p[i-1],[u,v]=p[i],len=Math.hypot(u-a,v-b)*zoom;
   if(len<23)continue;
   const n=Math.ceil(len/100);
   for(let j=0;j<n;j++){
    const t=(j+.5)/n;
    roadArrow(ctx,a+(u-a)*t,b+(v-b)*t,Math.atan2(v-b,u-a),Math.min(7/zoom,r.width*.65),12/zoom);
   }
  }
 }
 ctx.restore();
 if(mini)return;
 const labels=[],seen=new Set();
 function label(name,a,b,color){
  const w=ctx.measureText(name).width+12;
  if(labels.some(([u,v,width])=>Math.abs(a-u)*zoom<(w+width)/2&&Math.abs(b-v)*zoom<22))return;
  labels.push([a,b,w]);ctx.strokeStyle='#173830';ctx.fillStyle=color;
  ctx.strokeText(name,a,-b);ctx.fillText(name,a,-b);
 }
 ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';ctx.lineWidth=4/zoom;
 ctx.font='600 '+14/zoom+'px "Microsoft YaHei",sans-serif';
 const extent=ctx.canvas.width/ctx.canvas.height;
 const visible=(a,b)=>Math.abs(a-x)<radius*extent/Math.hypot(1,extent)*.9&&Math.abs(b-y)<radius/Math.hypot(1,extent)*.9;
 for(const [name,a,b] of [['茶山牌坊门',-134,-541],['西南门',-684,-487],['紫荆桥',433,-482],['教五',679,385],['图书馆',-490,-51],['启林北',1190,593],['红满堂',-683,-163],['教四',620,-564],['五号楼',-953,-22],['宁荫湖',-521,298]]){
  if(visible(a,b))label(name,a,b,'#ffe0a7');
 }
 ctx.font='500 '+13/zoom+'px "Microsoft YaHei",sans-serif';
 if(zoom>.38){
  const candidates=[];
  for(const r of rows){
   if(!r.name||r.walk)continue;
   const p=paths(r);
   for(let i=1;i<p.length;i++){
    const [a,b]=p[i-1],[u,v]=p[i];
    const len=Math.hypot(a-u,b-v);
    if(len*zoom<25)continue;
    for(let t of [.5,.25,.75]){
     const xx=a+t*(u-a),yy=b+t*(v-b);
     if(visible(xx,yy))candidates.push({name:r.name,x:xx,y:yy,rank:len-.36*Math.hypot(x-xx,y-yy)});
    }
   }
  }
  for(const c of candidates.sort((a,b)=>b.rank-a.rank)){
   if(seen.has(c.name))continue;
   const prev=labels.length;
   label(c.name.replace('（非正式名称）','*'),c.x,c.y,'#f5fffc');
   if(prev!==labels.length)seen.add(c.name);
  }
 }
 ctx.restore();
}

(()=>{
 const modal=$('roadDialog'),canvas=$('roadCanvas'),ctx=canvas.getContext('2d');
 let x=0,y=0,zoom=1,layer='model',drag=null;
 const layers=$$('#roadLayers button');
 const issues={};
 const notes={base:'原版静态地图',osm:'原始中心线，门洞处可与模型冲突',model:'牌坊门已对齐门洞，宽度与标线为估算'};
 function paint(){
  if(!modal.open)return;
  const w=canvas.clientWidth,h=canvas.clientHeight,dpr=Math.min(2,devicePixelRatio);
  if(!w||!h)return;
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
   canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  }
  const radius=.5*Math.hypot(w,h)/zoom;
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.fillStyle='#233d35';ctx.fillRect(0,0,w,h);
  ctx.save();ctx.translate(w/2,h/2);ctx.scale(zoom,zoom);ctx.translate(-x,y);
  if(routeImage.naturalWidth)ctx.drawImage(routeImage,-1728,-1248);
  if(layer!=='base'){
   ctx.fillStyle='#081c1994';ctx.fillRect(x-radius,-y-radius,2*radius,2*radius);
   drawNetwork(ctx,x,y,radius,zoom,layer);
   if($('roadIssues').checked){
    issues[layer]??=blockedRoads(campusRoads.ways,(a,b)=>rideClear(a,b,renderer.land),layer==='osm');
    ctx.save();ctx.scale(1,-1);ctx.lineCap='round';ctx.lineWidth=Math.max(3/zoom,1.2);
    ctx.strokeStyle='#ff5669';
    for(const hit of issues[layer])traceRoad(ctx,hit.xy);
    ctx.restore();
   }
  }
  if(cycle){
   ctx.translate(cycle.x,-cycle.y);ctx.scale(1/zoom,1/zoom);ctx.rotate(cycle.yaw*rad);
   ctx.fillStyle='#22abff';ctx.strokeStyle='white';ctx.lineWidth=2.5;ctx.lineJoin='round';
   ctx.beginPath();ctx.moveTo(0,-13);ctx.lineTo(10,10);ctx.lineTo(0,6);ctx.lineTo(-10,10);ctx.closePath();ctx.fill();ctx.stroke();
  }
  ctx.restore();
  const step=[5,10,20,50,100,200,500,1000].find(v=>v*zoom>=42)||1000;
  ctx.fillStyle='#102a24dc';ctx.fillRect(12,h-39,step*zoom+20,30);
  ctx.strokeStyle=ctx.fillStyle='#fff';ctx.lineWidth=1.5;
  traceRoad(ctx,[[22,h-19],[22,h-15],[22+step*zoom,h-15],[22+step*zoom,h-19]]);
  ctx.font='12px system-ui';ctx.fillText(step+' m',22,h-22);
  $('roadIssues').disabled=layer==='base';
  $('roadNote').textContent=layer!=='base'&&$('roadIssues').checked?'红色表示中心线碰到模型障碍，未检查桥隧和步道':notes[layer]+' · '+roadSource.source.retrieved;
  $('roadLegend').hidden=layer==='base';
  for(const b of layers)a11y(b,b.dataset.layer===layer);
 }
 function focus(a,b,z){x=clamp(a,-1728,1728);y=clamp(b,-960,1248);zoom=clamp(z,.075,14);paint()}
 function here(){if(cycle)focus(cycle.x,cycle.y,Math.min(3,canvas.clientWidth/150,canvas.clientHeight/180))}
 $('roadOpen').onclick=()=>{
  releaseMotion();panelSun(false);stopAuto();
  layer=campusRoads.enabled?'model':'base';modal.showModal();here();
 };
 $('roadClose').onclick=()=>modal.close();
 modal.onclick=e=>{if(e.target===modal)modal.close()};
 modal.onclose=()=>{drag=null;rideHUD();request()};
 $('roadGate').onclick=()=>focus(-134,-481,Math.min(canvas.clientWidth/200,canvas.clientHeight/240));
 $('roadWest').onclick=()=>focus(-684,-405,Math.min(canvas.clientWidth/200,canvas.clientHeight/270));
 $('roadMe').onclick=here;
 $('roadAll').onclick=()=>focus(0,60,Math.min(canvas.clientWidth/3250,canvas.clientHeight/1850));
 $('roadPlus').onclick=()=>focus(x,y,zoom*1.5);
 $('roadIssues').onchange=paint;
 $('roadMinus').onclick=()=>focus(x,y,zoom/1.5);
 $('roadSwitch').onchange=e=>{
  campusRoads.enabled=e.target.checked;layer=campusRoads.enabled?'model':'base';paint();request();
 };
 for(const b of layers)b.onclick=()=>{layer=b.dataset.layer;paint()};
 canvas.onwheel=e=>{
  e.preventDefault();
  const next=clamp(zoom*Math.exp(-.0015*e.deltaY),.075,14);
  const delta=1/zoom-1/next;
  focus(x+(e.offsetX-canvas.clientWidth/2)*delta,y-(e.offsetY-canvas.clientHeight/2)*delta,next);
 };
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,x,y,e.pointerId]};
 canvas.onpointermove=e=>{
  if(drag&&drag[4]===e.pointerId)focus(drag[2]-(e.clientX-drag[0])/zoom,drag[3]+(e.clientY-drag[1])/zoom,zoom);
 };
 canvas.onlostpointercapture=e=>{if(drag&&drag[4]===e.pointerId)drag=null};
 new ResizeObserver(paint).observe(canvas);
 routeImage.addEventListener('load',paint);
})();
