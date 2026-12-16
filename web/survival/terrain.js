// SPDX-License-Identifier: MIT
// One surface for rendering, collision and camera motion. Coordinates are
// local east/north metres. terrain.gz stores Wushan terrain and facade offsets.
function makeTerrain(original, bytes, streetSurface=typeof rideSurface==='function'?rideSurface:null) {
  const [nx,ny,x0,y0,format,scale]=new Uint16Array(bytes,0,6);
  const count=format&32768?3:2,step=format&32767;
  const size=12+nx*ny*2*count;
  if(bytes.byteLength<size || step!==2 || scale!==500)throw Error('Invalid terrain');
  const src=new Int16Array(bytes,12,nx*ny*count);
  const rigidPatch={};
  const trees=new Map();
  let foundations=null;
  const doors=[],doorCells=new Map(),doorKey=(x,y)=>Math.floor(x/12)*4096+Math.floor(y/12);
  if(bytes.byteLength>size){
    let p=size;
    const view=new DataView(bytes);
    for(const id of ['walls','urban','urban_near']){
      const length=view.getUint32(p+4,true);
      if(length<8||length%8||p+length>bytes.byteLength)throw Error('Invalid facade heights');
      rigidPatch[id]=new DataView(bytes,p,length);p+=length;
    }
    if(p<bytes.byteLength){
      const stop=p+view.getUint32(p,true);
      for(p+=4;p<stop;p+=12){
        const x=view.getInt16(p,true),y=view.getInt16(p+2,true);
        const root=[view.getInt16(p+6,true)/10,view.getInt16(p+8,true)/10,view.getInt16(p+10,true)/1000];
        trees.set(x*65536+y,{z:view.getInt16(p+4,true)/100,root});
      }
    }
    if(p<bytes.byteLength){
      const num=view.getUint32(p,true);p+=4;
      for(let i=0;i<num;i++){
        const q=[];
        for(let j=0;j<7;j++,p+=8)q.push(view.getFloat64(p,true));
        doors.push(q);
        for(let x=-12;x<=12;x+=12)for(let y=-12;y<=12;y+=12){
          const key=doorKey(q[0]+x,q[1]+y);
          if(!doorCells.has(key))doorCells.set(key,[]);
          doorCells.get(key).push(q);
        }
      }
    }
    if(p<bytes.byteLength){
      const size=view.getUint32(p,true);p+=4;
      const groups=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,p,size)));p+=size;
      const data=new Uint8Array(bytes,p);
      if(groups.reduce((n,g)=>n+14*g[0],0)!==data.length)throw Error('Invalid R74 foundation groups');
      foundations={groups,data};
    }
  }
  const elevation=new Float32Array(nx*ny),anchors=new Float32Array(nx*ny),rises=new Float32Array(nx*ny);
  let off=0;
  for(const grid of [elevation,anchors,rises].slice(0,count)){
    for(let j=0;j<ny;j++){
      let val=0;
      for(let i=0;i<nx;i++) grid[j*nx+i]=(val+=src[off++])/scale;
    }
  }
  function sample(grid,x,y){
    const u=Math.min(nx-1,Math.max(0,(x+x0)/step));
    const v=Math.min(ny-1,Math.max(0,(y+y0)/step));
    const i=Math.min(nx-2,u|0),j=Math.min(ny-2,v|0),k=i+j*nx;
    const a=u-i,b=v-j;
    return (1-b)*(grid[k]+a*(grid[k+1]-grid[k]))+b*(grid[k+nx]+a*(grid[k+nx+1]-grid[k+nx]));
  }
  function ease(a,b,value){
    const t=Math.max(0,Math.min(1,(value-a)/(b-a)));
    return t*t*(3-2*t);
  }
  // R74-J anchors the upper landing. In the web edition the original
  // Teaching 5 plaza is one storey below it. Keep both ends of the 22
  // curved treads, with a continuous walking profile through their centres.
  function courtyard(x,y){return x>695&&x<783&&y>251&&y<349}
  function museum(x,y){return x> -951&&x< -871&&y> -66&&y<25}
  function museumSurface(x,y,h,ground){
    const u=x+927.89+.07245*(y+21.455);
    const v=Math.abs((y+21.455)-.07245*(x+927.89));
    const w=ease(-951,-930,x)*(1-ease(-889,-871,x))*(1-ease(24,43,v));
    const lower=Math.min(.48,Math.max(0,(u+.232)*.171))*(1-ease(18.35,20,v));
    const upper=Math.min(.76,Math.max(0,(u-4.53)*.236))*(1-ease(6.7,8,v));
    const steps=(lower+upper)*(1-ease(9,15,u));
    const deck=ground?-.028:steps;
    return h+w*(anchor(-917,-21)+deck-h);
  }
  const market=[[-354.5,-78.89],[-344.42,-89.27],[-328.35,-89.04],[-328.35,-77.21],[-338.71,-66.55],[-354.73,-66.71]];
  function plazaWeight(x,y){
    let d=10;
    for(let j=0;j<market.length;j++){
      const a=market[j],b=market[(j+1)%market.length],u=b[0]-a[0],v=b[1]-a[1];
      d=Math.min(d,(u*(y-a[1])-v*(x-a[0]))/Math.hypot(u,v));
    }
    return ease(-3.2,0,d);
  }
  function doorstep(x,y,h,ground){
    const near=doorCells.get(doorKey(x,y));
    if(!near)return h;
    for(const q of near){
      const [u,v,dx,dy,width,base]=q;
      const d=(x-u)*dx+(y-v)*dy;
      const s=Math.abs((x-u)*dy-(y-v)*dx);
      const limit=-.76-q.count*.31;
      if(d<limit-1.7||d>3||s>width*.5+1.6)continue;
      const w=ease(limit-1.7,limit+.06,d)*(1-ease(1.84,3,d))*(1-ease(width*.5-.18,width*.5+1.6,s));
      let surface=q.level+.09+.12*ease(-.62,-.35,d)+.03*ease(.02,.21,d);
      if(q.count&&d< -.605)surface+=q.rise*(d+.605)/.31;
      if(ground)surface=Math.min(h,q.level-.085);
      h+=w*(surface-h);
    }
    return h;
  }
  // The oval, poles, painted lines and new east stand share a level slab.
  // Its original red surface is 16 cm above the model origin.
  const liuyi={level:3.90};
  function trackEdge(x,y){
    return Math.hypot(x+284.75,Math.max(0,Math.abs(y-626.65)-42))-48;
  }
  function liuyiWeight(x,y){
    const stand=Math.max((Math.abs(x+234.28)-3.35)/7,(Math.abs(y-626.66)-42.6)/12);
    const store=Math.max((Math.abs(x+240.85)-6.9)/9,(Math.abs(y-705.62)-6.5)/10);
    // More room on the north bank. Finish blending before Ziwei Road.
    const width=7+13*ease(545,684,y);
    const track=Math.max((trackEdge(x,y)-.6)/width,(x+236)/10);
    return 1-ease(0,1,Math.min(track,stand,store));
  }
  function height(x,y){
    let h=sample(elevation,x,y);
    // The gate asphalt and coach are one fixed assembly. Keep the later
    // bridge grading mask from lifting the walking surface under its wheels.
    if(x> -161&&x< -108&&y> -576&&y< -496){
      const w=(1-ease(16,26,Math.abs(x+134.44)))*(1-ease(29,40,Math.abs(y+536)));
      h+=(.13-h)*w;
    }
    if(x> -354&&x< -222&&y>528&&y<738)h+=(liuyi.level-h)*liuyiWeight(x,y);
    if(x>499&&x<674&&y> -471&&y< -225)h=fieldLevel(x,y,h,false);
    if(y> -562&&y< -488&&x>619&&x<812){
      const d=Math.max(Math.abs(x-717)-89,Math.abs(y+523)-28);
      h+=(9.34-h)*(1-ease(0,3.9,d));
    }
    if(museum(x,y))h=museumSurface(x,y,h,false);
    if(courtyard(x,y)){
      const w=ease(695,714,x)*(1-ease(760,783,x))*ease(251,257,y)*(1-ease(318,349,y));
      const r=Math.hypot(Math.max(0,750.92-x),Math.max(0,y-273.604));
      const a=Math.atan2(y-273.604,750.92-x);
      const stairs=ease(-.12,.42,a)*(1-ease(1.01,1.61,a));
      const rise=Math.max(0,Math.min(3.51,(r-22.53)*.491))*stairs+3.46*ease(261,315,y)*(1-stairs);
      h+=w*(anchor(734,283)+rise-h);
    }
    if(x> -383&&x< -359&&y> -113&&y< -91){
      // Green Banyan's diagonal street entrance has three raised treads.
      const d=(x-y+271.91)*Math.SQRT1_2,s=(x+y+474.25)*Math.SQRT1_2;
      const w=(1-ease(3.4,5.8,Math.abs(s)))*ease(-4,-1,d)*(1-ease(1.7,4.4,d));
      const stair=8.98+Math.max(0,Math.min(.47,(d+.17)*.47));
      h+=w*(anchor(-373,-101)+stair-h);
    }
    if(x> -514&&x< -482&&y> -39&&y< -8){
      const u=x+498,v=y+22;
      const d=-.203*u+.979*v,s=.979*u+.203*v;
      const w=ease(-15,-10,d)*(1-ease(6,10,d))*(1-ease(4,10,Math.abs(s)));
      h+=w*(anchor(-498,-22)+.095-h);
    }
    if(x> -362&&x< -320&&y> -94&&y< -62){
      const w=plazaWeight(x,y);
      const d=(x+338.84)*.754+(y+77.09)*.657;
      const s=Math.abs((x+338.84)*.657-(y+77.09)*.754);
      const rise=Math.min(.46,Math.max(0,(d+.216)*.498))*(1-ease(2,4,s))*(1-ease(2.5,4,d));
      h+=w*(anchor(-341,-79)+12.212+rise-h);
    }
    return doorstep(x,y,h,false);
  }
  function delta(x,y){return height(x,y)-original.height(x,y)}
  function lift(x,y){return sample(rises,x,y)}
  function tree(x,y,z){
    const fit=trees.get(Math.round(x*10)*65536+Math.round(y*10));
    return fit&&fit.z===z?fit.root:[x,y,z+delta(x,y)];
  }
  function anchor(x,y){return sample(anchors,x,y)}
  // These existing raised assemblies include their own road, curb and paint.
  // Keep their relative placement, including coplanar elements in other cells.
  function entry(x,y){return x> -167&&x< -102&&y> -610&&y< -490}
  function admin(x,y){return x> -563&&x< -419&&y> -302&&y< -160}
  function bridge(x,y){return x>311&&x<555&&y> -500&&y< -466}
  function rigidShift(x,y){return entry(x,y)||admin(x,y)?0:anchor(x,y)}
  // Original deck top at the 18 shared cross sections. Keep all concrete
  // ribs, guard rails, paint and supports relative to that cross section.
  const originalDeck=[.155,1.035,2.295,3.665,5.005,6.22,7.205,7.9,8.26,8.25,7.88,7.18,6.18,4.965,3.615,2.25,1,.15];
  const axisY=x=>-483.92+.0118*(x-311);
  function topZ(x,y){
    const side=y>axisY(x);
    const t=Math.max(0,Math.min(17,(x-(side?310.95:311.48))*17/(side?244.6:243.52)));
    const i=Math.min(16,Math.floor(t));
    return originalDeck[i]+(t-i)*(originalDeck[i+1]-originalDeck[i]);
  }
  function bed(x,y,h){
    if(x<301||x>565||y< -512||y> -451)return h;
    const distance=Math.abs(y-axisY(x));
    const depth=(topZ(x,axisY(x))+.025)*ease(312,321,x)*(1-ease(545,554,x));
    const main=ease(355,397,x)*(1-ease(468,515,x));
    return h-depth*(1-ease(8,20,distance))*(.97+.03*main);
  }
  // The original running track, pitches and six courts have flat surfaces
  // and thin painted lines. Keep each set on a single rigid platform.
  function sports(x,y){
    if(x> -340&&x< -236&&y>536&&y<717)return liuyi.level-.16;
    if(x>505&&x<566&&y> -465&&y< -431)return 20;
    if((x>543&&x<668&&y> -430&&y< -271)||
       (x>566&&x<668&&y> -454&&y< -410)||
       (x>599&&x<668&&y> -269&&y< -231))return 16;
    return 0;
  }
  function fieldLevel(x,y,h,under){
    const court=Math.max(Math.abs(x-535.5)-28.5,Math.abs(y+448.5)-15.5);
    const track=Math.min(
      Math.max(Math.abs(x-605.5)-62.5,Math.abs(y+350.5)-79.5),
      Math.max(Math.abs(x-617)-50,Math.abs(y+433)-21),
      Math.max(Math.abs(x-633.5)-34.5,Math.abs(y+250)-19));
    const surface=under ? .025 : .16;
    h+=(16+surface-h)*(1-ease(0,5,track));
    return h+(20+surface-h)*(1-ease(0,5,court));
  }
  function roadZ(x,y,h){
    if(x> -336&&x< -233&&y>533&&y<720)
      h-=.13*(1-ease(-.25,2.5,trackEdge(x,y)));
    if(museum(x,y))h=museumSurface(x,y,sample(elevation,x,y),true);
    if(x> -960&&x< -928&&y> -27.5&&y< -17.5)return h-.028;
    if(x> -362&&x< -320&&y> -94&&y< -62){
      const w=plazaWeight(x,y),base=sample(elevation,x,y);
      return base+w*(anchor(-341,-79)+12.18-base);
    }
    if(doorCells.has(doorKey(x,y)))h=doorstep(x,y,sample(elevation,x,y),true);
    // The base lawn under Zijing spans the upper deck in plan view.
    // Do not drape the lower surface up and over the viaduct.
    if(x>300&&x<671&&y> -513&&y< -225){
      if(x>499&&x<674&&y> -471&&y< -225)h=fieldLevel(x,y,sample(elevation,x,y),true);
      h=bed(x,y,h);
    }
    // Allow the existing urban paving and nosings to carry the footfall.
    if(x> -514&&x< -482&&y> -39&&y< -8)return sample(elevation,x,y);
    if(x> -383&&x< -359&&y> -113&&y< -91){
      const d=(x-y+271.91)*Math.SQRT1_2,s=(x+y+474.25)*Math.SQRT1_2;
      const w=(1-ease(3.6,6,Math.abs(s)))*ease(-4,-1,d)*(1-ease(2,5,d));
      return h+w*(anchor(-373,-101)+8.944-h);
    }
    if(courtyard(x,y)){
      const r=Math.hypot(750.92-x,y-273.604);
      const a=Math.atan2(y-273.604,750.92-x);
      const w=ease(.30,.42,a)*(1-ease(1.01,1.13,a))*ease(22,22.7,r)*(1-ease(29.6,30.8,r));
      return h-.142*w;
    }
    return h-((entry(x,y)||admin(x,y)) ? .018 : 0);
  }
  // Ground triangles can span 46 m. Subdivide shared long edges at identical
  // integer midpoints, replacing only the large surface facets. Ground vertices
  // then sample exactly the same field used for the camera, not its old mesh.
  function ground(packed,groups){
    const src=new DataView(packed.buffer,packed.byteOffset,packed.byteLength);
    let out=new Uint8Array(packed.length*3);
    let dest=new DataView(out.buffer),read=0,write=0;
    const max=8;
    let g,kind;
    function emit(a,b,c,projected=false){
      if(write+42>out.length){
        const grown=new Uint8Array(out.length*2);
        grown.set(out);out=grown;dest=new DataView(out.buffer);
      }
      for(let i=0;i<3;i++){
        const q=i===0?a:i===1?b:c;
        const iz=Math.round((q[2]-g[4])/g[7]);
        if(iz>32767||iz< -32768)throw Error('Ground extent overflow');
        dest.setInt16(write,q[0],true);
        dest.setInt16(write+2,q[1],true);
        dest.setInt16(write+4,iz,true);
        dest.setUint32(write+6,src.getUint32(read+6,true),true);
        dest.setUint32(write+10,src.getUint32(read+10,true),true);
        if(projected){
          const x=q[0]*g[5]+g[2],y=q[1]*g[6]+g[3];
          const u=(height(x-1,y)-height(x+1,y))*.5,v=(height(x,y-1)-height(x,y+1))*.5;
          const k=127/Math.sqrt(1+u*u+v*v);
          dest.setInt8(write+10,Math.round(u*k));
          dest.setInt8(write+11,Math.round(v*k));
          dest.setInt8(write+12,Math.round(k));
        }
        write+=14;
      }
    }
    function edge(a,b){
      const dx=(a[0]-b[0])*g[5],dy=(a[1]-b[1])*g[6];
      // Choose refinement from the shared edge itself. The two triangles
      // touching this edge then agree even at the boundary of a forecourt.
      const x=(a[0]+b[0])*.5*g[5]+g[2],y=(a[1]+b[1])*.5*g[6]+g[3];
      let d=Math.min(Math.max(Math.abs(x-735)-18,Math.abs(y-289)-16),
                     Math.max(Math.abs(x+234.28)-5,Math.abs(y-626.66)-44),
                     Math.max(Math.abs(x+240.85)-8,Math.abs(y-705.62)-8),
                     Math.max(Math.abs(x+373)-6,Math.abs(y+101)-5),
                     Math.max(Math.abs(x+942)-19,Math.abs(y+22)-8),
                     Math.max(Math.abs(x+342)-14,Math.abs(y+78)-12));
      if(y>500&&y<756&&x> -374&&x< -208)
        d=Math.min(d,Math.abs(trackEdge(x,y))+3);
      if(y< -215&&x> -94&&x<832){
        const main=Math.max(Math.abs(y+483)-8,Math.abs(x-365)-441);
          const pitches=Math.max(Math.abs(y+350)-119,Math.abs(x-585)-78);
          const campusEdge=Math.max(Math.abs(y+522)-28,Math.abs(x-626)-3);
          d=Math.min(d,main+11,pitches+11,campusEdge);
      }
      const near=doorCells.get(doorKey(x,y));
      if(near)for(const q of near)d=Math.min(d,2.1*(Math.hypot(x-q[0],y-q[1])-3));
      const length=dx*dx+dy*dy;
      if(d>=26)return length>max*max?length:0;
      const threshold=.88+7.12*ease(0,26,d);
      return length>threshold*threshold?length:0;
    }
    function split(a,b,c,depth=0){
      const ab=edge(a,b),bc=edge(b,c),ca=edge(c,a);
      if(Math.max(ab,bc,ca)===0||depth>=20){emit(a,b,c,true);return}
      if(bc>ab&&bc>=ca){const v=a;a=b;b=c;c=v}
      else if(ca>ab&&ca>bc){const v=c;c=b;b=a;a=v}
      const u=Math.round((a[0]+b[0])*.5),v=Math.round((a[1]+b[1])*.5);
      const px=u*g[5]+g[2],py=v*g[6]+g[3];
      const mid=[u,v,roadZ(px,py,height(px,py))];
      split(a,mid,c,depth+1);
      split(mid,b,c,depth+1);
    }
    for(g of groups){
      const begin=write,limit=read+g[0]*14;
      for(;read<limit;read+=42){
        kind=packed[read+9];
        const tri=[];
        let lo=Infinity,hi=-Infinity,maxDelta=0;
        for(let i=0;i<3;i++){
          const p=read+14*i,u=src.getInt16(p,true),v=src.getInt16(p+2,true);
          const px=u*g[5]+g[2],py=v*g[6]+g[3];
          const z=src.getInt16(p+4,true)*g[7]+g[4];
          const h=height(px,py),dz=h-original.height(px,py);
          const rel=z+dz-h;
          lo=Math.min(lo,rel);hi=Math.max(hi,rel);
          maxDelta=Math.max(Math.abs(dz),maxDelta);
          tri.push([u,v,z,h,dz,px,py]);
        }
        const col=packed[read+6];
        const pad=kind===0&&sports(tri[0][5],tri[0][6]);
        if(pad&&col!==174&&col!==170&&col!==181&&col!==226){
          // The old running-lane paint was raised 11–14 cm. Keep a small
          // depth bias on flat markings without moving goal posts or frames.
          const paint=pad===liuyi.level-.16&&(col===236||col===228)&&
            tri.every(q=>q[2]>.215&&q[2]<.31);
          for(const q of tri)q[2]=paint?liuyi.level+(q[2]<.24?.042:q[2]<.29?.016:.024):q[2]+pad;
          emit(...tri);continue;
        }
        const deck=tri.every(q=>q[5]>310.5&&q[5]<556&&Math.abs(q[6]-axisY(q[5]))<7.65&&
           Math.abs(q[2]+.06)>.002)&&(kind===5||kind===0&&(col===181||col===226));
        if(deck){
          for(const q of tri)q[2]+=q[3]-topZ(q[5],q[6])-.024;
          emit(...tri);continue;
        }
        if(kind===3 || maxDelta<.002&&lo< -5){
          emit(...tri);continue;
        }
        // Preserve the lower flyover crossing under the two Zijing decks.
        // Ordinary ground sheets use the lower datum irrespective of the
        // upper deck height previously stored in the navigation grid.
        const below=tri.some(q=>q[5]>307&&q[5]<560&&q[6]> -510&&q[6]< -452);
        const crossing=tri.some(q=>q[5]>349&&q[5]<483&&q[6]> -510&&q[6]< -452);
        if(crossing&&tri.some(q=>Math.abs(q[2]+.06)>.005)&&(col===181||col===226||kind===5)){
          for(const q of tri)q[2]+=bed(q[5],q[6],q[3])+.06;
          emit(...tri);continue;
        }
        const avenue=tri.every(q=>q[5]> -115&&q[5]<839&&q[6]< -465&&q[6]> -498);
        const projected=(kind===5||kind===4||kind===7||kind===8||kind===9||kind===0)&&
          (hi<1.6&&lo> -1.6||below||avenue);
        if(projected){
          for(const q of tri)q[2]=roadZ(q[5],q[6],q[3]);
          split(...tri);
        }else{
          for(const q of tri)q[2]+=hi>1.6||kind===11||kind===1?anchor(q[5],q[6]):q[4];
          emit(...tri);
        }
      }
      g[0]=(write-begin)/14;
      g[11]+=22;
    }
    return out.subarray(0,write);
  }
  function stairCaps(packed,groups){
    // 877cb39 retains the four upright sides of each Teaching 5 tread but
    // omits its top. Reuse exactly the existing corners, colour and grid.
    const g=groups[79];
    if(!g)return packed;
    const view=new DataView(packed.buffer,packed.byteOffset,packed.byteLength);
    const start=groups.slice(0,79).reduce((n,g)=>n+g[0]*14,0),end=start+g[0]*14;
    const xy=i=>view.getInt32(i,true),z=i=>view.getInt16(i+4,true);
    const tops=[],edges=new Map(),used=new Set();
    const key=p=>xy(p)+4294967296*z(p);
    for(let p=start;p<end;p+=42){
      if(packed[p+6]!==153||packed[p+7]!==153||packed[p+8]!==147)continue;
      const a=view.getInt16(p,true)*g[5]+g[2],b=view.getInt16(p+2,true)*g[6]+g[3],h=z(p)*g[7]+g[4];
      if(a<716||a>743||b<275||b>306||h<.15||h>3.37)continue;
      if(z(p)!==z(p+14)||Math.abs((z(p)-z(p+28))*g[7]-4.44)>.002)continue;
      const k=key(p);
      if(!edges.has(k))edges.set(k,[]);
      edges.get(k).push(p);
    }
    // Faces were sorted independently in some source cells. Follow closed
    // clockwise loops instead of assuming the four sides are consecutive.
    function next(i){
      const a=view.getInt16(i+14,true)-view.getInt16(i,true);
      const b=view.getInt16(i+16,true)-view.getInt16(i+2,true);
      return (edges.get(key(i+14))||[]).find(j=>{
        if(used.has(j))return false;
        const c=view.getInt16(j+14,true)-view.getInt16(j,true);
        const d=view.getInt16(j+16,true)-view.getInt16(j+2,true);
        return a*d-b*c< -1000;
      });
    }
    for(const list of edges.values())for(const a of list){
      if(used.has(a))continue;
      const b=next(a),c=b&&next(b),d=c&&next(c);
      if(d&&key(d+14)===key(a)){
        tops.push(a,c,b,a,d,c);
        for(const i of [a,b,c,d])used.add(i);
      }
    }
    if(tops.length!==21*33*6)return packed;
    const out=new Uint8Array(packed.length+tops.length*14);
    out.set(packed.subarray(0,end));
    let j=end;
    for(const i of tops){
      out.set(packed.subarray(i,i+10),j);
      out[j+12]=127;
      j+=14;
    }
    out.set(packed.subarray(end),j);
    g[0]+=tops.length;
    return out;
  }
  function museumExtension(packed,groups){
    // The original paving stops at X -930. Extend those 13 courses through
    // the short gap to the diagonal stone stair, using its actual edge line.
    const verts=[],base=anchor(-917,-21);
    function tile(x1,x2,y1,y2,colour,underlay=false){
      const end=y=>Math.min(x2,-927.90-.07245*(y+21.455));
      const a=[Math.min(x1,end(y1)),y1],b=[end(y1),y1];
      const c=[end(y2),y2],d=[Math.min(x1,end(y2)),y2];
      for(const [x,y] of [a,b,c,a,c,d]){
        const z=height(x,y)+(underlay?-.006:.018);
        verts.push([x,y,z,colour]);
      }
    }
    for(let j=0;j<13;j++){
      const y=-26.64+.645*j;
      for(let i=0;i<4;i++){
        const x=-930+.775*i+.005;
        tile(x,x+.766,y,Math.min(-18.33,y+.636),((i+2*j)%5===0)?[151,143,130]:[164,155,138]);
      }
    }
    for(let x=-959;x< -927;x+=1)tile(x,x+1,-26.64,-18.33,[105,98,87],true);
    const out=new Uint8Array(packed.length+verts.length*14);
    out.set(packed);
    const v=new DataView(out.buffer);
    let j=packed.length;
    for(const [x,y,z,rgb] of verts){
      v.setInt16(j,Math.round((x+944)*1000),true);
      v.setInt16(j+2,Math.round((y+22)*1000),true);
      v.setInt16(j+4,Math.round((z-base)*1000),true);
      out.set(rgb,j+6);out[j+12]=127;j+=14;
    }
    groups.push([verts.length,0,-944,-22,base,.001,.001,.001,-944,-22,base,21]);
    return out;
  }
  // Some web cells kept just the principal entrance from the R60.1 model.
  // Keep the remaining R74 door rectangles at their exact plan coordinates.
  function entranceMeshes(packed,groups,present){
    const verts=[];
    for(const q of doors){
      const [x,y,dx,dy,width]=q;
      const start=verts.length;
      function tread(a,b,top,colour){
        const w=width*.5-.04;
        const xyz=(d,s,z)=>[dx*d-dy*s,dy*d+dx*s,z];
        const p=[xyz(a,-w,top),xyz(b,-w,top),xyz(b,w,top),xyz(a,w,top)];
        const low=p.map(([u,v])=>[u,v,Math.min(top-.26,sample(elevation,x+u,y+v)-q.level-.21)]);
        function quad(a,b,c,d,n,rgb){
          for(const point of [a,b,c,a,c,d])verts.push([point,n,rgb]);
        }
        quad(...p,[0,0,1],colour);
        const normals=[[dy,-dx,0],[dx,dy,0],[-dy,dx,0],[-dx,-dy,0]];
        for(let i=0;i<4;i++){
          const j=(i+1)%4;
          quad(low[i],low[j],p[j],p[i],normals[i],[143,134,121]);
        }
      }
      if(!present.has(q)){
        tread(-.76,-.47,.09,[218,213,200]);
        tread(-.47,.10,.21,[201,186,167]);
        tread(.10,1.94,.24,[143,134,121]);
      }
      for(let i=0;i<q.count;i++){
        const d=-.76-i*.31;
        tread(d-.31,d,.09-(i+1)*q.rise,[195,183,166]);
      }
      if(verts.length!==start)groups.push([verts.length-start,0,x,y,q.level,.001,.001,.001,x,y,q.level,14]);
    }
    const out=new Uint8Array(packed.length+verts.length*14+(foundations?.data.length||0));
    out.set(packed);
    const data=new DataView(out.buffer);
    let p=packed.length;
    for(const [xyz,n,rgb] of verts){
      for(let j=0;j<3;j++){
        data.setInt16(p+j*2,Math.round(xyz[j]*1000),true);
        data.setInt8(p+j+10,Math.round(n[j]*127));
      }
      out.set(rgb,p+6);p+=14;
    }
    if(foundations){
      out.set(foundations.data,p);
      groups.push(...foundations.groups);
    }
    return out;
  }
  function correct(id,packed,groups){
    if(id==='blue'||id==='pond'||id==='shore')return packed;
    if(id==='ground')return ground(packed,groups);
    if(id==='urban')packed=stairCaps(packed,groups);
    const tiles=id==='life'&&groups[0][0]===51306&&Math.abs(groups[0][2]+944.5)<.01;
    const rigid=id==='walls'||id==='urban'||id==='urban_near';
    const patch=rigidPatch[id];
    const present=new Set();
    if(patch&&patch.getUint32(0,true)*42!==packed.length)throw Error('Facade layout changed');
    let pos=8,begin=Infinity,limit=0,lift=0;
    const data=new DataView(packed.buffer,packed.byteOffset,packed.byteLength);
    let p=0;
    for(const g of groups){
      const end=p+g[0]*14;
      const sx=g[5],sy=g[6],sz=g[7];
      const x=g[2],y=g[3],z=g[4];
      // Some cells use 1 mm Z steps. Recenter or rescale before applying
      // corrections to avoid overflowing the signed 16-bit source channel.
      const tmp=new Float32Array(g[0]);
      let lo=Infinity,hi=-Infinity;
      let hall=0;
      for(let i=p,j=0;i<end;i+=14,j++){
        const px=data.getInt16(i,true)*sx+x,py=data.getInt16(i+2,true)*sy+y;
        const pz=data.getInt16(i+4,true)*sz+z;
        if(id==='walls'&&packed[i+6]===143&&packed[i+7]===134&&packed[i+8]===121){
          const local=doorCells.get(doorKey(px,py));
          if(local)for(const q of local){
            if(Math.abs(pz-q[5]-.24)<.03&&Math.hypot(px-q[0],py-q[1])<3.5)present.add(q);
          }
        }
        const fixed=entry(px,py)||admin(px,py);
        const isFacade=rigid||id==='built'||id==='fine'&&(pz>original.height(px,py)+1.6||
           px> -930&&px< -880&&py> -62&&py<20);
        // The two R69 replacement districts have their own base elevation.
        // Use that local survey when shifting them onto the continuous grade.
        if(patch&&i>=limit){
          if(pos<patch.byteLength){
            begin=patch.getUint32(pos,true)*42;
            limit=begin+patch.getUint16(pos+4,true)*42;
            lift=patch.getInt16(pos+6,true)/scale;
            pos+=8;
          }else {begin=Infinity;limit=Infinity}
        }
        const dz=i>=begin?lift:fixed?0:isFacade?anchor(px,py):
                 id==='streets'&&streetSurface?height(px,py)-streetSurface(px,py,original):delta(px,py);
        let h=pz+dz;
        if((id==='built'||id==='fine'||id==='life')&&px> -76&&px<310&&py< -494&&py> -594){
          if(j%3===0){
            // At the east facade, some long roof and slab faces extend over
            // the low connecting gallery. Translate the entire triangle.
            const minX=Math.min(px,x+data.getInt16(i+14,true)*sx,x+data.getInt16(i+28,true)*sx);
            const c=packed[i+6],d=packed[i+7];
            const gallery=px<245.6&&py< -523&&pz<12.1&&(d===181&&c===183||
              c===222||c===49||c===71||c===186||c===37||py< -546.5&&px<245.5||
              c===54&&pz>5&&px<222.5);
            hall=minX<219||gallery?7.04:17.36;
          }
          h=pz+hall;
        }
        if(tiles&&g===groups[0]&&j<442*36){
          // One box per original brick. Preserve side faces and joint width.
          const k=j%36;
          const top=k>=6&&k<12||k>=12&&(k%6===2||k%6>=4);
          h=height(px,py)+(top ? .018 : -.292);
          if(k>=6&&k<12){
            packed[i+10]=Math.round((height(px-.5,py)-height(px+.5,py))*127);
            packed[i+11]=Math.round((height(px,py-.5)-height(px,py+.5))*127);
            packed[i+12]=127;
          }
        }
        tmp[j]=h;lo=Math.min(lo,h);hi=Math.max(hi,h);
      }
      const mid=g[4]=(lo+hi)*.5;
      const unit=g[7]=Math.max(sz,(hi-lo)/65530);
      for(let j=0;p<end;p+=14,j++){
        data.setInt16(p+4,Math.round((tmp[j]-mid)/unit),true);
      }
      g[11]+=Math.max(Math.abs(mid-z)+1,22);
    }
    if(tiles)return museumExtension(packed,groups);
    return id==='walls'&&doors.length?entranceMeshes(packed,groups,present):packed;
  }
  for(const q of doors){
    const [x,y,dx,dy,width,base]=q;
    q.level=base+anchor(x,y);
    q.count=0;q.rise=0;
    for(let i=0;i<5;i++){
      const d=-.76-q.count*.31;
      const diff=q.level+.09-sample(elevation,x+d*dx,y+d*dy);
      q.count=diff<.23?0:Math.min(26,Math.round(diff/.157));
      q.rise=q.count?diff/(q.count+.5):0;
    }
  }
  return {...original,delta,anchor,height,correct,rigidShift,stairCaps,tree,doors,lift,liuyi};
}
if(typeof module!=='undefined')module.exports={makeTerrain};
