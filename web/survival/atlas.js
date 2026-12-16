// SPDX-License-Identifier: MIT
// North is up. The two maps share a georeferenced drawing and A* track.
const symbols={
 bike:'M8.5 16a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0ZM22.5 16a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0ZM5 16l4-8 4 8H5Zm8 0 4-8H9M7 5h4m-2 0v3m10 8L16 4h-3',
 food:'M4 3v5q0 3 3 3t3-3V3M7 3v18M19 21V3q-5 2-5 10h5',
 medical:'M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z',
 dorm:'M3 6v14m0-4h18v4m0-4v-4q0-2-3-2h-6v6M6 10h3v3H6Z',
 library:'M12 6q-4-3-10-2v15q6-1 10 2q4-3 10-2V4q-6-1-10 2v15',
 map:'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3ZM9 3v15m6-12v15',
 bag:'M9 6V4q3-3 6 0v2M4 19v-7q0-6 6-6h4q6 0 6 6v7q0 2-2 2H6q-2 0-2-2ZM8 18v-4h8v4M10 10h4',
 energy:'M14 2 4 14h7l-1 8 10-12h-7Z',
 heart:'M12 21 4 13C-3 5 8 0 12 7c4-7 15-2 8 6Z',
 arrow:'M3 12h17m-7-7 7 7-7 7',close:'M6 6l12 12m0-12L6 18',pause:'M8 5v14m8-14v14',
 sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 2v2m10 8h-2m-8 10v-2M2 12h2m1-7 1.5 1.5M19 5l-1.5 1.5M5 19l1.5-1.5M19 19l-1.5-1.5',
 moon:'M20 16A9 9 0 0 1 8 4a9 9 0 1 0 12 12Z',
 cloud:'M6 17a4 4 0 0 1 0-8 6 6 0 0 1 12 0 4 4 0 0 1 0 8Z',
 rain:'M6 14a4 4 0 0 1 0-8 6 6 0 0 1 11 1 4 4 0 0 1 1 7ZM8 17l-1 3m6-3-1 3m6-3-1 3',
 light:'M8 21v-9L5 7V3h14v4l-3 5v9ZM5 7h14m-7 8v-1',
 flag:'M5 22V4q4-3 8-1t7 0v10q-3 2-7 0t-8 1',
 exit:'M12 4H4v16h8m-1-8h10l-4-4m4 4-4 4'
};
const category={
 food:{name:'餐食',use:'搜集食物',color:'#c86939'},medical:{name:'校医院',use:'领取药包',color:'#b54d63'},
 library:{name:'图书馆',use:'学习技能',color:'#487a9e'},dorm:{name:'宿舍',use:'休息一晚',color:'#3d715d'},
 bike:{name:'车辆',use:'到车旁取车',color:'#1677af'}
};
function icon(key){return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+symbols[key]+'"/></svg>'}
function atlasPainter(){
 const sheet=document.createElement('canvas'),c=sheet.getContext('2d');
 sheet.width=4704;sheet.height=2880;
 c.fillStyle='#e1e3d7';c.fillRect(0,0,sheet.width,sheet.height);
 c.scale(1.5,-1.5);c.translate(1568,-1120);c.lineCap=c.lineJoin='round';
 function line(ctx,xy){ctx.beginPath();for(const pt of xy)ctx.lineTo(pt[0],pt[1])}
 function fill(key,color,edge,size){
   c.fillStyle=color;
   for(const xy of mapShapes[key]){
     line(c,xy);c.closePath();c.fill();
     if(edge){c.strokeStyle=edge;c.lineWidth=size;c.stroke()}
   }
 }
 fill('context_buildings','#d4d5cd');
 fill('boundary','#cbdcc0','#a4bd9e',2.2);
 fill('land','#a5c79d');fill('sport','#daccae');
 for(const key of ['context_water','water'])fill(key,'#87bec8','#74b0ba',2);
 for(const edge of [true,false])for(const r of campusRoads.ways){
   line(c,r.xy);c.lineWidth=Math.max(r.width,r.walk?2:5)+(edge?2:0);
   c.strokeStyle=edge?'#bbc3ad':r.walk?'#f0e8ce':'#fffdf5';c.stroke();
 }
 fill('buildings','#dfd5c3','#b1a995',1);
 const glyphs=Object.fromEntries(Object.keys(category).map(t=>[t,new Path2D(symbols[t])]));
 glyphs.energy=new Path2D(symbols.energy);
 return (canvas,p,selected,track,small=false,filter='',fleet=[])=>{
   const w=canvas.clientWidth,h=canvas.clientHeight;
   if(!w||!h)return [];
   const dpr=Math.min(2,window.devicePixelRatio||1);
   if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
     canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
   }
   const g=canvas.getContext('2d'),s=small?.68:Math.min(w/3030,h/1710);
   const ox=w/2-s*(small?p.x:0),oy=h/2+s*(small?p.y:102);
   const px=x=>ox+x*s,py=y=>oy-y*s;
   g.setTransform(dpr,0,0,dpr,0,0);g.lineCap=g.lineJoin='round';
   g.fillStyle='#e1e3d7';g.fillRect(0,0,w,h);
   g.drawImage(sheet,px(-1568),py(1120),3136*s,1920*s);
   if(!small){
     g.textAlign='center';g.font='bold 13px "Microsoft YaHei",sans-serif';
     for(const [name,x,y] of [['启 林 北',1280,744],['启 林 南',1000,-5],['泰 山',1028,-520],['五 山 本 部',-620,176],['华 山',-1230,595],['南 门',-131,-678]]){
       g.lineWidth=3;g.strokeStyle='#e7ecdf';g.strokeText(name,px(x),py(y));g.fillStyle='#587261';g.fillText(name,px(x),py(y));
     }
   }
   if(track){
     line(g,track.xy.map(([x,y])=>[px(x),py(y)]));
     g.strokeStyle='#fff9ea';g.lineWidth=5;g.stroke();g.strokeStyle='#d06332';g.lineWidth=2.8;g.stroke();
   }
   const pins=[];
   const places=small||filter==='bike'?[...fleet,...survivalSites]:survivalSites;
   const list=places.filter(o=>!filter||o.type===filter||o.id===selected).sort((a,b)=>(a.id===selected)-(b.id===selected));
   for(const site of list){
     const active=site.id===selected;
     let x=px(site.x),y=py(site.y);
     if(small&&(x<0||y<0||x>w||y>h))continue;
     const r=small?8:active?17:w<550?9:13;
     g.save();g.translate(x,y);
     if(active){g.beginPath();g.arc(0,0,r+3.5,0,7);g.fillStyle='#ffbf61';g.fill()}
     g.beginPath();g.arc(0,0,r,0,7);g.fillStyle=site.kind==='pedal'?'#8a5a1a':category[site.type].color;g.fill();g.strokeStyle='#fff';g.lineWidth=1.7;g.stroke();
     g.scale(r/16,r/16);g.translate(-12,-12);g.lineWidth=2.3;g.stroke(glyphs[site.kind==='blue'?'energy':site.type]);g.restore();
     pins.push({x,y,site});
   }
   g.save();g.translate(px(p.x),py(p.y));g.rotate(p.yaw*rad);
   g.beginPath();g.arc(0,0,13,0,7);g.fillStyle='#f7ffef88';g.fill();
   line(g,[[0,-12],[8,9],[0,5],[-8,9]]);g.closePath();g.lineWidth=2.5;g.strokeStyle='white';g.stroke();g.fillStyle='#174c47';g.fill();g.restore();
   return pins;
 };
}
