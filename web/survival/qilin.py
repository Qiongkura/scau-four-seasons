# SPDX-License-Identifier: GPL-3.0-only
"""Restore hardware and anti-slip strips omitted by the web exporter."""
from pathlib import Path
import sys,struct,gzip,hashlib
import bpy as b
import numpy as np
base=Path(sys.argv[sys.argv.index('--')+1]).resolve()
assert base.stat().st_size==3231559227
with base.open('rb') as f:
    assert hashlib.file_digest(f,'sha256').hexdigest()=='bc9bc939e5b80fc29a1eb474077338528b49f9887e136f1e98f461f280026364'
b.ops.wm.read_factory_settings(use_empty=True)
with b.data.libraries.load(str(base),link=False) as (src,dst):
    dst.objects=[s for s in src.objects if s.startswith("教五56 · A座") and ("双斜柱" in s or "弧檐" in s)]
assert len(dst.objects)==2
for o in dst.objects:
    b.context.scene.collection.objects.link(o)
b.context.view_layer.update()
tints={'反光钢':[161,167,170],'阳极铝':[157,164,172],'灰缝':[120,131,139],'紧固件':[96,99,103],'防滑线':[121,125,128]}
pieces=[]
for o in dst.objects:
    m=o.data
    v=np.empty(3*len(m.vertices),np.float32)
    m.vertices.foreach_get('co',v)
    v=v.reshape(-1,3)@np.array(o.matrix_world)[:3,:3].T+np.array(o.matrix_world)[:3,3]
    assert 710<v[:,0].min()<713 and 260<v[:,1].min()<262
    m.calc_loop_triangles()
    t=np.empty(3*len(m.loop_triangles),np.int32)
    m.loop_triangles.foreach_get('vertices',t)
    t=t.reshape(-1,3)
    ma=np.array([q.material_index for q in m.loop_triangles])
    print(o.name, o.location[:],flush=True)
    for j,mat in enumerate(m.materials):
        name=mat.name.split(' · ')[-1]
        if name not in tints:continue
        pc=v[t[ma==j]]
        if not len(pc):continue
        print(name,len(pc),pc.min((0,1)).round(3),pc.max((0,1)).round(3),flush=True)
        q=np.rint((pc-[734,283,12])*1000)
        assert np.abs(q).max()<32767
        pieces.append(struct.pack('<I3Bx',len(pc),*tints[name])+q.astype('<i2').tobytes())
out=Path(__file__).with_name('qilin.gz')
out.write_bytes(gzip.compress(b''.join(pieces),compresslevel=9,mtime=0))
print(out.stat().st_size)
