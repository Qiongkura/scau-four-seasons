# 第三教学楼 · V15

历史建筑区 LS-026，轮廓 205503549。独立复建版本，保留西入口尺寸复核前的模型。依据现场照片、路线反馈及地图轮廓推估。未替换整校 R41。

在本目录中使用 Blender 5.3.1 和本地等线字体运行。工程和图片仅在本地生成。

~~~sh
blender --factory-startup -b --python-exit-code 1 -P build.py
blender -b jiaosan3-v15.blend --python-exit-code 1 -P verify.py
blender -b jiaosan3-v15.blend --python-exit-code 1 -P render.py -- P14 P29 --save
~~~

西入口卫生间墙体宽 8.10 米，天井侧饮水区宽 8.68 米。地图标注约 14 米和 10 米，需复核。此前的 16.41 米量的是两侧挑廊边缘之间的空隙。
