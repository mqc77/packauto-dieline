# PackAuto — Illustrator 八边封袋自动排版

Windows + Illustrator 2020 一键安装面板：输入袋型参数，实时在画布生成八边封展开刀模（刀模线、封边线、拉链区线、提手孔、出血边界、尺寸标注），不生成中间文件、不切换软件。

## 技术架构

- **CEP 9 面板**（HTML/CSS/JS）内嵌 Illustrator，参数变化 450ms 防抖后调用 ExtendScript
- **ExtendScript 引擎**分两层：`geometry.jsx` 纯几何（Node 可单测）、`main.jsx` 负责 AI 文档/图层/路径/画板
- **不使用官方 MCP**：Illustrator 内置 MCP 仅 Beta 30.4+，本地 MCP 集成 2027 年才 private beta，均不适用于 AI 2020
- **不接入模型 API**（一期）：几何必须确定性生成；二期如需自然语言，只做“NL → 参数 JSON”解析层

## 目录结构

```
extension/            CEP 9 扩展（安装到用户级 CEP 目录）
  CSXS/manifest.xml   CSXS 9.0，菜单名“自动排版”
  index.html          参数面板
  js/main.js          面板逻辑、evalScript 调用
  js/CSInterface.js   Adobe 官方库
  jsx/geometry.jsx    八边封几何引擎（纯 ES3）
  jsx/main.jsx        AI 绘制层
tools/
  analyze_sample.py   样本 AI 只读解析（PyMuPDF）
  test_geometry.js    Mac 上几何回归测试
  build_dist.js       复制扩展（.jsx 加 BOM）+ 调 makensis 打包
installer/packauto.nsi NSIS 安装/卸载脚本
docs/params.md        几何口径与样本校准记录
dist/                 构建产物
```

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

## 参数口径（重要）

| 参数 | 默认 | 说明 |
|---|---|---|
| 袋宽 W | 135 | 前/后片宽（含立封） |
| 袋身刀模高 | 265 | **不是成品高**；样本文件名 260 为成品高，刀模高 265（顶部 5mm 封口余量） |
| 侧深 D / 底深 B | 75 / 75 | 八边封要求 B = D，面板默认联动，不等时警告 |
| 封边内缩 S | 10 | 封边在成品尺寸内，**不外加膜宽** |
| 侧片顶部下移 X | 68.5 | 侧片顶到袋身顶（拉链/上开口区） |
| 拉链区高 Z | 12 | 前/后片 3 条横线（0 / +6 / +12） |
| 底片间距 G | 0 | 样本为连刀 |
| 前后片圆角 R | 3 | 侧片、底片为直角 |
| 四周出血 K | 4.5 | 画板 = 刀模 + 2K |

计算式：

```
刀模宽 = 2 × (W + D)
刀模高 = 袋身刀模高 + G + B
画板   = 刀模 + 2 × 出血
侧片高 = 袋身刀模高 − X
```

完整实测依据见 [docs/params.md](docs/params.md)。

## 生成结果

- 图层：`PA_Dieline`（洋红实线）、`PA_Crease`（蓝虚线，一期空）、`PA_Bleed`（绿虚线）、`PA_Annotation`（黑色标注）、`PA_Artwork`（空白设计层）
- 刀模/出血/标注图层自动锁定；`PA_Artwork` 可编辑
- 文档名 `PA_` 前缀；重复生成只清理 `PA_` 图层，不动其他内容
- “新建文档”按钮强制新建，避免覆盖当前 PA 文档

## 已知限制

- AI 2020 的文档 bleed 属性只读，无法脚本设置；本项目用“画板 = 刀模 + 出血 + 画板边缘出血线”表达，导出 PDF 时需在导出面板勾选“使用文档出血”或手动设置。
- 未签名 CEP 扩展依赖 PlayerDebugMode；安装包可能触发 SmartScreen“未知发布者”，内部使用可接受。
- CEP 弃用路线：Illustrator CEP 面板 2028-12 默认禁用、2029-12 移除；AI 2020 固定版本不受影响。
- 一期不含：自动拼版、印刷标记（色标/套准）、PDF 导出、自然语言输入。
- 样本无 45° 三角折线与独立压痕层（折角由制袋机完成），一期保持一致。

## 验收清单（Windows + AI 2020）

1. 安装包运行完成，扩展目录存在，注册表值为 1
2. 重启 AI，菜单出现“窗口 > 扩展功能 > 自动排版”
3. 面板显示“引擎已加载”，输入 135/265/75/4.5 生成：
   - 刀模 420 × 340，画板 429 × 349
   - 侧片高 196.5，提手孔 70×20
   - 5 个 PA_ 图层齐全，刀模为洋红实线、出血为绿虚线
4. 修改袋宽为 150，画布自动重绘，刀模宽变为 450
5. 与样本 `261204蛋白粉135x260+751kg.ai` 对比：主结构 420×340、侧片顶线、封边内框位置一致（误差 ≤1mm）
6. 卸载后面板消失，扩展目录清理干净
