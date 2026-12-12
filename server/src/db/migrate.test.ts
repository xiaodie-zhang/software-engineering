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
