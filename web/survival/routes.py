# SPDX-License-Identifier: MIT
"""Align conflicting walk paths with walkable cells without clearing any obstacles."""
import gzip, json, re
from pathlib import Path
import numpy as np
import shapely as sh
from shapely.ops import substring
from scipy.ndimage import distance_transform_edt
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import dijkstra
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter1d

R=Path(__file__).resolve().parent
data=json.loads((R.parent.parent/'survey_model/data/base.json').read_text('utf8'))
ways=json.loads((R.parent/'src/network.json').read_text('utf8'))['ways']
raw=gzip.decompress((R.parent/'assets/campus.gz').read_bytes())
w,h,s,scale,x0,y0=map(int,np.frombuffer(raw[:12],'<u2'))
mask=1-np.unpackbits(np.frombuffer(raw,'u1',offset=12+2*(w//s)*(h//s)),bitorder='little').reshape(h,w)
origin=np.array([x0,y0])
def clear(pts):
    x,y=np.floor((pts+origin)*2+.5).astype(int).T
    return mask[y,x].astype(bool)

def samples(pts,step=.15):
    return np.concatenate([np.linspace(a,b,1+int(np.ceil(np.linalg.norm(np.subtract(a,b))/step))) for a,b in zip(pts,pts[1:])])
def areas():
    for layer in ('land','water'):
        for q in data[layer]:
            if layer=='land' and not set(q['tags'].values())&{'forest','wood','orchard'}: continue
            p=sh.LineString(q['xy']).simplify(.45)
            holes=[np.round(sh.LineString(h).simplify(.45).coords,2).tolist() for h in q.get('holes',[])]
            yield ('forest' if layer=='land' else 'water',np.round(p.coords,2).tolist(),holes)

def write(adjust):
    p=R/'routes.js'
    content=dict(areas=list(areas()),adjust=adjust)
    src=re.sub(r'/\*routes-data\*/.*?/\*routes-end\*/', '/*routes-data*/'+json.dumps(content,separators=(',',':'))+'/*routes-end*/',p.read_text('utf8'),count=1)
    p.write_text(src,encoding='utf8')

def purple_bridge():
    # Same two bands as survivalClear. The original collision mask includes
    # the space under these elevated decks. Never open a lane on the riverbank.
    i,j=((origin+[309.5,-493])*2).astype(int)
    ii,jj=((origin+[557.5,-473])*2).astype(int)
    y,x=np.mgrid[j:jj,i:ii]*.5
    x-=origin[0]
    y-=origin[1]
    mask[j:jj,i:ii] |= ((abs(y+487.355-(x-311.48)*.014644)<2.22) |
                          (abs(y+480.489-(x-310.948)*.00933)<2.22))

def check_clearance():
    """Check the two old slope-mask corrections against the actual triangle projections.

    Run node survey_model/unpack.cjs first, using the same web/assets.
    Restored half-metre cells have centres within 1 m of the road axes.
    """
    def west(y):
        return [-642.191-(y-295.725)*.229095,y]
    def east(x):
        return [x,339.615+(x+261.765)*.642950]
    strips={
        858352688:sh.LineString([west(304.5),west(342.1)]),
        1152354204:sh.LineString([east(-315),east(-263.5)])
    }
    files=R.parent.parent/'survey_model/work/web'
    layers=['area','sites','details','pond','walls','life','shore','streets','urban','urban_near']
    record=np.dtype([('xyz','<i2',3),('rgb','u1',3),('kind','u1'),('normal','i1',3),('pad','u1')])
    plants=np.frombuffer(gzip.decompress((R.parent/'assets/forest.gz').read_bytes()),'u1').reshape(-1,12)
    trees=sh.points(np.ascontiguousarray(plants[:,:6]).view('<i2')[:,:2]*.1)
    dist={}
    asphalt={k:[] for k in strips}
    for k,s in strips.items():
        d=min(sh.distance(s,sh.Polygon(q['xy'])) for q in data['buildings']+data['water']+data['context_buildings'])
        dist[k]=min(float(d),float(np.min(sh.distance(s,trees))))
    for layer in layers:
        raw=(files/(layer+'.bin')).read_bytes()
        header=int.from_bytes(raw[:4],'little')+4
        rows=np.frombuffer(raw,record,offset=header)
        off=0
        for c in json.loads(raw[4:header]):
            r=rows[off:off+c[0]]
            off+=c[0]
            if all(s.distance(sh.Point(c[8:10]))>c[11]+5 for s in strips.values()):continue
            tri=(r['xyz'][:,:2]*np.array(c[5:7])+np.array(c[2:4])).reshape(-1,3,2)
            kinds=r['kind'][::3]
            lo,hi=tri.min(axis=1),tri.max(axis=1)
            for k,s in strips.items():
                box=s.bounds
                near=np.all((lo<np.array(box[2:])+5)&(hi>np.array(box[:2])-5),axis=1)
                if layer=='area':
                    paved=near&(kinds==5)
                    asphalt[k].extend(sh.polygons(tri[paved]))
                    # Exclude asphalt and the ground plane only. Retain walls,
                    # street fixtures, curbs, building meshes and all water.
                    near &= ~np.isin(kinds,[5,9])
                if near.any():
                    d=np.min(sh.distance(s,sh.polygons(tri[near])))
                    dist[k]=min(dist[k],float(d))
    for k,s in strips.items():
        pavement=sh.union_all([p for p in asphalt[k] if p.area>.0001])
        assert pavement.buffer(.01).covers(s),f'No pavement under {k}'
        print('Paved alignment',k,'nearest static obstacle',round(dist[k],2),'m')
        assert dist[k]>1.9,f'Obstruction near {k}'

def route(section,limit=8):
    pts=np.array(section.coords)
    lo=np.floor((pts.min(axis=0)+origin-limit-3)*2).astype(int)
    hi=np.ceil((pts.max(axis=0)+origin+limit+3)*2).astype(int)
    x,y=lo
    X,Y=hi
    free=mask[y:Y,x:X].astype(bool)
    space=distance_transform_edt(free)*.5
    yy,xx=np.nonzero(free)
    grid=np.column_stack([xx,yy])
    xy=(grid+lo)*.5-origin
    base=cKDTree(samples(pts,.125)).query(xy)[0]
    ok=base<=limit
    grid,xy,base=grid[ok],xy[ok],base[ok]
    cost=1+.24*base**2+4.2*np.maximum(0,1.45-space[grid[:,1],grid[:,0]])**2
    idx=np.full_like(free,-1,dtype='i4')
    idx[grid[:,1],grid[:,0]]=np.arange(len(grid))
    def end(p):
        e=np.linalg.norm(xy-p,axis=1)
        i=np.argmin(e)
        if clear(p[None])[0]:return i,p
        i=np.argmin(e**2+np.maximum(0,1-space[grid[:,1],grid[:,0]])**2)
        return i,xy[i]
    start,a=end(pts[0])
    target,b=end(pts[-1])
    arcs=[]
    for dx,dy in [(1,0),(0,1),(1,1),(1,-1)]:
        xx,yy=grid.T
        dst=idx[yy+dy,xx+dx]
        ok=dst>=0
        if dx and dy:
            ok &= free[yy+dy,xx]&free[yy,xx+dx]
        src=np.where(ok)[0]
        dst=dst[ok]
        arcs.append((src,dst,(cost[src]+cost[dst])*np.hypot(dx,dy)))
    src,dst,c=map(np.concatenate,zip(*arcs))
    graph=csr_matrix((c,(src,dst)),shape=(len(grid),)*2)
    length,previous=dijkstra(graph,directed=False,indices=start,return_predecessors=True)
    if np.isinf(length[target]):return None
    line=[target]
    while line[-1]!=start:
        line.append(previous[line[-1]])
    if len(line)<2:return [a,b]
    p=xy[line[::-1]]
    for sigma in [3.5,2,1,0]:
        curve=gaussian_filter1d(p,sigma,axis=0,mode='nearest') if sigma else p.copy()
        curve[0],curve[-1]=a,b
        for tol in [.18,.08,.02,0]:
            profile=sh.LineString(curve).simplify(tol)
            path=np.array(profile.coords).round(3)
            if clear(samples(path,.035)).all() and clear(samples(path,.25)).all():
                return path.tolist()
    return None

def fit(points):
    line=sh.LineString(points)
    pts=samples(points,.125)
    dist=np.r_[0,np.cumsum(np.linalg.norm(np.diff(pts,axis=0),axis=1))]
    blocks=dist[~clear(pts)]
    if not len(blocks):return None
    segments=np.split(blocks,np.where(np.diff(blocks)>24)[0]+1)
    new=[];last=0
    for group in segments:
        start=max(0,group.min()-10)
        end=min(line.length,group.max()+10)
        if start<2:start=0
        if end>line.length-2:end=line.length
        if start>last:new.extend(list(substring(line,last,start).coords)[:-1])
        sub=substring(line,start,end)
        p=route(sub)
        if p is None:raise ValueError(f'No walkable alignment near {sub.bounds}')
        new.extend(p)
        last=end
    if last<line.length:new.extend(list(substring(line,last,line.length).coords)[1:])
    unique=np.round(new,3)
    return unique[np.r_[True,np.any(np.diff(unique,axis=0)!=0,axis=1)]].tolist()

if __name__=='__main__':
    check_clearance()
    purple_bridge()
    adjust={}
    metrics=[]
    for r in ways:
        # Calibrated gate, checked paved strips, and the Teaching 5 opening.
        if r.get('walk') or r.get('separate') or r['id'] in [614119176,854849167,858352688,1152354204,957193804]:continue
        points=r['xy']
        fitted=fit(points)
        if not fitted or fitted==points:continue
        key=str(r['id'])+'@'+','.join('%g'%n if int(n)==n else str(n) for n in points[0])
        assert key not in adjust
        adjust[key]=fitted
        deviation=sh.hausdorff_distance(sh.LineString(points),sh.LineString(fitted),densify=.02)
        metrics.append((deviation,r['id']))
        if deviation>4 or not clear(samples(fitted,.125)).all():print('review',key,round(deviation,2))
    write(adjust)
    print('Local alternatives',len(adjust),'max deviation',max(metrics))
