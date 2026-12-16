# SPDX-License-Identifier: MIT
"""Compare model inputs. These differences are not field measurements."""
from pathlib import Path
import csv,json
import numpy as np
from scipy.ndimage import map_coordinates
from shapely.geometry import LineString
import matplotlib as mpl
from matplotlib import pyplot as plt
from matplotlib.ticker import MultipleLocator
from matplotlib.patches import Rectangle
from matplotlib.collections import LineCollection
R=Path(__file__).resolve().parent
out=R/'output'
def load(path):
    return json.loads((R/path).read_text('utf8'))
d=load('data/base.json')
a=load('output/road-audit.json')
m=load('data/ground.json')
z=np.load(R/'data/ground.npy')
def dem(x,y):
    return map_coordinates(z,[(m['north']-23.16-y/110750)/m['dy']-.5,(113.353+x/102400-m['west'])/m['dx']-.5],order=1)
x,y,ground=np.array(a['profile']).T
h=dem(x,y)
project=ground-ground[0]
elev=h-h[0]
delta=project-elev
print([(i,round(float(project[i]),2),round(float(elev[i]),2)) for i in [0,56,60,120,150,200,250]])
def cross(xy):
    return LineString(xy).intersection(LineString([[-150,-540.1],[-119,-540.1]])).x
for r in a['entry']:
    print(r['id'],cross(r['xy'])-cross(r['raw']))
with (out/'road-conflicts.csv').open('w',encoding='utf-8-sig',newline='') as f:
    w=csv.writer(f)
    w.writerow(['OSM way','名称','道路类别','连续冲突区段数','首段起始X（米）','首段起始Y（米）','地图链接','判定依据'])
    for r in a['conflicts']:
        u,v=r['xy'][0][0]
        w.writerow([r['id'],r['name'] or '未命名',r['kind'],len(r['xy']),round(u,2),round(v,2),
                    'https://www.openstreetmap.org/way/'+str(r['id']),'模型碰撞掩膜与校准后中心线冲突，未实测'])
with (out/'gate-profile.csv').open('w',encoding='utf-8-sig',newline='') as f:
    w=csv.writer(f)
    w.writerow(['从牌坊向北（米）','局部X','局部Y','网页碰撞地形相对高程（米）','FABDEM 相对高程（米）','两者差值（米），非实测误差'])
    w.writerows((i,round(x[i],2),round(y[i],2),round(project[i],3),round(elev[i],3),round(delta[i],3)) for i in range(len(x)))
mpl.rcParams.update({'font.family':'Microsoft YaHei','axes.unicode_minus':False})
ink='#183f3b';teal='#167c72';clay='#c45c37';grey='#516867'
fig=plt.figure(figsize=(14,8.7),facecolor='#faf9f4')
def title(x,y,t,size=12,c=ink,b=False):
    fig.text(x,y,t,color=c,fontsize=size,fontweight='bold' if b else 'normal')
title(.045,.93,'五山校区    /    南门到岳洲路',23,b=True)
title(.045,.888,'公开数据与模型对照     ·     两者都未经现场测量，差值不能当作现实误差。',12,grey)
for ax in [fig.add_axes([.045,.173,.345,.616]),fig.add_axes([.47,.53,.48,.238]),fig.add_axes([.46,.147,.51,.236])]:
    ax.set_facecolor('#faf9f4')
    ax.spines[:].set_visible(False)
    ax.tick_params(colors=grey,length=0,pad=6)
p,g,b=fig.axes
title(.045,.824,'01    牌坊门洞与道路中心线',15,b=True)
title(.47,.824,'02    进校方向的相对高程（米）',15,b=True)
title(.47,.412,'03    全校道路与原网页碰撞模型的冲突点',15,b=True)
p.set_xlim(-156,-112);p.set_ylim(-552,-474);p.set_aspect('equal');p.axis('off')
for v in d['roads']:
    if v['tags']['highway'] in ['steps','footway','path']:continue
    u=np.asarray(v['xy'])
    p.plot(*u.T,lw=1.1,color='#bfc8c0')
for i,r in enumerate(a['entry']):
    for k,c,style,label in [('xy',clay,'-','模型适配线'),('raw',teal,'--','OSM 原线')]:
        p.plot(*np.array(r[k]).T,lw=2.1,color=c,ls=style,label=label if not i else None)
    change=cross(r['xy'])-cross(r['raw'])
    p.text(cross(r['xy'])+(.7 if change>0 else -.7),-532,('向东' if change>0 else '向西')+f'{abs(change):.1f} m',ha='left' if change>0 else 'right',color=clay,fontsize=10)
for dx in [-13.87,-9.77,-4.25,4.25,9.77,13.87]:
    for side in [-1,1]:
        p.add_patch(Rectangle((-134.44+dx-.62,-540.1+side*2.15-.62),1.24,1.24,color=ink))
p.text(-134,-540.1,'牌坊',ha='center',va='center',fontsize=9,color=ink)
p.text(-120,-481,'紫荆路',fontsize=11,color=ink)
p.text(-133.4,-508,'岳\n洲\n路',ha='center',va='center',color=ink)
p.annotate('北',xy=(-151,-480),xytext=(-151,-488),ha='center',color=grey,arrowprops=dict(arrowstyle='-|>',color=grey))
p.plot([-152,-142],[-549,-549],color=grey,marker='|');p.text(-147,-547.8,'10 m',ha='center',color=grey,fontsize=9)
p.legend(frameon=False,loc='upper center',bbox_to_anchor=(.5,-.012),ncol=2,fontsize=10)
g.plot(project,lw=2.6,color=clay,label='网页碰撞地形')
g.plot(elev,lw=2.6,color=teal,label='FABDEM 插值')
g.axvline(56,color=grey,ls=':',lw=1.3)
g.set_xlim(0,250);g.grid(axis='y',color='#dae3df')
g.legend(frameon=False,loc='upper left',ncol=2,fontsize=9)
g.text(59,4.8,'紫荆路南侧',color=grey,fontsize=9)
for values,col,dy in [(project,clay,-1.1),(elev,teal,-.96)]:
    g.scatter(150,values[150],color=col,s=27,zorder=4)
    g.text(154,values[150]+dy,f'{values[150]:.2f} m',color=col,fontsize=10)
g.set_xlabel('从牌坊沿固定东坐标向北的距离（米）',color=grey)
b.axis('off');b.set_aspect('equal')
b.add_collection(LineCollection([v['xy'] for v in d['roads']],colors='#92a9a3',linewidths=.75))
b.scatter(*np.array([r['xy'][0][0] for r in a['conflicts']]).T,s=20,color=clay,edgecolors='white',linewidths=.5,zorder=5)
b.autoscale_view()
r=a['report']
title(.47,.128,f"受检 {r['tested']} 个车行道路编号，{r['adjusted']} 个存在冲突。每个编号只标首处，桥隧等异层道路未参与。",10,grey)
title(.045,.074,'左图黑块为项目柱位示意。高程曲线以各自起点归零，FABDEM 约 30 米采样，无法判定局部坡度、台阶或路缘。',10,grey)
title(.045,.041,'© OpenStreetMap contributors  /  ODbL 1.0  ·  www.openstreetmap.org/copyright     |     FABDEM V1-2  /  CC BY-NC-SA 4.0     |     KevinYoung-Kw / scau-four-seasons  ·  877cb39',9,grey)
fig.savefig(out/'ground-check.png',dpi=128)
