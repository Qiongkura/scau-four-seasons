# SPDX-License-Identifier: GPL-3.0-only
"""Blender 5.x background assembly. Keep all geometry native and local."""
import sys,math,json,random
from pathlib import Path
import bpy, numpy as np
from mathutils import Vector
from unittest.mock import patch
R=Path(__file__).resolve().parent
W=R/'work';OUT=R/'output';OUT.mkdir(exist_ok=True)
sys.dont_write_bytecode=True
sys.path[:0]=[str(R.parent/'src/campus'),str(R.parent/'src/seasons')]
import clocktower,architecture,relief13
from arena import gym
lm=clocktower.lm
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene;sc.name='华农五山 · 地理底模'
sc.unit_settings.system='METRIC';sc.unit_settings.scale_length=1
bpy.context.preferences.filepaths.save_version=0
meta=json.loads((W/'model.json').read_text('utf8'))
pads=meta['pads']
sc['原点']='WGS84 113.353 E, 23.160 N  |  x east, y north, z metres'
sc['高程']='FABDEM v1-2, 1 arc second, local pads adjusted. CC BY-NC-SA 4.0'
sc['路网与轮廓']='© OpenStreetMap contributors · ODbL 1.0'
sc['地表分类']='ESA WorldCover 2021 v200, 10 m. Crown cells are proxies.'
sc['精度']='公开数据推算，不作一般测绘、放样或实地导航'
sc['数据说明']='打开文本编辑器查看 README'
def group(name,hidden=False):
 c=bpy.data.collections.new(name);sc.collection.children.link(c)
 c.hide_render=c.hide_viewport=hidden
 return c
def mat(name,color,rough=.8):
 m=bpy.data.materials.new(name);m.diffuse_color=architecture.rgb(color)
 m.roughness=rough
 m.use_nodes=True
 p=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
 p.inputs[0].default_value=architecture.rgb(color)
 p.inputs['Roughness'].default_value=rough
 return m
def obj(name,c,data):
 o=bpy.data.objects.new(name,data);c.objects.link(o);return o
def mesh(name,c,v,f,mats,idx=None,smooth=False):
 m=bpy.data.meshes.new(name)
 m.from_pydata(v.tolist() if hasattr(v,'tolist') else v,[],f.tolist() if hasattr(f,'tolist') else f)
 for material in mats:m.materials.append(material)
 if idx is not None:m.polygons.foreach_set('material_index',np.asarray(idx,dtype='i'))
 if smooth:m.polygons.foreach_set('use_smooth',np.ones(len(f),dtype=bool))
 m.update();return obj(name,c,m)
earth=group('01  地表与湖泊  ·  FABDEM + WorldCover')
streets=group('02  道路和运动场  ·  OSM')
known=group('03  轮廓  ·  OSM 有楼高或层数')
estimated=group('04  轮廓  ·  楼高推算')
special=group('05  校园地标  ·  原仓库参数化建筑')
trees=group('06  树冠覆盖示意  ·  10 m 栅格')
raw=group('90  原始高程  ·  FABDEM 采样网格',True)
axes=group('91  道路参考  ·  未校准 OSM 中心线',True)
cameras=group('99  相机与光源')
landM=[mat('草坡','ABC285'),mat('林下','759762'),mat('建成区','C8C3AD'),mat('农田','C2C47A'),mat('裸地','C6B68F')]
surfaces={'roads':('车行道 · 含估算宽度','667374'),'walk':('步道及阶梯投影','EBD6AE'),'pools':('露天泳池','55B6C9'),
 'plazas':('硬质铺地','D5C9B1'),'fields':('运动场','C57D5C'),'water':('湖面 · 岸线中值','498E9C'),'reference':('原始数据面 · 未整平','9FB6C4'),
 'land':('地形 · 分区地表覆盖','')}
for key,(name,color) in surfaces.items():
 a=np.load(W/(key+'.npz'));v=a['v'];f=a['f']
 c=raw if key=='reference' else earth if key in ('water','land') else streets
 if key=='land':
  tags=a['code'];idx=np.select([tags==10,tags==50,tags==40,tags==60],[1,2,3,4],default=0)
  o=mesh(name,c,v,f,landM,idx,True)
 else:o=mesh(name,c,v,f,[mat(name,color,.26 if key in ('pools','water') else .84)],smooth=True)
 if key=='reference':
  o['采样']='N23E113_FABDEM_V1-2.tif';o['原始高程范围']=str(meta['range_m'])
 if key=='roads':o['说明']='门洞局部校正，桥隧仅作平面投影，未测量净空'
print('Surface ready',flush=True)
for r in meta['roads']:
 curve=bpy.data.curves.new(str(r['id']),'CURVE');curve.dimensions='3D';curve.bevel_depth=.33;curve.bevel_resolution=0
 p=curve.splines.new('POLY');p.points.add(len(r['xyz'])-1)
 for point,(x,y,z) in zip(p.points,r['xyz']):point.co=(x,y,z,1)
 o=obj((r['name'] or r['kind'])+' · '+str(r['id']),axes,curve);o['osm_way']=str(r['id']);o['type']=r['kind']
 o.show_in_front=True
walls=[mat('墙体 · 砂白','E8DDC4'),mat('墙体 · 赤陶','C79072'),mat('墙体 · 岩灰','C1C8C2')]
roofs=[mat('屋面 · 米色','F5EBD1'),mat('屋面 · 灰蓝','9BB1B1'),mat('屋面 · 砖红','B9795C')]
for r in meta['buildings']:
 name=(r['name'] or r['kind'])+' · '+str(r['id'])
 v=np.array(r['v']);center=v.mean(axis=0)
 k=1 if r['kind']=='university' else 0 if r['kind'] in ('residential','dormitory') else 2
 o=mesh(name,estimated if r['basis']=='estimate' else known,v-center,r['f'],[walls[k],roofs[[0,0,1][k]]],[1]*r['roof']+[0]*(len(r['f'])-r['roof']))
 o.location=center;o['OSM']=str(r['id']);o['高度依据']=r['basis'];o['参考高度 m']=r['h']
# A topology-stable proxy for canopy area, not a survey of individual trees.
rng=np.random.default_rng(8397)
q=np.load(W/'trees.npy')
treeM=[mat('树冠 · '+str(i+1),s) for i,s in enumerate(['39765B','548949','729C54','427F59','699256','86AA5C'])]
# Closed crown clusters with irregular silhouettes.
for ix in range(-4,4):
 for iy in range(-2,3):
  pts=q[(np.floor(q[:,0]/400)==ix)&(np.floor(q[:,1]/400)==iy)]
  n=len(pts)
  if not n:continue
  pts[:,:2]+=rng.uniform(-1.6,1.6,(n,2))
  dirs=np.arange(7)*math.tau/7
  angle=dirs[None,:]+rng.random((n,1))
  height=rng.uniform(6.7,12.8,(n,1));radius=rng.uniform(3.4,5.5,(n,1))
  rings=[]
  for k,(rad,h) in enumerate([(.35,.28),(1,.54),(.82,.77),(.35,.96)]):
   rr=rad*radius*rng.uniform(.83,1.17,(n,7))
   rings.append(np.stack([rr*np.cos(angle+k*.21),rr*np.sin(angle+k*.21),height*(h+rng.uniform(-.04,.04,(n,7)))],2))
  v=np.concatenate(rings,axis=1)+pts[:,None,:]
  v[:,0:7,2]-=.65
  faces=[[j*7+a,j*7+(a+1)%7,(j+1)*7+(a+1)%7,(j+1)*7+a] for j in range(3) for a in range(7)]
  faces+=[[21,21+j,22+j,22+j] for j in range(1,6)]+[[0,1+j,j,j] for j in range(1,6)]
  basefaces=np.array(faces)
  faces=[(t*28+face[:3 if face[-1]==face[-2] else 4]).tolist() for t in range(n) for face in basefaces]
  mesh(f'林冠区 {ix:+d} / {iy:+d}',trees,v.reshape(-1,3),faces,treeM,np.repeat(rng.integers(0,len(treeM),n),len(basefaces)),True)
  angles=np.arange(5)*math.tau/5
  stems=np.array([[math.cos(a)*r,math.sin(a)*r,z] for r,z in [(.32,-1.7),(.18,4.25)] for a in angles])
  sides=np.array([[a,(a+1)%5,(a+1)%5+5,a+5] for a in range(5)])
  mesh(f'树干示意 {ix:+d} / {iy:+d}',trees,(pts[:,None,:]+stems).reshape(-1,3),
       (sides[None,:,:]+np.arange(n)[:,None,None]*10).reshape(-1,4),[mat(f'树皮 {ix} {iy}','695542')])
print('Buildings / forest ready',flush=True)
# Match the original geographic reference points. Two unavailable ornament files are omitted.
with patch.object(lm,'letters',lambda *args:None):
 for o in lm.build(special):
  o.location.z+=pads[str(o.get('OSM'))]
for o in clocktower.build(special):o.location.z+=pads['clock']-clocktower.GRADE
stadium=gym.build(special)
for o in stadium.all_objects:o.location.z+=pads['gym']
def move(items,caption,pos):
 c=bpy.data.collections.new(caption);special.children.link(c)
 for o in items:
  for old in list(o.users_collection):old.objects.unlink(o)
  c.objects.link(o)
  if not o.parent:o.location+=Vector(pos)
with patch.object(architecture,'inscription',lambda m:None),patch.object(relief13,'relief',lambda *args:None):
 move(architecture.build_gate(),'茶山牌坊门',(-134.44,-540.10,pads['gate']+.03))
 move(architecture.build_admin(),'行政楼',(-491.27,-194.52,pads['614119172']))
ink=np.array(json.loads((W/'gold.json').read_text())).reshape(-1,3)
ink[:,1]+=.012
ink[:,2]+=pads['gate']+.03-.13
mesh('牌坊门 · 题字（网页网格）',bpy.data.collections['茶山牌坊门'],ink,np.arange(len(ink)).reshape(-1,3),[mat('题金','F9C456',.42)])
from mathutils.bvhtree import BVHTree
road=np.load(W/'roads.npz')
bvh=BVHTree.FromPolygons(road['v'].tolist(),road['f'].tolist(),all_triangles=True)
trim=json.loads((W/'trim.json').read_text())
colors=list(dict.fromkeys(r[0] for r in trim))
faces=[];idx=[];verts=[]
for color,*points in trim:
 if any(abs(p[0]+134.44)>14.2 for p in points):continue
 projected=[]
 for x,y,z in points:
  pt=bvh.ray_cast((x,y,120),(0,0,-1))[0]
  if pt is None:break
  projected.append((x,y,pt.z+z-.112))
 if len(projected)==3:
  j=len(verts);faces.append((j,j+1,j+2));verts.extend(projected);idx.append(colors.index(color))
mesh('门前标线与花钵 · 原网页示意',bpy.data.collections['茶山牌坊门'],verts,faces,[mat('门前 '+k,k) for k in colors],idx)
print('Landmarks ready',len(special.all_objects),flush=True)
def camera(name,target,offset,scale):
 cam=obj(name,cameras,bpy.data.cameras.new(name));cam.location=Vector(target)+Vector(offset)
 cam.rotation_euler=(-Vector(offset)).to_track_quat('-Z','Y').to_euler()
 cam.data.clip_end=16000;cam.data.type='ORTHO';cam.data.ortho_scale=scale
 return cam
main=camera('01 · 五山全校', (0,55,25),(780,-3100,4600),3560)
entry=camera('02 · 茶山牌坊至紫荆路',(-133,-509,32),(35,-210,143),145)
core=camera('03 · 老建筑群',(-876,-18,37),(225,-570,458),650)
admin=camera('04 · 行政楼',(-491,-198,40),(40,-274,139),224)
plan=camera('05 · 正北俯视',(0,65,0),(0,0,5100),3420)
close=camera('06 · 牌坊门近景',(-134.44,-539,38.1),(11,-62,16),44)
sun=obj('日光',cameras,bpy.data.lights.new('日光','SUN'));sun.data.energy=3.1;sun.data.angle=.16
sun.rotation_euler=Vector((.7,.55,-1)).to_track_quat('-Z','Y').to_euler();sun.data.color=(1,.91,.79)
sc.world=bpy.data.worlds.new('天空');sc.world.use_nodes=True
bg=next(n for n in sc.world.node_tree.nodes if n.type=='BACKGROUND');bg.inputs[0].default_value=(.75,.84,1,1);bg.inputs[1].default_value=.82
sc.render.engine='CYCLES';sc.cycles.samples=6;sc.cycles.use_denoising=True;sc.cycles.max_bounces=2
sc.render.resolution_x=1920;sc.render.resolution_y=1200;sc.render.resolution_percentage=100
sc.view_settings.look='AgX - Medium High Contrast'
sc.render.image_settings.file_format='PNG';sc.render.film_transparent=False
sc.camera=main;sc.render.filepath='//overview.png'
for a in bpy.context.screen.areas:
 if a.type=='VIEW_3D':
  s=a.spaces.active;s.clip_end=20000;s.clip_start=.1;s.shading.color_type='MATERIAL';s.overlay.show_overlays=False
  s.region_3d.view_distance=1900;s.region_3d.view_location=(0,55,25);s.region_3d.view_rotation=main.rotation_euler.to_quaternion();s.region_3d.view_perspective='CAMERA';s.region_3d.view_camera_zoom=8
for m in bpy.data.materials:
 if not m.use_nodes:continue
 for node in m.node_tree.nodes:
  if node.type=='BSDF_PRINCIPLED':
   m.diffuse_color=node.inputs[0].default_value;break
if (R/'README.md').exists():bpy.data.texts.new('README').write((R/'README.md').read_text('utf8'))
bpy.context.view_layer.update()
print('Collections',[(c.name,len(c.all_objects)) for c in sc.collection.children],flush=True)
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'Wushan.blend'),compress=True)
