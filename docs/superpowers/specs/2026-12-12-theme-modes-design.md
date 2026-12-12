# RacePulse 白天 / 夜间双主题

日期：2026-12-12
状态：待确认

## 意图与原因

平台目前只有深色界面。需要提供**白天**与**夜间**两种显示模式，让用户在明亮环境下也能舒适阅读，同时保留现有深色赛道氛围。夜间模式沿用当前视觉；白天模式是一套完整的浅色界面，登录页使用用户提供的白天赛道照片。

## 目标

- 顶栏语言切换旁、登录页都有主题切换，两个选项：白天 / 夜间。
- 选择写入 localStorage（`racepulse_theme`），刷新后保留；默认**夜间**（保持现有观感）。
- 全站生效：外壳、面板、表格、表单、按钮、徽章、图表、登录页玻璃卡与加载页。
- 登录页两套首图：夜间用现有夜景图，白天用新的白天赛道图；玻璃卡在白天为白色磨砂、深色文字。
- 切换后立即生效，不发生整页刷新；首次加载前应用已保存主题，避免闪白/闪黑。
- 保持中英文文案齐全、键盘可操作、对比度可读；不新增依赖。

## 非目标

- 不跟随操作系统 `prefers-color-scheme` 自动切换，只提供两个显式模式。
- 不做账号级主题偏好（不入库、不跨设备同步）。
- 不增加第三种主题（如高对比度、纯黑 OLED）。
- 不调整布局、字体、信息架构，也不改动数据语义色（旗帜、车队、车手调色板）。
- 不给主题切换加过渡动画。

## 约束

- 复用现有 CSS 变量体系；不引入 CSS-in-JS 或主题库。
- 现有 `styles.css` 中 92 处 `var(--…)` 继续有效；硬编码的图表/提示框颜色改为主题令牌。
- Recharts 的坐标轴、网格、图例、Tooltip 在两套主题下都要可读。
- 登录页现有深色玻璃规则不能影响其他页面。
- `web/src/i18n/messages.ts` 的 zh/en 键必须一一对应。
- 现有测试、TypeScript 与生产构建必须通过。

## 方案

考虑过：

- **A. `data-theme` 属性 + CSS 变量覆盖（采用）**：`:root` 保留夜间值，`[data-theme="light"]` 覆盖为白天值。现有样式已高度令牌化，改动集中、无运行时样式计算，SSR/首屏都简单。
- **B. 在 `<body>` 上切 class**：效果相同，但语义不如 `data-theme` 清晰，也不方便后续扩展第三个主题。
- **C. JS 主题对象 + 内联样式**：需要重写全部样式并让所有组件读主题，改动面大且容易漏。
- **D. 只跟随系统配色**：实现最省，但不满足“手动设置两个模式”的要求。

## 具体设计

### 主题状态

- 新文件 `web/src/theme/store.ts`：
  - `export type Theme = 'light' | 'dark'`
  - `loadTheme(): Theme` — 读取 localStorage `racepulse_theme`，非法值或不可用时返回 `'dark'`。
  - `applyTheme(theme: Theme): void` — 设置 `document.documentElement.dataset.theme` 并写入 localStorage（storage 不可用时忽略）。
- 新文件 `web/src/theme/index.tsx`：`ThemeProvider` / `useTheme()`，结构参照 `web/src/i18n/index.tsx`。切换时同步 `applyTheme` 再更新 state。
- `web/src/main.tsx` 在 `createRoot` 前调用一次 `applyTheme(loadTheme())`；`web/index.html` 的 `<head>` 末尾加一段极简内联脚本，提前把已保存主题写到 `<html data-theme>`，避免 CSS 已绘制后才变色。默认夜间时 `data-theme="dark"`。
- 新文件 `web/src/components/ThemeSwitch.tsx`：两个按钮（☀ / ☾），`aria-label` 使用翻译后的“白天/夜间”，`aria-pressed` 标记当前项，样式与 `lang-switch` 同一视觉语言。
- 位置：`Layout` 顶栏 `.status` 内、`LangSwitch` 左侧；登录页底部与语言切换并排（新增 `.auth-prefs` 容器）。

### 颜色令牌

`:root` 保留现有夜间值，并新增：

```css
color-scheme: dark;
--chart-grid: rgba(255, 255, 255, 0.06);
--chart-axis: #5f6773;
--glass-bg: linear-gradient(150deg, rgba(26,33,46,.62), rgba(8,11,17,.55));
--glass-border: rgba(255,255,255,.16);
--glass-input-bg: rgba(255,255,255,.06);
--glass-input-border: rgba(255,255,255,.16);
--glass-text: #fff;
--glass-muted: rgba(232,234,238,.66);
--glass-hint: rgba(232,234,238,.46);
--glass-placeholder: rgba(232,234,238,.34);
--glass-chip-bg: rgba(255,255,255,.05);
--glass-chip-border: rgba(255,255,255,.15);
--glass-link: #8cc8ff;
--glass-autofill: rgba(20,26,36,.92);
--auth-image: url('/login-hero.jpg');
--auth-scrim-x: linear-gradient(100deg, rgba(5,8,12,.18) 0%, rgba(5,8,12,.10) 38%, rgba(5,8,12,.72) 70%, rgba(5,8,12,.90) 100%);
--auth-scrim-y: linear-gradient(180deg, rgba(5,8,12,.50) 0%, rgba(5,8,12,.05) 32%, rgba(5,8,12,.72) 100%);
--auth-position: center 45%;
--auth-scrim-mobile: linear-gradient(180deg, rgba(5,8,12,.45) 0%, rgba(5,8,12,.78) 100%);
--auth-position-mobile: 58% 35%;
```

`[data-theme="light"]`：

```css
color-scheme: light;
--bg: #eef1f5;
--bg-elevated: #f6f8fb;
--bg-panel: #ffffff;
--bg-inset: #f1f4f8;
--border: #dbe1e9;
--border-strong: #b8c2cf;
--text: #141a22;
--text-dim: #556071;
--text-faint: #7b8695;
--red: #e10600;
--red-bright: #c90000;
--green: #0a7f36;
--purple: #6f2bc4;
--amber: #946200;
--blue: #0b63c5;
--cyan: #0b7285;
--chart-grid: rgba(20, 26, 34, 0.09);
--chart-axis: #7b8695;
--glass-bg: linear-gradient(150deg, rgba(255,255,255,.80), rgba(255,255,255,.62));
--glass-border: rgba(255,255,255,.55);
--glass-input-bg: rgba(255,255,255,.60);
--glass-input-border: rgba(20,26,34,.16);
--glass-text: #141a22;
--glass-muted: #556071;
--glass-hint: #7b8695;
--glass-placeholder: #7b8695;
--glass-chip-bg: rgba(255,255,255,.42);
--glass-chip-border: rgba(20,26,34,.16);
--glass-link: #0b63c5;
--glass-autofill: rgba(255,255,255,.92);
--auth-image: url('/login-hero-day.jpg');
--auth-scrim-x: linear-gradient(100deg, rgba(255,255,255,0) 0%, rgba(255,255,255,.04) 38%, rgba(255,255,255,.62) 70%, rgba(255,255,255,.85) 100%);
--auth-scrim-y: linear-gradient(180deg, rgba(255,255,255,.25) 0%, rgba(255,255,255,0) 32%, rgba(255,255,255,.55) 100%);
--auth-scrim-mobile: linear-gradient(180deg, rgba(255,255,255,.18) 0%, rgba(255,255,255,.62) 100%);
--auth-position: center 55%;
--auth-position-mobile: 58% 45%;
```

### 登录页

- 现有 `.auth-hero` 的图片与遮罩改用 `--auth-image` / `--auth-scrim-*` / `--auth-position*` 变量；夜间观感保持不变。
- 玻璃卡与输入框改用 `--glass-*` 令牌，白天自动变成白色磨砂、深色文字；红色主按钮保持不变。
- 新增白天图 `web/public/login-hero-day.jpg`：源图是用户在本次会话提供的白天赛道照片（2688×1512），优化为 1920×1080、JPEG 质量约 78。
- 新增 `.auth-prefs`：语言与主题切换并排居中。

### 图表与图标

- `web/src/styles.css` 增加 Recharts 主题规则：
  - `.recharts-cartesian-grid line { stroke: var(--chart-grid); }`
  - `.recharts-cartesian-axis-tick text { fill: var(--chart-axis); }`
  - `.recharts-label { fill: var(--chart-axis); }`
  - `.recharts-legend-item-text { color: var(--text-dim) !important; }`
  - `.chart-tooltip` / `.chart-tooltip-label` 使用 `--bg-panel` / `--border-strong` / `--text` / `--text-dim`。
- `Live.tsx`、`History.tsx` 的 Tooltip 去掉硬编码深色内联样式，改用上述 class；`History.tsx` 中单圈遥测与天气图里的两个默认 `<Tooltip />` 也改为复用 `TooltipBox`，避免 Recharts 默认白底提示框在夜间模式下格格不入。坐标轴 tick 去掉硬编码 `fill`，交给 CSS；网格去掉硬编码 stroke，保留虚线。
- `History.tsx` 的下拉框改用 `.select` class（令牌化背景/边框/文字，样式与现有 `.field select` 一致）。
- `LapTrackMap.tsx` 的起终点文字改为 `className="track-label"`，CSS 设置 `fill: var(--chart-axis)`；轨迹蓝线与起点绿点保留。
- `FlagIcon.tsx` 的黑白旗图案色与 `raceFlags.ts` / `viz.ts` 的语义色不变。

### 文案

新增 `MessageKey`（zh / en）：

- `theme.label`：显示模式 / Display mode
- `theme.light`：白天 / Light
- `theme.dark`：夜间 / Dark

### 文件清单

- 新建：`web/src/theme/store.ts`、`web/src/theme/index.tsx`、`web/src/components/ThemeSwitch.tsx`、`web/src/theme/store.test.ts`、`web/public/login-hero-day.jpg`
- 修改：`web/src/styles.css`、`web/src/main.tsx`、`web/index.html`、`web/src/components/Layout.tsx`、`web/src/views/Login.tsx`、`web/src/views/Live.tsx`、`web/src/views/History.tsx`、`web/src/components/LapTrackMap.tsx`、`web/src/i18n/messages.ts`

### 测试与验证

- `web/src/theme/store.test.ts`：无 localStorage 时默认 `dark`；`applyTheme('light')` 写入 `document.documentElement.dataset.theme` 并持久化（用最小 stub 模拟 `localStorage` / `document`）。
- `npm run test:web`、`npm test`（无服务端改动，确认不受影响）、两端 `tsc --noEmit`、Vite 生产构建。
- 用无头浏览器截图检查：登录页白天/夜间（桌面 + 移动）、历史页白天/夜间、至少一个图表页；确认文字、网格、Tooltip、下拉框对比度与玻璃卡可读性。

## 留给实现者的决定

- `ThemeSwitch` 的具体图标字符、按钮间距、移动端是否只显示图标。
- Recharts CSS 选择器覆盖不到时的局部处理方式。
- 白天主题中个别语义色的微调（只要保持可读与品牌一致）。
