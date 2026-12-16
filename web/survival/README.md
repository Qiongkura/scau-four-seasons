# 华农生存100天 · 五山校区 v0.2.2

从南门牌坊出发。穿过第 100 天的午夜即为通关。游戏在本机运行，不依赖在线地图服务。第一次打开需解压校园网格、植被和地形，推荐使用开启硬件加速的桌面版 Edge 或 Chrome。

## 开始探索

打开 `web/dist/scau-100.html`，点「开始生存」。向前走到南门中央通道旁的小蓝或单车边，按 R 上车，按住 W 向前骑 25 米可领到一份餐食。接着沿地图橙线和方向箭头去绿榕园，或按 T 赶路。到楼前按 F 进入，向室内菱形标记走近，再按 F 取餐。出门可以去图书馆学技能，傍晚去宿舍休息。宿舍可以直接睡到次日 7 点，睡前看一下饱腹和库存。

[实机巡看](../dist/preview.html) · [11 组环境更新对照](../dist/changes.html) · [南门至芷园高程图](../dist/Wushan-Zijing.html) · [南门构件对照](exterior-comparison.html)

| 操作 | 键盘或触屏 |
| --- | --- |
| 行走、跑步 | WASD，按住 Shift 加速，触屏左侧摇杆推到底加速 |
| 载具 | M → 车辆查车。走到车旁 2.1 米内按 R 上车，再按 R 停车。W 前进，A 和 D 转向，S 减速或倒车，空格刹车。手机靠近后点骑行提示，拖动摇杆 |
| 任务 | J 或左上任务卡。12 项主线可按任意顺序完成，达成自动领奖。每日送餐或送药委托在零点更换，到达目标室内后打开任务手册交付 |
| 赶路 | T 或点击任务卡下方按钮，消耗时间和体力直接抵达已标记设施外。进楼和赶路都会停车 |
| 转身与仰俯 | 按住鼠标或手指拖动，Q 和 E 也可转身 |
| 进入、互动 | F 或点击金色按钮。室内右下角可以直接出门 |
| 校园地图 | M 或点击小地图。列表显示直线距离，选中后另算沿路距离和用时 |
| 背包、物资 | B 打开背包和日志，1 吃饭，2 使用药包 |
| 手电及暂停 | L 切换户外手电，Esc 暂停或关闭菜单。暂停时可切换精细、自动及流畅 |
| 继续游戏 | 在同一浏览器打开同一路径的文件。自动存档依赖浏览器允许本地存储，隐私模式、换路径、清理数据可能使存档失效 |

## 这一版能做什么

- 6 座饭堂、三角市超市、北门校医院、7 处宿舍和 3 处图书馆。从南门步行或骑车都可探索校园。小蓝平路满电约可行驶 4.5 公里，在宿舍过夜充电。脚踏车消耗体力。两车均为第一人称，采用独立车架、前轮转向和车轮滚动动画。上坡减速并额外耗电或消耗体力，夜间骑行自动开灯。
- [车辆和车位](fleet-view.md)按每局种子在候选中抽取。开局南门附近保证有车。下车、进楼、跨天、赶路、读档均保留各车位置和朝向。地图能标记车辆并提供步行路线，无法传送到车旁。载具系统上线前的旧存档在首次继续时补一次车队，原来骑着的车保留。选择「新游戏」会覆盖旧进度。
- 道路移动较快，林地和雨天减速，湖面阻挡通行。地图采用与第一人称相同的碰撞数据，按道路、草地等赋予不同的通行成本。过水走桥。
- 每局生成新的随机种子。食物、药包按地点每天刷新，天气、物资增减、学习加速和体力变化等事件按日抽取。背包最多带 12 份餐食和 8 份药包。饥饿、脱力和室外暴雨损耗生命。
- 每 25 天换季。天气含晴、阴、雾、阵雨、暴雨。平时现实一秒约等于游戏内 2.7 分钟，学习、搜集、赶路和睡眠额外推进时钟。菜单暂停时间。
- 精细档桌面端渲染预算上限约 840 万像素，移动时也保留近景清晰度。增加地面纹理细节、树干涂白、雨天反光和路灯照明。高分辨率下帧率受显卡性能影响，可在暂停菜单切换自动或流畅档。

## 现实依据和偏差

v0.2.2 合入 [上游 v1.2.6](https://github.com/KevinYoung-Kw/scau-four-seasons/tree/84f8cc9) 的建模源码，并从 [ea6c3c1 的网页源码包](https://github.com/KevinYoung-Kw/scau-four-seasons/blob/ea6c3c1/wushan-source.zip) 取出 MIT 许可的 `pack_districts.py` 与 `districts.gz`、`districts.json`。六处细节共 94,204 个三角面，分别是[茶山教工住宅](https://github.com/KevinYoung-Kw/scau-four-seasons/tree/84f8cc9/src/districts/chashan)、[教一南立面、教二北窗墙、木材教学实践基地](https://github.com/KevinYoung-Kw/scau-four-seasons/tree/84f8cc9/src/districts/huashan)、[六一运动场东看台和器材室](https://github.com/KevinYoung-Kw/scau-four-seasons/tree/84f8cc9/src/districts/yanshan)。

模型按游戏原有楼层和场地整体调整高度。跑道与看台共用地坪，地图绕开看台和器材室。旧存档中若有人或车恰好落在新增实体内部，继续游戏时会保留身份和电量，移至相邻空地。上游尚未选入网页的华山泳场和莘园立面未加入。生存版保留本地地形、天气和驾驶程序。上游独立骑行版可通过根目录的 `python wushan.py web` 另行构建。

本版使用 [原网页场景 877cb39](https://github.com/KevinYoung-Kw/scau-four-seasons/tree/877cb39/web)、[R60.1 整校底本和室内分场](https://github.com/KevinYoung-Kw/scau-four-seasons/releases/tag/blender-v1.0.0) 及 [R74-J 复建工具](https://github.com/KevinYoung-Kw/scau-four-seasons/tree/2d285f9/src/campus/terrain74)。游戏保留原网页的多数街景、树木和建筑网格，使用完整工程复算的校道高程、局部台基和补充细部。浏览器使用压缩网格和独立的实时材质。

- [南门近景](exterior.md)取自 R60.1 的 76 件构件。教五 A 座补入原工程双斜柱、幕墙框、钢制栏杆与防滑线。模型以原网页基准配准。
- [校方校园影片](https://zsb.scau.edu.cn/_upload/article/videos/0d/16/78bc67244e82b7ae3639b4feab7e/e3bf1603-8f5c-4d87-9756-b49918ff605b-B.mp4)的 00:19 和 03:45 可参考红砖、绿瓦、楼前台阶和棕榈分布，06:35 可参考行政楼前花树。五号楼体量沿用原项目，按[学校建筑介绍](https://scau.edu.cn/xywhlx/list.htm)与影片调整色彩和前坪绿化，树篱尺寸及间距为估计。叶片贴图从底本中的 [Poly Haven Tree Small 02](https://polyhaven.com/a/tree_small_02) 提取。游戏未打包学校的照片或影片。

- [道路与地点](routes.md)列出坐标、模型入口、补桥、通行线调整和校方资料。31 段局部通行线最大偏移约 4.6 米。教五的高台单独设碰撞，前广场连接七楼分馆。
- [地形与铺装](terrain.md)区分公开高程、模型拟合、可见网格和行走面。南门往北 150 米在旧网页上升 9.47 米，当前约 3.10 米，R74-J 参考约 2.92 米。经体育馆往东的紫荆桥按高出南门 30.55 米设计，未取得桥面实测纵断面。此次更新作用于生存游戏，原始 Blender 档案保持不变。
- [标线和楼前平台](streetfit.md)列出路灯、铺装和植被修正细节。街景参考了[紫荆桥坡道照片](https://static.nfnews.com/content/202407/14/c9076747.html)、[体育馆建成实景](https://www.archiposition.com/items/9628ce9147)、[2026 年春季校园](https://www.scau.edu.cn/2026/0315/c17646a429244/page.htm)、[迎新现场](https://www.scau.edu.cn/2026/0831/c18764a442695/page.htm)、[东区夜景](https://scau.edu.cn/2026/1017/c18013a449097/page.htm)及[停车管理资料](https://spxy.scau.edu.cn/2026/1123/c10713a452272/page.htm)。双黄线、车道箭头与减速标记的尺寸和位置依照片估计。
- [室内依据](rooms.md)逐项列出照片与资料。教五 A702 和三角市超市使用原项目独立分场，莘园、总馆、华山宿舍和北门医院按校方照片搭建主要构件。每个入口通往一个代表性空间，多个地点共用布局。楼梯电梯、其他楼层和整栋内部尚未连通。窗外植被仅为布景，校内树种和单株位置亦未经逐棵调查。
- 这是可玩的公开资料重建，不能作为现实导航。楼前台阶、廊道、桥下层和未采样的人行小径仍可能出现高度或碰撞偏差。无法据此证明整校一比一复原或各机位画质完全一致。

## 本地 Blender 工程

1. `survey_model/work/R60/SCAU-Student-Day-R60.1.blend` 是已核验的 3,231,559,227 字节整校底本。
2. `survey_model/work/R74-full/Wushan-R74.blend` 是把 R74-J 应用到上述底本的整校工程。Blender 5.3.1 独立重开验证得到 13 个场景、30,547 个对象、49 个巡看机位和 196 张内嵌图像。复核 98 组网格与本地生成值相符，丢失对象、外链库和机位不匹配均为零。与上游基准逐项对比，地形高度、94 组网格、12 处水面记录和接缝指纹一致。`meshes.drive`、`meshes.gatefoot`、`meshes.rim`、`meshes.verge`、`moves`、`tracks`、`views` 的指纹不同。上游基准只给出哈希，无法据此量化差值或断言原因。完整报告位于同目录的 `differences.json`、`fingerprint.json` 和 `terrain74/checked/reopen.json`。
3. `web/dist/Wushan-interiors.blend` 内含 18 个独立场景和 56 个机位，顶部切换场景，时间线切到第 1 至 3 帧选机位。前两个场景另有第 4 帧。以上三个工程单独保存，离线游戏不需要 Blender。

复建时按上游说明准备依赖和输入目录，用下列命令在新目录启动。Windows 下脚本会规范化 CSV 行尾，避免空行影响门槛表解析。

~~~sh
python web/survival/rebuild-full.py --source survey_model/work/2d285f9/src/campus/terrain74 --base survey_model/work/R60/SCAU-Student-Day-R60.1.blend --out survey_model/work/R74-full --blender blender
python web/survival/foliage.py survey_model/work/R74-full/packed
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P web/survival/qilin.py -- survey_model/work/R60/SCAU-Student-Day-R60.1.blend
~~~

## 打包和复核

在本项目根目录运行。已有 `paths.gz`、`terrain.gz` 和前述网页资源时，第一行即可打包。重新生成校道路面和通行区域请先读上述两份说明。重建后按顺序重新生成路径图和网页。

~~~sh
python web/survival/bundle.py
python -B web/survival/pack_districts.py src/districts --check
node web/survival/districts-check.cjs
node web/survival/terrain-check.cjs surface
node web/survival/paths.cjs
node web/survival/routes-check.cjs --paths
node web/survival/streetfit-check.cjs
node web/survival/fleet-view-check.cjs --routes
node web/survival/fleet-seeds-check.cjs 2048
node web/survival/rooms-check.cjs
node web/survival/simulation-check.cjs
python web/survival/bundle.py
node web/survival/test-game.cjs
node web/survival/test-journey.cjs
node web/survival/test-bridge.cjs
~~~

浏览器测试需要 Playwright Core 和 Edge。若使用已有本机依赖，可在 PowerShell 设置 `$env:PLAYWRIGHT_CORE=(Resolve-Path 'survey_model/work/node_modules/playwright-core').Path`。另可运行 `python web/survival/bundle.py --lab` 与 `node web/survival/verify.cjs` 单独巡看场景。测试截图位于 `web/dist/checks/`。运行 `python web/survival/bundle.py --zip` 会生成附说明的离线体验包。

本机已检查 349 段地面车行道路，83,526 个路面抽样点均命中网格。岳洲路南段抽样 1,044 点，移动面与可见网格最大高差约 1.8 厘米。紫荆桥中心抽检 981 点，最大高差 5.6 厘米。各车道中心左右 1.9 米处另检 1,962 点，最大高差 6.2 厘米。这些数值只衡量模型内部一致性。模拟测试以 100 组种子分别走完 100 天，车位测试另跑 2,048 局，浏览器另测实际按键、任务、载具、四类室内、存读档及胜负界面。

## 署名

原项目 KevinYoung-Kw。网页客户端代码按 MIT，源代码许可见仓库 `LICENSE-MIT`。地图 © [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)，ODbL 1.0。地形包含 [FABDEM V1-2](https://doi.org/10.5523/bris.s5hqmjcdj8yo2ibzi9b4ew3sn) 改编数据，按 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) 使用，当前游戏包供非商业体验。R74-J 使用 GEDTM30 v1.1 与 Copernicus DEM。其他资产和许可见 [原网页说明](../README.md)、[地形署名](terrain.md)与[上游资料](https://github.com/KevinYoung-Kw/scau-four-seasons/blob/2d285f9/src/campus/terrain74/CREDITS.md)。
