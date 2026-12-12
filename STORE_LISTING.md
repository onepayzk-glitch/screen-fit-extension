# ScreenFit 商店上架文案与审核资料模板

> GitHub Pages 上线后，以下两个链接可直接填入 Chrome Web Store 与 Apple App Store 后台：
> - **支持 / 主页链接（Support URL）**：`https://onepayzk-glitch.github.io/screen-fit-extension/`
> - **隐私政策链接（Privacy Policy URL）**：`https://onepayzk-glitch.github.io/screen-fit-extension/privacy.html`

---

## 一、中文上架文案（简体中文）

### 应用名称
**ScreenFit — 网页自动适配屏幕**

### 副标题 / 一句话简介（≤ 132 字符）
让任意网页自动适配当前屏幕与分屏窗口：智能消除横向溢出、自适应宽表格与大图，并支持老旧桌面页面等比缩放。

### 详细描述
经常在笔记本分屏、iPad、手机或 34 寸带鱼屏上浏览网页时遇到排版错乱、内容被截断、必须左右拖拽横向滚动条？

**ScreenFit** 能够实时检测您的窗口与屏幕尺寸，在不破坏现代响应式网站的前提下，自动修复各类不适配的网页：

- **智能自动适配**：若页面已响应式适配则保持原样；检测到横向溢出时，优先使用非破坏性的**流式重排**（宽表格独立横向滚动、代码块换行、大图/视频自适应、弹性换行）；遇到写死宽度的老旧 ERP/教务/管理后台，自动切换为**等比缩放**使整页完整显示。
- **按屏幕宽度自动分段**：可为「窄屏/分屏」「常规桌面」「超宽屏/带鱼屏」设置不同适配模式与字号，拖窗分屏或跨设备自动切换。
- **阅读舒适增强**：支持最小可读字号保护（13–16 px）与超宽屏正文最大宽度自动居中（960 / 1160 / 1360 px）。
- **场景快捷预设 & 站点独立规则**：内置「均衡自动 / 老旧后台缩放 / 超宽屏阅读 / 分屏防溢出」一键预设，支持按域名记忆独立策略与快捷键 `Alt+Shift+A`（macOS 为 `Option+Shift+A`）一键开关。
- **隐私安全**：100% 本地运行，不收集或上传任何浏览数据，支持通过浏览器自带同步（Safari iCloud / Chrome 账号）同步规则。

---

## 二、English Store Listing Copy

### App Name
**ScreenFit — Auto-Fit Webpages to Any Screen**

### Short Description (Summary)
Automatically adapts webpages to any screen or split-window size—fixing horizontal overflow, wrapping wide tables, and smartly scaling legacy pages.

### Full Description
Tired of horizontal scrollbars, clipped layouts on split-screen windows, tiny text on mobile/tablet, or overly wide lines on ultrawide monitors?

**ScreenFit** continuously monitors your viewport size and intelligently adapts webpages without breaking already-responsive sites:

- **Smart Auto Mode**: Leaves well-responsive pages untouched. When horizontal overflow is detected, it first applies non-destructive **Reflow** (scrollable wide tables, wrapped code blocks, responsive media, flex wrapping), and automatically falls back to proportional **Smart Scale** on rigid fixed-width legacy dashboards.
- **Width Breakpoint Profiles**: Automatically switch strategies across Narrow/Split-screen, Standard Desktop, and Ultrawide tiers as you resize your window or switch devices.
- **Reading Comfort**: Enforce a minimum readable font size (13–16 px) and center overly wide article content (960 / 1160 / 1360 px) on large displays.
- **Quick Scene Presets & Per-Site Rules**: One-click presets (*Balanced Auto*, *Legacy Admin Scale*, *Ultrawide Reader*, *Split-Screen Reflow*), per-domain overrides, JSON backup, and `Alt+Shift+A` (`Option+Shift+A` on macOS) quick toggle.
- **Privacy First**: Runs 100% locally inside your browser with zero tracking or external servers. Supports native browser sync (`storage.sync` via iCloud on Safari or Google Account on Chrome).

---

## 三、审核权限说明（直接复制到 Chrome / Apple 审核表单）

### Chrome Web Store 权限说明（Single Purpose & Permissions Justification）
- **Single Purpose**: Automatically detect webpage horizontal overflow and adapt webpage layout or scale to fit the user's current screen/window width.
- **Host Permissions (`http://*/*`, `https://*/*`)**: Required so ScreenFit can measure viewport vs. content width and inject adaptive CSS/scaling rules automatically on whichever webpage the user visits. All processing happens strictly locally with no network requests.
- **`storage`**: Stores the user's global defaults, width breakpoint profiles, and per-domain adaptation rules locally (and via `storage.sync` when enabled).
- **`activeTab`**: Reads the active tab's URL/hostname and communicates real-time layout diagnostics to the extension popup when opened by the user.

### Apple App Store Review Notes（Safari 审核备注）
> How to test ScreenFit:
> 1. Launch the ScreenFit app, click "Open Safari Settings" (or open Safari Settings → Extensions on macOS / Settings → Safari → Extensions on iOS), enable **ScreenFit**, and allow website access.
> 2. Open any fixed-width desktop webpage or narrow your Safari browser window (e.g. split-screen width).
> 3. ScreenFit automatically removes horizontal overflow using responsive reflow or proportional scaling. Click the ScreenFit toolbar icon to inspect live viewport/content width metrics and switch between *Smart Auto*, *Reflow*, *Scale*, or *Ultrawide Reader* presets.
