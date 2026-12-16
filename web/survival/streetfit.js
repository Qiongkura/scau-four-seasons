// SPDX-License-Identifier: MIT
// Reproject the original paint XY coordinates in roadSurfaceTile. The same
// asphalt fragments receive their normal map, shadows, rain and lane paint.
const streetDashes=[];
function streetTree(terrain,x,y,z,t){
 if(x> -360&&x< -345&&y> -87&&y< -40){
   for(const [u,v,a,b] of streetTreeRows)if(Math.abs(x-u)<.025&&Math.abs(y-v)<.025)
     return [a,b,terrain.height(a,b)-.14];
 }
 return [x,y,z];
}
function streetInk(ctx,x,y,span){
 const reach=span*.5+3.5;
 ctx.save();
 ctx.beginPath();
 // Keep the pavement and direction arrows in the red/green channels.
 // Only pavement can receive a dash. A stray triangle cannot create road.
 ctx.globalCompositeOperation='lighter';
 ctx.fillStyle='#00f';
 for(const q of streetDashes){
   if(Math.abs(q[0]-x)>reach||Math.abs(q[1]-y)>reach)continue;
   ctx.moveTo(q[0],q[1]);ctx.lineTo(q[2],q[3]);ctx.lineTo(q[4],q[5]);ctx.closePath();
 }
 ctx.fill('nonzero');ctx.restore();
}
// The west platform and the street have different survey anchors. Keep the
// building-side landing and stair geometry. Join the foot to the local grade.
function streetMarket(terrain,x,y,z,col){
 if(x< -364||x> -323||y< -70.2||y> -27)return z;
 const h=terrain.height(x,y);
 const high=terrain.anchor(-341,-79)+12.212;
 const rel=z-high;
 if(col===0x949794&&y> -64.1){
   if(Math.abs(rel-.598)<.026||Math.abs(rel+.164)<.01)return Math.min(z,h-.46);
   if(Math.abs(rel-1.539)<.006)return high+2.281;
   return z;
 }
 if(y> -63.1||x> -338.4)return z;
 const u=x+354.67+.0254*(y+66.72),v=y+66.72-.0254*(x+354.67);
 if(col===0x352e26&&u>-.04&&u<10.40&&v>-.05&&v<3.31&&rel>.11&&rel<1.58){
   const tier=Math.round((rel-.148)/.1548);
   return high+(5+tier)*(2.289/14);
 }
 const west=x< -354.6;
 if(!west&&x< -344.25)return z;
 if(col===0x4e3933){
   const ref=west?.816:.310;
   if(rel<ref-.10)return Math.min(z,h-.27);
   if(Math.abs(rel-ref)<.002||Math.abs(rel-ref-1.483)<.012){
     const t=courtRamp(u,v);
     return (h+.069)*(1-t)+(high+2.296)*t;
   }
   if(rel<ref+.13)return h+.052;
   return z;
 }
 if(y> -67.8)return z;
 if(col===0xc9cac3&&west&&rel>.46&&rel<.92)
   return rel<.7?h-.215:h+.112;
 if(col===0xe3e2d9&&rel>.32&&rel<.94)
   return h+.123+(rel-(west?.877:.371));
 return z;
}
// Add four lower treads to absorb the 0.748 m difference between the old
// staircase and its upper terrace without making a single riser too high.
function streetTreads(terrain,b,g){
 const z=terrain.anchor(-341,-79)+12.212,points=[];
 const point=courtPoint;
 function quad(a,c,d,e,n){
   for(const p of [a,c,d,a,d,e])points.push([p,n]);
 }
 for(let j=0;j<4;j++){
   const v=(j-4)*.326,h=z+(j+1)*(2.289/14);
   const lo=j?h-2.289/14:z-.24;
   const a=point(0,v,h),c=point(10.36,v,h);
   quad(point(0,v,lo),point(10.36,v,lo),c,a,[3,-127,0]);
   const e=point(0,v+.326,h),d=point(10.36,v+.326,h);
   quad(a,c,d,e,[0,0,127]);
   quad(point(0,v,z-.24),a,e,point(0,v+.326,z-.24),[-127,-3,0]);
   quad(point(10.36,v,z-.24),point(10.36,v+.326,z-.24),d,c,[127,3,0]);
 }
 const out=new Uint8Array(b.length+points.length*14),view=new DataView(out.buffer);
 out.set(b);
 const origin=[-349.5,-67.23,z];
 let i=b.length;
 for(const [p,n] of points){
   for(let j=0;j<3;j++){
     view.setInt16(i+j*2,Math.round((p[j]-origin[j])*1000),true);
     view.setInt8(i+10+j,n[j]);
   }
   out.set([53,46,38,0],i+6);i+=14;
 }
 g.push([points.length,0,...origin,.001,.001,.001,...origin,6.25]);
 return out;
}
function streetFit(terrain,id,b,g,report=null){
 if(id!=='urban'&&id!=='urban_near')return b;
 const near=id==='urban_near';
 if(near)streetDashes.length=0;
 const a=new DataView(b.buffer,b.byteOffset,b.byteLength);
 const poles=new Map(),heads=[];
 const bin=(u,v)=>u*4096+v;
 const poleAt=(x,y,reach,lens=0)=>{
   const u=Math.floor(x/2),v=Math.floor(y/2);
   let match=null,best=reach*reach;
   for(let i=u-1;i<=u+1;i++)for(let j=v-1;j<=v+1;j++){
     const found=poles.get(bin(i,j));
     if(!found)continue;
     for(const p of found){
       const lateral=lens?(p.x-x)*p.dy-(p.y-y)*p.dx:0;
       const d=(p.x-x+(lens?p.dx*lens:0))**2+(p.y-y+(lens?p.dy*lens:0))**2+
         (lens===.45?11:1)*lateral*lateral;
       if(d<best){best=d;match=p}
     }
   }
   return match;
 };
 const at=(c,i,j)=>c[2+j]+c[j+5]*a.getInt16(i+j*2,true);
 function height(c,i,z){
   const q=Math.round((z-c[4])/c[7]);
   if(q< -32768||q>32767)throw Error('Street elevation overflow');
   a.setInt16(i+4,q,true);
 }
 function collapse(i){
   b.copyWithin(i+14,i,i+6);b.copyWithin(i+28,i,i+6);
 }
 let off=0;
 for(const c of g){
   const end=off+c[0]*14;
   for(;off<end;off+=42){
     const col=b[off+6]<<16|b[off+7]<<8|b[off+8];
     if(near&&col===0xe2dfa9){
       const x=at(c,off,0),y=at(c,off,1);
       // Retain grade-separated markings on the bridge, never on the
       // lower carriageway below. The terrain module fits these separately.
       if(x>310&&x<560&&y> -503&&y< -462)continue;
       const u=at(c,off+14,0),v=at(c,off+14,1),s=at(c,off+28,0),t=at(c,off+28,1);
       const det=(u-x)*(t-y)-(v-y)*(s-x);
       // The southbound arrow at -506 in roadSurfaceTile replaces a dash
       // split into four triangles by a cell boundary.
       const arrow=Math.abs(x+139)<.8&&Math.abs(y+505)<1.6;
       if(!arrow&&Math.abs(det)>1e-8)streetDashes.push(det<0?[x,y,s,t,u,v]:[x,y,u,v,s,t]);
       collapse(off);continue;
     }
     if(near&&(col===0x565e5f||col===0xa9afad||col===0xf3f1e8)){
       const x=(at(c,off,0)+at(c,off+14,0)+at(c,off+28,0))/3;
       const y=(at(c,off,1)+at(c,off+14,1)+at(c,off+28,1))/3;
       if(x>310&&x<560&&y> -503&&y< -462)continue;
       if(col!==0x565e5f){heads.push([x,y,c,off,col]);continue}
       let pole=poleAt(x,y,.21);
       if(!pole){
         const k=bin(Math.floor(x/2),Math.floor(y/2));
         if(!poles.has(k))poles.set(k,[]);
         pole={x,y,n:0,points:[],lo:Infinity,hi:-Infinity};
         poles.get(k).push(pole);
       }
       pole.x+=(x-pole.x)/(pole.n+1);pole.y+=(y-pole.y)/(++pole.n);
       for(let j=off;j<off+42;j+=14){
         const z=at(c,j,2);
         pole.lo=Math.min(pole.lo,z);pole.hi=Math.max(pole.hi,z);
         pole.points.push([c,j]);
       }
       continue;
     }
     if(!near&&(col===0x54504b||col===0xb18474||col===0xaaa49b||col===0xc6c3bb)){
       const x=at(c,off,0),y=at(c,off,1);
       if(x> -396&&x< -357&&y> -117&&y< -78){
         let pad=true;
         for(let j=off;j<off+42;j+=14){
           const h=at(c,j,2)-terrain.anchor(-373,-101);
           if(Math.abs(h-8.977)>.009&&Math.abs(h-8.257)>.003)pad=false;
         }
         if(pad)collapse(off);
       }
     }
     if(col===0x4e3933||col===0x949794||col===0xc9cac3||col===0xe3e2d9||col===0x352e26)
       for(let j=off;j<off+42;j+=14){
         const z=at(c,j,2),newZ=streetMarket(terrain,at(c,j,0),at(c,j,1),z,col);
         if(z!==newZ)height(c,j,newZ);
       }
   }
 }
 if(!near)return streetTreads(terrain,b,g);
 // Reassemble street lights across cell boundaries. A single lamp consists
 // of a post, a housing and a luminous panel, each with its own old offset.
 for(const row of poles.values())for(const p of row){
   if(p.n!==12||p.hi-p.lo<5.5)continue;
   p.base=terrain.height(p.x,p.y)-.145;
   p.top=p.base+5.98;
   const [c,i]=p.points[1],[d,j]=p.points[2];
   const dx=at(d,j,0)-at(c,i,0),dy=at(d,j,1)-at(c,i,1),length=Math.hypot(dx,dy);
   p.dx=dx/length;p.dy=dy/length;
   p.head=[];p.panel=[];
   for(const [c,i] of p.points)height(c,i,Math.abs(at(c,i,2)-p.lo)<.15?p.base:p.top);
 }
 for(const [x,y,c,i,col] of heads){
   const shade=col===0xa9afad;
   // Two posts on adjacent corners can lie less than 40 cm apart. Use the
   // arm direction encoded by the original base face to match their lights.
   let p=poleAt(x,y,shade?.61:.36,shade?.45:.76);
   if(!p)p=poleAt(x,y,1.12);
   if(!p||p.base===undefined)continue;
   const part=shade?p.head:p.panel;
   for(let j=i;j<i+42;j+=14)part.push([c,j,at(c,j,2)]);
 }
 for(const row of poles.values())for(const p of row){
   if(p.base===undefined)continue;
   for(const part of [p.head,p.panel]){
     const shade=part===p.head;
     const z=part.map(q=>q[2]),middle=(Math.min(...z)+Math.max(...z))*.5;
     for(const [c,j,old] of part){
       const top=old>middle;
       height(c,j,p.top+(shade?(top?.121:-.009):(top?.017:-.059)));
     }
   }
 }
 if(report)report.lamps=[...poles.values()].flat();
 return b;
}
function streetMaterials(source){
 return source.replace('float roadInk=0.;','float roadInk=0.,laneInk=0.;')
   // From the gym junction the two source road ribbons leave a tapering
   // sliver of sidewalk in the middle. Surface it before applying paint.
   .replace('int k=int(kind+.5);',String.raw`
   int k=int(kind+.5);
   if(k==0&&w.x>99.&&w.x<203.&&abs(w.y+482.28+.00873*(w.x-124.))<.44&&
       abs(n.z)>.8&&distance(col*255.,vec3(181.,173.,153.))<1.){
     k=5;rgb=vec3(121.,123.,119.)/255.;
   }`)
   .replace('vec2 road=textureLod(roadTile,','vec3 road=textureLod(roadTile,')
   .replace('dist*.12)),0.,4.)).rg;','dist*.030)),0.,1.25)).rgb;')
   .replace('roadInk=weight*road.g;', 'roadInk=weight*road.g; laneInk=k==5?weight*smoothstep(.18,.72,road.b):0.;')
   .replace('rgb=mix(rgb,vec3(.89,.87,.77),roadInk*.84);',
     'rgb=mix(rgb,vec3(.89,.87,.77),roadInk*.84); rgb=mix(rgb,vec3(.886,.875,.663),laneInk*.95);')
   .replace('float soft=texture(shade,',String.raw`
   // Zijing Road. Project paint directly in road coordinates. Positions are
   // approximations from the photograph, not measured marking locations.
   if(k==5&&n.z>.78&&w.y> -493.&&w.y< -472.&&
       ((w.x>99.&&w.x<310.)||(w.x>557.&&w.x<614.))){
     float mid=w.x<310.?-482.28-.00873*(w.x-124.):-480.92+.002*(w.x-600.);
     float t=w.y-mid;
     float l=abs(t),ax=clamp(fwidth(w.x)*.52,.003,.42),ay=clamp(fwidth(t)*.52,.002,.20);
     vec3 paint=vec3(.94,.93,.859),yellow=vec3(.978,.788,.355);
     float worn=.94-.12*noise(w.xy*19.);
     float stripe=(1.-smoothstep(.078-ay,.078+ay,abs(l-.165)))*min(1.,.11/ay);
     rgb=mix(rgb,yellow,worn*stripe);
     if(l>.31&&l<6.49){
       float band=min(min(abs(w.x-252.),abs(w.x-289.)),min(abs(w.x-573.),abs(w.x-602.)));
       float rect=1.-smoothstep(.55-ax,.55+ax,band);
       float tile=abs(fract(l/1.66)-.5);
       vec3 coat=mix(vec3(.51,.59,.644),mix(yellow,paint,.49),1.-smoothstep(.245-ay,.245+ay,tile));
       rgb=mix(rgb,coat,worn*rect);
       float fromTip=t<0.?min(abs(w.x-242.),abs(w.x-278.)):min(abs(w.x-584.),abs(w.x-608.));
       if(fromTip<4.5){
         float along=t<0.?(w.x>257.?278.:242.)-w.x:w.x-(w.x<596.?584.:608.);
         float across=abs(l-1.68);
         float head=max(max(-along,along-1.47),abs(across-.39*along)-.115);
         float stem=max(max(.18-along,along-3.95),across-.105);
         float sd=min(head,stem);
         rgb=mix(rgb,paint,worn*(1.-smoothstep(-ay-ax*.35,ay+ax*.35,sd)));
       }
     }
   }
   // Green Banyan: transfer the two red paving panels and neutral approach
   // to the underlying terrain. Keep the road, its verge and the tree strip.
   if(w.x> -386.7&&w.x< -354.4&&w.y> -117.1&&w.y< -64.&&n.z>.70&&
     (k==4||(k==0&&distance(col*255.,vec3(174.,170.,153.))<1.))){
     vec2 a=vec2(w.x-w.y+271.91,w.x+w.y+474.25)*.707106781;
     bool market=w.x> -360.98&&w.y> -76.8&&w.x< -354.65;
     bool apron=w.x> -381.5&&w.y< -87.35&&a.x> -16.91&&a.y> -15.&&a.y<9.12;
     bool walk=abs(a.y)<3.64&&w.y< -85.6;
     if(market||((apron||walk)&&a.x<7.25)){
       float u=market?0.:abs(a.y);
       if(market)a=w.xy;
       vec2 uv=a*vec2(1.667,3.333);
       uv.x+=mod(floor(uv.y),2.)*.5;
       vec2 e=abs(fract(uv)-.5),aa=clamp(fwidth(uv),vec2(.003),vec2(.35));
       vec2 joint=smoothstep(vec2(.479)-aa,vec2(.495)+aa,e);
       float detail=1.-smoothstep(.12,.48,max(aa.x,aa.y));
       vec3 paver=u>3.64?vec3(.698,.502,.431):u>3.50?vec3(.775,.759,.729):vec3(.67,.647,.61);
       rgb=paver*(1.+.046*noise(w.xy*35.)+.09*noise(floor(uv)*.61)-.24*detail*max(joint.x,joint.y));
       spec=.04*rain;
     }
   }
   float soft=texture(shade,`);
}
