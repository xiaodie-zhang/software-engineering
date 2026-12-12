import Fastify from 'fastify';
import { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';
import { EventBus } from '../bus/eventBus.js';
import { ReplayEngine } from '../replay/replayEngine.js';
import { registerRoutes, type AppContext } from './routes.js';

function makeApp() {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE sessions (
      session_key INTEGER PRIMARY KEY,
      meeting_key INTEGER,
      session_type TEXT,
      session_name TEXT,
      date_start TEXT,
      date_end TEXT,
      country_name TEXT,
      circuit_short_name TEXT,
      year INTEGER
    );
  `);
  db.prepare(
    'INSERT INTO sessions (session_key, meeting_key, session_type, session_name, date_start, country_name) VALUES (?, ?, ?, ?, ?, ?)',
  ).run(9523, 1236, 'Race', 'Race', '2024-05-26T13:00:00+00:00', 'Monaco');

  const bus = new EventBus();
  const replay = new ReplayEngine(bus, db);
  const ctx: AppContext = { db, bus, replay, sockets: new Set(), broadcast: () => {} };
  const app = Fastify();
  registerRoutes(app, ctx);
  return app;
}

describe('public history auth boundary', () => {
  let app: ReturnType<typeof makeApp>;

  beforeEach(async () => {
    app = makeApp();
    await app.ready();
  });

  it('无 token 可以读取 /api/sessions', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/sessions' });
    expect(res.statusCode).toBe(200);
    expect(res.json().sessions).toHaveLength(1);
  });

  it('受保护接口仍然要求登录', async () => {
    const subs = await app.inject({ method: 'GET', url: '/api/subscriptions' });
    expect(subs.statusCode).toBe(401);
    expect(subs.json().code).toBe('AUTH_REQUIRED');

    const replay = await app.inject({ method: 'POST', url: '/api/replay/start' });
    expect(replay.statusCode).toBe(401);
    expect(replay.json().code).toBe('AUTH_REQUIRED');
  });

  it('同一 IP 一分钟内超过 120 次返回 429 + Retry-After', async () => {
    const codes: number[] = [];
    let last: Awaited<ReturnType<typeof app.inject>> | null = null;
    for (let i = 0; i < 130; i++) {
      last = await app.inject({ method: 'GET', url: '/api/sessions' });
      codes.push(last.statusCode);
    }
    expect(codes.filter((c) => c === 200)).toHaveLength(120);
    expect(codes.filter((c) => c === 429)).toHaveLength(10);
    expect(last!.statusCode).toBe(429);
    expect(last!.headers['retry-after']).toBeDefined();
    expect(last!.json().code).toBe('RATE_LIMITED');
  });
});
