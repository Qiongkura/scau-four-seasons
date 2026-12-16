# SPDX-License-Identifier: GPL-3.0-only
"""Read-only gate extract in Blender. Run after the R60.1 inventory on the same file.
Write arrays only. No edits to the original objects, meshes or materials, no save.
"""
from pathlib import Path
import json, os
import bpy
import numpy as np

ROOT=Path(__file__).resolve().parent
OUT=Path(os.environ.get('SCAU_GATE_RAW',str(ROOT/'exterior-work')))
OUT.mkdir(parents=True,exist_ok=True)

def attr(group,key,n,dtype):
    a=np.empty(n*len(group),dtype)
    group.foreach_get(key,a)
    return a.reshape(-1,n) if n>1 else a

def palette(mesh):
    rows=[]
    for m in mesh.materials:
        if m is None:
            rows.append(dict(name='',base=[.55,.49,.40],rough=.64,metal=0))
            continue
        color=list(m.diffuse_color)[:3]
        row=dict(name=m.name,base=color,rough=m.roughness,metal=m.metallic)
        if m.node_tree:
            bs=next((n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
            if bs:
                for slot,key in [('Base Color','base'),('Roughness','rough'),('Metallic','metal')]:
                    socket=bs.inputs.get(slot)
                    if socket is None or socket.is_linked:continue
                    row[key]=list(socket.default_value)[:3] if slot=='Base Color' else float(socket.default_value)
        rows.append(row)
    return rows

def export_mesh(o,mesh,key):
    mesh.calc_loop_triangles()
    tri=mesh.loop_triangles
    coords=attr(mesh.vertices,'co',3,np.float32)
    faces=attr(tri,'vertices',3,np.int32)
    loops=attr(tri,'loops',3,np.int32)
    normal=attr(mesh.corner_normals,'vector',3,np.float32)[loops]
    material=attr(tri,'material_index',1,np.int32)
    transform=np.array(o.matrix_world)
    xyz=coords@transform[:3,:3].T+transform[:3,3]
    normal=normal@np.linalg.inv(transform[:3,:3])
    normal/=np.maximum(np.linalg.norm(normal,axis=2,keepdims=True),1e-8)
    if np.linalg.det(transform[:3,:3])<0:
        faces=faces[:,::-1]
        normal=normal[:,::-1]
    np.savez(OUT/(key+'.npz'),xyz=xyz.astype('f4'),faces=faces.astype('i4'),
        normal=normal.astype('f4'),material=material.astype('i2'))
    return dict(key=key,count=len(faces),min=xyz.min(axis=0).round(5).tolist(),
        max=xyz.max(axis=0).round(5).tolist(),materials=palette(mesh))

def in_gate(o):
    family=('牌坊门｜','翻沿花钵','红花与灌木','门内 · 低矮花台','门内 · 时花',
            '圆形路障','反光带 · 黄黑斜纹','弦月灯 · 正向车道')
    if o.type!='MESH' or not o.name.startswith(family):return False
    m=np.asarray(o.matrix_world)
    bbox=np.asarray(o.bound_box)@m[:3,:3].T+m[:3,3]
    center=bbox.mean(axis=0)
    return abs(center[0]+134.44)<20 and abs(center[1]+540.1)<21

def export():
    selected=sorted((o for o in bpy.data.objects if in_gate(o)),key=lambda o:o.name)
    if not selected:
        print('EXTERIOR missing translated gate meshes, please check inventory',flush=True)
        return
    rows=[]
    source=dict(blend=Path(bpy.data.filepath).name,blender=bpy.app.version_string)
    (OUT/'input.json').write_text(json.dumps(source,ensure_ascii=False),'utf8')
    tmp=bpy.data.scenes.new('Temporary gate export only')
    try:
        for o in selected:tmp.collection.objects.link(o)
        layer=tmp.view_layers[0]
        with bpy.context.temp_override(scene=tmp,view_layer=layer):
            graph=bpy.context.evaluated_depsgraph_get()
            for i,o in enumerate(selected):
                base=export_mesh(o,o.data,'base%03d'%i)
                row=dict(name=o.name,base=base,location=list(o.matrix_world.translation),modifiers=[m.type for m in o.modifiers])
                if any(m.show_viewport for m in o.modifiers):
                    try:
                        fine=o.evaluated_get(graph)
                        row['fine']=export_mesh(fine,fine.data,'fine%03d'%i)
                    except Exception as e:
                        print('EXTERIOR modifier skipped',o.name,str(e),flush=True)
                print('EXTERIOR',o.name,base['count'],row.get('fine',base)['count'],flush=True)
                rows.append(row)
                (OUT/'objects.json').write_text(json.dumps(rows,ensure_ascii=False,indent=1),'utf8')
    finally:
        bpy.data.scenes.remove(tmp)
    print('EXTERIOR gate objects',len(rows),'raw arrays',str(OUT),flush=True)

if __name__=='__main__':export()
