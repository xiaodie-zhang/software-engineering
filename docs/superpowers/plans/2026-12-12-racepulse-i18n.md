# RacePulse 更名与中英文切换 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把可见品牌统一为 RacePulse，并让用户在中/英文之间切换整套界面语言（默认英文，选择持久化）。

**Architecture:** 前端自建轻量 i18n：一个键值字典（`zh` 为键来源，`en` 用 `Record<MessageKey, string>` 保证齐全）+ 一个不依赖 React 的 store（读写 localStorage、翻译）+ 一个 I18nProvider/useI18n。服务端所有错误响应增加稳定 `code`，前端 `api()` 与 WS 错误按 code 翻译，未知 code 回退服务端原文。品牌更新为文字 `Race` + 红色 `Pulse`。

**Tech Stack:** React 19 + TypeScript + Vite；Fastify + `node:sqlite`；Vitest 5。

**Spec:** [docs/superpowers/specs/2026-12-12-racepulse-i18n-design.md](../specs/2026-12-12-racepulse-i18n-design.md)

## Global Constraints

- 不新增依赖；不引 `react-i18next`。
- 默认语言 **英文**；localStorage key 固定为 `racepulse_lang`，值为 `'en' | 'zh'`。
- 可见品牌统一为 `Race` + 红色 `Pulse`；工作区包名保留 `@f1/server` / `@f1/web`。
- 不翻译 OpenF1 数据（session/国家/车手名、赛事原始消息）与代码示例。
- 服务端错误必须带稳定 `code`；未知 code 前端回退到服务端 `error` 原文，不能显示空白。
- 语言切换要覆盖游客、登录页、登录后的所有视图；`document.documentElement.lang` 与 `document.title` 随语言更新。
- Node.js ≥ 22；本机服务/构建使用 `npx -y node@22`（系统 Node 26 与部分依赖不兼容）。
- UI 文案同时维护 zh 与 en，键必须一一对应。

## Review Focus

1. **首次访问（无 localStorage）**：默认英文，顶栏品牌 RacePulse，导航/历史页/登录页无中文残留。
2. **切换中文**：已挂载的所有视图立即更新（不是只更新新页面），刷新后仍为中文；`document.documentElement.lang` 正确。
3. **服务端错误**：登录失败、未认证、限流等在中/英下都显示对应语言；未知 code 回退原文而非空白。
4. **游客与登录态**：两种模式都有语言切换；登录页也有；登录后语言保持。
5. **数据与代码不翻译**：OpenF1 赛事消息、session/国家/车手名、curl 示例保持原样。

---

### Task 1: i18n 基础设施 + 品牌 + 外壳与登录页

**Files:**
- Create: `web/src/i18n/messages.ts`
- Create: `web/src/i18n/store.ts`
- Create: `web/src/i18n/index.tsx`
- Create: `web/src/i18n/messages.test.ts`
- Create: `web/src/i18n/store.test.ts`
- Create: `web/src/components/Brand.tsx`
- Create: `web/src/components/LangSwitch.tsx`
- Modify: `web/src/main.tsx`
- Modify: `web/src/App.tsx`
- Modify: `web/src/components/Layout.tsx`
- Modify: `web/src/views/Login.tsx`
- Modify: `web/src/styles.css`
- Modify: `web/index.html`

**Interfaces:**
- Produces:
  - `type Lang = 'zh' | 'en'`
  - `type MessageKey = keyof typeof zh`
  - `type TFunction = (key: MessageKey, params?: Record<string, string | number>) => string`
  - `translate(lang: Lang, key: MessageKey, params?: Record<string, string | number>): string`
  - `getLang(): Lang`、`loadLang(): Lang`、`persistLang(lang: Lang): void`
  - `I18nProvider`、`useI18n(): { lang, setLang, t }`
  - `Brand()`、`LangSwitch()`
- Consumes: 无。

- [ ] **Step 1: 写 i18n 基础测试**

创建 `web/src/i18n/messages.test.ts`：

```ts
import { describe, expect, it } from 'vitest';
import { en, zh } from './messages';
import { translate } from './store';

describe('messages', () => {
  it('zh 的每个键在 en 中都有非空文案', () => {
    for (const key of Object.keys(zh) as (keyof typeof zh)[]) {
      expect(en[key], key).toBeTruthy();
    }
  });

  it('默认英文的标题与导航', () => {
    expect(en['app.title']).toBe('RacePulse · Live F1 Data');
    expect(en['nav.history']).toBe('History');
    expect(zh['nav.history']).toBe('历史查询');
  });

  it('插值替换 {name}', () => {
    expect(translate('en', 'common.driverNumber', { n: 44 })).toContain('44');
    expect(translate('zh', 'common.driverNumber', { n: 44 })).toContain('44');
  });
});
```

创建 `web/src/i18n/store.test.ts`：

```ts
import { describe, expect, it } from 'vitest';
import { loadLang } from './store';

describe('language store', () => {
  it('没有 localStorage 时默认英文', () => {
    expect(loadLang()).toBe('en');
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npm run test:web`
Expected: FAIL，`Failed to resolve import "./messages"` / `"./store"`。

- [ ] **Step 3: 实现字典、store 与 Provider**

`web/src/i18n/messages.ts` 至少包含以下键（zh 与 en 都要有）：

| key | zh | en |
|---|---|---|
| `app.title` | `RacePulse · 实时数据平台` | `RacePulse · Live F1 Data` |
| `app.tagline` | `实时数据平台` | `Live F1 Data` |
| `nav.label` | `导航` | `Navigation` |
| `nav.live` | `实时看板` | `Live` |
| `nav.subscriptions` | `订阅管理` | `Subscriptions` |
| `nav.history` | `历史查询` | `History` |
| `nav.developers` | `开发者` | `Developers` |
| `nav.profile` | `个人中心` | `Profile` |
| `common.logout` | `退出` | `Log out` |
| `common.loginRegister` | `登录 / 注册` | `Log in / Sign up` |
| `common.guest` | `游客` | `Guest` |
| `common.loading` | `加载中…` | `Loading…` |
| `common.guestBanner` | `游客模式 · 正在浏览历史数据；登录后可观看实时回放、创建订阅。` | `Guest mode · Browsing historical data. Log in to watch replays and create subscriptions.` |
| `common.railSource` | `数据源 OpenF1` | `Data source: OpenF1` |
| `common.railHistory` | `历史数据 2023 起` | `History from 2023` |
| `common.listSeparator` | `、` | `, ` |
| `common.allTypes` | `全部类型` | `All types` |
| `common.driverNumber` | `车手 #{n}` | `Driver #{n}` |
| `common.session` | `session {n}` | `session {n}` |
| `role.fan` | `普通用户` | `Fan` |
| `role.developer` | `开发者` | `Developer` |
| `lang.en` | `EN` | `EN` |
| `lang.zh` | `中文` | `中文` |
| `login.subtitle` | `赛车实时数据平台 · 登录后订阅你关心的车手与数据类型` | `Live F1 data platform · Log in to subscribe to the drivers and data you care about` |
| `login.username` | `用户名` | `Username` |
| `login.password` | `密码` | `Password` |
| `login.accountType` | `账号类型` | `Account type` |
| `login.hintFan` | `普通用户通过 GUI 使用平台。` | `Fans use the platform through the GUI.` |
| `login.hintDeveloper` | `开发者可生成 API Key，通过 API / WebSocket 访问数据。` | `Developers can create API keys and access data via API / WebSocket.` |
| `login.login` | `登录` | `Log in` |
| `login.register` | `注册` | `Sign up` |
| `login.noAccount` | `还没有账号？` | `No account yet?` |
| `login.hasAccount` | `已有账号？` | `Already have an account?` |
| `login.guestBrowse` | `以游客身份浏览` | `Continue as guest` |

用 `zh` 作为键来源：

```ts
export const zh = { ... } as const;
export type MessageKey = keyof typeof zh;
export const en: Record<MessageKey, string> = { ... };
```

`web/src/i18n/store.ts`：

```ts
import { en, zh, type MessageKey } from './messages';

export type Lang = 'zh' | 'en';
export type TFunction = (key: MessageKey, params?: Record<string, string | number>) => string;

const STORAGE_KEY = 'racepulse_lang';
let currentLang: Lang | null = null;

export function loadLang(): Lang {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    if (v === 'en' || v === 'zh') return v;
  } catch { /* no storage */ }
  return 'en';
}

export function getLang(): Lang {
  if (currentLang === null) currentLang = loadLang();
  return currentLang;
}

export function persistLang(lang: Lang): void {
  currentLang = lang;
  try { localStorage.setItem(STORAGE_KEY, lang); } catch { /* ignore */ }
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
}

export function translate(lang: Lang, key: MessageKey, params?: Record<string, string | number>): string {
  const dict = lang === 'zh' ? zh : en;
  let text = dict[key] ?? key;
  if (params) {
    for (const [k, v] of Object.entries(params)) text = text.replaceAll(`{${k}}`, String(v));
  }
  return text;
}
```

`web/src/i18n/index.tsx`：`I18nProvider` 用 `useState(getLang())`，effect 里 `persistLang(lang)` 并 `document.title = translate(lang, 'app.title')`；`t` 绑定当前 lang；`useI18n` 在缺少 Provider 时抛错。

- [ ] **Step 4: 运行测试确认通过**

Run: `npm run test:web`
Expected: PASS，原有 25 + 新增 4 = 29 个测试通过。

- [ ] **Step 5: 品牌与语言切换组件**

`web/src/components/Brand.tsx`：

```tsx
export function Brand() {
  return <>Race<span className="red">Pulse</span></>;
}
```

`web/src/components/LangSwitch.tsx`：用 `useI18n()` 渲染两个按钮 `EN` / `中文`，当前语言加 `on` 类；`aria-label="Language"`（或 t 的键）。

在 `styles.css` 加：

```css
.red { color: var(--red-bright); }
.lang-switch { display: flex; border: 1px solid var(--border); border-radius: var(--radius-sm); overflow: hidden; }
.lang-switch .lang-btn { background: none; border: none; color: var(--text-dim); padding: 4px 8px; font-size: 12px; }
.lang-switch .lang-btn.on { background: var(--bg-panel); color: var(--text); }
```

- [ ] **Step 6: 迁移外壳与登录页**

`web/src/main.tsx`：用 `<I18nProvider><App /></I18nProvider>` 包住。

`Layout.tsx`：品牌改为 `<span className="brand"><Brand /></span>`；标签页文字用 `t`；`.status` 最前面加 `<LangSwitch />`；游客/登录按钮、退出、rail 标签与底部说明、游客提示全部走 `t`；角色用 `t(role === 'developer' ? 'role.developer' : 'role.fan')`。

`Login.tsx`：标题改为 `<h1><Brand /></h1>`；所有字段、按钮、切换文案走 `t`；卡片底部加 `<LangSwitch />`。

`App.tsx`：加载中文案改为 `t('common.loading')`（通过 `useI18n`）。

`web/index.html`：`<html lang="en">`，`<title>RacePulse</title>`。

- [ ] **Step 7: 构建与无头验证**

Run: `cd web && npx -y node@22 ../node_modules/typescript/bin/tsc --noEmit && npx -y node@22 ../node_modules/vite/bin/vite.js build`

无头浏览器（无 token、无 localStorage）验证：
- 首屏英文：品牌 `RacePulse`，侧栏 `History` 只此一项（或游客无 rail 按现有逻辑），顶栏 `Guest` / `Log in / Sign up`，游客提示英文；`document.documentElement.lang === 'en'`。
- 点 `中文`：导航、提示、登录按钮立即中文；`lang === 'zh'`。
- 刷新：仍为中文；点 `EN` 恢复英文。
- 登录页底部有 `EN / 中文` 切换。

- [ ] **Step 8: 提交**

```bash
git add web/src/i18n web/src/components/Brand.tsx web/src/components/LangSwitch.tsx web/src/main.tsx web/src/App.tsx web/src/components/Layout.tsx web/src/views/Login.tsx web/src/styles.css web/index.html
git commit -m "feat(web): add RacePulse brand and i18n foundation

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 2: 共享标签迁移 + Live/History 双语

**Files:**
- Modify: `web/src/types.ts`
- Modify: `web/src/liveSubscriptions.ts`
- Modify: `web/src/liveSubscriptions.test.ts`
- Modify: `web/src/raceFlags.ts`
- Modify: `web/src/raceFlags.test.ts`
- Modify: `web/src/components/FlagIcon.tsx`
- Modify: `web/src/components/LapTrackMap.tsx`
- Modify: `web/src/views/Live.tsx`
- Modify: `web/src/views/History.tsx`
- Modify: `web/src/views/Subscriptions.tsx`（仅把 `describeFilter` 调用改为传 `t`，其余文案留到 Task 3）
- Modify: `web/src/i18n/messages.ts`

**Interfaces:**
- Consumes: `useI18n`、`TFunction`、`translate`（Task 1）。
- Produces:
  - `describeFilter(filter: SubscriptionFilter, t: TFunction): string`
  - `displayDriverLabel(filters: SubscriptionFilter[], t: TFunction): string | null`
  - `FlagVisual = { kind: FlagKind; color: string; labelKey: MessageKey | null }`

- [ ] **Step 1: 更新共享函数测试（先失败）**

`liveSubscriptions.test.ts`：把 `describeFilter({ ... })` 改为传入语言绑定的 `t`，分别断言 zh/en；`displayDriverLabel` 同样。示例：

```ts
const en = (k: Parameters<typeof translate>[1], p?: Record<string, string | number>) => translate('en', k, p);
const zh = (k: Parameters<typeof translate>[1], p?: Record<string, string | number>) => translate('zh', k, p);

expect(describeFilter({ eventTypes: ['telemetry'], driverNumber: 44 }, en)).toBe('Telemetry · Driver #44');
expect(describeFilter({ eventTypes: ['telemetry'], driverNumber: 44 }, zh)).toBe('遥测 · 车手 #44');
expect(displayDriverLabel([{ eventTypes: ['telemetry'] }], en)).toBe('All drivers');
expect(displayDriverLabel([{ eventTypes: ['telemetry'] }], zh)).toBe('全部车手');
```

`raceFlags.test.ts`：断言 `labelKey` 而不是中文 label（如 `{ kind: 'green', labelKey: 'flag.green' }`）。

Run: `npm run test:web`
Expected: FAIL（签名/字段不匹配）。

- [ ] **Step 2: 更新共享实现与字典**

在 `messages.ts` 增加 `eventType.*`、`flag.*`、`live.*`、`history.*` 以及 Task 2 需要的 `common.*` 键：

- `eventType.telemetry/location/lap/position/pit/weather/race_control`：遥测/Location/圈速/Lap/排名/Position/进站/Pit/天气/Weather/赛事事件/Race Control。
- `flag.green/yellow/doubleYellow/red/blue/clear/checkered/blackWhite/event`：绿旗/Green flag、黄旗/Yellow flag、双黄旗/Double yellow、红旗/Red flag、蓝旗/Blue flag、赛道已清空/Track clear、格子旗/Chequered flag、黑白旗/Black and white flag、赛事事件/Event。
- `live.*` 与 `history.*`：对应两个页面所有可见文案（标题、按钮、面板头、空状态、提示、图表标题、表格头、下拉选项）。
- `live.driverLabel` = `车手 #{n}` / `Driver #{n}`；`live.allDrivers` = `全部车手` / `All drivers`。
- `common.noLocationData` = `该圈没有位置数据` / `No location data for this lap`；`common.startFinish` = `起/终` / `Start/Finish`。

实现：
- `types.ts`：**暂时保留** `EVENT_TYPE_LABEL` / `ROLE_LABEL`，因为 `Subscriptions.tsx` / `Profile.tsx` 还没迁移（Task 3 再删除），避免中间任务构建失败。
- `liveSubscriptions.ts`：`describeFilter(filter, t)` 用 `t('eventType.' + type)` 与 `t('common.listSeparator')`，不再引用 `EVENT_TYPE_LABEL`；`displayDriverLabel(filters, t)` 按上述键返回。
- `raceFlags.ts`：返回 `labelKey`（MessageKey），未知类别为 `null`。
- `FlagIcon.tsx`：`const { t } = useI18n();`，label = `v.labelKey ? t(v.labelKey) : (category ?? t('flag.event'))`。
- `LapTrackMap.tsx`：用 `useI18n()` 渲染空状态与「起/终」。
- `Subscriptions.tsx`：引入 `useI18n`，把 `describeFilter(s.filter)` 改为 `describeFilter(s.filter, t)`；其余中文文案暂不动。

- [ ] **Step 3: 迁移 Live/History**

- `Live.tsx`：所有面板标题、按钮、提示、订阅面板、已推送计数、空状态走 `t`；`describeFilter`/`displayDriverLabel` 传入 `t`；技术读数标签（Speed/RPM/Gear/Throttle/Brake）保持英文。
- `History.tsx`：标题、副标题、session 选择器、圈速对比、单圈遥测、天气、赛道图、赛事事件、表头、空状态走 `t`；`FlagIcon` 内部已翻译。

- [ ] **Step 4: 运行测试与构建**

Run: `npm run test:web`
Expected: PASS（29 + 更新后的共享测试）。

Run: `cd web && npx -y node@22 ../node_modules/typescript/bin/tsc --noEmit && npx -y node@22 ../node_modules/vite/bin/vite.js build`
Expected: 构建成功。

- [ ] **Step 5: 无头验证**

默认英文打开历史页与实时页（游客只能历史）：面板标题、下拉、表格头、空状态为英文；切中文后同一页面立即全部中文；OpenF1 赛事消息仍为英文原文。

- [ ] **Step 6: 提交**

```bash
git add web/src/types.ts web/src/liveSubscriptions.ts web/src/liveSubscriptions.test.ts web/src/raceFlags.ts web/src/raceFlags.test.ts web/src/components/FlagIcon.tsx web/src/components/LapTrackMap.tsx web/src/views/Live.tsx web/src/views/History.tsx web/src/i18n/messages.ts
git commit -m "feat(web): localize shared labels, live and history views

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 3: Subscriptions / Developers / Profile 双语

**Files:**
- Modify: `web/src/views/Subscriptions.tsx`
- Modify: `web/src/views/Developers.tsx`
- Modify: `web/src/views/Profile.tsx`
- Modify: `web/src/types.ts`（迁移完成后删除 `ROLE_LABEL` / `EVENT_TYPE_LABEL`）
- Modify: `web/src/i18n/messages.ts`

**Interfaces:**
- Consumes: `useI18n`、`describeFilter`（Task 1/2）。
- Produces: 无新增接口。

- [ ] **Step 1: 迁移三个页面**

在 `messages.ts` 增加 `subscriptions.*`、`developers.*`、`profile.*` 键（中文取现有文案，英文提供对应翻译），然后：
- `Subscriptions.tsx`：表单标签、名称占位符、数据类型（chips 改用 `t('eventType.' + type)`）、session/车手选择、创建/保存/取消、表头、编辑/删除、空状态、`describeFilter(s.filter, t)`。
- `Developers.tsx`：API Key 生成/展示/删除的说明与按钮、curl 代码块保持原样、空状态与提示。
- `Profile.tsx`：资料字段、保存、修改密码、注销账号及 `confirm` 文案、成功/错误提示；角色用 `t('role.' + role)`。
- 三个页面迁移完成后，从 `types.ts` 删除 `ROLE_LABEL` 与 `EVENT_TYPE_LABEL`（`ALL_EVENT_TYPES` 保留）。

- [ ] **Step 2: 运行测试与构建**

Run: `npm run test:web`
Expected: PASS。

Run: `cd web && npx -y node@22 ../node_modules/typescript/bin/tsc --noEmit && npx -y node@22 ../node_modules/vite/bin/vite.js build`
Expected: 构建成功。

- [ ] **Step 3: 无头验证**

登录后分别以英文/中文进入订阅管理、开发者、个人中心：标签、按钮、确认框、表头均为对应语言；API Key 与 curl 示例保持技术原文。

- [ ] **Step 4: 提交**

```bash
git add web/src/views/Subscriptions.tsx web/src/views/Developers.tsx web/src/views/Profile.tsx web/src/i18n/messages.ts
git commit -m "feat(web): localize subscriptions, developers and profile

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 4: 服务端错误码 + 前端错误本地化

**Files:**
- Modify: `server/src/api/routes.ts`
- Modify: `server/src/api/ws.ts`
- Modify: `server/src/api/routes.test.ts`
- Modify: `web/src/api.ts`
- Modify: `web/src/views/Live.tsx`
- Create: `web/src/i18n/localizeError.ts`
- Create: `web/src/i18n/localizeError.test.ts`
- Modify: `web/src/i18n/messages.ts`

**Interfaces:**
- Produces:
  - 服务端错误响应 `{ error: string, code: string }`
  - `localizeServerError(code: string | null | undefined, fallback: string, lang?: Lang): string`
- Consumes: `getLang`、`translate`（Task 1）。

- [ ] **Step 1: 写错误本地化测试（先失败）**

`web/src/i18n/localizeError.test.ts`：

```ts
import { describe, expect, it } from 'vitest';
import { localizeServerError } from './localizeError';

describe('localizeServerError', () => {
  it('已知 code 在中/英下翻译', () => {
    expect(localizeServerError('AUTH_REQUIRED', '未认证', 'en')).toBe('Please log in first');
    expect(localizeServerError('AUTH_REQUIRED', '未认证', 'zh')).toBe('请先登录');
  });

  it('未知 code 回退原文', () => {
    expect(localizeServerError('SOMETHING_NEW', '服务端原文', 'en')).toBe('服务端原文');
    expect(localizeServerError(undefined, '服务端原文', 'en')).toBe('服务端原文');
  });
});
```

Run: `npm run test:web`
Expected: FAIL，模块不存在。

- [ ] **Step 2: 实现 `localizeError.ts` 与 `error.*` 字典**

`ERROR_KEYS: Record<string, MessageKey>` 覆盖设计文档中的 24 个 code。`localizeServerError(code, fallback, lang = getLang())`：code 命中则 `translate(lang, key)`，否则返回 fallback。

`messages.ts` 增加 `error.<CODE>` 的 zh/en 文案；zh 复用现有服务端中文（如 `AUTH_REQUIRED` → `请先登录`、`RATE_LIMITED` → `请求过于频繁，请稍后再试`），en 提供对应翻译（如 `Please log in first`、`Too many requests, please try again later`）。

- [ ] **Step 3: 服务端加错误码**

`routes.ts` 增加（同时从 `fastify` 导入 `FastifyReply` 类型）：

```ts
function fail(reply: FastifyReply, status: number, code: string, message: string) {
  return reply.code(status).send({ error: message, code });
}
```

把每个 `reply.code(X).send({ error: '...' })` 改为 `fail(reply, X, 'CODE', '...')`，按设计文档的 code 表映射；限流钩子的 429 加 `code: 'RATE_LIMITED'`。
`ws.ts` 的每个 `send({ type: 'error', message })` 增加对应 `code`（`WS_*`）。

- [ ] **Step 4: 客户端使用 code**

`api.ts`：非 2xx 时解析 `{ error, code }`，抛出 `new Error(localizeServerError(code, raw))`（可保留 `ApiError` 类，但不是必须）。
`Live.tsx` 的 WS `error` 分支：`setError(localizeServerError(typeof m.code === 'string' ? m.code : undefined, m.message as string))`。

- [ ] **Step 5: 更新服务端测试断言**

`routes.test.ts`：
- `/api/subscriptions` 401 断言 `res.json().code === 'AUTH_REQUIRED'`。
- `POST /api/replay/start` 401 同样。
- 限流最后一个 429 断言 `code === 'RATE_LIMITED'`。

Run: `npm test && npm run test:web`
Expected: PASS（服务端 37 + 新增断言；web 测试含新增错误翻译）。

- [ ] **Step 6: 构建与手动验证**

Node 22 构建；无头/手动验证：
- 英文模式登录错误密码 → 英文错误。
- 中文模式同样 → 中文错误。
- 公开接口限流 429 在两个语言下显示对应文案。

- [ ] **Step 7: 提交**

```bash
git add server/src/api/routes.ts server/src/api/ws.ts server/src/api/routes.test.ts web/src/api.ts web/src/views/Live.tsx web/src/i18n/messages.ts web/src/i18n/localizeError.ts web/src/i18n/localizeError.test.ts
git commit -m "feat: localize server errors via stable error codes

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 5: 品牌文档与包名

**Files:**
- Modify: `README.md`
- Modify: `package.json`
- Modify: `package-lock.json`
- Modify: `server/src/config.ts`
- Modify: `docs/demo-script.md`（如出现旧品牌名）

**Interfaces:**
- Consumes: Task 1-4 的品牌与文案。
- Produces: 无。

- [ ] **Step 1: 更新可见文档与包名**

- `README.md` 标题改为 `# RacePulse`，首段描述改为 RacePulse；快速开始中如果出现旧品牌名一并替换。
- 根 `package.json`：`name` 改为 `racepulse`，`description` 改为 `RacePulse —— 基于 OpenF1 的 F1 实时数据平台`。
- `server/src/config.ts`：`openf1UserAgent` 改为 `racepulse-demo/0.1`。
- `docs/demo-script.md` 若出现旧品牌名替换；没有则跳过。

- [ ] **Step 2: 同步 lockfile**

Run: `npm install --package-lock-only --ignore-scripts`
Expected: `package-lock.json` 中根 name 更新为 racepulse，无依赖变化。

- [ ] **Step 3: 全量检查旧品牌**

Run: `grep -rn "F1 Live\|F1 LIVE\|F1 实时\|f1-data-platform" --exclude-dir=node_modules --exclude-dir=dist --exclude-dir=data --exclude-dir=.git --exclude-dir=.superpowers --exclude-dir=superpowers .`
Expected: 无输出（`@f1/*` 工作区名、OpenF1 数据源名称、以及 `docs/superpowers` 下记录改名历史的 spec/plan 除外）。

- [ ] **Step 4: 提交**

```bash
git add README.md package.json package-lock.json server/src/config.ts docs/demo-script.md
git commit -m "chore: rename platform to RacePulse

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 6: 全量验证

**Files:**
- 无新增；只运行验证命令。

**Interfaces:**
- Consumes: Task 1-5 的全部改动。

- [ ] **Step 1: 跑全部测试**

Run: `npm test && npm run test:web`
Expected: server 37（或含新增断言后的数量）全部通过；web 全部通过。

- [ ] **Step 2: 构建（Node 22）**

Run: `cd web && npx -y node@22 ../node_modules/typescript/bin/tsc --noEmit && npx -y node@22 ../node_modules/vite/bin/vite.js build`
Expected: 成功。

- [ ] **Step 3: 无头浏览器端到端**

1. 全新 profile（无 localStorage）：默认英文，品牌 RacePulse，导航/历史页英文，`document.documentElement.lang === 'en'`。
2. 切中文：所有已显示文案立即中文；`lang === 'zh'`；`document.title` 为 `RacePulse · 实时数据平台`。
3. 刷新：仍为中文；切回 EN 恢复英文。
4. 游客模式与登录后都验证；登录页有语言切换。
5. 英文下触发一次登录失败，错误提示为英文。

- [ ] **Step 4: 收尾检查**

Run: `grep -rn "[一-龥]" web/src/views web/src/components --include='*.tsx' | grep -v "t('" | head -30`
Expected: 只剩注释或数据字段；不应有未走 `t` 的界面文案。
