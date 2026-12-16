// SPDX-License-Identifier: MIT
// Indexed scenes from the published Blender models and four procedural rooms.
// Keep positions in local, signed submillimetre units until the vertex shader.
const roomModels=new Map();
function initRoomAssets(bytes){
  const size=new DataView(bytes).getUint32(0,true);
  const header=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,4,size)));
  if(header.version!==2)throw Error('室内资源版本不兼容');
  let offset=4+size;
  function unpack(n,width){
    const src=new Uint8Array(bytes,offset,n*width),dst=new Uint8Array(src.length);
    for(let i=0,j=0;i<width;i++){
      for(let k=i;k<dst.length;k+=width)dst[k]=src[j++];
    }
    offset+=src.length;
    return dst;
  }
  roomModels.clear();
  for(const m of header.rooms){
    const packed=unpack(m.vertices,m.stride);
    const indices=new Uint32Array(unpack(m.indices,4).buffer);
    if(m.delta){
      for(let i=0,prev=0;i<indices.length;i++){
        const x=indices[i];
        prev+=(x>>>1)^-(x&1);
        indices[i]=prev;
      }
    }
    let atlas=null;
    if(m.atlasSize){
      const n=4*m.atlasSize*m.atlasSize;
      atlas=new Uint8Array(bytes,offset,n).slice();
      offset+=n;
    }
    const clear=(x,y)=>{
      if(m.id==='a702'){
        // Main room and the seventh-floor approach. Do not let players walk down the cropped stairs.
        if(!(x>-2.48&&x<5.24&&y>.36&&y<28.57 ||
             x>-5.13&&x<-2.46&&y>.52&&y<10.64))return false;
        if(x< -2.16&&x> -3.2&&(y<3.97||y>5.12))return false;
      }else if(Math.abs(x)>m.width/2-.27||y<.26||y>m.depth-.27)return false;
      return !m.blocks.some(([a,b,c,d])=>x>a-.23&&x<c+.23&&y>b-.23&&y<d+.23);
    };
    roomModels.set(m.id,{...m,packed,indices,atlas,clear});
  }
  if(offset!==bytes.byteLength)throw Error('室内资源长度不符');
}

// Approximate layouts where the original project does not include a corresponding room.
// Local coordinates are metres, eye starts facing +Y. Furniture blockers include body radius.
function buildSurvivalRoom(type, site='') {
  site = site?.name || String(site || '');
  if(type==='library'&&/A[- ]?702|启林分馆/.test(site)&&!site.includes('704')&&roomModels.has('a702'))return roomModels.get('a702');
  if(type==='food'&&site.includes('超市')&&roomModels.has('market'))return roomModels.get('market');
  const hall = type==='food', ward = type==='medical', dorm = type==='dorm', books = type==='library';
  if (!(hall || ward || dorm || books)) throw new RangeError('Unknown room '+type);
  const [width,depth,height] = hall?[16,14,4]:ward?[12,12,3.6]:books?[14,16,4.4]:[4.2,7.8,3.15];
  const left=-width/2, right=-left, windows=dorm?'north':'west';
  const exit=[0,.5], spawn=[0,dorm?1.25:1.65,0], labels=[], obstacles=[];
  let use, clock, seed=731+site.length;
  const rnd=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const pick=a=>a[Math.floor(rnd()*a.length)];
  const white=0xf3f2eb, paper=0xfff5de, brass=0xc59950, frame=0x414a48, dark=0x293a3a;
  const timber=0xac7446, oak=0xd7af7e, green=0x25664e, stone=0xbcb7a6, steel=0xaab4b6;
  const pine=0x295849, blue=0x326689;
  const inks=[0xa94533,0x294a62,0x86a59b,0xd8ba77,0x873e3e,0x4d7667,0x537ca0,0xdfded1,0x715148];
  const TAU=2*Math.PI;
  const tint=(c,f)=> (Math.min(255,Math.round((c>>16)*f))<<16) |
    (Math.min(255,Math.round(((c>>8)&255)*f))<<8) | Math.min(255,Math.round((c&255)*f));
  const sub=(a,b)=>a.map((x,i)=>x-b[i]);
  const cross3=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const norm=v=>{const len=Math.hypot(...v)||1;return v.map(x=>x/len)};
  let data=new Float32Array(262144), n=0;
  function face(a,b,c,d,col,kind=0) {
    const N=norm(cross3(sub(b,a),sub(c,a)));
    if(n+60>data.length){let larger=new Float32Array(data.length*2);larger.set(data);data=larger}
    for(const p of d?[a,b,c,a,c,d]:[a,b,c]){
      data[n++]=p[0]; data[n++]=p[1]; data[n++]=p[2];
      data[n++]=col>>16; data[n++]=(col>>8)&255; data[n++]=col&255;
      data[n++]=kind; data[n++]=N[0]; data[n++]=N[1]; data[n++]=N[2];
    }
  }
  // Centre x/y, lower face z. Slightly occlude undersides and recessed faces.
  function box(x,y,z,w,d,h,c,k=0) {
    const x0=x-w/2, x1=x+w/2, y0=y-d/2, y1=y+d/2;
    const a=[x0,y0,z],b=[x1,y0,z],e=[x1,y1,z],f=[x0,y1,z];
    const A=[x0,y0,z+h],B=[x1,y0,z+h],E=[x1,y1,z+h],F=[x0,y1,z+h];
    face(A,B,E,F,c,k);face(a,f,e,b,k===12?c:tint(c,.83),k);
    face(a,b,B,A,c,k);face(b,e,E,B,c,k);face(e,f,F,E,c,k);face(f,a,A,F,c,k);
  }
  function disk(x,y,z,r,c,k=0,s=16){
    let last=[x+r,y,z];
    for(let j=1;j<=s;j++){let p=[x+r*Math.cos(TAU*j/s),y+r*Math.sin(TAU*j/s),z];face([x,y,z],last,p,null,c,k);last=p}
  }
  function tube(A,B,r,c,r2=r,k=0,s=8){
    const dir=norm(sub(B,A)),u=norm(cross3(dir,Math.abs(dir[2])<.8?[0,0,1]:[1,0,0])),v=cross3(dir,u);
    const polar=(p,R,t)=>p.map((a,i)=>a+R*(u[i]*Math.cos(t)+v[i]*Math.sin(t)));
    let a=polar(A,r,0),b=polar(B,r2,0);
    for(let j=1;j<=s;j++){
      const t=TAU*j/s,m=polar(A,r,t),q=polar(B,r2,t);
      face(a,m,q,b,c,k);face(A,m,a,null,c,k);face(B,b,q,null,c,k);a=m;b=q;
    }
  }
  function block(x,y,w,d,p=.26){
    obstacles.push([x-w/2-p,y-d/2-p,x+w/2+p,y+d/2+p]);
  }
  function clear(x,y){
    return x>left+.29&&x<right-.29&&y>.29&&y<depth-.29&&
      !obstacles.some(([a,b,c,d])=>x>a&&x<c&&y>b&&y<d);
  }
  function sign(text,x,y,z,w,h,c,color='#fff6df',side=-1){
    box(x,y,z-h/2,w,.054,h,c);
    labels.push({text,x,y:y+side*.034,z,width:w*.91,height:h*.76,color,normal:[0,side,0]});
  }
  function sheet(x,y,z,w,d,c,k=0){
    face([x-w/2,y-d/2,z],[x+w/2,y-d/2,z],[x+w/2,y+d/2,z],[x-w/2,y+d/2,z],c,k);
  }
  function plant(x,y,h,r=.23,collide=true){
    if(collide)block(x,y,r*2,r*2);
    const pot=pick([0xba7550,0xe2d0b7,0x748f84]),top=h*.31;
    tube([x,y,0],[x,y,top],r*.74,pot,r,0,12);
    tube([x,y,top*.87],[x,y,top],r*1.05,tint(pot,.86),r*1.05,0,12);
    disk(x,y,top+.002,r*.92,0x544839);
    for(let i=0;i<22;i++){
      const a=i*2.4,dx=Math.cos(a),dy=Math.sin(a),l=h*(.11+.21*rnd()),b=top+h*(.12+.44*rnd());
      const P=[x,y,top],Q=[x+dx*l*.56,y+dy*l*.56,b],T=[x+dx*l,y+dy*l,b+h*(.18-.3*rnd())];
      const S=[Q[0]-dy*r*.23,Q[1]+dx*r*.23,b-.05*h],U=[Q[0]+dy*r*.23,Q[1]-dx*r*.23,b-.05*h];
      const c=pick([0x438450,0x607d36,0x699148,0x355f3e]);
      face(P,U,Q,null,c);face(Q,U,T,null,c);face(P,Q,S,null,tint(c,1.19));face(Q,T,S,null,tint(c,1.19));
    }
  }
  // Recessed windows with a small exterior garden for parallax. Avoid a flat photo backdrop.
  function windowWall(){
    const span=dorm?width:depth;
    const wbox=(u,t,z,w,d,h,c,k=0)=>dorm?box(u,depth-t,z,w,d,h,c,k):box(left+t,u+depth/2,z,d,w,h,c,k);
    const point=(u,t,z)=>dorm?[u,depth-t,z]:[left+t,u+depth/2,z];
    const balcony=dorm&&site.includes('启林'),upper=books&&site.includes('启林');
    const sill=balcony?.07:.8,head=height-.65,panes=dorm?4:Math.round(span/1.25);
    const edge=dorm?.4:.65;
    wbox(0,-.08,0,span,.16,sill,white);
    wbox(0,.02,sill-.045,span,.27,.05,stone);
    wbox(0,-.08,head,span,.16,height-head,white);
    for(const s of [-1,1])wbox(s*(span-edge)/2,-.08,sill,edge,.16,head-sill,white);
    for(let j=0;j<=panes;j++)
      wbox((j/panes-.5)*(span-2*edge),-.035,sill,.057,.092,head-sill,frame);
    for(const z of [sill,head-.48,head]) wbox(0,-.035,z-.027,span-2*edge,.096,.054,frame);
    if(balcony){
      wbox(0,-.86,-.16,span,1.74,.162,0xaba99d);
      for(let j=-11;j<=11;j++)wbox(j*.18,-1.62,.05,.032,.032,1.034,frame);
      for(const z of [.06,1.067])wbox(0,-1.62,z,span,.064,.068,frame);
      wbox(.076,.028,.82,.033,.05,.371,frame);
    }
    if(upper){
      // The Qilin branch is on floor 7. Keep the canopy below the horizon.
      wbox(0,-21,-14,span*15,.08,36,0x93bddb,12);
      wbox(0,-11,-7.31,span*15,22,.063,0x568445);
      for(let i=-7;i<=7;i++){
        const z=1.94-rnd()*6.3,t=-12-rnd()*6.45;
        wbox(4.31*i,t,-7.56,4.36,3.4,7.56+z,0xc99976);
        wbox(4.31*i,t,z,4.74,3.81,.21,0xe0cdac);
        wbox(4.31*i+.45,t,z+.2,2.26,1.28,.684,0xb6ae9b);
        for(let d=z-2.42;d>-7.3;d-=2.82)
          for(let u of [-1.28,0,1.28])wbox(4.31*i+u,t+1.73,d,.876,.048,1.72,0x688596,6);
      }
      return;
    }
    wbox(0,-12,-3,span*15,.08,14,0x98c5de,12);
    wbox(0,-6.05,-3,span*15,12,.03,0x628857);
    for(let i=-5;i<=5;i++){
      const u=i*3.8,t=-9-Math.abs(i%3)*.35,h=i<0?4.83:7.93;
      const brick=i<0?0xe5ccb6:0xbf8667;
      wbox(u,t,-2.9,3.8,1.2,h,brick);
      wbox(u,t+.24,h-2.96,3.81,1.37,.203,0xe0dbcf);
      for(let z=-2.24;z<h-3.94;z+=2.96){
        wbox(u,t+.61,z,2.92,.05,1.74,0x5e7888,6);
        wbox(u,t+.74,z-.093,3.02,.36,.12,0xe8dfd0);
        wbox(u,t+.77,z+1.73,3.45,.5,.167,0xe8dfd0);
        wbox(u,t+.65,z+1.29,2.92,.11,.067,frame);
        for(const du of [-1.45,-.725,0,.725,1.45])wbox(u+du,t+.66,z,.052,.11,1.74,frame);
      }
    }
    // Fork the trunks below the window and build clusters of leaves on tapering twigs.
    const bark=0x5a4d39,greens=[0x476536,0x5c8740,0x93a952,0x5c7735,0x2f5c36];
    for(let j=-5;j<=5;j++){
      const u=j*3.8+.47,t=-3.45-rnd()*2,h=.45+rnd()*1.83;
      const trunk=point(u,t,h);
      tube(point(u+.22,t,-3),trunk,.21,bark,.084);
      for(let i=0;i<7;i++){
        const a=i*2.4+j,l=.31+rnd()*1.21,v=u+Math.cos(a)*l,r=t+Math.sin(a)*l,z=h+.57+rnd()*1.67;
        const joint=point(v,r,z),base=point(u+.036*i,t,h-.23*i);
        tube(base,joint,.084,bark,.034,0,6);
        for(let b=0;b<5;b++){
          const p=b*2.4+i,U=v+.87*Math.cos(p),T=r+.69*Math.sin(p),Z=z-.47+rnd()*1.12;
          tube(joint,point(U,T,Z),.046,bark,.012,0,4);
          const green=pick(greens),bloom=j%3===-1&&b%2===0;
          for(let k=0;k<19;k++){
            const D=k*2.4+b,du=Math.cos(D),dt=Math.sin(D),size=.17+.36*rnd();
            const x=U+du*.2,y=T+dt*.18,f=Z+(rnd()-.44)*.5;
            const A=point(x-du*.19,y-dt*.19,f),B=point(x-dt*.17,y+du*.17,f+.067),
              C=point(x+du*size,y+dt*size,f+.25-rnd()*.5),E=point(x+dt*.17,y-du*.17,f-.067);
            const c=bloom&&k%3?pick([0xce7a8d,0xe9b1b3,0xed91b3]):tint(green,.91+.28*rnd());
            face(A,B,C,null,c);face(A,C,E,null,tint(c,.81));
          }
        }
      }
    }
  }
  function shell(){
    const floor=ward?0xd3c8b9:dorm?0xc3b9a2:hall?0xb4a897:0xbdb3a2;
    box(0,depth/2,-.06,width,depth,.06,floor);
    box(0,depth/2,height,width,.02+depth,.14,hall?0x696455:0xf0efe6);
    box(0,-.085,0,width,.17,height,white);
    box(right+.085,depth/2,0,.17,depth,height,white);
    if(dorm)box(left-.085,depth/2,0,.17,depth,height,white);
    else box(0,depth+.085,0,width,.17,height,white);
    windowWall();
    for(const s of [-1,1]){
      box(s*(right-.012),depth/2,0,.026,depth,.115,ward?blue:frame);
      box(0,s===1?depth-.012:.012,0,width,.026,.115,ward?blue:frame);
    }
    const half=dorm?.51:1.04,panels=dorm?1:2;
    box(0,.032,0,half*2+.18,.08,2.3,frame);
    for(let j=0;j<panels;j++){
      const x=(2*j+1-panels)*half/panels;
      box(x,.08,0,half*2/panels-.035,.04,2.23,dorm?timber:steel);
      box(x,.109,dorm?1.3:.32,half*2/panels-.22,.018,dorm?.64:1.76,dorm?0x95a4a1:0x87afb7,dorm?0:6);
      tube([(j===0?-.12:.12)+(dorm?.46:0),.17,.86],[(j===0?-.12:.12)+(dorm?.46:0),.17,1.35],.021,brass);
    }
    sign('出口  EXIT',0,.075,2.53,.95,.24,green,'#eeffe8',1);
    if(dorm)return;
    for(let y=2;y<=depth-1;y+=3.25){
      box(0,y,height-.19,width,.19,.2,hall?0x847d6a:0xd3d4cb);
      for(let x=-width*.34;x<width*.4;x+=width*.34){
        box(x,y,height-.24,1.49,.3,.055,steel);
        box(x,y,height-.251,1.42,.25,.016,0xfff8dc,12);
      }
    }
  }

  function chair(x,y,s=1,c=timber){
    // s points toward the backrest.
    for(const i of [-1,1])for(const j of [-1,1])
      box(x+i*.2,y+j*.18,0,.034,.034,.439,frame);
    box(x,y,.434,.47,.46,.052,c);
    for(const i of [-1,1])box(x+i*.20,y+s*.203,.47,.034,.034,.42,frame);
    box(x,y+s*.21,.65,.455,.052,.206,c);
  }
  function table(x,y,w,d,c){
    box(x,y,.72,w,d,.055,c);
    for(const s of [-1,1]){
      box(x+s*(w/2-.14),y,.065,.066,d-.21,.66,tint(c,.76));
      box(x+s*(w/2-.14),y,0,.10,d-.09,.074,frame);
    }
    box(x,y,.55,w-.25,.06,.16,tint(c,.75));
  }
  function openBook(x,y,z){
    for(let s of [-1,1]){
      box(x+s*.122,y,z,.236,.305,.028,0xa45539);
      box(x+s*.12,y,z+.023,.231,.29,.018,0xfff8df);
      for(let j=0;j<12;j++)sheet(x+s*.12,y-.11+j*.021,z+.0415,j%4===0?.115:.178,.005,0xa19375);
    }
  }
  function screen(x,y,z){
    box(x,y,z,.34,.25,.035,frame);box(x,y,z+.035,.09,.07,.24,steel);
    box(x,y,z+.17,.53,.059,.316,dark);box(x,y-.032,z+.19,.485,.009,.272,0x629399,12);
    for(let j=0;j<5;j++)box(x-.06,y-.038,z+.237+j*.037,.29-j*.016,.004,.011,white);
    box(x,y-.212,z,.42,.143,.025,dark);
  }
  function studyLamp(x,y,z){
    tube([x,y,z],[x,y,z+.53],.022,brass);
    tube([x,y,z],[x,y,z+.024],.105,pine);
    box(x,y,z+.51,.71,.162,.07,pine);
    box(x,y,z+.49,.66,.132,.023,0xffefb4,12);
  }
  function library(){
    const isBranch=/分馆/.test(site);
    const count=isBranch?2:3;
    for(const side of [-1,1])for(let row=0;row<3;row++){
      const x=side*2.57,y=3.4+row*3.18;
      table(x,y,2.75,1.02,isBranch?0xe2c5a0:oak);
      block(x,y,2.8,1.97);
      for(const i of [-1,1]){
        studyLamp(x+i*.63,y,.775);
        for(const j of [-1,1])chair(x+i*.64,y+j*.77,j,0x5b625d);
      }
      if(side===1||row===0)openBook(x-.59,y-.274,.775);
      box(x+.71,y+.27,.775,.33,.20,.056,pick(inks));
      tube([x-.99,y+.28,.775],[x-.99,y+.28,.994],.046,0x8aabaf,.041);
    }
    // A compact six-tier stack and 3D book spines. Keep a full aisle along the entry.
    function stack(x,y,w){
      box(x,y,0,w,.5,.15,timber);box(x,y+.21,.15,w,.07,2.06,tint(timber,.6));
      for(let s of [-1,1])box(x+s*(w/2-.03),y,.1,.064,.51,2.15,timber);
      for(let j=0;j<=6;j++){
        const z=.15+j*.34;
        box(x,y,z,w,.49,.035,oak);
        if(j===6)break;
        let p=x-w/2+.08;
        while(p<x+w/2-.2){
          const w0=.048+rnd()*.046,h=.203+rnd()*.088,d=.22+rnd()*.059;
          box(p+w0*.5,y-.07,z+.036,w0-.005,d,h,pick(inks));
          box(p+w0*.5,y-.072-d*.5,z+.065,w0-.011,.007,.032,0xf5e5c1);
          p+=w0;
        }
      }
      block(x,y,w,.53);
    }
    for(let s of [-1,1])for(let i=0;i<count;i++)stack(s*(1.14+i*1.94),depth-.43,1.9);
    sign(isBranch?site+' · 阅览区':'中文社科书阅览室',0,depth-.12,2.85,3.45,.41,0x284e70);
    for(let i=0;i<4;i++){
      const y=2.13+i*3.18;
      box(right-.036,y,1.08,.06,1.55,1.24,timber);
      box(right-.073,y,1.13,.025,1.45,1.13,0xf4e6ce);
      for(let j=0;j<5;j++)box(right-.09,y,1.35+.12*j,.01,1-rnd()*.39,.033,0x8c7e65);
    }
    for(let y of [2.25,6.41,10.57,14.7]){
      box(left+.58,y,0,.45,1.62,.33,timber);
      for(let i=-7;i<=7;i++)box(left+.815,y+i*.1,.025,.019,.037,.287,oak);
      for(let i=-1;i<=1;i++)plant(left+.61,y+.48*i,1.53+rnd()*.42,.205,false);
      block(left+.58,y,.52,1.62);
    }
    table(0,12.54,2.44,.95,timber);block(0,12.54,2.44,.95);
    openBook(0,12.35,.775);studyLamp(.67,12.57,.775);
    for(let j=0;j<4;j++)box(-.72,12.51,.775+.046*j,.355,.232,.045,pick(inks));
    for(const x of [-.413,.413])box(x,12.074,.564,.034,.041,.161,brass);
    sign('专题阅读',0,12.044,.59,1.06,.218,pine);
    use=[0,11.46];
  }
  function lamp(x,y,z){
    tube([x,y,z+.1],[x,y,height],.009,dark);
    tube([x,y,height-.055],[x,y,height],.069,dark);
    tube([x,y,z-.105],[x,y,z+.005],.14,0xffcf80,.323,12,16);
    tube([x,y,z+.006],[x,y,z+.12],.323,0xffe7ae,.14,12,16);
    tube([x,y,z-.115],[x,y,z-.104],.139,brass,.142,0,16);
    for(let i=0;i<8;i++){
      const a=i*TAU/8;
      const p=(r,h)=>[x+r*Math.cos(a),y+r*Math.sin(a),z+h];
      tube(p(.14,-.1),p(.323,.005),.006,0xbb894d,.006,0,4);
      tube(p(.323,.005),p(.14,.12),.006,0xbb894d,.006,0,4);
    }
  }
  function meal(x,y,z){
    box(x,y,z,.445,.308,.022,0xe6ded0);
    disk(x-.1,y,z+.025,.114,white);
    for(let i=0;i<8;i++){
      const a=TAU*i/8;
      tube([x-.1+.055*Math.cos(a),y+.054*Math.sin(a),z+.027],
           [x-.1+.055*Math.cos(a),y+.054*Math.sin(a),z+.065],.042,i%2?0x78964a:0xda8029,.015,0,6);
    }
    tube([x+.11,y,z+.026],[x+.11,y,z+.104],.054,0xeeeeea,.074,0,10);
    disk(x+.11,y,z+.105,.067,0xfff0ca);
  }
  function moon(y){
    // Wood lattice panel with a circular opening as in the Heyuan dining room.
    const x=right-.82,z=1.65;
    block(x,y,.13,2.8);
    for(const s of [-1,1])box(x,y+s*1.4,0,.126,.126,3.24,0x725337);
    for(let j=0;j<=4;j++)box(x,y,j*.142,.144,2.78,.135,0x847466);
    box(x,y,2.64,.16,2.78,.115,0x7b5b36);
    for(let j=-8;j<=8;j++){
      const d=j*.155,gap=Math.sqrt(Math.max(0,.71**2-d*d));
      for(const s of [-1,1])box(x,y+d,z+(s===1?gap:-.95),.042,.035,.95-gap,oak);
    }
    for(let j=0;j<36;j++){
      const p=i=>[x,y+.71*Math.cos(i*TAU/36),z+.71*Math.sin(i*TAU/36)];
      tube(p(j),p(j+1),.045,timber,.045,0,6);
    }
  }
  function dining(){
    const he=!site||site.includes('荷园'),rice=site.includes('稻香'),west=site.includes('西园');
    const c=he?0x77452b:rice?0x92512d:west?0x38464a:site.includes('莘园')?0x354e78:site.includes('芷园')?0x98482e:green;
    const menu=rice?['稻香茶饮','特色铁板','小火锅','稻香糖水','简餐']:site.includes('绿榕')?['蒸饭','广式烧腊','炸酱肠粉','风味小炒','炖汤']:
      he?['广式点心','风味小炒','荷园蛋包饭','汤粉面','手作甜品']:site.includes('芷园')?['煲仔饭','蒸点','麻辣香锅','小炒','营养汤']:['特色小炒','风味面点','营养套餐','蒸点','华农酸奶'];
    for(let r=0;r<3;r++)for(const s of [-1,1])for(let i=0;i<2;i++){
      const x=s*(2.04+i*3.12),y=2.38+r*2.68;
      table(x,y,1.65,.81,west?0xad9275:oak);
      block(x,y,1.74,1.9);
      if(he)lamp(x,y,2.75);
      else if(west||rice){
        tube([x,y,2.66],[x,y,height],.012,frame);
        tube([x,y,2.59],[x,y,2.87],.29,dark,.064,0,16);
        disk(x,y,2.91,.055,brass);
        tube([x,y,2.573],[x,y,2.594],.263,0xffedbe,.263,12,16);
      }
      for(const j of [-1,1]){
        if(rice||(west&&i===1)){
          box(x,y+.673*j,0,1.64,.49,.44,0x906d4f);
          box(x,y+.894*j,.44,1.64,.11,.58,0x465f61);
          box(x,y+.633*j,.44,1.64,.43,.068,0x608586);
          if(rice){
            disk(x,y+.19*j,.777,.157,dark);
            disk(x,y+.19*j,.779,.13,0x515354);
          }
        } else for(const k of [-1,1])chair(x+k*.414,y+j*.671,j,west?0x485453:timber);
      }
      if((r===0&&i===0)||(r===2&&s===1))meal(x-.28,y-.16,.775);
      box(x+.59,y,.775,.185,.148,.146,0xddddd8);
      box(x+.59,y,.919,.104,.02,.068,white);
    }
    if(he)for(const y of [2.64,6.06,9.48]){
      moon(y);
      plant(right-.47,y,1.97,.245);
    }
    else for(const y of [2.64,6.06,9.48])plant(right-.67,y,1.65);
    for(const y of [1.08,5.7,9.52])plant(left+.32,y,1.36,.18);
    // Back of house, service windows, suspended menu boards, trays, bowls and terminals.
    const y=11.8;
    block(0,12.5,width,3.15);
    box(0,y,0,15.85,1.47,.904,0xe3d9be);
    box(0,y,.894,15.92,1.65,.076,steel);
    box(0,y,2.34,15.89,1.31,.65,c);
    box(0,y,2.29,15.92,1.36,.05,brass);
    box(0,y,2.986,15.89,1.31,1.014,0xede7d8);
    sign(site||'荷园饭堂',0,y-.67,3.391,2.81,.509,0xede7d8,'#55412b');
    for(const s of [-1,1])box(3.97*s,y-.695,3.37,5.15,.017,.027,brass);
    for(let i=0;i<=5;i++)box(-7.9+i*3.16,y,0,.135,1.45,2.5,c);
    for(let i=0;i<5;i++){
      const x=(i-2)*3.16;
      sign(menu[i],x,y-.67,2.66,2.44,.457,c);
      box(x,y-.47,1.89,2.86,.06,.34,0x314244);
      for(let j=-2;j<=2;j++){
        box(x+j*.552,y-.509,1.926,.514,.025,.255,pick([0xa04a2a,0xd99239,0xd19f67,0x777c47]));
        box(x+j*.552,y-.526,1.96,.362,.02,.018,0xfff4d6);
        meal(x+j*.49,y-.31,.971);
      }
      for(const s of [-1,1])box(x+s*1.379,y-.496,.971,.031,.053,1.02,steel);
      box(x,y-.51,1.305,2.771,.05,.04,steel);
      box(x-1.16,y-.71,.971,.22,.19,.272,frame);
      box(x-1.16,y-.814,1.063,.19,.025,.131,0x93c6cc,12);
      box(x,depth-.3,0,3.152,.52,1.17,steel);
      box(x,depth-.31,2.27,3.147,.605,.54,steel);
      box(x,depth-.31,2.244,3.147,.652,.059,frame);
      box(x,depth-.31,2.234,2.866,.217,.016,0xfff7df,12);
      box(x,depth-.286,1.751,3.12,.514,.062,steel);
      for(let j=0;j<6;j++){
        tube([x-1.1+j*.37,depth-.36,1.18],[x-1.1+j*.37,depth-.36,1.36],.11,paper,.14);
        const a=x-1.09+j*.422;
        tube([a,depth-.366,1.814],[a,depth-.366,2.02],.102,j%2?0xb26a3b:paper);
        tube([a,depth-.366,2.016],[a,depth-.366,2.064],.099,j%2?brass:c);
      }
    }
    sign('取 餐 口',0,y-.772,.51,1.3,.307,c);
    use=[0,10.33];
  }

  function medical(){
    // North campus hospital. The timber nurse-station header, lower worktop, clock,
    // desk sign, teal cabinets and ticket terminal are based on the 2024 opening photo.
    const teal=0x116c70,cab=0x439495,cream=0xf2e7d3,wood=0xc7a47d,creamWhite=0xfaf8f5;
    const darkStone=0x63594e,woodLine=0x907760;
    // Distinct strips in the stone floor run parallel to the front of the desk.
    for(const y of [7.92,8.37])sheet(-.35,y,.003,9.56,.141,darkStone);
    sheet(-.35,8.14,.002,9.56,.324,0xbcad95);
    for(const s of [-1,1])sheet(-.35+s*4.73,8.52,.003,.12,1.08,darkStone);
    for(let i=0;i<12;i++)box(-5.5+i,11.959,.01,.993,.07,3.41,cream);
    for(let s of [-1,1]){
      box(s*5.971,depth/2,0,.064,depth,.124,darkStone);
      box(s*5.974,depth/2,.13,.055,depth,.563,cream);
      for(let i=0;i<12;i++)box(5.936,i+.5,.13,.062,.992,3.382,cream);
    }
    function door(x){
      box(x,11.855,0,1.088,.112,2.36,wood);
      box(x,11.78,0,.972,.076,2.28,0x392f26);
      box(x,11.726,0,.931,.06,2.26,0xb58d61,1);
      box(x+.245,11.687,1.095,.183,.041,.879,frame);
      box(x+.245,11.663,1.124,.148,.014,.808,0x96b1b2);
      box(x+.317,11.645,.925,.074,.067,.087,steel,2);
      box(x+.238,11.598,.95,.225,.042,.034,steel,2);
      box(x,11.851,2.37,1.085,.112,.49,wood);
    }
    for(const x of [1.49,4.837])door(x);
    // Dark-framed recessed opening, cupboards and the wall clock.
    box(-1.182,11.825,.42,1.425,.146,1.855,0x443f37);
    for(let i=0;i<2;i++){
      box(-1.50+i*.637,11.738,.581,.594,.041,1.614,0x94a3a0);
      box(-1.5+i*.637,11.713,2.097,.509,.012,.037,0xddd9c7);
    }
    box(-3.35,11.563,.01,4.741,.536,.831,0xe0cfb4);
    box(-3.35,11.553,.835,4.788,.601,.066,white);
    for(let i=0;i<9;i++){
      const x=-5.422+i*.51;
      box(x,11.28,.093,.495,.034,.498,cream);
      box(x,11.275,.615,.494,.037,.181,cream);
      box(x,11.243,.71,.208,.043,.02,frame,2);
      if(i<5){
        box(x,11.754,1.441,.502,.313,.655,cab);
        box(x,11.565,1.512,.149,.061,.017,steel,2);
      }
    }
    const [cx,cy,cz]=clock=[-2.53,11.758,2.196];
    tube([cx,cy+.063,cz],[cx,cy,cz],.193,frame,.193,0,48);
    tube([cx,cy,cz],[cx,cy-.012,cz],.169,creamWhite,.169,0,48);
    for(let i=0;i<12;i++){
      const a=TAU*i/12,p=r=>[cx+Math.sin(a)*r,cy-.016,cz+Math.cos(a)*r];
      tube(p(.129),p(.154),.004,frame);
    }
    // Hands use the same clock as the sky.
    tube([cx,cy-.024,cz],[cx,cy-.024,cz+.088],.008,dark,.006,13);
    tube([cx,cy-.037,cz],[cx,cy-.037,cz+.141],.006,frame,.004,14);
    block(0,10.56,width,3.29);
    box(.435,9.424,.006,5.96,.828,1.034,0xe1d5c3);
    box(.435,9.014,.142,5.986,.163,1.085,creamWhite);
    box(.435,9.026,1.205,6.003,.211,.035,white);
    box(.435,9.017,.114,5.97,.124,.039,woodLine);
    labels.push({text:'导 医 台',x:.632,y:8.915,z:.734,width:1.53,height:.387,color:'#126268',normal:[0,-1,0]});
    box(-3.809,9.338,0,2.56,.763,.735,cream);
    box(-3.811,9.3,.725,2.583,.914,.061,creamWhite);
    box(-3.809,9.034,0,2.55,.08,.137,darkStone);
    sheet(-3.68,9.158,.79,.347,.239,0xf7f6ee);
    for(let i=0;i<3;i++){
      const x=-1.779+i*1.658;
      box(x,9.519,1.035,.074,.07,.286,frame);
      box(x,9.54,1.163,.538,.063,.313,dark);
      box(x,9.5,1.184,.447,.036,.167,0x4c4f4c);
    }
    // A compact first-aid pouch resting on the counter at the interaction point.
    box(.046,9.04,1.24,.341,.164,.188,0x537e78,4);
    box(.046,8.956,1.264,.315,.014,.138,teal);
    box(.046,8.942,1.283,.033,.017,.095,white);
    box(.046,8.941,1.314,.101,.019,.031,white);
    for(const x of [-.03,.124])box(x,9.034,1.424,.02,.031,.045,frame);
    box(.046,9.034,1.467,.171,.03,.018,frame);
    tube([3.05,9.033,1.24],[3.05,9.033,1.372],.069,wood,.088,0,18);
    for(let i=0;i<24;i++){
      const a=TAU*rnd(),l=.077+.086*rnd(),dx=l*Math.cos(a),dy=l*Math.sin(a);
      const A=[3.05,9.033,1.346],B=[3.05+.29*dx-.22*dy,9.033+.29*dy+.22*dx,1.528],
        C=[3.05+dx,9.033+dy,1.531+rnd()*.132],D=[3.05+.29*dx+.22*dy,9.033+.29*dy-.22*dx,1.515];
      face(A,B,C,D,pick([0x658943,0x588b51,0x3f7441]),4);
    }
    // Recessed lighting and timber soffit, with the gridded ceiling behind.
    box(0,9.28,2.654,11.89,.742,.934,creamWhite);
    box(0,9.23,2.504,11.89,.703,.243,wood,1);
    box(0,9.221,2.478,11.795,.696,.028,0xfff6df,12);
    labels.push({text:'护士站 NURSE STATION',x:0,y:8.846,z:2.624,width:3.175,height:.247,color:'#12636a',normal:[0,-1,0]});
    box(0,10.786,2.853,11.869,2.306,.068,0xbdb6a8);
    for(let i=0;i<86;i++)box(-5.83+i*.137,10.789,2.838,.018,2.305,.021,white);
    for(let i=0;i<17;i++)box(0,9.672+i*.137,2.836,11.839,.016,.022,white);
    for(let i=0;i<7;i++){
      const x=(i-3)*1.665;
      box(x,10.676,2.812,.772,.733,.043,creamWhite);
      if(i%2===0)box(x,10.676,2.80,.637,.64,.021,0xfffcf2,12);
      else for(let j=0;j<4;j++)box(x,10.676,2.805-j*.006,.682-j*.101,.672-j*.096,.013,j%2?white:frame);
    }
    for(let i=0;i<66;i++)box(-5.704+i*.175,8.136,3.253,.065,1.48,.131,0x362f2a);
    for(const x of [-4.72,-1.537,1.537,4.72])box(x,8.143,3.239,1.282,.262,.049,0xfff6ee,12);
    // Ticket terminal directly to the right of the guide counter.
    const x=3.932,y=8.62;
    box(x,y,.002,.603,.434,.061,steel,2);
    box(x,y,.065,.353,.266,1.252,creamWhite);
    box(x,y-.14,.684,.27,.04,.074,dark);
    box(x,y,1.14,.52,.152,.677,creamWhite);
    box(x,y-.084,1.208,.432,.051,.553,frame);
    box(x,y-.116,1.236,.385,.021,.497,0x78adb7,12);
    for(let j=0;j<3;j++)box(x,y-.134,1.289+.128*j,.281,.016,.081,white);
    block(x,y,.634,.47);
    box(x,8.884,2.069,1.111,.147,.647,0x353b40);
    box(x,8.803,2.112,1.031,.025,.558,0x5182ba,12);
    labels.push({text:'门诊服务',x,y:8.778,z:2.576,width:.554,height:.12,color:'#224e70',normal:[0,-1,0]});
    for(let j=0;j<4;j++)for(let i=0;i<3;i++)
      box(x-.299+i*.303,8.782,2.161+.091*j,.225-j*.019,.026,.012,blue);
    // Loose padded seats share the blue upholstery of the photographed desk chair.
    function seat(x,y){
      for(let s of [-1,1]){
        tube([x+s*.201,y-.214,.01],[x+s*.184,y-.089,.438],.017,steel,.017,2);
        tube([x+s*.201,y+.214,.01],[x+s*.184,y+.132,.438],.017,steel,.017,2);
        tube([x+s*.197,y-.124,.416],[x+s*.19,y-.204,.817],.013,steel,.013,2);
      }
      box(x,y,.421,.436,.419,.059,0x346ca6,4);
      box(x,y-.211,.624,.442,.051,.236,0x8b9baf);
    }
    seat(-3.2,8.398);block(-3.2,8.398,.493,.493);
    for(const s of [-1,1])for(let j=0;j<2;j++){
      const y=2.98+j*1.677;
      for(let i=-2;i<=2;i++)seat(3.31*s+i*.584,y);
      block(3.31*s,y,2.97,.515);
    }
    for(const s of [-1,1])plant(s*5.32,1.26,1.5);
    use=[.046,8.171];
  }
  function bedroom(){
    const grad=/六一|研究生/.test(site),six=/启林|华山宿舍6栋/.test(site),rows=six?3:2;
    const step=2.065;
    for(const s of [-1,1])for(let j=0;j<rows;j++){
      if(grad&&s===-1&&j===1)continue;
      const x=s*1.525,y=1.714+j*step;
      const rail=0x6f8083,bed=pick([0x4f8595,0x71a59e,0x8482a3,0x517595]);
      block(x,y,1.116,2.024);
      for(const i of [-1,1])for(const l of [-1,1]){
        box(x+.48*i,y+.978*l,0,.044,.044,2.238,rail);
        box(x+.48*i,y+.978*l,2.235,.049,.049,.027,frame);
      }
      box(x,y,1.775,.99,2,.077,rail);
      box(x,y,1.852,.946,1.97,.117,0xe6e1d6);
      box(x,y-.19,1.966,.934,1.55,.074,bed);
      for(let i=0;i<3;i++)box(x,y-.818+i*.083,2.039,.936,.026,.007,tint(bed,1.31));
      box(x,y+.714,1.971,.59,.353,.116,0xf6f5e8);
      for(const h of [2.058,2.196])box(x-s*.478,y+.319,h,.046,1.304,.04,rail);
      for(let l=0;l<=6;l++)box(x-s*.478,y-.333+.21*l,1.849,.034,.034,.36,rail);
      for(const l of [-1,1])box(x-s*.524,y-.655+l*.198,.008,.04,.041,1.826,rail);
      for(let l=0;l<6;l++)box(x-s*.527,y-.655,.217+l*.269,.043,.412,.043,rail);
      // Side cabinet, writing surface, books and a pinboard.
      box(x+s*.08,y-.706,0,.755,.514,1.738,j%2?oak:0xccc8b6);
      box(x-s*.317,y-.595,.739,.045,.034,.218,frame);
      box(x+s*.26,y+.254,.715,.58,1.394,.053,oak);
      box(x+s*.466,y+.25,.778,.074,1.365,.964,tint(oak,.8));
      box(x+s*.328,y+.275,1.322,.35,1.37,.043,oak);
      for(let i=0;i<13;i++)box(x+s*.293,y-.361+i*.059,1.365,.228,.054,.23+.076*rnd(),pick(inks));
      box(x+s*.42,y+.495,.899,.026,.481,.38,paper);
      for(let i=0;i<4;i++)box(x+s*.4,y+.47,.965+i*.063,.025,.31,.013,blue);
      box(x+s*.19,y+.18,.774,.223,.395,.036,dark);
      box(x+s*.306,y+.18,.81,.022,.39,.244,frame);
      box(x+s*.293,y+.18,.835,.008,.354,.197,0x89aeb0,12);
      tube([x+s*.144,y+.655,.768],[x+s*.144,y+.655,.984],.045,pick(inks));
      const a=x-s*.276;
      box(a,y+.138,.437,.403,.416,.053,oak);
      for(const i of [-1,1])for(const k of [-1,1])box(a+i*.164,y+.138+k*.16,.01,.032,.032,.433,frame);
      box(a-s*.181,y+.138,.481,.041,.406,.368,timber);
    }
    // A split-unit AC and pleated curtains at the balcony window.
    box(0,depth-.157,2.625,1.072,.277,.327,white);
    for(let i=0;i<4;i++)box(0,depth-.302,2.666+i*.022,.94,.025,.013,steel);
    tube([-1.98,depth-.093,2.54],[1.98,depth-.093,2.54],.023,frame);
    for(let s of [-1,1])for(let i=0;i<8;i++){
      box(s*(1.35+i*.082),depth-.084-(i%2)*.034,.43,.088,.057,2.089,i%2?0x506f76:0x65878c);
    }
    if(!six){
      for(let s of [-1,1]){
        const x=s*1.49;
        box(x,5.986,.026,1.067,1.067,2.135,oak);
        for(let i=0;i<2;i++){
          box(x-s*.546,5.722+.542*i,.153,.04,.506,1.913,0xddd0af);
          box(x-s*.576,5.958+.055*i,.937,.041,.027,.209,brass);
        }
        block(x,5.986,1.074,1.091);
      }
    }
    if(grad){
      table(-1.292,3.765,1.56,.856,timber);block(-1.292,3.765,1.56,.856);
      openBook(-1.521,3.649,.775);studyLamp(-.935,3.923,.775);
    }
    if(site.includes('泰山')){
      box(1.56,7.164,0,.439,.421,1.063,white);
      tube([1.56,7.16,1.06],[1.56,7.16,1.18],.063,blue,.18);
      tube([1.56,7.16,1.18],[1.56,7.16,1.49],.18,0x94bec7);
      box(1.56,6.937,.487,.366,.044,.414,steel);
      for(let s of [-1,1])box(1.56+.089*s,6.897,.769,.061,.104,.095,s>0?blue:0xba5943);
      block(1.56,7.164,.448,.428);
    }
    plant(-1.255,7.16,1.114,.207);
    for(const y of [2.125,5.46]){
      box(0,y,height-.073,1.31,.295,.073,steel);
      box(0,y,height-.092,1.23,.262,.023,0xfff7de,12);
    }
    use=[.615,3.584];
  }
  shell();
  const custom=typeof campusRoomDesign==='function' && campusRoomDesign({
    type,site,width,depth,height,left,right,windows,labels,box,face,tube,disk,sheet,sign,block,plant,
    chair,table,openBook,screen,studyLamp,lamp,meal,moon,library,dining,bedroom,medical,shell,
    rnd,pick,tint,white,paper,brass,frame,dark,timber,oak,green,stone,steel,pine,blue,inks,TAU
  });
  if(custom)return {triangles:data.subarray(0,n),spawn,use,exit,clear,labels,width,depth,height,windows,...custom};
  if(hall)dining(); else if(books)library(); else if(ward)medical(); else bedroom();
  return {triangles:data.subarray(0,n),spawn,use,exit,clear,labels,width,depth,height,windows,clock,sheen:ward?.148:undefined};
}
