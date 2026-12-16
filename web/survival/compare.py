# SPDX-License-Identifier: MIT
"""Embed co-located lab frames in an offline comparison viewer."""
from pathlib import Path
import base64,json
dist=Path(__file__).resolve().parents[1]/'dist'
pairs=[
 ('zijing','紫荆桥夜景','从桥面东望芷园，注意远处路面和跑道。旧版下桥后又突然上坡，新版从桥顶向东持续下降。'),
 ('eastday','紫荆桥日景','同一机位改为白天，观察护栏、桥面和两侧地形的衔接。'),
 ('gym','综合体育馆','从体育馆前向东望。南门至桥顶按约 30.55 米高差设计，实际桥面标高尚未核实。'),
 ('approachW','西引道','桥前的双黄线、直行箭头和减速色块直接画在沥青上，位置根据照片估计。'),
 ('highE','东引道俯视','两侧运动场按水平平台校正。对照跑道、球场与坡路的相对高度。'),
 ('greenGate','绿榕园','观察路缘和树根。红砖前坪和灰色通道沿地面铺设，取消斜插进路面的旧板。'),
 ('rampView','三角市侧坡','补齐悬空的坡道底部与平台裙墙，移开铺装内的树木。'),
 ('marketSteps','三角市台阶','从下层前坪望向平台，补齐四级踏步。静态车辆已从底图中移除。'),
 ('pearl','珠江路夜雨','路旁原来悬浮的浅色长条归回灯柱上方。雨夜可以看到地面灯光。'),
 ('yue','岳洲路','虚线和沥青共用路面深度，随起伏贴合。留意左侧灯柱和路边的树干。'),
 ('lamp','入校夜景','对照路灯、夜间路面与树荫细节。')]
def picture(name):
    return 'data:image/jpeg;base64,'+base64.b64encode((dist/'checks'/(name+'.jpg')).read_bytes()).decode()
frames=[[key,title,info,picture('old-'+key),picture(key)] for key,title,info in pairs]
html="""<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>同机位对照 · 五山校区</title>
<style>
*{box-sizing:border-box}body{background:#0d211f;color:#f4f5ec;font:15px/1.6 system-ui,"Microsoft YaHei",sans-serif;margin:0}
main{max-width:min(1480px,157vh);padding:24px 4vw;margin:auto}header,.tools,nav,aside{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
header,.tools{justify-content:space-between;margin:0 0 16px}a{color:#f7d38a;text-underline-offset:5px}
h1{font-size:clamp(21px,2.4vw,29px);margin:0}small{color:#9fbbb1}figure{margin:0;position:relative;aspect-ratio:1260/676;border-radius:9px;overflow:hidden;background:#172f2b;--cut:38%}
img{position:absolute;inset:0;width:100%;height:100%}#before{clip-path:inset(0 calc(100% - var(--cut)) 0 0)}
i{position:absolute;left:var(--cut);height:100%;width:2px;background:#fff9e1;box-shadow:0 0 3px #000}i::before{position:absolute;top:50%;left:1px;transform:translate(-50%,-50%);background:#fff9e1;color:#183932;content:"◂ ▸";border-radius:50%;width:38px;line-height:38px;text-align:center;font:700 18px/38px system-ui}
input{position:absolute;inset:0;width:100%;height:100%;margin:0;cursor:ew-resize;opacity:0}figure:focus-within{outline:3px solid #f8d586}label{position:absolute;top:12px;left:12px;font-weight:bold;background:#0d211fcc;padding:3px 12px;border-radius:4px}label.r{left:auto;right:12px;color:#ffe3a4}
.tools{margin-top:16px}article{flex:1 1 355px}strong{font-size:19px}p{color:#bfd1cb;margin:0}
button{background:#1b3932;color:inherit;font:inherit;border:1px solid #365349;border-radius:6px;padding:6px 12px;cursor:pointer}
button:hover,button[aria-pressed=true]{background:#f9d687;border-color:transparent;color:#112f29}nav{gap:7px;border-top:1px solid #ffffff25;padding:16px 0}aside{gap:5px}
@media(max-width:640px){main{padding:16px}body{font-size:13px}button{padding:6px 9px}label{font-size:11px;padding:2px 6px}i::before{font-size:14px;width:29px;line-height:29px}}
</style>
<main><header><div><small>华农生存 100 天　/　五山校区</small><h1>校园环境 · 同机位对照</h1></div><aside><a href="Wushan-Zijing.html">查看高程</a>　<a href="preview.html">实机巡看</a>　<a href="scau-100.html">进入游戏 ↗</a></aside></header>
<figure><img id="after" alt="新版"><img id="before" alt="旧版"><label for="slider">旧版</label><label for="slider" class="r">新版</label><i></i><input type="range" min="0" max="100" value="38" id="slider" aria-label="拖动比较，向左查看新版"></figure>
<div class="tools"><article aria-live="polite"><strong></strong><p></p></article>
<aside><button data-pct="100">只看旧版</button><button data-pct="50">对照</button><button data-pct="0">只看新版</button></aside></div>
<nav></nav><small>在图上左右拖动分界线。两版使用相同平面坐标、离地高度、朝向、天气和时间。场景核对模式不显示任务界面和本局车辆。</small></main>
<script>
const pairs=FRAMES,$=s=>document.querySelector(s),slider=$('#slider');
function slide(v){
 slider.value=v;
 $('figure').style.setProperty('--cut',v+'%');
 $('label').hidden=v<16;$('.r').hidden=v>84;
 document.querySelectorAll('[data-pct]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.pct==v));
}
function show(n){
 const [key,name,caption,oldPic,pic]=pairs[n];
 $('#before').src=oldPic;$('#after').src=pic;$('strong').textContent=name;$('p').textContent=caption;
 document.querySelectorAll('nav button').forEach((b,j)=>b.setAttribute('aria-pressed',n===j));
 slide(38);
}
slider.oninput=()=>slide(+slider.value);
document.querySelectorAll('[data-pct]').forEach(b=>b.onclick=()=>slide(+b.dataset.pct));
pairs.forEach(([key,t],n)=>{let b=document.createElement('button');b.textContent=t;b.onclick=()=>show(n);$('nav').append(b)});
show(Math.max(0,pairs.findIndex(a=>a[0]===location.hash.slice(1))));
</script></html>"""
(dist/'changes.html').write_text(html.replace('FRAMES',json.dumps(frames,ensure_ascii=False)),encoding='utf8')
print('Matched views:',len(pairs))
