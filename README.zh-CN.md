<h1 align="center"><img src="docs/images/banner.webp" width="100%" alt="Humanoit，在浏览器中塑造、装扮 3D 角色并制作动画"></h1>

<div align="center">

[English](README.md) · **简体中文**

[![MIT 代码许可](https://img.shields.io/badge/code-MIT-388160?style=flat-square)](LICENSE)
[![基于 Three.js 的编辑器](https://img.shields.io/badge/editor-Three.js-c47352?style=flat-square)](#制作第一个角色)
[![桌面版 Chrome 和 Edge](https://img.shields.io/badge/desktop-Chrome_%C2%B7_Edge-496eaa?style=flat-square)](#本地运行)
[![Node.js 22.12 或更高版本](https://img.shields.io/badge/Node.js-22.12%2B-567846?style=flat-square)](#本地运行)
[![导出 GLB 和 OBJ](https://img.shields.io/badge/export-GLB_%C2%B7_OBJ-82609d?style=flat-square)](#保存和导出)

[本地运行](#本地运行) · [制作第一个角色](#制作第一个角色) · [编辑器指南（英文）](docs/editor.md) · [导出](#保存和导出) · [参与贡献（英文）](CONTRIBUTING.md)

</div>

## 在浏览器中制作 3D 角色

Humanoit 是一款开源 3D 人物编辑器，涵盖类似 **MetaHuman Creator** 的体型和面部调整、类似 **Ornatrix** 的发束梳理，以及类似 **Marvelous Designer** 的纸样服装设计。

你可以雕刻微笑、梳理和修剪发束，或绘制二维纸样、缝合裁片并模拟布料垂坠。调整角色比例后，可以直接在同一个工程中检查服装是否合身。

[![Humanoit 的外观工作区，显示身穿针织衫的金发角色和皮肤控件](docs/images/editor.webp)](docs/images/editor.webp)

<p align="center">
<a href="docs/images/iris.webp"><img src="docs/images/iris.webp" width="32%" alt="蓝灰色虹膜、睫毛和下眼睑反光"></a>
<a href="docs/images/ribbon.webp"><img src="docs/images/ribbon.webp" width="21.6%" alt="系在膝盖上方的深色蝴蝶结"></a>
<a href="docs/images/stance.webp"><img src="docs/images/stance.webp" width="24%" alt="一只脚略向外转的自然站姿"></a>
<a href="docs/images/tiptoe.webp"><img src="docs/images/tiptoe.webp" width="16.2%" alt="踮脚时抬起脚跟、脚趾弯曲贴地的侧视图"></a>
</p>

编辑器运行在桌面版 Chrome 或 Edge。制作第一个角色也需要 **Humanoit Companion**。它在本机准备人物资源，并运行布料模拟等可选工具。工程保存位置由你选择。 [可选模型和求解器（英文）](docs/companion.md#optional-models-and-solvers)

## 本地运行

使用 **Node.js 22.12 或更高版本**，在仓库根目录执行以下命令。

```sh
npm ci
npm run dev
```

打开 [localhost:5848/editor](http://localhost:5848/editor)。首次设置最多会下载约 **440 MB** 的编辑器文件，另需下载安装程序及缺少的工具。无需 AI 账号。

启动器和设置都可以切换 **English** 和 **简体中文**，浏览器会记住选择。主界面和设置流程已提供首批翻译，尚未翻译的文案会显示英文。

1. **启动 Companion。** 展开「显示命令」（Show command），查看并复制适合 Terminal 或 PowerShell 的命令，在另一个终端中执行，并保持窗口开启。如果 Companion 已在运行，可直接选择「连接」（Connect）。
2. **连接并下载。** 在批准窗口中核对编辑器地址，然后允许连接。查看所列资源包及其条款，再选择「下载」（Download）。
3. **选择工程文件夹。** 可以从「打开」或「另存为」选择。启用「记住此连接」后，Humanoit 会尝试重新连接，可在「设置 → 集成 → Companion」中断开连接。Companion 停止后，可以用同一条命令启动已安装的副本。

[首次启动与故障排查（英文）](docs/editor.md#first-launch) · [系统要求（英文）](docs/packages.md#what-a-new-computer-still-needs) · [本机运行的组件（英文）](docs/companion.md#what-runs-where)

## 制作第一个角色

用 **Petite** 模板新建工程。在 **Body → Params** 中固定 **Height**，然后调整其他尺寸。按 <kbd>F</kbd> 让人物进入视野，按住 <kbd>Alt</kbd> 拖动可环绕查看。下方保留了部分工具的英文名，方便找到尚未翻译的控件。点击图片可查看原尺寸。

<table>
<tr>
<td width="50%" valign="top">
<a href="docs/images/face.webp"><img src="docs/images/face.webp" alt="面部雕刻标记，当前选中鼻尖" width="100%"></a>
<br><b>01 · 雕刻面部</b>
<p>在 <b>Face → Sculpt</b> 中开启 <b>Markers</b>。拖动鼻尖，按住 <kbd>Shift</kbd> 拖动可调整深度。选择 <b>Expression → Smile</b> 查看微笑时的效果。</p>
</td>
<td width="50%" valign="top">
<a href="docs/images/hair.webp"><img src="docs/images/hair.webp" alt="用染色画笔在蓝色短发上添加紫色挑染" width="100%"></a>
<br><b>02 · 梳理和染发</b>
<p>在 <b>Hair → Hairstyle</b> 中选用 <b>Bob Straight</b>。打开 <b>Edit hairstyle → Edit</b>，选择 <b>Strands → Tint</b> 并设置强调色。点击发束即可添加挑染。</p>
</td>
</tr>
<tr>
<td width="50%" valign="top">
<a href="docs/images/pattern.webp"><img src="docs/images/pattern.webp" alt="裙装的前后裁片、三维效果和褶皱控件" width="100%"></a>
<br><b>03 · 编辑服装纸样</b>
<p>在 <b>Clothing → Library</b> 中添加 <b>Foldover sweater</b> 和 <b>Knife-pleated skirt</b>。在 <b>Outfit</b> 中选中裙子，打开 <b>Pattern</b> 编辑裁片。选中毛衣后，可在 <b>Material → Dye</b> 中<a href="docs/images/clothing.webp">调整颜色</a>。</p>
</td>
<td width="50%" valign="top">
<a href="docs/images/hand.webp"><img src="docs/images/hand.webp" alt="手部线框和从手腕沿中指到指尖的测量线" width="100%"></a>
<br><b>04 · 检查手部比例</b>
<p>选择 <b>Hands → Pose → Fan</b>。在 <b>Measure</b> 中选择 <b>Wrist to tip · chain</b> 并开启 <b>Show guide</b>。切换到 <b>Wire</b> 查看测量线的位置。</p>
</td>
</tr>
</table>

打开 **Animation → Library**，播放 **Idle** 查看角色动作。暂停后可选择 **Keep this frame** 继续编辑该帧姿势，或按 <kbd>Esc</kbd> 恢复原有姿势。

## 保存和导出

先保存可编辑工程，再选择顶部的「导出」。

| 导出选项 | 输出内容 |
| --- | --- |
| 可编辑工程 | 可重新打开的 `.humanoit` 文件，保留服装和角色设置 |
| 绑定模型 | 包含当前姿势和可见服装的 GLB |
| 动画骨架 | 中立姿势的 GLB，包含在 **Pose → Rigging** 中选定的动画片段 |
| 表面模型 | 当前姿势的 OBJ 网格 |
| 测量数据 | 包含目标值、拟合值和滑块范围的 CSV |
| 视口图像 | 从当前相机视角输出的 PNG |

快捷键、布料预览、贴图和骨骼设置见编辑器指南。分享工程或导出文件前，请查阅所用资产的条款。 [编辑器指南（英文）](docs/editor.md) · [资产许可（英文）](LICENSES.md)

## 开发

- 使用 `npm run test:public` 运行无需人物资源的测试。安装所需本地资源包后，用 `npm test` 运行完整测试。
- 源码入口包括[编辑器](src/app/)、[毛发工具](src/hair-studio/)、[服装工具](src/clothing/)、[Companion](companion/) 和[资源包目录](services/package-catalog.mjs)。
- 部署编辑器和连接智能体的说明见[浏览器与 MCP 指南（英文）](docs/browser-and-mcp.md)。本地工具和硬件支持见 [Companion 指南（英文）](docs/companion.md)。
- 报告问题、提交修改或添加界面语言，请查看[贡献指南（英文）](CONTRIBUTING.md#add-interface-translations)。安全问题请按[私下报告流程（英文）](SECURITY.md)提交。

## 许可与致谢

Humanoit 由 Avetis Zakharyan 创建和维护。原始代码、文档和三张 Soft Porcelain v1 贴图使用 MIT 许可证。复制软件或贴图的全部或实质部分时，请保留版权和许可声明。可以选择加入署名，例如 “Based on Humanoit by Avetis Zakharyan”。 [作者](AUTHORS) · [MIT 许可证](LICENSE)

第三方组件和资产适用各自的条款。也可以在编辑器的「关于 Humanoit」中查看许可证和致谢。 [第三方许可（英文）](LICENSES.md)
