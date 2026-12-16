# 茶山牌坊近景

[打开同机位对照](exterior-comparison.html)。选择牌坊全景、题字与雀替、抱鼓石、门前花钵、门内花坛、路面井盖或校巴轮胎，拖动分隔线比较。两侧采用相同的镜头、日照、道路、地形与天气，均为 WebGL 实时画面的截图。它能说明模型细节改变，无法验证现场测绘精度。

## 数据和处理范围

游戏的南门近景直接取自 [KevinYoung-Kw 的 Blender 发布页](https://github.com/KevinYoung-Kw/scau-four-seasons/releases/tag/blender-v1.0.0) 中的 `SCAU-Student-Day-R60.1.blend`。本机合并文件大小 3,231,559,227 字节，实测 SHA-256 为 `bc9bc939e5b80fc29a1eb474077338528b49f9887e136f1e98f461f280026364`，与 [R74-J 底本清单](https://github.com/KevinYoung-Kw/scau-four-seasons/blob/2d285f9/src/campus/terrain74/base.json) 一致。只提取下列入口对象，其他建筑、行人与交通仍来自网页图层。

- 牌坊模型使用原项目坐标，按网页石柱基座高程 0.13 米配准。保留各个檐瓦、卷云、莲瓣、浅浮雕、柱头与门额的独立形状，导出时读取倒角修改器及分裂法线。地形仍由游戏的[地形模块](terrain.md)负责。
- 保留 R60.1 的六字金漆题字，共 52,056 个三角面。模型整体上移 8 厘米与网页路面配准，题字沿负 Y 方向移约 6.9 毫米，避免与门额表面相交。
- 保留门前 18 只花钵和 18 组花草、6 只圆形路障与 6 组反光条、4 盏弦月灯及门内花台和时花。
- 网页继承原模型的材质底色，使用自定义着色器模拟花岗石晶粒、基座溅泥、水迹、釉面光泽与金漆。靠近入口时可见的石面深浅和原版 Blender 节点渲染有差异。路灯的夜间照度依照模型的灯头位置估算，未按现场照度校准。
- 近景替换保留原有道路、行人、公交、路牌和标线。游戏在 [routes.js](routes.js) 单独补上花台、花钵和圆球路障的碰撞边界。校方题字和构件均为原项目艺术重建，现场形状、尺寸和颜色仍需逐项核对。

## 数量和精度

| 项目 | 运行时数据 |
| --- | --- |
| 原网页对应构件 | 165,081 个三角面 |
| 近景构件 | 76 个对象，1,533,186 个三角面 |
| 分组 | 54 个相机视锥裁剪组 |
| 网页压缩文件 | `exterior.gz`，5.89 MB |
| 近景位置量化间距 | 牌坊 X 约 0.49 毫米，周边小品 X 约 0.52 毫米，Y、Z 各约 0.24 毫米 |
| 近景法线 | 每个三角面角点独立的三通道有符号 8 位数值 |

量化间距只描述资产存储。精细档在距牌坊中心 64 米以内显示近景，自动档为 46 米，流畅档使用原网页的低面数版本。远景、镜面反射与阴影通道使用低面数版本。原模型图层中其余对象继续按各自距离规则显示。

## 贴地复核

在入口道路的几何网格上做垂直投影，核对物体底部的高度。以下为当地坐标系下的模型读数，单位为米。

| 构件 | 底部 Z | 对应支承面 Z |
| --- | --- | --- |
| 校巴四只轮胎 | 0.129 | 0.1295 至 0.1300 |
| 校巴车壳下缘 | 0.391 | 约 0.130 |
| 门前花钵 | 0.124 | 约 0.130 |
| 圆形路障 | 0.1253 | 约 0.130 |
| 门内花台 | 0.120 | 约 0.130 |
| 石柱与抱鼓石座 | 0.130 | 约 0.130 |
| 弦月灯 | 0.220 | 人行道 0.221 至 0.232 |

校巴轮胎中心的 X 分别为 −123.025 和 −120.755，Y 分别为 −516.620 和 −511.964。车身离地约 26 厘米。保留原车的坐标和结构，在底盘和各轮下补充接触阴影。门内花台、门前花钵、圆形路障、柱脚也使用各自的轮廓估算接触阴影。骑行时按实时倾角和转向角计算前后轮的落点。

原版四只铸铁井盖和路面有重叠，斜视时能看到盖面破碎。按照 [street12.py](../../src/seasons/street12.py) 的中心、外径、条纹间距和提孔位置重建连续盖面，顶面比路面高约 5 毫米，倒角斜入路面。沿用原分组的 344 个三角面，行车高度曲线保持不变。

## 可复算步骤

在仓库根目录执行。需要 Blender 5.3、Node.js、Python 和 NumPy。建模脚本按文件头使用 GPL-3.0-only，网页程序以 MIT 发布。第三方素材和校方标识的权利归各权利人。底图为 [© OpenStreetMap 贡献者，ODbL 1.0](https://www.openstreetmap.org/copyright)。

1. 运行 `node survey_model/unpack.cjs`，解开网页原版分块，供脚本精确定位需要替换的三角面。
2. 在 Blender 中读取经校验的底本，执行 `blender -b SCAU-Student-Day-R60.1.blend --python-exit-code 1 -P web/survival/exterior-export.py`。脚本只在临时场景中计算选定对象，不保存源工程。
3. 运行 `python web/survival/exterior.py`，生成 `exterior.gz`。原始网格及来源清单位于 `exterior-work/`。
4. 运行 `node web/survival/exterior-check.cjs --contacts --source` 复核几何包围盒、六字分布、远近模型互斥、材质、井盖、路面与轮胎的高度。执行 `python web/survival/bundle.py` 重新打包游戏。
5. 需要重新拍摄对照时运行 `node web/survival/exterior-compare.cjs`。需要本机 Edge 和 playwright-core，可通过环境变量 `BROWSER_CHANNEL` 和 `PLAYWRIGHT_CORE` 指定。

另存的 `exterior-source.gz` 是独立检查版本。它用原项目的 `architecture.py`、`paifang11.py`、`gate_finesse.py`、`wear.py`、`aging.py`、`planting_beds.py` 和 `street12.py` 在空场景生成。仓库中的旧脚本缺少原字形轮廓文件，因此这个检查版本直接复用网页已有的 4,194 个金漆字面三角形，缺少贴图的花钵用基础颜色代替。可由 `blender -b --factory-startup --python-exit-code 1 -P web/survival/exterior-source.py` 和 `python web/survival/exterior.py --source` 复算。
