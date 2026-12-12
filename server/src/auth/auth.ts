import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import type { IncomingHttpHeaders } from 'node:http';
import type { DatabaseSync } from 'node:sqlite';
import { config } from '../config.js';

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

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}
export function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function signToken(userId: string): string {
  return jwt.sign({ sub: userId }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
}
export function verifyToken(token: string): string | null {
  try {
    const payload = jwt.verify(token, config.jwtSecret) as { sub?: unknown };
    return typeof payload.sub === 'string' ? payload.sub : null;
  } catch {
    return null;
  }
}

export function generateApiKey(): string {
  return 'f1_' + crypto.randomBytes(24).toString('hex');
}
export function hashApiKey(key: string): string {
  return crypto.createHash('sha256').update(key).digest('hex');
}

/** 从请求头解析用户身份：优先 JWT，其次 API Key。返回 userId 或 null。 */
export function authenticate(db: DatabaseSync, headers: IncomingHttpHeaders): string | null {
  const auth = headers.authorization;
  if (typeof auth === 'string' && auth.startsWith('Bearer ')) {
    const token = auth.slice('Bearer '.length);
    const fromJwt = verifyToken(token);
    if (fromJwt) return fromJwt;
    // 也可能是 API Key 放在 Bearer 里
    return userIdForApiKey(db, token);
  }
  const apiKey = headers['x-api-key'];
  if (typeof apiKey === 'string') return userIdForApiKey(db, apiKey);
  return null;
}

function userIdForApiKey(db: DatabaseSync, key: string): string | null {
  const row = db.prepare('SELECT user_id FROM api_keys WHERE key_hash = ?').get(hashApiKey(key)) as
    | { user_id: string }
    | undefined;
  return row?.user_id ?? null;
}
