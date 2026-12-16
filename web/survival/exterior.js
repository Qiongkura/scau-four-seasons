// SPDX-License-Identifier: MIT
// Near-field models use the original gate coordinates in the shared WebGL cells.
// Separate the archived distant geometry without moving a single road/barrier.
let campusExterior=null;
async function loadExterior(unpack){
 const data=await unpack('exterior'),h=new DataView(data).getUint32(0,true);
 const m=JSON.parse(new TextDecoder().decode(new Uint8Array(data,4,h)));
 const n=m.groups.reduce((total,g)=>total+g[0],0);
 if(m.version!==1||n%3||data.byteLength!==4+h+6*m.vertices+7*n+n/3)throw Error('牌坊模型数据不完整');
 campusExterior={...m,n,data:new Uint8Array(data,4+h)};
}
function decodeExterior(dst,off,m){
 const {vertices:v,n,data:d,palette}=m;
 const a=new Int16Array(3*v);
 function zig(x){return (x>>>1)^-(x&1)}
 for(let j=0;j<3;j++){
  const start=2*j*v;
  let x=0;
  for(let i=0;i<v;i++)a[i*3+j]=x+=zig(d[start+i]|d[start+i+v]<<8);
 }
 const base=v*6,norm=base+4*n,face=norm+3*n;
 const out=new Int16Array(dst.buffer,dst.byteOffset,dst.byteLength/2);
 let vertex=0,color;
 for(let i=0,j=off;i<n;i++,j+=14){
  const p=base+i;
  vertex+=zig(d[p]|d[p+n]<<8|d[p+2*n]<<16|d[p+3*n]<<24);
  const q=vertex*3;
  if(q<0||q>=a.length)throw Error('牌坊顶点越界');
  out[j>>1]=a[q];out[(j>>1)+1]=a[q+1];out[(j>>1)+2]=a[q+2];
  if(i%3===0)color=palette[d[face+i/3]];
  dst[j+6]=color[0];dst[j+7]=color[1];dst[j+8]=color[2];dst[j+9]=color[3];
  dst[j+10]=d[norm+i];dst[j+11]=d[norm+i+n];dst[j+12]=d[norm+i+2*n];
 }
}
function shadeDistantGate(packed){
 // Matching material IDs keep the plaque, stone and tiles consistent during
 // the distance switch, including when running on the lightweight profile.
 const recipes=new Map();
 for(const [kind,colors] of [
   [12,[0xd4caaf,0xc6b390]],[13,[0x32614a,0x427956,0x407051,0x456f56]],
   [14,[0xffcb58]],[15,[0x796c56]],[16,[0xd6cfbb,0xe9e5d8]],
   [17,[0xdbccb3,0xd5c5a9,0xb69d77]],[30,[0xc5d5cd]],[31,[0x838071]]
 ])for(const rgb of colors)recipes.set(rgb,kind);
 for(let i=0;i<packed.length;i+=42){
  const id=recipes.get(packed[i+6]<<16|packed[i+7]<<8|packed[i+8]);
  if(id)for(let j=i+9;j<i+42;j+=14)packed[j]=id;
 }
}
// street12.py / manholes. Decimation left the casting split into separately
// quantised triangles within ±1 mm of the asphalt. Refit each existing group
// to one cover with a continuous top and a narrow bevel down into the road.
function fitGateCovers(b,groups){
 const view=new DataView(b.buffer,b.byteOffset,b.byteLength);
 for(const [cell,x,y,r,count] of [
   [38,-132.43,-548,.327,84],[38,-129.348,-552.17,.342,84],
   [38,-141.72,-550.03,.306,88],[41,-123.05,-523.01,.311,88]
 ]){
   const g=groups[cell],at=groups.slice(0,cell).reduce((s,c)=>s+14*c[0],0);
   const offsets=[];
   for(let i=at;i<at+14*g[0];i+=42){
     const rgb=b[i+6]<<16|b[i+7]<<8|b[i+8];
     if(rgb!==0x272424&&rgb!==0x514c42&&rgb!==0x262d2e)continue;
     if(Math.abs(g[2]+view.getInt16(i,true)*g[5]-x)>.35||
        Math.abs(g[3]+view.getInt16(i+2,true)*g[6]-y)>.35||
        Math.abs(g[4]+view.getInt16(i+4,true)*g[7]-.13)>.02)continue;
     offsets.push(i,i+14,i+28);
   }
   if(offsets.length!==3*count)continue;
   let idx=0;
   const steps=28,centre=[0,0,.135];
   function edge(i,outer=false){
     const a=i*2*Math.PI/steps,d=outer?1:.952;
     return [d*Math.cos(a),d*Math.sin(a),outer?.126:.135];
   }
   function triangle(...points){
     for(const [u,v,z] of points){
       const pos=[x+r*u,y+r*v,z],i=offsets[idx++];
       for(let j=0;j<3;j++)view.setInt16(i+2*j,Math.round((pos[j]-g[2+j])/g[5+j]),true);
       b.set([Math.round(127+u*127),Math.round(127+v*127),0,42,0,0,127],i+6);
     }
   }
   for(let j=0;j<steps;j++){
     const a=edge(j),c=edge(j+1),outer=edge(j,true),next=edge(j+1,true);
     if(j*2<count-3*steps){
       const mid=[(a[0]+c[0])/3,(a[1]+c[1])/3,.135];
       triangle(centre,a,mid);triangle(centre,mid,c);triangle(a,c,mid);
     }else triangle(centre,a,c);
     triangle(a,outer,next);triangle(a,next,c);
   }
 }
}
function replaceExterior(id,b,g){
 const m=campusExterior;
 if(!m||!m.mask[id])return b;
 if(id==='fine')fitGateCovers(b,g);
 const gate=[];
 for(const [j,n,spans] of m.mask[id]){
  if(g[j]?.[0]!==n)throw Error('原版牌坊分组不匹配');
  const start=g.slice(0,j).reduce((offset,c)=>offset+14*c[0],0);
  const size=spans.reduce((s,x,i)=>s+(i%2?x:-x),0)*42;
  const old=new Uint8Array(size);
  let at=start,take=0,p=start;
  for(let i=0;i<spans.length;i+=2){
   const a=start+42*spans[i],end=start+42*spans[i+1];
   old.set(b.subarray(a,end),take);take+=end-a;
   b.copyWithin(at,p,a);at+=a-p;p=end;
  }
  const end=start+14*n;
  shadeDistantGate(old);
  b.copyWithin(at,p,end);b.set(old,end-size);
  gate.push([j,g[j],size/14]);
 }
 for(const [j,c,count] of gate.reverse()){
  c[0]-=count;
  g.splice(j+1,0,[count,0,...c.slice(2,8),-134.44,-540.10,7.75,29,-1]);
 }
 if(id!=='fine')return b;
 const combined=new Uint8Array(b.length+14*m.n);
 combined.set(b);decodeExterior(combined,b.length,m);
 g.push(...m.groups);
 m.data=null;
 return combined;
}
function exteriorVisible(c,eye,pass,quality){
 if(!c.exterior)return true;
 // All parts switch together, well beyond the close-up reading distance.
 // For mirrors and shadows retain the lightweight original silhouette.
 const radius=quality==='精细'?64:quality==='流畅'?0:46;
 const close=pass===0&&Math.hypot(eye[0]+134.44,eye[1]+540.1)<radius;
 return c.exterior===(close?1:-1);
}
function exteriorMaterials(source){
 return source.replace('uniform float fine;',String.raw`
   uniform float fine;
   uniform float riding;
   uniform vec3 bikeOrigin,bikeFront,bikeUp,bikeRight;
   uniform vec2 bikeAngles;
   // Profiles measured against the actual feet of the meshes. Evaluate
   // on the road itself, leaving no decal or extra plane above the tarmac.
   float entryShade(vec2 p) {
     vec2 bus=abs(p+vec2(121.89,514.292));
     if(bus.x<2.3&&bus.y<5.4){
       vec2 delta=bus-vec2(1.135,2.328);
       float axle=1.-smoothstep(.11,.64,length(delta*vec2(1.4,.89)));
       float tread=1.-smoothstep(.055,.215,length(delta*vec2(1.19,1.)));
       float chassis=length(max(vec2(0.),bus-vec2(.63,3.64)));
       float body=1.-smoothstep(.03,1.54,chassis);
       return (1.-.46*body)*(1.-.38*axle)*(1.-.64*tread);
     }
     vec2 q=vec2(abs(p.x+134.44),p.y+540.1);
     if(q.y>13.)return .64+.36*smoothstep(2.77,3.18,length(p+vec2(134.23,522.22)));
     if(abs(q.y)<5.&&q.x>2.){
       float col=min(abs(q.x-4.25),min(abs(q.x-9.77),abs(q.x-13.87)));
       vec2 edge=vec2(col,abs(abs(q.y)-2.25))-vec2(.70);
       float d=length(max(edge,vec2(0.)));
       d=min(d,length(max(edge+vec2(.33,-1.1),vec2(0.))));
       return .46+.54*smoothstep(-.05,.69,d);
     }
     if(q.y< -5.3&&q.y> -18.4&&q.x<10.6){
       if(q.x<3.47){
         float dx=abs(mod(q.x-.164,1.16)-.58);
         return .47+.53*smoothstep(.10,.44,length(vec2(dx,q.y+16.35)));
       }
       // Both banks contain four inner pots and five outer pots.
       float row=clamp(round((-q.y-6.35)/2.73),0.,q.x>6.?4.:3.);
       float d=length(q-vec2(q.x>6.?9.64:3.71,-6.35-2.73*row));
       return .45+.55*smoothstep(.18,.65,d);
     }
     return 1.;
   }`).replace('float soft=texture(shade,',String.raw`
   // Chashan stone, fired glaze, relief and gold. The stone veins, drip
   // streaks and mineral grain stay fixed to local metric coordinates.
   if(k>=12&&k<=17){
     vec3 q=w-vec3(-134.44,-540.1,.13);
     vec2 ab=abs(n.z)>.72?q.xy:vec2(abs(n.y)>.56?q.x:q.y,q.z);
     float body=noise(ab*1.34)+.41*noise(ab*4.23);
     float grain=noise(118.*ab)+.48*noise(59.*ab);
     float streak=noise(ab*vec2(11.,1.34))+.44*noise(ab*vec2(21.,3.2));
     float sharp=1.-smoothstep(9.,31.,dist);
     float facing=pow(clamp(dot(n,normalize(sun+ray)),0.,1.),54.);
     if(k==14){
       float edge=1.-smoothstep(.24,.85,abs(n.y));
       rgb=mix(vec3(1.,.795,.337),vec3(.651,.402,.096),edge);
       rgb*=1.+.13*body+.08*grain*sharp;
       sheen=rgb*(.245+.19*l+.29*facing);
       spec=.72*facing;
     }else if(k==13){
       float dust=.47*body+.27*grain*sharp;
       rgb*=vec3(.90,.96,.967)*(1.+dust*.44);
       rgb=mix(rgb,vec3(.42,.416,.235),.14*smoothstep(.015,.25,-dust));
       sheen=glassLight(n,ray)*(.13+.16*max(0.,body));
       spec=.42*facing;
     }else if(k==15){
       rgb*=vec3(.87,.83,.78)*(1.+.16*body+.055*streak);
     }else if(k==12||k==16||k==17){
       float foot=1.-smoothstep(.08,1.02,q.z+.27*body);
       float weather=.46+.38*foot+.16*smoothstep(6.2,8.45,q.z);
       float drips=weather*(1.-smoothstep(-.42,.04,streak+.31*body));
       rgb*=1.+.14*body+.11*sharp*grain-.12*foot+.031*streak;
       rgb*=mix(vec3(1.),vec3(.857,.762,.637),drips*.64);
       spec=.032*facing;
       if(k==17)rgb*=.935;
     }
   }
   if(k==19){
     float backlit=max(0.,dot(-ray,sun));
     l=.26+.74*l+.11*backlit;
     rgb*=1.+.18*noise(w.xy*58.);
     s=mix(s,.58,.14);
   }else if(k==30){
     sheen=vec3(1.,.84,.52)*(.08+2.1*night);
   }else if(k==31){
     vec2 face=vec2(dot(w.xy,vec2(.733,.68)),w.z);
     rgb*=vec3(1.4,1.33,1.23)*(1.+.19*noise(face*62.)+.12*noise(face*8.));
     rgb*=1.-.18*(1.-smoothstep(.11,.24,w.z));
   }else if(k==42){
     vec2 u=col.xy*(255./127.)-1.;
     float r=length(u),band=abs(fract(8.41*u.x+.5)-.5);
     float aa=clamp(fwidth(u.x)*4.2,.019,.49);
     float rib=(1.-smoothstep(.05-aa,.05+aa,band))*(1.-smoothstep(.84,.91,r));
     float hole=1.-smoothstep(.043,.061,length(abs(u)-vec2(0.,.703)));
     rgb=vec3(.318,.298,.259)*(1.+.14*noise(w.xy*72.)-.40*rib-.54*hole-.40*smoothstep(.91,.94,r));
     spec=.12*pow(max(0.,dot(reflect(-ray,n),sun)),28.);
   }
   float soft=texture(shade,`).replace('outColor=vec4(tint,(k==3&&hasMirror==1&&pass==0)?.0:1.);',String.raw`
   outColor=vec4(tint,(k==3&&hasMirror==1&&pass==0)?.0:1.);
   // Group the three overhead fixtures on each mast into one pool of light.
   // A lower pair illuminates the footway. Distances are in campus metres.
   if(night>.001&&abs(w.x+134.44)<34.&&abs(w.y+538.)<34.&&w.z<12.){
     vec3 lit=vec3(0.);
     for(int i=0;i<4;i++){
       float dir=i<2?-1.:1.;
       vec2 pole=vec2(-134.44+14.96*dir,(i==0||i==2)?-549.921:-526.21);
       vec3 d=vec3(pole-vec2(1.405*dir,0.),9.37)-w;
       float d2=dot(d,d);
       vec3 L=d*inversesqrt(max(.001,d2));
       float reach=(1.-smoothstep(72.,358.,d2))*smoothstep(.04,.87,L.z);
       float diffuse=.10+.90*max(0.,dot(n,L));
       float wet=(k==5||k==4)?rain*pow(max(0.,dot(reflect(-L,n),ray)),24.):0.;
       float path=1.-smoothstep(8.,65.,dot(w.xy-pole,w.xy-pole));
       lit+=vec3(.99,.835,.62)*(reach*(.355*diffuse*rgb+.35*wet)+
            .14*path*rgb*(1.-smoothstep(1.4,6.4,w.z)));
     }
     outColor.rgb+=night*lit;
   }
   if(k<10&&k!=3&&n.z>.46){
     if(abs(w.z-.13)<.024&&abs(w.x+134.44)<16.6&&abs(w.y+534.)<26.){
       float fade=smoothstep(142.,184.,dist);
       outColor.rgb*=mix(entryShade(w.xy),1.,fade);
     }
     if(riding>.5&&dist<4.){
       vec3 d=w-bikeOrigin+1.52763*bikeUp;
       vec2 b=vec2(dot(d,bikeRight),dot(d,bikeFront));
       if(abs(b.x)<.64&&abs(b.y)<1.08){
         // The tilted steering axis trails the front contact patch by 37 mm.
         float tr=.03663;
         vec2 dq=b-(b.y>0.?vec2(-tr*sin(bikeAngles.x),.51072+tr*(1.-cos(bikeAngles.x))):vec2(0.,-.52934));
         float tyre=length(dq*vec2(1.85,1.));
         float shade=.52*(1.-smoothstep(.016,.14,tyre))+.20*(1.-smoothstep(.07,.35,tyre));
         shade+=.15*(1.-smoothstep(.09,.87,length(b*vec2(1.7,1.))));
         outColor.rgb*=1.-shade*(1.-smoothstep(.033,.115,abs(dot(d,bikeUp))));
       }
     }
   }`);
}
