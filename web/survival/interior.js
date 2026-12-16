// SPDX-License-Identifier: MIT
// Native WebGL room geometry, with a separate depth target. All measures in metres.
function interiorView(canvas){
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'});
 if(!gl)throw Error('室内需要 WebGL 2');
 function program(v,f){
   const p=gl.createProgram();
   for(const [type,code] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){
     const s=gl.createShader(type);
     gl.shaderSource(s,'#version 300 es\nprecision highp float;\n'+code);gl.compileShader(s);
     if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
     gl.attachShader(p,s);gl.deleteShader(s)
   }
   gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
   const u={};
   for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){const n=gl.getActiveUniform(p,i).name;u[n]=gl.getUniformLocation(p,n)}
   return {p,u};
 }
 const camera=`
   uniform vec3 eye,fwd,R,U;uniform vec2 lens;uniform float rise;
   vec4 project(vec3 pos){
      vec3 p=pos-eye;float d=dot(p,fwd);
      return vec4(dot(p,R)*lens.x,dot(p,U)*lens.y+d*rise,1.002*d-.1001,d);
   }`;
 const lighting=`
   uniform vec3 boxSize,sun,side;uniform float day,shadowRange,studio;
   uniform vec3 center,lightU,lightV;
   vec3 shadowCoord(vec3 p){
     vec3 q=p-center;
     return vec3(dot(q,lightU),dot(q,lightV),-dot(q,sun))/shadowRange;
   }`;
 const shell=program(camera+lighting+`
 layout(location=0)in vec3 pos;layout(location=1)in vec4 rgba;layout(location=2)in vec3 normal;
 layout(location=3)in vec2 printUV;
 uniform highp int shadowPass;uniform vec3 units,offset,clockOrigin;uniform float minute;
 out vec3 w,n,c;out vec2 uv;flat out float kind;
 void main(){w=pos*units+offset;n=normal;c=rgba.rgb/255.;kind=rgba.a;uv=printUV;
   if(kind==13.||kind==14.){
      float a=6.283185307*minute/(kind==13.?720.:60.);
      mat2 turn=mat2(cos(a),-sin(a),sin(a),cos(a));
      w.xz=clockOrigin.xz+turn*(w.xz-clockOrigin.xz);
      n.xz=turn*n.xz;
   }
   gl_Position=shadowPass==1?vec4(shadowCoord(w),1.):
      project(shadowPass==2?vec3(w.xy,-w.z):w);
 }`,lighting+`
 in vec3 w,n,c;in vec2 uv;flat in float kind;uniform vec3 eye;uniform highp int shadowPass;
 uniform highp sampler2D prints;
 uniform highp sampler2DShadow shade;
 out vec4 color;
 float hash(vec2 p){vec3 x=fract(p.xyx*vec3(.1031,.103,.0973));x+=dot(x,x.yzx+33.33);return fract((x.x+x.y)*x.z);}
 float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
 void main(){
    bool glass=abs(kind-6.)<.2;
    if(shadowPass==1){
       if(glass||kind>=12.)discard;
       color=vec4(1.);return;
    }
    // Render a planar reflection below the finished floor. No feedback from the floor itself.
    if(shadowPass==2&&w.z<.024)discard;
    vec3 ray=normalize((shadowPass==2?vec3(eye.xy,-eye.z):eye)-w);
    vec3 N=normalize(n); if(dot(ray,N)<0.)N=-N;
    float sideDist=.5*(dot(abs(side.xy),boxSize.xy))-dot(side.xy,w.xy-center.xy);
    float border=min(boxSize.x*.5-abs(w.x),min(w.y,boxSize.y-w.y));
    vec3 diff=c;
    if(uv.x>.00001){
       vec4 ink=texture(prints,uv);
       diff=mix(c,ink.rgb/max(.01,ink.a),smoothstep(.2,.93,ink.a));
    }
    vec2 p=abs(N.z)>.7?w.xy:vec2(dot(w.xy,vec2(N.y,-N.x)),w.z);
    float grain=noise(p*63.)-.5;
    bool floorTile=abs(w.z)<.023&&N.z>.95;
    if(floorTile){
       if(studio<.5){
         vec2 st=abs(fract(p/.75)-.5);
         float seam=1.-smoothstep(.488,.5,max(st.x,st.y));
         diff*=.87+.111*seam;
       }
       diff*=.981+.037*noise(p*3.4)+.033*grain;
    }else if(kind==1.||(kind==0.&&c.r>c.b*1.25&&c.g>.19)){
       float warp=noise(p*vec2(1.8,9.3));
       float fibers=noise(vec2(p.x*1.9,p.y*93.+4.*warp));
       diff*=.93+.09*fibers+.048*warp+.028*grain;
    }else if(kind==4.){
       diff*=.99+.025*grain+.064*noise(p*182.)-.032;
    }else diff*=1.+.024*grain;
    float wash=exp(-max(sideDist,0.)*.225)*day;
    float bounce=.73+.147*N.z+.058*N.x+.16*wash;
    float contact=(.76+.24*smoothstep(0.,.36,w.z+.33*abs(N.z)))*(.85+.15*smoothstep(0.,.45,border+.34*(1.-abs(N.z))));
    vec3 l=shadowCoord(w+N*.014)*.5+.5; l.z-=.00085;
    float lit=texture(shade,l)*.5;
    for(int i=0;i<4;i++){
      float a=float(i)*1.571+.65;
      lit+=texture(shade,l+vec3(vec2(cos(a),sin(a))*.00073,0.))*.125;
    }
    float d=max(dot(sun,N),0.)*lit*day;
    vec3 ambient=mix(vec3(.79,.72,.61),vec3(.98,1.,1.03),day)*bounce*contact;
    float ceiling=boxSize.z-w.z;
    float lamps=.13+.035*cos(w.x*1.9)*cos(w.y*1.9);
    ambient+=vec3(1.,.91,.76)*lamps*(.22+.8*exp(-abs(ceiling)*.83));
    vec3 result=diff*(ambient+vec3(.43,.35,.23)*d);
    if(kind==2.){
       float band=sin(dot(reflect(-ray,N),vec3(4.1,-2.5,8.)));
       result*=.99+band*.093;
       result+=vec3(.13,.143,.155)*pow(1.-max(0.,dot(ray,N)),2.);
    }
    result+=vec3(1.,.94,.83)*pow(max(dot(normalize(sun+ray),N),0.),54.)*d*.23;
    if(glass){
       vec3 view=normalize(w-eye);
       vec2 uv=vec2(dot(view,vec3(.56,.75,0.)),view.z);
       float tree=noise(uv*12.)*.17+noise(uv*69.)*.054;
       vec3 world=mix(vec3(.38,.56,.27)+tree,vec3(.79,.91,1.),smoothstep(.055,.12,uv.y+.22-tree));
       result=mix(result,world*mix(.17,1.,day),.67)+.08;
    }
    if(studio>.5){
      // The A702 lamps fill the aisle. The seats and undersides of the
      // desks receive considerably less bounce than the white ceiling.
      float under=1.-smoothstep(.36,.93,w.z);
      float panel=smoothstep(1.02,1.65,abs(w.x-1.55));
      result*=vec3(1.008,.986,.966)*(1.-.212*under*panel-.065*max(-N.z,0.));
      if(floorTile)result+=vec3(.085,.082,.078)*(1.-.91*panel);
      if(glass)result=mix(vec3(.56,.66,.74),vec3(.72,.84,.93),smoothstep(.0,.32,normalize(w-eye).z))*mix(.13,1.,day);
    }
    if(kind==8.||kind==9.){
       float f=pow(1.-max(0.,dot(ray,N)),3.);
       float gloss=pow(max(.0,dot(normalize(sun+ray),N)),54.);
       color=vec4(result+gloss*.3+f*.17,(kind==8.?.067:.47)+f*.25);
       return;
    }
    if(kind==12.)result=c*1.24+.13;
    if(sideDist<-.3)result*=mix(vec3(.085,.13,.22),vec3(1.),day);
    color=vec4(result,floorTile?1.:0.);
 }`);
 const lettering=program(camera+`
 layout(location=0) in vec3 pos;layout(location=1) in vec2 tex;
 out vec2 uv;void main(){gl_Position=project(pos);uv=tex;}`,`
 uniform sampler2D sign;in vec2 uv;out vec4 color;
 void main(){color=texture(sign,uv);if(color.a<.2)discard;}`);
 const finish=program(`
 out vec2 uv;
 void main(){vec2 v=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));uv=v;gl_Position=vec4(2.*v-1.,0.,1.);}`,`
 in vec2 uv;out vec4 color;
 uniform highp sampler2D depthMap;uniform sampler2D rgb,mirror;
 uniform float sheen;
 uniform vec2 stepSize,lens;uniform float rise;
 vec3 point(vec2 q){float d=.05/(1.001-texture(depthMap,q).r);return vec3((q*2.-1.-vec2(0.,rise))*d/lens,d);}
 void main(){
   vec3 p=point(uv);
   vec4 layer=texture(rgb,uv);
   vec3 v=layer.rgb;
   vec3 N=-normalize(cross(dFdx(p),dFdy(p)));
   float radius=clamp(.116*lens.y/(stepSize.y*p.z),4.,46.);
   float ao=0.;
   for(int i=0;i<16;i++){
     float a=float(i)*2.39996;
     float r=.075+.925*float(i)/16.;
     vec3 diff=point(uv+vec2(cos(a),sin(a))*stepSize*radius*r)-p;
     ao+=max(0.,dot(normalize(diff+1.e-7),N)-.065)*(1.-smoothstep(.012,.44,length(diff)));
   }
   v*=1.-min(.43,ao/13.);
   if(layer.a>.99&&sheen>0.){
      float grazing=1.-abs(dot(normalize(p),N));
      vec3 glint=textureLod(mirror,uv,clamp(log2(1.+p.z)*.69,.6,3.)).rgb;
      v=mix(v,glint,sheen*(.41+1.54*pow(grazing,3.)));
      v+=vec3(.16)*smoothstep(.87,1.,dot(glint,vec3(.21,.72,.07)))*sheen;
   }
   v=(v-.45)*1.075+.47;
   color=vec4(v*(1.03-.18*dot(uv-.5,uv-.5)),1.);
 }`);
 const T=gl.TEXTURE_2D,F=gl.FRAMEBUFFER;
 function texture(i,depth=false){
    const t=gl.createTexture();gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(T,t);
    for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(T,key,gl.CLAMP_TO_EDGE);
    for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(T,key,depth?gl.NEAREST:gl.LINEAR);
    return t;
 }
 const sign=texture(0),shadow=texture(1),depth=texture(2,true),rgb=texture(3);
 const map=gl.createFramebuffer(),main=gl.createFramebuffer(),reflection=gl.createFramebuffer();
 const mirror=texture(4),mirrorZ=texture(5,true),prints=texture(6);
 function attach(t,slot,w,h,z){
   gl.activeTexture(gl.TEXTURE0+slot);gl.bindTexture(T,t);
   gl.texImage2D(T,0,z?gl.DEPTH_COMPONENT24:gl.RGBA8,w,h,0,z?gl.DEPTH_COMPONENT:gl.RGBA,z?gl.UNSIGNED_INT:gl.UNSIGNED_BYTE,null);
   gl.framebufferTexture2D(F,z?gl.DEPTH_ATTACHMENT:gl.COLOR_ATTACHMENT0,T,t,0);
 }
 gl.bindFramebuffer(F,map);attach(shadow,1,2048,2048,true);
 gl.texParameteri(T,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);
 gl.texParameteri(T,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL);
 gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
 function buffer(fields){
   const vao=gl.createVertexArray(),buf=gl.createBuffer(),stride=fields.reduce((a,b)=>a+b)*4;
   gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buf);
   let off=0;
   fields.forEach((k,i)=>{gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,k,gl.FLOAT,false,stride,off);off+=4*k});
   return {vao,buf};
 }
 const geo=buffer([3,4,3]),text=buffer([3,2]),indexed=gl.createVertexArray(),elems=gl.createBuffer();
 gl.bindVertexArray(indexed);gl.bindBuffer(gl.ARRAY_BUFFER,geo.buf);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,elems);
 let room,textCount,dirty=true,w=0,h=0,mw=0,mh=0;
 function set(r){
   room=r;dirty=true;
   gl.bindVertexArray(indexed);
   gl.bindBuffer(gl.ARRAY_BUFFER,geo.buf);gl.bufferData(gl.ARRAY_BUFFER,r.packed||r.triangles,gl.STATIC_DRAW);
   gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,r.indices||0,gl.STATIC_DRAW);
   if(r.packed){
     for(const [i,count,kind,unit,offset] of [[0,3,gl.SHORT,false,0],[1,4,gl.UNSIGNED_BYTE,false,6],
       [2,3,gl.BYTE,true,10],[3,2,gl.UNSIGNED_SHORT,true,14]]){
       if(i===3&&!r.atlas){gl.disableVertexAttribArray(3);continue}
       gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,count,kind,unit,r.stride,offset);
     }
   }
   gl.activeTexture(gl.TEXTURE6);gl.bindTexture(T,prints);
   const sheet=r.atlasSize||1;
   gl.texImage2D(T,0,gl.RGBA8,sheet,sheet,0,gl.RGBA,gl.UNSIGNED_BYTE,r.atlas||null);
   gl.generateMipmap(T);gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
   const atlas=document.createElement('canvas'),artist=atlas.getContext('2d'),verts=[];
   const labels=r.labels||[],count=Math.max(labels.length,1);
   atlas.width=2048;atlas.height=128*Math.ceil(count/4);
   for(const [i,l] of labels.entries()){
     const a=(i%4)*512,b=Math.floor(i/4)*128;
     artist.fillStyle=l.color||'white';artist.textBaseline='middle';artist.textAlign='center';
     const size=Math.min(104,Math.floor(435/l.text.length));
     artist.font='bold '+size+'px "Microsoft YaHei",sans-serif';
     artist.save();artist.translate(a+256,b+64);
     artist.scale(1,Math.min(105/size,l.width/(4*l.height)));artist.fillText(l.text,0,0,498);artist.restore();
     const [nx,ny]=l.normal;
     for(const [u,v] of [[0,0],[0,1],[1,1],[0,0],[1,1],[1,0]]){
       const t=(u-.5)*l.width;
       verts.push(l.x-t*ny,l.y+t*nx,l.z+(.5-v)*l.height,(a+u*512)/atlas.width,(b+v*128)/atlas.height);
     }
   }
   textCount=verts.length/5;
   gl.activeTexture(gl.TEXTURE0);gl.bindTexture(T,sign);gl.texImage2D(T,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,atlas);
   gl.generateMipmap(T);gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
   gl.bindBuffer(gl.ARRAY_BUFFER,text.buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(verts),gl.STATIC_DRAW);
 }
 function draw(eye,yaw,pitch,mins){
   const ratio=canvas.clientWidth/canvas.clientHeight,scale=Math.min(1.5,Math.sqrt(2800000/(canvas.clientWidth*canvas.clientHeight)));
   const width=Math.round(canvas.clientWidth*scale),height=Math.round(canvas.clientHeight*scale);
   if(w!==width||h!==height){
     w=canvas.width=width;h=canvas.height=height;
     gl.bindFramebuffer(F,main);attach(rgb,3,w,h,false);attach(depth,2,w,h,true);
     mw=Math.ceil(w*.47);mh=Math.ceil(h*.47);
     gl.bindFramebuffer(F,reflection);attach(mirror,4,mw,mh,false);attach(mirrorZ,5,mw,mh,true);
     gl.activeTexture(gl.TEXTURE4);gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
     gl.generateMipmap(T);
   }
   // R63-A702's camera "沿中央过道向南": 23.315 mm on 36 mm, shift_y = -0.07021.
   // Keep the vanishing point while allowing free look and a narrower portrait viewport.
   const study=room.id==='a702';
   if(study)eye=[eye[0],eye[1],eye[2]-.095];
   const a=yaw*rad,b=pitch*rad,forward=[Math.sin(a)*Math.cos(b),Math.cos(a)*Math.cos(b),-Math.sin(b)];
   const fy=study?clamp(ratio*46.63/36,1.24,2.28):clamp(ratio*.95,1.15,1.82);
   const rise=study?Math.min(.267,.14042*ratio)-.0221*fy:0;
   const R=[Math.cos(a),-Math.sin(a),0],U=cross(R,forward),lens=[fy/ratio,fy];
   const side=({north:[0,1,0],south:[0,-1,0],east:[1,0,0],west:[-1,0,0]})[room.windows];
   const sun=unit([side[0]-.38*Math.abs(side[1]),side[1]+.37*Math.abs(side[0]),.77]),lightU=unit(cross(sun,[0,0,1]));
   const day=clamp(Math.min(mins-325,1150-mins)/95,0,1);
   const uniforms={eye,fwd:forward,R,U,lens,sun,day,lightU,lightV:cross(lightU,sun),center:[0,room.depth/2,room.height/2],boxSize:[room.width,room.depth,room.height],side,stepSize:[1/w,1/h],
      studio:study?1:0,rise,units:room.units||[1,1,1],offset:room.offset||[0,0,0],sheen:room.sheen??.08,
      clockOrigin:room.clock||[0,0,0],minute:mins,
      shadowRange:Math.max(12,.53*Math.hypot(room.width,room.depth,room.height))};
   function use(obj){
     gl.useProgram(obj.p);
     for(const [name,v] of Object.entries(uniforms)){
       const u=obj.u[name];if(!u)continue;
       if(typeof v==='number')gl.uniform1f(u,v);
       else if(v.length===2)gl.uniform2fv(u,v);else gl.uniform3fv(u,v)
     }
   }
   gl.enable(gl.DEPTH_TEST);gl.bindVertexArray(room.packed?indexed:geo.vao);use(shell);
   function renderMesh(pass){
     gl.uniform1i(shell.u.shadowPass,pass);
     if(!room.packed){gl.drawArrays(gl.TRIANGLES,0,room.triangles.length/10);return}
     const glass=room.glass||0,opaque=room.indices.length-glass;
     if(pass===1||!room.draws){gl.drawElements(gl.TRIANGLES,opaque,gl.UNSIGNED_INT,0);return}
     // Aisles and desk rows are grouped in world-space bounds, not one draw per product.
     let first=0;
     const a=Math.hypot(lens[0],1),b=Math.hypot(lens[1],1+Math.abs(rise));
     for(const [count,x,y,z,radius] of room.draws){
       const p=[x-eye[0],y-eye[1],(pass===2?-z:z)-eye[2]],d=dot(p,forward);
       if(d+radius>.04&&Math.abs(dot(p,R))*lens[0]<=d+radius*a&&Math.abs(dot(p,U)*lens[1]+d*rise)<=d+radius*b)
         gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_INT,first*4);
       first+=count;
     }
     if(glass){
       gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
       gl.drawElements(gl.TRIANGLES,glass,gl.UNSIGNED_INT,opaque*4);
       gl.depthMask(true);gl.disable(gl.BLEND);
     }
   }
   gl.uniform1i(shell.u.shade,1);
   gl.uniform1i(shell.u.prints,6);
   if(dirty){
     gl.activeTexture(gl.TEXTURE1);gl.bindTexture(T,null);
     gl.bindFramebuffer(F,map);gl.viewport(0,0,2048,2048);gl.clear(gl.DEPTH_BUFFER_BIT);
     renderMesh(1);
     gl.bindTexture(T,shadow);dirty=false;
   }
   if(uniforms.sheen>0){
     gl.bindFramebuffer(F,reflection);gl.viewport(0,0,mw,mh);
     gl.clearColor(.63,.68,.74,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
     renderMesh(2);
     gl.activeTexture(gl.TEXTURE4);gl.bindTexture(T,mirror);gl.generateMipmap(T);
   }
   gl.bindFramebuffer(F,main);gl.viewport(0,0,w,h);
   gl.clearColor(.64,.77,.87,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   renderMesh(0);
   gl.bindVertexArray(text.vao);use(lettering);gl.uniform1i(lettering.u.sign,0);
   gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.drawArrays(gl.TRIANGLES,0,textCount);gl.disable(gl.BLEND);
   gl.disable(gl.DEPTH_TEST);gl.bindFramebuffer(F,null);gl.bindVertexArray(null);use(finish);
   gl.uniform1i(finish.u.depthMap,2);gl.uniform1i(finish.u.rgb,3);gl.uniform1i(finish.u.mirror,4);gl.drawArrays(gl.TRIANGLES,0,3);
   return point=>{
     const rel=subtract(point,eye),d=dot(rel,forward);
     return d>0?[(.5+.5*lens[0]*dot(rel,R)/d)*canvas.clientWidth,(.5-.5*(lens[1]*dot(rel,U)/d+rise))*canvas.clientHeight,d]:null
   }
 }
 return {set,draw};
}

