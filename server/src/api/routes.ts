import crypto from 'node:crypto';
import type { IncomingHttpHeaders } from 'node:http';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { WebSocket } from 'ws';
import { z } from 'zod';
import type { DatabaseSync } from 'node:sqlite';
import type { EventBus } from '../bus/eventBus.js';
import type { ReplayEngine } from '../replay/replayEngine.js';
import { authenticate, generateApiKey, hashApiKey, hashPassword, isStrongPassword, signToken, verifyPassword } from '../auth/auth.js';
import * as q from '../db/queries.js';
import { decideRateLimit } from './publicRateLimit.js';
import type { EventType } from '../domain/types.js';

export interface AppContext {
  db: DatabaseSync;
  bus: EventBus;
  replay: ReplayEngine;
  broadcast: (msg: Record<string, unknown>) => void;
  sockets: Set<WebSocket>;
}

const eventTypeSchema = z.enum(['telemetry', 'location', 'lap', 'position', 'pit', 'weather', 'race_control']);
const filterSchema = z.object({
  eventTypes: z.array(eventTypeSchema).default([]),
  sessionKey: z.number().int().optional(),
  meetingKey: z.number().int().optional(),
  driverNumber: z.number().int().optional(),
});
const emailSchema = z.preprocess(
  (value) => (typeof value === 'string' ? value.trim().toLowerCase() : value),
  z.string().email().max(128),
);
const registerSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
  role: z.enum(['fan', 'developer']).default('fan'),
});
const loginSchema = z.object({ username: z.string().min(1), password: z.string().min(1) });
const profileEmailSchema = z.preprocess((value) => {
  if (typeof value !== 'string') return value;
  const normalized = value.trim().toLowerCase();
  return normalized === '' ? null : normalized;
}, z.union([z.string().email().max(128), z.null()]));
const profileSchema = z.object({
  display_name: z.string().max(64).nullable().optional(),
  email: profileEmailSchema.optional(),
});
const passwordSchema = z.object({ old_password: z.string().min(1), new_password: z.string().min(1).max(128) });
const keySchema = z.object({ label: z.string().optional() });
const subSchema = z.object({ label: z.string().optional(), filter: filterSchema });

function uid(): string {
  return crypto.randomUUID();
}

interface UserRow {
  id: string;
  username: string;
  display_name: string | null;
  email: string | null;
  role: string;
  created_at: number;
}

export function registerRoutes(app: FastifyInstance, ctx: AppContext): void {
  const { db, replay, broadcast } = ctx;

  // 公开只读的历史数据接口按 IP 限流，防止游客反复拉取大结果集。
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
        .send({ error: '请求过于频繁，请稍后再试', code: 'RATE_LIMITED' });
    }
    hits.push(now);
    if (publicHitsByIp.size > 2048) publicHitsByIp.clear();
    publicHitsByIp.set(req.ip, hits);
  });

  /** 统一错误响应：保留中文原文作为回退，附带稳定错误码供前端翻译。 */
  function fail(reply: FastifyReply, status: number, code: string, message: string) {
    return reply.code(status).send({ error: message, code });
  }

  /** 统一鉴权：JWT 或 API Key 均可。 */
  function auth(req: { headers: IncomingHttpHeaders }): string | null {
    return authenticate(db, req.headers);
  }

  function getUser(userId: string): UserRow | undefined {
    return db.prepare('SELECT id, username, display_name, email, role, created_at FROM users WHERE id = ?').get(userId) as UserRow | undefined;
  }
  function publicUser(u: UserRow) {
    return { id: u.id, username: u.username, display_name: u.display_name, email: u.email, role: u.role, created_at: u.created_at };
  }
  function isDeveloper(userId: string): boolean {
    return getUser(userId)?.role === 'developer';
  }

  // ---- 账户 ----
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

  app.post('/api/auth/login', async (req, reply) => {
    const body = loginSchema.safeParse(req.body);
    if (!body.success) return fail(reply, 400, 'LOGIN_PARAMS_INVALID', '参数缺失');
    const identifier = body.data.username.trim();
    const row = db
      .prepare('SELECT id, username, password_hash FROM users WHERE username = ? OR email = ?')
      .get(identifier, identifier.toLowerCase()) as
      | { id: string; username: string; password_hash: string }
      | undefined;
    if (!row || !(await verifyPassword(body.data.password, row.password_hash))) {
      return fail(reply, 401, 'INVALID_CREDENTIALS', '用户名或密码错误');
    }
    const u = getUser(row.id);
    return { token: signToken(row.id), user: u ? publicUser(u) : { id: row.id, username: row.username, display_name: null, email: null, role: 'fan' } };
  });

  app.get('/api/auth/me', (req, reply) => {
    const userId = auth(req);
    if (!userId) return fail(reply, 401, 'AUTH_REQUIRED', '未认证');
    const u = getUser(userId);
    if (!u) return fail(reply, 401, 'USER_NOT_FOUND', '用户不存在');
    return { user: publicUser(u) };
  });

  // 更新个人信息（昵称 / 邮箱）
  app.put('/api/auth/me', (req, reply) => {
    const userId = auth(req);
    if (!userId) return fail(reply, 401, 'AUTH_REQUIRED', '未认证');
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

    // 邮箱注册的账号以邮箱作为登录名，清空会锁死登录并留下旧邮箱别名。
    if (email === null && u.email !== null && u.username === u.email) {
      return fail(reply, 400, 'EMAIL_REQUIRED', '邮箱是登录账号，不能清空；可改为其他邮箱');
    }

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
  });

  // 修改密码
  app.put('/api/auth/me/password', async (req, reply) => {
    const userId = auth(req);
    if (!userId) return fail(reply, 401, 'AUTH_REQUIRED', '未认证');
    const body = passwordSchema.safeParse(req.body ?? {});
    if (!body.success) return fail(reply, 400, 'PASSWORD_INVALID', '参数不合法');
    const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(userId) as { password_hash: string } | undefined;
    if (!row || !(await verifyPassword(body.data.old_password, row.password_hash))) {
      return fail(reply, 400, 'OLD_PASSWORD_WRONG', '原密码错误');
    }
    if (!isStrongPassword(body.data.new_password)) {
      return fail(reply, 400, 'PASSWORD_TOO_WEAK', '密码需至少 8 位并包含大写字母、小写字母和数字');
    }
    const hash = await hashPassword(body.data.new_password);
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, userId);
    return { ok: true };
  });

  // 注销账号（级联删除订阅与 API Key）
  app.delete('/api/auth/me', (req, reply) => {
    const userId = auth(req);
    if (!userId) return fail(reply, 401, 'AUTH_REQUIRED', '未认证');
    db.exec('BEGIN');
    try {
      db.prepare('DELETE FROM subscriptions WHERE owner_id = ?').run(userId);
      db.prepare('DELETE FROM api_keys WHERE user_id = ?').run(userId);
      db.prepare('DELETE FROM users WHERE id = ?').run(userId);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
    return { deleted: true };
  });

  // ---- API Key（仅开发者可管理） ----
  app.get('/api/keys', (req, reply) => {
    const userId = auth(req);
    if (!userId) return fail(reply, 401, 'AUTH_REQUIRED', '未认证');
    if (!isDeveloper(userId)) return fail(reply, 403, 'DEVELOPER_ONLY', '仅开发者可管理 API Key');
    const rows = db.prepare('SELECT id, label, created_at FROM api_keys WHERE user_id = ? ORDER BY created_at DESC').all(userId);
    return { keys: rows };
  });

  app.post('/api/keys', (req, reply) => {
    const userId = auth(req);
    if (!userId) return fail(reply, 401, 'AUTH_REQUIRED', '未认证');
    if (!isDeveloper(userId)) return fail(reply, 403, 'DEVELOPER_ONLY', '仅开发者可管理 API Key');
    const body = keySchema.safeParse(req.body ?? {});
    const id = uid();
    const key = generateApiKey();
    db.prepare('INSERT INTO api_keys (id, user_id, key_hash, label, created_at) VALUES (?, ?, ?, ?, ?)').run(
      id, userId, hashApiKey(key), body.success ? body.data.label ?? null : null, Date.now(),
    );
    return { id, key, label: body.success ? body.data.label ?? null : null, note: '完整 Key 仅此一次显示，请妥善保存' };
  });

  app.delete('/api/keys/:id', (req, reply) => {
    const userId = auth(req);
    if (!userId) return fail(reply, 401, 'AUTH_REQUIRED', '未认证');
    if (!isDeveloper(userId)) return fail(reply, 403, 'DEVELOPER_ONLY', '仅开发者可管理 API Key');
    const { id } = req.params as { id: string };
    db.prepare('DELETE FROM api_keys WHERE id = ? AND user_id = ?').run(id, userId);
    return { deleted: true };
  });

  // ---- 订阅管理 ----
  app.get('/api/subscriptions', (req, reply) => {
    const userId = auth(req);
    if (!userId) return fail(reply, 401, 'AUTH_REQUIRED', '未认证');
    const rows = db.prepare('SELECT id, label, filter_json, created_at FROM subscriptions WHERE owner_id = ? ORDER BY created_at DESC').all(userId) as
      { id: string; label: string | null; filter_json: string; created_at: number }[];
    return {
      subscriptions: rows.map((r) => ({ id: r.id, label: r.label, filter: JSON.parse(r.filter_json), createdAt: r.created_at })),
    };
  });

  app.post('/api/subscriptions', (req, reply) => {
    const userId = auth(req);
    if (!userId) return fail(reply, 401, 'AUTH_REQUIRED', '未认证');
    const body = subSchema.safeParse(req.body ?? {});
    if (!body.success) return fail(reply, 400, 'SUBSCRIPTION_INVALID', '订阅规则不合法');
    const id = uid();
    db.prepare('INSERT INTO subscriptions (id, owner_type, owner_id, label, filter_json, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
      id, 'user', userId, body.data.label ?? null, JSON.stringify(body.data.filter), Date.now(),
    );
    return { id, label: body.data.label ?? null, filter: body.data.filter, createdAt: Date.now() };
  });

  app.put('/api/subscriptions/:id', (req, reply) => {
    const userId = auth(req);
    if (!userId) return fail(reply, 401, 'AUTH_REQUIRED', '未认证');
    const { id } = req.params as { id: string };
    const body = subSchema.safeParse(req.body ?? {});
    if (!body.success) return fail(reply, 400, 'SUBSCRIPTION_INVALID', '订阅规则不合法');
    const updated = db.prepare('UPDATE subscriptions SET label = ?, filter_json = ? WHERE id = ? AND owner_id = ?').run(
      body.data.label ?? null, JSON.stringify(body.data.filter), id, userId,
    );
    if (updated.changes === 0) return fail(reply, 404, 'SUBSCRIPTION_NOT_FOUND', '订阅不存在');
    return { id, label: body.data.label ?? null, filter: body.data.filter };
  });

  app.delete('/api/subscriptions/:id', (req, reply) => {
    const userId = auth(req);
    if (!userId) return fail(reply, 401, 'AUTH_REQUIRED', '未认证');
    const { id } = req.params as { id: string };
    db.prepare('DELETE FROM subscriptions WHERE id = ? AND owner_id = ?').run(id, userId);
    return { deleted: true };
  });

  // ---- 元数据 / 历史查询 ----
  // 公开只读：游客可访问
  app.get('/api/meetings', (req, reply) => {
    return { meetings: q.listMeetings(db) };
  });

  // 公开只读：游客可访问
  app.get('/api/sessions', (req, reply) => {
    const { meeting_key } = req.query as { meeting_key?: string };
    const mk = meeting_key ? Number(meeting_key) : undefined;
    return { sessions: q.listSessions(db, mk) };
  });

  // 公开只读：游客可访问
  app.get('/api/sessions/:key', (req, reply) => {
    const key = Number((req.params as { key: string }).key);
    const session = q.getSession(db, key);
    if (!session) return fail(reply, 404, 'SESSION_NOT_FOUND', 'session 不存在');
    const drivers = q.listDrivers(db, session.meeting_key as number);
    return { session, drivers };
  });

  // 公开只读：游客可访问
  app.get('/api/sessions/:key/laps', (req, reply) => {
    const key = Number((req.params as { key: string }).key);
    const { driver_number } = req.query as { driver_number?: string };
    const dn = driver_number ? Number(driver_number) : undefined;
    return { laps: q.getLaps(db, key, dn) };
  });

  // 公开只读：游客可访问
  app.get('/api/sessions/:key/telemetry', (req, reply) => {
    const key = Number((req.params as { key: string }).key);
    const { driver_number, lap_number } = req.query as { driver_number?: string; lap_number?: string };
    const dn = Number(driver_number);
    if (!driver_number || Number.isNaN(dn)) return fail(reply, 400, 'DRIVER_REQUIRED', '需要 driver_number');
    const rows = lap_number
      ? q.getLapTelemetry(db, key, dn, Number(lap_number))
      : q.getDriverTelemetry(db, key, dn);
    return { telemetry: rows };
  });

  // 公开只读：游客可访问
  app.get('/api/sessions/:key/location', (req, reply) => {
    const key = Number((req.params as { key: string }).key);
    const { driver_number, lap_number } = req.query as { driver_number?: string; lap_number?: string };
    const dn = Number(driver_number);
    const ln = Number(lap_number);
    if (!driver_number || !lap_number || Number.isNaN(dn) || Number.isNaN(ln)) {
      return fail(reply, 400, 'DRIVER_AND_LAP_REQUIRED', '需要 driver_number 和 lap_number');
    }
    return { location: q.getLapLocation(db, key, dn, ln) };
  });

  // 公开只读：游客可访问
  app.get('/api/sessions/:key/weather', (req, reply) => {
    const key = Number((req.params as { key: string }).key);
    return { weather: q.getWeather(db, key) };
  });

  // 公开只读：游客可访问
  app.get('/api/sessions/:key/race-control', (req, reply) => {
    const key = Number((req.params as { key: string }).key);
    return { events: q.getRaceControl(db, key) };
  });

  // 公开只读：游客可访问
  app.get('/api/sessions/:key/positions', (req, reply) => {
    const key = Number((req.params as { key: string }).key);
    const { driver_number } = req.query as { driver_number?: string };
    const dn = driver_number ? Number(driver_number) : undefined;
    return { positions: q.getPositions(db, key, dn) };
  });

  // 公开只读：游客可访问
  app.get('/api/sessions/:key/pits', (req, reply) => {
    const key = Number((req.params as { key: string }).key);
    return { pits: q.getPits(db, key) };
  });

  // ---- 回放控制 ----
  const replayStartSchema = z.object({
    sessionKey: z.number().int(),
    speed: z.number().positive().optional(),
    eventTypes: z.array(eventTypeSchema).optional(),
  });

  app.post('/api/replay/start', async (req, reply) => {
    if (!auth(req)) return fail(reply, 401, 'AUTH_REQUIRED', '未认证');
    const body = replayStartSchema.safeParse(req.body ?? {});
    if (!body.success) return fail(reply, 400, 'REPLAY_PARAMS_INVALID', '参数不合法');
    const session = q.getSession(db, body.data.sessionKey);
    if (!session) return fail(reply, 404, 'SESSION_NOT_FOUND', 'session 不存在');
    broadcast({ type: 'replay', status: 'started', sessionKey: body.data.sessionKey, speed: body.data.speed ?? 60 });
    // 异步回放，不阻塞请求
    replay
      .start(body.data.sessionKey, session.meeting_key as number, {
        speed: body.data.speed,
        eventTypes: body.data.eventTypes as EventType[] | undefined,
      })
      .then((r) => {
        if (!r.aborted) {
          broadcast({ type: 'replay', status: 'finished', sessionKey: body.data.sessionKey, emitted: r.emitted });
        }
      })
      .catch((err) => broadcast({ type: 'replay', status: 'error', message: String(err) }));
    return { started: true, sessionKey: body.data.sessionKey, speed: body.data.speed ?? 60 };
  });

  app.post('/api/replay/stop', (req, reply) => {
    if (!auth(req)) return fail(reply, 401, 'AUTH_REQUIRED', '未认证');
    replay.stop();
    broadcast({ type: 'replay', status: 'stopped' });
    return { stopped: true };
  });

  app.get('/api/replay/status', (req, reply) => {
    if (!auth(req)) return fail(reply, 401, 'AUTH_REQUIRED', '未认证');
    return { status: replay.status };
  });

  app.get('/api/health', () => ({ ok: true }));
}
