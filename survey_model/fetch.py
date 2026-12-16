"""Fetch only intersecting COG blocks, retain source georeferencing."""
import io,struct,zipfile,requests,hashlib,json,math
from pathlib import Path
from PIL import Image
import numpy as np
from concurrent.futures import ThreadPoolExecutor
D=Path(__file__).resolve().parent/'data'
D.mkdir(exist_ok=True)
FAB='https://data.bris.ac.uk/datasets/s5hqmjcdj8yo2ibzi9b4ew3sn/N20E110-N30E120_FABDEM_V1-2.zip'
COVER='https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N21E111_Map.tif'
def get(url,a,b):
    for k in range(3):
        try:
            r=requests.get(url,headers={'Range':f'bytes={a}-{b}'},timeout=60)
            r.raise_for_status()
            assert r.headers.get('Content-Range','').startswith(f'bytes {a}-{b}/') and len(r.content)==b-a+1
            return r.content
        except Exception:
            if k==2:raise
def download(name,source,start):
    head=get(source,start,start+131071)
    file=io.BytesIO(head)
    Image.MAX_IMAGE_PIXELS=None
    im=Image.open(file)
    t=im.tag_v2
    print(name,im.size,im.mode,[(k,t.get(k)) for k in (259,317,322,323,33550,33922,34735)],flush=True)
    dx,dy=t[33550][:2];west,north=t[33922][3:5]
    point=t[34735][11]==2
    if point:west-=dx/2;north+=dy/2
    l,r=[int((v-west)/dx) for v in (113.335,113.371)]
    u,b=[int((north-v)/dy) for v in (23.173,23.150)]
    tw,th=t[322],t[323]
    blocks=[j*math.ceil(im.width/tw)+i for j in range(u//th,(b-1)//th+1) for i in range(l//tw,(r-1)//tw+1)]
    print(name,'blocks',blocks,'bytes',sum(t[325][i] for i in blocks),flush=True)
    def block(i):
        pos=t[324][i];return pos,get(source,start+pos,start+pos+t[325][i]-1)
    # Temporary sparse memory file, no other pixels are used.
    out=io.BytesIO(head)
    with ThreadPoolExecutor(5) as pool:
        for pos,data in pool.map(block,blocks):
            out.seek(pos);out.write(data)
    from PIL import TiffImagePlugin
    mosaic=np.zeros((b-u,r-l),dtype='float32' if name=='ground' else 'uint8')
    for i in blocks:
        row,col=divmod(i,math.ceil(im.width/tw))
        a=col*tw;c=row*th
        out.seek(t[324][i]);packed=out.read(t[325][i])
        tags=TiffImagePlugin.ImageFileDirectory_v2()
        for key in (258,259,262,277,284,317,339,322,323):
            if key in t:tags[key]=t[key]
        tags[262]=1;tags[256]=tw;tags[257]=th;tags[324]=(4096,);tags[325]=(len(packed),)
        tmp=io.BytesIO();tags.save(tmp);tmp.seek(4096);tmp.write(packed);tmp.seek(0)
        tile=np.asarray(Image.open(tmp))
        x0=max(a,l);x1=min(a+tw,r);y0=max(c,u);y1=min(c+th,b)
        mosaic[y0-u:y1-u,x0-l:x1-l]=tile[y0-c:y1-c,x0-a:x1-a]
    print(name,mosaic.shape,mosaic.min(),mosaic.max(),flush=True)
    np.save(D/(name+'.npy'),mosaic)
    meta=dict(source=source,window=[l,u,r,b],north=north-u*dy,west=west+l*dx,dx=dx,dy=dy,
              sha256=hashlib.sha256((D/(name+'.npy')).read_bytes()).hexdigest())
    (D/(name+'.json')).write_text(json.dumps(meta,indent=2))
def ground():
    tail=requests.get(FAB,headers={'Range':'bytes=-20000'},timeout=20)
    z=zipfile.ZipFile(io.BytesIO(tail.content))
    item=z.getinfo('N23E113_FABDEM_V1-2.tif')
    assert item.compress_type==0
    offset=int(tail.headers['Content-Range'].split()[1].split('-')[0])+item.header_offset
    h=get(FAB,offset,offset+99)
    assert h[:4]==b'PK\x03\x04'
    download('ground',FAB,offset+30+sum(struct.unpack_from('<HH',h,26)))
if __name__=='__main__':
    with ThreadPoolExecutor(2) as pool:
        jobs=[pool.submit(ground),pool.submit(download,'cover',COVER,0)]
        for j in jobs:
            try:j.result()
            except Exception:
                import traceback
                traceback.print_exc()
                raise

