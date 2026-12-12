# 游客只读浏览 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让未登录游客直接浏览历史查询（圈速、遥测、赛道图、天气、事件），同时保持实时回放、订阅、API Key、个人资料和 WebSocket 登录专属。

**Architecture:** 后端把 10 个历史只读 GET 改为公开，并加一个按 IP 的进程内限流（纯函数 + `onRequest` 钩子）；前端复用现有 Layout/History，在未登录时进入游客壳（只显示历史查询 + 登录入口），登录页可返回游客浏览。不引入新依赖、不改数据库、不加 guest 角色或匿名令牌。

**Tech Stack:** Node.js 22 + Fastify + `node:sqlite`；React 19 + TypeScript + Vite；Vitest 5。

**Spec:** [docs/superpowers/specs/2026-12-10-guest-readonly-browsing-design.md](../specs/2026-12-10-guest-readonly-browsing-design.md)

## Global Constraints

- 不新增依赖；不改数据库结构；不引入 guest 角色或匿名令牌。
- 只公开历史只读 GET；所有写接口、`/api/subscriptions*`、`/api/keys*`、`/api/replay/*`、`/api/auth/*`、`/ws` 保持登录。
- 限流按 IP、120 次/分钟，超出返回 429 + `Retry-After`，仅对 `GET /api/meetings` 与 `GET /api/sessions*` 生效。
- 游客界面复用现有 Layout/History，不新增路由框架；UI 文案使用中文。
- 已登录用户的功能与默认行为不变。
- Node.js ≥ 22。

## Review Focus

1. **未登录访问历史接口** 返回 200；受保护接口仍返回 401，`/ws` 仍要求 token。
2. **限流** 在超过 120 次/分钟后返回 429 + `Retry-After`，正常浏览（每分钟远低于 120 次）不受影响。
3. **游客界面** 只渲染历史查询，不出现实时看板、订阅管理、开发者、个人中心。
4. **登录往返** 游客 → 登录页 → 「以游客身份浏览」能回到游客态；登录成功后恢复完整导航。
5. **已登录回归** 登录用户的导航、实时看板、订阅、个人中心与原行为一致。

---

### Task 1: 公开历史只读接口 + 按 IP 限流

**Files:**
- Create: `server/src/api/publicRateLimit.ts`
- Create: `server/src/api/publicRateLimit.test.ts`
- Modify: `server/src/api/routes.ts`

**Interfaces:**
- Produces:
  - `decideRateLimit(now: number, hits: number[], maxPerMinute: number): RateDecision`，其中 `RateDecision = { allowed: boolean; retryAfterMs: number }`
  - 公开的 10 个历史 GET（见下）
- Consumes: 现有 `auth()`、`q.*` 查询、Fastify `app.addHook`。

- [ ] **Step 1: 写失败测试**

创建 `server/src/api/publicRateLimit.test.ts`：

```ts
import { describe, expect, it } from 'vitest';
import { decideRateLimit } from './publicRateLimit.js';

describe('decideRateLimit', () => {
  it('未达到上限时允许', () => {
    expect(decideRateLimit(1000, [900, 950], 120)).toEqual({ allowed: true, retryAfterMs: 0 });
  });

  it('达到上限时拒绝并给出重试时间', () => {
    const now = 60_000;
    const hits = Array.from({ length: 120 }, (_, i) => now - 30_000 + i * 100);
    const decision = decideRateLimit(now, hits, 120);
    expect(decision.allowed).toBe(false);
    expect(decision.retryAfterMs).toBe(hits[0] + 60_000 - now);
  });

  it('忽略 60 秒之前的命中', () => {
    const now = 120_000;
    const old = Array.from({ length: 200 }, (_, i) => now - 61_000 - i);
    expect(decideRateLimit(now, old, 120)).toEqual({ allowed: true, retryAfterMs: 0 });
  });

  it('不同调用互不影响（纯函数）', () => {
    const full = Array.from({ length: 120 }, (_, i) => 1000 - i);
    expect(decideRateLimit(2000, full, 120).allowed).toBe(false);
    expect(decideRateLimit(2000, [], 120).allowed).toBe(true);
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npm run test -w server -- publicRateLimit.test.ts`
Expected: FAIL，`decideRateLimit is not a function` 或导入失败。

- [ ] **Step 3: 实现限流纯函数**

创建 `server/src/api/publicRateLimit.ts`：

```ts
export interface RateDecision {
  allowed: boolean;
  retryAfterMs: number;
}

/**
 * 按 60 秒滑动窗口判断是否允许请求。hits 按时间升序（最旧在前），
 * 由调用方在允许时追加当前时间。
 */
export function decideRateLimit(now: number, hits: number[], maxPerMinute: number): RateDecision {
  const recent = hits.filter((t) => now - t < 60_000);
  if (recent.length >= maxPerMinute) {
    return { allowed: false, retryAfterMs: recent[0] + 60_000 - now };
  }
  return { allowed: true, retryAfterMs: 0 };
}
```

- [ ] **Step 4: 运行测试确认通过**

Run: `npm run test -w server -- publicRateLimit.test.ts`
Expected: PASS，4 个测试通过。

- [ ] **Step 5: 公开 10 个历史 GET 并注册限流钩子**

在 `server/src/api/routes.ts` 顶部导入：

```ts
import { decideRateLimit } from './publicRateLimit.js';
```

在 `registerRoutes` 内、路由定义之前加入：

```ts
const PUBLIC_HISTORY_PATH = /^\/api\/(meetings|sessions)(\/|$)/;
const PUBLIC_RATE_LIMIT_PER_MINUTE = 120;

const publicHitsByIp = new Map<string, number[]>();
app.addHook('onRequest', async (req, reply) => {
  if (req.method !== 'GET') return;
  const path = req.url.split('?')[0];
  if (!PUBLIC_HISTORY_PATH.test(path)) return;

  const now = Date.now();
  const hits = (publicHitsByIp.get(req.ip) ?? []).filter((t) => now - t < 60_000);
  const decision = decideRateLimit(now, hits, PUBLIC_RATE_LIMIT_PER_MINUTE);
  if (!decision.allowed) {
    return reply
      .code(429)
      .header('Retry-After', String(Math.ceil(decision.retryAfterMs / 1000)))
      .send({ error: '请求过于频繁，请稍后再试' });
  }
  hits.push(now);
  if (publicHitsByIp.size > 2048) publicHitsByIp.clear();
  publicHitsByIp.set(req.ip, hits);
});
```

然后从以下 10 个 GET 路由中删除 `if (!auth(req)) return reply.code(401).send({ error: '未认证' });`，并在每个路由上方加一行注释 `// 公开只读：游客可访问`：

`GET /api/meetings`、`GET /api/sessions`、`GET /api/sessions/:key`、`GET /api/sessions/:key/laps`、`GET /api/sessions/:key/telemetry`、`GET /api/sessions/:key/location`、`GET /api/sessions/:key/weather`、`GET /api/sessions/:key/race-control`、`GET /api/sessions/:key/positions`、`GET /api/sessions/:key/pits`。

不要动 `/api/auth/*`、`/api/keys*`、`/api/subscriptions*`、`/api/replay/*`。

- [ ] **Step 6: 类型检查并跑服务端全量测试**

Run: `npm run build -w server && npm test`
Expected: `tsc` 成功；server 现有 30 + 新增 4 = 34 个测试全部通过。

- [ ] **Step 7: 手动验证认证边界**

重启服务后：

```bash
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:4000/api/sessions          # 期望 200
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:4000/api/subscriptions     # 期望 401
curl -s -o /dev/null -w "%{http_code}\n" -X POST http://localhost:4000/api/replay/start  # 期望 401
```

- [ ] **Step 8: 提交**

```bash
git add server/src/api/publicRateLimit.ts server/src/api/publicRateLimit.test.ts server/src/api/routes.ts
git commit -m "feat(server): expose read-only history endpoints with ip rate limit

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 2: 前端游客态与登录往返

**Files:**
- Modify: `web/src/App.tsx`
- Modify: `web/src/components/Layout.tsx`
- Modify: `web/src/views/Login.tsx`
- Modify: `web/src/styles.css`

**Interfaces:**
- Consumes: 公开的历史 GET（Task 1）；现有 `History`、`Login`、`Layout`。
- Produces: 游客壳（无 token 时渲染 Layout + History）与 `onLogin` / `onGuest` 回调。

- [ ] **Step 1: 让 Layout 支持游客**

`Layout` props 增加 `onLogin?: () => void`。顶栏 `status` 改为按 `props.user` 分支：

```tsx
<div className="status">
  {props.user ? (
    <>
      <span className={`badge ${role === 'developer' ? 'purple' : 'cyan'}`}>{ROLE_LABEL[role]}</span>
      <span className="user">{props.user.username}</span>
      <button className="logout" onClick={props.onLogout}>退出</button>
    </>
  ) : (
    <>
      <span className="badge">游客</span>
      <button className="logout" onClick={props.onLogin}>登录 / 注册</button>
    </>
  )}
</div>
```

导航项改为：

```tsx
const items = props.user
  ? NAV.filter((n) => !n.developerOnly || role === 'developer')
  : NAV.filter((n) => n.key === 'history');
```

主区域在 `{props.children}` 之前加入游客提示：

```tsx
{!props.user && (
  <div className="guest-banner">
    <span>游客模式 · 正在浏览历史数据；登录后可观看实时回放、创建订阅。</span>
    <button className="btn sm" onClick={props.onLogin}>登录 / 注册</button>
  </div>
)}
```

- [ ] **Step 2: 登录页支持返回游客浏览**

`Login` props 增加 `onGuest?: () => void`，在卡片底部（登录/注册切换之后）加入：

```tsx
{props.onGuest && (
  <div className="auth-switch">
    <button type="button" onClick={props.onGuest}>以游客身份浏览</button>
  </div>
)}
```

- [ ] **Step 3: App 增加游客分支**

- 新增 `const [showAuth, setShowAuth] = useState(false);`
- 把原来的 `if (!token || !user) return <Login ... />;` 替换为：

```tsx
if (token && !user) {
  return (
    <div className="auth-wrap">
      <span className="hint-note">加载中…</span>
    </div>
  );
}

if (!token) {
  if (showAuth) {
    return (
      <Login
        onLogin={(t, u) => {
          auth.token = t;
          setToken(t);
          setUser(u);
          setShowAuth(false);
          setView('history');
        }}
        onGuest={() => setShowAuth(false)}
      />
    );
  }
  return (
    <Layout
      user={null}
      view="history"
      onNav={() => {}}
      onLogout={() => {}}
      onLogin={() => setShowAuth(true)}
    >
      <History />
    </Layout>
  );
}
```

已登录分支保持原样。`logout` 继续只清 token（`user` 会因 `!token` 分支进入游客态）。

- [ ] **Step 4: 加一条游客提示样式**

在 `web/src/styles.css` 末尾（或合适的分区）加入：

```css
.guest-banner {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 14px;
  margin-bottom: 16px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--bg-panel);
  color: var(--text-dim);
  font-size: 13px;
}
.guest-banner .btn {
  margin-left: auto;
}
```

- [ ] **Step 5: 构建并手动验证**

Run: `npm run build`，重启服务后：

1. 无痕窗口打开 http://localhost:4000（无 token）：直接进入「历史查询」，session 列表、圈速对比、单圈遥测、赛道图、天气、事件均正常；侧栏只有「历史查询」；顶栏显示「游客」和「登录 / 注册」；不出现实时看板/订阅/开发者/个人中心。
2. 点「登录 / 注册」进入登录页；点「以游客身份浏览」返回游客态。
3. 注册或登录后：恢复完整导航，实时看板可进入，原有功能正常。
4. 浏览器控制台无报错。

- [ ] **Step 6: 提交**

```bash
git add web/src/App.tsx web/src/components/Layout.tsx web/src/views/Login.tsx web/src/styles.css
git commit -m "feat(web): add guest read-only history mode

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 3: 文档同步

**Files:**
- Modify: `README.md`（快速开始）
- Modify: `docs/demo-script.md`（增加游客浏览步骤）

**Interfaces:**
- Consumes: Task 1/2 的行为。
- Produces: 无。

- [ ] **Step 1: 更新 README**

把单进程部署的「打开 http://localhost:4000 即可（注册账号登录）」改为：

```markdown
打开 **http://localhost:4000**：游客可直接浏览历史数据（圈速、遥测、赛道图、天气、事件）；注册登录后可观看实时回放、创建订阅、使用开发者 API。
```

- [ ] **Step 2: 更新演示脚本**

在「1. 注册登录 + 角色（R5）」之前或之中加入一段游客演示：

```markdown
- 先用无痕窗口打开 http://localhost:4000：不登录也能浏览「历史查询」全部内容（圈速、单圈遥测、赛道图、天气、事件）；侧栏只有「历史查询」，顶栏显示「游客」。
- 点「登录 / 注册」进入登录页；登录后恢复完整导航（实时看板、订阅管理、个人中心）。
```

- [ ] **Step 3: 提交**

```bash
git add README.md docs/demo-script.md
git commit -m "docs: document guest read-only browsing

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 4: 全量验证

**Files:**
- 无新增；只运行验证命令。

**Interfaces:**
- Consumes: Task 1-3 的全部改动。

- [ ] **Step 1: 跑全部测试**

Run: `npm test && npm run test:web`
Expected: server 34 个测试通过；web 18 个测试通过。

- [ ] **Step 2: 构建**

Run: `npm run build`
Expected: `tsc --noEmit` 与 `vite build` 成功。

- [ ] **Step 3: 认证边界与限流冒烟**

在重启后的服务上：

```bash
curl -s -o /dev/null -w "sessions=%{http_code}\n" http://localhost:4000/api/sessions
curl -s -o /dev/null -w "subs=%{http_code}\n" http://localhost:4000/api/subscriptions
curl -s -o /dev/null -w "replay=%{http_code}\n" -X POST http://localhost:4000/api/replay/start
```

Expected: `sessions=200`、`subs=401`、`replay=401`。

限流冒烟（放在最后，避免封锁后续验证）：

```bash
for i in $(seq 1 130); do
  curl -s -o /dev/null -w "%{http_code}\n" http://localhost:4000/api/sessions
done | sort | uniq -c
```

Expected: 出现 `429`，且 429 响应带 `Retry-After`（可单独用 `curl -i` 确认一次）。

- [ ] **Step 4: 游客界面与登录往返冒烟**

用无头浏览器（无 token）确认：

- 首屏进入历史查询，圈速对比/单圈赛道图有数据；
- 侧栏只有「历史查询」；
- 顶栏有「游客」和「登录 / 注册」；
- 点击登录 → 登录页；点击「以游客身份浏览」→ 回到游客态；
- 不出现实时看板/订阅/开发者/个人中心。

截图确认后结束。
