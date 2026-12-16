# SPDX-License-Identifier: GPL-3.0-only
import bpy,sys
from pathlib import Path
import numpy as np
out=Path(bpy.data.filepath).parent
s=bpy.context.scene
assert len(s.objects)>=990 and 'README' in bpy.data.texts
sample=next(o for o in s.objects if '原始数据面' in o.name)
raw=np.load(out.parent/'data'/'ground.npy')
assert np.array_equal(raw.ravel(),np.array([p.co.z for p in sample.data.vertices],dtype='f'))
print('RAW HEIGHT PASS',len(sample.data.vertices),flush=True)
for obj in s.objects:
 if obj.type=='MESH':
  assert all(np.isfinite(v) for p in obj.bound_box for v in p)
assert not bpy.utils.blend_paths(absolute=True,packed=False),bpy.utils.blend_paths(absolute=True,packed=False)
print('Checked bounds, no external dependencies',flush=True)
if '--' in sys.argv and 'gpu' in sys.argv:
 prefs=bpy.context.preferences.addons['cycles'].preferences
 prefs.compute_device_type='OPTIX';prefs.refresh_devices()
 for d in prefs.devices:d.use=(d.type=='OPTIX')
 if any(d.use for d in prefs.devices):s.cycles.device='GPU'
s.render.use_persistent_data=True
for i,name in enumerate(['overview','gate','heritage','admin','plan','arch'],1):
 if '--' in sys.argv and name not in sys.argv:continue
 s.camera=next(o for o in s.objects if o.type=='CAMERA' and o.name.startswith('%02d'%i))
 s.render.filepath=str(out/(name+'.png'))
 s.render.resolution_percentage=60 if 'draft' in sys.argv else 100
 s.cycles.samples=3 if 'draft' in sys.argv else 10
 bpy.ops.render.render(write_still=True)
