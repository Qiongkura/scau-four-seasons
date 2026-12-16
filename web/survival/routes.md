# 五山生存版 · 道路和地点核对

公开图源为 [© OpenStreetMap 贡献者，ODbL 1.0](https://www.openstreetmap.org/copyright)。道路底线取自 `web/src/network.json`，建筑轮廓、POI、水域和林地取自 `survey_model/data/base.json`。与[上游 2d285f9 的地形输入](https://github.com/KevinYoung-Kw/scau-four-seasons/tree/2d285f9/src/campus/terrain74/inputs/geo)比对，549 条校内道路、291 栋建筑、10 个水域、38 个地块的 ID 和 xy 一致。坐标原点在东经 113.353°、北纬 23.160°，东为 +X，北为 +Y，单位为米。

## 先看现场能否走通

- **南门**。按[校保卫处指引](https://bwc.scau.edu.cn/2026/0828/c786a442337/page.htm)确认茶山牌坊门。进校线 [614119176](https://www.openstreetmap.org/way/614119176) 和出校线 [854849167](https://www.openstreetmap.org/way/854849167) 沿用网页版门洞配准，分别从 X = −127.7 和 −141.5 通过模型。原始线和门洞存在米级偏差，详见[原项目核查](../../survey_model/REALITY.md)。
- **紫荆桥**。原版两幅 6.64 米桥面已建成，旧平面障碍图把桥下支撑和部分桥面重叠。按 [188244779](https://www.openstreetmap.org/way/188244779) 和 [853584765](https://www.openstreetmap.org/way/853584765) 在桥面中央保留可走带，沿用原有桥面高程。桥口涉及 4 条地面道路。
- **启林南北两岸**。原始图层上有[北侧桥位](https://www.openstreetmap.org/way/896046315)和[南侧桥位](https://www.openstreetmap.org/way/694564812)，原网页对应河面缺少可通行桥板。按这两条线补建桥面、栏杆和支承。7.2 米和 4 米沿用道路分类估宽，桥头各顺延 3 米，抬高 0.44 米并以 9 米长的缓坡连接。室外检查中两条桥中线最大纵坡约 6.9% 和 7.0%。桥形、坡度、材质和栏杆均为模拟。桥外河道保持原有碰撞。
- **教五南侧路口**。原模型下穿通道北侧挡墙横切 [957193804](https://www.openstreetmap.org/way/957193804) 与 [256585675](https://www.openstreetmap.org/way/256585675) 的相接点。按 OSM 接口缩短 24 个挡墙三角面，在模型上留出支路口，保留两端和相邻挡墙。开口宽度为适配现有网格的估计值。
- **两处旧坡道**。[858352688](https://www.openstreetmap.org/way/858352688) 与 [1152354204](https://www.openstreetmap.org/way/1152354204) 原坡度变化大，旧障碍图覆盖了部分铺装。经 `routes.py` 校验，修复的两段轴线均有原始沥青网格连续覆盖，距其他静态障碍的平面投影至少约 2.08 米和 2.09 米。地形平顺后恢复轴线两侧各约 1 米。
- **局部绕行**。另有 31 段使用原 0.5 米障碍栅格求取就近通行线。避开墙面、水域和路边障碍，最大平面偏差约 4.6 米。它们只供游戏步行、地图和路面纹理识别使用。原始 OSM 线保存在每段的 `raw`，原始场景的路面横向位置保持不变。偏离较大的 3 个 ID 为 613986259、1052608578、1152354202，适合后续用实景逐一核对。

## 设施位置

下表为**游戏中门外可以站立的点**。坐标取自公开建筑轮廓、地点标记和原网页模型。视线朝向的是模型入口或临近立面。坐标和门朝向均未实地测量，宿舍只选取代表楼栋。

| 地点 | X, Y | 位置依据 |
| --- | --- | --- |
| 绿榕园 | −376, −98 | [建筑](https://www.openstreetmap.org/way/317102400)及原项目 `r41/green.py` 西北入口 |
| 西园饭堂 | −1204, 464.5 | [建筑](https://www.openstreetmap.org/way/317102401)西侧门廊 |
| 莘园饭堂 | −133, 641.2 | [建筑](https://www.openstreetmap.org/way/613936879)南侧，绕开门前的树 |
| 芷园饭堂 | 740, −430.3 | [建筑](https://www.openstreetmap.org/way/205495147)西侧台阶 |
| 荷园饭堂 | 951, 319 | [建筑](https://www.openstreetmap.org/way/205491391)南侧门廊 |
| 稻香园 | 1220, 634 | [地点](https://www.openstreetmap.org/node/4540665445)及原项目食堂模型南侧 |
| 三角市校园超市 | −343.5, −80 | [建筑](https://www.openstreetmap.org/way/205503559)六边形前坪，进入 R62 超市场景 |
| 校医院北门新院 | −549, 729 | [建筑](https://www.openstreetmap.org/way/1154193763)南面正对模型门廊，地图快照仍有施工标记 |
| 图书馆总馆 | −498, −22 | [建筑](https://www.openstreetmap.org/way/614119184)及原项目南侧台阶 |
| 启林分馆 · A702 | 734, 283 | [自修室](https://lib.scau.edu.cn/2021/0923/c11977a290644/page.htm)在教五七楼，交互点采用教五正面弧形台阶前广场 |
| 泰山分馆 | 798, −623 | [地点](https://www.openstreetmap.org/node/8661957695)北侧 |
| 黑山宿舍 11 栋 | −253, −454 | [建筑](https://www.openstreetmap.org/way/693376766)南侧台阶，朝北 |
| 小五山宿舍 | −629.4, −358 | [宿舍建筑](https://www.openstreetmap.org/way/516062691)北面凹院，朝南，分区为推定 |
| 华山宿舍 6 栋 | −1158.7, 260.5 | [建筑](https://www.openstreetmap.org/way/693341425)南侧门廊，朝北偏东约 3° |
| 泰山宿舍 4 栋 | 852.45, −521.5 | [建筑](https://www.openstreetmap.org/way/205381525)南侧台阶，朝北 |
| 六一区研究生公寓 9 栋 | −4.8, 592 | [建筑](https://www.openstreetmap.org/way/613936875)南侧，避开树干后朝北偏东约 6° |
| 启林南宿舍 35 栋 | 959, 187 | [建筑](https://www.openstreetmap.org/way/1159609635)南侧 |
| 启林北宿舍 56 栋 | 1210, 533 | [建筑](https://www.openstreetmap.org/way/969710179)南侧 |

校医院按[医院迁址公告](https://xyy.scau.edu.cn/2024/0830/c39a383146/page.htm)和[新楼启用报道](https://www.scau.edu.cn/2024/1018/c17646a389332/page.htm)定位到北门新院。六个饭堂的名称可对照[学校招生资料第 6 页](https://cie.scau.edu.cn/_upload/article/files/94/3f/b42a84f94d0e85f51e919c126f47/583d2aaf-b532-41a1-a7e7-423ebf2d0c99.pdf#page=6)。宿舍区可对照[学校报到指引](https://cfb.scau.edu.cn/2022/0817/c19631a427805/page.htm)和[学生公寓服务中心](https://hqglc.scau.edu.cn/shfwzxwxsgyglfwzxw/list.htm)。总馆、启林分馆和泰山分馆的功能可查阅[图书馆简介](https://lib.scau.edu.cn/bggk/list.htm)和[开放安排](https://lib.scau.edu.cn/_t1088/2026/0920/c14190a446453/page.psp)。这些资料可核对地点或功能，无法证明模型门位、房间尺寸和实景完全一致。

黑山、泰山、华山和六一区这四处按网页墙体网格中的双扇门和雨棚对齐，已从落脚点核对画面。小五山老宿舍的网页网格四面均以窗户为主，按原项目 `src/campus/residence.py` 的西北楼北面门位、三步台阶和红陶牌尺寸补建入口，原脚本所引[校方资料](https://scau.edu.cn/2025/0220/c18772a399734/page.htm)可供进一步比对。门扇和颜色采用示意做法，未核实门牌文字。

## 复核步骤

在项目根目录运行 `node web/survival/routes-check.cjs`。它会检查门洞、挡墙处理、原有湖泊与水上走道、补桥坡度、栏杆、全部站点连通性和校正后中心线。初版结果如下。

- 原 349 段同层车行道路，对应 346 个不同的 OSM ID，每隔不超过 0.25 米检查，遇阻 ID 数由 38 降至 0。
- 加上紫荆桥，以不超过 0.02 米间隔再次检查，2,053,587 个中心线样点均可通行。该数值是程序的采样密度，空间精度仍受输入资料和原始障碍栅格限制。
- 从南门坐标 (−127.7, −563.5) 对应的最近栅格按四邻域遍历 0.5 米障碍图，18 个站点均可达。路线长度为模型格网距离，不能当作实地步行里程。
- 生成 `paths.gz` 后可运行 `node web/survival/routes-check.cjs --paths`，逐条检查南门到各点，以及各地点之间的双向步行规划，共 324 条路线。相邻路径点之间每隔不超过 10 厘米复查一次碰撞，共 4,495,018 次。碰撞栅格已纳入南门花台、花钵、球形路障、五号楼前的绿篱和移位路灯。
- 检查覆盖游戏的碰撞判定。它无法证明任意横向位置、所有人行支路、所有立交层或每个可见模型物体均无冲突。

需要重算数据时，先运行 `node survey_model/unpack.cjs`，再用装有 NumPy、SciPy、Shapely 2 的 Python 运行 `python web/survival/routes.py`。它读取模型三角面并仅更新 `routes.js` 的生成数据区。随后运行上述测试，再执行 `node web/survival/paths.cjs` 及 `python web/survival/bundle.py`。
