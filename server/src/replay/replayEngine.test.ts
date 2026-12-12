import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { EventBus } from '../bus/eventBus.js';
import type { RaceEvent } from '../domain/types.js';
import { ReplayEngine } from './replayEngine.js';

function makeDb() {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE race_control (
      session_key INTEGER, ts INTEGER, category TEXT, flag TEXT,
      message TEXT, driver_number INTEGER, lap_number INTEGER
    );
    CREATE TABLE position (
      session_key INTEGER, driver_number INTEGER, ts INTEGER, position INTEGER
    );
  `);
  return db;
}

function insertRaceControl(db: DatabaseSync, ts: number, message: string) {
  db.prepare(
    'INSERT INTO race_control (session_key, ts, category, message) VALUES (?, ?, ?, ?)',
  ).run(1, ts, 'SessionStatus', message);
}

function insertPosition(db: DatabaseSync, ts: number, driverNumber: number, position: number) {
  db.prepare(
    'INSERT INTO position (session_key, driver_number, ts, position) VALUES (?, ?, ?, ?)',
  ).run(1, driverNumber, ts, position);
}

function collectPositionEvents() {
  const got: RaceEvent[] = [];
  const bus = new EventBus();
  bus.subscribe({ id: 'probe', filter: { eventTypes: ['position'] }, send: (e) => got.push(e) });
  return { bus, got };
}

function positionSummary(events: RaceEvent[]) {
  return events.map((e) => `${e.driverNumber}:${(e.data as { position: number }).position}@${e.timestamp}`);
}

describe('ReplayEngine session start', () => {
  it('从 SESSION STARTED 开始，跳过赛前排名变化，并保留赛前最后一份排名快照', async () => {
    const db = makeDb();
    insertRaceControl(db, 50, 'PIT EXIT CLOSED');
    insertRaceControl(db, 100, 'SESSION STARTED');
    insertPosition(db, 40, 1, 1);
    insertPosition(db, 40, 2, 2);
    insertPosition(db, 80, 1, 2);
    insertPosition(db, 80, 2, 1);
    insertPosition(db, 95, 1, 3);
    insertPosition(db, 95, 2, 4);
    insertPosition(db, 110, 1, 1);
    insertPosition(db, 110, 2, 2);

    const { bus, got } = collectPositionEvents();
    const engine = new ReplayEngine(bus, db);
    const result = await engine.start(1, 10, {
      speed: 1000,
      eventTypes: ['position'],
      maxDelayMs: 1,
    });

    expect(positionSummary(got)).toEqual(['1:3@95', '2:4@95', '1:1@110', '2:2@110']);
    expect(result.emitted).toBe(2);
  });

  it('没有 SESSION STARTED 时保持原行为，回放全部事件', async () => {
    const db = makeDb();
    insertPosition(db, 40, 1, 1);
    insertPosition(db, 80, 1, 2);

    const { bus, got } = collectPositionEvents();
    const engine = new ReplayEngine(bus, db);
    const result = await engine.start(1, 10, {
      speed: 1000,
      eventTypes: ['position'],
      maxDelayMs: 1,
    });

    expect(positionSummary(got)).toEqual(['1:1@40', '1:2@80']);
    expect(result.emitted).toBe(2);
  });
});
