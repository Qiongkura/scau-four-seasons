# SPDX-License-Identifier: MIT
"""Draw a check map from the source grid and reference lines, without editing renders."""
from pathlib import Path
import numpy as np, json
from matplotlib import pyplot as plt,colors, font_manager
from matplotlib.collections import LineCollection
from matplotlib import patheffects as pe
from shapely import Polygon,union_all,contains_xy
from scipy.ndimage import map_coordinates
R=Path(__file__).resolve().parent
def load(s):return json.loads((R/s).read_text('utf8'))
b=load('data/base.json');m=load('data/ground.json');z=np.load(R/'data/ground.npy')
font=font_manager.FontProperties(fname='C:/Windows/Fonts/msyh.ttc')
fg='#173a3b'
def h(x,y):
 i=((113.353+x/102400-m['west'])/m['dx']-.5)
 j=((m['north']-23.16-y/110750)/m['dy']-.5)
 return map_coordinates(z,[j,i],order=1)
x,y=np.meshgrid(np.arange(-1600,1650,3),np.arange(-815,955,3))
region=union_all([Polygon(t['xy'],t['holes']) for t in b['boundary']])
alt=np.ma.masked_where(~contains_xy(region,x,y),h(x,y))
fig=plt.figure(figsize=(15,9.6),facecolor='#faf9f3')
ax=fig.add_axes([.035,.107,.93,.785]);ax.axis('off');ax.set_aspect('equal')
palette=colors.LinearSegmentedColormap.from_list('height',['#bfded4','#76b6a1','#388980','#316779','#38415e'])
cs=ax.contourf(x,y,alt,levels=np.arange(15,61,1),cmap=palette)
ax.contour(x,y,alt,levels=np.arange(20,60,5),colors='#113837',alpha=.5,linewidths=.45)
ax.add_collection(LineCollection([r['xy'] for r in b['roads'] if r['tags']['highway'] not in ('footway','path','steps')],colors='#fff8dd',linewidths=.85,alpha=.82))
for r in b['water']:ax.fill(*np.array(r['xy']).T,color='#114867',lw=.5,ec='white')
for title,u,v in [('茶山牌坊门',-134,-540),('西南门',-684,-487),('行政楼',-491,-195),('五号楼',-914,-20),('教四',675,-552),('启林北',1190,593),('邵阳湖',162,328),('宁荫湖',-578,339),('西湖',-1229,344)]:
 ax.scatter([u],[v],s=23,color='#e98b4e',edgecolor='white',linewidth=1,zorder=8)
 a=ax.annotate(title,(u,v),xytext=(0,7),textcoords='offset points',fontproperties=font,fontsize=11,ha='center',color=fg)
 a.set_path_effects([pe.withStroke(linewidth=3,foreground='#faf9f3')])
ax.set_xlim(-1585,1640);ax.set_ylim(-821,927)
ax.plot([-1470,-970],[-678,-678],color=fg,lw=2,marker='|')
ax.text(-1220,-658,'500 m',ha='center',color=fg)
ax.annotate('N',xy=(1520,811),xytext=(1520,663),ha='center',color=fg,arrowprops=dict(arrowstyle='-|>',color=fg))
fig.text(.051,.93,'五山校区  /  地形与道路',fontproperties=font,size=24,color=fg)
fig.text(.051,.898,'地面高程约 15 至 58 米     ·     等高距 5 米     ·     浅色线为 OSM 车行道路中心线',fontproperties=font,size=12,color=fg)
bar=fig.colorbar(cs,cax=fig.add_axes([.69,.934,.26,.015]),orientation='horizontal',ticks=[15,25,35,45,55])
bar.outline.set_visible(False);bar.ax.tick_params(colors=fg,labelsize=10,length=0,pad=6)
fig.text(.954,.93,'m',color=fg)
fig.text(.051,.068,'原始高程插值，未对台基和湖面整平。约 30 米的采样间距无法分辨路缘、台阶或桥面高差。',fontproperties=font,size=11,color=fg)
fig.text(.051,.04,'Neal, Hawker et al.  •  FABDEM V1-2  /  CC BY-NC-SA 4.0     +     © OpenStreetMap contributors  /  ODbL 1.0     •     www.openstreetmap.org/copyright',size=9,color='#486767')
fig.savefig(R/'output/relief.png',dpi=135)
