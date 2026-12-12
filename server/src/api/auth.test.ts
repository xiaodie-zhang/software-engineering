import Fastify from 'fastify';
import { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';
import { hashPassword } from '../auth/auth.js';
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

describe('profile email update', () => {
  let app: ReturnType<typeof makeApp>['app'];
  let db: ReturnType<typeof makeApp>['db'];
  let token: string;

  beforeEach(async () => {
    ({ app, db } = makeApp());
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

  it('邮箱注册的账号不能清空登录邮箱', async () => {
    const res = await app.inject({
      method: 'PUT', url: '/api/auth/me',
      headers: { authorization: `Bearer ${token}` },
      payload: { email: '' },
    });

    expect(res.statusCode).toBe(400);
    expect(res.json().code).toBe('EMAIL_REQUIRED');

    const login = await app.inject({
      method: 'POST', url: '/api/auth/login',
      payload: { username: 'racer@example.com', password: 'Race2024' },
    });
    expect(login.statusCode).toBe(200);
  });

  it('历史用户名账号可以清空邮箱', async () => {
    db.prepare(
      'INSERT INTO users (id, username, password_hash, email, created_at) VALUES (?, ?, ?, ?, ?)',
    ).run('legacy', 'demo', await hashPassword('demo1234'), 'demo@example.com', Date.now());
    const login = await app.inject({
      method: 'POST', url: '/api/auth/login',
      payload: { username: 'demo', password: 'demo1234' },
    });
    const legacyToken = login.json().token;

    const res = await app.inject({
      method: 'PUT', url: '/api/auth/me',
      headers: { authorization: `Bearer ${legacyToken}` },
      payload: { email: '' },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json().user.email).toBeNull();
    expect(res.json().user.username).toBe('demo');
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
