# 五山 · 原网页静态场景

Wushan-Web-HD.blend 直接转自 KevinYoung-Kw/scau-four-seasons 的 web/assets（877cb39）。打开后默认相机 06 为牌坊前透视。相机 01 对准牌坊，02 查看进门道路，03 是全景，04 正北俯视，05 对准五号楼。选中相机后按 Ctrl + 小键盘 0 切换。使用 F12 渲染，实体视图中的透明叶片会显示为面片。

按原始分块保留 10 组静态网格和 RGB 颜色，web_kind 保存网页的材质编号。分块与楼栋不一一对应。树木来自 forest.gz，沿用项目的树种编号、位置和尺寸数据，门区约 151 米内的普通树木使用原网页 shoots.gz 生成的四种近景树冠，其他位置用远景树冠。棕榈使用原网页的细分树叶，花色近似春季，夏冬季附加物另放在隐藏集合。保留网页本身的局部高程，不能把这个 Z 坐标当作海拔。这里未叠加新的路网或高程。

静态网格按原网页逐面着色，地面、建筑和近景细节还导入了网页的法线。使用 color.webp 和 bump.webp 重新投射草地、路面、瓦面和砖墙，纹理已内嵌。按 F12 查看实际材质、光影和透明叶片。原工程未公开。转出的模型用于检查原网页几何，未移植网页着色器、距离剔除、实时季节、骑行、车辆或碰撞逻辑。光照、树叶透明度、水面、材质与网页有差异。车辆工程可在原仓库 models 文件夹单独打开。原仓库和来源见 https://github.com/KevinYoung-Kw/scau-four-seasons 。

在项目根目录运行下面的命令重建，使用 Node.js 和 Blender 5.3.1。

    node survey_model/unpack.cjs
    blender -b --factory-startup --python-exit-code 1 -P survey_model/web_scene.py
    blender -b survey_model/output/Wushan-Web-HD.blend --python-exit-code 1 -P survey_model/web_check.py

最后一条命令会检查静态三角面的顶点坐标、分块颜色样本和外部文件依赖，渲染入口透视和前两个机位。可在命令末尾加 `-- gpu` 使用 OptiX。

## 同机位验证

两个引擎使用春季 09:20 的太阳方向及同一透视机位。浏览器使用原网页的 WebGL 渲染器，Blender 用 Cycles 单独渲染，两张图均为静态输出，不能用来推断所有角度的画质。对照页位于 output/compare.html。参考图取自原始 web/dist/original.html，若无则使用本地构建结果并关闭路网叠加。重建对照页需要 Edge 与 Playwright Core。

    npm install --prefix survey_model/work --no-audit --no-fund --ignore-scripts playwright-core
    node survey_model/reference.cjs 560
    Copy-Item survey_model/compare.html survey_model/output/compare.html

门下有两个与沥青面重合的底板三角形，保留原网格并用几何节点修改器隐藏重复面。匾面有一条细长三角形误用了石材颜色，单独用匾面材质覆盖。原始 RGB 属性和坐标仍保留。地标近景按牌坊附近优化，校园其他区域的远景树木、玻璃、湖水与网页效果有差别。

资料与署名见原仓库 web/README.md。

