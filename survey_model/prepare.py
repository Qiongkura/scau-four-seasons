# SPDX-License-Identifier: MIT
"""Wushan geographic model. Local metre convention matches the original scripts."""
import json,math,hashlib
from pathlib import Path
import numpy as np
import shapely as S
from scipy.ndimage import map_coordinates
from shapely.geometry import Polygon, LineString, Point, box
from shapely.ops import unary_union
ROOT=Path(__file__).resolve().parent
D=ROOT/'data'
OUT=ROOT/'work'
OUT.mkdir(exist_ok=True)
def load(n):return json.loads((D/(n+'.json')).read_text('utf8'))
base=load('base')
def grid(name):
 m=load(name);f=D/(name+'.npy')
 assert hashlib.sha256(f.read_bytes()).hexdigest()==m['sha256']
 z=np.load(f)
 x=(m['west']+(.5+np.arange(z.shape[1]))*m['dx']-113.353)*102400
 y=(m['north']-(.5+np.arange(z.shape[0]))*m['dy']-23.16)*110750
 def sample(p):
  ij=np.stack(((p[...,1]-y[0])/(y[1]-y[0]),(p[...,0]-x[0])/(x[1]-x[0])))
  return map_coordinates(z,ij,order=1 if name=='ground' else 0,mode='nearest')
 return x,y,z,sample
gx,gy,raw,ground=grid('ground')
cx,cy,codes,cover=grid('cover')
assert np.isfinite(raw).all() and raw.min()>0 and raw.max()<200
def poly(r):return Polygon(r['xy'],r.get('holes',[])).buffer(0)
def union(items):return S.union_all(list(items),grid_size=.005).buffer(0)
campus=union(poly(r) for r in base['boundary'])
def roads_of(r):
 a=LineString(r['xy']);return a.buffer(r['width_m']/2,quad_segs=4)
roads=base['roads']+[r for r in base['context_roads'] if r['id'] in (205482909,614119176,854849167,914308010,1039497749)]
walk={'path','footway','steps','pedestrian'}
# Preserve original OSM alignments in the reference curves. Adjust only the two gate passages.
def lane(r):
 if r['id']==614119176:
  return LineString([(-127.7,-553.046),(-127.7,-536),(-128.45,-522),(-127.427,-494.266),(-127.16,-484.21)]).buffer(3.6)
 if r['id']==854849167:
  return LineString([(-138.045,-479.758),(-138.455,-493.757),(-139.75,-522),(-141.5,-536),(-141.5,-552.752)]).buffer(3.6)
 return roads_of(r)
motor=union(lane(r) for r in roads if r['tags']['highway'] not in walk)
path=union(roads_of(r) for r in roads if r['tags']['highway'] in walk)
apron=Polygon([(-151,-560),(-149,-534),(-144,-512),(-142,-497),(-123,-497),(-119,-534),(-117,-560)])
motor=union([motor,apron])
region=union([campus,motor.buffer(9),path.buffer(2),Polygon(next(r['xy'] for r in roads if r['id']==205482909))])
bld=[r for r in base['buildings'] if not r.get('omit_duplicate_of') and r['tags'].get('layer')!='-1']
pools=[poly(r) for r in base['sport'] if r['tags'].get('leisure')=='swimming_pool']
lakes=[poly(r) for r in base['water']]
sports=[poly(r) for r in base['sport'] if r['tags'].get('leisure') in ('pitch','track') and 'building' not in r['tags']]
park=union(poly(r) for r in base['plazas'])
# Independent hydrostatic estimates for lakes, small pads for historic buildings.
levels=[]
for g in lakes+pools:
 p=S.get_coordinates(S.segmentize(g.boundary,6))
 levels.append((g,float(np.median(ground(p))),6.0))
historic={371361763,614119155,205503560,360701428,205489317,614119153,614119152,614119172}
gym={1492101743,1492101744,1492101745,1492101746}
clock={205495149,205495154,205495143}
pads={}
def pad(key,g):
 z=float(np.median(ground(S.get_coordinates(S.segmentize(g.boundary,7)))))
 pads[str(key)]=round(z,4);levels.append((g,z,6.0))
for r in bld:
 if r['id'] in historic:pad(r['id'],poly(r).buffer(3))
pad('gate',box(-151,-545,-118,-535))
pad(371362290,Point(-996.658,-24.99).buffer(4.2))
pad(3749349564,Point(-1014.92,-81.19).buffer(5))
pad('gym',box(-75,-593,308,-501))
pad('clock',box(625,-612,806,-539))
def height(p):
 z=ground(p).astype('d')
 for g,level,w in levels:
  a,b,c,d=g.bounds
  idx=np.flatnonzero((p[:,0]>a-w)&(p[:,0]<c+w)&(p[:,1]>b-w)&(p[:,1]<d+w))
  if len(idx):
   t=np.clip(S.distance(g,S.points(p[idx]))/w,0,1)
   z[idx]+=(level-z[idx])*(1-t*t*(3-2*t))
 return z
def tris(geos):
 ts=S.get_parts(S.constrained_delaunay_triangles(geos))
 ts=ts[S.area(ts)>1e-6]
 pts=S.get_coordinates(S.orient_polygons(ts)).reshape(-1,4,2)[:,:3]
 return pts
def mesh(p):
 xy,ids=np.unique(p.reshape(-1,2).round(4),axis=0,return_inverse=True)
 return np.c_[xy,height(xy)],ids.reshape(-1,3)
def write(name,v,f,**kwargs):
 print(name,len(v),len(f),flush=True)
 np.savez(OUT/(name+'.npz'),v=np.array(v,'f'),f=np.array(f,'i'),**kwargs)
# Clip every land class to the same grid so adjacent layers follow the same relief.
def cut(g,step=12):
 a,b,c,d=g.bounds
 x,y=np.meshgrid(np.arange(math.floor(a/step)*step,c,step),np.arange(math.floor(b/step)*step,d,step))
 cells=S.box(x.ravel(),y.ravel(),x.ravel()+step,y.ravel()+step)
 g=S.set_precision(g,.005)
 S.prepare(g)
 mask=S.intersects(g,cells);cells=cells[mask]
 inside=S.contains(g,cells)
 def clip(q):
  tree=S.STRtree(q)
  # Limit overlay to the cells touched by each polygon.
  parts=S.get_parts(g);i,j=tree.query(parts,predicate='intersects')
  return S.intersection(parts[i],q[j],grid_size=.005)
 return tris(np.concatenate([cells[inside],clip(cells[~inside])]))
def pieces(g):
 return [p for p in S.get_parts(g) if p.geom_type=='Polygon' and p.area>.01]
# Build a single tessellation per category. Avoid overlapping coplanar faces.
surfaces=[('roads',motor),('walk',path),('plazas',park),('pools',union(pools)),('water',union(lakes)),('fields',union(sports))]
used=S.GeometryCollection()
features={}
for name,g in surfaces:
 p=g.difference(used).buffer(0);used=union([used,g])
 features[name]=p
features['land']=region.difference(used).buffer(0)
for name,g in features.items():
 if g.is_empty:continue
 p=cut(g)
 v,f=mesh(p)
 if name=='land':
  q=cover(p.mean(axis=1));write(name,v,f,code=q)
 else:write(name,v,f)
# Raw FABDEM sample vertices, in exact original sampling order.
x,y=np.meshgrid(gx,gy);v=np.c_[x.ravel(),y.ravel(),raw.ravel()]
i=np.arange(raw.size).reshape(raw.shape)[:-1,:-1].ravel();w=len(gx)
write('reference',v,np.vstack((np.c_[i,i+w,i+1],np.c_[i+w,i+w+1,i+1])))
build=[]
for r in bld:
 if r['id'] in historic|gym|clock:continue
 for g in pieces(poly(r)):
  q=tris([g])
  if not len(q):continue
  xy,idx=np.unique(q.reshape(-1,2),axis=0,return_inverse=True)
  base_z=height(xy)
  top=float(np.median(base_z)+r['height_hint_m'])
  top=max(top,float(base_z.max()+1.5))
  n=len(xy);vs=np.vstack((np.c_[xy,base_z-.55],np.c_[xy,np.full(n,top)]))
  fs=idx.reshape(-1,3);faces=(fs+n).tolist()+fs[:,::-1].tolist()
  edges={}
  for a,b,c in fs:
   for l,k in [(a,b),(b,c),(c,a)]:
    if (k,l) in edges:del edges[k,l]
    else:edges[l,k]=1
  faces.extend([[int(a),int(b),int(b+n),int(a+n)] for a,b in edges])
  build.append(dict(id=r['id'],name=r['name'],basis=r['height_basis'],kind=r['tags']['building'],h=r['height_hint_m'],v=vs.round(3).tolist(),f=faces,roof=len(fs)))
print('volumes',len(build),flush=True)
# A single crown proxy per classified tree-cover cell where linear features do not conflict.
block=union([used.buffer(3.0),union(poly(r) for r in bld).buffer(4.5),box(-154,-560,-113,-526),box(-75,-593,308,-501),box(625,-612,806,-539)])
x,y=np.meshgrid(cx,cy);q=np.c_[x[codes==10],y[codes==10]]
S.prepare(campus);S.prepare(block)
sel=S.contains_xy(campus,*q.T)&~S.intersects_xy(block,*q.T)
q=q[sel];np.save(OUT/'trees.npy',np.c_[q,height(q)])
print('canopy cells',len(q),flush=True)
raw_in=raw[S.contains_xy(campus,*np.meshgrid(gx,gy))]
meta=dict(pads=pads,buildings=build,road_count=len(roads),tree_cells=len(q),raw_points=int(raw_in.size),
 range_m=[float(raw_in.min()),float(raw_in.max())],roads=[dict(id=r['id'],name=r['name'],kind=r['tags']['highway'],xyz=np.c_[r['xy'],ground(np.array(r['xy']))].round(3).tolist()) for r in roads])
(OUT/'model.json').write_text(json.dumps(meta,ensure_ascii=False),'utf8')
print(meta['range_m'],pads)
