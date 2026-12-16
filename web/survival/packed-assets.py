# SPDX-License-Identifier: GPL-3.0-only
"""Read packed image data from the pinned Blender release without modifying the source."""
import bpy
import json
from pathlib import Path
import os
import hashlib
root=Path(os.environ['T']).parent/'packed'
root.mkdir(exist_ok=True)
records=[]
for i,im in enumerate(bpy.data.images):
    item={'name':im.name,'source':Path(im.filepath).name,'color':im.colorspace_settings.name,'uses':im.users}
    records.append(item)
    if not im.packed_file:continue
    packed=im.packed_file
    name=(im.name+' '+item['source']).lower()
    item['size']=packed.size
    # Export landscape, building and plant materials only. Other packed
    # artwork and any reference photos stay inside the original file.
    if not any(k in name for k in ('asphalt','grass','brick','forest_ground','mud','soil','rock','paving','pave','ground','plaster','tiles','concrete','roof','wall','bark','trunk','wood','leaf','leaves','沥青','砖','水泥','树皮','树干','草','地面','瓦','石材','路面','石板','灰泥','混凝土','木纹')):
        continue
    suffix=Path(item['source']).suffix.lower()
    if suffix not in ('.jpg','.jpeg','.exr','.png','.tga','.webp','.tif','.tiff'):suffix='.bin'
    item['file']=f'{i:03d}'+suffix
    data=packed.data
    (root/item['file']).write_bytes(data)
    item['sha256']=hashlib.sha256(data).hexdigest()
(root/'manifest.json').write_text(json.dumps(records,ensure_ascii=False,indent=1),encoding='utf-8')
print('Packed textures',len(records),sum('file' in i for i in records),flush=True)
