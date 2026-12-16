// SPDX-License-Identifier: MIT
// Keep the web renderer and source assets intact for the ride page.
function campusEnvironment(){
 const env={
   weather:'晴',quality:'精细',torch:false,
   async surface(land,unpack){
     if(typeof initRoomAssets==='function'&&document.getElementById('rooms'))initRoomAssets(await unpack('rooms'));
     if(typeof loadExterior==='function'&&document.getElementById('exterior'))await loadExterior(unpack);
     if(document.getElementById('qilin'))env.qilin=await unpack('qilin');
     if(typeof makeTerrain==='undefined'||!document.getElementById('terrain')) {
       return {...land,delta:()=>0,correct:(id,b)=>b};
     }
     const terrain=makeTerrain(land,await unpack('terrain'));
     if(document.getElementById('districts'))env.districts=raw=>survivalDistricts(raw,districtManifest,terrain);
     if(typeof createFleetView==='function')env.fleet=createFleetView(terrain);
     if(typeof campusLights==='function')env.lights=campusLights();
     return terrain;
   },
   geometry(terrain,id,b,g){
     if(id==='built'){
       // Source 877cb39 has a narrow pale facet across the inscription and
       // two redundant triangles exactly coplanar with the asphalt.
       const start=g.slice(0,14).reduce((n,c)=>n+c[0],0)*14;
       const q=start+7587*42;
       if(g[14][0]===64464&&b[q+6]===212&&b[q+7]===202){
         for(let i=q;i<q+42;i+=14)b.set([121,108,86],i+6);
         for(let j of [19520,19521]){
           let a=start+j*42;
           if(b[a+6]===180&&b[a+7]===175&&b[a+8]===162)
             for(let i=1;i<=2;i++) b.copyWithin(a+i*14,a,a+6);
         }
       }
     }
     if(id==='ground'&&typeof prepareRoadOpening==='function')prepareRoadOpening(b,g);
     env.fleet?.capture(id,b,g);
     let out=terrain.correct(id,b,g);
     if(id==='urban_near')fitWestLamp(terrain,out,g);
     if(typeof streetFit==='function')out=streetFit(terrain,id,out,g);
     if(env.fleet)out=env.fleet.geometry(id,out,g)??out;
     if(id==='urban_near')env.lights?.collect(out,g);
     return typeof replaceExterior==='function'?replaceExterior(id,out,g):out;
   },
   extras(terrain){
     if(typeof buildSurvivalBridges==='undefined')return [];
     const base=buildSurvivalBridges(terrain),garden=fiveGarden(terrain);
     const data=new Float32Array(base.length+garden.length);
     data.set(base);data.set(garden,base.length);
     let lo=[Infinity,Infinity,Infinity],hi=lo.map(v=>-v);
     for(let i=0;i<data.length;i+=10){
       for(let j=0;j<3;j++){
         lo[j]=Math.min(lo[j],data[i+j]);hi[j]=Math.max(hi[j],data[i+j]);
       }
       for(let j=3;j<=6;j++)data[i+j]/=255;
     }
     const result=data.length?[{data,center:lo.map((v,j)=>(v+hi[j])/2),r:Math.hypot(...subtract(hi,lo))/2}]:[];
     if(env.qilin)result.push(qilinHardware(terrain,env.qilin));
     return result;
   },
   solarMinute(mins){return Math.round(clamp(mins,435,1035)/5)*5},
   scale(moving){return env.quality==='精细'?2:env.quality==='流畅'?(moving?.62:1):moving?.95:1.52},
   lens(lens,ratio,rig){
     if(!rig)return;
     const wide=clamp(ratio*1.05,1.23,1.98);
     lens[0]=wide/ratio;lens[1]=wide;
   },
   lighting(mins){
     const day=Math.min(clamp((mins-318)/98,0,1),clamp((1168-mins)/108,0,1));
     const rain=env.weather==='阵雨'?1:env.weather==='暴雨'?1.55:0;
     const mist=env.weather==='雾'?.66:rain*.24;
     const cloud=env.weather==='阴'?.53:rain?.81:mist?.38:0;
     return {night:1-day,mist,rain,cloud,flashlight:env.torch?1:0};
   },
   post(gl,u,uniforms){
     for(let k of ['night','mist','cloud','rain','flashlight'])if(u[k])gl.uniform1f(u[k],uniforms[k])
   },
   materials(source){
     if(typeof exteriorMaterials==='function')source=exteriorMaterials(source);
     if(typeof streetMaterials==='function')source=streetMaterials(source);
     if(typeof fleetMaterials==='function')source=fleetMaterials(source);
     source=source.replace('bool tree=k==10;',`
       if(k==36){
         vec4 twig=texture(surface,vec3(col.rg,4.));
         if(twig.a<.35)discard;
         rgb=twig.rgb*vec3(.89,1.05,.81)*(col.b+.33);
       }
       bool tree=k==10;`);
     source=source.replace('bool tile=k==2',`// Five's west-facing glazed roofs and warm terracotta brickwork.
     if(w.x > -938. && w.x < -889. && abs(w.y+20.)<46.){
       if(brick)rgb=mix(rgb,rgb*vec3(1.11,1.105,1.06),.75);
       if(k==2&&rgb.g>rgb.r*1.1&&n.z>.15){
          rgb=mix(rgb,vec3(.247,.332,.217)*(.93+.22*noise(w.xy*2.1)),.58);
       }
     }
     bool tile=k==2`);
     return source.replace('uniform float fine;','uniform float fine,night,rain,cloud,flashlight; uniform highp sampler2D lampGrid;')
     .replace('float l=max(dot(n,sun),0.);',String.raw`
      if(tree){
        if(uv.x<0.){
          // The limewash stops at a slightly uneven height near the first fork.
          float band=1.-smoothstep(1.05,1.09,uv.y+noise(w.xy*8.)*.075);
          float age=noise(w.xy*13.+w.z*7.);
          rgb=mix(rgb,vec3(.82,.811,.758)*(.87+age*.12),band*mix(.68,.90,age));
          rgb*=.79+.21*smoothstep(.02,.41,uv.y);
        }else{
          float sunleaf=clamp(n.z*.39+.54,0.,1.);
          rgb*=mix(vec3(.94,.94,.87),vec3(1.05,1.045,.95),sunleaf);
          if(uv.x>3.&&rgb.r>rgb.g)rgb*=vec3(1.04,.966,1.018);
        }
      }
      float l=max(dot(n,sun),0.);`)
     .replace('ground?.5:brick?.49:.75','ground?(k==4?.73:.63):brick?.61:.75')
     .replace('float soft=texture(shade,',String.raw`
      if(k==4&&n.z>.65&&dist<120.){
        vec2 grassUV=mat2(.86,-.51,.51,.86)*w.xy;
        vec3 turf=texture(surface,vec3(grassUV*.39,0.)).rgb;
        float patches=noise(1.61*grassUV)+.54*noise(grassUV*.25);
        rgb*=mix(vec3(1.),vec3(.96,.98,.93)*(.90+.115*patches+.34*(turf.r-.42)),1.-smoothstep(43.,120.,dist));
      }
      float soft=texture(shade,`)
     .replace('float direct=(l+transmitted)*s*mix(1.,sky,.115);',
       'float direct=(l+transmitted)*s*mix(1.,sky,.115)*(1.-cloud*.88); indirect+=cloud*vec3(.15,.17,.22);')
     .replace('outColor=vec4(tint,',String.raw`
     if(k==5&&rain>0.){
       float pools=noise(w.xy*vec2(.71,.38))+.17*noise(w.xy*5.);
       float wet=clamp(.31*rain+.42*smoothstep(.48,.81,pools),0.,1.);
       float fresnel=.12+.72*pow(1.-max(.0,dot(n,ray)),3.);
       tint=mix(tint*.82,glassLight(n,ray)*fresnel+tint*.57,wet);
     }
     if(night>0.){
       vec3 moon=tint*vec3(.32,.416,.565)+vec3(.028,.043,.065);
       if(dist<220.){
          ivec2 cell=ivec2(floor(w.xy/6.))+ivec2(272,136);
          vec3 glow=vec3(0.);
          for(int j=0;j<4;j++){
            vec4 lamp=texelFetch(lampGrid,ivec2(cell.x*4+j,cell.y),0);
            if(lamp.w<=0.)break;
            vec3 d=lamp.xyz-w;
            float r2=dot(d,d);
            if(r2>200.||d.z<-.8)continue;
            vec3 L=d*inversesqrt(max(.001,r2));
            float falloff=(1.-smoothstep(40.,200.,r2))*42./(27.+r2);
            float beam=smoothstep(-.12,.48,L.z);
            float diffuse=.21+.79*max(dot(n,L),0.);
            float wetSpec=(k==5||k==0)?pow(max(0.,dot(n,normalize(L+ray))),24.):0.;
            glow+=vec3(1.,.819,.584)*falloff*beam*(rgb*diffuse*1.14+.64*rain*wetSpec);
          }
          moon+=glow*(1.-smoothstep(145.,220.,dist));
       }
       if(k==39)moon=vec3(1.38,1.23,.86);
       if((k==6||k==1||k==11)&&w.z>3.5){
          vec2 paneID=floor(vec2(dot(w.xy,vec2(n.y,-n.x))*.33,w.z*.31));
          float lit=step(.62,hash12(paneID+floor(w.xy*.031)));
          if(k!=6)lit*=step(.08,col.b-col.r);
          moon+=lit*vec3(.69,.52,.27);
       }
       tint=mix(tint,moon,night);
     }
     if(night>.01&&riding>.5&&dist<42.&&dist>1.1){
       vec3 head=bikeOrigin+.54*bikeFront-.57*bikeUp;
       vec3 vHead=w-head;
       float range=dot(vHead,bikeFront);
       vec2 crossSection=vec2(dot(vHead,bikeRight),dot(vHead,bikeUp)+range*.084);
       vec2 beamUV=crossSection/(.22+max(0.,range)*vec2(.40,.18));
       float beam=(1.-smoothstep(.37,1.12,length(beamUV)))*smoothstep(.2,2.,range)*(1.-smoothstep(12.,42.,range));
       tint+=night*beam*vec3(1.,.97,.857)*(rgb*.68+.066)*(.53+.52*abs(dot(n,ray)));
     }
     if(flashlight>.5){
       float cone=smoothstep(.85,.982,dot(-ray,forward));
       tint+=col*cone*vec3(.96,.86,.69)*(1.-smoothstep(2.,34.,dist))*(.34+.64*abs(dot(n,ray)));
     }
     outColor=vec4(tint,`);
   },
   atmosphere(source){
     return source.replace('uniform float elapsed,warmth;','uniform float elapsed,warmth,night,mist,cloud,rain;')
     .replace('texture(sky,st).rgb,texture(evening,st).rgb','textureLod(sky,st,0.).rgb,textureLod(evening,st,0.).rgb')
     .replace('col=skyRay(t);',String.raw`
       col=skyRay(t);
       col=mix(col,vec3(.69,.74,.79),cloud*.76);
       vec3 dir=normalize(front+((t.x*2.-1.)/lens.x)*rightV+((t.y*2.-1.)/lens.y)*upV);
       vec2 sphere=dir.xy/(1.+max(0.,dir.z))*286.;
       float stars=step(.996,rnd(floor(sphere)))*(1.-smoothstep(.008,.23,length(fract(sphere)-.5)))*smoothstep(.09,.48,dir.z)*(1.-cloud);
       vec3 dusk=vec3(.037,.073,.16)+vec3(.178,.185,.194)*pow(1.-max(dir.z,0.),4.);
       col=mix(col,dusk+.114*(col-.65)+stars*.66,night);
     `)
     .replace('result=vec4(col,1.);',String.raw`
       if(mist>.0){
         float fog=1.-exp(-max(0.,p.z-4.)*.019*mist);
         col=mix(col,mix(vec3(.76,.807,.825),vec3(.094,.14,.203),night),fog*.94);
       }
       if(rain>.0){
         for(int i=0;i<2;i++){
           float f=float(i);
           vec2 g=vec2((t.x-.13*t.y)*(203.+105.*f),t.y*(9.+7.*f)+elapsed*(10.+f*3.));
           g.y+=rnd(vec2(floor(g.x),f))*7.;
           float r=rnd(floor(g));
           col+=vec3(.64,.77,.84)*.155*step(1.-.055*rain,r)*(1.-smoothstep(0.,.18,abs(fract(g.x)-.5)))*(1.-smoothstep(0.,.32,abs(fract(g.y)-.5)));
         }
       }
       if(p.z<400.){
         vec2 dx=vec2(pixel.x,0.),dy=vec2(0.,pixel.y);
         vec3 high=sampleC.rgb-.25*(texture(color,t+dx).rgb+texture(color,t-dx).rgb+texture(color,t+dy).rgb+texture(color,t-dy).rgb);
         col+=clamp(high*vec3(.21),vec3(-.018),vec3(.018))*(1.-mist);
       }
       result=vec4(col,1.);
     `);
   }
 };
 return env
}

