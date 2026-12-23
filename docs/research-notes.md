# 资料与表达边界

核对时间为 2026 年 12 月 23 日。页面为独立的本地展示原型，未受 DJI 委托。

## 产品

[DJI 全球产品页](https://www.dji.com/global/osmo-pocket-4) 明确列出三轴机械增稳、可旋转触控屏、5D 摇杆和两枚新增按钮。建模参考了该页[正视图](https://www-cdn.djiits.com/cms/uploads/c0f5e83eaa6ddc7fbcb6edae94dcac8c.png)和[侧前视图](https://www-cdn.djiits.com/dps/c17133732c608b3cfce3174737b74993.jpg)，交付代码不加载这两张图。展示文案省略未经独立测量的参数。

- 三维几何由代码构造。尺寸使用相对单位。手柄压纹、镜片数量、光阑叶片、传感器承板、内部间距和材质均为可视化推断。拆解幕标明“光学结构示意”，不代表官方 CAD、实际拆机顺序或可变光圈功能。
- [Ilia Bronskiy 的马特洪峰摄影](https://unsplash.com/photos/a-snowy-mountain-with-a-sunset-with-matterhorn-in-the-background-5I5CI39kEl8)按 [Unsplash License](https://unsplash.com/license)取自[原图 CDN](https://images.unsplash.com/photo-1666126452579-f032d653c7f1?w=3000&q=91&fm=webp)，用于取景屏和成像幕。后者在画面上署名并说明非本机实拍。取景 UI 为示意。
- 品牌标识取自 [Simple Icons 的 DJI SVG](https://cdn.jsdelivr.net/npm/simple-icons@v13/icons/dji.svg)，填充改为白色。商标归权利人所有。

## 动画运行环境

- 查看 npm 的 [@animatorkit/editor](https://www.npmjs.com/package/@animatorkit/editor) dist-tags 和 peerDependencies 后，核对已安装包的 README、类型定义与官方 [Vite 接入说明](https://animejs.com/documentation/editor/getting-started/installation)。latest 为 1.2.0，要求 animejs ^5.1.0。0.5.0-beta、0.6.1、1.0.0、1.0.1 和 1.1.0 的 peer 也从 5.x 开始。
- 展示和生产构建通过 Vite alias 指向 animejs-v4，即 npm:animejs@4.5.0。编辑模式使用 5.1.0 及官方插件。两台开发服务器有独立的依赖预构建缓存，源文件只有一份。编辑器写入时只扫描 src/score.js。
- 两个入口都通过同一套 [onScroll](https://animejs.com/documentation/events/onscroll/) 进度、六条时间轴及 Three.js adapter 驱动。免费版可改子项时长、位置和常规缓动并保存。专门的 stagger、onScroll 可视化控件和三维操纵器需要另购 [Editor Kit](https://animejs.com/animatorkit)。项目未引入付费包。
