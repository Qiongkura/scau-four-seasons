# SPDX-License-Identifier: GPL-3.0-only
"""Build a compact, offline interior mesh bank from the two upstream Blender releases.
Run with Blender 5.x, see rooms.md. Only opens the named, hash-checked small scenes.
"""
import argparse
import gzip
import hashlib
import json
import math
from pathlib import Path
import re
import struct
import sys
import bpy
import numpy as np

HERE = Path(__file__).resolve().parent
SOURCES = {
    'R63-A702.blend': '3e50335c6797ac56d6c880832c8478bb96054ba7b31e5fd9fb52293f3d23aeb9',
    'R62-Market.blend': '6762242ea6ffa3ad405539db279af0e6bdbb0de6c138b065c62f8c5fcd137511',
}


def verified_path(folder, filename):
    path = (folder / filename).resolve()
    with path.open('rb') as stream:
        if hashlib.file_digest(stream, 'sha256').hexdigest() != SOURCES[filename]:
            raise ValueError(f'Unexpected upstream scene: {path}')
    return path


def load(folder, filename):
    path = verified_path(folder, filename)
    bpy.ops.wm.open_mainfile(filepath=str(path), load_ui=False, use_scripts=False)
    bpy.context.view_layer.update()


def material(m):
    """Viewport diffuse is linear RGB. Preserve the original palette for procedural paints."""
    name = m.name.rsplit(' · ', 1)[-1].rsplit('| ', 1)[-1]
    rgb = np.array(m.diffuse_color[:3])
    rgb = np.where(rgb <= .0031308, rgb * 12.92, 1.055 * np.maximum(rgb, 0.) ** (1/2.4) - .055)
    kind = 0
    if re.search('木|桌纹|桌侧|wood|cardboard', name):
        kind = 1
    if re.search('钢|拉丝|铝|管灰|铁|steel|alloy|chrome', name):
        kind = 2
    if re.search('帘|帆|背囊|粉布|暗袋', name):
        kind = 4
    if name == '通透':
        kind = 6
    if name == 'glass':
        kind = 8
    if name == '隔板':
        kind = 9
    if name == '灯管' or name in ('display', 'light', 'led'):
        kind = 12
    return [*np.rint(np.clip(rgb*255, 0, 255)).astype(int), kind]


def array(seq, name, width=3, dtype=np.float32):
    data = np.empty(len(seq)*width, dtype=dtype)
    seq.foreach_get(name, data)
    return data.reshape(-1, width) if width > 1 else data


def geometry(mesh):
    xyz = array(mesh.vertices, 'co')
    tri = array(mesh.loop_triangles, 'vertices', 3, np.int32)
    mid = array(mesh.loop_triangles, 'material_index', 1, np.int32)
    palette = np.array([material(m) if m else [128, 128, 128, 0] for m in mesh.materials], np.uint8)
    colors = palette[mid] if len(palette) else np.tile([128,128,128,0], (len(tri),1))
    return xyz, tri, colors


def stock_print(xyz,tri,colors,size):
    """Bake the aisle-facing colours of the model itself with an orthographic depth buffer.
    Tiny price tags and foil lettering in the release are triangle meshes, not textures.
    """
    lo = xyz.min(0)[[0,2]]
    delta = xyz.max(0)[[0,2]] - lo
    screen = (xyz[:,[0,2]]-lo)/delta*(size-5)+2
    # Batch by projected bounding box area. Only the frontmost fragment survives.
    front = xyz[tri,1].min(axis=1)<.136
    tri,colors = tri[front],colors[front]
    p=screen[tri].astype(np.float64)
    lower,upper=np.ceil(p.min(1)).astype(np.int32),np.floor(p.max(1)).astype(np.int32)
    w,h=(upper-lower+1).T
    num=w*h
    tex=np.zeros((size*size,4),np.uint8)
    depth=np.full(size*size,np.inf)
    limit=0
    for end in (4,16,64,256,1024,size*size):
        idx=np.flatnonzero((num>limit)&(num<=end))
        limit=end
        if not len(idx):
            continue
        n=num[idx]
        flat=np.repeat(idx,n)
        offset=np.arange(len(flat)) - np.repeat(np.cumsum(n)-n,n)
        x=lower[flat,0]+offset%w[flat]
        y=lower[flat,1]+offset//w[flat]
        a,b,c=p[flat,0],p[flat,1],p[flat,2]
        dx,dy=x-a[:,0],y-a[:,1]
        bx,by=(b-a).T
        cx,cy=(c-a).T
        den=bx*cy-by*cx
        den[abs(den)<1e-10]=np.nan
        u=(dx*cy-dy*cx)/den
        v=(dy*bx-dx*by)/den
        valid=(u>=-1e-6)&(v>=-1e-6)&(u+v<=1.000001)
        i=flat[valid]
        px=(y*size+x)[valid]
        u,v=u[valid],v[valid]
        d=xyz[tri[i],1]
        z=d[:,0]*(1-u-v)+d[:,1]*u+d[:,2]*v
        np.minimum.at(depth,px,z)
        front=z<=depth[px]
        tex[px[front],:3]=colors[i[front],:3]
        tex[px[front],3]=255
    return tex.reshape(size,size,4),lo,delta


def reduce_stock(xyz, tri, colors):
    """Collapse tiny back-row details. Keep closer samples at the aisle-facing (-Y) edge."""
    q = xyz - xyz.min(0)
    # The original models all carry a rigid paper ticket below their stock.
    ticket=xyz[tri,1].max(axis=1)<-.006
    bounds=xyz[tri[ticket]].reshape(-1,3)
    tri,colors=tri[~ticket],colors[~ticket]
    step = np.where(q[:, 1:2] < .09, .018, .052)
    ijk = np.rint(q/step).astype(np.int32)
    cells = ijk[:, 0] + (ijk[:, 1] << 8) + (ijk[:, 2] << 16) + ((step[:,0] > .02).astype(np.int32) << 24)
    _, remap = np.unique(cells, return_inverse=True)
    remap = remap.ravel()
    xyz = np.column_stack([np.bincount(remap, weights=v) for v in xyz.T]) / np.bincount(remap)[:,None]
    tri = remap[tri]
    keep = (tri[:, 0] != tri[:, 1]) & (tri[:, 0] != tri[:, 2]) & (tri[:, 2] != tri[:, 1])
    tri, colors = tri[keep], colors[keep]
    _, unique = np.unique(np.sort(tri, axis=1) @ np.array([1, 1<<20, 1<<40],np.int64), return_index=True)
    tri,colors=tri[unique],colors[unique]
    if len(bounds):
        x,y,z=bounds.min(0)
        X,_,Z=bounds.max(0)
        n=len(xyz)
        xyz=np.vstack((xyz,[(x,y,z),(X,y,z),(X,y,Z),(x,y,Z)]))
        tri=np.vstack((tri,[[n,n+1,n+2],[n,n+2,n+3]]))
        colors=np.vstack((colors,np.tile([240,234,216,0],(2,1))))
    return xyz,tri,colors


class Room:
    # Each packed vertex consists of 3 signed submillimetre coordinates,
    # 4 one-byte material channels and 3 signed normal components, aligned to 2.
    def __init__(self, **meta):
        self.meta = dict(labels=[], blocks=[], **meta)
        self.blocks = self.meta['blocks']
        self.verts = []
        self.indices = []
        self.translucent = []
        self.regions = {}
        self.n = 0
        self.original = 0
        self.total = 0
        self.atlas = None
        self.scale=np.array([2800.,2000.,6000.]) if meta['id']=='a702' else np.array([4000.]*3)
        self.offset=np.array([0.,meta['depth']*.5,0.])
        self.stride=14 if meta['id']=='a702' else 18

    def add(self, positions, triangles, colors, vertex_normals=None, smooth=None, uv=None):
        pos = np.rint((positions-self.offset)*self.scale)
        if np.any(abs(pos)>32767) and np.any(abs(pos[triangles])>32767):
            raise ValueError('Coordinates exceed signed 16-bit range')
        a, b, c = (pos[triangles[:, i]]/self.scale for i in range(3))
        normal = np.cross(b-a, c-a)
        lengths = np.linalg.norm(normal, axis=1)
        keep = lengths > 1.e-11
        if not keep.any():
            return
        normal = normal[keep]/lengths[keep,None]
        faces = triangles[keep]
        buf = np.zeros((len(faces),3,self.stride),np.uint8)
        buf[:,:,:6] = pos[faces].astype('<i2').view(np.uint8).reshape(-1,3,6)
        colors=colors[keep]
        buf[:,:,6:10] = colors[:,None,:]
        buf[:,:,10:13] = np.rint(normal[:,None,:]*127).astype(np.int8).view(np.uint8)
        if smooth is not None and smooth.any():
            sm = smooth[keep]
            vn = vertex_normals[faces[sm]]
            buf[sm,:,10:13] = np.rint(vn*127).astype(np.int8).view(np.uint8)
        if uv is not None:
            facing=uv[:,-1][faces].mean(axis=1)<.116
            pixel=np.rint(np.clip(uv[faces[facing],:2],0,1)*65535).astype('<u2')
            buf[facing,:,14:18]=pixel.view(np.uint8).reshape(-1,3,4)
            # Share normals on foil and moulded packets without flattening hard edges.
            avg=np.stack([np.bincount(faces.ravel(),weights=axis.repeat(3),
                                      minlength=len(positions)) for axis in normal.T],axis=1)
            avg/=np.maximum(1.e-9,np.linalg.norm(avg,axis=1)[:,None])
            corners=avg[faces]
            mask=(corners*normal[:,None,:]).sum(2)>.38
            buf[:,:,10:13][mask]=np.rint(corners[mask]*127).astype(np.int8).view(np.uint8)
            # Printed surfaces carry their albedo on the atlas. Avoid vertex splits
            # where fine lettering in the high-resolution source changes material.
            buf[facing,:,6:10]=np.array([145,142,137,0],np.uint8)
        unique, idx, inverse = np.unique(buf.view('V'+str(self.stride)).ravel(), return_index=True, return_inverse=True)
        order=np.argsort(idx)
        remap=np.empty(len(order),np.uint32)
        remap[order]=np.arange(len(order),dtype=np.uint32)+self.n
        self.verts.append(buf.reshape(-1,self.stride)[idx[order]])
        indices=remap[inverse.ravel()].reshape(-1,3)
        special=(colors[:,3]==8)|(colors[:,3]==9)
        if np.any(special):
            self.translucent.append(indices[special].ravel())
        lo,hi=positions.min(0),positions.max(0)
        area=tuple(np.floor((lo[:2]+hi[:2])/5).astype(int)) if max(hi-lo)<3.5 else None
        group=self.regions.setdefault(area, [lo,hi,[]])
        group[0]=np.minimum(group[0],lo)
        group[1]=np.maximum(group[1],hi)
        group[2].append(indices[~special].ravel())
        self.n += len(unique)

    def box(self, x, y, z, w, d, h, color, kind=0):
        p = np.array([[x+i*w/2,y+j*d/2,z+k*h] for k in [0,1] for j in [-1,1] for i in [-1,1]])
        corners = [[0,2,3,1],[4,5,7,6],[0,1,5,4],[1,3,7,5],[3,2,6,7],[2,0,4,6]]
        tri = np.array(corners)[:,[0,1,2,0,2,3]].reshape(-1,3)
        ink = [color>>16, (color>>8)&255, color&255, kind]
        self.add(p,tri,np.tile(ink,(12,1)))

    def emit(self, data):
        v = np.concatenate(self.verts)
        blocks=[]
        for lo,hi,parts in self.regions.values():
            idx=np.concatenate(parts)
            if not len(idx):
                continue
            self.indices.append(idx)
            blocks.append([len(idx),*((lo+hi)*.5).round(3),round(np.linalg.norm(hi-lo)*.5+.004,3)])
        i=np.concatenate(self.indices+self.translucent)
        self.meta.update(draws=blocks,glass=sum(map(len,self.translucent)),delta=True)
        self.meta.update(vertices=len(v),indices=len(i),originals=self.original,objects=self.total,
                         units=(1./self.scale).tolist(),offset=self.offset.tolist(),stride=self.stride)
        print(self.meta['source'],self.total,'meshes,',self.original,'triangles to',len(i)//3,
              'triangles,',len(v),'vertices',flush=True)
        # Align the index buffer and isolate byte planes for gzip.
        data.extend(v.T.tobytes())
        step=np.diff(i.astype('<i4'),prepend=np.int32(0))
        zigzag=(step<<1)^(step>>31)
        data.extend(zigzag.astype('<u4').view(np.uint8).reshape(-1,4).T.tobytes())
        if self.atlas is not None:
            self.meta['atlasSize']=self.atlas.shape[0]
            data.extend(self.atlas.tobytes())
        return self.meta


def transform(xyz):
    # The longitudinal wall has a slight rotation in the Blender scene.
    x = 693.04 - xyz[:,0]
    y = 320.32 - xyz[:,1]
    a = .01192
    return np.column_stack([1.55+x*np.cos(a)+y*np.sin(a)-.041,
                            y*np.cos(a)-x*np.sin(a),xyz[:,2]-27.298807])


def reading_room():
    r = Room(id='a702', type='library', source='R63-A702.blend', width=11.65,depth=29.05,
             height=3.322,windows='east',sheen=.215,spawn=[1.55,3.44,0],
             use=[1.52,7.18],exit=[-3.33,4.56],seats=88)
    # The final threshold opens into the actual 7th-floor landing, not room A704.
    def select(o):
        return (o.type in ('MESH','FONT') and not o.hide_render and
                (o.name.startswith(('启林63B','润华 · 7','润华 · 楼梯间')) or
                 o.name.startswith('润华 · 6 ·') and '半层灯' not in o.name))
    objects = list(filter(select, bpy.context.scene.objects))
    assert sum(bool(re.search(r' 座[1-4]$',o.name)) for o in objects)==88
    for o in objects:
        if o.type!='MESH':
            continue
        r.original += len(o.data.loop_triangles)
        if len(o.data.vertices)>5000 and ' 座' in o.name:
            mod = o.modifiers.new('Web seat','DECIMATE')
            mod.ratio = .24
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    for o in objects:
        baked = o.type=='FONT' or any(mod.type=='DECIMATE' for mod in o.modifiers)
        m = o.evaluated_get(deps).to_mesh() if baked else o.data
        mat = np.array(o.matrix_world)
        xyz,tri,colors = geometry(m)
        local = transform(xyz @ mat[:3,:3].T + mat[:3,3])
        lo,hi = local.min(0),local.max(0)
        if re.search(' 四位桌| 座[1-4]$|立柜空调|木门扇',o.name):
            r.blocks.append([*lo[:2].round(3),*hi[:2].round(3)])
        if re.search('墙面回折|近墙垛|东墙及',o.name):
            for chunk in local.reshape(-1,8,3):
                a,b=chunk.min(0),chunk.max(0)
                if a[2]<1.78 and b[2]>.22:
                    r.blocks.append([*a[:2].round(3),*b[:2].round(3)])
        if o.name.startswith('润华'):
            keep=local[tri,2].max(1)>-.88
            tri,colors=tri[keep],colors[keep]
            # The original staircase shaft continues six storeys below this room.
            local[:,2]=np.maximum(local[:,2],-1.2)
        smooth=array(m.loop_triangles,'use_smooth',1,np.bool_) if not o.name.startswith('润华') else None
        vn=None
        if smooth is not None and smooth.any():
            a = .01192
            ro = np.array([[-np.cos(a),-np.sin(a),0],[np.sin(a),-np.cos(a),0],[0,0,1.]])
            vn = array(m.vertices,'normal') @ np.linalg.inv(ro @ mat[:3,:3])
            vn /= np.maximum(1e-10,np.linalg.norm(vn,axis=1)[:,None])
            smooth &= (np.linalg.norm(vn,axis=1)[tri]>.8).all(axis=1)
        r.add(local,tri,colors,vn,smooth)
        r.total+=1
        if baked:
            o.evaluated_get(deps).to_mesh_clear()
    return r


def supermarket():
    r = Room(id='market', type='food', source='R62-Market.blend', width=14.28,
             depth=10.84,height=3.28,windows='south',sheen=.13,spawn=[0,1.3,0],use=[0,9.18],exit=[0,.47])
    root=bpy.data.collections['S62 · 三角市 · 校园超市']
    r.meta.update(skus=root['sku_count'], routes=json.loads(root['routes']))
    tile=128
    side=math.ceil(math.sqrt(len(set(o.data for o in bpy.context.scene.objects if '货号' in o))))
    r.atlas=np.zeros((tile*side,tile*side,4),np.uint8)
    sheet=0
    stock = {}
    for o in bpy.context.scene.objects:
        if o.type!='MESH' or o.hide_render:
            continue
        m=o.data
        r.total+=1
        r.original+=len(m.loop_triangles)
        if m.name not in stock:
            geo = geometry(m)
            uv=None
            if '货号' in o:
                image,lo,delta=stock_print(*geo,tile)
                u,v=tile*(sheet%side),tile*(sheet//side)
                sheet+=1
                r.atlas[v:v+tile,u:u+tile]=image
                geo=reduce_stock(*geo)
                projected=(geo[0][:,[0,2]]-lo)/delta*(tile-5)+2.5
                uv=np.column_stack([(projected+[u,v])/(side*tile),geo[0][:,1]])
            stock[m.name]=(*geo,uv)
        xyz,tri,colors,uv=stock[m.name]
        mat=np.array(o.matrix_world)
        xyz=xyz@mat[:3,:3].T+mat[:3,3]
        r.add(xyz,tri,colors,uv=uv)
    # Occupied aisles from the actual rack bounds. Preserve the register passage.
    r.blocks.extend([[-4.95,5.32,-4.01,8],[-1.95,2.53,-1.01,8],[1.01,2.53,1.95,8],
                     [4.01,3.46,4.95,8],[-7.01,4.08,-6.52,8.72],[6.52,1.32,7.01,8.75],
                     [-6.51,10.22,-.93,10.71],[-.93,9.87,.93,10.69],[.93,9.82,6.51,10.69],
                     [-7.03,.91,-4.03,3.54],[2.93,.62,5.41,1.26]])
    shop_shell(r)
    return r


def shop_shell(r):
    # S62.3 is the fixture kit. Complete the shop envelope around its local origin.
    accent,white,frame=0xb96425,0xe8e6dd,0x303732
    r.box(0,5.42,-.09,14.28,10.84,.09,0xc2bdad)
    r.box(0,5.42,3.28,14.28,10.84,.1,0xe6e4dc)
    for s in [-1,1]:
        r.box(s*7.20,5.42,0,.12,10.84,3.28,white)
    r.box(0,10.90,0,14.28,.12,3.28,white)
    r.box(0,-.055,0,14.28,.08,2.51,0x9fb9bd,6)
    r.box(0,-.055,2.49,14.28,.08,.79,white)
    r.box(0,.012,2.385,14.28,.087,.117,frame,2)
    r.box(0,.012,.016,14.28,.087,.116,frame,2)
    for i in range(-6,7):
        r.box(i*1.17,.014,0,.067,.09,2.43,frame,2)
    for s in [-1,1]:
        r.box(.14*s,.103,.81,.038,.04,.71,0x999d99,2)
        for y in [.86,2.66,4.46,6.26,8.06,9.87]:
            for x in [1.46,4.51]:
                r.box(s*x,y,3.177,2.39,.249,.104,0x838b8c,2)
                r.box(s*x,y,3.164,2.30,.206,.019,0xfffaed,12)
    def sign(text,x,y,z,w,h,side=-1):
        r.box(x,y,z-h*.5,w,.045,h,accent)
        r.meta['labels'].append(dict(text=text,x=x,y=y+.031*side,z=z,width=w*.89,
                                      height=h*.83,color='#fffaf1',normal=[0,side,0]))
    sign('出口 EXIT',0,.061,2.774,1.19,.285,1)
    # Keep the author's own hanging signs, price tags and section headers.


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--source',type=Path,required=True)
    parser.add_argument('--output',type=Path,default=HERE/'rooms.gz')
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    data=bytearray()
    meta=[]
    for filename,builder in [('R63-A702.blend',reading_room),('R62-Market.blend',supermarket)]:
        load(args.source,filename)
        meta.append(builder().emit(data))
    header=json.dumps(dict(version=2,rooms=meta),separators=(',',':'),ensure_ascii=False).encode('utf8')
    with gzip.GzipFile(filename='',fileobj=args.output.open('wb'),mode='wb',mtime=0,compresslevel=6) as z:
        z.write(struct.pack('<I',len(header)))
        z.write(header)
        z.write(data)
    print(args.output, args.output.stat().st_size, flush=True)


if __name__=='__main__':
    main()

