import crypto from 'node:crypto';
import type { IncomingHttpHeaders } from 'node:http';
import type { FastifyInstance } from 'fastify';
import type { WebSocket } from 'ws';
import { z } from 'zod';
import type { DatabaseSync } from 'node:sqlite';
import type { EventBus } from '../bus/eventBus.js';
import type { ReplayEngine } from '../replay/replayEngine.js';
import { authenticate, generateApiKey, hashApiKey, hashPassword, signToken, verifyPassword } from '../auth/auth.js';
import * as q from '../db/queries.js';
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
const registerSchema = z.object({ username: z.string().min(1).max(64), password: z.string().min(4) });
const loginSchema = z.object({ username: z.string().min(1), password: z.string().min(1) });
const keySchema = z.object({ label: z.string().optional() });
const subSchema = z.object({ label: z.string().optional(), filter: filterSchema });

function uid(): string {
  return crypto.randomUUID();
}

export function registerRoutes(app: FastifyInstance, ctx: AppContext): void {
  const { db, replay, broadcast } = ctx;

  /** 统一鉴权：JWT 或 API Key 均可。 */
  function auth(req: { headers: IncomingHttpHeaders }): string | null {
    return authenticate(db, req.headers);
  }

  // ---- 账户 ----
  app.post('/api/auth/register', async (req, reply) => {
    const body = registerSchema.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: '用户名或密码不符合要求' });
    const { username, password } = body.data;
    const exists = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
    if (exists) return reply.code(409).send({ error: '用户名已存在' });
    const id = uid();
    const hash = await hashPassword(password);
    db.prepare('INSERT INTO users (id, username, password_hash, created_at) VALUES (?, ?, ?, ?)').run(id, username, hash, Date.now());
    return { token: signToken(id), user: { id, username } };
  });

  app.post('/api/auth/login', async (req, reply) => {
    const body = loginSchema.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: '参数缺失' });
    const row = db.prepare('SELECT id, username, password_hash FROM users WHERE username = ?').get(body.data.username) as
      | { id: string; username: string; password_hash: string }
      | undefined;
    if (!row || !(await verifyPassword(body.data.password, row.password_hash))) {
      return reply.code(401).send({ error: '用户名或密码错误' });
    }
    return { token: signToken(row.id), user: { id: row.id, username: row.username } };
  });

  app.get('/api/auth/me', (req, reply) => {
    const userId = auth(req);
    if (!userId) return reply.code(401).send({ error: '未认证' });
    const row = db.prepare('SELECT id, username FROM users WHERE id = ?').get(userId) as { id: string; username: string } | undefined;
    return { user: row };
  });

  // ---- API Key（第三方开发者凭证） ----
  app.get('/api/keys', (req, reply) => {
    const userId = auth(req);
    if (!userId) return reply.code(401).send({ error: '未认证' });
    const rows = db.prepare('SELECT id, label, created_at FROM api_keys WHERE user_id = ? ORDER BY created_at DESC').all(userId);
    return { keys: rows };
  });

  app.post('/api/keys', (req, reply) => {
    const userId = auth(req);
    if (!userId) return reply.code(401).send({ error: '未认证' });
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
    if (!userId) return reply.code(401).send({ error: '未认证' });
    const { id } = req.params as { id: string };
    db.prepare('DELETE FROM api_keys WHERE id = ? AND user_id = ?').run(id, userId);
    return { deleted: true };
  });

  // ---- 订阅管理 ----
  app.get('/api/subscriptions', (req, reply) => {
    const userId = auth(req);
    if (!userId) return reply.code(401).send({ error: '未认证' });
    const rows = db.prepare('SELECT id, label, filter_json, created_at FROM subscriptions WHERE owner_id = ? ORDER BY created_at DESC').all(userId) as
      { id: string; label: string | null; filter_json: string; created_at: number }[];
    return {
      subscriptions: rows.map((r) => ({ id: r.id, label: r.label, filter: JSON.parse(r.filter_json), createdAt: r.created_at })),
    };
  });

  app.post('/api/subscriptions', (req, reply) => {
    const userId = auth(req);
    if (!userId) return reply.code(401).send({ error: '未认证' });
    const body = subSchema.safeParse(req.body ?? {});
    if (!body.success) return reply.code(400).send({ error: '订阅规则不合法' });
    const id = uid();
    db.prepare('INSERT INTO subscriptions (id, owner_type, owner_id, label, filter_json, created_at) VALUES (?, ?, ?, ?, ?, ?)').run(
      id, 'user', userId, body.data.label ?? null, JSON.stringify(body.data.filter), Date.now(),
    );
    return { id, label: body.data.label ?? null, filter: body.data.filter, createdAt: Date.now() };
  });

  app.put('/api/subscriptions/:id', (req, reply) => {
    const userId = auth(req);
    if (!userId) return reply.code(401).send({ error: '未认证' });
    const { id } = req.params as { id: string };
    const body = subSchema.safeParse(req.body ?? {});
    if (!body.success) return reply.code(400).send({ error: '订阅规则不合法' });
    const updated = db.prepare('UPDATE subscriptions SET label = ?, filter_json = ? WHERE id = ? AND owner_id = ?').run(
      body.data.label ?? null, JSON.stringify(body.data.filter), id, userId,
    );
    if (updated.changes === 0) return reply.code(404).send({ error: '订阅不存在' });
    return { id, label: body.data.label ?? null, filter: body.data.filter };
  });

  app.delete('/api/subscriptions/:id', (req, reply) => {
    const userId = auth(req);
    if (!userId) return reply.code(401).send({ error: '未认证' });
    const { id } = req.params as { id: string };
    db.prepare('DELETE FROM subscriptions WHERE id = ? AND owner_id = ?').run(id, userId);
    return { deleted: true };
  });

  // ---- 元数据 / 历史查询 ----
  app.get('/api/meetings', (req, reply) => {
    if (!auth(req)) return reply.code(401).send({ error: '未认证' });
    return { meetings: q.listMeetings(db) };
  });

  app.get('/api/sessions', (req, reply) => {
    if (!auth(req)) return reply.code(401).send({ error: '未认证' });
    const { meeting_key } = req.query as { meeting_key?: string };
    const mk = meeting_key ? Number(meeting_key) : undefined;
    return { sessions: q.listSessions(db, mk) };
  });

  app.get('/api/sessions/:key', (req, reply) => {
    if (!auth(req)) return reply.code(401).send({ error: '未认证' });
    const key = Number((req.params as { key: string }).key);
    const session = q.getSession(db, key);
    if (!session) return reply.code(404).send({ error: 'session 不存在' });
    const drivers = q.listDrivers(db, session.meeting_key as number);
    return { session, drivers };
  });

  app.get('/api/sessions/:key/laps', (req, reply) => {
    if (!auth(req)) return reply.code(401).send({ error: '未认证' });
    const key = Number((req.params as { key: string }).key);
    const { driver_number } = req.query as { driver_number?: string };
    const dn = driver_number ? Number(driver_number) : undefined;
    return { laps: q.getLaps(db, key, dn) };
  });

  app.get('/api/sessions/:key/telemetry', (req, reply) => {
    if (!auth(req)) return reply.code(401).send({ error: '未认证' });
    const key = Number((req.params as { key: string }).key);
    const { driver_number, lap_number } = req.query as { driver_number?: string; lap_number?: string };
    const dn = Number(driver_number);
    if (!driver_number || Number.isNaN(dn)) return reply.code(400).send({ error: '需要 driver_number' });
    const rows = lap_number
      ? q.getLapTelemetry(db, key, dn, Number(lap_number))
      : q.getDriverTelemetry(db, key, dn);
    return { telemetry: rows };
  });

  app.get('/api/sessions/:key/weather', (req, reply) => {
    if (!auth(req)) return reply.code(401).send({ error: '未认证' });
    const key = Number((req.params as { key: string }).key);
    return { weather: q.getWeather(db, key) };
  });

  app.get('/api/sessions/:key/race-control', (req, reply) => {
    if (!auth(req)) return reply.code(401).send({ error: '未认证' });
    const key = Number((req.params as { key: string }).key);
    return { events: q.getRaceControl(db, key) };
  });

  app.get('/api/sessions/:key/positions', (req, reply) => {
    if (!auth(req)) return reply.code(401).send({ error: '未认证' });
    const key = Number((req.params as { key: string }).key);
    const { driver_number } = req.query as { driver_number?: string };
    const dn = driver_number ? Number(driver_number) : undefined;
    return { positions: q.getPositions(db, key, dn) };
  });

  app.get('/api/sessions/:key/pits', (req, reply) => {
    if (!auth(req)) return reply.code(401).send({ error: '未认证' });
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
    if (!auth(req)) return reply.code(401).send({ error: '未认证' });
    const body = replayStartSchema.safeParse(req.body ?? {});
    if (!body.success) return reply.code(400).send({ error: '参数不合法' });
    const session = q.getSession(db, body.data.sessionKey);
    if (!session) return reply.code(404).send({ error: 'session 不存在' });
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
    if (!auth(req)) return reply.code(401).send({ error: '未认证' });
    replay.stop();
    broadcast({ type: 'replay', status: 'stopped' });
    return { stopped: true };
  });

  app.get('/api/replay/status', (req, reply) => {
    if (!auth(req)) return reply.code(401).send({ error: '未认证' });
    return { status: replay.status };
  });

  app.get('/api/health', () => ({ ok: true }));
}
