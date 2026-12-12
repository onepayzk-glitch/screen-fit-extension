# ScreenFit — Chrome & Safari 网页自动适配屏幕插件

ScreenFit 是一个基于 Manifest V3 的跨浏览器扩展（原生兼容 **Google Chrome** 与 **Apple Safari macOS / iOS**），能够自动检测当前浏览器窗口与屏幕尺寸，动态消除网页横向溢出、自适应图片/视频/宽表格，并在遇到固定宽度老旧桌面页面时自动切换为等比缩放。

## 目录结构

- `extension/`：通用 Chrome / Safari WebExtension 源码（Manifest V3）
  - `manifest.json`：扩展清单（MV3）
  - `src/shared/storage.js`：跨浏览器（`browser` / `chrome`）全局与站点级规则存储
  - `src/shared/layout-math.js`：缩放比例计算与自适应策略决策模块
  - `src/content/adapt-engine.js` & `adapt.css`：页面尺寸监测与动态重排/缩放引擎
  - `src/background/service-worker.js`：标签页角标状态同步
  - `src/popup/`：扩展弹窗控制台（场景快捷预设、实时诊断、浅色/深色模式）
  - `src/options/`：规则管理与高级设置页（屏幕宽度分段规则、站点规则管理、JSON 导入/导出）
  - `icons/`：多分辨率 PNG 图标（16 / 32 / 48 / 128 / 256 / 512）
- `safari/ScreenFit/ScreenFit.xcodeproj`：使用 `safari-web-extension-converter` 生成的 Safari 通用工程（支持 macOS & iOS）
- `tests/extension.test.js`：Node 自动化单元测试
- `scripts/generate_icons.py`：图标生成脚本

## 核心功能

1. **智能自动（默认）**：
   - 自动检测当前视口宽度与页面真实内容宽度（含 `ResizeObserver`、窗口缩放及动态 DOM 变更监听）。
   - 若页面本身已响应式适配（无横向溢出），保持原样不破坏布局。
   - 若检测到局部横向溢出，优先执行非破坏性**流式重排**（`max-width: 100%`、弹性换行、宽表格独立横向滚动、代码块自动换行、大图/视频自适应）。
   - 若重排后仍存在刚性固定宽度溢出（如老式 ERP/后台固定 `1200px` 布局），自动切换为**等比缩放**使整页完整落入当前窗口。
2. **流式重排 / 等比缩放 / 关闭**：支持按站点单独切换模式与自定义缩放比例（35%–140%）。
3. **阅读舒适增强**：可选“最小可读字号保护”（13/14/16 px）与“超宽屏正文宽度限制”（960/1160/1360 px 自动居中）。
4. **按屏幕宽度自动分段切换**：可按窄屏分屏（如 `≤ 768px`）、常规笔记本、超宽屏（如 `≥ 1601px`）自动切换不同策略，拖窗分屏或跨设备自动生效。
5. **跨设备同步与快捷键**：通过 `storage.sync`（Safari iCloud / Chrome 账号同步）及 JSON 导入导出备份规则；支持 `Alt+Shift+A`（macOS 为 `Option+Shift+A`）一键开关当前网页适配。

## 在 Chrome 中安装使用

1. 打开 Chrome 地址栏输入 `chrome://extensions/` 并回车。
2. 打开右上角 **开发者模式**。
3. 点击 **加载已解压的扩展程序**，选择本项目的 `extension/` 目录即可生效。

## 在 Safari（macOS / iOS）中运行

项目已预生成 Xcode 工程：`safari/ScreenFit/ScreenFit.xcodeproj`。

### macOS Safari
1. 使用 Xcode 打开 `safari/ScreenFit/ScreenFit.xcodeproj`。
2. 选择 Scheme `ScreenFit (macOS)`，点击 Run（`Cmd + R`）运行容器 App。
3. 打开 Safari → **设置（Settings）→ 扩展（Extensions）**，勾选 **ScreenFit**，并在“网站”权限中允许其访问网站。
   - 若使用自签名开发构建未显示，可在 Safari → **设置 → 高级** 开启“在菜单栏中显示开发菜单”，然后在顶部菜单 **开发 → 允许未签名的扩展** 中开启。

### iOS / iPadOS Safari
1. 在 Xcode 中选择 `ScreenFit (iOS)` Scheme，设置您的 Apple Developer Team 签名并运行到真机或模拟器。
2. 在 iPhone / iPad 的 **设置 → Safari 浏览器 → 扩展** 中启用 **ScreenFit** 并授予网页访问权限。

## 运行测试

```bash
node --test tests/extension.test.js
```
