# SPDX-License-Identifier: MIT
"""Refresh the generated data block in fleet-view.js, using survey manifests only."""
from pathlib import Path
import argparse
import json
import math
import struct
import subprocess
import numpy as np
from scipy.spatial import cKDTree

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
BLUE='181b20 1f2328 9fa9b2 526174 252933 161c25 384450 121722 037bdf 056fcb 03b3fa f5fafb e0efef 06191f'
YELLOW='16191d 222326 282a30 535252 202125 313238 777981 121316 ffbe03 1a1b1f bdc1c6 25282b f8f5d8 deecec'
STREET='24242a 484444 ff9617 d00a18 1f2531 262a2e 4b4f52 074684 d71e31 ffe343 82ffcb ff4f30 ffa326 212936 1d3a49 526f7b ffda34'
CLASSIC='252422 666b68 242c29 bcbdb8 211e1a 535752 10a2d3 718d8b e0dcca b62618 d8d7be f8ad24 1c514a d29e2f'


def colors(*codes):
    return [int(key,16) for group in codes for key in group.split()]


def read(layer):
    script="""const {expandCells}=require('./web/src/decoder.js');
    const b=require('node:zlib').gunzipSync(require('node:fs').readFileSync('web/assets/%s.bin.gz'));
    process.stdout.write(Buffer.from(expandCells(b.buffer.slice(b.byteOffset,b.byteOffset+b.length))));"""%layer
    blob=subprocess.check_output(['node','-e',script],cwd=ROOT)
    n=struct.unpack_from('<I',blob)[0]
    groups=json.loads(blob[4:4+n])
    bm=np.frombuffer(blob,np.uint8,offset=n+4).reshape(-1,3,14)
    xyz=bm.view('<i2')[:,:,:3].astype('f')
    paint=bm[:,0,6:9].astype(np.int32)@np.array([65536,256,1],dtype=np.int32)
    starts=np.r_[0,np.cumsum([g[0]//3 for g in groups])]
    for a,b,g in zip(starts,starts[1:],groups):
        xyz[a:b]*=np.array(g[5:8],np.float32)
        xyz[a:b]+=np.array(g[2:5],np.float32)
    return xyz,paint,starts


def intervals(mask):
    return [(int(a),int(b-a)) for a,b in np.flatnonzero(np.diff(np.r_[False,mask,False])).reshape(-1,2)]


def audit(layer,mask,paint):
    # Check every contiguous range by triangle count and the first and last colours.
    ranges=intervals(mask)
    print(layer,len(ranges),'runs',int(mask.sum()),'static triangles')
    return [len(mask),[[i,n,int(paint[i]),int(paint[i+n-1])] for i,n in ranges]]


def extract(source):
    inventory=json.loads((source/'inventory.json').read_text(encoding='utf-8'))
    poses=json.loads((source/'spatial.json').read_text(encoding='utf-8'))
    shared=[name for name,m in inventory.items() if m[7].startswith(('小黄','小蓝'))]
    classic=[name for name,m in inventory.items() if name.startswith(('停驻 · 车列','廊下 · 课间停放','通勤单车','电动自行车')) and m[1]=='MESH']
    assert len(shared)==227
    stations=[]
    slots=[]
    for key in shared:
        row=inventory[key]
        site=row[0][0].removeprefix('借还 · ')
        if site not in stations:
            stations.append(site)
        matrix=poses[key][1]
        x,y,_=poses[key][3]
        # R57's forward local +X, expressed clockwise from campus north.
        yaw=math.atan2(matrix[0][0],matrix[1][0])
        slots.append([round(x,3),round(y,3),round(yaw,5),int(row[7].startswith('小蓝')),stations.index(site)])
    layers={}
    for layer,objects,palette,count in [
            ('urban_near',shared,colors(BLUE,YELLOW),225),
            ('life',classic,colors(CLASSIC),54)]:
        points=np.array([poses[k][3][:2] for k in objects])
        xyz,paint,_=read(layer)
        ix=np.flatnonzero(np.isin(paint,palette))
        d,nearest=cKDTree(points).query(xyz[ix,:,:2].mean(1))
        selected=ix[d<1]
        mask=np.zeros(len(xyz),bool)
        mask[selected]=True
        assert len(set(nearest[d<1]))==count
        assert min(n for _,n in intervals(mask))>=1400
        layers[layer]=audit(layer,mask,paint)
    xyz,paint,starts=read('streets')
    mask=np.isin(paint,colors(BLUE,YELLOW,STREET))
    idx=np.flatnonzero(mask)
    assert idx.min()>=starts[24] and idx.max()<starts[25]
    x=xyz[:,:,0].mean(1)
    idx=idx[np.argsort(x[idx])]
    parts=np.split(idx,np.flatnonzero(np.diff(x[idx])>.044)+1)
    assert len(parts)==10 and sum(0x037bdf in paint[p] for p in parts)==4
    assert len(parts[0])==9741 and x[parts[0]].max()<1213<x[parts[1]].min()
    layers['streets']=audit('streets',mask,paint)
    js=lambda q:json.dumps(q,ensure_ascii=False,separators=(',',':'))
    return '\n'.join(['// BEGIN fleet-extract.py','const fleetRanges={',
                      *[' '+id+':'+js(data)+',' for id,data in layers.items()],'};',
                      'const fleetStations='+js(stations)+';',
                      'const fleetSpots=[',
                      *[' '+js(slots[i:i+5])[1:-1]+',' for i in range(0,len(slots),5)],
                      '];','// END fleet-extract.py'])


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--source',type=Path,default=ROOT/'survey_model/work/R74-full/terrain74')
    parser.add_argument('--check',action='store_true')
    args=parser.parse_args()
    data=extract(args.source)
    target=HERE/'fleet-view.js'
    src=target.read_text(encoding='utf-8')
    a=src.index('// BEGIN fleet-extract.py')
    b=src.index('// END fleet-extract.py')+len('// END fleet-extract.py')
    if args.check:
        assert data==src[a:b], 'Stale fleet data'
    else:
        target.write_text(src[:a]+data+src[b:],encoding='utf-8',newline='\n')
