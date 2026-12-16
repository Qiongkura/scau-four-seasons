# SPDX-License-Identifier: GPL-3.0-only
"""Run the upstream R74-J reconstruction and export web geometry from the verified source.
An optional stage name permits resuming a stopped build on the same data and software.
"""
from pathlib import Path
import argparse, os, sys, subprocess, json, shutil
here=Path(__file__).resolve().parent
cli=argparse.ArgumentParser()
cli.add_argument('--source',type=Path,required=True,help="path to the upstream project's src/campus/terrain74")
cli.add_argument('--base',type=Path,required=True)
cli.add_argument('--blender',required=True)
cli.add_argument('--out',type=Path,required=True)
cli.add_argument('--resume',default='')
args=cli.parse_args()
src=args.source.resolve()
sys.path.insert(0,str(src))
import rebuild
assert Path(rebuild.__file__).resolve()==src/'rebuild.py'
out=args.out.resolve()
base=args.base.resolve()
blender=shutil.which(args.blender)
if not blender:raise FileNotFoundError(args.blender)
rebuild.verify(base)
print('R60.1 size and SHA-256 verified',base.stat().st_size,rebuild.BASE['sha256'],flush=True)
if not args.resume:
    if out.exists():raise FileExistsError(out)
    shutil.copytree(src/'inputs',out)
    (out/'arena').mkdir()
    shutil.copyfile(src.parent/'arena/gym.py',out/'arena/gym.py')
work=out/'terrain74'
for source in src.glob('*.py'):
    if source.name not in ('rebuild.py','download.py'):
        shutil.copyfile(source,work/source.name)
target=out/'Wushan-R74.blend'
env=dict(os.environ,T=str(work),DEST='checked',PYTHONUTF8='1',PYTHONHASHSEED='0',SCAU_GROUND_ONLY='0',SCAU_GATE_RAW=str(out/'gate-raw'))
env.pop('PYTHONPATH',None)
env.pop('TARGET',None)
def run(cmd,**kw):
    print('>',*cmd,flush=True)
    subprocess.run([str(arg) for arg in cmd],cwd=work,env={**env,**kw},check=True)
def scene(path,scripts,**kw):
    cmd=[blender,'-b','-t','8','--factory-startup','--disable-autoexec',path,'--python-exit-code','1']
    for name in scripts:cmd+=['-P',name]
    run(cmd,**kw)
def stage(name):
    if name=='extract':
        scene(base,['inventory74.py','extract74.py','anchors.py','inspect_surfaces.py','facade_scan.py',here/'packed-assets.py',here/'exterior-export.py'])
    elif name=='apply74':
        if target.exists():raise FileExistsError(target)
        scene(base,['apply74.py'],TARGET=str(target))
    elif name=='readback':
        scene(target,['readback.py'])
        report=json.loads((work/'checked/reopen.json').read_text(encoding='utf8'))
        rebuild.validate(report)
    elif name in ('audit74','checkmesh'):
        run([sys.executable,'-B','-u',name+'.py','checked'])
    elif name=='compare':
        import compare
        result=compare.fingerprint(work/'checked')
        diffs=list(compare.differences(compare.read(src/'reference.json'),result))
        (out/'fingerprint.json').write_text(json.dumps(result,indent=1,ensure_ascii=False),encoding='utf-8')
        (out/'differences.json').write_text(json.dumps(diffs,indent=1,ensure_ascii=False),encoding='utf-8')
        print('Benchmark differences',len(diffs),diffs,flush=True)
    else:run([sys.executable,'-B','-u',name+'.py'])
plan=['extract']+rebuild.STAGES+['apply74','readback','audit74','checkmesh','compare']
for i in range(plan.index(args.resume) if args.resume else 0,len(plan)):
    # Upstream CSV writers use platform text newlines. On Windows this
    # doubles the CR in the dialect terminator, creating spurious empty rows.
    if os.name=='nt':
        for path in work.rglob('*.csv'):
            csv=path.read_bytes()
            if b'\r\r\n' in csv:path.write_bytes(csv.replace(b'\r\r\n',b'\r\n'))
    (out/'stage.txt').write_text(f'{i} {plan[i]}',encoding='utf-8')
    stage(plan[i])
(out/'stage.txt').write_text('done',encoding='utf-8')
print('Full Blender model',target,flush=True)
