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
