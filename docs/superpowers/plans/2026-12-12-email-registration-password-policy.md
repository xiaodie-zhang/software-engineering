# 邮箱注册与密码强度校验 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让用户用邮箱注册和登录，并要求注册与修改密码时密码至少 8 位、同时包含大写字母、小写字母和数字。

**Architecture:** 沿用现有 Fastify + `node:sqlite` 分层。邮箱在写入前统一 trim + 小写并加唯一索引；`users.username` 对新账号存规范化邮箱以兼容现有 `NOT NULL UNIQUE` 约束；登录按 `username = ? OR email = ?` 查询，保留历史用户名登录。密码策略集中到 `auth.ts` 的 `isStrongPassword`，注册和改密共用。前端仅负责表单字段与规则提示，服务端校验为准。

**Tech Stack:** TypeScript、Fastify 5、zod 4、`node:sqlite`、bcryptjs、React 19、Vitest 5。

**Spec:** [docs/superpowers/specs/2026-12-12-email-registration-password-policy-design.md](../specs/2026-12-12-email-registration-password-policy-design.md)

## Global Constraints

- 密码策略：长度 ≥ 8 且 ≤ 128，必须各含至少 1 个 `[a-z]`、`[A-Z]`、`[0-9]`；注册与修改密码都执行，历史密码不回溯。
- 邮箱：`trim()` + 转小写后存储；最长 128；必须通过 `z.string().email()`；全库唯一。
- 新账号 `users.username` 存规范化邮箱；历史账号保留原用户名。
- 登录请求体字段名保持 `username`，值可以是邮箱或历史用户名。
- 服务端错误响应保持 `{ error, code }`；新增 `EMAIL_TAKEN`、`EMAIL_INVALID`、`PASSWORD_TOO_WEAK`，前端 i18n 必须中英文齐全。
- 不新增依赖；邮箱校验使用现有 zod。
- 现有 23 个账号邮箱全为空，历史密码不迁移、不强制修改。
- 服务端测试：`npm test`；前端测试：`npm run test:web`；前端构建：`cd web && npx -y node@22 ../node_modules/typescript/bin/tsc --noEmit && npx -y node@22 ../node_modules/vite/bin/vite.js build`。
- 提交信息末尾附 `Co-Authored-By: Claude Code <noreply@anthropic.com>`。

## Review Focus

1. **邮箱大小写与空格变体**：` Racer@Example.com ` 注册后，必须能用 `RACER@EXAMPLE.COM` 登录，且不能注册出第二个账号（Task 3、4）。
2. **历史账号不被锁死**：`demo` 这类只有用户名、没有邮箱的账号仍能用用户名 + 原密码登录，且弱历史密码不影响登录（Task 4）。
3. **邮箱改绑冲突与清空**：改成他人已用邮箱（任意大小写）必须 409；改成空字符串应清空为 `null`，不能存空串；新账号改邮箱后用户名同步，避免旧邮箱仍可登录（Task 5）。
4. **密码边界**：7 位、缺大写、缺小写、缺数字、129 位必须拒绝；8 位与 128 位边界必须接受（Task 1）。
5. **已有重复邮箱的库能启动**：迁移保留最早账号、清空其余重复邮箱，并建立唯一索引，重复运行不报错（Task 2）。

---

### Task 1: 密码强度校验函数

**Files:**
- Modify: `server/src/auth/auth.ts`
- Create: `server/src/auth/auth.test.ts`

**Interfaces:**
- Produces: `export function isStrongPassword(password: string): boolean` — 长度 8–128，且同时含小写、大写、数字时返回 `true`。

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest';
import { isStrongPassword } from './auth.js';

describe('isStrongPassword', () => {
  it('接受 8–128 位且同时含大小写字母和数字的密码', () => {
    expect(isStrongPassword('Race2024')).toBe(true);
    expect(isStrongPassword('A1' + 'a'.repeat(126))).toBe(true); // 128 位
  });

  it('拒绝长度不足、缺字符类别或超长的密码', () => {
    expect(isStrongPassword('Abcdef1')).toBe(false); // 7 位
    expect(isStrongPassword('abcdefg1')).toBe(false); // 缺大写
    expect(isStrongPassword('ABCDEFG1')).toBe(false); // 缺小写
    expect(isStrongPassword('Abcdefgh')).toBe(false); // 缺数字
    expect(isStrongPassword('A1' + 'a'.repeat(127))).toBe(false); // 129 位
    expect(isStrongPassword('')).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -w server -- src/auth/auth.test.ts`
Expected: FAIL，`isStrongPassword is not a function` 或模块无导出。

- [ ] **Step 3: Implement `isStrongPassword` in `server/src/auth/auth.ts`**

在 `hashPassword` 上方添加：

```ts
/** 密码策略：8–128 位，至少各含 1 个大写、小写字母和数字。 */
export function isStrongPassword(password: string): boolean {
  return (
    password.length >= 8 &&
    password.length <= 128 &&
    /[a-z]/.test(password) &&
    /[A-Z]/.test(password) &&
    /[0-9]/.test(password)
  );
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -w server -- src/auth/auth.test.ts`
Expected: PASS。

- [ ] **Step 5: Commit**

```bash
git add server/src/auth/auth.ts server/src/auth/auth.test.ts
git commit -m "feat: add password strength policy" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 2: 邮箱规范化与唯一索引迁移

**Files:**
- Create: `server/src/db/migrate.ts`
- Modify: `server/src/db/database.ts:152-158`（删除本地 `migrate`，改为导入）
- Create: `server/src/db/migrate.test.ts`

**Interfaces:**
- Produces: `export function migrate(db: DatabaseSync): void` — 幂等补齐 `users` 列、规范化邮箱、清理重复邮箱、建立唯一索引。

- [ ] **Step 1: Write the failing test**

`server/src/db/migrate.test.ts`：

```ts
import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { migrate } from './migrate.js';

function makeDb() {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      display_name TEXT,
      email TEXT,
      role TEXT NOT NULL DEFAULT 'fan',
      created_at INTEGER NOT NULL
    );
  `);
  return db;
}

function insert(db: DatabaseSync, id: string, email: string | null, createdAt: number) {
  db.prepare(
    'INSERT INTO users (id, username, password_hash, email, created_at) VALUES (?, ?, ?, ?, ?)',
  ).run(id, id, 'x', email, createdAt);
}

describe('migrate', () => {
  it('规范化邮箱，保留最早账号并清空重复邮箱', () => {
    const db = makeDb();
    insert(db, 'u1', 'A@X.com', 1);
    insert(db, 'u2', 'a@x.com', 2);
    insert(db, 'u3', '   ', 3);
    insert(db, 'u4', 'b@x.com', 0);

    migrate(db);

    const rows = db.prepare('SELECT id, email FROM users ORDER BY id').all() as { id: string; email: string | null }[];
    expect(rows).toEqual([
      { id: 'u1', email: 'a@x.com' },
      { id: 'u2', email: null },
      { id: 'u3', email: null },
      { id: 'u4', email: 'b@x.com' },
    ]);

    expect(() => insert(db, 'u5', 'A@X.COM'.toLowerCase(), 4)).toThrow();
    expect(() => migrate(db)).not.toThrow();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -w server -- src/db/migrate.test.ts`
Expected: FAIL，`Cannot find module './migrate.js'`。

- [ ] **Step 3: Create `server/src/db/migrate.ts`**

把 `database.ts` 中的 `migrate` 逻辑移过来，并追加邮箱规范化、去重和唯一索引：

```ts
import type { DatabaseSync } from 'node:sqlite';

/** 轻量迁移：补列、规范化邮箱、清理重复邮箱、建立唯一索引（幂等）。 */
export function migrate(db: DatabaseSync): void {
  const cols = (db.prepare('PRAGMA table_info(users)').all() as { name: string }[]).map((r) => r.name);
  if (!cols.includes('role')) db.exec("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'fan'");
  if (!cols.includes('display_name')) db.exec('ALTER TABLE users ADD COLUMN display_name TEXT');
  if (!cols.includes('email')) db.exec('ALTER TABLE users ADD COLUMN email TEXT');

  db.exec(`
    UPDATE users SET email = lower(trim(email)) WHERE email IS NOT NULL;
    UPDATE users SET email = NULL WHERE email = '';
  `);

  const dedupe = db.prepare(`
    UPDATE users SET email = NULL
    WHERE email IS NOT NULL
      AND id NOT IN (
        SELECT id FROM (
          SELECT id, ROW_NUMBER() OVER (PARTITION BY email ORDER BY created_at, id) AS rn
          FROM users WHERE email IS NOT NULL
        ) WHERE rn = 1
      );
  `);
  const cleared = dedupe.run();
  if (Number(cleared.changes) > 0) {
    console.warn(`[migrate] cleared ${cleared.changes} duplicate email address(es)`);
  }

  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_unique
      ON users(email) WHERE email IS NOT NULL;
  `);
}
```

- [ ] **Step 4: Modify `server/src/db/database.ts`**

添加 `import { migrate } from './migrate.js';`，删除本地 `migrate` 函数（保留 `openDatabase` 里的 `migrate(db)` 调用）。

- [ ] **Step 5: Run test to verify it passes**

Run: `npm test -w server -- src/db/migrate.test.ts`
Expected: PASS。

- [ ] **Step 6: Commit**

```bash
git add server/src/db/migrate.ts server/src/db/migrate.test.ts server/src/db/database.ts
git commit -m "feat: normalize emails and enforce uniqueness" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 3: 邮箱注册接口

**Files:**
- Modify: `server/src/api/routes.ts:9`（导入 `isStrongPassword`）、`:29-33`（注册 schema）、`:103-113`（注册 handler）
- Create: `server/src/api/auth.test.ts`

**Interfaces:**
- Consumes: `isStrongPassword(password: string): boolean`（Task 1）。
- Produces: `POST /api/auth/register` 请求 `{ email: string; password: string; role?: 'fan' | 'developer' }`，成功返回 `{ token: string; user: { id: string; username: string; display_name: null; email: string; role: string } }`，其中 `username === email ===` 规范化邮箱；错误码 `EMAIL_INVALID`、`PASSWORD_TOO_WEAK`、`INVALID_REGISTER`、`EMAIL_TAKEN`。

- [ ] **Step 1: Write the failing test**

`server/src/api/auth.test.ts`（后续 Task 4–6 继续在此文件追加测试）：

```ts
import Fastify from 'fastify';
import { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';
import { EventBus } from '../bus/eventBus.js';
import { ReplayEngine } from '../replay/replayEngine.js';
import { registerRoutes, type AppContext } from './routes.js';

function makeApp() {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      display_name TEXT,
      email TEXT,
      role TEXT NOT NULL DEFAULT 'fan',
      created_at INTEGER NOT NULL
    );
    CREATE UNIQUE INDEX idx_users_email_unique ON users(email) WHERE email IS NOT NULL;
  `);
  const bus = new EventBus();
  const context: AppContext = { db, bus, replay: new ReplayEngine(bus, db), sockets: new Set(), broadcast: () => {} };
  const app = Fastify();
  registerRoutes(app, context);
  return { app, db };
}

describe('email registration', () => {
  let app: ReturnType<typeof makeApp>['app'];

  beforeEach(async () => {
    ({ app } = makeApp());
    await app.ready();
  });

  it('用合法邮箱和强密码注册，返回规范化邮箱', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { email: ' Racer@Example.com ', password: 'Race2024', role: 'fan' },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.token).toBeTruthy();
    expect(body.user).toMatchObject({
      username: 'racer@example.com',
      email: 'racer@example.com',
      display_name: null,
      role: 'fan',
    });
  });

  it('大小写不同的同一邮箱不能重复注册', async () => {
    await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { email: 'racer@example.com', password: 'Race2024' },
    });
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { email: 'RACER@EXAMPLE.COM', password: 'Race2024' },
    });

    expect(res.statusCode).toBe(409);
    expect(res.json().code).toBe('EMAIL_TAKEN');
  });

  it.each(['short1A', 'abcdefg1', 'ABCDEFG1', 'Abcdefgh'])(
    '拒绝不符合策略的密码 %s',
    async (password) => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/auth/register',
        payload: { email: 'racer@example.com', password },
      });

      expect(res.statusCode).toBe(400);
      expect(res.json().code).toBe('PASSWORD_TOO_WEAK');
    },
  );

  it('拒绝非法或缺失的邮箱', async () => {
    for (const payload of [{ email: 'not-an-email', password: 'Race2024' }, { password: 'Race2024' }]) {
      const res = await app.inject({ method: 'POST', url: '/api/auth/register', payload });
      expect(res.statusCode).toBe(400);
      expect(res.json().code).toBe('EMAIL_INVALID');
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -w server -- src/api/auth.test.ts`
Expected: FAIL，注册仍要求 `username` 且密码最短 4 位，断言不通过。

- [ ] **Step 3: Implement the registration schema and handler**

在 `routes.ts` 导入 `isStrongPassword`。替换 `registerSchema`：

```ts
const emailSchema = z.preprocess(
  (value) => (typeof value === 'string' ? value.trim().toLowerCase() : value),
  z.string().email().max(128),
);
const registerSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
  role: z.enum(['fan', 'developer']).default('fan'),
});
```

替换注册 handler：

```ts
app.post('/api/auth/register', async (req, reply) => {
  const body = registerSchema.safeParse(req.body);
  if (!body.success) {
    const emailIssue = body.error.issues.some((issue) => issue.path[0] === 'email');
    return emailIssue
      ? fail(reply, 400, 'EMAIL_INVALID', '邮箱格式不正确')
      : fail(reply, 400, 'INVALID_REGISTER', '注册信息不符合要求');
  }
  const { email, password, role } = body.data;
  if (!isStrongPassword(password)) {
    return fail(reply, 400, 'PASSWORD_TOO_WEAK', '密码需至少 8 位并包含大写字母、小写字母和数字');
  }
  const taken = db.prepare('SELECT id FROM users WHERE email = ? OR lower(username) = ?').get(email, email);
  if (taken) return fail(reply, 409, 'EMAIL_TAKEN', '该邮箱已被注册');

  const id = uid();
  const hash = await hashPassword(password);
  db.prepare(
    'INSERT INTO users (id, username, password_hash, role, email, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  ).run(id, email, hash, role, email, Date.now());
  return { token: signToken(id), user: { id, username: email, display_name: null, email, role } };
});
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -w server -- src/api/auth.test.ts`
Expected: PASS。

- [ ] **Step 5: Commit**

```bash
git add server/src/api/routes.ts server/src/api/auth.test.ts
git commit -m "feat: register accounts with email" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 4: 邮箱/用户名登录

**Files:**
- Modify: `server/src/api/routes.ts:115-126`
- Modify: `server/src/api/auth.test.ts`

**Interfaces:**
- Consumes: Task 3 的注册接口，用于创建邮箱账号。
- Produces: `POST /api/auth/login` 请求 `{ username: string; password: string }`，`username` 可为邮箱或历史用户名；成功返回 `{ token: string; user: publicUser }`（含 `id`、`username`、`display_name`、`email`、`role`、`created_at`）。

- [ ] **Step 1: Write the failing tests**

在 `auth.test.ts` 顶部导入 `hashPassword`（与现有 import 合并）：

```ts
import { hashPassword } from '../auth/auth.js';
```

在 `auth.test.ts` 末尾追加以下测试组（`db` 用于插入历史账号）：

```ts
describe('login by email or legacy username', () => {
  let app: ReturnType<typeof makeApp>['app'];
  let db: ReturnType<typeof makeApp>['db'];

  beforeEach(async () => {
    ({ app, db } = makeApp());
    await app.ready();
  });

  it('用邮箱登录（大小写不敏感）', async () => {
    await app.inject({
      method: 'POST', url: '/api/auth/register',
      payload: { email: 'racer@example.com', password: 'Race2024' },
    });

    const res = await app.inject({
      method: 'POST', url: '/api/auth/login',
      payload: { username: 'RACER@EXAMPLE.COM', password: 'Race2024' },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json().user.email).toBe('racer@example.com');
  });

  it('历史用户名账号仍可用用户名登录（密码不回溯校验）', async () => {
    db.prepare(
      'INSERT INTO users (id, username, password_hash, created_at) VALUES (?, ?, ?, ?)',
    ).run('legacy', 'demo', await hashPassword('demo1234'), Date.now());

    const res = await app.inject({
      method: 'POST', url: '/api/auth/login',
      payload: { username: 'demo', password: 'demo1234' },
    });

    expect(res.statusCode).toBe(200);
  });

  it('密码错误返回 INVALID_CREDENTIALS', async () => {
    await app.inject({
      method: 'POST', url: '/api/auth/register',
      payload: { email: 'racer@example.com', password: 'Race2024' },
    });

    const res = await app.inject({
      method: 'POST', url: '/api/auth/login',
      payload: { username: 'racer@example.com', password: 'wrong' },
    });

    expect(res.statusCode).toBe(401);
    expect(res.json().code).toBe('INVALID_CREDENTIALS');
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -w server -- src/api/auth.test.ts`
Expected: 邮箱登录测试 FAIL（当前只按 `username` 查）。

- [ ] **Step 3: Implement the lookup**

替换登录 handler 中的查询：

```ts
const identifier = body.data.username.trim();
const row = db
  .prepare('SELECT id, username, password_hash FROM users WHERE username = ? OR email = ?')
  .get(identifier, identifier.toLowerCase()) as
  | { id: string; username: string; password_hash: string }
  | undefined;
```

其余逻辑（`verifyPassword`、错误码、返回 `publicUser`）保持不变。

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -w server -- src/api/auth.test.ts`
Expected: PASS。

- [ ] **Step 5: Commit**

```bash
git add server/src/api/routes.ts server/src/api/auth.test.ts
git commit -m "feat: allow login with email or legacy username" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 5: 个人资料邮箱改绑

**Files:**
- Modify: `server/src/api/routes.ts:35-38`、`:137-148`
- Modify: `server/src/api/auth.test.ts`

**Interfaces:**
- Consumes: Task 3 的注册接口与 `emailSchema`。
- Produces: `PUT /api/auth/me` 接受 `email?: string | null`；非空时 trim + 小写 + 格式校验 + 唯一性（排除自己）；空字符串等价 `null`。错误码 `EMAIL_INVALID`、`EMAIL_TAKEN`。

- [ ] **Step 1: Write the failing tests**

在 `auth.test.ts` 追加：

```ts
describe('profile email update', () => {
  let app: ReturnType<typeof makeApp>['app'];
  let token: string;

  beforeEach(async () => {
    ({ app } = makeApp());
    await app.ready();
    const res = await app.inject({
      method: 'POST', url: '/api/auth/register',
      payload: { email: 'racer@example.com', password: 'Race2024' },
    });
    token = res.json().token;
  });

  it('规范化邮箱，并同步邮箱派生的用户名', async () => {
    const res = await app.inject({
      method: 'PUT', url: '/api/auth/me',
      headers: { authorization: `Bearer ${token}` },
      payload: { email: ' New@Example.com ' },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json().user.email).toBe('new@example.com');
    expect(res.json().user.username).toBe('new@example.com');
  });

  it('空字符串清空邮箱而不存空串', async () => {
    const res = await app.inject({
      method: 'PUT', url: '/api/auth/me',
      headers: { authorization: `Bearer ${token}` },
      payload: { email: '' },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json().user.email).toBeNull();
  });

  it('不能改成他人已使用的邮箱（大小写不敏感）', async () => {
    await app.inject({
      method: 'POST', url: '/api/auth/register',
      payload: { email: 'other@example.com', password: 'Race2024' },
    });

    const res = await app.inject({
      method: 'PUT', url: '/api/auth/me',
      headers: { authorization: `Bearer ${token}` },
      payload: { email: 'OTHER@example.com' },
    });

    expect(res.statusCode).toBe(409);
    expect(res.json().code).toBe('EMAIL_TAKEN');
  });

  it('拒绝非法邮箱', async () => {
    const res = await app.inject({
      method: 'PUT', url: '/api/auth/me',
      headers: { authorization: `Bearer ${token}` },
      payload: { email: 'not-an-email' },
    });

    expect(res.statusCode).toBe(400);
    expect(res.json().code).toBe('EMAIL_INVALID');
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test -w server -- src/api/auth.test.ts`
Expected: 新测试 FAIL（当前不校验格式/唯一性，也不同步用户名）。

- [ ] **Step 3: Implement email normalization and validation**

把 `profileSchema` 替换为：

```ts
const profileEmailSchema = z.preprocess((value) => {
  if (typeof value !== 'string') return value;
  const normalized = value.trim().toLowerCase();
  return normalized === '' ? null : normalized;
}, z.union([z.string().email().max(128), z.null()]));
const profileSchema = z.object({
  display_name: z.string().max(64).nullable().optional(),
  email: profileEmailSchema.optional(),
});
```

更新 `PUT /api/auth/me`：

```ts
const body = profileSchema.safeParse(req.body ?? {});
if (!body.success) {
  const emailIssue = body.error.issues.some((issue) => issue.path[0] === 'email');
  return emailIssue
    ? fail(reply, 400, 'EMAIL_INVALID', '邮箱格式不正确')
    : fail(reply, 400, 'PROFILE_INVALID', '资料不合法');
}
const u = getUser(userId);
if (!u) return fail(reply, 401, 'USER_NOT_FOUND', '用户不存在');

const display_name = body.data.display_name !== undefined ? body.data.display_name : u.display_name;
const email = body.data.email !== undefined ? body.data.email : u.email;

if (email) {
  const conflict = db
    .prepare('SELECT id FROM users WHERE (email = ? OR lower(username) = ?) AND id != ?')
    .get(email, email, userId);
  if (conflict) return fail(reply, 409, 'EMAIL_TAKEN', '该邮箱已被注册');
}

// 邮箱派生的用户名跟随邮箱变化，避免旧邮箱继续作为用户名可登录。
const username = u.username === u.email && email ? email : u.username;
db.prepare('UPDATE users SET display_name = ?, email = ?, username = ? WHERE id = ?').run(
  display_name, email, username, userId,
);
return { user: publicUser(getUser(userId)!) };
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -w server -- src/api/auth.test.ts`
Expected: PASS。

- [ ] **Step 5: Commit**

```bash
git add server/src/api/routes.ts server/src/api/auth.test.ts
git commit -m "feat: validate and normalize profile email changes" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 6: 修改密码强度校验

**Files:**
- Modify: `server/src/api/routes.ts:39`、`:151-163`
- Modify: `server/src/api/auth.test.ts`

**Interfaces:**
- Consumes: `isStrongPassword`（Task 1）。
- Produces: `PUT /api/auth/me/password` 对 `new_password` 执行同一密码策略，弱密码返回 400 `PASSWORD_TOO_WEAK`。

- [ ] **Step 1: Write the failing test**

在 `auth.test.ts` 追加：

```ts
describe('change password policy', () => {
  let app: ReturnType<typeof makeApp>['app'];
  let token: string;

  beforeEach(async () => {
    ({ app } = makeApp());
    await app.ready();
    const res = await app.inject({
      method: 'POST', url: '/api/auth/register',
      payload: { email: 'racer@example.com', password: 'Race2024' },
    });
    token = res.json().token;
  });

  it('拒绝弱新密码', async () => {
    const res = await app.inject({
      method: 'PUT', url: '/api/auth/me/password',
      headers: { authorization: `Bearer ${token}` },
      payload: { old_password: 'Race2024', new_password: 'weakpass1' },
    });

    expect(res.statusCode).toBe(400);
    expect(res.json().code).toBe('PASSWORD_TOO_WEAK');
  });

  it('接受强新密码并可用新密码登录', async () => {
    const res = await app.inject({
      method: 'PUT', url: '/api/auth/me/password',
      headers: { authorization: `Bearer ${token}` },
      payload: { old_password: 'Race2024', new_password: 'Faster2025' },
    });
    expect(res.statusCode).toBe(200);

    const login = await app.inject({
      method: 'POST', url: '/api/auth/login',
      payload: { username: 'racer@example.com', password: 'Faster2025' },
    });
    expect(login.statusCode).toBe(200);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -w server -- src/api/auth.test.ts`
Expected: 弱密码测试 FAIL（当前只要求最短 4 位，`weakpass1` 会被接受）。

- [ ] **Step 3: Implement the policy check**

把 `passwordSchema` 改为 `new_password: z.string().min(1).max(128)`，并在验过原密码后、哈希前添加：

```ts
if (!isStrongPassword(body.data.new_password)) {
  return fail(reply, 400, 'PASSWORD_TOO_WEAK', '密码需至少 8 位并包含大写字母、小写字母和数字');
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test -w server -- src/api/auth.test.ts`
Expected: PASS。

- [ ] **Step 5: Commit**

```bash
git add server/src/api/routes.ts server/src/api/auth.test.ts
git commit -m "feat: enforce password policy on password change" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 7: i18n 文案与错误码

**Files:**
- Modify: `web/src/i18n/messages.ts`
- Modify: `web/src/i18n/localizeError.ts`
- Modify: `web/src/i18n/localizeError.test.ts`

**Interfaces:**
- Produces: 新 `MessageKey`：`login.identifier`、`login.email`、`login.passwordHint`、`profile.emailHint`、`profile.passwordHint`、`error.EMAIL_TAKEN`、`error.EMAIL_INVALID`、`error.PASSWORD_TOO_WEAK`。

- [ ] **Step 1: Write the failing test**

在 `localizeError.test.ts` 追加：

```ts
it('新增的认证错误码在中/英下翻译', () => {
  expect(localizeServerError('EMAIL_TAKEN', 'x', 'zh')).toBe('该邮箱已被注册');
  expect(localizeServerError('EMAIL_TAKEN', 'x', 'en')).toBe('This email is already registered');
  expect(localizeServerError('EMAIL_INVALID', 'x', 'en')).toBe('Invalid email address');
  expect(localizeServerError('PASSWORD_TOO_WEAK', 'x', 'en')).toContain('at least 8 characters');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test -w web -- src/i18n/localizeError.test.ts`
Expected: FAIL，新 code 未被翻译。

- [ ] **Step 3: Add zh/en copy and mappings**

在 `messages.ts` 的 `zh` 和 `en` 同一位置分别加入：

```ts
// zh
'login.identifier': '邮箱 / 用户名',
'login.email': '邮箱',
'login.passwordHint': '至少 8 位，包含大写字母、小写字母和数字',
'profile.emailHint': '用于登录，需填写有效邮箱地址',
'profile.passwordHint': '至少 8 位，包含大写字母、小写字母和数字',
'error.EMAIL_TAKEN': '该邮箱已被注册',
'error.EMAIL_INVALID': '邮箱格式不正确',
'error.PASSWORD_TOO_WEAK': '密码需至少 8 位并包含大写字母、小写字母和数字',

// en
'login.identifier': 'Email or username',
'login.email': 'Email',
'login.passwordHint': 'At least 8 characters, including uppercase, lowercase, and a number',
'profile.emailHint': 'Used to sign in; enter a valid email address',
'profile.passwordHint': 'At least 8 characters, including uppercase, lowercase, and a number',
'error.EMAIL_TAKEN': 'This email is already registered',
'error.EMAIL_INVALID': 'Invalid email address',
'error.PASSWORD_TOO_WEAK': 'Use at least 8 characters, including uppercase, lowercase, and a number',
```

同时把现有文案改为不再提“用户名”：

- zh：`'error.INVALID_REGISTER': '注册信息不符合要求'`、`'error.INVALID_CREDENTIALS': '邮箱/用户名或密码错误'`、`'developers.epRegister': '邮箱注册（GUI 或第三方账号）'`。
- en：`'error.INVALID_REGISTER': 'Registration details are invalid'`、`'error.INVALID_CREDENTIALS': 'Incorrect email/username or password'`、`'developers.epRegister': 'Register with email (GUI or third-party account)'`。

在 `localizeError.ts` 的 `ERROR_KEYS` 加：

```ts
EMAIL_TAKEN: 'error.EMAIL_TAKEN',
EMAIL_INVALID: 'error.EMAIL_INVALID',
PASSWORD_TOO_WEAK: 'error.PASSWORD_TOO_WEAK',
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm run test:web`
Expected: PASS（`messages.test.ts` 的 zh/en 键对齐也通过）。

- [ ] **Step 5: Commit**

```bash
git add web/src/i18n/messages.ts web/src/i18n/localizeError.ts web/src/i18n/localizeError.test.ts
git commit -m "feat(web): localize email auth errors and password hints" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 8: 登录页邮箱注册表单

**Files:**
- Modify: `web/src/views/Login.tsx:14-15`、`:25`、`:45-52`

**Interfaces:**
- Consumes: `login.identifier`、`login.email`、`login.passwordHint`（Task 7）；注册接口契约（Task 3）；登录接口契约（Task 4）。

- [ ] **Step 1: Update the form**

- 登录模式：字段标签 `t('login.identifier')`，输入框 `type="text"`、`autoComplete="username"`。
- 注册模式：字段标签 `t('login.email')`，输入框 `type="email"`、`autoComplete="email"`、`required`。
- 注册请求体改为 `{ email: username, password, role }`；登录请求体保持 `{ username, password }`。
- 注册模式下密码框 `autoComplete="new-password"`、`minLength={8}`，并在下方加 `<span className="hint">{t('login.passwordHint')}</span>`。

关键改动：

```tsx
const body = mode === 'register' ? { email: username, password, role } : { username, password };
```

```tsx
<label>{t(mode === 'register' ? 'login.email' : 'login.identifier')}</label>
<input
  type={mode === 'register' ? 'email' : 'text'}
  autoComplete={mode === 'register' ? 'email' : 'username'}
  value={username}
  onChange={(e) => setUsername(e.target.value)}
  autoFocus
  required
/>
```

```tsx
<input
  type="password"
  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
  minLength={mode === 'register' ? 8 : undefined}
  value={password}
  onChange={(e) => setPassword(e.target.value)}
  required
/>
{mode === 'register' && <span className="hint">{t('login.passwordHint')}</span>}
```

- [ ] **Step 2: Run tests and typecheck**

Run: `npm run test:web`
Expected: PASS。

Run: `cd web && npx -y node@22 ../node_modules/typescript/bin/tsc --noEmit`
Expected: 无错误。

- [ ] **Step 3: Commit**

```bash
git add web/src/views/Login.tsx
git commit -m "feat(web): register with email on login page" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 9: 个人资料页邮箱与密码提示

**Files:**
- Modify: `web/src/views/Profile.tsx:91-94`、`:106-109`

**Interfaces:**
- Consumes: `profile.emailHint`、`profile.passwordHint`（Task 7）。

- [ ] **Step 1: Update the fields**

- 邮箱输入框加 `type="email"`、`autoComplete="email"`，下方加 `<span className="hint">{t('profile.emailHint')}</span>`。
- 新密码输入框 `minLength={8}`、`autoComplete="new-password"`，下方加 `<span className="hint">{t('profile.passwordHint')}</span>`。

- [ ] **Step 2: Run tests and typecheck**

Run: `npm run test:web`
Expected: PASS。

Run: `cd web && npx -y node@22 ../node_modules/typescript/bin/tsc --noEmit`
Expected: 无错误。

- [ ] **Step 3: Commit**

```bash
git add web/src/views/Profile.tsx
git commit -m "feat(web): show email and password requirements in profile" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 10: 验证脚本与开发者页说明

**Files:**
- Modify: `server/scripts/verify-isolation.mjs:11-27`
- Modify: `web/src/i18n/messages.ts`（若 Task 7 尚未改 `developers.epRegister`，在此补上）

**Interfaces:**
- Consumes: 邮箱注册契约（Task 3）、邮箱/用户名登录契约（Task 4）。

- [ ] **Step 1: Update `verify-isolation.mjs`**

把默认凭证改为邮箱 + 强密码，登录仍用 `username` 字段承载邮箱；失败时用同一邮箱注册：

```js
const EMAIL = process.env.F1_EMAIL ?? 'demo@racepulse.local';
const PASS = process.env.F1_PASS ?? 'Demo1234';

async function getToken() {
  let r = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: EMAIL, password: PASS }),
  });
  if (!r.ok) {
    r = await fetch(`${BASE}/api/auth/register`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, password: PASS }),
    });
  }
  const j = await r.json();
  if (!r.ok) throw new Error('登录/注册失败：' + JSON.stringify(j));
  return j.token;
}
```

删除旧的 `USER` 常量，并更新文件顶部注释中的运行说明（`F1_EMAIL` / `F1_PASS`）。

- [ ] **Step 2: Verify syntax and the full suite**

Run: `npx -y node@22 --check server/scripts/verify-isolation.mjs`
Expected: 无输出、退出码 0。

Run: `npm test && npm run test:web`
Expected: 服务端与前端测试全部 PASS。

Run: `cd web && npx -y node@22 ../node_modules/typescript/bin/tsc --noEmit`
Expected: 无错误。

- [ ] **Step 3: Commit**

```bash
git add server/scripts/verify-isolation.mjs web/src/i18n/messages.ts
git commit -m "chore: use email credentials in isolation verification" -m "Co-Authored-By: Claude Code <noreply@anthropic.com>"
```
