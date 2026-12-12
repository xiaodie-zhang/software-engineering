import type { DatabaseSync } from 'node:sqlite';
import { EventBus } from '../bus/eventBus.js';
import { replayCursor, type ReplayRow } from '../db/queries.js';
import { ALL_EVENT_TYPES, type EventType, type RaceEvent } from '../domain/types.js';

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve();
    const t = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(t);
      resolve();
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function rowToEvent(type: EventType, row: ReplayRow, sessionKey: number, meetingKey: number): RaceEvent {
  const ts = row.ts as number;
  switch (type) {
    case 'telemetry':
      return {
        type, sessionKey, meetingKey,
        driverNumber: row.driver_number as number,
        timestamp: ts,
        data: { speed: row.speed, throttle: row.throttle, brake: row.brake, rpm: row.rpm, gear: row.gear, drs: row.drs },
      };
    case 'location':
      return {
        type, sessionKey, meetingKey,
        driverNumber: row.driver_number as number,
        timestamp: ts,
        data: { x: row.x, y: row.y, z: row.z },
      };
    case 'lap':
      return {
        type, sessionKey, meetingKey,
        driverNumber: row.driver_number as number,
        timestamp: ts,
        data: { lapNumber: row.lap_number, lapDuration: row.lap_duration, sector1: row.sector1, sector2: row.sector2, sector3: row.sector3 },
      };
    case 'position':
      return {
        type, sessionKey, meetingKey,
        driverNumber: row.driver_number as number,
        timestamp: ts,
        data: { position: row.position },
      };
    case 'pit':
      return {
        type, sessionKey, meetingKey,
        driverNumber: row.driver_number as number,
        timestamp: ts,
        data: { lapNumber: row.lap_number, duration: row.duration },
      };
    case 'weather':
      return {
        type, sessionKey, meetingKey,
        driverNumber: null,
        timestamp: ts,
        data: { airTemperature: row.air_temperature, trackTemperature: row.track_temperature, humidity: row.humidity, wind: row.wind, rainfall: row.rainfall },
      };
    case 'race_control':
      return {
        type, sessionKey, meetingKey,
        driverNumber: (row.driver_number as number | null) ?? null,
        timestamp: ts,
        data: { category: row.category, flag: row.flag, message: row.message, lapNumber: row.lap_number },
      };
  }
}

interface Cursor {
  type: EventType;
  iter: Iterator<ReplayRow>;
  current: ReplayRow | null;
}

export interface ReplayOptions {
  speed?: number;
  eventTypes?: EventType[];
  maxDelayMs?: number;
  /** 比赛时间超过该间隔（毫秒）的空隙直接跳过，不按倍速等待（演示时跳过赛前空闲期） */
  skipGapMs?: number;
}

/**
 * 回放引擎：把已入库的历史比赛按原始时间节奏（可加速）重放进事件总线，
 * 使「正在进行的比赛」这一抽象在无直播时同样成立（G1 的演示路径）。
 */
export class ReplayEngine {
  private controller: AbortController | null = null;
  private emitted = 0;
  private sessionKey: number | null = null;
  private speed = 60;
  private runId = 0;

  constructor(
    private readonly bus: EventBus,
    private readonly db: DatabaseSync,
  ) {}

  get status() {
    return {
      running: this.controller !== null,
      sessionKey: this.sessionKey,
      speed: this.speed,
      emitted: this.emitted,
    };
  }

  stop(): void {
    this.controller?.abort();
  }

  /** 比赛/练习正式开始的时刻；找不到标记时返回 null，保持从最早数据回放。 */
  private sessionStartTs(sessionKey: number): number | null {
    const row = this.db
      .prepare(
        "SELECT MIN(ts) AS ts FROM race_control WHERE session_key = ? AND message LIKE '%SESSION STARTED%'",
      )
      .get(sessionKey) as { ts: number | null } | undefined;
    return row?.ts ?? null;
  }

  /** 正式开始时最后一份完整排名快照，用作回放的初始排名。 */
  private lastPositionSnapshot(sessionKey: number, before: number): ReplayRow[] {
    return this.db
      .prepare(
        `SELECT ts, driver_number, position FROM position
         WHERE session_key = ? AND ts = (
           SELECT MAX(ts) FROM position WHERE session_key = ? AND ts < ?
         )
         ORDER BY position`,
      )
      .all(sessionKey, sessionKey, before) as unknown as ReplayRow[];
  }

  async start(sessionKey: number, meetingKey: number, opts: ReplayOptions = {}): Promise<{ emitted: number; aborted: boolean }> {
    this.stop();
    // 每次启动分配一个运行代次，避免旧运行的收尾覆盖新运行的 controller/状态
    const myRun = ++this.runId;
    this.controller = new AbortController();
    const signal = this.controller.signal;
    this.sessionKey = sessionKey;
    this.speed = opts.speed ?? 60;
    this.emitted = 0;
    const types = opts.eventTypes && opts.eventTypes.length > 0 ? opts.eventTypes : ALL_EVENT_TYPES;
    const startTs = this.sessionStartTs(sessionKey);
    if (startTs !== null && types.includes('position')) {
      for (const row of this.lastPositionSnapshot(sessionKey, startTs)) {
        this.bus.publish(rowToEvent('position', row, sessionKey, meetingKey));
      }
    }
    const maxDelayMs = opts.maxDelayMs ?? 5000;
    const skipGapMs = opts.skipGapMs ?? 30_000;

    const cursors: Cursor[] = [];
    for (const type of types) {
      const iter = replayCursor(this.db, sessionKey, type, startTs);
      const first = iter.next();
      cursors.push({ type, iter, current: first.done ? null : first.value });
    }

    let prevTs: number | null = null;
    let emitted = 0;
    while (!signal.aborted) {
      let min: Cursor | null = null;
      for (const c of cursors) {
        if (c.current && (!min || (c.current.ts as number) < (min.current!.ts as number))) min = c;
      }
      if (!min) break;
      const row = min.current;
      if (!row) break;

      const event = rowToEvent(min.type, row, sessionKey, meetingKey);
      if (prevTs !== null) {
        const raceGap = event.timestamp - prevTs;
        // 空隙超过阈值则跳过（赛前/红旗等空闲期），否则按倍速等待
        if (raceGap >= 0 && raceGap < skipGapMs) {
          const delay = Math.min(raceGap / this.speed, maxDelayMs);
          if (delay > 0) await sleep(delay, signal);
        }
      }
      if (signal.aborted) break;

      this.bus.publish(event);
      emitted++;
      if (myRun === this.runId) this.emitted = emitted;
      prevTs = event.timestamp;

      const next = min.iter.next();
      min.current = next.done ? null : next.value;
    }

    const aborted = signal.aborted;
    if (myRun === this.runId) {
      this.controller = null;
      this.sessionKey = null;
    }
    return { emitted, aborted };
  }
}
