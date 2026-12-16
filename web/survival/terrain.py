# SPDX-License-Identifier: MIT
"""Build the shared walking and rendering surface for the Wushan survival map.

Run python web/survival/terrain.py. Requires NumPy, SciPy, Shapely 2, Node 22+. The saved DEM
derivative is CC BY-NC-SA 4.0, derived from FABDEM v1-2 and the project grid.
"""
import gzip
import hashlib
import json
import argparse
from pathlib import Path
import struct
import subprocess
import shapely as sh
import numpy as np
from scipy.ndimage import gaussian_filter, gaussian_filter1d, distance_transform_edt, map_coordinates
from scipy.interpolate import PchipInterpolator
from shapely import Polygon, Point, LineString, box, contains_xy, union_all

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / 'survey_model/data'
MODEL = ROOT / 'web/assets'
HERE = Path(__file__).parent
def read(path):
    return json.loads(path.read_text('utf-8-sig'))

def source():
    b = gzip.decompress((MODEL/'campus.gz').read_bytes())
    cols,rows,step,scale,x0,y0 = struct.unpack_from('<6H',b)
    nx,ny = (cols+step-1)//step, (rows+step-1)//step
    assert step==4
    field = np.frombuffer(b,'<i2',count=nx*ny,offset=12).reshape(ny,nx)
    return np.arange(nx)*2-x0, np.arange(ny)*2-y0, field.cumsum(axis=1)/scale

def sample_dem(x,y):
    m=read(DATA/'ground.json')
    p=DATA/'ground.npy'
    assert hashlib.sha256(p.read_bytes()).hexdigest()==m['sha256']
    rows=(m['north']-23.16-y/110750)/m['dy']-.5
    cols=(113.353+x/102400-m['west'])/m['dx']-.5
    return map_coordinates(np.load(p),np.meshgrid(rows,cols,indexing='ij'),order=1,mode='nearest')

# Site membership is keyed by the public map, not by triangle order. The
# library wings share one forecourt and R74 datum. The R69 rice restaurant
# has its own surface and no separate OSM building in this snapshot.
LIBRARY,TEACHING5,GREEN=614119184,957193796,317102400
SITES=(205381525,205491391,205495147,205503559,317102401,516062691,
       613936875,613936879,693341425,693376766,969710179,1154193763,
       1159609635,GREEN,LIBRARY,TEACHING5)
def host_shapes(model):
    footprints={r['id']:Polygon(r['xy'],r['holes']).buffer(0) for r in model['buildings']}
    sites={k:footprints[k] for k in SITES}
    sites[LIBRARY]=union_all([sites[LIBRARY],footprints[614119185],box(-563,-49,-430,65)])
    sites[TEACHING5]=union_all([sites[TEACHING5],box(687,307,765,464),box(705,259,758,324)])
    sites[GREEN]=union_all([sites[GREEN],box(-378,-114,-358,-96)])
    return sites

def doorway_profiles(folder,sites,pad):
    # The two outer rectangles form one entrance. Use an orthogonal fit to
    # their long and short edges instead of relying on authored face winding.
    data=read(folder/'bases/doors.json')
    roads=read(ROOT/'web/src/network.json')['ways']
    lane=union_all([LineString(r['xy']) for r in roads if not r.get('separate') and not r.get('walk')])
    openings=[]
    for name,(code,triangles) in data.items():
        if not code.isdigit() or int(code) not in sites:continue
        shape=sites[int(code)]
        rect=np.array(triangles).reshape(-1,6,3)
        for pair in range(0,len(rect)-1,2):
            p,q=[np.unique(v[:,:2],axis=0) for v in rect[pair:pair+2]]
            if p.shape!=(4,2) or q.shape!=(4,2):continue
            a,b=p.mean(axis=0),q.mean(axis=0)
            if shape.distance(Point(a))>shape.distance(Point(b)):a,b=b,a
            width=np.linalg.norm(p[:,None]-p[None],axis=2).max()
            if not .23<np.linalg.norm(a-b)<.39 or lane.distance(Point(b))<4.7:continue
            inward=(a-b)/np.linalg.norm(a-b)
            openings.append([*b,*inward,width,pad[code][3],int(code)])
    print('R74 entrance profiles',len(openings))
    return np.array(openings)

def extract_supports(folder,sites,pad):
    # Only full R74 builds have the building foundations. Retain the original
    # triangle coordinates, the material slot and their rigid host reference.
    if not (folder/'plinth.npz').exists():return {}
    faces,owners,paints,bottom=[],[],[],[]
    for name in ('lower','plinthcap','plinth'):
        with np.load(folder/(name+'.npz')) as layer:
            t=layer['t']
            tri=layer['p'][t]
            m=layer['m']
        center=tri.mean(axis=1)
        px,py,pz=center.T
        upper=tri[:,:,2].max(axis=1)
        for k,g in sites.items():
            l,b,r,t0=g.bounds
            near=(px>=l-1.5)&(px<=r+1.5)&(py>=b-1.5)&(py<=t0+1.5)
            # The R74 masonry cap is at the host's pad minus 113 mm. Lower
            # wall and coping courses have several offsets below that level.
            near&=(upper>pad[str(k)][4]-1.5)&(upper<pad[str(k)][4]-.06)
            sel=np.nonzero(near)[0]
            if not len(sel):continue
            xy=sh.points(px[sel],py[sel])
            sel=sel[sh.distance(g.boundary,xy)<1.04]
            if not len(sel):continue
            faces.append(tri[sel])
            owners.append(np.full(len(sel),k,dtype='<u4'))
            paints.append(m[sel].astype('u1'))
            bottom.append((t[sel]%8<4) if name=='lower' else np.zeros((len(sel),3),bool))
    if not faces:return {}
    print('Full R74 foundation triangles in site bounds',sum(map(len,faces)))
    return dict(faces=np.concatenate(faces),owners=np.concatenate(owners),
                paints=np.concatenate(paints),bottom=np.concatenate(bottom))

def pack_supports(hosts,field):
    with np.load(HERE/'terrain-r74.npz') as data:
        if 'faces' not in data:return b''
        owners,faces,colours,bottom=[data[k] for k in ('owners','faces','paints','bottom')]
        pads=dict(zip(data['ids'],data['pads']))
        openings=data['doors']
    palette=np.array([(196,186,164),(104,104,96),(141,139,126),(130,127,122),
                      (112,114,113),(187,176,153),(159,148,129),(116,119,117)],dtype='u1')
    groups=[]
    blocks=[]
    # The old viewer uses 14-byte vertex records. Add R74-J foundations as
    # new spatial groups, leaving every existing cell index unchanged.
    record=np.dtype([('p','<i2',3),('rgb','u1',3),('kind','u1'),('n','i1',3),('pad','u1')])
    for geom,ident,shift in hosts:
        ref=pads[ident]
        select=owners==ident
        if not select.any():continue
        p=faces[select].astype(float)
        p[:,:,2]+=ref[0]+shift-ref[1]
        u,v,z=p.transpose(2,0,1)
        ground=map_coordinates(field,[(v-y[0])/2,(u-x[0])/2],order=1,mode='nearest')
        # Extend buried footing corners to the local bed where the web
        # shoreline and R74 multi-level datum differ. Exposed tops stay rigid.
        z[bottom[select]]=np.minimum(z,ground-.21)[bottom[select]]
        visible=(z-ground).max(axis=1)>-.025
        for x1,y1,dx,dy,width,_,code in openings:
            if code==ident:
                visible&=np.hypot(u.mean(1)-x1,v.mean(1)-y1)>width*.5+.65
        if not visible.any():continue
        p=p[visible]
        colour=palette[colours[select][visible]]
        origin=(p.max(axis=(0,1))+p.min(axis=(0,1)))*.5
        offsets=p-origin
        unit=np.maximum(np.ceil(np.abs(offsets).max(axis=(0,1))*1e3/32760),1)*.001
        n=np.cross(p[:,1]-p[:,0],p[:,2]-p[:,0])
        n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9)
        out=np.zeros((len(p),3),dtype=record)
        out['p']=np.rint(offsets/unit)
        out['rgb']=colour[:,None,:]
        out['n']=np.rint(n[:,None,:]*127)
        radius=float(np.linalg.norm(offsets,axis=-1).max()+.25)
        groups.append([len(p)*3,0,*origin,*unit,*origin,radius])
        blocks.append(out.tobytes())
    if not blocks:return b''
    header=json.dumps(groups,separators=(',',':')).encode('ascii')
    print('Exposed foundation groups',len(groups),'faces',sum(g[0] for g in groups)//3)
    return struct.pack('<I',len(header))+header+b''.join(blocks)

def import_grade(path):
    # Capture only a compact numerical result. Running the R74 Blender workflow
    # or importing its GPL scripts is not required by the web application.
    with np.load(path) as data:
        a=data['lattice']
    assert a.shape==(276,428) and np.isfinite(a).all()
    assert np.max(np.abs(a))<300
    model=path.parent/'model'
    pad=read(model/'pad.json')
    sites=host_shapes(read(DATA/'base.json'))
    px,py,_=source()
    nx,ny=len(px),len(py)
    u,v=np.meshgrid(px,py)
    near=contains_xy(union_all([g.buffer(55) for g in sites.values()]),u,v)
    # Aggregate actual R74 surface mesh heights into local 2m cells. Do not
    # mix vertical skirts or upper decks with the surface underneath them.
    zref=np.full((ny,nx),np.nan)
    for name in ('paving','foot','drive'):
        with np.load(model/(name+'.npz')) as layer:
            rx,ry,rz=layer['p'].T
        i,j=np.rint((rx-px[0])*.5).astype(int),np.rint((ry-py[0])*.5).astype(int)
        good=(i>=0)&(i<nx)&(j>=0)&(j<ny)&np.isfinite(rz)
        k=i[good]+j[good]*nx
        count=np.bincount(k,minlength=nx*ny)
        total=np.bincount(k,rz[good],minlength=nx*ny)
        zref.flat[count>0]=total[count>0]/count[count>0]
    with np.load(model/'final.npz') as data:
        ground=map_coordinates(data['z'],[(1269-v)/2,(1779+u)/2],order=1,mode='nearest')
    samples=np.where(np.isfinite(zref),zref,ground)
    np.savez_compressed(HERE/'terrain-r74.npz',centimetres=np.rint(a*100).astype('<i2'),
        doors=doorway_profiles(path.parent,sites,pad),
        ids=np.array(SITES,dtype='<u4'),pads=np.array([pad[str(k)][-2:] for k in SITES]),
        mesh=np.packbits(np.isfinite(zref[near])),valid=np.packbits(near),
        site_z=np.rint(samples[near]*100).astype('<i2'),**extract_supports(model,sites,pad))
    print('R74 site and mesh cells',near.sum(),np.isfinite(zref[near]).sum())

def fit_sites(model,field,flat):
    with np.load(HERE/'terrain-r74.npz') as data:
        valid=np.unpackbits(data['valid'],count=field.size).reshape(field.shape).astype(bool)
        mesh=np.zeros_like(valid)
        mesh[valid]=np.unpackbits(data['mesh'],count=valid.sum())
        reference=np.zeros_like(field)
        reference[valid]=data['site_z']*.01
        pads=dict(zip(data['ids'],data['pads']))
    labels=np.zeros_like(field,dtype=np.int32)
    anchors=[]
    exact=field.copy()
    ref=field.copy()
    weight=np.zeros_like(field)
    # Choose a local datum offset at real mesh tie points near each property.
    # Keep the R74 level differences, while fitting the viewer's lake datum.
    for ident,shape in host_shapes(model).items():
        base,h=pads[ident]
        site=shape.buffer(4.0)
        l,b,r,t=site.bounds
        ix=slice(*np.searchsorted(x,[l-49,r+49]))
        iy=slice(*np.searchsorted(y,[b-49,t+49]))
        win=(iy,ix)
        inside=contains_xy(site,x[None,ix],y[iy,None])
        d=dist(inside)
        sample=mesh[win]&(d<22)
        datum=np.median(field[win][inside])
        if sample.any():
            tie=np.median((field[win]-reference[win])[sample])+h
            datum+=np.clip(tie-datum,-2,2)*.24
        # Keep the two visible stair assemblies. Their foot and landing Z
        # come from the R60 web meshes, not from a low-resolution DEM.
        surface=np.full_like(d,datum)
        if ident==GREEN:
            surface+=1.64*fade(y[iy,None],-149,-108)
        if ident==TEACHING5:
            surface-=3.46*(1-fade(y[iy,None],274,330))
        blend=(1-fade(d,0,40))*valid[win]
        tie=datum+np.clip(reference[win]-h,-4,4)
        use=blend>weight[win]
        ref[win][use]=tie[use]
        weight[win][use]=blend[use]
        exact[win][inside]=surface[inside]
        labels[win][inside]=ident
        anchors.append((shape,ident,datum-base))
    pa=labels>0
    # Form a continuous transition to the actual approach meshes. A pair of
    # cone envelopes also prevents a plateau from cutting into a street.
    w=weight*(.16+.33*mesh)*fade(dist(flat),4,20)
    fitted=field*(1-w)+ref*w
    step=.142
    lower=-envelope(np.where(pa,-exact,1000.),step)
    upper=envelope(np.where(pa,exact,1000.),step)
    fitted=np.minimum(np.maximum(fitted,lower),upper)
    fitted=np.where(lower>upper,(lower+upper)*.5,fitted)
    fixed=fade(dist(flat),0,35)
    fitted=field+(fitted-field)*fixed
    fitted=field+(fitted-field)*(1-fade(dist(pa),42,83))
    # Reapply a shoreline constraint before smoothing. The viewer has fixed
    # water surfaces, and a site close to a pond may otherwise lift the bank.
    room=np.maximum(dist(flat)-10,0)*.072
    fitted=grade(np.clip(fitted,-room,room),.102)
    fitted=gaussian_filter(np.clip(fitted,-room,room),3)
    fitted=field+(fitted-field)*(1-fade(dist(pa),85,120))
    for k in (GREEN,TEACHING5,LIBRARY):
        m=labels==k
        print('pad residual m',k,np.round(np.percentile(np.abs(fitted-exact)[m],[50,90,99,100]),3))
    return fitted,anchors

def road_prior(broad, motor, radius):
    with np.load(HERE/'terrain-r74.npz') as data:
        coeff=data['centimetres'].astype(float)*.01
    # R74-J design.npz is a cubic B-spline surface in local ENU coordinates.
    # Coefficients, not control-point samples, so no additional prefiltering.
    coords=np.meshgrid((y+950)/8,(x+1700)/8,indexing='ij')
    highway=map_coordinates(coeff,coords,order=3,mode='nearest',prefilter=False)
    datum=relative_profile(-127.7,-540.1,1,highway)[0]
    for px,py in [(-135,-540),(-130,-482),(311,-484),(555,-481)]:
        print('R74-J prior',px,py,round(relative_profile(px,py,1,highway)[0]+30,2))
    p=relative_profile(-127.7,-540.1,251,highway)
    print('R74-J gate rise',np.round(p[[0,56,120,150,200,250]]-datum,2))
    highway-=datum-.13
    # R74 uses several different lake levels and a much lower eastern river.
    # Reconcile broad datum changes with the viewer's single water plane while
    # retaining the direction and relative shape of the engineered profiles.
    bias=gaussian_filter(highway-broad,52)
    highway-=bias*fade(radius,80,400)*(.64+.36*fade(x[None,:],400,830))
    weight=.84*(1-fade(dist(motor),4,55))
    return broad+weight*(highway-broad)

def mask(geom):
    out=np.zeros_like(old,dtype=bool)
    for g in geom:
        if g.is_empty: continue
        l,b,r,t=g.bounds
        ix=slice(*np.searchsorted(x,[l,r+.00001]))
        iy=slice(*np.searchsorted(y,[b,t+.00001]))
        out[iy,ix]|=contains_xy(g,x[None,ix],y[iy,None])
    return out

def fade(dist,inner,outer):
    v=np.clip((dist-inner)/(outer-inner),0,1)
    return v*v*(3-2*v)

def envelope(arr,step):
    # Separable lower cone envelope. A single pass in each axis enforces
    # a slope limit throughout the field, so adjoining roads agree at junctions.
    out=arr.copy()
    for axis in (out,out.T):
        for q in (axis,axis[::-1]):
            for j in range(1,len(q)):
                np.minimum(q[j],q[j-1]+step,out=q[j])
    return out

def grade(field,limit):
    step=limit*2/np.sqrt(2)
    return (envelope(field,step)-envelope(-field,step))/2

def dist(mask):
    return distance_transform_edt(~mask)*2

def relative_profile(x0, y0, n, field):
    return map_coordinates(field,[(np.arange(n)+y0-y[0])*.5,np.full(n,(x0-x[0])*.5)],order=1)

def zijing_grade(field,motor):
    """Fit one continuous longitudinal profile across both Zijing carriageways.

    The 30 m relative rise is the requested design constraint, not surveyed
    control. Preserve the gate datum, water levels and outlying neighbourhoods.
    """
    ix=slice(*np.searchsorted(x,[-184,974]))
    iy=slice(*np.searchsorted(y,[-878,16]))
    u,v=x[None,ix],y[iy,None]
    native=field[iy,ix]
    # Stations in local metres. PCHIP avoids overshoot on either descent.
    stations=[-148,-125,-90,-20,68,123,202,302,374,409,430,454,495,555,619,675,741,814,859,925]
    levels=[.13,.13,.62,3.03,6.94,9.31,14.33,22.26,28.32,30.29,30.78,30.44,28.94,24.63,18.78,13.50,7.27,2.52,1.92,1.94]
    line=PchipInterpolator(stations,levels)(np.clip(u,stations[0],stations[-1]))
    line=gaussian_filter1d(line,5,axis=1)
    center=np.interp(u,[-128,311,555,818],[-480.1,-483.92,-481,-480.48])
    along=fade(u,-126,-85)*(1-fade(u,819,894))
    d=np.abs(v-center)
    # Fade into the existing contours over a broad area. Leave room around
    # the two small ponds to the north and east of this road.
    bank=np.minimum(np.hypot(np.maximum(np.abs(u-341)-23,0),np.maximum(np.abs(v+189)-43,0)),
                    np.hypot(np.maximum(np.abs(u-856)-39,0),np.maximum(np.abs(v+423)-26,0)))
    weight=along*(1-fade(d,21,355))*fade(bank,3,185)
    grade=native+(line-native)*weight
    # Roads from the stadium, lake and gym meet the boulevard at grade.
    # Limit slopes away from the main axis before adding local terrain pads.
    pinned=along*(1-fade(d,14,42))
    grade+=(line-grade)*pinned
    for _ in range(3):
        grade=(envelope(grade,.149)-envelope(-grade,.149))*.5
        grade=gaussian_filter(grade,4)
        grade+=(line-grade)*pinned
    grade=native+(grade-native)*fade(u,-149,-91)*(1-fade(u,838,947))*fade(v,-868,-767)*(1-fade(v,-115,-20))*fade(bank,3,87)
    grade+=(line-grade)*pinned
    lanes=dist(motor)[iy,ix]
    ahead=gaussian_filter(grade,4.75)
    def level(l,b,r,t,z,band,margin=3):
        distance=np.hypot(np.maximum(np.maximum(l-u,u-r),0),np.maximum(np.maximum(b-v,v-t),0))
        blend=(1-fade(distance,0,band))*fade(lanes,margin,margin+7)
        grade[:]+=(z-grade)*blend
    # The three sports pads carry both the floor and the painted lines.
    level(544,-429,666,-271,16.16,67)
    level(568,-453,665,-418,16.16,20)
    level(506,-464,565,-433,20.16,13)
    level(601,-267,665,-232,16.16,40)
    # The swimming hall and competition arena share a raised promenade.
    # Do not tilt their facades or the mezzanine connecting the two halls.
    level(-75,-591,216,-497,7.04,29,1.5)
    level(221,-548,308,-501,17.36,14,1)
    level(627,-550,805,-495,9.34,22,1)
    level(748,-466,799,-394,4.58,14,1)
    # Re-establish both traffic lanes after fitting the adjacent forecourts.
    # A final short convolution only affects pad margins, never the crest.
    grade=gaussian_filter(grade,1.25)
    # Protect adjoining road junctions from the abrupt edges of the athletic
    # fields and the rear promenade while preserving the long climbing line.
    grade+=(ahead-grade)*(1-fade(lanes,1.5,7))
    grade+=(line-grade)*along*(1-fade(d,11,34))
    hall=(1-fade(np.abs(u-69),12,95))*fade(v,-740,-604)*(1-fade(v,-537,-498))
    grade+=(7.04-grade)*hall
    # The dual carriageway crosses a lower road. Keep its approaches in a
    # broad cutting, instead of abruptly dropping the ground at the rail.
    depth=np.interp(u,[311,335,360,383,405,432,455,479,505,531,555],
                     [0,1.86,4.2,6.23,7.65,8.31,7.92,6.56,4.34,1.94,0])
    depth=gaussian_filter1d(depth,4,axis=1)*fade(u,355,397)*(1-fade(u,468,515))
    grade-=depth*fade(d,8,20)*(1-fade(d,60,168))
    margins=np.minimum(np.minimum(u+176,968-u),np.minimum(v+867,11-v))
    grade=native+(grade-native)*fade(margins,30,80)
    front=field.copy()
    front[iy,ix]=grade
    return front

def make(r74=True):
    global x,y,old
    x,y,old=source()
    dem=sample_dem(x,y)
    model=read(DATA/'base.json')
    roads=read(ROOT/'web/src/network.json')['ways']
    motor=mask([LineString(r['xy']).buffer(max(3,r['width']/2)+1) for r in roads if not r.get('separate') and not r.get('walk')])
    water=mask([Polygon(r['xy'],r['holes']).buffer(4) for r in model['water']])
    campus=mask([Polygon(r['xy'],r['holes']).buffer(12) for r in model['boundary']])|motor
    # The original viewer shades all lakes at local Z -0.55. Keep those shores
    # level, avoiding a global change in water datum or distortion of piers.
    # Also protect the gate and arena, modelled as linked multipart assemblies.
    gate=mask([box(-167,-610,-102,-490)])
    admin=mask([box(-563,-302,-419,-160)])
    entry=gate|admin|mask([box(-158,-610,322,-498),box(-700,-515,-657,-464)])
    flat=water | entry
    # A 2m resampling is for smooth joins only. Actual DEM samples are about 30m apart.
    reference=relative_profile(-127.7,-540.1,1,dem)[0]
    broad=gaussian_filter(dem.astype(float)-reference,8)
    smoothed=gaussian_filter(old,8)
    # FABDEM is absolute, the viewer has a relative origin. Keep the long-wave
    # anchoring of the viewer away from the gate, especially in the eastern
    # quarter where the source renderer uses a single water and sky plane.
    radius=np.hypot(x[None,:]+127.7,y[:,None]+540.1)
    bias=gaussian_filter(broad-smoothed,48)
    broad-=bias*fade(radius,180,580)*(.58+.42*fade(x[None,:],400,830))
    # A second, smaller kernel limits contamination from nearby roof pixels.
    broad=broad*.82+gaussian_filter(broad,18)*.18
    if r74:
        broad=road_prior(broad,motor,radius)
    # Tie the regional DEM to the existing fixed shores and bridge datum.
    # Do not apply metre-to-metre changes present in the source collision grid.
    field=broad*(1-fade(dist(campus),0,42))+smoothed*fade(dist(campus),0,42)
    protected=mask([box(296,-499,568,-466)])
    flat|=protected
    field=np.maximum(field,-3.25)
    # Impose lower and upper envelopes from anchored pads before solving
    # the gradient limit. Smoothing after limiting preserves its slope bound.
    limit=.105
    room=np.maximum(0,dist(flat)-16)*limit/np.sqrt(2)
    field=np.clip(grade(np.clip(field,-room,room),limit),-room,room)
    field=gaussian_filter(field,5)
    hosts=[]
    if r74:
        field,hosts=fit_sites(model,field,flat)
    # Retain the two banks where the Qilin decks meet a river, in the
    # viewer's local water datum. DEM here is sampled relative to both banks.
    banks=mask([LineString(r['xy']).buffer(14) for r in roads if r['id'] in (896046315,694564812)])
    f=fade(dist(banks),0,95)
    field=gaussian_filter(field*f+(1-f)*gaussian_filter(old,4),1.5)
    # Preserve exact horizontal assembly pads beside the gym and southwest gate.
    # An unobtrusive 13cm deck offset belongs to the approach itself.
    for pad,h in ((gate,.13),(admin,.095)):
        w=fade(dist(pad),2,21)
        field=field*w+h*(1-w)
    # Bridges and tunnels use the original order of over/under surfaces.
    # The same XY displacement is used for both levels. No connection is added.
    # Taper only well beyond the school. Exterior vertices otherwise meet a
    # zero-displacement boundary exactly.
    margin=np.minimum(np.minimum(x-x[0],x[-1]-x)[None,:],np.minimum(y-y[0],y[-1]-y)[:,None])
    fadeout=fade(dist(campus),24,115)
    fadeout=np.maximum(fadeout,1-fade(margin,3,33))
    field=field*(1-fadeout)+old*fadeout
    # The elevated Zijing bridge is already modelled. Its level separation
    # from the lower road cannot be represented by one continuous DEM.
    # Sample along the deck axis first, then smooth only longitudinally,
    # never across the sharp discontinuity between deck and terrain below.
    span=mask([box(314,-488,553,-478)])
    center=-483.92+(x-311)*.0118
    deck=map_coordinates(old,[(center-y[0])/2,np.arange(len(x))],order=1)
    deck[(x<311)|(x>556)]=0
    deck=gaussian_filter1d(deck,3)
    # The yellow paint in area.bin.gz is a six-centimetre mesh above the
    # asphalt. Centre the travel surface between these layers, and compensate
    # for loss of a few cm at the crest under the convolution.
    deck+=fade(np.minimum(x-310,556-x),2,28)*(.029+.004*deck)
    across=np.abs(y[:,None]-center[None,:])
    end=1-fade(np.abs(x-433),95,119)
    weight=(1-fade(across,8,12+11*(1-end)[None,:]))*(1-fade(dist(span),6,28))
    field=field*(1-weight)+deck[None,:]*weight
    baseline=field
    field=zijing_grade(field,motor)
    rise=field-baseline
    # Re-anchor the existing host meshes, retaining the relative alignment
    # of entrances, original model walls and R74-J foundation courses.
    hosts=[(g,k,s+np.median(rise[mask([g])])) for g,k,s in hosts]
    # Per-footprint anchor shifts are for facades/roofs, not walking heights.
    # Keep rigid edges and prevent the same building's windows drifting by floor.
    delta=field-old
    anchor=delta.copy()
    pads=[]
    for r in model['buildings']:
        if r.get('omit_duplicate_of') or r['tags'].get('layer')=='-1': continue
        geom=Polygon(r['xy'],r['holes']).buffer(2.4)
        pads.append(geom)
    for g in pads:
        l,b,r,t=g.bounds
        ix=slice(*np.searchsorted(x,[l,r]))
        iy=slice(*np.searchsorted(y,[b,t]))
        cover=contains_xy(g,x[None,ix],y[iy,None])
        if cover.any():
            a=anchor[iy,ix]
            a[cover]=np.median(delta[iy,ix][cover])
    # Keep the original horizontal pose of major bespoke sites.
    boxes=[(-1240,29,-1137,81),(-1136,25,-1088,88),(-947,-69,-878,27),
           (-1031,-100,-959,1),(-725,-51,-642,10),(-711,-146,-645,-90),
           (-809,287,-754,341),(-584,-265,-410,-148),(-708,-505,-647,-463),
           (627,-610,806,-546)]
    for l,b,r,t in boxes:
        ix=slice(*np.searchsorted(x,[l,r]))
        iy=slice(*np.searchsorted(y,[b,t]))
        anchor[iy,ix]=np.median(delta[iy,ix])
    anchor=gaussian_filter(anchor,.6)
    # Tower, facade details and stair flights of each host must retain the
    # same translation, including the original geometry outside OSM walls.
    for shape,ident,shift in hosts:
        g=shape.buffer(7)
        if ident==TEACHING5:g=box(676,248,792,478)
        if ident==GREEN:g=box(-385,-162,-326,-90)
        if ident==205503559:g=g.union(box(-359,-91,-313,-57))
        if ident==205495147:g=g.union(box(736,-466,802,-393))
        if ident==LIBRARY:g=shape.buffer(6)
        l,b,r,t=g.bounds
        ix=slice(*np.searchsorted(x,[l,r+.01]))
        iy=slice(*np.searchsorted(y,[b,t+.01]))
        cover=contains_xy(g,x[None,ix],y[iy,None])
        anchor[iy,ix][cover]=shift
    # The public teaching centre's old R74-J plinth sits at +10.24, and
    # Zhiyuan's at +3.15631. These offsets are translations, not levels.
    for l,b,r,t,h in [(-76,-594,217,-494,7.04),(219,-552,310,-498,17.36),
                      (623,-556,809,-490,9.34-10.24),(746,-468,802,-392,4.58-3.15631)]:
        anchor[mask([box(l,b,r,t)])]=h
    # Minimise bytes with row deltas at 2mm resolution.
    header=struct.pack('<6H',len(x),len(y),-x[0],-y[0],0x8002,500)
    def pack(a):
        q=np.rint(a*500)
        assert np.max(np.abs(q))<32767
        return np.diff(q,axis=1,prepend=0).astype('<i2').tobytes()
    data=header+pack(field)+pack(anchor)+pack(rise)
    if r74:
        with np.load(HERE/'terrain-r74.npz') as sites:
            doors=sites['doors']
        profile=struct.pack('<I',len(doors))+doors.astype('<f8').tobytes()
        # Empty component and tree sections for the geometry pass. The tree
        # raycasts must use the same doorway contours as the final package.
        seed=data+struct.pack('<2I',0,8)*3+struct.pack('<I',4)+profile
        data+=subprocess.run(['node',str(HERE/'terrain-rigid.cjs')],input=seed,
                              stdout=subprocess.PIPE,check=True).stdout+profile
        data+=pack_supports(hosts,field)
    content=gzip.compress(data,compresslevel=7,mtime=0)
    if r74:
        (HERE/'terrain.gz').write_bytes(content)
    print('gzip:',len(content),'grid',old.shape)
    for arr in (old,dem,field):
        p=relative_profile(-127.7,-540.1,251,arr)
        print('gate road relative',np.round(p[[0,56,120,150,200,250]]-p[0],2))
        print('road gradients',np.percentile(np.hypot(*np.gradient(arr,2))[motor],[50,90,99,100]))
    print('water z',np.percentile(field[water],[0,5,95,100]))
    print('anchor diff',np.percentile(abs(delta-anchor)[campus],[50,90,99,100]))

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--import-grade',type=Path,help='R74-J terrain74/design.npz')
    parser.add_argument('--no-r74',action='store_true',help='print DEM-only comparison without changing terrain.gz')
    opts=parser.parse_args()
    if opts.import_grade:
        import_grade(opts.import_grade)
    make(not opts.no_r74)
