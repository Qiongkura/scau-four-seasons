# SPDX-License-Identifier: MIT
"""Independent checks on the offline profile. No Google Earth data is read.

Use source raster geotags and SciPy instead of the exporter's manual
interpolator. Horizontal offsets are sensitivity tests, not error estimates.
"""
import csv
from pathlib import Path
import xml.etree.ElementTree as ET
import numpy as np
from scipy.ndimage import map_coordinates
from PIL import Image

ROOT=Path(__file__).resolve().parents[2]
DIST=ROOT/'web/dist'
WORK=ROOT/'survey_model/work'
FAB=np.load(ROOT/'survey_model/data/ground.npy').astype(float)
# Source N23E113_FABDEM_V1-2.tif pixel (0,0) is a sample at (113,24).
# The local crop begins at (1206,2977), preserving each original sample.
assert FAB.shape==(83,130) and np.isfinite(FAB).all() and np.all(FAB!=-9999)
tiff=next(WORK/p/'terrain74/refs/gedtm30.tif' for p in
          ['R74-full','R74-ground','2d285f9/src/campus/terrain74/inputs']
          if (WORK/p/'terrain74/refs/gedtm30.tif').exists())
with Image.open(tiff) as im:
    GED=np.array(im,dtype=np.float64)
    assert np.all(GED!=float(im.tag_v2[42113]))
    assert np.allclose(im.tag_v2[33550][:2],[.00025,.00025])
    assert np.allclose(im.tag_v2[33922][3:5],[113.33,23.178])
    assert im.tag_v2[34735][11]==1  # RasterPixelIsArea
    assert float(ET.fromstring(im.tag_v2[42112]).find("./Item[@role='scale']").text)==.1
    GED*=.1
print('nodata checks passed; crop bounds in m',FAB.min(),FAB.max(),GED.min(),GED.max())


def sample(k,xy):
    lon=113.353+xy[...,0]/102400
    lat=23.16+xy[...,1]/110750
    if k==0:
        i=(24-lat)*3600-2977
        j=(lon-113)*3600-1206
        raster=FAB
    else:
        i=(23.178-lat)*4000-.5
        j=(lon-113.33)*4000-.5
        raster=GED
    values=map_coordinates(raster,[i,j],order=1,mode='constant',cval=np.nan)
    assert np.isfinite(values).all()
    return values


# Coordinates retrieved from the public OSM source ways.
controls=np.array([[113.3517383,23.1551244], [113.3560418,23.1555995],
                   [113.3584199,23.1556317], [113.3560366,23.1556615],
                   [113.3584253,23.1556821]])
rows=list(csv.reader((DIST/'Wushan-Zijing.csv').open(encoding='utf-8-sig')))[1:]
features=ET.parse(DIST/'Wushan-Zijing.kml').findall('.//{*}LineString')
assert len(features)==2
for index,lane in enumerate(['南幅','北幅']):
    points=[r for r in rows if r[0]==lane]
    values=np.array([q[1:11] for q in points],dtype='d')
    d,game,rf,rg,f,g,lon,lat,x,y=values.T
    coords=np.c_[x,y]
    labels=[q[-1] for q in points]
    kml=features[index]
    assert kml.find('{*}altitudeMode').text=='clampToGround'
    line=[p.split(',') for p in kml.find('{*}coordinates').text.split()]
    assert np.array_equal(np.array(line,float),np.c_[lon,lat])
    key=[labels.index(name) for name in ('南门','西桥头','东桥头')]
    picked=np.c_[lon,lat][key]
    control=controls[[0,1+index*2,2+index*2]]
    error=np.linalg.norm((picked-control)*[102400,110750],axis=1)
    assert error.max()<.02
    print(lane,'OSM plan mismatch m',np.round(error,4))
    top=labels.index('模型桥顶')
    for k,src in enumerate(('FABDEM','GEDTM30')):
        z=sample(k,coords)
        err=max(abs(z-[f,g][k]))
        assert err<.00075
        low,high=np.argmin(z),np.argmax(z)
        print(src,'max rounding residual',round(err,6))
        for label,j in [('low',low),('high',high),('gate',0),('crest',top)]:
            print(label, 'd x y src rel',np.round([d[j],x[j],y[j],z[j],z[j]-z[0]],3))
        for radius in (20,40):
            grid=np.arange(-radius,radius+.1,.5)
            offsets=np.stack(np.meshgrid(grid,grid),-1).reshape(-1,2)
            offsets=offsets[np.linalg.norm(offsets,axis=1)<=radius]
            q=sample(k,coords[[0,top],None,:]+offsets[None,:,:])
            rel=q[1]-q[0]
            print(radius,'m min/max by shifting both points',np.round([rel.min(),rel.max()],3),
                  'or independently',np.round([q[1].min()-q[0].max(),q[1].max()-q[0].min()],3),
                  'gate',np.round([q[0].min(),q[0].max()],3),'top',np.round([q[1].min(),q[1].max()],3))
