# RacePulse 白天/夜间双主题 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为 RacePulse 增加白天与夜间两套主题，可手动切换、刷新后保留，并让登录页、全站界面与图表都跟随主题。

**Architecture:** 在 `<html>` 上设置 `data-theme`，`:root` 保留夜间变量，`[data-theme="light"]` 覆盖为白天变量。主题状态放在独立的 `web/src/theme` store/provider 中，参照现有 i18n 结构；登录页通过玻璃令牌（`--glass-*`）和两张首图令牌（`--auth-*`）切换。图表通过新增的 `--chart-grid` / `--chart-axis` 和 CSS 选择器适配，两个 Recharts 默认 Tooltip 改为复用主题化 `TooltipBox`。

**Tech Stack:** React 19、TypeScript、Vite、原生 CSS 变量、Recharts、Vitest。

**Spec:** [docs/superpowers/specs/2026-12-12-theme-modes-design.md](../specs/2026-12-12-theme-modes-design.md)

## Global Constraints

- 只有两个主题：`light`（白天）/ `dark`（夜间）；默认 `dark`。
- localStorage key 固定为 `racepulse_theme`；`<html>` 属性为 `data-theme="light" | "dark"`。
- 不跟随 `prefers-color-scheme` 自动切换；不做账号级同步；不加第三个主题。
- 不新增依赖；不调整布局、字体、信息架构；不加主题切换动画。
- 夜间观感保持现状；白天使用冷灰底 `#eef1f5`、白色面板、深色文字与同一 RacePulse 红。
- 登录页：夜间用 `/login-hero.jpg`，白天用 `/login-hero-day.jpg`；白天玻璃卡为白色磨砂、深色文字。
- zh/en 文案键必须一一对应；`npm run test:web`、两端 `tsc --noEmit`、Vite 构建必须通过。
- 提交信息末尾附 `Co-Authored-By: Claude Code <noreply@anthropic.com>`。

**前置：** 工作区里上一轮登录首图改动（`web/public/`、`web/src/views/Login.tsx`、`web/src/styles.css`）尚未提交。开始 Task 1 前先单独提交它：

```bash
git add web/public/login-hero.jpg web/src/views/Login.tsx web/src/styles.css
git commit -m "feat(web): add race hero image and glass login panel" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

## Review Focus

1. **首次加载的主题与持久化**：已保存 `light` 时刷新，首屏必须是白天，不能先闪夜间再切换；非法/缺失值时回落夜间（Task 1、2）。
2. **登录页白天可读性**：白天图的亮部上，玻璃卡文字、输入框、提示和链接仍清晰；夜间与现在一致（Task 4、6 截图）。
3. **图表两套主题**：网格、坐标轴、图例、Tooltip 在白天/夜间都可读；夜间不能再出现 Recharts 默认白底 Tooltip（Task 3、5、6 截图）。
4. **原生控件与下拉框**：滚动条、`select` 弹出层与 History 的下拉框跟随主题，不出现白底黑字的突兀控件（Task 3、5、6）。
5. **两个入口的切换一致性**：顶栏与登录页都能切换，`aria-pressed` 正确；切换后所有已挂载页面立即变化（Task 2、6）。

---

### Task 1: 主题存储

**Files:**
- Create: `web/src/theme/store.ts`
- Create: `web/src/theme/store.test.ts`

**Interfaces:**
- Produces:
  - `type Theme = 'light' | 'dark'`
  - `loadTheme(): Theme` — 读取 `localStorage['racepulse_theme']`，非法值或不可用时返回 `'dark'`。
  - `applyTheme(theme: Theme): void` — 写入 `document.documentElement.dataset.theme` 并持久化同值；storage 不可用时忽略。

- [ ] **Step 1: Write the failing tests**

`web/src/theme/store.test.ts`：

```ts
import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyTheme, loadTheme } from './store';

afterEach(() => vi.unstubAllGlobals());

describe('theme store', () => {
  it('没有 localStorage 时默认 dark', () => {
    expect(loadTheme()).toBe('dark');
  });

  it('读取已保存的 light / dark，忽略非法值', () => {
    vi.stubGlobal('localStorage', { getItem: () => 'light', setItem: () => {} });
    expect(loadTheme()).toBe('light');

    vi.stubGlobal('localStorage', { getItem: () => 'sepia', setItem: () => {} });
    expect(loadTheme()).toBe('dark');
  });

  it('applyTheme 设置 html data-theme 并持久化', () => {
    const setItem = vi.fn();
    vi.stubGlobal('localStorage', { getItem: () => null, setItem });
    const dataset: Record<string, string> = {};
    vi.stubGlobal('document', { documentElement: { dataset } });

    applyTheme('light');

    expect(dataset.theme).toBe('light');
    expect(setItem).toHaveBeenCalledWith('racepulse_theme', 'light');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test -w web -- src/theme/store.test.ts`
Expected: FAIL，`Cannot find module './store'`。

- [ ] **Step 3: Implement `web/src/theme/store.ts`**

```ts
export type Theme = 'light' | 'dark';

const STORAGE_KEY = 'racepulse_theme';

export function loadTheme(): Theme {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    if (value === 'light' || value === 'dark') return value;
  } catch {
    /* no storage available */
  }
  return 'dark';
}

export function applyTheme(theme: Theme): void {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = theme;
  }
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    /* ignore */
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test -w web -- src/theme/store.test.ts`
Expected: PASS。

- [ ] **Step 5: Commit**

```bash
git add web/src/theme/store.ts web/src/theme/store.test.ts
git commit -m "feat(web): add persisted theme store" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 2: 主题 Provider、切换控件与挂载

**Files:**
- Create: `web/src/theme/index.tsx`
- Create: `web/src/components/ThemeSwitch.tsx`
- Modify: `web/src/main.tsx`
- Modify: `web/index.html`
- Modify: `web/src/components/Layout.tsx`
- Modify: `web/src/views/Login.tsx`
- Modify: `web/src/i18n/messages.ts`
- Modify: `web/src/styles.css`

**Interfaces:**
- Consumes: `loadTheme()`、`applyTheme()`、`type Theme`（Task 1）。
- Produces:
  - `ThemeProvider({ children })`
  - `useTheme(): { theme: Theme; setTheme: (theme: Theme) => void }`
  - `ThemeSwitch()` — 无 props，读取 `useTheme()` 与 `useI18n()`。

- [ ] **Step 1: Add i18n keys**

在 `messages.ts` 的 `zh` 与 `en` 同一位置加入：

```ts
// zh
'theme.label': '显示模式',
'theme.light': '白天',
'theme.dark': '夜间',

// en
'theme.label': 'Display mode',
'theme.light': 'Light',
'theme.dark': 'Dark',
```

- [ ] **Step 2: Create `web/src/theme/index.tsx`**

参照 `web/src/i18n/index.tsx`：

```tsx
import { createContext, useContext, useState, type ReactNode } from 'react';
import { applyTheme, loadTheme, type Theme } from './store';

interface ThemeValue {
  theme: Theme;
  setTheme: (theme: Theme) => void;
}

const ThemeContext = createContext<ThemeValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(() => loadTheme());
  const setTheme = (next: Theme) => {
    applyTheme(next);
    setThemeState(next);
  };
  return <ThemeContext.Provider value={{ theme, setTheme }}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}

export type { Theme };
```

- [ ] **Step 3: Create `web/src/components/ThemeSwitch.tsx`**

```tsx
import { useI18n } from '../i18n';
import { useTheme, type Theme } from '../theme';

const THEMES: { value: Theme; icon: string; key: 'theme.light' | 'theme.dark' }[] = [
  { value: 'light', icon: '☀', key: 'theme.light' },
  { value: 'dark', icon: '☾', key: 'theme.dark' },
];

export function ThemeSwitch() {
  const { theme, setTheme } = useTheme();
  const { t } = useI18n();
  return (
    <div className="theme-switch" role="group" aria-label={t('theme.label')}>
      {THEMES.map((item) => (
        <button
          key={item.value}
          type="button"
          className={`theme-btn${theme === item.value ? ' on' : ''}`}
          aria-label={t(item.key)}
          aria-pressed={theme === item.value}
          title={t(item.key)}
          onClick={() => setTheme(item.value)}
        >
          <span aria-hidden="true">{item.icon}</span>
        </button>
      ))}
    </div>
  );
}
```

- [ ] **Step 4: Mount early and wrap the app**

- `web/index.html`：在 `<title>` 前加内联脚本：

```html
<script>
  try {
    var theme = localStorage.getItem('racepulse_theme');
    if (theme === 'light' || theme === 'dark') {
      document.documentElement.dataset.theme = theme;
    }
  } catch (e) {}
</script>
```

- `web/src/main.tsx`：在 `createRoot` 前调用 `applyTheme(loadTheme())`，并用 `ThemeProvider` 包住 `I18nProvider`。导入：
  `import { applyTheme, loadTheme } from './theme/store';`
  `import { ThemeProvider } from './theme';`

- [ ] **Step 5: Place the switch**

- `Layout.tsx`：导入 `ThemeSwitch`，在 `.status` 内、`<LangSwitch />` 之前渲染 `<ThemeSwitch />`。
- `Login.tsx`：导入 `ThemeSwitch`；把底部的 `<div style={{ marginTop: 10, display: 'flex', justifyContent: 'center' }}><LangSwitch /></div>` 换成：

```tsx
<div className="auth-prefs">
  <LangSwitch />
  <ThemeSwitch />
</div>
```

- [ ] **Step 6: Style the switch**

在 `styles.css` 的 `.lang-switch` 规则后加入：

```css
.theme-switch { display: flex; border: 1px solid var(--border); border-radius: var(--radius-sm); overflow: hidden; }
.theme-switch .theme-btn { background: none; border: none; color: var(--text-dim); padding: 3px 9px; font-size: 13px; line-height: 1.4; }
.theme-switch .theme-btn.on { background: var(--bg-panel); color: var(--text); }
.theme-switch .theme-btn:hover { color: var(--text); }
.auth-prefs { margin-top: 10px; display: flex; justify-content: center; align-items: center; gap: 8px; }
```

并在登录玻璃作用域内补：

```css
.auth-hero .theme-switch { border-color: rgba(255, 255, 255, 0.14); }
.auth-hero .theme-btn { color: rgba(232, 234, 238, 0.55); }
.auth-hero .theme-btn.on { background: rgba(255, 255, 255, 0.12); color: #fff; }
```

- [ ] **Step 7: Run tests and typecheck**

Run: `npm run test:web`
Expected: PASS（含 messages key 对齐）。

Run: `cd web && npx -y node@22 ../node_modules/typescript/bin/tsc --noEmit`
Expected: 无错误。

- [ ] **Step 8: Commit**

```bash
git add web/src/theme/index.tsx web/src/components/ThemeSwitch.tsx web/src/main.tsx web/index.html web/src/components/Layout.tsx web/src/views/Login.tsx web/src/i18n/messages.ts web/src/styles.css
git commit -m "feat(web): add theme provider and switch" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 3: 白天令牌与全站基础样式

**Files:**
- Modify: `web/src/styles.css`

**Interfaces:**
- Produces: `[data-theme="light"]` 覆盖块；新令牌 `--chart-grid`、`--chart-axis`、`--glass-*`、`--auth-*`；`.select`、`.chart-tooltip`、`.chart-tooltip-label`、`.track-label` 规则。

- [ ] **Step 1: Add night defaults and light overrides**

按 Spec 的「颜色令牌」一节，把夜间新令牌加入 `:root`（`color-scheme: dark`、图表、玻璃、首图令牌），并新增完整的 `[data-theme="light"] { ... }` 块（含 `color-scheme: light` 和白天令牌值）。`--auth-position` / `--auth-position-mobile` 在白天分别覆盖为 `center 55%` 与 `58% 45%`。

- [ ] **Step 2: Add shared component rules**

在表单/杂项区域追加：

```css
.select {
  background: var(--bg-inset); border: 1px solid var(--border);
  color: var(--text); padding: 7px 10px; border-radius: var(--radius-sm);
}
.chart-tooltip {
  background: var(--bg-panel); border: 1px solid var(--border-strong);
  border-radius: var(--radius); padding: 8px 11px; font-size: 12.5px; color: var(--text);
}
.chart-tooltip-label {
  font-family: var(--mono); color: var(--text-dim); margin-bottom: 4px;
}
.track-label { fill: var(--chart-axis); font-size: 12px; }
```

图表主题规则：

```css
.recharts-cartesian-grid line { stroke: var(--chart-grid); }
.recharts-cartesian-axis-tick text { fill: var(--chart-axis); }
.recharts-label { fill: var(--chart-axis); }
.recharts-legend-item-text { color: var(--text-dim) !important; }
```

- [ ] **Step 3: Verify**

Run: `cd web && npx -y node@22 ../node_modules/typescript/bin/tsc --noEmit`
Expected: 无错误。

Run: `npm run test:web`
Expected: PASS。

- [ ] **Step 4: Commit**

```bash
git add web/src/styles.css
git commit -m "feat(web): add light theme tokens and chart styling" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 4: 登录页白天首图与玻璃主题化

**Files:**
- Create: `web/public/login-hero-day.jpg`
- Modify: `web/src/styles.css`

**Interfaces:**
- Consumes: `--glass-*`、`--auth-*`（Task 3）。

- [ ] **Step 1: Add the day image**

源图是本次会话用户提供的白天赛道照片。用 `sips` 优化：

```bash
sips -Z 1920 -s format jpeg -s formatOptions 78 \
  /private/tmp/claude-501/-Users-zhangxiaodie-Desktop-software-engineering/a6121501-964f-4d61-81fa-73b8aa5d2aff/images/2.jpg \
  --out web/public/login-hero-day.jpg
```

Expected: `web/public/login-hero-day.jpg` 存在，1920×1080，约 300–600KB。

- [ ] **Step 2: Refactor auth rules to tokens**

把 `.auth-hero` 的 `background` 改为：

```css
background:
  var(--auth-scrim-x),
  var(--auth-scrim-y),
  var(--auth-image) var(--auth-position) / cover no-repeat,
  var(--bg);
```

移动端媒体查询改为 `var(--auth-scrim-mobile)` 与 `var(--auth-image) var(--auth-position-mobile) / cover no-repeat`。

把 `.auth-card` 的边框/背景/阴影、`::before` 高光，以及 `.field input`、`.field label`、`.sub`、`.hint`、`.chip`、`.lang-switch`、`.theme-switch`、`.auth-switch`、autofill 的颜色替换为对应的 `--glass-*` 令牌。夜间值与现在一致。

- [ ] **Step 3: Verify build**

Run: `cd web && npx -y node@22 ../node_modules/typescript/bin/tsc --noEmit && npx -y node@22 ../node_modules/vite/bin/vite.js build`
Expected: 构建成功，`web/dist/login-hero-day.jpg` 存在。

- [ ] **Step 4: Commit**

```bash
git add web/public/login-hero-day.jpg web/src/styles.css
git commit -m "feat(web): theme the login hero and glass panel" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 5: 图表与图标组件主题化

**Files:**
- Modify: `web/src/views/Live.tsx`
- Modify: `web/src/views/History.tsx`
- Modify: `web/src/components/LapTrackMap.tsx`

**Interfaces:**
- Consumes: `.chart-tooltip`、`.chart-tooltip-label`、`.select`、`.track-label`、`.recharts-*` 规则（Task 3）。

- [ ] **Step 1: Update tooltips**

- `Live.tsx` 的 `ChartTooltip` 根 `<div>`：删除内联 `background` / `border` / `borderRadius` / `padding` / `fontSize`，改为 `className="chart-tooltip"`。
- `History.tsx` 的 `TooltipBox`：签名改为
  `{ active?: boolean; payload?: {...}[]; label?: number; unit?: string; showLabel?: boolean }`，
  默认 `showLabel = true`；根节点用 `className="chart-tooltip"`，标签行用 `className="chart-tooltip-label"`；`showLabel === false` 时不渲染标签行。
- `History.tsx` 两处裸 `<Tooltip />` 改为：
  - 单圈遥测：`<Tooltip content={<TooltipBox unit=" km/h" showLabel={false} />} />`
  - 天气：`<Tooltip content={<TooltipBox showLabel={false} />} />`

- [ ] **Step 2: Remove hardcoded chart colors**

- `Live.tsx` 与 `History.tsx` 的 `<CartesianGrid>` 删除 `stroke="rgba(255,255,255,0.06)"`，保留 `strokeDasharray="3 3"`。
- 所有 `<YAxis>` 的 `tick={{ fill: '#5f6773', fontSize: 11 }}` 改为 `tick={{ fontSize: 11 }}`。
- History 的 `<XAxis>` 同样去掉 `fill`；`label` 去掉 `fill: '#5f6773'`，保留其余属性。

- [ ] **Step 3: Tokenize selects and track label**

- `History.tsx` 两个 `<select>` 删除内联 `style`，加 `className="select"`。
- `LapTrackMap.tsx` 的 `<text>` 改为 `className="track-label"`，删除 `fill` 与 `fontSize` 属性（字号由 CSS 提供）。

- [ ] **Step 4: Verify**

Run: `npm run test:web`
Expected: PASS。

Run: `cd web && npx -y node@22 ../node_modules/typescript/bin/tsc --noEmit && npx -y node@22 ../node_modules/vite/bin/vite.js build`
Expected: 无类型错误，构建成功。

- [ ] **Step 5: Commit**

```bash
git add web/src/views/Live.tsx web/src/views/History.tsx web/src/components/LapTrackMap.tsx
git commit -m "feat(web): theme charts, tooltips, and selects" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 6: 双主题视觉验收与修复

**Files:**
- Possibly modify: any file above if screenshots reveal contrast/layout issues.

**Interfaces:**
- Consumes: all previous tasks.

- [ ] **Step 1: Run the full verification baseline**

Run: `npm test && npm run test:web`
Expected: 全部 PASS。

Run: `cd web && npx -y node@22 ../node_modules/typescript/bin/tsc --noEmit && npx -y node@22 ../node_modules/vite/bin/vite.js build`
Expected: 无错误，构建成功。

- [ ] **Step 2: Capture day/night screenshots**

启动/确认服务（`http://localhost:4000`），用无头 Edge + CDP（`--remote-debugging-port=9222`）执行：

1. 打开页面后通过 `Runtime.evaluate` 设置 `localStorage.setItem('racepulse_theme', 'light')` 或 `'dark'`，再 `Page.reload`。
2. 截取：
   - 登录页白天、夜间（1440×900 与 390×844）
   - 注册态白天（1440×900）
   - 历史页白天、夜间（1440×900）
   - 实时页白天、夜间（用 `POST /api/auth/login` 取 demo token，`localStorage.setItem('f1_token', token)` 后刷新）
3. 用 Read 查看截图，确认：登录文字/输入框可读；图表网格/坐标轴/Tooltip 正确；History 下拉框与页面同色；没有默认白底 Tooltip。

- [ ] **Step 3: Fix what the screenshots reveal**

只修对比度、漏改的硬编码颜色、玻璃卡在亮部不可读等验收问题；每处修复后重跑 `npm run test:web` 与构建。若需要，重复 Step 2。

- [ ] **Step 4: Commit fixes (only if Step 3 changed files)**

```bash
git add -A web/src web/public web/index.html
git commit -m "fix(web): polish light and dark theme contrast" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

- [ ] **Step 5: Commit the design and plan docs**

```bash
git add docs/superpowers/specs/2026-12-12-theme-modes-design.md docs/superpowers/plans/2026-12-12-theme-modes.md
git commit -m "docs: add theme modes design and plan" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
```
