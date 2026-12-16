# 华农五山校区与实地的差距

目前没有一份已经通过测绘核验的全校模型。Wushan-Web-HD.blend 保留网页几何，Wushan.blend 采用公开地形，两个文件不能互相证明精度。本次核查未更改两份工程。

## 南门与岳洲路

校保卫处的[迎新交通公告](https://bwc.scau.edu.cn/2026/0828/c786a442337/page.htm)区分南门（茶山牌坊门）与西南门。公告里的临时管制不代表常态通行规则。[校方地图](https://www.scau.edu.cn/17991/list.htm)是 110 周年手绘图，只适合参考相对位置，不能据此量取路宽。[综合体育馆设计任务书第 7 页](https://gf.gzggzy.cn/gz1/M00/0C/A1/CsUnsV_PJw-AHmMEAA0zunMcmpU815.pdf#page=7)将项目放在牌坊以东、紫荆路以南、岳洲路以东，描述的地势是建设前的状况。校方[2024 年启用公告](https://www.scau.edu.cn/2024/0704/c1300a379886/page.htm)可核对建设时间。

以模型牌坊横轴 y = −540.1 米为参照。依据 [OSM 进校线](https://www.openstreetmap.org/way/614119176)和[离校线](https://www.openstreetmap.org/way/854849167)，当前网页校准层在这个断面把进校中心线向东移动约 1.43 米、出校中心线向西移动约 1.81 米。这样能穿过模型的门洞。不能据此证明实地需要此偏移，也未移动 HD 版的路面网格。两条线的 7.2 米宽度都取自道路分类估算。

[对照图](output/ground-check.png)沿进门侧 x = −127.7 米向正北取 250 米的直线剖面。起点各自归零，比较网页 campus.gz 的骑行地形与 [FABDEM V1-2](https://doi.org/10.5523/bris.s5hqmjcdj8yo2ibzi9b4ew3sn) 的双线性插值，不是对 Blender 可见路面网格的实测。南门以北 56 米处分别为 −0.19 米和 +0.25 米。150 米处为 +9.47 米和 +2.13 米。1 米输出间隔不提高约 30 米的栅格精度。实地坡度、桥面和路缘仍需独立证据，不能直接取两者平均。

## 校园各层

- 路网按当前 OSM 裁剪结果统计。549 段校内道路、步道和台阶的 width_basis 全为 estimate。另有 5 段校门接入线。碰撞检查排除步行及异层道路，每约 0.25 米按网页骑行逻辑采样。按不同 way 编号统计，346 个受检编号中，原线有 40 个与模型发生冲突，校准后有 38 个。这里只检验数据间是否一致，不代表实地有 38 处封路。详见[清单](output/road-conflicts.csv)。
- 建筑统计限 Wushan.blend 的 272 个普通体块，其中 263 个按类型和面积估高，6 个根据层数推算，3 个有 OSM 高度字段。HD 版的网页分块与真实楼栋不一一对应。可从[广州市综合体育馆规划条件核实图](https://ghzyj.gz.gov.cn/attachment/7/7562/7562688/9520207.pdf)开始核对。主馆地上最高 4 层、副馆 2 层，均有局部降层及地下空间，不能把建筑面积直接转换为建筑高度。
- HD 版 16,839 条植被实例来自网页 forest.gz。公开数据版用 [ESA WorldCover 2021](https://esa-worldcover.org/en/data-access) 的 10 米分类像元表示冠层覆盖。二者都不能当作逐株库存。校方[树木园介绍](https://www.scau.edu.cn/2025/0411/c18764a405794/page.htm)可以校核园区功能和物种多样性，无法定位每一棵树。
- 广州市发布了[实景三维建设进展](https://ghzyj.gz.gov.cn/sjb/xw/gzdt/content/post_10665187.html)及[地形图供图指引](https://ghzyj.gz.gov.cn/zzfw/tzgg/content/post_10155124.html)。后者列出项目条件与申请资料。本次未取得覆盖校区的测量点云、地形图或同一时期的竣工数据。

## 复核

在仓库根目录运行 `node survey_model/audit_roads.cjs`，再运行 `python survey_model/audit.py`。后者需要 NumPy、SciPy、Shapely、Matplotlib 和微软雅黑。详见[剖面数据](output/gate-profile.csv)及 [JSON](output/road-audit.json)。

© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，ODbL 1.0。Neal、Hawker 等，FABDEM V1-2，CC BY-NC-SA 4.0。网页资产来自 KevinYoung-Kw/scau-four-seasons 877cb39。坐标与许可详见 [README](README.md)。
