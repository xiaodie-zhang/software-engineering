import path from 'node:path';
import { fileURLToPath } from 'node:url';

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const config = {
  port: Number(process.env.PORT ?? 4000),
  host: process.env.HOST ?? '0.0.0.0',
  /** 演示用 SQLite；生产路径为 Postgres/TimescaleDB，见 docs/architecture.md */
  dbPath: process.env.F1_DB_PATH ?? path.join(serverRoot, 'data', 'f1.db'),
  cacheDir: process.env.F1_CACHE_DIR ?? path.join(serverRoot, 'data', 'cache'),
  /** 前端构建产物目录（单进程部署时由后端直接托管） */
  webDist: path.join(serverRoot, '..', 'web', 'dist'),
  /** 演示用开发密钥；生产应从环境变量注入 */
  jwtSecret: process.env.JWT_SECRET ?? 'dev-secret-change-me-in-production',
  jwtExpiresIn: '7d' as const,
  openf1Base: process.env.OPENF1_BASE ?? 'https://api.openf1.org/v1',
  openf1UserAgent: 'f1-platform-demo/0.1',
  /** OpenF1 免费层限速：最小请求间隔 400ms（≈2.5 req/s，稳在 3 req/s 以内）+ 30 req/min */
  openf1MinIntervalMs: 400,
  openf1RatePerMinute: 30,
};
