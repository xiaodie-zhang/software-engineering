import type { DatabaseSync } from 'node:sqlite';
import type { RaceEvent } from '../domain/types.js';

export interface MeetingRow {
  meeting_key: number;
  meeting_name?: string;
  country_name?: string;
  date_start?: string;
  date_end?: string;
  year?: number;
}
export interface SessionRow {
  session_key: number;
  meeting_key: number;
  session_type?: string;
  session_name?: string;
  date_start?: string;
  date_end?: string;
  country_name?: string;
  circuit_short_name?: string;
  year?: number;
}
export interface DriverRow {
  driver_number: number;
  meeting_key: number;
  full_name?: string;
  name_acronym?: string;
  team_name?: string;
  team_colour?: string;
}

/**
 * 把归一化事件批量写入 SQLite。支持用 :memory: 实例做测试。
 */
export class Persister {
  constructor(private readonly db: DatabaseSync) {}

  upsertMeeting(m: MeetingRow): void {
    this.db
      .prepare(
        `INSERT INTO meetings (meeting_key, meeting_name, country_name, date_start, date_end, year)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(meeting_key) DO UPDATE SET
           meeting_name=excluded.meeting_name, country_name=excluded.country_name,
           date_start=excluded.date_start, date_end=excluded.date_end, year=excluded.year`,
      )
      .run(m.meeting_key, m.meeting_name ?? null, m.country_name ?? null, m.date_start ?? null, m.date_end ?? null, m.year ?? null);
  }

  upsertSession(s: SessionRow): void {
    this.db
      .prepare(
        `INSERT INTO sessions (session_key, meeting_key, session_type, session_name, date_start, date_end, country_name, circuit_short_name, year)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(session_key) DO UPDATE SET
           meeting_key=excluded.meeting_key, session_type=excluded.session_type, session_name=excluded.session_name,
           date_start=excluded.date_start, date_end=excluded.date_end, country_name=excluded.country_name,
           circuit_short_name=excluded.circuit_short_name, year=excluded.year`,
      )
      .run(s.session_key, s.meeting_key, s.session_type ?? null, s.session_name ?? null, s.date_start ?? null, s.date_end ?? null, s.country_name ?? null, s.circuit_short_name ?? null, s.year ?? null);
  }

  upsertDriver(d: DriverRow): void {
    this.db
      .prepare(
        `INSERT INTO drivers (driver_number, meeting_key, full_name, name_acronym, team_name, team_colour)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(driver_number, meeting_key) DO UPDATE SET
           full_name=excluded.full_name, name_acronym=excluded.name_acronym,
           team_name=excluded.team_name, team_colour=excluded.team_colour`,
      )
      .run(d.driver_number, d.meeting_key, d.full_name ?? null, d.name_acronym ?? null, d.team_name ?? null, d.team_colour ?? null);
  }

  /** 清空某 session 的全部事件数据（元数据 meetings/sessions/drivers 保留，由 upsert 幂等维护）。 */
  clearSession(sessionKey: number): void {
    const tables = ['car_data', 'location', 'laps', 'position', 'pit', 'weather', 'race_control'];
    this.db.exec('BEGIN');
    try {
      for (const t of tables) {
        this.db.prepare(`DELETE FROM ${t} WHERE session_key = ?`).run(sessionKey);
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  /** 批量写入归一化事件，按类型路由到对应表。 */
  insertEvents(events: RaceEvent[]): number {
    if (events.length === 0) return 0;
    this.db.exec('BEGIN');
    try {
      let n = 0;
      for (const ev of events) {
        this.insertOne(ev);
        n++;
      }
      this.db.exec('COMMIT');
      return n;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  private insertOne(ev: RaceEvent): void {
    switch (ev.type) {
      case 'telemetry': {
        const d = ev.data;
        this.db.prepare(
          'INSERT INTO car_data (session_key, driver_number, ts, speed, throttle, brake, rpm, gear, drs) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        ).run(ev.sessionKey, ev.driverNumber, ev.timestamp, d.speed, d.throttle, d.brake, d.rpm, d.gear, d.drs);
        break;
      }
      case 'location': {
        const d = ev.data;
        this.db.prepare(
          'INSERT INTO location (session_key, driver_number, ts, x, y, z) VALUES (?, ?, ?, ?, ?, ?)',
        ).run(ev.sessionKey, ev.driverNumber, ev.timestamp, d.x, d.y, d.z);
        break;
      }
      case 'lap': {
        const d = ev.data;
        this.db.prepare(
          `INSERT INTO laps (session_key, driver_number, lap_number, ts, lap_duration, sector1, sector2, sector3)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(session_key, driver_number, lap_number) DO NOTHING`,
        ).run(ev.sessionKey, ev.driverNumber, d.lapNumber, ev.timestamp, d.lapDuration, d.sector1, d.sector2, d.sector3);
        break;
      }
      case 'position': {
        const d = ev.data;
        this.db.prepare(
          'INSERT INTO position (session_key, driver_number, ts, position) VALUES (?, ?, ?, ?)',
        ).run(ev.sessionKey, ev.driverNumber, ev.timestamp, d.position);
        break;
      }
      case 'pit': {
        const d = ev.data;
        this.db.prepare(
          'INSERT INTO pit (session_key, driver_number, ts, lap_number, duration) VALUES (?, ?, ?, ?, ?)',
        ).run(ev.sessionKey, ev.driverNumber, ev.timestamp, d.lapNumber, d.duration);
        break;
      }
      case 'weather': {
        const d = ev.data;
        this.db.prepare(
          'INSERT INTO weather (session_key, ts, air_temperature, track_temperature, humidity, wind, rainfall) VALUES (?, ?, ?, ?, ?, ?, ?)',
        ).run(ev.sessionKey, ev.timestamp, d.airTemperature, d.trackTemperature, d.humidity, d.wind, d.rainfall);
        break;
      }
      case 'race_control': {
        const d = ev.data;
        this.db.prepare(
          'INSERT INTO race_control (session_key, ts, category, flag, message, driver_number, lap_number) VALUES (?, ?, ?, ?, ?, ?, ?)',
        ).run(ev.sessionKey, ev.timestamp, d.category, d.flag, d.message, ev.driverNumber, d.lapNumber);
        break;
      }
    }
  }
}
