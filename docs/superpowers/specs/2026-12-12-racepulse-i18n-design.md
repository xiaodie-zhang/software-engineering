# RacePulse 更名与中英文切换

日期：2026-12-12
状态：待确认

## 意图与原因

平台目前叫「F1 Live Data / F1 实时数据平台」，界面只有中文。需要：

1. 把可见品牌统一改为 **RacePulse**。
2. 让用户可以在**中文 / 英文**之间切换整套界面语言，选择在刷新后保留。

OpenF1 返回的数据（session 名、国家、车手名、赛事消息）保持原样，属于数据，不翻译；翻译的是界面文字、标签、按钮、提示和错误信息。

## 目标

- 品牌名统一为 RacePulse：顶栏、登录页、浏览器标题、README、根 package.json。
- 提供 `zh` / `en` 两套界面文案，覆盖所有前端页面与共享标签（事件类型、角色、旗帜、筛选描述、赛道图、空状态、错误提示）。
- 语言切换出现在顶栏（登录与游客模式）以及登录页；选择写入 localStorage，刷新后保留。
- 默认语言为 **英文**，用户可切换到中文；选择写入 localStorage，刷新后保留。
- 服务端错误响应增加稳定 `code`；前端按 code 翻译，未知 code 回退到服务端原文。
- 不引入 i18n 依赖；用轻量字典 + React Context。

## 非目标

- 不翻译 OpenF1 数据（session/country/driver 名、赛事原始消息、赛道数据）。
- 不做账号级语言偏好（不入库、不跨设备同步）；只做浏览器 localStorage。
- 不做第三种语言、RTL、日期/数字的完整本地化。
- 不更换 logo 图形；RacePulse 仍是文字品牌（Race 白 + Pulse 红）。
- 不翻译服务端日志、seed 输出、开发者 curl 示例中的代码。

## 约束

- Node.js ≥ 22（当前环境需用 `npx -y node@22` 运行服务与构建，见历史记录）。
- 不新增依赖。
- 现有 `EVENT_TYPE_LABEL` / `ROLE_LABEL` / `describeFilter` / `displayDriverLabel` / `flagVisual` 的调用方都要迁移，不能留下硬编码中文。
- 已登录与游客两种模式都要覆盖。
- `document.documentElement.lang` 与 `document.title` 随语言更新。

## 方案

**i18n 实现：轻量字典 + Context（选定）。** 文案集中在一个 `messages.ts`，`zh` 是键的来源，`en` 用 `Record<MessageKey, string>` 保证键齐全；`I18nProvider` 提供 `lang`、`setLang`、`t`。相比 `react-i18next`（多两个依赖、配置更重）更适合当前两种语言、约 250 条文案的规模；相比组件内 `lang === 'zh' ? ... : ...`，字典更易维护、可测。

**服务端错误：错误码 + 前端翻译（用户选定 B）。** 每个错误响应增加 `code`，前端 `api()` 与 WS 错误处理按 code 翻译，未知 code 回退到服务端 `error` 原文。相比只翻前端（英文界面会夹中文错误）或服务端按 `Accept-Language` 维护双语（服务端也要维护字典），错误码方案边界最清晰、可测。

**品牌：文字更新。** 顶栏与登录页统一渲染 `Race` + 红色 `Pulse`；浏览器标题为 `RacePulse · 实时数据平台` / `RacePulse · Live F1 Data`。

## 设计

### 目录与接口

- `web/src/i18n/messages.ts`
  - `export const zh = { 'nav.live': '实时看板', ... } as const`
  - `export type MessageKey = keyof typeof zh`
  - `export const en: Record<MessageKey, string> = { ... }`
  - 键按域分组：`app.*`、`nav.*`、`common.*`、`login.*`、`live.*`、`history.*`、`subscriptions.*`、`developers.*`、`profile.*`、`eventType.*`、`role.*`、`flag.*`、`error.*`。
- `web/src/i18n/index.tsx`
  - `type Lang = 'zh' | 'en'`
  - `getLang(): Lang`：读 localStorage `racepulse_lang`，否则默认 `zh`
  - `setLang(lang)`：写 localStorage、更新 `document.documentElement.lang`
  - `translate(lang, key, params?)`：`{name}` 占位符插值
  - `I18nProvider`：持有 `lang` state，提供 `{ lang, setLang, t }`；effect 更新 `document.title = t('app.title')`
  - `useI18n()`：组件内使用
- `web/src/i18n/localizeError.ts`
  - `localizeServerError(code: string | undefined, fallback: string): string`
  - code 映射到 `error.<CODE>`；未知或缺失时返回 fallback。
- `web/src/components/Brand.tsx`
  - 渲染 `Race<span className="red">Pulse</span>`，可选 `className`；顶栏与登录页复用。

### 语言切换 UI

- 顶栏 `.status` 最前面加一个紧凑的 `中文 | EN` 分段按钮；游客与登录态都显示。
- 登录页（全屏卡片）底部加同样的分段按钮，未登录也能切换。
- 切换立即生效，无需刷新；刷新后从 localStorage 恢复。

### 服务端错误码

在 `server/src/api/routes.ts` 与 `server/src/api/ws.ts` 的每个错误响应中增加 `code`，保留现有中文 `error` 作为回退：

| code | 场景 |
|---|---|
| `AUTH_REQUIRED` | 未认证 |
| `USER_NOT_FOUND` | token 对应用户不存在 |
| `INVALID_CREDENTIALS` | 用户名或密码错误 |
| `INVALID_REGISTER` | 注册参数不符合要求 |
| `USERNAME_TAKEN` | 用户名已存在 |
| `LOGIN_PARAMS_INVALID` | 登录参数缺失 |
| `PROFILE_INVALID` | 资料不合法 |
| `OLD_PASSWORD_WRONG` | 原密码错误 |
| `PASSWORD_INVALID` | 新密码不符合要求 |
| `DEVELOPER_ONLY` | 仅开发者可管理 API Key |
| `SUBSCRIPTION_INVALID` | 订阅规则不合法 |
| `SUBSCRIPTION_NOT_FOUND` | 订阅不存在 |
| `SESSION_NOT_FOUND` | session 不存在 |
| `REPLAY_PARAMS_INVALID` | 回放参数不合法 |
| `DRIVER_REQUIRED` | 需要 driver_number |
| `DRIVER_AND_LAP_REQUIRED` | 需要 driver_number 和 lap_number |
| `RATE_LIMITED` | 公开历史接口限流 |
| `WS_UNAUTHORIZED` | WS 未认证 |
| `WS_INVALID_JSON` | WS 无效 JSON |
| `WS_NOT_OBJECT` | WS 消息不是对象 |
| `WS_UNKNOWN_ACTION` | WS 未知 action |
| `WS_SUBSCRIBE_TARGET_REQUIRED` | subscribe 缺 filter/subscriptionId |
| `WS_SUBSCRIPTION_NOT_FOUND` | 按 ID 订阅不存在 |
| `WS_INVALID_FILTER` | 订阅规则不合法 |
| `WS_HANDLER_ERROR` | 处理失败 |

前端 `error.*` 键覆盖以上 code；`api.ts` 遇到非 2xx 时解析 `code`，抛出本地化后的 `Error`；`Live.tsx` 的 WS `error` 分支同样走 `localizeServerError`。

### 共享标签迁移

- `web/src/types.ts` 的 `EVENT_TYPE_LABEL` / `ROLE_LABEL` 删除，改为组件内 `t('eventType.' + type)` / `t('role.' + role)`；`ALL_EVENT_TYPES` 保留。
- `describeFilter(filter, t)`：分隔符用 `t('common.listSeparator')`（中文 `、`，英文 `, `）；「全部类型」「车手 #N」「session N」走 `common.*`。
- `displayDriverLabel(filters, t)`：返回 `t('live.driverLabel', { n })` 或 `t('live.allDrivers')`。
- `flagVisual(flag, category)` 改为返回 `labelKey: MessageKey | null`；`FlagIcon` 用 `t` 生成 aria-label，未知类别回退到 category。
- `LapTrackMap` 的空状态与「起/终」用 `t`。

### 品牌与文档

- `web/index.html`：`<title>RacePulse</title>`，`<html lang="en">`；`lang` 由 provider 动态更新。
- `web/src/views/Login.tsx`：标题用 `Brand`，副标题翻译。
- `web/src/components/Layout.tsx`：品牌用 `Brand`；导航、角色、游客提示、登录/退出、底部说明全部走 `t`。
- `README.md`：标题改为 `# RacePulse`，描述更新。
- 根 `package.json`：`name` 改为 `racepulse`，`description` 更新；同步 `package-lock.json`（`npm install --package-lock-only --ignore-scripts`）。工作区包名 `@f1/server` / `@f1/web` 保持不动，避免无意义的锁文件大改。
- `server/src/config.ts`：OpenF1 User-Agent 改为 `racepulse-demo/0.1`。

### 默认语言

默认 **英文**；localStorage 中有 `racepulse_lang` 时以其为准。英文用户打开即是英文界面；中文用户点一次「中文」即可切换并持久化。不跟随浏览器语言，避免演示环境因浏览器设置不同而表现不一致。

## 测试

- `web/src/i18n/messages.test.ts`：`zh` 的每个键在 `en` 中都存在且非空；`MessageKey` 由类型保证；插值函数对 `{name}` 生效。
- `web/src/i18n/localizeError.test.ts`：已知 code 在中/英下返回对应文案；未知 code 回退到 fallback。
- `web/src/liveSubscriptions.test.ts`：`describeFilter` / `displayDriverLabel` 在 zh/en 下的输出。
- `web/src/raceFlags.test.ts`：`labelKey` 映射（不再是硬编码中文）。
- 服务端 `server/src/api/routes.test.ts`：401/400/429 响应包含预期 `code`。
- 无头浏览器：
  - 默认英文：品牌 RacePulse、导航/历史页文案为英文；`document.documentElement.lang === 'en'`；`document.title` 为英文标题。
  - 切到中文：品牌、导航、历史页、登录页、游客提示全部中文。
  - 刷新后仍为中文；切回英文恢复。
  - 登录后语言保持，完整导航中文/英文一致。
- 回归：`npm test`（含新增用例）、`npm run test:web`、Node 22 构建。

## 风险与说明

- 文案量大（约 250 条），迁移时容易漏掉；用「组件内不再出现中文字面量」的 grep 作为收尾检查（数据字段除外）。
- 服务端错误码需要同步前后端；未知 code 回退机制保证旧文案不会变成空白。
- 已显示的错误文案在切换语言后不会自动重译（错误在抛出时本地化）；刷新或重新操作即可。
- 语言偏好是浏览器级，不跨设备；若以后要做账号级，需要在 users 表与 profile 接口扩展。
- 工作区包名保持 `@f1/*` 是刻意取舍，可见品牌已统一为 RacePulse。
