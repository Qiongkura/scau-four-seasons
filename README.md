<p align="center">
  <picture id="华农四季数字校园">
    <source media="(prefers-color-scheme: dark)" srcset="docs/cover-dark.jpg">
    <img src="docs/cover.jpg" width="100%" alt="华农四季数字校园 · 行政楼、五号楼、牌坊门与惠泽亭">
  </picture>
</p>

<h1 align="center">华农五山校区 · 游戏与建筑作品集</h1>
<p align="center">
  <a href="#启动游戏">生存 100 天</a>　·　<a href="#建筑模型">建筑图集</a>　·　<a href="#骑小蓝">在线骑行</a>　·　<a href="#整校与工具">复建整校</a>　·　<a href="#建模进度">查楼栋</a>　·　<a href="#使用与商用">许可</a>
</p>

从南门牌坊骑到绿榕园，去教三看天井，再回华山宿舍。这个仓库收录了 **Qiongkura** 在[华农四季数字校园](https://github.com/KevinYoung-Kw/scau-four-seasons)基础上制作的离线游戏、建筑模型和校园地形研究。项目由爱好者制作，非校方发布。

| 作品 | 可以看什么 | 从这里开始 |
| --- | --- | --- |
| [华农生存100天](#启动游戏) | 第一人称骑行、四季天气、室内任务 | [下载主分支][main-zip] · [离线启动](#启动游戏) |
| [第三教学楼](#第三教学楼-v16) | 西入口、双庭、东圆厅，29 个渲染机位 | [V16 源码][js] · [立面对照][js-west] |
| [华山 12、13 栋](#华山宿舍) | 圆弧连廊、下沉内院、分户阳台 | [模型源码与复建][hs] |
| [西园餐厅](#西园餐厅-v11) | 三层餐区、湖侧卡座、露台 | [交互版][xy-html] · [Blender][xy-blend] · [4K 图集][xy-gallery] |

## 启动游戏

**华农生存100天 · v0.2.2**　每 25 天换一次季节。在食堂补给，去图书馆学技能，回宿舍过夜。撑过第 100 天的午夜就能通关。12 项主线可以自由安排顺序。

| 南门牌坊 · 晴天出发 | 岳洲路 · 雨夜开灯 |
| :---: | :---: |
| ![第 1 天，南门牌坊下的小蓝和脚踏车](docs/gallery/game-play.jpg) | ![第 2 天暴雨，夜间从岳洲路望向南门](docs/gallery/game-night.jpg) |
| ![在校园地图上标记宿舍和路线](docs/gallery/game-map.jpg) | ![进入图书馆总馆的中文社科阅览室](docs/gallery/game-room-library.jpg) |
| **五山地图 · 找车与选路** | **图书馆 · 学习技能** |

[下载主分支源码][main-zip]并解压。安装 Python 3，在含有 `wushan.py` 的仓库根目录运行下面一行命令。打包和游玩都不需要 Blender。

```sh
python web/survival/bundle.py
```

用桌面版 Edge 或 Chrome 打开 **`web/dist/scau-100.html`**，点击「开始生存」。建议开启硬件加速。

1. **找车**　用 `WASD` 走到单车旁，按 `R` 上车。按住 `W` 骑满 25 米，领取第一份餐食。
2. **取餐**　按 `M` 选绿榕园，沿橙线骑过去。按 `F` 进楼，靠近菱形标记再按一次 `F`。
3. **过夜**　按 `J` 看任务，按 `B` 查背包。天黑前回宿舍休息。继续游戏时，用同一浏览器打开原路径下的文件。

[完整操作与任务](web/survival/README.md) · [车辆与车位](web/survival/fleet-view.md) · [室内场景](web/survival/rooms.md) · [南门细节](web/survival/exterior.md) · [路线规划](web/survival/routes.md) · [校道校准](web/survival/streetfit.md) · [地形与数据](web/survival/terrain.md) · [游戏源码](web/survival/)

## 建筑模型

下面三个近景工程独立制作，游戏和整校场景仍使用各自的建筑。**教三和华山宿舍各有独立分支**，下载主分支 ZIP 不含这两套生成脚本。西园可直接下载成品。

### 第三教学楼 V16

**历史建筑区 · LS-026**　从西入口看，中央楼体向内退了 3 米。18 米的开口中，楼体占 14 米，两侧各留 2 米挑空。穿过门前平台，下五级台阶就能回到主走廊。

<p align="center">
  <a href="docs/gallery/jiaosan-P15.jpg"><img width="48%" src="docs/gallery/jiaosan-P15.jpg" alt="P15 西入口南侧挑廊、架空层和售货机"></a>
  <a href="docs/gallery/jiaosan-P01.jpg"><img width="48%" src="docs/gallery/jiaosan-P01.jpg" alt="P01 从树庭看中段楼体和架空层"></a>
  <br><sub>左 · P15 西入口南侧挑廊　　右 · P01 树庭与架空层</sub>
</p>

[查看 V16 源码][js] · [下载 V16 分支快照][js-zip] · [复建、检查与渲染][js-build] · [上游 PR #14][pr14]

<details>
<summary><strong>西入口改了哪里？</strong> 展开 V15 与 V16 同机位对照</summary>

| [V15 · 保存的旧版][old-js] | [V16 · 调整开口与楼体位置][js-west] |
| :---: | :---: |
| ![调整前的教三西立面](docs/gallery/jiaosan-west-v15.jpg) | ![调整后的教三西立面](docs/gallery/jiaosan-west-v16.jpg) |

两张图都从西向东看，左北右南。门前走廊净宽 2.05 米，横廊净宽 4.10 米。卫生间从两侧进入，饮水机靠天井。可在[俯视对照图][js-west]里查看楼板外沿和挑空范围。以上为建模尺寸，部分距离依据地图和照片估算。

</details>

<a id="华山宿舍"></a>

### 华山 12、13 栋与下沉内院

**华山区 · HS-012 / HS-013**　从外廊看，两间宿舍共用一道浅弧形阳台边梁。转到上层再往下看，可以看到红砖步道绕过四株乔木，接到两栋楼之间的圆弧连廊。

| C_383 · 外廊望向阳台 | C_388 · 上层俯看内院 |
| :---: | :---: |
| ![分户墙、空调外机和晾晒杆](docs/gallery/dorm_12_13-383.jpg) | ![内院红砖路、树冠和圆弧连廊](docs/gallery/dorm_12_13-388.jpg) |

[查看宿舍源码][hs] · [下载宿舍分支快照][hs-zip] · [五个机位与几何检查][hs-check] · [上游 PR #13][pr13]

<details>
<summary><strong>用 Blender 生成教三或华山宿舍</strong> · 两个工程分别运行</summary>

下载对应的分支快照并解压，在各自的仓库根目录运行对应命令。示例用 Blender 5.3.1 后台启动独立场景。请确保 `blender` 在系统路径中，输出目录使用新名称。

**第三教学楼** · 生成 `../js16/jiaosan3-v16.blend`，可按[渲染说明][js-build]选择 P01 至 P29 机位。

```sh
blender --factory-startup -b --python-exit-code 1 -P src/districts/history/jiaosan/build.py -- ../js16
```

**华山宿舍** · 生成 `../hs1213/huashan-12-13.blend`，可按[检查说明][hs]复核阳台门开启范围和底廊净空。

```sh
blender --factory-startup -b --python-exit-code 1 -P src/districts/huashan/dorm_12_13/build.py -- ../hs1213
```

</details>

### 西园餐厅 V11

**华山区 · HS-052**　从临街正门进入三层餐区，沿湖侧弧形卡座走到室外大楼梯，再上三楼露台看西湖。下载[离线交互版][xy-html]，用桌面浏览器打开，即可切换机位、逐层剖切和测距。

<p align="center">
  <a href="https://github.com/Qiongkura/scau-four-seasons/releases/download/xiyuan-v11.0/Xiyuan-v11-collage.png"><img src="docs/xiyuan/preview.jpg" width="540" alt="西园餐厅八机位拼图，点击下载 3840 × 5400 无损原图"></a>
  <br><sub>八机位渲染拼图 · 点击下载无损原图</sub>
</p>

| 文件 | 用途 |
| --- | --- |
| [离线 HTML · 51 MB][xy-html] | 免安装浏览，保存到电脑后用 Edge 或 Chrome 打开 |
| [Blender 工程 · 69 MB][xy-blend] | 内嵌 35 张贴图，切换第 1 至 19 帧选择机位 |
| [GLB · 113 MB][xy-glb] | 在支持 `EXT_mesh_gpu_instancing` 的查看器中使用 |
| [19 张 4K 渲染图 · 964 MB][xy-gallery] | 解压后打开 `Xiyuan-v11-final.html`，用左右键翻页 |

[源码与复建](models/xiyuan/) · [全部文件、宣传图及校验值][xy-release] · [上游 PR #15][pr15]

## 成果展示

### 骑小蓝

想直接逛校园，可以[打开上游在线骑行](https://wushan.kw-aigc.cn/)。点小地图选起点，按 `W` 加速、`B` 打铃。这个版本可以自由骑行，没有生存任务。

| [小黄与小蓝 · Blender 模型](models/) | [穿过南门牌坊 · 在线骑行](https://wushan.kw-aigc.cn/) |
| :---: | :---: |
| [![小黄和小蓝的车架与车身细节](docs/ride/bikes.jpg)](models/) | [![骑小蓝穿过牌坊，在花坛旁遇到校巴](docs/ride/through.webp)](https://wushan.kw-aigc.cn/) |

<a id="用模型做点好玩的"></a>

[小黄](models/xiaohuang/) · [小蓝](models/xiaolan/) · [本地路网与骑行源码](web/README.md) · [上游离线版](https://github.com/KevinYoung-Kw/scau-four-seasons/releases/download/ride-v1.0.0/wushan-ride.html) · [骑行镜头](src/campus/ride69/README.md) · [早八游泳课](docs/progress/README.md#早上的游泳课)

### 五号楼

![五号楼校史馆分层模型与门廊结构图](docs/five.jpg)

左图把[五号楼校史馆](src/campus/landmarks/landmarks.py#L325)拆成屋面、楼体、门窗和台基。右侧门廊示意图由 Nano Banana 3 参照渲染图绘制。

[下载分层模型](https://github.com/KevinYoung-Kw/scau-four-seasons/releases/download/blender-v1.0.0/Demo-five-layers.blend) · [查看生成脚本](src/campus/demo_five.py) · [更多单体](src/campus/terrain74/README.md#先选你想改的部分)

## 整校与工具

| 想做什么 | 入口 |
| --- | --- |
| 复建整校、单体或地标 | [选择工程与下载方式](docs/REBUILD.md#从哪里开始) · [启动脚本](wushan.py) · [整校源码](src/campus/) · [地形、校道与桥隧](src/campus/terrain74/) |
| 查看地形与楼栋位置 | [公开数据底模](survey_model/README.md) · [网页场景转 Blender](survey_model/WEB.md) · [实景偏差记录](survey_model/REALITY.md) |
| 调整四季、植被和光影 | [四季场景与渲染](src/seasons/) · [行政楼相机校准](src/seasons/research/architecture/photocal/fit.py) · [校园早期模型](src/scau-campus/src/) |
| 做网页体验 | [骑行客户端](web/) · [渲染工具](tools/wushan-render/USAGE.md) · [HTML 打包器](tools/html-pack/USAGE.md) · [《湖心》《下课之后》示例包](https://github.com/KevinYoung-Kw/scau-four-seasons/releases/download/blender-v1.2.6/Wushan-Tools.zip) |
| 核对实景、补建楼栋 | [分区工程](src/districts/) · [建模记录](docs/progress/README.md) · [共建手册](REFERENCE.md) · [重建提示词](PROMPT.md) · [发布自己的版本](tools/release/USAGE.md) |

<details>
<summary><strong>从主分支动手</strong> · 打包骑行网页、拆解五号楼、校准行政楼相机</summary>

下载并解压[主分支源码][main-zip]，进入仓库根目录。按目标单独运行下面的命令。上游单体示例使用 Python 3.13 和 Blender 5.2.2 LTS。

**骑行网页** · 打包后打开 `web/dist/wushan-ride.html`。

```sh
python web/build.py
```

**五号楼** · 在 Blender 中生成 12 个可编辑部件，按 `F12` 渲染。去掉 `-- --explode` 可以查看组合后的楼体。

```sh
blender --factory-startup -P src/campus/demo_five.py -- --explode
```

**行政楼** · 在独立 Python 环境中用 52 个特征点拟合相机，另用 13 个点复核。

```sh
python -m pip install numpy scipy
python src/seasons/research/architecture/photocal/fit.py
```

整校工程还需要地形、四季模型和其他素材，详见[复建说明](docs/REBUILD.md)。

</details>

## 建模进度

**五山校区 · R74.4 · 2026-12-16**　整校清单核对了 372 栋楼。下表只统计当时的整校版本，独立分支的近景工程另列。楼栋数量不能直接代表建模完成度。

| 独立模型 | 通用模型 | 楼号待确认 | 未找到模型 |
| :---: | :---: | :---: | :---: |
| 27 栋 | 196 栋 | 26 栋 | 123 栋 |

[逐栋清单](docs/progress/districts/buildings.csv) · [十区总表](docs/progress/districts/README.md) · [宿舍楼号](docs/progress/districts/dormitories.csv) · [校道清单](docs/progress/districts/roads.csv) · [统计方法](docs/progress/districts/README.md#怎么算)

<details>
<summary><strong>在地图上找一栋楼</strong> · 展开十个片区</summary>

图上数字是楼栋编号的末三位。如启林南的 009 对应 QN-009，即学生宿舍 33 栋。

<p align="center">
  <a href="docs/progress/districts/audit/qilin_south.md"><img width="382" src="docs/progress/districts/audit/qilin_south.svg" alt="启林南楼栋图，教五在左，右侧是真维斯候选位置、荷园和宿舍区"></a>
  <a href="docs/progress/districts/audit/songshan.md"><img width="382" src="docs/progress/districts/audit/songshan.svg" alt="嵩山楼栋图，左下角的 001 和 002 分别是三角市和绿榕园"></a>
</p>

[中心区](docs/progress/districts/audit/center.md) · [南区](docs/progress/districts/audit/south.md) · [历史建筑区](docs/progress/districts/audit/history.md) · [华山](docs/progress/districts/audit/huashan.md) · [嵩山](docs/progress/districts/audit/songshan.md)

[泰山](docs/progress/districts/audit/taishan.md) · [启林北](docs/progress/districts/audit/qilin_north.md) · [燕山](docs/progress/districts/audit/yanshan.md) · [启林南](docs/progress/districts/audit/qilin_south.md) · [茶山](docs/progress/districts/audit/chashan.md)

</details>

<a id="参与贡献"></a><a id="两种共建方式"></a>

## 完善校园模型

- **补充现场线索**　可以向上游[提交地点、拍摄年份和观察方向](https://github.com/KevinYoung-Kw/scau-four-seasons/issues/new?template=campus.yml)。请移除照片定位，遮住人脸、车牌和学号。
- **修改模型**　先[找到对应脚本](docs/REBUILD.md#按模块共建)，再按[贡献指南](CONTRIBUTING.md#修改模型)附上依据与同机位前后对照。
- **查看本仓库的提交**　[华山宿舍 #13][pr13] · [第三教学楼 #14][pr14] · [西园餐厅 #15][pr15]。

### 五山作品展

[看看大家的作品](https://github.com/KevinYoung-Kw/scau-four-seasons/issues?q=is%3Aissue%20label%3Ashowcase%20sort%3Acreated-desc) · [分享截图、视频或项目链接](https://github.com/KevinYoung-Kw/scau-four-seasons/issues/new?template=showcase.yml) · [投稿说明](docs/showcase/)

<details>
<summary>用这份提示词重建自己的学校</summary>

#### 复刻自己的校园

把【】里的内容换成你记得的地点和路线，再把这段话发给模型。也可以直接用[华农项目的完整提示词](PROMPT.md)。

> 我想用 Blender 重建【哪一年的哪所学校】，沿着【从哪里到哪里】再走一遍。我最想看见的是【一个拐角、一间教室，或你记得的某个细节】。请先帮我写一份可以照着做的三维重建提示词。
>
> 找同期地图、航拍、街景和校友照片，核对沿途楼距、坡度和树种。写清楚哪些有证据，哪些还得估。挑四处最容易认出学校的地方，按真实尺度用 Python 搭建可编辑的模型。把相机放在当年拍照的位置，对齐门窗、屋檐和地面，再走到背面检查。
>
> 按当地花期、树荫和日照安排四季。沿整条路连续试拍，检查树叶闪烁、路面倾斜和穿模。把修改前后的同机位画面、参考资料、工程和脚本一起保留。

</details>

## 使用与商用

本仓库派生自 [KevinYoung-Kw / scau-four-seasons](https://github.com/KevinYoung-Kw/scau-four-seasons)。原版整校、骑行、四季场景及相关示例由上游项目提供。各目录以文件内的许可声明和随附说明为准。

**生存游戏包仅供非商业体验。** 游戏与公开数据底模包含 [FABDEM V1-2](https://doi.org/10.5523/bris.s5hqmjcdj8yo2ibzi9b4ew3sn) 改编地形，相关数据使用 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)。客户端代码和配套数据请分别核对。

| 内容 | 许可与署名 |
| --- | --- |
| Blender 脚本及配套模块 | [GPL-3.0-only](LICENSE)，分发时保留声明并按 GPLv3 提供相应源码。单独标注的模块遵循各自许可。 |
| 独立工具、网页客户端 | [MIT](LICENSE-MIT)，保留版权和许可声明。另见[西园许可](models/xiyuan/LICENSE-MIT)及[素材说明](models/xiyuan/NOTICE.txt)。 |
| 上游提示词和模板 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.zh-hans)，署名 KevinYoung-Kw，附原文与许可链接，注明改动。 |

模型、地图、配乐、字体及品牌标识请分别核对来源。第三方素材沿用各自许可。

[车模来源](models/README.md) · [网页素材与署名](web/README.md#资料与署名) · [地形数据来源](src/campus/terrain74/CREDITS.md)

封面的四张图来自项目渲染。SCAU 字标由几何线条绘成，中文标题用[思源宋体](https://github.com/adobe-fonts/source-han-serif/blob/release/LICENSE.txt)，五号楼拆解图用[思源黑体](https://github.com/adobe-fonts/source-han-sans/blob/release/LICENSE.txt)。

地图数据 © [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)（[ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)）。补充轮廓来自 [East Asian Buildings](https://doi.org/10.5281/zenodo.8174931)（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）。

<p align="center"><a href="#华农四季数字校园">回到顶部 ↑</a>　·　<a href="https://github.com/Qiongkura/scau-four-seasons/releases">查看全部发布</a>　·　<a href="https://github.com/Qiongkura/scau-four-seasons/branches">浏览分支</a></p>

[main-zip]: https://github.com/Qiongkura/scau-four-seasons/archive/refs/heads/main.zip
[js]: https://github.com/Qiongkura/scau-four-seasons/tree/00469fec6a5f120c1d4ec41c14f2c14c7c29d586/src/districts/history/jiaosan
[js-west]: https://github.com/Qiongkura/scau-four-seasons/tree/00469fec6a5f120c1d4ec41c14f2c14c7c29d586/src/districts/history/jiaosan#西入口
[js-build]: https://github.com/Qiongkura/scau-four-seasons/tree/00469fec6a5f120c1d4ec41c14f2c14c7c29d586/src/districts/history/jiaosan#在仓库根目录复建
[js-zip]: https://github.com/Qiongkura/scau-four-seasons/archive/00469fec6a5f120c1d4ec41c14f2c14c7c29d586.zip
[old-js]: https://github.com/Qiongkura/scau-four-seasons/tree/abf2cee6d4b51a10e62bff9ff5dcebdcf2e5ca43/src/districts/history/jiaosan
[hs]: https://github.com/Qiongkura/scau-four-seasons/tree/9bcff316199078674403b3496c500882dce46ef8/src/districts/huashan/dorm_12_13
[hs-check]: https://github.com/Qiongkura/scau-four-seasons/tree/9bcff316199078674403b3496c500882dce46ef8/src/districts/huashan/dorm_12_13#核对视角
[hs-zip]: https://github.com/Qiongkura/scau-four-seasons/archive/9bcff316199078674403b3496c500882dce46ef8.zip
[xy-release]: https://github.com/Qiongkura/scau-four-seasons/releases/tag/xiyuan-v11.0
[xy-html]: https://github.com/Qiongkura/scau-four-seasons/releases/download/xiyuan-v11.0/Xiyuan-v11.html
[xy-blend]: https://github.com/Qiongkura/scau-four-seasons/releases/download/xiyuan-v11.0/Xiyuan-v11.blend
[xy-glb]: https://github.com/Qiongkura/scau-four-seasons/releases/download/xiyuan-v11.0/Xiyuan-v11.glb
[xy-gallery]: https://github.com/Qiongkura/scau-four-seasons/releases/download/xiyuan-v11.0/Xiyuan-v11-gallery.zip
[pr13]: https://github.com/KevinYoung-Kw/scau-four-seasons/pull/13
[pr14]: https://github.com/KevinYoung-Kw/scau-four-seasons/pull/14
[pr15]: https://github.com/KevinYoung-Kw/scau-four-seasons/pull/15
