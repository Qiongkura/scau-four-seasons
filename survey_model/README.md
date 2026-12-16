# 华南农业大学五山校区 · 公开数据三维底模

打开 [Wushan.blend](output/Wushan.blend)。工程以米为单位，使用 Blender 5.3.1 生成。相机 01 是全校鸟瞰，02 对着茶山牌坊至紫荆路，03 是历史建筑，04 是行政楼，05 正北向下，06 是牌坊近景。在大纲视图中选中相机，按 Ctrl + 小键盘 0 切换。按小键盘 0 进出相机视角。

## 精度和范围

沿用项目的平面坐标。东向 x = (经度 − 113.353) × 102400，北向 y = (纬度 − 23.160) × 110750。输入为 WGS84 经纬度。竖向使用 FABDEM 米值，未放大或压低全校起伏。工程用 OSM 校界和局部道路缓冲区裁切，边缘留白处没有建模。

- 01 地表以 1 角秒 FABDEM 插值。12 米分格用于三角剖分，不能增加原始测量精度。湖面按湖岸采样中位数找平，地标、体育馆和教四组团等局部台基也做了整平。简化坡面、桥隧净空和路口细节均未经测量。
- 02 道路从 OSM 车道、步道和台阶中心线生成。缺少宽度记录时用项目的分类估值。牌坊附近的车道做了门洞适配，外侧环路只保留局部。桥梁、下穿、台阶仅示意平面走向，原始图层可供核对。
- 03 和 04 是 272 个建筑体块。3 个有 OSM 高度字段，6 个按层数估高，263 个按建筑类型和面积估高。选中对象可查看 OSM ID 和高度依据。未补齐缺少轮廓的建筑，普通建筑没有复原立面和室内。
- 05 地标沿用 [原仓库](https://github.com/KevinYoung-Kw/scau-four-seasons) 的参数化建筑，包括牌坊、行政楼、综合体育馆、教四钟楼及历史建筑群等。它们是原作者估计的几何。门前细节和校名题字取自仓库的网页网格，重新贴合路面和横梁。行政楼浮雕缓存及部分门楣字样未包含。
- 06 树冠以 ESA WorldCover 2021 年树木覆盖像元为依据，避开建筑、道路和水体，像元内树冠形状与位置为示意。不能用树冠数量推算实际株数。局部仍可能出现树冠相交、坡地与基座交叠等现象。
- 90 和 91 为默认隐藏的参照层。可在大纲视图打开对应集合的显示器开关，单独查看未经整平的 10,790 个高程点构成的网格和 554 段原始道路曲线。校界内有 2,916 个高程样点，范围约 15.0 至 57.7 米。数据源时间不同，不能视为同日实测。本项目不适于工程放样或实地导航。

## 来源和许可

- Jeff Neal、Laurence Hawker 等，University of Bristol，[FABDEM V1-2](https://doi.org/10.5523/bris.s5hqmjcdj8yo2ibzi9b4ew3sn)，N23E113。地形数据及其裁剪、插值和改编按 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) 使用。仅限非商业用途，共享改编成果需遵守同方式共享条款。
- © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium. [WorldCover 2021 v200](https://esa-worldcover.org/en/data-access)，N21E111，CC BY 4.0。按校界裁剪并转换为地表类别和树冠示意。
- © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，[ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)。2026-12-15 获取，关系 12384400，坐标已换算为局部米制并分割道路。data/base.json 保留来源及 SHA-256。
- KevinYoung-Kw / SCAU Four Seasons，基于 877cb39 的建筑脚本及网页资源。各模块和标识的权利沿用原仓库声明。以上来源的许可各自适用。

## 重建

在仓库根目录使用 Python 3.10+、NumPy、SciPy、Shapely 2.1 及 GEOS 3.10+，另需 Node.js 和 Blender 5.3。工作目录下的 data 已含本次裁剪结果，常规重建无需联网。可选的 fetch.py 使用 Pillow 和 requests 重新提取两个公开栅格，来源及地理变换记录在 data/*.json。OSM 解析入口为 src/campus/geo/parse_osm.py。

```sh
python survey_model/prepare.py
node survey_model/gate.cjs
blender -b --factory-startup --python-exit-code 1 -P survey_model/assemble.py
blender -b survey_model/output/Wushan.blend --python-exit-code 1 -P survey_model/preview.py
```

preview.py 检查高程、对象边界和外部依赖，再渲染 6 个机位。支持在命令末尾添加 `-- gpu overview gate arch` 使用 OptiX 渲染指定机位。

## 单独打开地标

用 `blender -b --factory-startup --python-exit-code 1 -P survey_model/buildings.py` 导出 13 个地标文件和原仓库 demo_five.py 生成的五号楼分层示例。脚本逐个重开检查，并将结果写入 output/buildings.zip。独立地标沿用校园朝向，已把包围盒底面中心平移至原点，原位置保存在场景自定义属性中。茶山牌坊门保留校名题字，省去地面标线和花钵。五号楼分层版沿用作者的原始坐标和机位。
