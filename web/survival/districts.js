// SPDX-License-Identifier: MIT
// DS01 layout from KevinYoung-Kw/scau-four-seasons, web ea6c3c1, src/gl.js.
// Preserve all quantized vertices, color/material codes and normal bytes. Move
// each origin and its culling sphere together, never drape windows onto soil.
function survivalDistricts(raw,manifest,terrain){
  const view=new DataView(raw),end=8+view.getUint32(4,true),n=(raw.byteLength-end)/14;
  if(view.getUint32(0)!==0x44533031||manifest.format!=='DS01'||end<10||
     !Number.isInteger(n/3)||n<=0||n>3000000)throw Error('Invalid DS01 mesh');
  const groups=JSON.parse(new TextDecoder().decode(new Uint8Array(raw,8,end-8)));
  // Old R74 pads.csv datum plus the corresponding rigid wall shift in
  // terrain.gz. Window courses share a floor even where the verge slopes.
  const bases={
    'chashan-north':3.354-.598,
    'huashan-wood':11.533-3.944,
    'huashan-teach1':11.990-4.60,
    'huashan-teach2':12.115-4.23,
    'yanshan-liuyi':terrain.liuyi.level,
    'yanshan-store':terrain.liuyi.level
  };
  const sites=Object.entries(manifest.sites);
  if(groups.length!==sites.length||groups.length!==Object.keys(bases).length)
    throw Error('District manifest mismatch');
  let count=0;
  for(const [i,g] of groups.entries()){
    const [id,site]=sites[i],shift=bases[id]-site.base;
    if(!Number.isFinite(shift)||g.length!==12||!g.every(Number.isFinite)||
       g[0]!==3*site.triangles||g[11]<=0)throw Error('Invalid district '+id);
    g[4]+=shift;g[10]+=shift;
    count+=g[0];
  }
  if(count!==n)throw Error('District vertex count mismatch');
  const packed=new Uint8Array(n*14),columns=new Uint8Array(raw,end);
  for(let i=0;i<14;i++){
    let p=i;
    for(let j=i*n,last=j+n;j<last;j++,p+=14)packed[p]=columns[j];
  }
  return {groups,packed};
}

// A saved rider may have stopped inside a newly built stand. Keep identities,
// heading and batteries. Only move obstructed positions, once, to dry ground.
function recoverLiuyiSave(s,land){
  const rider=s.fleet.find(b=>b.id===s.rider);
  const points=[s.outside,...s.fleet.filter(b=>b!==rider)];
  for(const p of points){
    if(!liuyiBlocked(p.x,p.y))continue;
    search:for(let step=1;step<=32;step++)for(let i=0;i<16;i++){
      const x=p.x+step*.5*Math.cos(i*Math.PI/8),y=p.y+step*.5*Math.sin(i*Math.PI/8);
      if(!survivalClear(x,y,land)||survivalZone(x,y)==='water')continue;
      if(points.some(q=>q!==p&&Math.hypot(x-q.x,y-q.y)<2.35))continue;
      if([[1,0],[-1,0],[0,-1],[0,1]].some(([dx,dy])=>!survivalClear(x+dx,y+dy,land)))continue;
      p.x=x;p.y=y;
      if(rider&&p===s.outside){rider.x=x;rider.y=y}
      break search;
    }
  }
}
if(typeof module!=='undefined')module.exports={survivalDistricts};
