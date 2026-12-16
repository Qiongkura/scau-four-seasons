# SPDX-License-Identifier: MIT
"""Transcode the Tree Small 02 twig and its cutout mask embedded in R60.1."""
from pathlib import Path
import sys,hashlib,json
from PIL import Image
folder=Path(sys.argv[1])
items=json.loads((folder/'manifest.json').read_text(encoding='utf8'))
def layer(name):
    row=next(t for t in items if t['name']==f'tree_small_02_leaves_{name}.png')
    src=folder/row['file']
    assert hashlib.sha256(src.read_bytes()).hexdigest()==row['sha256']
    return Image.open(src)
sprig=layer('diff').convert('RGB')
sprig.putalpha(layer('alpha').convert('L'))
sprig.save(Path(__file__).with_name('sprig.webp'),quality=91,method=5)
