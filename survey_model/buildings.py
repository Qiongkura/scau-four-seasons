# SPDX-License-Identifier: GPL-3.0-only
"""Export the landmark meshes from Wushan and run the original exploded-view demo."""
import math
import runpy
import sys
from pathlib import Path
from zipfile import ZipFile
import bpy
from mathutils import Vector, Matrix

root = Path(__file__).resolve().parent
source = str(root/'output/Wushan.blend')
out = root/'output/buildings'
out.mkdir(exist_ok=True)
sys.dont_write_bytecode = True
sys.path.insert(0, str(root.parent/'src/campus'))
from landmarks import landmarks

angles = {v[0]: v[4] for v in landmarks.SITES.values()}
with bpy.data.libraries.load(source, link=False) as (src, dst):
    dst.collections = [next(k for k in src.collections if k.startswith('05  '))]
group = dst.collections[0]
parts = {c.name: [o.name for o in c.all_objects if not o.name.startswith('门前标线与花钵')]
         for c in group.children}
parts['教四钟楼与圆厅'] = [o.name for o in group.objects]
assert len(parts) == 13

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0

files = {}
def save(title):
    scene = bpy.context.scene
    scene.name = title
    scene.unit_settings.system = 'METRIC'
    scene.render.filepath = '//' + title + '.png'
    scene['来源'] = 'KevinYoung-Kw/scau-four-seasons · 877cb39 · 参数化近似模型'
    path = out/(title+'.blend')
    files[path] = sum(o.type == 'MESH' for o in scene.objects)
    bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=True)

def bounds(points):
    return [Vector(fn(v[i] for v in points) for i in range(3)) for fn in (min,max)]

for label, names in parts.items():
    reset()
    title = '综合体育馆' if '综合体育馆' in label else label.split(' · ')[0]
    sc = bpy.context.scene
    coll = bpy.data.collections.new(label)
    sc.collection.children.link(coll)
    with bpy.data.libraries.load(source, link=False) as (src, dst):
        dst.objects = names[:]
    for obj in dst.objects:
        assert obj.type == 'MESH' and not obj.parent
        coll.objects.link(obj)
    # Remove the source-file hints Blender keeps on appended IDs.
    for block in list(bpy.data.meshes) + list(bpy.data.materials):
        if block.library_weak_reference:
            name = block.name
            block.name = 'source'
            local = block.copy()
            local.name = name
            block.user_remap(local)
    bpy.data.orphans_purge(do_recursive=True)
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(p) for o in coll.objects for p in o.bound_box]
    lo, hi = bounds(pts)
    origin = (hi + lo)*.5
    origin.z = lo.z
    sc['校园坐标原点偏移（米）'] = list(origin)
    for o in coll.objects:
        o.location -= origin
    facing = Matrix.Rotation(math.radians(angles.get(label,0)),3,'Z')
    direction = facing @ Vector((.36,-1,.47 if title!='茶山牌坊门' else .25))
    rot = (-direction).to_track_quat('-Z','Y')
    low, high = bounds([rot.inverted() @ (p-origin) for p in pts])
    center = rot @ ((low + high)*.5)
    scale = max(high.x-low.x, (high.y-low.y)*1.5)*1.13
    cam = bpy.data.objects.new('轴测', bpy.data.cameras.new('轴测'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.location = center + direction.normalized()*scale*2
    cam.rotation_euler = rot.to_euler()
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = scale
    cam.data.clip_end = 5000
    sun = bpy.data.objects.new('日光', bpy.data.lights.new('日光','SUN'))
    sc.collection.objects.link(sun)
    sun.data.energy, sun.data.angle, sun.data.color = 4.1,.15,(1,.9,.75)
    sun.rotation_euler = (facing @ Vector((.6,1,-1.35))).to_track_quat('-Z','Y').to_euler()
    sun.location = center + Vector((0,0,scale))
    sc.world = bpy.data.worlds.new('天空')
    sc.world.use_nodes = True
    bg = next(n for n in sc.world.node_tree.nodes if n.type=='BACKGROUND')
    bg.inputs[0].default_value = (.75,.84,1,1)
    bg.inputs[1].default_value = .82
    sc.render.engine = 'CYCLES'
    sc.cycles.samples, sc.cycles.use_denoising = 16, True
    sc.render.resolution_x, sc.render.resolution_y = 1800,1200
    sc.render.resolution_percentage = 100
    sc.view_settings.look = 'AgX - Medium High Contrast'
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            view = area.spaces.active
            view.shading.color_type = 'MATERIAL'
            view.overlay.show_overlays = False
            view.clip_end = 5000
            rv = view.region_3d
            rv.view_distance, rv.view_location, rv.view_rotation = scale, center, rot
            rv.view_perspective, rv.view_camera_zoom = 'CAMERA',8
    save(title)

reset()
empty = bpy.context.scene
sys.argv = ['blender','--','--explode']
runpy.run_path(str(root.parent/'src/campus/demo_five.py'),run_name='__main__')
bpy.data.scenes.remove(empty)
bpy.data.orphans_purge(do_recursive=True)
save('五号楼分层')

assert len(files)==14
for path,expected in files.items():
    bpy.ops.wm.open_mainfile(filepath=str(path))
    sc = bpy.context.scene
    assert len(bpy.data.scenes)==1 and sc.camera and not bpy.data.libraries
    assert not bpy.utils.blend_paths(absolute=True,packed=False)
    meshes = [o for o in sc.objects if o.type=='MESH']
    assert len(meshes)==expected>0 and all(len(o.data.polygons) for o in meshes)
    print('PASS', path.name,expected,flush=True)
with ZipFile(out.with_suffix('.zip'),'w') as archive:
    for path in files:
        archive.write(path,path.name)
    archive.write(root/'README.md','README.md')
with ZipFile(out.with_suffix('.zip')) as archive:
    assert archive.testzip() is None
print('ZIP PASS',len(files))
