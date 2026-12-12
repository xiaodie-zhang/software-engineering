# 游客只读浏览

日期：2026-12-10
状态：待确认

## 意图与原因

未登录的游客现在一进站就只能看到登录页。希望让他们直接浏览历史数据与分析能力（圈速对比、单圈遥测、单圈赛道图、天气、赛事事件），把「注册登录」留给真正需要实时回放、订阅和开发者能力的用户，降低体验门槛。

## 目标

- 游客无需登录即可访问历史查询相关的只读接口与页面。
- 游客态在现有 SPA 内呈现：顶栏显示「游客」与「登录 / 注册」，侧栏只保留「历史查询」，并有一条说明登录后可用的能力。
- 从游客态可以打开登录页，也可以从登录页返回游客浏览；登录后恢复完整应用。
- 公开历史 GET 加按 IP 的内存限流（每分钟 120 次），超出返回 429 + `Retry-After`。
- 不新增依赖、不改数据库结构、不引入 guest 角色或匿名令牌。

## 非目标

- 游客不能观看实时回放、不能控制回放、不能创建订阅、不能生成 API Key、不能查看个人资料。
- 不开放匿名 WebSocket。
- 不做独立的营销落地页或新路由框架；游客默认落在历史查询页。
- 不改变已登录用户的功能与数据范围。

## 约束

- 前端 `api()` 在没有 token 时本就不带 `Authorization`，游客可直接复用。
- `Layout` 的 `user` 类型已经是 `{ username, role } | null`，可承载游客态。
- 历史查询页只依赖本次要公开的那批 GET 接口。
- 服务端是单进程原型，限流器是进程内内存实现；生产多实例场景需换共享存储（见架构文档的扩容说明）。

## 方案

**后端：B1 —— 直接公开现有历史 GET。** 这些接口返回全局 F1 数据，不含任何用户隐私；写接口、订阅、API Key、回放、WS 全部保持登录。相比另建 `/api/public/*` 镜像（重复 9 个路由）或发放匿名 guest JWT（令牌与角色授权复杂），B1 改动最小、边界最清楚。

**前端：F1 —— 在现有 SPA 内加游客态。** 复用 Layout 与 History，只按登录状态切换导航与顶栏；相比单独做公共页面，避免复制布局与导航。

**限流：** 自写纯函数 + 进程内 Map，不引入 `@fastify/rate-limit`。

## 设计

### 公开的只读接口

以下 GET 去掉 `auth` 检查，并在代码里注明「公开只读」：

`/api/meetings`、`/api/sessions`、`/api/sessions/:key`、`/api/sessions/:key/laps`、`/api/sessions/:key/telemetry`、`/api/sessions/:key/location`、`/api/sessions/:key/weather`、`/api/sessions/:key/race-control`、`/api/sessions/:key/positions`、`/api/sessions/:key/pits`。

保持登录：`/api/auth/*`、`/api/keys*`、`/api/subscriptions*`、`/api/replay/*`、`/ws`。

### 限流

- 新增 `server/src/api/publicRateLimit.ts`：
  ```ts
  export interface RateDecision { allowed: boolean; retryAfterMs: number }
  export function decideRateLimit(now: number, hits: number[], maxPerMinute: number): RateDecision
  ```
  规则：只统计最近 60 秒的命中；达到上限则拒绝，`retryAfterMs = hits[0] + 60_000 - now`。
- 在 `registerRoutes` 里用 `app.addHook('onRequest', ...)`：
  - 只对 `GET` 且路径匹配 `/api/meetings` 或 `/api/sessions`（含子路径）的请求生效。
  - 以 `req.ip` 为 key，维护 `Map<string, number[]>`；每次只保留 60 秒内的命中。
  - 上限常量 `120` 次/分钟；拒绝时返回 `429`、`Retry-After: ceil(retryAfterMs / 1000)` 和 `{ error: '请求过于频繁，请稍后再试' }`。
  - Map 规模保护：当 key 数超过 2048 时清空（演示环境足够；避免无界增长）。
- 已登录用户同样受限（120 次/分钟对正常浏览足够）。

### 前端游客态

`App.tsx`：
- 新增 `showAuth` 状态。已有 `token && user` 时渲染完整应用，逻辑不变。
- 未登录时：
  - `showAuth === false`：渲染游客壳——`<Layout user={null} view="history" onNav={...} onLogin={() => setShowAuth(true)}>`，主区域只渲染 `<History />`。
  - `showAuth === true`：渲染 `<Login onLogin={...} onGuest={() => setShowAuth(false)} />`。
- 登录成功后设置 token/user，`showAuth` 复位，继续沿用当前 view（游客默认 `history`）。

`Layout.tsx`：
- `user === null` 时顶栏显示 `badge`「游客」和「登录 / 注册」按钮（`onLogin`），隐藏「退出」。
- 侧栏导航只保留 `history`。
- 主区域上方加一条游客提示：`游客模式 · 正在浏览历史数据；登录后可观看实时回放、创建订阅。` 内含登录按钮。
- 不新增设计体系；复用现有 `.badge`、`.hint-note`、按钮样式，必要时加一条最小 `.guest-banner` 样式。

`Login.tsx`：
- 新增可选 `onGuest?: () => void`；传入时在卡片底部显示「以游客身份浏览」按钮。

### 测试

- 服务端：`server/src/api/publicRateLimit.test.ts` 覆盖未超限、达到上限拒绝、`retryAfterMs` 正确、60 秒窗口过期、不同 IP 互不影响。
- 认证边界（手动/无头浏览器）：
  - 无 token：`GET /api/sessions` 200；`GET /api/subscriptions` 401；`POST /api/replay/start` 401；`GET /ws` 仍要求 token。
- 前端（无头 Edge，无 token）：
  - 首屏直接进入历史查询，session 列表与圈速/遥测/赛道图正常加载；
  - 顶栏显示「游客」与「登录 / 注册」，侧栏只有「历史查询」；
  - 点「登录 / 注册」进入登录页，点「以游客身份浏览」返回；
  - 登录后恢复完整导航，原有功能不受影响。
- 回归：`npm test`（现有 30 + 限流测试）、`npm run test:web`（18）、`npm run build`。

### 文档

- README 的「快速开始」补一句：打开即可游客浏览，注册后可订阅/回放。
- 演示脚本增加一步游客浏览（可选加分项）。

## 留给实现者

- 游客提示条的具体排版与文案微调；不引入新设计体系。
- 限流 Map 清理策略可按上述「超过 2048 清空」实现。
- 不把 `trustProxy` 打开；本地演示以 socket IP 为准。

## 风险与说明

- `telemetry` 在不带 `lap_number` 时最多返回 2 万行；限流降低滥用风险，但公开后仍建议演示环境使用。
- 若将来部署在反向代理后，`req.ip` 会变成代理地址，需要配置 `trustProxy` 或改用代理传递的真实 IP。
- 游客无法观看实时回放是刻意取舍；若之后要做，应单独设计匿名只读 WS 与公开演示流。
