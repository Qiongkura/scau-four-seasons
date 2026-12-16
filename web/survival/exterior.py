# SPDX-License-Identifier: GPL-3.0-only
"""Pack the foreground paifang and isolate its built-in distant counterpart.
Run after exterior-export.py and survey_model/unpack.cjs. Use --source for
the separate component-script comparison instead of the R60.1 extraction.
"""
import gzip, json, struct, sys
from pathlib import Path
import numpy as np

ROOT=Path(__file__).resolve().parent
WORK=ROOT/'exterior-work'
RAW=WORK/'source' if '--source' in sys.argv else WORK
ASSETS=ROOT.parent.parent/'survey_model/work/web'
ORIGIN=np.array([-134.44,-540.10,7.75])
UNIT=np.array([1/2048,1/4096,1/4096])
LAYERS={'built':('sites',[14]),'fine':('details',[38,41])}
record=np.dtype([('xyz','<i2',3),('rgb','u1',3),('tail','u1',5)])

def old(gardens,lights):
    # Keep road, planters and cycle barriers in their existing cells.
    # Select only paifang surfaces in each of the three intersecting cells.
    regions={}
    for target,(name,ids) in LAYERS.items():
        raw=(ASSETS/(name+'.bin')).read_bytes()
        h=4+int.from_bytes(raw[:4],'little')
        groups=json.loads(raw[4:h])
        out=[]
        for j in ids:
            g=groups[j]
            v=np.frombuffer(raw,record,count=g[0],offset=h+14*sum(c[0] for c in groups[:j]))
            pos=(v['xyz'].reshape(-1,3,3).mean(axis=1)*g[5:8]+g[2:5])
            take=(np.abs(pos[:,0]+134.44)<16.1)&(np.abs(pos[:,1]+540.1)<4.2)
            if target=='fine':
                # Exclude the surrounding fence, reflective strips and paving.
                color=v['rgb'][::3].astype('i4')@[65536,256,1]
                take &= (pos[:,2]>5)|np.isin(color,[0xb69d77,0xd4caaf])
                x,y,z=pos.T
                if gardens:
                    front=(np.abs(x+134.44)<11)&(y<-545.8)&(y>-558.1)
                    take |= front&np.isin(color,[0x838071,0x352922,0x31451d,0x92ab43,0x7e982b,
                            0xc23340,0xa02038,0xe56d79,0x999282,0xeccc39,0x212421])
                    north=(np.abs(x+134.23)<2.89)&(abs(y+522.22)<2.89)
                    take |= north&np.isin(color,[0xae3041,0xde6860,0xcc4355,0xe26b74,0x698c3a,
                            0x547032,0x7c9e3b,0x93ac4f,0x62873a,0x779943,0x567237,0x698b3d,0x3d3628,0xb4afa2,0x8f8c83])
                if lights:
                    mast=(np.abs(np.abs(x+134.44)-14.96)<3)&((abs(y+549.921)<.46)|(abs(y+526.21)<.46))
                    take |= mast&(np.isin(color,[0x262d2e,0xc5d5cd,0xe0e4df])|((z>4)&np.isin(color,[0x333931,0xc6bfb1])))
            else:
                take &= ~np.isin(v['rgb'][::3].astype('i4')@[65536,256,1],[0x6a655b,0xb4afa2])
            edges=np.where(np.diff(np.r_[False,take,False]))[0]
            out.append([j,g[0],edges.tolist()])
            print('Distant mesh',target,j,int(take.sum()))
        regions[target]=out
    return regions

def paint(mat,label):
    key=mat['name']
    base=np.maximum(0,np.asarray(mat['base']))
    rgb=np.clip(np.rint(255*np.where(base<.0031308,12.92*base,1.055*base**(1/2.4)-.055)),0,255).astype(int).tolist()
    if label.startswith(('红花','门内 · 时花')):return (*rgb,19)
    if label.startswith('弦月灯') and '灯盘' in key:return (*rgb,30)
    if label.startswith('翻沿花钵') and '腐殖土' not in key:return (*rgb,31)
    if label.startswith(('翻沿花钵','门内','圆形路障','反光带','弦月灯')):return (*rgb,18)
    if '题字' in label or '金漆' in key:return (*rgb,14)
    if '瓦' in key and '阴影' not in key:return (*rgb,13)
    if '石漆' in key or '白漆' in key:return (*rgb,16)
    if '浮雕' in key:return (*rgb,17)
    if '花岗石' in key or '带锈石' in key:return (*rgb,12)
    return (*rgb,18)

def planes(array):
    return np.ascontiguousarray(array).view('u1').reshape(len(array),-1).T.tobytes()

def zig_delta(array,typ):
    d=np.diff(array.astype('i4'),axis=0,prepend=np.zeros_like(array[:1],dtype='i4')).astype(typ)
    return (d<<1)^(d>>(8*d.itemsize-1))

def assemble():
    provenance=RAW/'input.json'
    reference=json.loads(provenance.read_text('utf8')) if provenance.exists() else {}
    if RAW==WORK and 'R60.1' not in reference.get('blend',''):
        raise ValueError('Use the original SCAU-Student-Day-R60.1.blend or run with --source.')
    rows=json.loads((RAW/'objects.json').read_text('utf8'))
    assert any('题字' in o['name'] for o in rows)
    assert len(rows)>=20
    total=lambda p:sum(o['name'].startswith(p) for o in rows)
    gardens=[total(p) for p in ['翻沿花钵','红花与灌木','门内','圆形路障','反光带']]==[18,18,2,6,6]
    lights=total('弦月灯')==4
    rows=[o for o in rows if o['name'].startswith('牌坊门｜') or
          (lights if o['name'].startswith('弦月灯') else gardens)]
    base=next(o['base'] for o in rows if '石柱与柱础' in o['name'])
    shift=np.array([0.,0.,.13-base['min'][2]])
    print('Plinth offset',shift)
    colors={}
    cells=[]
    streams=[]
    origins=[ORIGIN,ORIGIN+[0,-12,0],ORIGIN+[0,16,0]]
    for row in rows:
        name=row['name']
        section=row.get('fine',row['base'])
        with np.load(RAW/(section['key']+'.npz')) as q:
            xyz=q['xyz'].astype('f8')+shift
            if not name.startswith('牌坊门｜'):
                # The isolated source component builder starts on local z=0,
                # whereas its gate has already been translated onto the road.
                if RAW!=WORK:xyz[:,2]+=.08
            faces=q['faces'];normals=q['normal'];mat=q['material']
        values=[paint(m,name) for m in section['materials']]
        palette=np.array([colors.setdefault(c,len(colors)) for c in values],dtype='u1')
        index=palette[mat]
        tri=xyz[faces]
        pos=tri.mean(axis=1)
        if '题字' in name:
            # Prevent shallow lettering from intersecting the dressed front panel.
            dy=min(0.,-542.679-xyz[:,1].max())
            xyz[:,1]+=dy
            tri[:,:,1]+=dy
            print('Gold lettering depth adjustment',round(dy,5))
        if '梁与额枋' in name:
            # Include all the original triangulated faces of the panel. In the
            # old export an isolated light-coloured facet crossed two glyphs.
            front=(np.abs(pos[:,0]+134.44)<3.23)&(np.abs(pos[:,2]-9.60)<.56)
            front &= (np.abs(pos[:,1]+542.673)<.01)&(np.ptp(tri[:,:,1],axis=1)<.012)
            index[front]=colors.setdefault((121,108,86,15),len(colors))
            print('Panel faces',front.sum())
        slot=0 if name.startswith('牌坊门｜') else (1 if xyz[:,1].mean()<-540 else 2)
        point=np.rint((xyz-origins[slot])/(UNIT if not slot else UNIT*[1.0625,1,1]))
        if abs(point).max()>32767:raise ValueError((name,xyz.min(axis=0),xyz.max(axis=0)))
        # Partition by bay, side and height for camera frustum culling.
        bucket=np.clip(np.floor((pos[:,0]+150.44)/5.35).astype(int),0,5)
        bucket+=(pos[:,1]>-540.1)*6+(pos[:,2]>5)*12+(pos[:,2]>10.75)*12+slot*100
        for number in np.unique(bucket):
            mask=bucket==number
            cells.append((int(number),tri[mask].min(axis=(0,1)),tri[mask].max(axis=(0,1)),len(index[mask])))
            distinct,ids=np.unique(faces[mask].ravel(),return_inverse=True)
            streams.append((point[distinct],ids.reshape(-1,3),normals[mask],index[mask]))
    ordered=sorted(range(len(cells)),key=lambda i:cells[i][0])
    chunks=[];points=[];ids=[];normals=[];paints=[]
    count=0
    for i in ordered:
        key,lo,hi,n=cells[i]
        if not chunks or key!=chunks[-1][0]:chunks.append([key,lo,hi,n])
        else:
            chunk=chunks[-1]
            chunk[1]=np.minimum(lo,chunk[1]);chunk[2]=np.maximum(hi,chunk[2]);chunk[3]+=n
        p,f,nrm,ink=streams[i]
        points.append(p);ids.append(f+count);normals.append(nrm);paints.append(ink)
        count+=len(p)
    assert len(colors)<256
    meta=dict(version=1,source='component scripts' if RAW!=WORK else 'R60.1',
        reference=reference,parts=len(rows),palette=list(colors),
        groups=[[n*3,0,*origins[key//100].tolist(),*(UNIT if key<100 else UNIT*[1.0625,1,1]).tolist(),
                 *((lo+hi)*.5).tolist(),float(np.linalg.norm(hi-lo)/2+.01),1] for key,lo,hi,n in chunks],
        mask=old(gardens,lights),vertices=count)
    header=json.dumps(meta,separators=(',',':')).encode()
    output=ROOT/('exterior-source.gz' if RAW!=WORK else 'exterior.gz')
    tmp=output.with_suffix('.tmp')
    with tmp.open('wb') as raw,gzip.GzipFile(fileobj=raw,mode='wb',compresslevel=6,mtime=0,filename='') as stream:
        stream.write(struct.pack('<I',len(header)))
        stream.write(header)
        stream.write(planes(zig_delta(np.concatenate(points),'<i2')))
        stream.write(planes(zig_delta(np.concatenate(ids).reshape(-1),'<i4')))
        stream.write(planes(np.rint(np.clip(np.concatenate(normals),-1,1)*127).astype('i1').reshape(-1,3)))
        stream.write(np.concatenate(paints).tobytes())
    tmp.replace(output)
    print(output.name,output.stat().st_size,'bytes,',sum(g[0]//3 for g in meta['groups']),'triangles',count,'points')

if __name__=='__main__':assemble()
