# SPDX-License-Identifier: GPL-3.0-only
"""Build an editable multi-scene Blender document. See rooms.md for usage.
Never opens the campus master; append only the two verified, separate interiors.
"""
import argparse
import json
from pathlib import Path
import re
import struct
import subprocess
import sys

import bpy
from mathutils import Vector
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from rooms_export import shop_shell, verified_path

NAMES = {
    'shell': '围护和入户门', 'windowWall': '侧窗和窗台', 'view': '窗外布景',
    'plant': '绿植', 'chair': '座椅', 'table': '桌子', 'openBook': '读物',
    'screen': '显示器', 'studyLamp': '台灯', 'library': '阅览区', 'stack': '书架',
    'lamp': '吊灯', 'meal': '餐盘', 'moon': '圆形隔断', 'dining': '供餐区',
    'medical': '护士站和吊楣', 'door': '木门', 'seat': '候诊椅', 'bedroom': '寝室',
    'sign': '标牌', 'vent': '风口', 'paddedChair': '软椅', 'pencil': '文具',
    'bottle': '水瓶', 'shadeStudy': '阅览工位', 'referenceLibrary': '阅览区',
    'diningRoom': '莘园档口', 'huashan': '华山室内', 'bed': '床桌组合',
    'hour': '时针', 'minute': '分针', 'shop': '商店补建', 'floor': '地坪', 'wardrobe':'衣柜',
}
FINISH = {0: '涂装', 1: '木饰面', 2: '金属', 4: '织物', 6: '反光饰面',
          12: '自发光', 13: '时针', 14: '分针', 20: '釉面砖'}
MATERIALS = {}


def geometry(node):
    payload = subprocess.check_output([node, str(HERE / 'rooms_mesh.js')])
    start = 4 + struct.unpack_from('<I', payload)[0]
    sites = json.loads(payload[4:start])
    for site in sites:
        if 'faces' in site:
            count = site.pop('faces')
            site['geometry'] = np.frombuffer(payload, '<f4', count*16, start).reshape(-1, 16)
            start += 64 * count
    assert len(payload) == start
    return {s['id']: s for s in sites}


def surface(color, kind=0):
    key = kind, color
    if key in MATERIALS:
        return MATERIALS[key]
    def linear(i):
        c = ((color >> i) & 255) / 255.
        return c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
    rgba = tuple(map(linear, (16, 8, 0))) + (1.,)
    mat = bpy.data.materials.new(f"室内 · {FINISH.get(kind,'表面')} · {color:06X}")
    mat.diffuse_color = rgba
    if not mat.node_tree:
        mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Base Color'].default_value = rgba
    bsdf.inputs['Roughness'].default_value = {1:.43, 2:.31, 4:.86, 6:.14}.get(kind,.62)
    if kind == 2:
        bsdf.inputs['Metallic'].default_value = .66
    elif kind == 12:
        bsdf.inputs['Emission Color'].default_value = rgba
        bsdf.inputs['Emission Strength'].default_value = 3.2
    elif kind == 20:
        # Use the same .75 m module as the web floor shader. Keep the pattern editable.
        coord = nt.nodes.new('ShaderNodeTexCoord')
        coord.location = -940,180
        brick = nt.nodes.new('ShaderNodeTexBrick')
        brick.location = -680,180
        brick.offset = 0.
        brick.inputs['Scale'].default_value = 1.
        brick.inputs['Brick Width'].default_value = .75
        brick.inputs['Row Height'].default_value = .75
        brick.inputs['Mortar Size'].default_value = .0022
        brick.inputs['Mortar Smooth'].default_value = .4
        for socket,factor in [('Color1',.97),('Color2',1.03),('Mortar',.49)]:
            brick.inputs[socket].default_value = tuple(c*factor for c in rgba[:3])+(1.,)
        bump = nt.nodes.new('ShaderNodeBump')
        bump.location = -408,0
        bump.invert = True
        bump.inputs['Strength'].default_value = .35
        bump.inputs['Distance'].default_value = .0018
        nt.links.new(coord.outputs['Object'],brick.inputs['Vector'])
        nt.links.new(brick.outputs['Color'],bsdf.inputs['Base Color'])
        nt.links.new(brick.outputs['Fac'],bump.inputs['Height'])
        nt.links.new(bump.outputs[0],bsdf.inputs['Normal'])
        bsdf.inputs['Roughness'].default_value = .255
    elif kind in (1,4):
        # The procedural rooms have no UVs. Object coordinates keep the grain in metres.
        def node(name,x,y):
            n = nt.nodes.new('ShaderNode'+name)
            n.location = x,y
            return n
        coord = node('TexCoord',-1090,200)
        scale = node('VectorMath',-880,200)
        scale.operation = 'MULTIPLY'
        scale.inputs[1].default_value = (.9,17.,21.) if kind == 1 else (10.,10.,10.)
        noise = node('TexNoise',-660,200)
        noise.inputs['Scale'].default_value = 4. if kind == 1 else 17.
        noise.inputs['Detail'].default_value = 3.
        mix = node('MixRGB',-425,300)
        mix.inputs[1].default_value = tuple(c*.68 for c in rgba[:3])+(1.,)
        mix.inputs[2].default_value = tuple(min(1.,c*1.22) for c in rgba[:3])+(1.,)
        bump = node('Bump',-425,10)
        bump.inputs['Strength'].default_value = .25
        bump.inputs['Distance'].default_value = .001
        for a,b in [(coord.outputs['Object'],scale.inputs[0]),
                    (scale.outputs[0],noise.inputs['Vector']),
                    (noise.outputs['Fac'],mix.inputs[0]),
                    (mix.outputs[0],bsdf.inputs['Base Color']),
                    (noise.outputs['Fac'],bump.inputs['Height']),
                    (bump.outputs[0],bsdf.inputs['Normal'])]:
            nt.links.new(a,b)
    MATERIALS[key] = mat
    return mat


def collection(scene, suffix):
    col = bpy.data.collections.new(f"{scene.name[:2]} · {suffix}")
    scene.collection.children.link(col)
    return col


def link(col, name, data, pos):
    ob = bpy.data.objects.new(name, data)
    ob.location = pos
    col.objects.link(ob)
    return ob


def put_mesh(col, label, rows, center=None):
    # Preserve quads. Weld only coincident corners in each editable assembly.
    points = rows[:,4:].reshape(-1,3)
    _,idx,inverse = np.unique(np.rint(points*1e6).astype(np.int32),axis=0,
                              return_index=True,return_inverse=True)
    vertices = points[idx]
    if center is None:
        center = (vertices.min(0)+vertices.max(0))/2
        center[2] = vertices[:,2].min()
    faces = [p[:n] for p,n in zip(inverse.reshape(-1,4).tolist(),rows[:,1].astype(int).tolist())]
    name = f'{col.name[:2]} · {NAMES.get(label,label)}'
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata((vertices-center).tolist(),[],faces)
    paints = rows[:,2:4].astype(np.int32)
    coords = points.reshape(-1,4,3)
    tiles = (abs(coords[:,:,2]).max(1)<.005)&(np.ptp(coords[:,:,:2],axis=1).min(1)>3.5)
    paints[tiles,1] = 20
    if label in ('chair','table','bed','stack','wardrobe','shadeStudy'):
        wood = paints[:,0]
        paints[((wood>>16)>(wood&255)*1.27)&(paints[:,1]==0),1] = 1
    colors,slots = np.unique(paints,axis=0,return_inverse=True)
    for color,kind in colors:
        mesh.materials.append(surface(int(color),int(kind)))
    mesh.polygons.foreach_set('material_index',slots.ravel().astype(np.int32))
    mesh.validate(verbose=False)
    mesh.update()
    return link(col,name,mesh,center)


def fixtures(scene, r):
    structure = collection(scene,'建筑与窗外布景')
    furniture = collection(scene,'室内陈设')
    geom = r['geometry']
    ids = geom[:,0].astype(np.int32)
    order = np.argsort(ids,kind='stable')
    for indices in np.split(order,np.flatnonzero(np.diff(ids[order]))+1):
        label = r['groups'][ids[indices[0]]]
        rows = geom[indices]
        xy = rows[:,4:].reshape(-1,4,3).mean(axis=1)[:,:2]
        if label == 'shell':
            put_mesh(structure,'floor',rows[:6])
            rows = rows[6:]
        elif label == 'windowWall':
            view = xy[:,1]>r['depth']+1.85 if r['windows']=='north' else xy[:,0]<-r['width']/2-1.
            put_mesh(structure,'view',rows[view])
            rows = rows[~view]
        elif label in ('bedroom','huashan'):
            origin,step = (1.309,2.128) if label=='huashan' else (1.714,2.065)
            bed = np.rint((xy[:,1]-origin)/step).astype(int)
            low = rows[:,4:].reshape(-1,4,3)[:,:,2].max(axis=1)<2.39
            beds = low & (abs(xy[:,0])>.48) & (bed>=0) & (bed<3)
            beds &= xy[:,1] < r['depth']-1.
            for i in range(3):
                for side in (-1,1):
                    mask = beds & (bed==i) & (side*xy[:,0]>0)
                    if mask.any():
                        wardrobe = i==2 and r['id'] not in ('north','south','hua')
                        put_mesh(furniture,'wardrobe' if wardrobe else 'bed',rows[mask])
            rows = rows[~beds]
        elif label == 'medical':
            for kind,hand,degrees in [(13,'hour',-55),(14,'minute',60)]:
                mask = rows[:,3]==kind
                if mask.any():
                    o = put_mesh(furniture,hand,rows[mask],[-2.53,11.758,2.196])
                    o.rotation_euler.y = np.deg2rad(degrees)
                    rows = rows[~mask]
        if len(rows):
            put_mesh(structure if label in ('shell','windowWall') else furniture,label,rows)


def signs(scene, labels, font):
    col = collection(scene,'文字标牌')
    for label in labels:
        text = label['text']
        name = f'{scene.name[:2]} · {text}'
        curve = bpy.data.curves.new(name,'FONT')
        curve.body = text
        curve.align_x = 'CENTER'
        curve.align_y = 'CENTER'
        curve.font = font
        curve.extrude = .0008
        width = sum(.54 if c.isascii() else 1. for c in text)
        # Packed Noto SC's em occupies about .35 Blender units at size 1.
        curve.size = min(label['width']/max(.5,width),label['height'])*2.62
        curve.materials.append(surface(int(label['color'][1:],16)))
        ob = link(col,name,curve,[label[c] for c in 'xyz'])
        ob.rotation_euler = Vector(label['normal']).to_track_quat('Z','Y').to_euler()


def cameras(scene, shots):
    col = collection(scene,'机位')
    for name,eye,aim,lens in shots:
        camera = bpy.data.cameras.new(name)
        camera.lens = lens
        camera.clip_start = .025
        ob = link(col,f'{scene.name[:2]} · {name}',camera,eye)
        ob.rotation_euler = (Vector(aim)-Vector(eye)).to_track_quat('-Z','Y').to_euler()
        yield ob


def shots(scene, items):
    for i,ob in enumerate(items,1):
        if i == 1:
            scene.camera = ob
        scene.timeline_markers.new(ob.name,frame=i).camera = ob
        scene.frame_end = i
    scene.frame_set(1)


def lighting(scene, r):
    col = collection(scene,'室内照明')
    width,depth,height = (r[k] for k in ('width','depth','height'))
    nx = max(1,round(width/4.9))
    ny = max(2,round(depth/4.5))
    for i in range(nx):
        for j in range(ny):
            name = f'{scene.name[:2]} · 柔光 {i+1}-{j+1}'
            lamp = bpy.data.lights.new(name,'AREA')
            lamp.shape = 'RECTANGLE'
            lamp.size = width/nx*.72
            lamp.size_y = depth/ny*.52
            lamp.energy = 2.5*width*depth/(nx*ny)
            lamp.color = (1.,.957,.901)
            link(col,name,lamp,(((i+.5)/nx-.5)*width,(j+.5)/ny*depth,height-.44))
    if r.get('windows') in ('north','west'):
        north = r['windows']=='north'
        name = f'{scene.name[:2]} · 窗光'
        light = bpy.data.lights.new(name,'AREA')
        light.shape = 'RECTANGLE'
        light.size = (width if north else depth)*.78
        light.size_y = height*.45
        light.energy = light.size*65
        light.color = (.79,.899,1.)
        obj = link(col,name,light,(0,depth-.17,1.8) if north else (-width*.5+.22,depth*.5,1.97))
        obj.rotation_euler = Vector((0,-1,-.25) if north else (1,0,-.28)).to_track_quat('-Z','Y').to_euler()
        sun = bpy.data.lights.new(f'{scene.name[:2]} · 窗外日光','SUN')
        sun.energy = 5.
        sun.angle = .16
        sky = link(col,sun.name,sun,(0,depth+2,7) if north else (-width*.55,depth*.5,7))
        sky.rotation_euler = Vector((.28,-.56,-1) if north else (.56,.28,-1)).to_track_quat('-Z','Y').to_euler()


def setup(scene, index, site):
    scene.name = f"{index:02d} · {site['name']}"
    scene['site_id'] = site['id']
    scene['source'] = {'lib-q':'R63-A702.blend','market':'R62-Market.blend + shop_shell'}.get(
        site['id'],'rooms.js + room-design.js')
    scene.unit_settings.system = 'METRIC'
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 32
    scene.cycles.use_denoising = True
    scene.cycles.max_bounces = 6
    scene.render.resolution_x,scene.render.resolution_y = 1600,960
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.view_settings.exposure = .55
    scene.render.fps = 1
    scene.world = bpy.data.worlds.new('日间 · '+scene.name[:2])
    scene.world.color = (.8,.86,.95)


def a702(scene, folder):
    path = verified_path(folder,'R63-A702.blend')
    with bpy.data.libraries.load(str(path),link=False) as (src,dst):
        dst.collections = [c for c in src.collections if c.startswith(('启林63B','润华 · 02 楼梯间'))]
        dst.fonts = [f for f in src.fonts if 'Noto' in f]
        dst.texts = list(src.texts)
        dst.worlds = [w for w in src.worlds if w=='润华 · 验证天光']
    for col in dst.collections:
        scene.collection.children.link(col)
    for text in dst.texts:
        text.use_fake_user = True
    scene.world = dst.worlds[0]
    scene.view_settings.exposure = .84
    scene.render.resolution_x,scene.render.resolution_y = 1776,1059
    shots(scene,[bpy.data.objects[n] for n in (
        '702 实拍 · 沿中央过道向南','702 实拍 · A-702 门外正视',
        '702 核查 · 从南端望回入口','702 核查 · 窗边横向看第九、十桌之间')])
    assert sum(bool(re.search(r' 座[1-4]$',o.name)) for o in scene.objects)==88
    font = dst.fonts[0]
    assert font.packed_file
    return font


class Shop:
    def __init__(self,scene):
        self.col = collection(scene,'补建围护及灯带')
        self.meta = {'labels':[]}

    def box(self,x,y,z,w,d,h,color,kind=0):
        vertices = [(x+w*i/2,y+d*j/2,z+k*h) for k in [0,1] for j in [-1,1] for i in [-1,1]]
        quads = [[0,2,3,1],[4,5,7,6],[0,1,5,4],[1,3,7,5],[3,2,6,7],[2,0,4,6]]
        faces = [[0,4,color,kind]+[c for i in quad for c in vertices[i]] for quad in quads]
        put_mesh(self.col,'shop',np.asarray(faces,np.float32))


def shop(scene,folder,font):
    path = verified_path(folder,'R62-Market.blend')
    with bpy.data.libraries.load(str(path),link=False) as (src,dst):
        dst.collections = ['S62 · 三角市 · 校园超市']
    scene.collection.children.link(dst.collections[0])
    assert len(dst.collections[0].all_objects) == 1388
    shell = Shop(scene)
    shop_shell(shell)
    signs(scene,shell.meta['labels'],font)
    lighting(scene,dict(width=14.28,depth=10.84,height=3.28))
    shots(scene,cameras(scene,[
        ('入口中轴',(0,.54,1.58),(0,7,1.36),18),
        ('零食货架',(-.22,4.33,1.46),(1.37,4.46,1.25),24),
        ('饮品柜',(1.88,8.34,1.51),(1.91,10,1.17),19),
        ('回望收银台',(-2.06,4.07,1.74),(-5.24,2.24,1.15),19.5),
    ]))


def generated(scene,site,font):
    fixtures(scene,site)
    signs(scene,site['labels'],font)
    lighting(scene,site)
    x,y,_ = site['spawn']
    a,b = site['use']
    dorm = site['type']=='dorm'
    detail = {'dorm':(-.39,2.71,1.39),'food':(.27,8.36,1.59),
              'medical':(-1.55,5.71,1.52),'library':(-.42,4.4,1.41)}[site['type']]
    aim = {'dorm':(1.39,3.96,1.15),'food':(2.14,11.71,1.51),
           'medical':(.33,8.87,1.52),'library':(-3.,6.26,1.15)}[site['type']]
    shots(scene,cameras(scene,[
        ('入口',(x,y,1.55),(x,site['depth'],1.05 if dorm else .91),18 if dorm else 19.5),
        ('室内细节',detail,aim,19 if dorm else 24),
        ('回看入口',(a*.3,b+.91 if dorm else b,1.58),(0,.7,1.07),17 if dorm else 19)
    ]))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--source',type=Path,required=True)
    parser.add_argument('--output',type=Path,default=HERE.parent/'dist'/'Wushan-interiors.blend')
    parser.add_argument('--node',default='node')
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    sites = geometry(args.node)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    order = ['lib-q','market','library','xin','hua','hospital']
    order.extend(k for k in sites if k not in order)
    first = bpy.context.scene
    for i,key in enumerate(order,1):
        scene = first if i==1 else bpy.data.scenes.new(key)
        site = sites[key]
        setup(scene,i,site)
        if key == 'lib-q':
            font = a702(scene,args.source)
        elif key == 'market':
            shop(scene,args.source,font)
        else:
            generated(scene,site,font)
        print(scene.name,'objects',len(scene.objects),'shots',len(scene.timeline_markers),flush=True)

    text = bpy.data.texts.new('00 · 五山室内工程说明.md')
    text.write((HERE/'rooms.md').read_text(encoding='utf-8'))
    text.use_fake_user = True
    bpy.context.window.scene = first
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            sp = area.spaces.active
            sp.clip_start = .018
            sp.clip_end = 3000
            sp.shading.type = 'SOLID'
            sp.shading.color_type = 'MATERIAL'
            sp.shading.show_cavity = True
            sp.overlay.show_overlays = False
            sp.camera = first.camera
            sp.region_3d.view_perspective = 'CAMERA'
            sp.region_3d.view_camera_zoom = 7
            sp.region_3d.view_location = (693.,310.,28.85)
            sp.region_3d.view_distance = 6.
    assert len(bpy.data.scenes)==len(sites)
    assert all(s.camera and len(s.timeline_markers)>=3 for s in bpy.data.scenes)
    args.output.parent.mkdir(exist_ok=True,parents=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(args.output.resolve()),compress=True)
    print('Output:',args.output,args.output.stat().st_size,'bytes',flush=True)


if __name__=='__main__':
    main()
