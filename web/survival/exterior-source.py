# SPDX-License-Identifier: GPL-3.0-only
"""Generate an independent comparison from the published component scripts.
No source blend data required. The web glyph triangles are already aligned.
"""
from pathlib import Path
import os, sys, runpy, json
import bpy
import numpy as np
from mathutils import Vector

ROOT=Path(__file__).resolve().parent
REPO=ROOT.parent.parent
sys.path[:0]=[str(REPO/'src/seasons'),str(REPO/'src/campus')]
import architecture, places, gate_finesse, paifang11, wear, aging
import planting_beds, studio, street12

def inscription_from_web(build):
    # Original gate-script.json is absent in this checkout. Reuse all 4,194
    # archived gold faces without substituting a font or reshaping the strokes.
    raw=(REPO/'survey_model/work/web/sites.bin').read_bytes()
    header=4+int.from_bytes(raw[:4],'little')
    groups=json.loads(raw[4:header])
    c=groups[14]
    rec=np.dtype([('xyz','<i2',3),('rgb','u1',3),('tail','u1',5)])
    rows=np.frombuffer(raw,rec,count=c[0],offset=header+14*sum(g[0] for g in groups[:14]))
    keep=(rows['rgb']==[255,203,88]).all(axis=1)
    xyz=rows['xyz'][keep]*np.array(c[5:8])+np.array(c[2:5])-[-134.44,-540.10,.13]
    assert len(xyz)==4194*3
    name='牌坊门｜华南农业大学 金漆题字'
    me=bpy.data.meshes.new(name)
    me.from_pydata(xyz.tolist(),[],np.arange(len(xyz)).reshape(-1,3).tolist())
    me.materials.append(architecture.material('金漆'))
    ob=bpy.data.objects.new(name,me)
    bpy.context.collection.objects.link(ob)
    ob['瓦口与题字复校']=True
    build.obs.append(ob)

def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    group=bpy.data.collections.new('茶山 · 构件对照')
    bpy.context.scene.collection.children.link(group)
    architecture.inscription=inscription_from_web
    paifang11.letters=lambda ob:None
    places.shift(architecture.build_gate(),group,Vector((-134.44,-540.1,.13)))
    # Omit external texture references from the mesh-only fixture.
    planting_beds.surface=lambda name,*args:studio.basic(name,'838071')
    planting_beds.planters(group)
    mats=[studio.basic('road fixture','777777') for _ in range(26)]
    for i,(name,color) in enumerate([('叶片','4e7434'),('新叶','81993b'),('暗红','932342'),('朱红','d35547')]):
        mats.append(studio.foliage('小花坛 · '+name,color))
    for i,name,color in [(6,'立杆','e0e4df'),(7,'压铸铝','262d2e'),(8,'灯盘','c5d5cd'),
                         (9,'铁艺','333931'),(11,'路界','8f8c83'),(18,'路障黄','eccc39'),
                         (19,'路障黑','212421'),(22,'涵洞','b4afa2'),(25,'花坛','3d3628')]:
        mats[i]=studio.basic(name,color)
    street12.innerbed(group,mats)
    street12.bollards(group,mats)
    street12.mast(group,mats)
    gate_finesse.finesse(group)
    wear.apply(group)
    paifang11.apply(group)
    aging.apply(group)
    bpy.context.view_layer.update()
    os.environ['SCAU_GATE_RAW']=str(ROOT/'exterior-work/source')
    runpy.run_path(str(ROOT/'exterior-export.py'),run_name='__main__')

if __name__=='__main__':main()
