// SPDX-License-Identifier: MIT
// Observed fixtures are taken from the campus photo series linked in rooms.md.
// Public images are not embedded. The layout is walkable and uses the shared room shell.
function campusRoomDesign(r){
 const {site,width,depth,height:H,right,box,tube,disk,sheet,sign,block,face,plant,meal,table,
   white,steel,frame,tint,rnd,pick,inks,openBook,screen}=r;
 const black=0x242528,nickel=0xb7b9b5,ivory=0xf3f1e5,oak=0xd6b887,graphite=0x353a3c;
 const sides=[-1,1];
 const bar=(a,b,radius,color,seg=8)=>tube(a,b,radius,color,radius,0,seg);
 function vent(x,y,z){
   box(x,y,z,.95,.92,.069,ivory);box(x,y,z-.012,.85,.82,.013,graphite);
   for(let i=0;i<=4;i++)box(x,y,z-.017-i*.003,.78-i*.071,.75-i*.071,.007,i%2?frame:ivory);
   for(const s of sides)box(x+s*.389,y,z-.034,.028,.73,.018,ivory);
   box(x+.247,y-.197,z-.04,.031,.012,.01,0xa3eda4,12);
 }
 function paddedChair(x,y,s){
   // Curved injection-moulded shell, tapered chrome tubular legs and glides.
   for(const i of sides){
     const a=x+i*.202;
     bar([a,y-.179*s,.44],[a,y+.18*s,.44],.014,nickel);
     bar([a,y+.12*s,.43],[a,y+.267*s,.769],.011,nickel);
     for(const j of sides){
       const foot=[a+i*.033,y+j*.247,.02];
       bar(foot,[a,y+j*.162,.436],.012,nickel);
       tube([foot[0],foot[1],.004],foot,.019,black,.016,0,7);
     }
   }
   const back=(a,z)=>[x+(.235-.06*(z-.63)**2)*a,y+s*(.204-.055*a*a+.22*(z-.6)),z-.035*a*a];
   const seat=(a,v)=>[x+.231*a,y+s*(.225*v),.458+.023*a*a-.015*v];
   for(let j=-5;j<5;j++){
     const a=j/5,b=(j+1)/5;
     face(back(a,.61),back(b,.61),back(b,.904),back(a,.904),graphite);
     const p=seat(a,-1),q=seat(b,-1);
     face(p,q,seat(b,.98),seat(a,.98),black);
     face(p,q,[q[0],q[1],q[2]-.039],[p[0],p[1],p[2]-.039],graphite);
   }
   box(x,y,.411,.419,.395,.042,black);
 }
 function pencil(x,y,z){
   const end=[x+.096,y+.098,z+.006];
   bar([x,y,z+.006],end,.005,0x335477,6);
   bar(end,[x+.115,y+.117,z+.006],.005,steel,6);
 }
 function bottle(x,y,z){
   const c=pick([0x5e8583,0x667b89,0xa6ac95,0xe9dfca,0x995951]);
   tube([x,y,z],[x,y,z+.203],.037,c,.039,0,12);
   tube([x,y,z+.203],[x,y,z+.221],.039,nickel,.037,0,12);
   tube([x,y,z+.22],[x,y,z+.258],.037,tint(c,.78),.036,0,12);
 }
 function shadeStudy(x,y){
   const w=3.95;
   block(x,y,w,2.57,.23);
   for(const s of sides){
     for(const d of sides)box(x+s*1.87,y+d*.534,.015,.063,.06,.718,ivory);
     box(x+s*1.87,y,.027,.063,1.16,.064,ivory);
     box(x,y+s*.565,.669,w-.15,.058,.057,ivory);
   }
   box(x,y,.728,w,1.19,.047,oak);
   box(x,y,.776,w-.096,.024,.478,0xe0e5e2);
   box(x,y,1.246,w-.06,.14,.066,white);
   for(const s of sides){
     box(x,y+s*.046,1.232,w-.15,.043,.017,0xdbf1ff,12);
     for(let j=-1;j<=1;j++){
       const a=x+j*1.28,b=y+s*.368;
       paddedChair(a+rnd()*.08,y+s*(.93+.165*rnd()),s);
       if(rnd()<.72){
         if(rnd()<.52)openBook(a,b,.779);
         else for(let i=0;i<3;i++){
           const c=a-.1+i*.014,z=.778+i*.042;
           box(c,b,z,.201,.279,.041,pick(inks));box(c,b-.01,z+.004,.196,.265,.033,ivory);
         }
         pencil(a+.277,b-.06,.779);
       }
       if(rnd()<.55)bottle(a-.45,b-s*.165,.779);
       box(a,y+s*.022,.81,.154,.029,.087,0x999c99);
       for(const j of sides)box(a+j*.032,y+s*.04,.841,.015,.003,.027,black);
     }
     box(x+s*1.92,y,.773,.038,.14,.47,white);
   }
 }
 function referenceLibrary(){
   // Library website, 阅览座位. Preserve a continuous centre aisle.
   sheet(0,8,.003,13.98,15.98,0xd2cdc0);
   for(const d of sides){
     sheet(d*1.076,8,.006,.186,15.94,0x495149);
     for(const y of [3.56,7.58,11.63])shadeStudy(d*3.64,y);
     for(const y of [5.6,9.58,13.73]){
       const x=d*5.722;
       block(x,y,.61,.61);
       box(x,y,0,.64,.64,H,0xa99f8c);
       for(let j=0;j<5;j++)box(x,y,j*.87+.006,.652,.652,.861,0xdbd1be);
       box(x,y,0,.666,.666,.16,0x655e50);
     }
   }
   sheet(0,1.43,.007,13.98,.182,0x4d5550);
   for(let j=-3;j<=3;j++){
     const x=j*1.9;
     box(x,15.829,0,1.867,.23,4.35,j===0?0x5b4e43:0xc49e76);
     for(const s of sides)box(x+s*.826,15.688,.24,.079,.091,3.81,0x624931);
     if(Math.abs(j)>=1)for(let i=0;i<6;i++){
       const z=.265+i*.385;
       box(x,15.519,z,1.72,.408,.047,0xa77e54);
       let start=x-.794;
       for(let k=0;k<21&&start<x+.68;k++){
         const w=.036+.068*rnd();
         box(start+w/2,15.504,z+.047,w-.004,.282,.213+.114*rnd(),pick(inks));
         if(k%2)box(start+w/2,15.361,z+.1,w*.78,.01,.04,ivory);
         start+=w;
       }
     }
   }
   sign('中文社科书阅览室',0,15.584,2.83,2.54,.455,0x25547b);
   table(0,14.34,2.5,.98,oak);block(0,14.34,2.5,.98);
   screen(.62,14.35,.778);openBook(-.41,14.31,.778);
   sign('专题阅读',0,13.84,.604,1.18,.228,0x364a46);
   for(let x=-5.5;x<=5.5;x+=2.75)for(let j=0;j<5;j++){
     const y=1.88+j*3.24;
     box(x,y,H-.322,.161,2.34,.074,nickel);
     for(const d of sides)box(x+d*.043,y,H-.342,.035,2.302,.024,0xf4faff,12);
     if(j%2===0&&Math.abs(x)>1)vent(x,y+1.34,H-.101);
   }
   for(const d of sides)plant(d*1.934,14.58,1.41,.253);
   return {use:[0,13.115],sheen:.14};
 }
 function diningRoom(){
   // 2024 official opening inspection at 莘园: black ceiling coffers,
   // warm rectangular light runs, timber battens and box-lit service niches.
   sheet(0,7,.004,15.99,13.98,0xe4d8c4);
   box(0,7,3.696,15.97,13.95,.052,0x242224);
   for(let j=-3;j<=3;j++){
     const x=j*2.37;
     box(x,7,3.56,.18,13.93,.157,0xb8834c);
     box(x,7,3.551,.095,13.91,.014,0xffd898,12);
     for(const y of [2.5,7.53,12.52])if(j%2)vent(x+1.134,y,3.61);
   }
   for(let j=1;j<=6;j++){
     const y=2.15*j;
     box(0,y,3.553,15.99,.186,.123,0xae7845);
     box(0,y,3.545,15.94,.094,.014,0xffdf9b,12);
   }
   box(0,11.6,3.34,16,4.6,.21,ivory);
   for(let j=0;j<124;j++)box(-7.95+.129*j,11.6,3.251,.094,4.55,.092,j%2?0xc28444:0xac6b34);
   for(const d of sides)for(const y of [3.1,8.46]){
     const x=d*2.38;
     box(x,y,0,.55,.55,3.64,0xd39c5b);block(x,y,.56,.56);
     box(x,y,0,.585,.585,.151,0xad7038);
     for(const t of sides)for(const u of sides)box(x+t*.276,y+u*.276,.151,.02,.02,3.4,0x80573d);
   }
   for(const d of sides)for(const y of [3.04,5.79,8.46]){
     const x=d*4.7;
     table(x,y,2.83,.88,0xdfbf8c);block(x,y,2.94,1.97,.24);
     for(const i of [-1,0,1])for(const k of sides){
       const pos=x+i*.895;
       paddedChair(pos,y+k*.788,k);
       if(rnd()<.24)meal(pos,y+k*.224,.781);
     }
     box(x+.189,y,.778,.195,.12,.121,0x987349);
     box(x+.189,y,.881,.141,.02,.066,white);
   }
   box(0,11.82,0,15.85,1.25,.935,0xd19b64);block(0,12.5,16,3.024);
   box(0,11.813,.915,15.91,1.351,.082,0xf1e2cf);
   box(0,11.15,.88,15.82,.071,.038,0xffce80,12);
   box(0,11.178,0,15.82,.057,.126,0x674a37);
   for(let j=-2;j<=2;j++){
     const x=j*3.06;
     box(x,12.267,1.,3.033,.157,1.38,0x554d43);
     box(x,11.925,1.086,2.995,.53,.18,0x797774);
     for(let i=-2;i<=2;i++){
       box(x+i*.516,11.74,1.259,.47,.396,.039,0xbec3bb);
       meal(x+i*.516,11.729,1.308);
     }
     for(const d of sides){
       box(x+d*1.485,11.694,.994,.053,.059,1.479,0x91734c);
       box(x+d*1.519,11.702,.12,.014,1.19,.786,0x85532e);
     }
     box(x,11.673,1.532,2.951,.066,.043,nickel);
     box(x,11.41,2.311,3.057,.8,.923,0xba7f45);
     box(x,11.013,2.449,2.457,.082,.405,0xffd389,12);
     sign(['烧味饭','自选快餐','莘园食堂','粉面汤品','风味小炒'][j+2],x,10.942,2.647,2.344,.348,0xf4c884,'#562e14');
     box(x,11.084,3.1,2.932,.122,.072,0xffce7d,12);
     box(x+.94,11.368,1.,.262,.202,.334,graphite);
     box(x+.94,11.26,1.079,.206,.021,.172,0x9cc3ca,12);
   }
   for(const s of sides)plant(6.97*s,10.046,1.5);
   return {use:[0,10.31],sheen:.13};
 }
 function huashan(){
   // White painted tubular bedframes, paired powder-blue lockers, pale desk
   // surfaces and exposed service lines in the school inspection photographs.
   const powder=0x90bece,trim=0xdbe3df;
   sheet(0,3.9,.002,4.17,7.76,0xd6cbbb);
   for(const s of sides){
     const mid=s*1.473;
     for(let i=0;i<3;i++){
       const y=1.309+i*2.128;
       block(mid,y,1.159,2.056,.241);
       for(const t of sides){
         const a=y+t*1.018;
         for(const d of sides){
           const x=mid+d*.528;
           bar([x,a,.007],[x,a,2.27],.036,ivory,12);
           tube([x,a,.002],[x,a,.051],.045,frame);
         }
         for(const z of [1.84,2.26])bar([mid-.528,a,z],[mid+.528,a,z],.028,ivory);
         for(let j=-3;j<=3;j++)bar([mid+.129*j,a,1.84],[mid+.129*j,a,2.267],.011,ivory);
       }
       box(mid,y,1.748,1.088,2.046,.093,ivory);
       for(let j=0;j<19;j++)box(mid,y-.937+.104*j,1.728,1.016,.098,.026,0xc6ab85);
       box(mid,y,1.842,1.,1.951,.097,pick([0xa5bbc2,0xaba2aa,0xd9dec9]));
       box(mid,y+.664,1.942,.615,.339,.091,white);
       box(mid,y-.467,1.936,.91,.84,.083,pick([0x567a96,0x849979,0x829aab]));
       for(const z of [1.89,2.206])bar([s*.948,y-.923,z],[s*.948,y+.493,z],.023,ivory);
       for(let j=0;j<=9;j++)bar([s*.948,y-.916+j*.155,1.89],[s*.948,y-.916+j*.155,2.211],.011,trim);
       const a=y+.739;
       for(const t of sides)bar([s*.734,a+t*.171,.019],[s*.951,a+t*.171,1.812],.027,ivory,12);
       for(let j=0;j<6;j++){
         const x=.757+j*.034;
         bar([s*x,a-.168,.208+j*.287],[s*x,a+.168,.208+j*.287],.024,ivory,10);
       }
       block(s*.85,a,.255,.386,.231);
       box(s*1.677,y-.198,.751,.732,1.516,.053,oak);
       box(s*1.988,y-.239,.827,.065,1.409,.777,white);
       for(let j=0;j<2;j++)box(s*1.827,y-.413,1.166+j*.367,.365,.981,.028,ivory);
       for(let j=0;j<6;j++)box(s*1.831,y-.684+j*.07,1.195,.183,.063,.187+.122*rnd(),pick(inks));
       for(const t of sides){
         box(s*1.774,y+t*.658,.03,.53,.382,.702,0xc4d3d3);
         box(s*1.492,y+t*.658,.05,.039,.358,.653,powder);
         bar([s*1.457,y+t*.546,.569],[s*1.457,y+t*.546,.65],.008,steel);
       }
       box(s*1.454,y+.663,.819,.97,.516,.882,trim);
       box(s*.959,y+.66,.85,.032,.504,.827,powder);
       for(const t of sides)bar([s*.939,y+.66+t*.148,1.13],[s*.939,y+.66+t*.148,1.267],.009,steel);
       box(s*1.282,y-.036,.438,.335,.34,.047,ivory);
       for(const d of sides)for(const j of sides)
          bar([s*1.282+d*.137,y-.036+j*.136,0],[s*1.282+d*.137,y-.036+j*.136,.438],.014,steel);
       if(i%2)openBook(s*1.602,y-.058,.805);
       bottle(s*1.637,y-.539,.805);
     }
     bar([s*2.064,.18,H-.12],[s*2.064,7.69,H-.12],.032,ivory);
   }
   box(0,7.582,2.471,1.075,.321,.366,0xf6f1e4);
   for(let j=0;j<4;j++)box(0,7.411,2.503+j*.021,.924,.025,.013,0x8d9291);
   box(.376,7.418,2.724,.067,.022,.027,0x75a697);
   bar([.489,7.592,2.694],[1.98,7.592,2.694],.021,white);
   for(const y of [1.9,4.91]){
     box(0,y,H-.073,.191,1.485,.042,steel);
     for(const s of sides)box(s*.052,y,H-.095,.038,1.446,.032,white,12);
   }
   return {use:[.34,3.74],sheen:.052};
 }
 if(site==='图书馆总馆')return referenceLibrary();
 if(site.startsWith('莘园'))return diningRoom();
 if(site.startsWith('华山宿舍'))return huashan();
}
