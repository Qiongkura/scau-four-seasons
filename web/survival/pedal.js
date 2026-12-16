// SPDX-License-Identifier: MIT
// Small-wheel step-through commuter, drawn in the R69 rider coordinate system.
// All dimensions in metres. The existing blue-bike VAO supplies the rider.
function buildPedalBike(packed,cells,parked=false){
 const hands=[];
 for(const cell of cells){
  let start=-1;
  for(let i=cell.first,end=i+cell.n;i<=end;i+=3){
   const part=i<end?packed[14*i+9]:0;
   if(part>=24&&part<=26){
    if(start<0)start=i;
   }else if(start>=0){
    hands.push({...cell,first:start,n:i-start});start=-1;
   }
  }
 }
 const data=[],tau=2*Math.PI,{cos,sin}=Math;
 const plus=(p,q)=>p.map((v,j)=>v+q[j]),mul=(p,s)=>p.map(v=>v*s),diff=(p,q)=>plus(p,mul(q,-1));
 const norm=v=>mul(v,1/(Math.hypot(...v)||1)),dot3=(p,q)=>p.reduce((s,v,j)=>s+v*q[j],0);
 const cross3=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
 const clip=(x,a,b)=>Math.max(a,Math.min(x,b));
 const coat=[233,158,40],bright=[251,198,67],rubber=[32,34,36],tyre=[42,40,37],
  leather=[104,64,43],stitch=[161,103,60],silver=[179,185,182],steel=[105,115,114],
  navy=[39,53,56],rim=[57,73,73],white=[235,230,205],red=[190,48,33],amber=[236,134,34];
 const front=[0,.51072,-1.33763],rear=[0,-.52934,-1.33763],crank=[0,-.076,-1.23263];
 function vertex(p,n,c,id){data.push(...p,c[0]/255,c[1]/255,c[2]/255,id/255,...n)}
 function quad(a,b,c,d,col,id){
  const n=norm(cross3(diff(b,a),diff(c,a)));
  for(const p of [a,b,c,a,c,d])vertex(p,n,col,id);
 }
 function box(o,size,col,id){
  for(let k=0;k<3;k++)for(const sign of [-1,1]){
   const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>{
    const p=o.slice();p[k]+=sign*.5*size[k];
    const u=(k+1)%3,v=(k+2)%3;
    p[u]+=a*size[u]*.5;p[v]+=b*size[v]*.5;
    return p;
   });
   if(sign===-1)corners.reverse();quad(...corners,col,id);
  }
 }
 // Parallel-transported sections avoid visible twists on the fork and cables.
 function tube(points,radius,col,id,n=9,closed=false){
  if(parked)n=Math.max(4,Math.ceil(n*.58));
  let prev=null,first=null,U;
  const count=points.length,at=i=>points[closed?(i+count)%count:clip(i,0,count-1)];
  for(let i=0;i<count+(closed?1:0);i++){
   const centre=at(i),t=norm(diff(at(i+1),at(i-1)));
   if(!U)U=Math.abs(t[0])<.85?[1,0,0]:[0,1,0];
   U=norm(diff(U,mul(t,dot3(U,t))));
   const V=cross3(t,U),r=typeof radius==='number'?radius:radius[i%count];
   const next=i===count?first:Array.from({length:n},(_,j)=>{
    const a=j*tau/n,N=plus(mul(U,cos(a)),mul(V,sin(a)));
    return [plus(centre,mul(N,r)),N];
   });
   if(!first)first=next;
   if(prev)for(let j=0;j<n;j++){
    let k=(j+1)%n;
    for(const p of [prev[j],prev[k],next[k],prev[j],next[k],next[j]])vertex(...p,col,id);
   }
   if(!closed&&(i===0||i===count-1)){
    const face=mul(t,i===0?-1:1);
    for(let j=0;j<n;j++)for(const p of [centre,next[j][0],next[(j+1)%n][0]])vertex(p,face,col,id);
   }
   prev=next;
  }
 }
 const rod=(a,b,r,c,id,n=8)=>tube([a,b],r,c,id,n);
 const polar=(o,a,r,x=0)=>plus(o,[x,r*sin(a),r*cos(a)]);
 const ring=(o,r,w,col,id,m=56,n=8)=>{
  if(parked)m=4*Math.ceil(m/6);
  tube(Array.from({length:m},(_,j)=>polar(o,j*tau/m,r)),w,col,id,n,true);
 };
 function cable(a,b,c,d,r,col,id){
  const points=Array.from({length:16},(_,j)=>{
   const t=j/15,u=1-t;
   return a.map((v,k)=>v*u**3+3*b[k]*t*u*u+3*c[k]*u*t*t+d[k]*t**3);
  });
  tube(points,r,col,id,6);
 }
 function wheel(o,id){
  ring(o,.172,.018,tyre,id,60,12);ring(o,.151,.0075,silver,id);
  for(const s of [-1,1])ring(plus(o,[s*.016,0,0]),.168,.0018,white,id,48,5);
  rod(plus(o,[-.037,0,0]),plus(o,[.037,0,0]),.018,steel,id,16);
  for(let j=0;j<28;j++){
   const a=tau*j/28,s=j%2?1:-1;
   rod(polar(o,a+(j%4<2?.68:-.68),.014,s*.025),polar(o,a,.149),.00086,silver,id,5);
   if(j===4||j===18)rod(polar(o,a,.097),polar(o,a,.138),.005,amber,id);
  }
  rod(polar(o,0,.131),polar(o,0,.149),.0027,rubber,id);
  // The painted mudguard and stays remain with the frame, not the spinning hub.
  const body=id===29?28:20;
  const fender=Array.from({length:26},(_,j)=>polar(o,-1.65+j*.101,.214));
  tube(fender,.023,coat,body,10);
  for(const s of [-1,1]){
   rod(plus(o,[s*.034,0,0]),polar(o,-1.20,.212,s*.021),.0028,steel,body);
   rod(plus(o,[s*.039,0,0]),plus(o,[s*.045,0,0]),.009,silver,body);
  }
 }
 wheel(rear,21);wheel(front,29);
 const seat=[0,-.213,-.745],head=[0,.378,-1.025];
 // Open low step, seat post, rear triangle, hub and chain.
 tube([seat,[0,-.172,-.887],crank],.0185,coat,20,16);
 tube([crank,[0,.094,-1.213],[0,.177,-1.187],head],.026,coat,20,16);
 tube([[0,-.134,-1.018],[0,-.037,-1.081],[0,.062,-1.092],[0,.154,-1.074],[0,.339,-.911]],.015,bright,20,12);
 for(const s of [-1,1]){
  const axle=plus(rear,[s*.038,0,0]);
  rod(axle,[s*.021,-.158,-.955],.0098,coat,20);
  rod(axle,plus(crank,[s*.016,0,0]),.012,coat,20);
 }
 rod([0,-.188,-.836],[0,-.227,-.69],.014,silver,20);
 // Rounded leather saddle, with a broad rear and a narrow, turned-up nose.
 {
  const sections=[[-.322,.003,-.67,.006],[-.315,.054,-.669,.021],[-.294,.082,-.667,.027],
   [-.253,.09,-.668,.032],[-.212,.078,-.675,.03],[-.17,.045,-.68,.025],
   [-.118,.032,-.679,.022],[-.088,.027,-.674,.018],[-.077,.002,-.674,.005]];
  let row;
  for(const [y,rx,z,rz] of sections){
   const next=Array.from({length:16},(_,j)=>{
    const a=tau*j/16;
    return [[rx*cos(a),y,z+rz*sin(a)],norm([rz*cos(a),0,rx*sin(a)])];
   });
   if(row)for(let j=0;j<16;j++){
    const k=(j+1)%16;
    for(const p of [row[j],next[j],next[k],row[j],next[k],row[k]])vertex(...p,j<8?leather:[74,45,32],20);
   }
   row=next;
  }
  const point=([y,r,z],s)=>[s*r,y,z];
  tube([...sections.map(q=>point(q,1)),...sections.slice().reverse().map(q=>point(q,-1))],.0017,stitch,20,6,true);
  for(const s of [-1,1])tube([[s*.043,-.272,-.687],[s*.021,-.229,-.712],[s*.019,-.167,-.7]],.0042,steel,20,8);
  box([0,-.303,-.707],[.088,.028,.037],navy,20);
  box([0,-.319,-.707],[.074,.008,.024],red,20);
 }
 rod(plus(crank,[-.068,0,0]),plus(crank,[.068,0,0]),.021,steel,32,16);
 ring(plus(crank,[.051,0,0]),.082,.0062,steel,32,44,7);
 ring(plus(rear,[.051,0,0]),.035,.0048,steel,21,24,7);
 for(let j=0;j<5;j++)rod(plus(crank,[.051,0,0]),polar(crank,j*tau/5,.082,.051),.005,silver,32);
 for(const s of [-1,1]){
  rod(plus(crank,[.051,0,s*.085]),plus(rear,[.051,0,s*.038]),.004,rubber,20);
  const pin=plus(crank,[.073*s,0,.159*s]),id=s===1?33:34;
  rod(plus(crank,[s*.067,0,0]),pin,.0135,silver,32);
  box(plus(pin,[s*.06,0,0]),[.095,.069,.019],navy,id);
  box(plus(pin,[s*.06,-.035,0]),[.062,.004,.01],amber,id);
 }
 // Steering stem is co-axial with the existing fork pivot from bikeVS.
 const pivot=[0,.40865,-1.11363],axis=[0,-.322,.947];
 const along=t=>plus(pivot,mul(axis,t));
 rod(along(.045),along(.25),.03,coat,20,18);
 rod(along(.018),along(.613),.016,silver,28,18);
 for(let k=0;k<3;k++)rod(along(.24+k*.01),along(.248+k*.01),.031,k===1?white:navy,28,16);
 for(const s of [-1,1]){
  tube([plus(front,[s*.036,0,0]),[s*.04,.456,-1.226],[s*.026,.409,-1.114],along(.035)],.0125,coat,28,12);
  tube([[s*.037,.511,-1.337],[s*.09,.661,-.912],[s*.101,.70,-.871]],.0048,steel,28);
 }
 // Tapered steel front basket. Real wire openings preserve the road view.
 function rimLoop(t,r,col){
  const W=.144+.044*t,D=.12+.047*t,curve=.025;
  const pos=[];
  for(let k=0;k<4;k++)for(let j=0;j<6;j++){
   const a=k*tau/4+j*tau/20;
   pos.push([(k===0||k===3?1:-1)*(W-curve)+curve*cos(a),.591+(k<2?1:-1)*(D-curve)+curve*sin(a),-.863+.268*t]);
  }
  tube(pos,r,col,27,8,true);
 }
 rimLoop(0,.005,navy);rimLoop(1,.0065,rim);rimLoop(.945,.003,navy);rimLoop(.28,.0025,rim);
 for(const s of [-1,1]){
  for(let i=-7;i<=7;i++){
   const a=i/7;
   rod([a*.122,.591+s*.12,-.863],[a*.163,.591+s*.167,-.595],.0019,navy,27,5);
   if(s===1)rod([a*.122,.471,-.863],[a*.122,.711,-.863],.0018,rim,27,5);
  }
  for(let i=-6;i<=6;i++)rod([s*.144,.591+i*.016,-.863],[s*.188,.591+i*.0237,-.595],.0019,navy,27,5);
  tube([[s*.133,.70,-.872],[s*.136,.477,-.872],[s*.03,.425,-.873],along(.253)],.0067,steel,28);
 }
 box([0,.737,-.714],[.123,.007,.038],navy,27);
 box([0,.742,-.712],[.109,.005,.019],white,27);
 rod([0,.652,-.895],[0,.731,-.895],.032,navy,28,18);
 rod([0,.73,-.895],[0,.738,-.895],.027,white,28,18);
 // Swept handlebars fitted to the rider's left and right hand positions.
 tube([along(.572),[0,.231,-.522],[0,.318,-.492]],.018,navy,22,14);
 rod([-.039,.318,-.49],[.039,.318,-.49],.021,steel,22,18);
 for(const s of [-1,1]){
  tube([[0,.318,-.49],[s*.089,.318,-.49],[s*.134,.307,-.497],[s*.179,.287,-.504],[s*.302,.276,-.511]],.012,silver,22,14);
  const L=t=>[s*(.181+.122*t),.287-.011*t,-.504-.007*t];
  rod(L(0),L(1),.019,leather,22,20);
  for(let i=0;i<20;i+=parked?4:1)rod(L(i/20),L(i/20+.017),.01945,i%4?leather:stitch,22,12);
  for(const t of [0,.974])rod(L(t),L(t+.044),.0205,navy,22,14);
  box([s*.165,.304,-.501],[.028,.038,.034],navy,22);
  tube([[s*.165,.317,-.506],[s*.19,.348,-.505],[s*.245,.363,-.511],[s*.288,.355,-.518]],.0054,steel,22,9);
  cable([s*.155,.317,-.506],[s*.045,.456,-.49],[-s*.198,.365,-.816],[s*.033,.358,-.998],.0034,rubber,22);
 }
 const bell=[.108,.332,-.474];
 rod([.108,.315,-.504],bell,.009,steel,22);
 tube([bell,plus(bell,[0,0,.006]),plus(bell,[0,0,.019]),plus(bell,[0,0,.023])],[.024,.025,.017,.007],bright,22,22);
 rod(plus(bell,[0,0,.022]),plus(bell,[0,0,.027]),.0045,silver,22);
 rod([.107,.327,-.479],[.143,.294,-.47],.0038,steel,22);
 box([.144,.291,-.47],[.016,.013,.008],navy,22);
 // Two machined bolts and a small painted stripe on the stem clamp.
 for(const s of [-1,1])rod([s*.015,.312,-.477],[s*.015,.312,-.468],.0048,silver,22,6);
 rod([-.005,.318,-.49],[.005,.318,-.49],.0215,bright,22,18);
 if(parked){
  // Keep the pedal geometry and wheelbase of the rider view. Add a steel
  // prop and rubber foot only on the stationary frame.
  tube([[-.037,-.175,-1.226],[-.116,-.264,-1.337],[-.208,-.295,-1.513]],.009,steel,20,10);
  box([-.211,-.295,-1.51963],[.047,.066,.016],rubber,20);
 }
 return {data:new Float32Array(data),hands};
}
