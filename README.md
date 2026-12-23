# DJI Osmo Pocket 4 · 掌上光影

[在线体验六幕 3D 展示](https://wekobear.github.io/osmo-pocket-4/)。这是独立制作的非官方展示原型。产品资料、示意边界和素材出处见 [资料核对](docs/research-notes.md)。

## 打开

- 在线展示页和[本地展示页](http://127.0.0.1:4174/)均可用滚轮、触控、左右方向键或顶部章节导航。右上角“自动播放”沿真实页面滚动，滚轮或触摸可中断。
- [动画编辑器](http://127.0.0.1:4175/)用相同源码，限本机开发调试。若看不到工具条，按 ⌘ + 分号。编辑状态下建议先滚到相应章节，再选时间轴，以保留前面章节已完成的三维姿态。
- 操作系统开启“减少动态效果”时使用六个静态停点，保留导航、拆解标注和图片署名，关闭自动播放和运镜。

### 编辑并写回

1. 在 4175 页面点左侧文件夹 **Objects**，展开 **Timelines**，点击一条时间轴。在底部点对应的子项。
2. 在右侧 **Parameters** 调整 `duration`、`time position` 或常规 `ease`。输入数值后按回车。时长单位为毫秒。开场按实际时间播放，其余时长共同决定各段的滚动占比。
3. 点左侧 **Save** 指示点，再点面板里的 **SAVE**。开发服务器会写入 [src/score.js](src/score.js)，可用 `git diff -- src/score.js` 核对，刷新 4174 验收。不要同时用文本编辑器改同一行。
4. 动画参数中的数字化进度通道应保持在 0 到 1 之间。调节拆解时保留足够的展开停留区间，避免标线先于镜片出现。手调结束后可用 `npm run verify` 检查默认构图。

| 幕 | 时间轴 ID | 可编辑子项 |
|---|---|---|
| 揭幕 | `pocket4-reveal` | Studio light、Title |
| 机身 | `pocket4-body-orbit` | Body orbit、Rotate OLED |
| 微距 | `pocket4-lens-macro` | Dolly in |
| 拆合 | `pocket4-explode` | Move around lens、Separate optics、Leader lines、Reassemble |
| 成像 | `pocket4-imaging` | Through the glass |
| 定格 | `pocket4-finale` | Return to studio |

展示页和构建使用 Anime.js 4.5.0。官方免费编辑器 1.2.0 依赖 Anime.js 5.1.0，仅 4175 编辑模式加载该组合。Vite 对两个模式使用独立缓存。免费版可调时长并保存，专用的 onScroll、stagger 可视化控件和三维操纵器属于付费版。编辑器启动时可能探测未运行的 localhost 独立服务端口。保存走本机 4175 的 Vite 插件。

## 本地开发与复验

本机使用 Node.js 26、npm、Chrome 和 FFmpeg。首次检出执行 `npm ci`。启动脚本仅绑定 127.0.0.1，并占用固定端口。

| 命令 | 用途 |
|---|---|
| `npm run dev` | 启动 4174 展示页 |
| `npm run editor` | 启动 4175 编辑页 |
| `npm run build` | 生成不含编辑器的 dist |
| `npm run preview` | 在 4174 预览已构建的 dist，启动前先关闭同端口的开发服务器 |
| `npm run verify` | 在两台服务运行时，实测四个视口、反向滚动、减少动态效果、自动播放中断、结构间距和编辑器注册 |
| `npm run record` | 在 4174 运行时，用 Chrome 合成画面录制完整自动滚动，生成 MP4 和回看拼图 |

验证脚本只写入 `/tmp/osmo-pocket-4-verify/`，复跑会更新同名报告。成品包括 `scroll-showcase.mp4`、`scroll-showcase-review.jpg`、`checks.json`、`editor-ids.png` 以及按视口宽度划分的截图目录。录屏按真实合成时间戳编码到 60 fps，独立测量的刷新率和场景更新频率见 checks.json。390 为 Chrome 移动视口模拟，不能推断手机真机性能。

## 实现

- `src/product.js` 生成机身、三轴支架、旋转屏、摇杆和独立光学组件。各层沿局部光轴位移，前层行程大于后层，保证从初态到展开的间距单调增加。
- `src/studio.js` 构造 HDR 反射环境、方向光阴影、微表面纹理和镀膜折射着色器。
- `src/score.js` 定义六条可编辑时间轴、文字错峰、旋屏适配和 SVG 描线。
- `src/director.js` 按进度定位光学中心和镜头，计算视差、投影标线、景深过渡。
- `src/main.js` 同步滚动、章节跳转、自动播放和按需重绘。界面在 `index.html` 与 `src/style.css`，本地静态资源在 `public/`。

本次运行的帧率、对照结果和三轮录屏说明见[本地验收记录](docs/verification.md)。
