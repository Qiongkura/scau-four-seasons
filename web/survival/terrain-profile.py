# SPDX-License-Identifier: MIT
"""Create two draped Google Earth paths and an offline elevation comparison.

From the repo root, run python web/survival/terrain-profile.py.
Requires Node.js, NumPy and Pillow. Use --gedtm <path> to specify the original
GEDTM30 GeoTIFF from the upstream 2d285f9 terrain74 input set.
"""
import argparse
import csv
import hashlib
import json
import subprocess
from pathlib import Path
import xml.etree.ElementTree as ET

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
OUT = HERE.parent / 'dist'
DATA = ROOT / 'survey_model' / 'data'
WORK = ROOT / 'survey_model' / 'work'
GEOTIFF_HASH = '4c51c484bd5c1f3147a19f59a43986753e32ca7ad7c60a4caea689da5d675f1b'
LABELS = ['南幅', '北幅']
ROAD_IDS = [(852603759, 188244779, 852603757), (853584766, 853584765, 853584763)]
# Source XY coordinates of a reproducible crossing by the gym, deck ends and
# the Zhiyuan crossing. Values selected by nearest source vertex for each side.
CHECKS = {67.4:'体育馆路口', 311:'西桥头', 555:'东桥头', 741.7:'芷园西路口', 771.7:'芷园南侧过街点'}


def read(p):
    return json.loads(p.read_text('utf-8-sig'))


def track(index):
    ways = read(ROOT/'web/src/network.json')['ways']
    # Keep the source way order and junction nodes. The same OSM ID may also
    # appear in separate context-road fragments outside the campus.
    gate = next(w for w in ways if w['id']==614119176 and len(w['xy'])==4)
    ids = [614119176]
    points = gate['xy'][1:].copy()
    assert points[0]==[-129.198,-539.973]
    junction = len(points)-1
    if index:
        spur = next(w for w in ways if w['id']==852603760)['xy']
        assert spur[0]==points[-1]
        ids.append(852603760)
        points.extend(spur[1:])
    for code in ROAD_IDS[index]:
        v = next(w for w in ways if w['id']==code)['xy']
        if v[0][0]>v[-1][0]:
            v = v[::-1]
        assert v[0]==points[-1]
        points.extend(q for q in v[1:] if q[0]<772)
        ids.append(code)
    xy=np.array(points)
    assert np.all(np.diff(xy[:,0])>0)
    chain=np.r_[0,np.cumsum(np.linalg.norm(np.diff(xy,axis=0),axis=1))]
    marks={0.:'南门',chain[junction]:'岳洲路转紫荆路'}
    for x,name in CHECKS.items():
        marks[chain[np.argmin(abs(xy[:,0]-x))]]=name
    for x,name in [(150,'竞赛馆前'),(434,'模型桥顶'),(510,'桥东坡段')]:
        marks[np.interp(x,xy[:,0],chain)]=name
    # Densification interpolates along the original way without adding offsets.
    nodes=np.unique(np.r_[chain, list(marks), np.arange(0,chain[-1],2)])
    nodes=np.array([d for d in nodes if d in marks or min(abs(d-m) for m in marks)>.1])
    xx,yy=[np.interp(nodes,chain,col) for col in xy.T]
    return ids,nodes,xx,yy,[marks.get(d,'') for d in nodes]


def sample(array,north,west,dx,dy,lon,lat):
    """Pixel-centre bilinear interpolation, with no smoothing or extrapolation."""
    col=(lon-west)/dx-.5
    row=(north-lat)/dy-.5
    j,i=np.floor(col).astype(int),np.floor(row).astype(int)
    assert j.min()>=0 and i.min()>=0 and j.max()+1<array.shape[1] and i.max()+1<array.shape[0]
    u,v=col-j,row-i
    values=((1-u)*array[i,j]+u*array[i,j+1])*(1-v)+((1-u)*array[i+1,j]+u*array[i+1,j+1])*v
    assert np.isfinite(values).all() and np.all((values>0)&(values<200))
    return values


def elevations(gedtm,lon,lat):
    meta=read(DATA/'ground.json')
    fab=DATA/'ground.npy'
    assert hashlib.sha256(fab.read_bytes()).hexdigest()==meta['sha256']
    f=sample(np.load(fab).astype(float),meta['north'],meta['west'],meta['dx'],meta['dy'],lon,lat)
    assert hashlib.sha256(gedtm.read_bytes()).hexdigest()==GEOTIFF_HASH
    with Image.open(gedtm) as im:
        _,_,_,west,north,_=im.tag_v2[33922]
        dx,dy,_=im.tag_v2[33550]
        metadata=ET.fromstring(im.tag_v2[42112])
        scale=float(metadata.find("./Item[@role='scale']").text)
        offset=float(metadata.find("./Item[@role='offset']").text)
        raw=np.array(im,dtype=float)
        raw[raw==float(im.tag_v2[42113])]=np.nan
        g=sample(raw*scale+offset,north,west,dx,dy,lon,lat)
    return f,g


def profile(index,gedtm):
    ids,d,x,y,labels=track(index)
    lon,lat=113.353+x/102400., 23.160+y/110750.
    fab,geo=elevations(gedtm,lon,lat)
    # Use the live height query, including the same JS interpolation as a player.
    script="""const {terrain}=require('./terrain-check.cjs');
    const points=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
    process.stdout.write(JSON.stringify(points.map(([x,y])=>terrain.height(x,y))));"""
    output=subprocess.run(['node','-e',script],input=json.dumps(np.c_[x,y].tolist()),
                          cwd=HERE,text=True,capture_output=True,check=True).stdout
    game=np.array(json.loads(output))
    k=labels.index('模型桥顶')
    assert abs(game[k]-max(game))<.005 and game[k]-game[0]>=30
    assert min(np.diff(game[:k+1]))>-.005 and max(np.diff(game[k:]))<.005
    # Test how sensitive the gate-to-crest result is to a shared horizontal
    # shift. This does not assign an error interval to either bridge height.
    offsets=[]
    for radius in (20,40):
        a=np.arange(-radius,radius+.1,.5)
        dx,dy=np.meshgrid(a,a)
        mask=dx**2+dy**2<=radius**2
        arr=elevations(gedtm,lon[[0,k],None]+dx[mask][None,:]/102400,
                       lat[[0,k],None]+dy[mask][None,:]/110750)
        frame=[radius]
        for z in arr:
            delta=z[1]-z[0]
            frame.extend([round(delta.min(),3),round(delta.max(),3)])
        offsets.append(frame)
    # Distance, relative game / FABDEM / GEDTM30, DEM absolute readings, XY.
    rows=[[round(d[j],3), round(game[j]-game[0],3), round(fab[j]-fab[0],3),
           round(geo[j]-geo[0],3),round(fab[j],3),round(geo[j],3),round(lon[j],8),
           round(lat[j],8),round(x[j],3),round(y[j],3),labels[j]] for j in range(len(d))]
    print(LABELS[index],len(rows),'samples. Crest chainage, game, FABDEM, GEDTM30 in m:',
          ', '.join(f'{v:.3f}' for v in rows[k][:4]))
    return dict(name=LABELS[index],ids=ids,rows=rows,peak=k,offsets=offsets)


def kml(routes):
    document=ET.Element('kml',xmlns='http://www.opengis.net/kml/2.2')
    root=ET.SubElement(document,'Document')
    ET.SubElement(root,'name').text='华农五山 · 南门至芷园'
    ET.SubElement(root,'description').text='© OpenStreetMap 贡献者，ODbL 1.0，https://www.openstreetmap.org/copyright 。两条贴地路径按项目局部坐标换算到 WGS84，仅含经纬度。请打开地形图层后逐条查看海拔剖面图。地形高度不能直接代表架空桥面。'
    for i,r in enumerate(routes):
        shape=ET.SubElement(root,'Placemark')
        ET.SubElement(shape,'name').text='南门 → 综合体育馆 → 紫荆桥 → 芷园 · '+r['name']
        ET.SubElement(shape,'description').text='紫荆路'+r['name']+'中心线。由南门向东读取，方向仅用于高程比较。OSM 路段 '+', '.join(map(str,r['ids']))
        style=ET.SubElement(ET.SubElement(shape,'Style'),'LineStyle')
        ET.SubElement(style,'color').text=['ff886400','ff244de6'][i]
        ET.SubElement(style,'width').text='4'
        line=ET.SubElement(shape,'LineString')
        ET.SubElement(line,'tessellate').text='1'
        ET.SubElement(line,'altitudeMode').text='clampToGround'
        ET.SubElement(line,'coordinates').text='\n'+'\n'.join(f'{r[6]:.8f},{r[7]:.8f}' for r in r['rows'])+'\n'
    ET.indent(document)
    return ET.tostring(document,encoding='utf-8',xml_declaration=True)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--gedtm',type=Path)
    args=parser.parse_args()
    paths=[WORK/r/'terrain74/refs/gedtm30.tif' for r in ('R74-full','R74-ground','2d285f9/src/campus/terrain74/inputs')]
    gedtm=args.gedtm or next((p for p in paths if p.exists()),None)
    if not gedtm:
        parser.error('Specify --gedtm <R74-J inputs/terrain74/refs/gedtm30.tif>')
    routes=[profile(i,gedtm) for i in range(2)]
    OUT.mkdir(exist_ok=True)
    (OUT/'Wushan-Zijing.kml').write_bytes(kml(routes))
    with (OUT/'Wushan-Zijing.csv').open('w',encoding='utf-8-sig',newline='') as stream:
        out=csv.writer(stream)
        out.writerow(['道路','里程_m','游戏路面相对南门_m','FABDEM相对南门_m','GEDTM30相对南门_m',
                      'FABDEM源高程_m','GEDTM30源高程_m','WGS84经度_deg','WGS84纬度_deg','局部X_m','局部Y_m','位置'])
        for route in routes:
            out.writerows([[route['name'],*row] for row in route['rows']])
    html=(HERE/'terrain-profile.in').read_text('utf-8-sig')
    payload=json.dumps(routes,ensure_ascii=False,separators=(',',':'))
    (OUT/'Wushan-Zijing.html').write_text(html.replace('/*ROUTES*/',payload),encoding='utf-8')


if __name__=='__main__':
    main()
