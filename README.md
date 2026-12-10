# PackAuto Dieline

**Parametric eight-side-seal pouch dieline generator for Adobe Illustrator.**

输入袋型参数，实时在 Illustrator 画布生成八边封袋展开图：刀模线、封边线、拉链区、提手孔、出血边界与尺寸标注。不生成中间文件，不切换软件。

![八边封展开图预览](docs/assets/preview.svg)

[![MIT License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Illustrator](https://img.shields.io/badge/Illustrator-2020%20%7C%202021-FF9A00)
![CEP](https://img.shields.io/badge/Adobe%20CEP-9%20%7C%2010%20%7C%2011-2d6cdf)
![Platform](https://img.shields.io/badge/platform-Windows-0078D6)

## 背景

软包装制版时，八边封袋的展开图需要反复手工调整：袋身条、底片、封边宽度、拉链区、提手孔、出血、尺寸标注。尺寸一改，整张图重画。

本项目把展开规则参数化，做成 Illustrator 内嵌面板：改一个数字，刀模图实时更新。

## 功能

- 参数化八边封展开：袋宽、刀模高、侧深/底深、封边、侧片顶部下移、拉链区、底片间距、圆角、出血
- 实时重绘：参数变化 450ms 防抖后直接更新当前画布
- 两种生成目标：
  - **当前文档**：只删除/重绘 `PA_` 图层，保留原设计稿；优先扫描现有闭合轮廓，尺寸一致时自动对齐原刀模
  - **专用 PA 文档**：自动复用或新建，画板 = 刀模 + 2×出血
- 分层输出，刀模线使用专色：
  - `PA_Dieline` 刀模/封边线（洋红实线）
  - `PA_Crease` 压痕线（预留）
  - `PA_Bleed` 出血边界（绿色虚线）
  - `PA_Annotation` 尺寸与图例
  - `PA_Artwork` 空白设计层，重绘时保留
- 生成图层自动锁定，避免误改
- 一键安装（NSIS），支持用户级与系统级安装

## 技术架构

```mermaid
flowchart LR
  UI[CEP Panel<br/>HTML / CSS / JS] -->|CSInterface.evalScript| GEO[geometry.jsx<br/>纯几何引擎]
  GEO --> DRAW[main.jsx<br/>Illustrator DOM]
  DRAW --> L1[PA_Dieline]
  DRAW --> L2[PA_Crease]
  DRAW --> L3[PA_Bleed]
  DRAW --> L4[PA_Annotation]
```

- **面板层**：CEP 9 扩展，原生 HTML/CSS/JS，无前端框架
- **通信层**：`CSInterface.evalScript`，参数与返回值双向 `encodeURIComponent`，兼容中文路径
- **几何层**：`geometry.jsx` 为纯 ES3 函数，不依赖 Illustrator DOM，可在 Node 中直接单测
- **绘制层**：`main.jsx` 负责文档、画板、图层、路径、文字与专色

### 为什么是 CEP 9，而不是 UXP / MCP

| 方案 | 结论 |
|---|---|
| CEP 9 / CSXS.9 | **采用**。Illustrator 2020 唯一稳定面板方案；2021 对应 CEP 10/11，向后兼容 |
| UXP | Illustrator 2020 不支持，UXP 官方目标 2027 年才 GA |
| 官方 MCP | 内置 MCP 仅 Illustrator Beta 30.4+，且偏“分析/批处理已有文档”；本地 MCP 集成 2027 年才进入 private beta |
| Firefly Illustrator API | 异步云端作业，无法实时反映本机画布 |
| 模型 API | 一期不接入：几何必须确定性生成，模型只适合作为参数解析层（Roadmap） |

## 参数模型

| 参数 | 默认 | 说明 |
|---|---|---|
| `W` | 135 | 前/后片宽（含立封） |
| `Hd` | 265 | 袋身刀模高（含顶部封口余量，不是成品高） |
| `D` | 75 | 侧片宽（含封边） |
| `B` | 75 | 底片高（含封边），八边封要求 `B = D` |
| `S` | 10 | 封边内缩宽 |
| `X` | 68.5 | 侧片顶部下移量（拉链/上开口区） |
| `Z` | 12 | 拉链区高 |
| `G` | 0 | 袋身与底片间距 |
| `R` | 3 | 前/后片圆角 |
| `K` | 4.5 | 四周出血 |

计算式：

```
刀模宽 = 2 × (W + D)
刀模高 = Hd + G + B
画板   = 刀模 + 2 × K
侧片高 = Hd − X
```

详细口径与实测依据见 [docs/params.md](docs/params.md)。

## 生成目标与对齐

- **当前文档（trim）**：优先扫描非 `PA_` 图层上闭合路径的联合外框；若尺寸与刀模一致，自动对齐到原刀模位置，否则贴当前画板左下角。`K` 只作为刀模外的出血参考线，不改变画板，适合“设计完再出血”的流程。重复生成只删除 `PA_` 图层。
- **专用 PA 文档（bleed）**：刀模内缩 `K`，画板 = 刀模 + `2K`。
- 当前文档的画板尺寸恰好为 `刀模 + 2K` 且未找到原刀模轮廓时，按 bleed 方式对齐；为 `刀模` 尺寸时按 trim 对齐；其他尺寸按画板左下角对齐并给出提示。

## 设计取舍

基于真实刀版样本反推，而不是套用通用行业公式：

- **封边内缩，不外加宽**：膜宽 = `2(W + D)`，封边 10mm 在成品尺寸内
- **底片与袋身连刀**：`G = 0`
- **不画 45° 三角折线**：折角由制袋机完成，刀模图不表达
- **出血用画板外扩或刀模外参考线**：Illustrator 的文档 bleed 属性不可脚本写入
- **`PA_Artwork` 与当前文档内容保留**：重绘只清理生成图层

## 构建（macOS / Windows）

依赖：Node 18+、NSIS 3.x（`makensis`）。

- **Windows**：把便携版 NSIS 解压到 `tools/nsis/`（存在 `tools/nsis/makensis.exe` 即可），或安装 NSIS 后加入 PATH；也可用环境变量 `MAKENSIS` 指定路径。
- **macOS**：`brew install makensis`，或确保 `makensis` 在 PATH 中。

```bash
node tools/test_geometry.js      # 几何回归测试
node tools/build_dist.js         # 生成 dist/PackAuto-Setup-1.0.0.exe 和 -admin.exe
```

`build_dist.js` 会先复制扩展并给 `.jsx` 写 UTF-8 BOM，再用 `-INPUTCHARSET UTF8` 编译两个 NSIS 脚本（用户级 + 系统级）。`tools/nsis/` 不入库。

## Windows 安装与使用

1. 关闭 Illustrator（任务管理器确认 `Illustrator.exe` 已退出）
2. 运行安装包（二选一）：
   - `dist/PackAuto-Setup-1.0.0.exe`：用户级安装，无需管理员
   - `dist/PackAuto-Setup-1.0.0-admin.exe`：系统级安装（需管理员/UAC），装到 `C:\Program Files (x86)\Common Files\Adobe\CEP\extensions`，用于中文用户名路径导致面板空白的情况
3. 重启 Illustrator
4. 打开：**窗口 > 扩展功能 > 自动排版**
5. 选择“生成到”：
   - **当前文档（默认）**：以当前打开的 .ai 为底稿，只删除/重绘 `PA_` 图层，其他图层、画板内容全部保留；优先扫描现有闭合轮廓，若联合外框与刀模尺寸一致则自动对齐到原刀模位置，否则贴当前画板左下角；出血线画在刀模外，适合“设计完后再加出血”的流程
   - **专用 PA 文档**：自动复用已生成的 PA 文档（重启 AI 后按 `PA_` 图层识别），没有则新建；画板 = 刀模 + 2K
6. 输入参数，点击“生成 / 更新”；之后修改任意参数会自动重绘
7. “新建文档”按钮会在任何模式下强制新建一个专用 PA 文档

安装器写入：

- 用户级扩展目录：`%APPDATA%\Adobe\CEP\extensions\com.packauto.dieline`
- 系统级扩展目录：`$COMMONFILES32\Adobe\CEP\extensions\com.packauto.dieline`
- 注册表：`HKCU\Software\Adobe\CSXS.9/10/11/12` 的 `PlayerDebugMode=1`（AI 2020 = CEP 9，AI 2021 = CEP 10/11；未签名扩展必需）
- 卸载：Windows 设置 > 应用 > PackAuto（保留 PlayerDebugMode，避免影响其他未签名 CEP 扩展）

> 面板出现但内容空白：先彻底退出 AI 再启动；仍空白且 Windows 用户名含中文，改用 admin 版；浏览器能打开 `index.html` 说明文件正常，问题在 CEP 加载路径。

## 开发

### 目录

```
extension/            CEP 9 扩展
  CSXS/manifest.xml   CSXS 9.0，菜单“自动排版”
  index.html          参数面板
  js/main.js          UI 与 evalScript 调用
  jsx/geometry.jsx    纯几何引擎（可在 Node 单测）
  jsx/main.jsx        Illustrator 绘制层
tools/
  test_geometry.js    几何回归测试
  render_preview.js   渲染 README 预览 SVG
  build_dist.js       复制扩展 + 调 makensis 打包
  analyze_sample.py   只读解析样本刀版（PyMuPDF）
  nsis/               NSIS 便携版（不入库）
installer/            NSIS 安装/卸载脚本
docs/params.md        几何口径与样本校准记录
```

## Roadmap

- [ ] 自动拼版（大版排样，含间距与咬口）
- [ ] 印刷标记（色标、套准线、压痕线）
- [ ] PDF 导出（含出血设置）
- [ ] 自然语言参数输入（LLM 仅做参数解析，几何仍由本地引擎生成）
- [ ] 更多袋型（三边封、中封、自立袋、四边封）

## 兼容性

- Illustrator 2020（CEP 9 / CSXS.9）
- Illustrator 2021（CEP 10/11）
- Windows 10/11

Adobe 已公布 CEP 弃用路线：Illustrator CEP 面板 2028-12 默认禁用、2029-12 移除。固定版本的 Illustrator 2020/2021 不受影响。

## 免责声明

本项目为非官方工具，与 Adobe 无隶属关系。Adobe、Illustrator 是 Adobe Inc. 的商标。生成的刀模图仅供制版参考，投产前请与制袋厂确认工艺参数。

## License

[MIT](LICENSE)
