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
