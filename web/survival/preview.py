# SPDX-License-Identifier: MIT
"""Offline contact sheet from real browser captures, with no external dependencies."""
from pathlib import Path
import json,base64
dist=Path(__file__).resolve().parents[1]/'dist'
shots=[
 ('gateHD','南门牌坊','原项目 R60.1 的 76 件构件。网页近景使用高精度网格，远景和阴影保留较轻的模型。'),
 ('play','南门出发','南门中央通道两侧各有一辆车。沿提示步行到车旁，按 R 骑行。骑满 25 米可获得餐食。'),
 ('fleet-map','停车位置','M 打开地图，切换到「车辆」。车位只在开局时抽取，选择车辆可查看步行路线。'),
 ('at-bike','走到车旁','进入 2.1 米范围并且中间没有阻挡，按 R 或点骑行提示。'),
 ('ride','小蓝电动车','W 加速，A 和 D 转弯，空格刹车。回宿舍过夜可充满电。'),
 ('pedal','脚踏单车','带前筐和车铃的通勤车，用体力骑行。左上任务卡显示当前进度。'),
 ('parked','停车','按 R 下车，这辆车留在你停下的位置。下次读档可在原地找到。'),
 ('tasks','任务手册','按 J 查看主线和当天委托。截图中的地点和库存由本局种子决定。'),
 ('yue','岳洲路','道路虚线并入路面材质，在坡道上跟随路面。'),
 ('gym','紫荆路','从综合体育馆西侧看向紫荆桥，桥顶比南门高约 30.55 米。该高差为游戏设计值。'),
 ('riding-up','西侧上桥','实机上坡时速度表会标出纵坡。根据实景照片补画双黄线、减速带和箭头。'),
 ('riding-down','桥东下坡','望向芷园。用同一条连续坡线调整桥面、桥头和护栏。'),
 ('riding-night','夜间下桥','夜间骑行自动开灯，车灯随转向照亮坡面。'),
 ('greenGate','绿榕园','重新铺设饭堂前的红砖前坪和步行通道，保留路缘与草地。'),
 ('marketSteps','三角市西平台','补齐坡道的墙脚，增加四级踏步，入口前保留通行空间。'),
 ('pearl','珠江路夜雨','对齐灯具和灯杆，夜景按路灯实际模型位置照亮道路。'),
 ('fiveAfter','五号楼','按模型台阶与草地重新对齐铺砖，将通道里的路灯移到草坪。屋面色调和绿化参考校方视频。'),
 ('adAfter','行政楼','台阶和前坪作为整体保留，画面使用春季光照。'),
 ('qAfter','教五前广场','修补弧形踏步的上表面。游戏入口直接切换到七楼 A702。'),
 ('ref-lib-q','教五 A702 自修室','来自 R63 独立分场，22 张桌子、88 个座位，保留书包和隔板。'),
 ('ref-market','三角市校园超市','来自 R62 超市分场。游戏版本补建了围护墙、地面和灯光。'),
 ('goods','商品陈列','商品正面与价签从模型烘焙。陈列及价格未经实地核对。'),
 ('ref-library','图书馆总馆','参照华农图书馆照片搭建阅览桌、座椅、顶灯和立柱。房间比例为估算。'),
 ('ref-xin','莘园饭堂','参照学校暑期工程实拍搭建格栅灯、吊顶和木饰面。只展示代表性就餐区。'),
 ('ref-hua','华山宿舍','参照学校实拍搭建护栏床架、浅蓝柜体和学习区。平面尺寸为估算。'),
 ('ref-hospital','北门校医院','参照新楼启用时的室内照片搭建护士站和导医台，候诊区为推定布局。'),
 ('night','南门夜雨','游戏内的夜间照明和暴雨效果。')]
rows=[[n,t,d,base64.b64encode((dist/'checks'/(n+'.jpg')).read_bytes()).decode()] for n,t,d in shots]
out="""<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>五山实机巡看 · 华农生存100天</title>
<style>
*{box-sizing:border-box}body{margin:0;color:#fbf9eb;background:#0e211e;font:15px/1.62 "Microsoft Yahei",sans-serif}main{max-width:1450px;padding:2.4vh 3vw;margin:auto}header,section,nav{display:flex;align-items:center;gap:12px}header{justify-content:space-between;margin-bottom:16px}a{background:#f9d68b;color:#1c392f;text-decoration:none;font-weight:bold;border-radius:8px;padding:9px 17px}small{color:#f9d68b;letter-spacing:.13em}h1{margin:0;font-size:clamp(19px,2.1vw,26px)}figure{margin:0;text-align:center;background:#071815;border-radius:10px;overflow:hidden}img{display:block;width:100%;max-height:67vh;object-fit:contain}section{margin:14px 0}article{flex:1}p{margin:0;color:#cad8cb;font-size:14px}b{font-size:18px}button{cursor:pointer;font:inherit;border:1px solid #fff3;background:#19352f;color:#edf6ef;border-radius:8px;padding:7px 13px;white-space:nowrap}button:hover,button[aria-current=true]{background:#ffdb94;color:#172e25}nav{overflow:auto;padding-bottom:12px;scrollbar-color:#47665d transparent;gap:6px}section button{font-size:22px}footer{color:#9cb0a9;font-size:12px}@media(max-width:580px){main{padding:20px 12px}p{font-size:13px}small{letter-spacing:.03em}a{padding:8px 12px}section{gap:8px}section button{padding:6px 8px}}
</style><main><header><div><small>华农生存 100 天　/　五山校区</small><h1>游戏实机巡看</h1></div><a href="scau-100.html">进入游戏 ↗</a></header><figure><img id="shot" alt=""></figure><section><button id="back" aria-label="上一张">‹</button><article><small id="num"></small>　<b id="place"></b><p id="desc"></p></article><button id="next" aria-label="下一张">›</button></section><nav></nav><footer>使用左右方向键切换照片。全部为浏览器实机画面，室外使用 R74-J 和网页数据，室内采用独立场景。部分布局和尺寸根据公开资料估算。</footer></main>
<script>
const images=DATA,nav=document.querySelector('nav'),el=id=>document.getElementById(id);
let index=0;
images.forEach(([n,t],i)=>{let b=document.createElement('button');b.textContent=t;b.onclick=()=>show(i);nav.append(b)});
function show(i){index=(i+images.length)%images.length;let [n,t,d,pic]=images[index];el('shot').src='data:image/jpeg;base64,'+pic;el('shot').alt=t;el('place').textContent=t;el('desc').textContent=d;el('num').textContent=String(index+1).padStart(2,'0')+' / '+images.length;
Array.from(nav.children).forEach((b,j)=>b.setAttribute('aria-current',String(j===index)));
nav.children[index].scrollIntoView({block:'nearest',inline:'nearest'});}
el('back').onclick=()=>show(index-1);el('next').onclick=()=>show(index+1);
onkeydown=e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();show(index+(e.key==='ArrowLeft'?-1:1))}};
show(Math.max(0,images.findIndex(s=>s[0]===location.hash.slice(1))));
</script></html>"""
(dist/'preview.html').write_text(out.replace('DATA',json.dumps(rows,ensure_ascii=False)),encoding='utf8')
print('Real-time game captures:',len(shots))
