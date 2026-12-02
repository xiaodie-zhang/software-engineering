import { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';
import { getLapLocation } from './queries.js';

let db: DatabaseSync;

function insertLap(sessionKey: number, driverNumber: number, lapNumber: number, ts: number): void {
  db.prepare(
    'INSERT INTO laps (session_key, driver_number, lap_number, ts) VALUES (?, ?, ?, ?)',
  ).run(sessionKey, driverNumber, lapNumber, ts);
}

function insertPoint(sessionKey: number, driverNumber: number, ts: number): void {
  db.prepare(
    'INSERT INTO location (session_key, driver_number, ts, x, y, z) VALUES (?, ?, ?, ?, ?, ?)',
  ).run(sessionKey, driverNumber, ts, ts, ts * 2, 0);
}

beforeEach(() => {
  db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE laps (
      session_key INTEGER NOT NULL, driver_number INTEGER NOT NULL,
      lap_number INTEGER NOT NULL, ts INTEGER NOT NULL,
      lap_duration REAL, sector1 REAL, sector2 REAL, sector3 REAL,
      PRIMARY KEY (session_key, driver_number, lap_number)
    );
    CREATE TABLE location (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_key INTEGER NOT NULL, driver_number INTEGER NOT NULL,
      ts INTEGER NOT NULL, x REAL, y REAL, z REAL
    );
  `);
  insertLap(9523, 1, 1, 1000);
  insertLap(9523, 1, 2, 2000);
  for (const ts of [900, 1000, 1500, 1999, 2000, 181999, 182000]) insertPoint(9523, 1, ts);
  insertPoint(9523, 2, 1000);
  insertPoint(9999, 1, 1000);
});

describe('getLapLocation', () => {
  it('只返回所选 session、车手、圈时间窗内的点', () => {
    const rows = getLapLocation(db, 9523, 1, 1);
    expect(rows.map((r) => r.ts)).toEqual([1000, 1500, 1999]);
  });

  it('最后一圈用 start + 3 分钟兜底', () => {
    const rows = getLapLocation(db, 9523, 1, 2);
    expect(rows.map((r) => r.ts)).toEqual([2000, 181999]);
  });

  it('不存在的圈返回空数组', () => {
    expect(getLapLocation(db, 9523, 1, 99)).toEqual([]);
  });
});
