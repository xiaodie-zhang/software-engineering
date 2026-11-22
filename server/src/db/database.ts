import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS meetings (
  meeting_key INTEGER PRIMARY KEY,
  meeting_name TEXT,
  country_name TEXT,
  date_start TEXT,
  date_end TEXT,
  year INTEGER
);

CREATE TABLE IF NOT EXISTS sessions (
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

CREATE TABLE IF NOT EXISTS drivers (
  driver_number INTEGER NOT NULL,
  meeting_key INTEGER NOT NULL,
  full_name TEXT,
  name_acronym TEXT,
  team_name TEXT,
  team_colour TEXT,
  PRIMARY KEY (driver_number, meeting_key)
);

-- 高频遥测（3.7Hz）
CREATE TABLE IF NOT EXISTS car_data (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_key INTEGER NOT NULL,
  driver_number INTEGER NOT NULL,
  ts INTEGER NOT NULL,
  speed REAL,
  throttle REAL,
  brake REAL,
  rpm REAL,
  gear INTEGER,
  drs INTEGER
);
CREATE INDEX IF NOT EXISTS idx_car_data_sd_t ON car_data(session_key, driver_number, ts);

-- 赛道位置
CREATE TABLE IF NOT EXISTS location (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_key INTEGER NOT NULL,
  driver_number INTEGER NOT NULL,
  ts INTEGER NOT NULL,
  x REAL, y REAL, z REAL
);
CREATE INDEX IF NOT EXISTS idx_location_sd_t ON location(session_key, driver_number, ts);

-- 圈速与分段
CREATE TABLE IF NOT EXISTS laps (
  session_key INTEGER NOT NULL,
  driver_number INTEGER NOT NULL,
  lap_number INTEGER NOT NULL,
  ts INTEGER NOT NULL,
  lap_duration REAL,
  sector1 REAL, sector2 REAL, sector3 REAL,
  PRIMARY KEY (session_key, driver_number, lap_number)
);

-- 排名
CREATE TABLE IF NOT EXISTS position (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_key INTEGER NOT NULL,
  driver_number INTEGER NOT NULL,
  ts INTEGER NOT NULL,
  position INTEGER
);
CREATE INDEX IF NOT EXISTS idx_position_s_t ON position(session_key, ts);

-- 进站
CREATE TABLE IF NOT EXISTS pit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_key INTEGER NOT NULL,
  driver_number INTEGER NOT NULL,
  ts INTEGER NOT NULL,
  lap_number INTEGER,
  duration REAL
);

-- 天气
CREATE TABLE IF NOT EXISTS weather (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_key INTEGER NOT NULL,
  ts INTEGER NOT NULL,
  air_temperature REAL,
  track_temperature REAL,
  humidity REAL,
  wind REAL,
  rainfall REAL
);
CREATE INDEX IF NOT EXISTS idx_weather_s_t ON weather(session_key, ts);

-- 赛事控制（红旗/安全车等）
CREATE TABLE IF NOT EXISTS race_control (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_key INTEGER NOT NULL,
  ts INTEGER NOT NULL,
  category TEXT,
  flag TEXT,
  message TEXT,
  driver_number INTEGER,
  lap_number INTEGER
);
CREATE INDEX IF NOT EXISTS idx_race_control_s_t ON race_control(session_key, ts);

-- GUI 用户（role: fan=普通用户/赛车爱好者, developer=第三方开发者）
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  display_name TEXT,
  email TEXT,
  role TEXT NOT NULL DEFAULT 'fan',
  created_at INTEGER NOT NULL
);

-- 第三方 API 凭证
CREATE TABLE IF NOT EXISTS api_keys (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  key_hash TEXT NOT NULL,
  label TEXT,
  created_at INTEGER NOT NULL
);

-- 订阅规则
CREATE TABLE IF NOT EXISTS subscriptions (
  id TEXT PRIMARY KEY,
  owner_type TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  label TEXT,
  filter_json TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_subscriptions_owner ON subscriptions(owner_type, owner_id);
`;

/** 轻量迁移：为已存在的 users 表补齐新增列（幂等）。 */
function migrate(db: DatabaseSync): void {
  const cols = (db.prepare('PRAGMA table_info(users)').all() as { name: string }[]).map((r) => r.name);
  if (!cols.includes('role')) db.exec("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'fan'");
  if (!cols.includes('display_name')) db.exec('ALTER TABLE users ADD COLUMN display_name TEXT');
  if (!cols.includes('email')) db.exec('ALTER TABLE users ADD COLUMN email TEXT');
}

export function openDatabase(dbPath: string): DatabaseSync {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA synchronous = NORMAL;');
  db.exec(SCHEMA);
  migrate(db);
  return db;
}

/** 应用级单例数据库连接。 */
export const db: DatabaseSync = openDatabase(config.dbPath);
