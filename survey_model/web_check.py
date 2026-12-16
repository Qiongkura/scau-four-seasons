# SPDX-License-Identifier: GPL-3.0-only
"""Run after opening Wushan-Web-HD.blend in background Blender."""
import bpy,json,sys
from pathlib import Path
import numpy as np
R=Path(__file__).resolve().parent
scene=bpy.context.scene
assert not bpy.data.libraries and not bpy.utils.blend_paths(absolute=True,packed=False)
assert scene.camera.name.startswith('06') and scene.camera.data.type=='PERSP'
assert abs(scene.camera.data.lens-26.28)<1e-4
assert {'color.webp','bump.webp','leaf.webp','flower.webp','day.webp'} <= {
    img.name for img in bpy.data.images if img.packed_file}
assert sum(o.name.startswith('门区 · ') for o in scene.objects)==260
files=list((R/'work/web').glob('*.bin'))
assert len(files)==10
total=0
error=0.
for file in files:
    raw=file.read_bytes()
    h=int.from_bytes(raw[:4],'little')+4
    data=np.frombuffer(raw,dtype='u1',offset=h).reshape(-1,14)
    start=0
    for i,cell in enumerate(json.loads(raw[4:h])):
        o=scene.objects[f'{file.stem} · {i:04}']
        m=o.data
        n=cell[0]
        assert len(m.polygons)*3==n==len(m.loops)
        smooth=np.empty(n//3,dtype=bool)
        m.polygons.foreach_get('use_smooth',smooth)
        assert not smooth.any(),m.name
        if file.stem in ('area','sites','details'):
            assert m.has_custom_normals,m.name
        vert=np.empty((len(m.vertices),3),dtype='f')
        loops=np.empty(n,dtype='i')
        m.vertices.foreach_get('co',vert.ravel())
        m.loops.foreach_get('vertex_index',loops)
        xyz=np.ascontiguousarray(data[start:start+n,:6]).view('<i2')
        delta=vert[loops]+np.array(o.location)-xyz*cell[5:8]-cell[2:5]
        error=max(error,float(np.abs(delta).max()))
        rgb=np.array(m.color_attributes['RGB'].data[0].color_srgb)[:3]*255.
        assert np.max(np.abs(rgb-data[start,6:9]))<.6
        total+=n//3
        start+=n
    assert start==len(data)
assert error<.001 and total==scene['网页静态三角面数']
print('STATIC PASS',total,'max coordinate difference (m)',error,flush=True)
if 'inspect' in sys.argv:
    print('SHADING PASS')
    sys.exit(0)
if 'gpu' in sys.argv:
    prefs=bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type='OPTIX'
    prefs.refresh_devices()
    for d in prefs.devices:d.use=d.type=='OPTIX'
    if any(d.use for d in prefs.devices):scene.cycles.device='GPU'
scene.render.use_persistent_data=True
for i,name in [(6,'web-close'),(1,'web-entry-hd'),(2,'web-gate-hd')]:
    if 'close' in sys.argv and i!=6:continue
    if 'draft' in sys.argv and i!=6:continue
    scene.camera=next(o for o in scene.objects if o.type=='CAMERA' and o.name.startswith('%02d'%i))
    scene.render.filepath=str(R/'output'/(name+'.png'))
    scene.cycles.samples=5 if 'draft' in sys.argv else 24 if i==6 else 12
    scene.render.resolution_percentage=66 if 'draft' in sys.argv else 100
    bpy.ops.render.render(write_still=True)
