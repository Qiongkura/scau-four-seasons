# SPDX-License-Identifier: MIT
"""Bundle the campus exploration build into one offline file. No CDN or API keys."""
from pathlib import Path
import sys, json, base64
ROOT=Path(__file__).resolve().parent
WEB=ROOT.parent
VERSION='0.2.2'
sys.path.insert(0,str(WEB))
from build import read, encode, LAYERS, constant
def local(name):
    return (ROOT/name).read_text('utf-8-sig')
def bank(tag,data):
    return f'<script type="application/octet-stream" id="{tag}">{data}</script>'
def build():
    lab='--lab' in sys.argv
    parts=['decoder','nav','sun','sprigs','post','markers','petal','bicycle','clock','network','gl','profile']
    js=[read(p+'.js') for p in parts]
    assets=[bank(k,encode(v)) for k,v in LAYERS.items() if k not in ('tune','guideMap') and not (lab and k=='blue')]
    assets.append(bank('twigTex',base64.b64encode((ROOT/'sprig.webp').read_bytes()).decode()))
    for k in (['terrain'] if lab else ['terrain','paths'])+['exterior','rooms','qilin','districts']:
        file=ROOT/(k+'.gz')
        if k in ('exterior','rooms') and not file.exists():continue
        if not lab or file.exists():
            assets.append(bank(k,base64.b64encode(file.read_bytes()).decode()))
    js.append(constant('roadSource',json.loads(read('network.json'))))
    js.append(constant('districtManifest',json.loads(local('districts.json'))))
    js.append(local('districts.js'))
    for p in ['routes','terrain','streetfit','fleet-view','exterior','forecourt','room-design','rooms','interior','lights','environment']:
        if p=='exterior' and not (ROOT/'exterior.js').exists():continue
        if lab and not (ROOT/(p+'.js')).exists():continue
        js.append(local(p+'.js'))
    js.append("const campusRoads="+("buildRoadNetwork" if lab and not (ROOT/'routes.js').exists() else "buildSurvivalRoads")+"(roadSource);")
    if lab:
        js.append(local('pedal.js'))
        title='五山环境核对'
        body='<canvas id="world"></canvas><canvas id="inside" hidden></canvas>'
        css='body{margin:0;background:black}canvas{width:100vw;height:100dvh;position:fixed;inset:0}'
        js.append(local('inspect.js'))
    else:
        title=f'华农生存100天 · v{VERSION} · 校园寻车'
        body=local('game.html').replace('{VERSION}',VERSION)
        if 'id="rideButton"' not in body or 'blueRide' in body or 'pedalRide' in body:
            raise ValueError('Unexpected vehicle controls in survival game')
        css=local('style.css')
        base=json.loads((WEB.parent/'survey_model/data/base.json').read_text(encoding='utf8'))
        js.append(constant('mapShapes',{k:[[[round(x,1),round(y,1)] for x,y in item['xy']] for item in base[k]]
                                       for k in ['boundary','land','sport','buildings','water','context_water','context_buildings']}))
        if (ROOT/'pedal.js').is_file():js.append(local('pedal.js'))
        js.extend(local(p+'.js') for p in ['planner','atlas','simulation','missions','fleet','mobility','main'])
    notice=(WEB.parent/'LICENSE-MIT').read_text(encoding='utf8')
    html='<!doctype html><html lang="zh-CN"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>'+title+'</title><style>'+css+'</style><body>'+body+'\n<!-- '+notice+' -->'+''.join(assets)+'<script>\n"use strict";\n'+'\n'.join(js)+'\n</script></body></html>'
    path=WEB/'dist'/('survey.html' if lab else 'scau-100.html')
    path.parent.mkdir(exist_ok=True)
    path.write_text(html,encoding='utf-8')
    if not lab:
        # Preserve the original file URL for existing saves. Provide a distinct
        # filename for clients which focus an already-open tab on link clicks.
        import shutil
        shutil.copyfile(path,path.with_name(f'scau-100-v{VERSION}.html'))
    print(path, path.stat().st_size)
    if not lab and '--zip' in sys.argv:
        from zipfile import ZipFile, ZIP_DEFLATED
        target=path.with_suffix('.zip')
        with ZipFile(target,'w',compression=ZIP_DEFLATED,compresslevel=6) as archive:
            archive.write(path,'web/dist/'+path.name)
            archive.write(WEB.parent/'LICENSE-MIT','LICENSE-MIT')
            archive.write(WEB/'README.md','web/README.md')
            for f in ['README.md','routes.md','rooms.md','terrain.md','streetfit.md','fleet-view.md','exterior.md','exterior-comparison.html']:
                archive.write(ROOT/f,'web/survival/'+f)
            for f in ['preview.html','changes.html','Wushan-Zijing.kml','Wushan-Zijing.csv','Wushan-Zijing.html']:
                if (WEB/'dist'/f).is_file():
                    archive.write(WEB/'dist'/f,'web/dist/'+f)
            archive.writestr('打开游戏.txt','请先解压，再用 Edge 或 Chrome 打开 web/dist/scau-100.html。\n操作、版本与来源见 web/survival/README.md。含 FABDEM 改编高程，仅供非商业体验。\n')
        with ZipFile(target) as z:
            assert z.testzip() is None
            assert z.read('web/dist/'+path.name)==path.read_bytes()
        print(target,target.stat().st_size)
if __name__=='__main__':build()
