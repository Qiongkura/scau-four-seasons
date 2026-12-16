# SPDX-License-Identifier: MIT
"""Bake only reviewed district parts. Usage: python3 pack_districts.py <repo>/src/districts --check
Sources are the same local-metre mesh collectors used by the district Blender assembler.
"""
from __future__ import annotations

import argparse
import csv
import gzip
from hashlib import sha256
import importlib.util
import json
from math import dist, hypot
from pathlib import Path
import struct
import sys

HERE = Path(__file__).resolve().parent
APPROVED = {
    'chashan-north': ('8c70f840-59f0-46bb-a9aa-939b605e7554', 6.31878782398784),
    'huashan-wood': ('371878330', 8.86526906587423),
    'huashan-teach1': ('614119192', 9.99905961573933),
    'huashan-teach2': ('362332924', 8.8),
    'yanshan-liuyi': ('liuyi', 3.1),
    'yanshan-store': ('liuyi', 3.1)
}
def digest(data):
    return sha256(data).hexdigest()

def source(root):
    spec = importlib.util.spec_from_file_location("wushan_scene", root / "scene.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module

def layers(module):
    result = module.MeshCollector()
    for region in sorted({k.split('-')[0] for k in APPROVED}):
        result.add(region)
    return result.sites

def triangles(site, module):
    # All faces in the collector are triangles or convex polygons.
    for part in site['parts']:
        mat = part['material']
        paint = module.color(mat)
        glass = mat == 'glass' or '分扇玻璃' in part['name']
        rgba = bytes((*paint, 6 if glass else 0))
        for face in part['faces']:
            a = part['verts'][face[0]]
            for j in range(2, len(face)):
                b,c = (part['verts'][face[k]] for k in (j-1, j))
                n = module.cross(module.sub(b,a),module.sub(c,a))
                length = hypot(*n)
                if length < 1e-10:
                    raise ValueError('Degenerate face in '+part['name'])
                yield (a,b,c), rgba + bytes(round(v*127/length)&255 for v in n)

def encode(sites, module):
    chunks,meta,counts = [], [], {}
    for key,(pad,z) in APPROVED.items():
        site = sites[key]
        if site['pad'] != pad:
            raise ValueError('Check base for '+key)
        points = [v for p in site['parts'] for v in p['verts']]
        centre,scale = [],[]
        for axis in zip(*points):
            lo,hi = min(axis),max(axis)
            centre.append((lo+hi)*.5)
            scale.append(max(0.00005,(hi-lo)/65530))
        # Quantize once relative to one centre per structure. Duplicated
        # edges are bit-identical even when adjacent materials differ.
        data=bytearray()
        for face,style in triangles(site,module):
            for p in face:
                data.extend(struct.pack('<3h',*(round((p[i]-centre[i])/scale[i]) for i in range(3))))
                data.extend(style)
                data.append(0)
        n=len(data)//14
        counts[key] = dict(name=site['name'], base=z, pad=pad, triangles=n//3,
                           sha256=digest(data), maxErrorMm=round(500*hypot(*scale),3))
        r=max(dist(centre,p) for p in points)+.01
        world=[centre[0],centre[1],centre[2]+z]
        meta.append([n,0,*world,*scale,*world,r])
        chunks.append(data)
    header=json.dumps(meta,separators=(',',':')).encode('ascii')
    buf=b''.join(chunks)
    split=b''.join(buf[i::14] for i in range(14))
    return struct.pack('<4sI',b'DS01',len(header))+header+split,counts

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('districts',type=Path)
    parser.add_argument('--pads',type=Path,help='R74.4 terrain74/model/pads.csv')
    parser.add_argument('--out',type=Path,default=HERE)
    parser.add_argument('--check',action='store_true',help='Compare source geometry with this bundle, no writes')
    args=parser.parse_args()
    module=source(args.districts)
    if args.pads:
        with args.pads.open(encoding='utf-8-sig') as fh:
            rows={r[0]:r[-1] for r in csv.reader(fh)}
        for k,(pad,z) in APPROVED.items():
            if pad!='liuyi' and abs(float(rows[pad])-z)>.0005:
                raise SystemExit('Ground plane changed, recheck '+k)
    result=layers(module)
    buf,report=encode(result,module)
    stamp=dict(format='DS01',terrain='R74.4',sites=report)
    archive=args.out/'districts.gz'
    index=args.out/'districts.json'
    if args.check:
        prior=json.loads(index.read_text(encoding='utf-8'))
        for name in sorted(set(report)|set(prior['sites'])):
            if report.get(name)!=prior['sites'].get(name):
                print('Geometry changed:',name)
        if prior!=stamp or gzip.decompress(archive.read_bytes())!=buf:
            raise SystemExit('District geometry changed. Review before publishing.')
    else:
        args.out.mkdir(exist_ok=True,parents=True)
        archive.write_bytes(gzip.compress(buf,compresslevel=9,mtime=0))
        index.write_text(json.dumps(stamp,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print('OK',len(report),'sites,',sum(a['triangles'] for a in report.values()),'triangles,',archive.stat().st_size,'compressed bytes')
    print('Not in this layer:',', '.join(sorted(set(result)-set(report))))

if __name__=='__main__':
    sys.dont_write_bytecode=True
    main()
