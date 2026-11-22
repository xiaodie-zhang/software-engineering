import type { EventType, RaceEvent } from '../domain/types.js';

// OpenF1 原始行类型（字段名与 API 文档一致）。
export interface CarDataRow {
  session_key: number;
  meeting_key: number;
  driver_number: number;
  date: string;
  speed: number;
  throttle: number;
  brake: number;
  rpm: number;
  n_gear: number;
  drs: number;
}
export interface LocationRow {
  session_key: number;
  meeting_key: number;
  driver_number: number;
  date: string;
  x: number;
  y: number;
  z: number;
}
export interface LapRow {
  session_key: number;
  meeting_key: number;
  driver_number: number;
  lap_number: number;
  date_start: string;
  lap_duration: number;
  duration_sector_1: number;
  duration_sector_2: number;
  duration_sector_3: number;
}
export interface PositionRow {
  session_key: number;
  meeting_key: number;
  driver_number: number;
  date: string;
  position: number;
}
export interface PitRow {
  session_key: number;
  meeting_key: number;
  driver_number: number;
  date: string;
  lap_number: number;
  stop_duration?: number;
  pit_duration?: number;
}
export interface WeatherRow {
  session_key: number;
  meeting_key: number;
  date: string;
  air_temperature: number;
  track_temperature: number;
  humidity: number;
  wind_speed: number;
  rainfall: number;
}
export interface RaceControlRow {
  session_key: number;
  meeting_key: number;
  date: string;
  category: string;
  flag: string;
  message: string;
  driver_number: number | null;
  lap_number: number | null;
}

/**
 * 解析 OpenF1 的 ISO 时间（可能带微秒），截断到毫秒。
 */
export function parseOpenF1Date(iso: string): number {
  // 将小数秒规范到至多 3 位，避免 Date.parse 对 6 位微秒处理不一致。
  const normalized = iso.replace(/\.(\d{1,9})\d*/g, (_, frac: string) => '.' + frac.slice(0, 3));
  const ms = Date.parse(normalized);
  if (Number.isNaN(ms)) throw new Error(`Invalid OpenF1 date: ${iso}`);
  return ms;
}

function base(type: EventType, row: {
  session_key: number;
  meeting_key: number;
  driver_number: number | null;
  date: string;
}): RaceEvent {
  return {
    type,
    sessionKey: row.session_key,
    meetingKey: row.meeting_key,
    driverNumber: row.driver_number,
    timestamp: parseOpenF1Date(row.date),
    data: {},
  };
}

export function normalizeCarData(row: CarDataRow): RaceEvent {
  const ev = base('telemetry', row);
  ev.data = {
    speed: row.speed,
    throttle: row.throttle,
    brake: row.brake,
    rpm: row.rpm,
    gear: row.n_gear,
    drs: row.drs,
  };
  return ev;
}

export function normalizeLocation(row: LocationRow): RaceEvent {
  const ev = base('location', row);
  ev.data = { x: row.x, y: row.y, z: row.z };
  return ev;
}

export function normalizeLap(row: LapRow): RaceEvent {
  const ev = base('lap', { ...row, date: row.date_start });
  ev.data = {
    lapNumber: row.lap_number,
    lapDuration: row.lap_duration,
    sector1: row.duration_sector_1,
    sector2: row.duration_sector_2,
    sector3: row.duration_sector_3,
  };
  return ev;
}

export function normalizePosition(row: PositionRow): RaceEvent {
  const ev = base('position', row);
  ev.data = { position: row.position };
  return ev;
}

export function normalizePit(row: PitRow): RaceEvent {
  const ev = base('pit', row);
  ev.data = {
    lapNumber: row.lap_number,
    duration: row.stop_duration ?? row.pit_duration ?? null,
  };
  return ev;
}

export function normalizeWeather(row: WeatherRow): RaceEvent {
  const ev = base('weather', { ...row, driver_number: null });
  ev.data = {
    airTemperature: row.air_temperature,
    trackTemperature: row.track_temperature,
    humidity: row.humidity,
    wind: row.wind_speed,
    rainfall: row.rainfall,
  };
  return ev;
}

export function normalizeRaceControl(row: RaceControlRow): RaceEvent {
  const ev = base('race_control', row);
  ev.data = {
    category: row.category,
    flag: row.flag,
    message: row.message,
    lapNumber: row.lap_number,
  };
  return ev;
}
