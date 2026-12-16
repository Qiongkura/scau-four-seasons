// SPDX-License-Identifier: MIT
// Weighted A* on the same grid used by the collision checks. Roads cost less than grass.
function walkPlanner(bytes,land,clear){
 const [w,h,x0,y0]=new Uint16Array(bytes,0,4),a=new Uint8Array(bytes,8),n=w*h;
 const offsets=[1,w,w+1,w-1,-1,-w,-w-1,1-w],costs=[0,1,1.54,2.42,3];
 const prev=new Int8Array(n),cost=new Float32Array(n);
 function join(p){
   const x=Math.round(p.x),y=Math.round(p.y);
   let nearest=Infinity,cell=-1;
   for(let j=y-2;j<=y+2;j++)for(let i=x-2;i<=x+2;i++){
     const k=(j+y0)*w+i+x0,d=Math.hypot(p.x-i,p.y-j);
     if(!a[k]||d>=nearest)continue;
     let ok=true;
     for(let t=0;t<1;t+=.08)if(!clear(i+(p.x-i)*t,j+(p.y-j)*t,land)){ok=false;break}
     if(ok){nearest=d;cell=k}
   }
   return cell;
 }
 return (p,q)=>{
   const start=join(p),end=join(q);
   if(start<0||end<0)return null;
   let size=0,heap=new Int32Array(16384),f=new Float32Array(16384);
   function insert(k,v){
     if(++size===heap.length){
       const old=heap,g=f;heap=new Int32Array(size*2);f=new Float32Array(size*2);heap.set(old);f.set(g);
     }
     let j=size;
     for(;j>1&&f[j>>1]>v;j>>=1){heap[j]=heap[j>>1];f[j]=f[j>>1]}
     heap[j]=k;f[j]=v;
   }
   function pop(){
     let k=heap[1],l=heap[size],v=f[size--],j=1;
     while(j*2<=size){
       let i=j*2;if(i<size&&f[i+1]<f[i])i++;
       if(f[i]>=v)break;
       heap[j]=heap[i];f[j]=f[i];j=i;
     }
     heap[j]=l;f[j]=v;return k;
   }
   prev.fill(0);prev[start]=1;cost[start]=0;insert(start,0);
   while(size){
     const k=pop();
     if(k===end)break;
     if(prev[k]<0)continue;
     prev[k]=-prev[k];
     const available=(a[k]&15)|((a[k-1]&1)<<4)|((a[k-w]&2)<<4)|((a[k-w-1]&4)<<4)|((a[k-w+1]&8)<<4);
     for(let i=0;i<8;i++){
       if(!(available&1<<i))continue;
       const j=k+offsets[i];
       if(prev[j]<0)continue;
       const v=cost[k]+costs[a[j]>>4]*((i&2)?1.414214:1);
       if(prev[j]&&v>=cost[j]-.0001)continue;
       cost[j]=v;prev[j]=1+i;
       const dx=Math.abs(j%w-x0-q.x),dy=Math.abs(Math.floor(j/w)-y0-q.y);
       insert(j,v+1.52*(Math.max(dx,dy)+.41421*Math.min(dx,dy)));
     }
   }
   if(!prev[end])return null;
   const xy=[[q.x,q.y]];
   let m=0;
   function add(x,y){const l=xy[xy.length-1];m+=Math.hypot(x-l[0],y-l[1]);xy.push([x,y])}
   for(let j=end;;j-=offsets[Math.abs(prev[j])-1]){
     add(j%w-x0,Math.floor(j/w)-y0);
     if(j===start)break;
   }
   add(p.x,p.y);
   return {xy:xy.reverse(),m:Math.ceil(m),effort:Math.ceil(cost[end])}
 };
}
