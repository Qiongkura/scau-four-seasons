# SPDX-License-Identifier: GPL-3.0-only
"""Import the original static campus assets, retaining the local XY and Z of the viewer."""
import gzip, json, math, sys
from pathlib import Path
import bpy
import numpy as np
from mathutils import Vector

R = Path(__file__).resolve().parent
sys.path.insert(0,str(R))
from web_finish import surfaces,finish,plaque,road_overlay
W = R/'work/web'
A = R.parent/'web/assets'
OUT = R/'output'
OUT.mkdir(exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
s = bpy.context.scene
s.name = '华农五山 · 网页场景'
s.unit_settings.system = 'METRIC'
s['来源'] = 'KevinYoung-Kw/scau-four-seasons · 877cb39 · web/assets'
s['说明'] = '网页静态网格，沿用原坐标。打开文本编辑器查看 README。'
def group(label, hide=False):
    c = bpy.data.collections.new(label)
    s.collection.children.link(c)
    c.hide_render = c.hide_viewport = hide
    return c

def add(c, name, data):
    obj = bpy.data.objects.new(name,data)
    c.objects.link(obj)
    return obj

def paint(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    shader = next(n for n in t.nodes if n.type=='BSDF_PRINCIPLED')
    shader.inputs['Roughness'].default_value = .8
    vc = t.nodes.new('ShaderNodeVertexColor')
    vc.layer_name = 'RGB'
    vc.location = (-450,200)
    t.links.new(vc.outputs[0],shader.inputs[0])
    return m

base = paint('网页原色 · RGB')
atlas = surfaces(A,paint)
leaf = paint('树冠 · 叶片')
nt = leaf.node_tree
img = nt.nodes.new('ShaderNodeTexImage')
img.location = (-550,-100)
img.image = bpy.data.images.load(str(A/'leaf.webp'))
img.image.pack()
nt.links.new(img.outputs['Alpha'],next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED').inputs['Alpha'])
bloom = leaf.copy()
bloom.name = '春季 · 花枝'
flower = next(n for n in bloom.node_tree.nodes if n.type=='TEX_IMAGE')
flower.image = bpy.data.images.load(str(A/'flower.webp'))
flower.image.pack()
for mat in (leaf,bloom):
    tree = mat.node_tree
    bsdf = next(n for n in tree.nodes if n.type=='BSDF_PRINCIPLED')
    bsdf.inputs['Emission Strength'].default_value = .17
    tree.links.new(bsdf.inputs[0].links[0].from_socket,bsdf.inputs['Emission Color'])
water = bpy.data.materials.new('湖水')
water.use_nodes = True
bs = next(n for n in water.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
bs.inputs[0].default_value = (.035,.19,.195,1)
bs.inputs['Roughness'].default_value = .24

def mesh(name, points, indices, rgb, kind=None, uv=None):
    # Keep the colour on corners so vertices can be shared at material boundaries.
    m = bpy.data.meshes.new(name)
    n = len(indices)
    m.vertices.add(len(points))
    m.vertices.foreach_set('co',np.ascontiguousarray(points,dtype='f').ravel())
    m.loops.add(n)
    m.loops.foreach_set('vertex_index',np.ascontiguousarray(indices,dtype='i').ravel())
    m.polygons.add(n//3)
    m.polygons.foreach_set('loop_start',np.arange(0,n,3,dtype='i'))
    m.update(calc_edges=True)
    m.materials.append(base)
    color = m.color_attributes.new(name='RGB',type='BYTE_COLOR',domain='CORNER')
    rgba = np.ones((n,4),dtype='f')
    rgba[:,:3] = rgb/255.
    color.data.foreach_set('color_srgb',rgba.ravel())
    if kind is not None:
        tags = m.attributes.new('web_kind','INT','FACE')
        tags.data.foreach_set('value',np.ascontiguousarray(kind,dtype='i'))
    if uv is not None:
        m.materials.append(leaf)
        m.polygons.foreach_set('material_index',(uv[::3,0]>=0).astype('i'))
        layer = m.uv_layers.new(name='UV')
        layer.uv.foreach_set('vector',np.ascontiguousarray(uv,dtype='f').ravel())
    return m

layers = dict(area='地表与水面',sites='校园建筑',details='近景细节',walls='墙面',
              pond='池塘',shore='湖岸',life='校园生活',urban='周边建筑',
              urban_near='周边近景',streets='街道')
groups = {k:group(f'{i:02}  {v} · {k}') for i,(k,v) in enumerate(layers.items(),1)}
seasonal = group('11  夏冬季附加物 · 默认隐藏', True)
trees = group('12  原版植被 · forest')
nearby = group('13  门区近景树木 · shoots')
rig = group('99  相机与日光')
record = np.dtype([('xyz','<i2',3),('rgb','u1',3),('kind','u1'),('normal','i1',3),('pad','u1')])
total = 0
for key in layers:
    raw = (W/(key+'.bin')).read_bytes()
    header = int.from_bytes(raw[:4],'little')+4
    cells = json.loads(raw[4:header])
    rows = np.frombuffer(raw,record,offset=header)
    offset = 0
    for i,c in enumerate(cells):
        count,season = c[:2]
        r = rows[offset:offset+count]
        offset += count
        xyz = np.ascontiguousarray(r['xyz'])
        # Weld identical integer triples within this cell, never between cells.
        unique, idx = np.unique(xyz.view('V6').ravel(), return_inverse=True)
        pts = unique.view('<i2').reshape(-1,3)*np.array(c[5:8])+np.array(c[2:5])
        tri = idx.reshape(-1,3)
        # Keep collapsed faces in the source triangle count, with separate indices.
        bad = np.any(tri==np.roll(tri,1,axis=1),axis=1)
        if bad.any():
            extra = pts[tri[bad].ravel()]
            tri[bad] = np.arange(len(pts),len(pts)+len(extra)).reshape(-1,3)
            pts = np.concatenate((pts,extra))
        name = f'{key} · {i:04}'
        origin = np.array(c[2:5])
        m = mesh(name,pts-origin,tri.ravel(),r['rgb'],r['kind'][::3])
        finish(m,r,c,key,atlas,water)
        o = add(seasonal if season else groups[key],name,m)
        o.location = origin
        o['网页季节编号'] = season
        total += len(m.polygons)
    assert offset == len(rows)
    print('IMPORTED',key,len(rows)//3,flush=True)
plaque()
road_overlay()
s['网页静态三角面数'] = total
print('TOTAL',total,flush=True)

# Tree positions, sizes, type and orientation as decoded in web/src/gl.js.
plants = np.frombuffer(gzip.decompress((A/'forest.gz').read_bytes()),'u1').reshape(-1,12)
pos = np.ascontiguousarray(plants[:,:6]).view('<i2')/[10,10,100]
typ = plants[:,6]%16
r = plants[:,7]/255. + plants[:,11]/65400.
width = np.array([4.2,6.4,4.9,4.3,2.9,3,3.7,3.9,4.25])[typ]
height = np.array([10.5,12.8,9.5,8.6,15.4,13,8.5,8,11])[typ]
sizes = np.stack((width,width,height),axis=1)*plants[:,8:11]/110.
s['植被实例数'] = len(plants)
variant = plants[:,6]>>4
near = (np.linalg.norm(pos[:,:2]-[-134.44,-527],axis=1)<151)&(variant<4)
def canopy(t,u):
    a = ((u*65.34)%1)*.8
    color = np.array([52,82,63])+a[:,None]*np.array([83,72,17])
    color[t==1] *= [.82,.92,.93]
    color[t==4] *= [1.28,1.18,.8]
    for species,basecol,delta in [(3,[226,148,168],[23,59,42]),(6,[212,150,49],[39,63,79]),(7,[253,242,221],[0,0,0])]:
        mask=t==species
        color[mask]=np.array(basecol)+((u[mask]*735)%1)[:,None]*np.array(delta)
    return color

# Use the four original trunk and leaf meshes in the approach to the gate.
# Share geometry across equal variants and colour groups.
for k in range(4):
    model = np.fromfile(W/f'tree{5+k}',dtype='<f4').reshape(-1,10)
    wood = model[:,5]<0
    cache = {}
    for i in np.where(near&(variant==k))[0]:
        bucket = (typ[i],int((r[i]*65.34%1)*5))
        if bucket not in cache:
            color = canopy(typ[i:i+1],r[i:i+1])
            colors = color*(.91+.19*model[:,6:7])
            colors[wood] = [84,65,50]
            data = mesh(f'春树 · {k} · {bucket}',model[:,:3],np.arange(len(model)),
                        np.clip(colors,0,255),uv=model[:,3:5])
            if typ[i] in (3,6,7): data.materials[1] = bloom
            cache[bucket] = data
        o = add(nearby,f'门区 · {i:05}',cache[bucket])
        o.location = pos[i]
        o.scale = sizes[i]
        o.rotation_euler.z = r[i]*130.52
print('NEAR TREES',near.sum(),flush=True)
for q in [1,4]:
    model = np.fromfile(W/f'tree{q}',dtype='<f4').reshape(-1,10)
    wood = model[:,5]<0
    indices = np.arange(len(model))
    if q==4:
        # Reuse the detailed palm mesh across all palms.
        colors = np.where(wood[:,None],[89,68,46],np.array([92,117,49])*(.6+.48*model[:,6:7]))
        palm = mesh('棕榈 · LOD 4',model[:,:3],indices,colors)
        for i in np.where(typ==5)[0]:
            o = add(trees,f'棕榈 · {i:05}',palm)
            o.location = pos[i]
            o.scale = sizes[i]
            o.rotation_euler.z = r[i]*130.52
        continue
    ids = np.where((typ!=5)&~near)[0]
    for j in range(0,len(ids),350):
        select = ids[j:j+350]
        count = len(select)
        u = r[select]
        angle = u*130.52
        xy = np.stack((np.cos(angle),np.sin(angle)),axis=1)
        v = np.tile(model[:,:3],(count,1,1))
        v[:,:,:2] += v[:,:,2:3]**2*np.stack((.069*np.sin(43*u),.06*np.cos(24*u)),axis=1)[:,None,:]
        cedar = typ[select]==4
        v[cedar,:,:2] *= .57+.85*(1-v[cedar,:,2:3])
        v[cedar,:,2] = v[cedar,:,2]*1.16-.16
        v[cedar,:,2] = np.maximum(v[cedar,:,2],-.02)
        v *= sizes[select,None,:]
        x,y = v[:,:,0].copy(),v[:,:,1].copy()
        v[:,:,0] = x*xy[:,0:1]-y*xy[:,1:2]
        v[:,:,1] = y*xy[:,0:1]+x*xy[:,1:2]
        origin = pos[select].mean(axis=0)
        v += pos[select,None,:]-origin
        colors = canopy(typ[select],u)
        rgb = colors[:,None,:]*(.84+.31*model[None,:,6:7])
        rgb[:,wood,:] = [84,65,50]
        title = f'树群 · {j:05}'
        m = mesh(title,v.reshape(-1,3),np.arange(count*len(model)),rgb.reshape(-1,3),
                 uv=np.tile(model[:,3:5],(count,1)))
        o = add(trees,title,m)
        o.location = origin
print('TREES',len(plants),flush=True)

def camera(label,target,offset,width):
    cam = add(rig,label,bpy.data.cameras.new(label))
    cam.location = Vector(target)+Vector(offset)
    cam.rotation_euler = (-Vector(offset)).to_track_quat('-Z','Y').to_euler()
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = width
    cam.data.clip_end = 20000
    return cam
s.camera = camera('01 · 牌坊入口',(-134.44,-535,5),(14,-84,23),54)
camera('02 · 进门道路',(-133,-506,3),(38,-210,143),154)
camera('03 · 全校', (0,55,9),(780,-3100,4600),3560)
camera('04 · 正北俯视',(0,65,0),(0,0,5100),3420)
camera('05 · 五号楼',(-914,-20,15),(-128,-45,52),106)
eye = Vector((-142.44,-559.55,6.32))
a,b = .244,.064
direction = Vector((math.sin(a)*math.cos(b),math.cos(a)*math.cos(b),-math.sin(b)))
close = camera('06 · 牌坊正面透视',eye+direction*19,-direction*19,30)
close.data.type = 'PERSP'
close.data.lens = 26.28
s.camera = close
sun = add(rig,'日光',bpy.data.lights.new('日光','SUN'))
sun.data.energy,sun.data.angle,sun.data.color = 4.85,.011,(1,.89,.75)
# solarPosition(0,560) from the stock web viewer.
sun.rotation_euler = Vector((-.7503412078,.2617524134,-.6070203835)).to_track_quat('-Z','Y').to_euler()
s.world = bpy.data.worlds.new('天空')
s.world.use_nodes = True
bg = next(n for n in s.world.node_tree.nodes if n.type=='BACKGROUND')
bg.inputs[0].default_value = (.69,.82,1,1)
bg.inputs[1].default_value = .62
world = s.world.node_tree
env = world.nodes.new('ShaderNodeTexEnvironment')
env.image = bpy.data.images.load(str(A/'day.webp'))
env.image.pack()
env.location = (-820,-210)
light = world.nodes.new('ShaderNodeLightPath')
light.location = (-1050,270)
sky = world.nodes.new('ShaderNodeMixRGB')
sky.location = (-530,190)
sky.inputs[1].default_value = (.69,.82,1,1)
world.links.new(light.outputs['Is Camera Ray'],sky.inputs[0])
world.links.new(env.outputs[0],sky.inputs[2])
world.links.new(sky.outputs[0],bg.inputs[0])
s.render.engine = 'CYCLES'
s.cycles.samples = 48
s.cycles.use_denoising = True
s.cycles.max_bounces = 2
s.render.resolution_x,s.render.resolution_y,s.render.resolution_percentage = 2048,1178,100
s.render.filepath = '//web-close.png'
s.view_settings.look = 'AgX - Medium High Contrast'
for a in bpy.context.screen.areas:
    if a.type=='VIEW_3D':
        view = a.spaces.active
        view.shading.color_type = 'VERTEX'
        view.overlay.show_overlays = False
        view.clip_end = 20000
        rv = view.region_3d
        rv.view_location,rv.view_distance = eye+direction*19,19
        rv.view_rotation = s.camera.rotation_euler.to_quaternion()
        rv.view_perspective,rv.view_camera_zoom = 'CAMERA',8
text = bpy.data.texts.new('README')
text.write((R/'WEB.md').read_text('utf8')+'\n\n'+(R.parent/'web/README.md').read_text('utf8').split('## 资料与署名')[-1])
bpy.context.view_layer.update()
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'Wushan-Web-HD.blend'),compress=True)
