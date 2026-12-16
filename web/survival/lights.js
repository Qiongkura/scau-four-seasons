// SPDX-License-Identifier: MIT
// Use the final deformed light panels, including relocated lights. Four nearest
// fixtures per 6 m tile cover the beam footprint without a loop over campus.
function campusLights(){
 const lamps=[],columns=544,rows=336;
 function collect(b,groups){
   const d=new DataView(b.buffer,b.byteOffset,b.byteLength);
   let start=0;
   for(const g of groups){
     const end=start+14*g[0];
     for(let i=start;i<end;i+=42){
       if(b[i+6]!==243||b[i+7]!==241||b[i+8]!==232||b[i+9]!==0)continue;
       // Diffusers in the urban detail layer are 12-triangle rectangular solids.
       if(i+504>end||b[i+504-8]!==243)continue;
       let x=0,y=0,z=0;
       for(let j=i;j<i+504;j+=14){
         x+=d.getInt16(j,true);y+=d.getInt16(j+2,true);z+=d.getInt16(j+4,true);
         b[j+9]=39;
       }
       lamps.push([g[2]+x*g[5]/36,g[3]+y*g[6]/36,g[4]+z*g[7]/36]);
       i+=462;
     }
     start=end;
   }
 }
 function upload(gl,slot){
   const cells=new Float32Array(columns*rows*16);
   for(const [x,y,z] of lamps){
     const cx=Math.floor(x/6)+272,cy=Math.floor(y/6)+136;
     for(let v=Math.max(0,cy-3);v<=cy+3&&v<rows;v++)for(let u=Math.max(0,cx-3);u<=cx+3&&u<columns;u++){
       const dist=(x-(u-271.5)*6)**2+(y-(v-135.5)*6)**2+.01;
       if(dist>324)continue;
       const base=16*(u+v*columns);
       for(let k=base;k<base+16;k+=4){
         if(cells[k+3]&&cells[k+3]<=dist)continue;
         cells.copyWithin(k+4,k,base+12);
         cells[k]=x;cells[k+1]=y;cells[k+2]=z;cells[k+3]=dist;break;
       }
     }
   }
   const t=gl.TEXTURE_2D;
   gl.activeTexture(gl.TEXTURE0+slot);gl.bindTexture(t,gl.createTexture());
   gl.texImage2D(t,0,gl.RGBA32F,columns*4,rows,0,gl.RGBA,gl.FLOAT,cells);
   for(const f of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(t,f,gl.NEAREST);
 }
 return {lamps,collect,upload};
}
