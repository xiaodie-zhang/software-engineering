import type { DatabaseSync } from 'node:sqlite';

type Row = Record<string, unknown>;

function all(db: DatabaseSync, sql: string, ...params: (string | number | null)[]): Row[] {
  return db.prepare(sql).all(...params) as unknown as Row[];
}
function get(db: DatabaseSync, sql: string, ...params: (string | number | null)[]): Row | undefined {
  return db.prepare(sql).get(...params) as unknown as Row | undefined;
}

export function listMeetings(db: DatabaseSync): Row[] {
  return all(db, `SELECT * FROM meetings ORDER BY date_start DESC`);
}

export function listSessions(db: DatabaseSync, meetingKey?: number): Row[] {
  if (meetingKey !== undefined) {
    return all(db, `SELECT * FROM sessions WHERE meeting_key = ? ORDER BY date_start`, meetingKey);
  }
  return all(db, `SELECT * FROM sessions ORDER BY date_start DESC LIMIT 200`);
}

export function getSession(db: DatabaseSync, sessionKey: number): Row | undefined {
  return get(db, `SELECT * FROM sessions WHERE session_key = ?`, sessionKey);
}

export function listDrivers(db: DatabaseSync, meetingKey: number): Row[] {
  return all(
    db,
    `SELECT DISTINCT driver_number, full_name, name_acronym, team_name, team_colour
     FROM drivers WHERE meeting_key = ? ORDER BY driver_number`,
    meetingKey,
  );
}

export function getLaps(db: DatabaseSync, sessionKey: number, driverNumber?: number): Row[] {
  if (driverNumber !== undefined) {
    return all(
      db,
      `SELECT * FROM laps WHERE session_key = ? AND driver_number = ? ORDER BY lap_number`,
      sessionKey,
      driverNumber,
    );
  }
  return all(db, `SELECT * FROM laps WHERE session_key = ? ORDER BY driver_number, lap_number`, sessionKey);
}

export function getWeather(db: DatabaseSync, sessionKey: number): Row[] {
  return all(db, `SELECT * FROM weather WHERE session_key = ? ORDER BY ts`, sessionKey);
}

export function getRaceControl(db: DatabaseSync, sessionKey: number): Row[] {
  return all(db, `SELECT * FROM race_control WHERE session_key = ? ORDER BY ts`, sessionKey);
}

export function getPositions(db: DatabaseSync, sessionKey: number, driverNumber?: number): Row[] {
  if (driverNumber !== undefined) {
    return all(
      db,
      `SELECT * FROM position WHERE session_key = ? AND driver_number = ? ORDER BY ts`,
      sessionKey,
      driverNumber,
    );
  }
  return all(db, `SELECT * FROM position WHERE session_key = ? ORDER BY ts`, sessionKey);
}

export function getPits(db: DatabaseSync, sessionKey: number): Row[] {
  return all(db, `SELECT * FROM pit WHERE session_key = ? ORDER BY ts`, sessionKey);
}

/** 单圈遥测：取该车手第 lapNumber 圈开始到下一圈开始之间的遥测。 */
export function getLapTelemetry(
  db: DatabaseSync,
  sessionKey: number,
  driverNumber: number,
  lapNumber: number,
): Row[] {
  const laps = all(
    db,
    `SELECT ts FROM laps WHERE session_key = ? AND driver_number = ? ORDER BY lap_number`,
    sessionKey,
    driverNumber,
  );
  const lap = laps[lapNumber - 1];
  if (!lap) return [];
  const next = laps[lapNumber];
  const start = lap.ts as number;
  const end = next ? (next.ts as number) : start + 3 * 60_000;
  return all(
    db,
    `SELECT * FROM car_data WHERE session_key = ? AND driver_number = ? AND ts >= ? AND ts < ? ORDER BY ts`,
    sessionKey,
    driverNumber,
    start,
    end,
  );
}

export function getLapLocation(
  db: DatabaseSync,
  sessionKey: number,
  driverNumber: number,
  lapNumber: number,
): Row[] {
  const laps = all(
    db,
    `SELECT ts FROM laps WHERE session_key = ? AND driver_number = ? ORDER BY lap_number`,
    sessionKey,
    driverNumber,
  );
  const lap = laps[lapNumber - 1];
  if (!lap) return [];
  const next = laps[lapNumber];
  const start = lap.ts as number;
  const end = next ? (next.ts as number) : start + 3 * 60_000;
  return all(
    db,
    `SELECT ts, x, y, z FROM location WHERE session_key = ? AND driver_number = ? AND ts >= ? AND ts < ? ORDER BY ts`,
    sessionKey,
    driverNumber,
    start,
    end,
  );
}

export function getDriverTelemetry(db: DatabaseSync, sessionKey: number, driverNumber: number, limit = 20000): Row[] {
  return all(
    db,
    `SELECT * FROM car_data WHERE session_key = ? AND driver_number = ? ORDER BY ts LIMIT ?`,
    sessionKey,
    driverNumber,
    limit,
  );
}

export interface ReplayRow {
  ts: number;
  driver_number: number | null;
  [k: string]: number | string | null;
}

/** 供回放引擎按时间顺序流式读取某类事件的原始行。 */
export function replayCursor(
  db: DatabaseSync,
  sessionKey: number,
  type: string,
  sinceTs?: number | null,
): NodeJS.Iterator<ReplayRow> {
  const since = sinceTs == null ? '' : ' AND ts >= ?';
  const sqlByType: Record<string, string> = {
    telemetry: `SELECT ts, driver_number, speed, throttle, brake, rpm, gear, drs FROM car_data WHERE session_key = ?${since} ORDER BY ts`,
    location: `SELECT ts, driver_number, x, y, z FROM location WHERE session_key = ?${since} ORDER BY ts`,
    lap: `SELECT ts, driver_number, lap_number, lap_duration, sector1, sector2, sector3 FROM laps WHERE session_key = ?${since} ORDER BY ts`,
    position: `SELECT ts, driver_number, position FROM position WHERE session_key = ?${since} ORDER BY ts`,
    pit: `SELECT ts, driver_number, lap_number, duration FROM pit WHERE session_key = ?${since} ORDER BY ts`,
    weather: `SELECT ts, air_temperature, track_temperature, humidity, wind, rainfall FROM weather WHERE session_key = ?${since} ORDER BY ts`,
    race_control: `SELECT ts, category, flag, message, driver_number, lap_number FROM race_control WHERE session_key = ?${since} ORDER BY ts`,
  };
  const sql = sqlByType[type];
  if (!sql) throw new Error(`Unknown replay type: ${type}`);
  const params = sinceTs == null ? [sessionKey] : [sessionKey, sinceTs];
  return db.prepare(sql).iterate(...params) as unknown as NodeJS.Iterator<ReplayRow>;
}
