import { config } from '../src/config.js';
import { db } from '../src/db/database.js';
import { OpenF1Client } from '../src/ingestion/fetcher.js';
import { RateLimiter } from '../src/ingestion/rateLimiter.js';
import { Persister, type DriverRow, type MeetingRow, type SessionRow } from '../src/ingestion/persister.js';
import {
  normalizeCarData,
  normalizeLap,
  normalizeLocation,
  normalizePit,
  normalizePosition,
  normalizeRaceControl,
  normalizeWeather,
  type CarDataRow,
  type LapRow,
  type LocationRow,
  type PitRow,
  type PositionRow,
  type RaceControlRow,
  type WeatherRow,
} from '../src/ingestion/normalizer.js';
import type { RaceEvent } from '../src/domain/types.js';

interface Args {
  session?: number;
  meeting?: number;
  year?: number;
  country?: string;
  type: string;
  drivers: number | 'all';
  noTelemetry: boolean;
}

function parseArgs(argv: string[]): Args {
  const a: Args = { type: 'Race', drivers: 4, noTelemetry: false };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    const v = argv[i + 1];
    switch (k) {
      case '--session': a.session = Number(v); i++; break;
      case '--meeting': a.meeting = Number(v); i++; break;
      case '--year': a.year = Number(v); i++; break;
      case '--country': a.country = v; i++; break;
      case '--type': a.type = v; i++; break;
      case '--drivers': a.drivers = v === 'all' ? 'all' : Number(v); i++; break;
      case '--no-telemetry': a.noTelemetry = true; break;
    }
  }
  return a;
}

interface SessionMeta extends SessionRow {}
interface MeetingMeta extends MeetingRow {}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const client = new OpenF1Client(
    config.openf1Base,
    config.openf1UserAgent,
    new RateLimiter(config.openf1MinIntervalMs, config.openf1RatePerMinute),
    config.cacheDir,
  );
  const persister = new Persister(db);

  run(args, client, persister)
    .then((stats) => {
      console.log('\n✅ Seed 完成：', stats);
    })
    .catch((err) => {
      console.error('\n❌ Seed 失败：', err);
      process.exit(1);
    });
}

async function run(args: Args, client: OpenF1Client, persister: Persister) {
  const sessions = await resolveSessions(client, args);
  if (sessions.length === 0) {
    console.error('未找到符合条件的比赛 session。可用参数示例：--year 2024 --country Monaco --type Race');
    process.exit(1);
  }
  console.log(`将回填 ${sessions.length} 个 session：`);
  sessions.forEach((s) => console.log(`  session_key=${s.session_key} ${s.session_name} (${s.session_type}, ${s.country_name})`));

  const stats: Record<string, number> = {};
  for (const s of sessions) {
    await seedSession(s, args, client, persister, stats);
  }
  return stats;
}

async function resolveSessions(client: OpenF1Client, args: Args): Promise<SessionMeta[]> {
  if (args.session !== undefined) {
    return client.get<SessionMeta>('sessions', { session_key: args.session });
  }
  if (args.meeting !== undefined) {
    const all = await client.get<SessionMeta>('sessions', { meeting_key: args.meeting });
    return all.filter((s) => s.session_type === args.type);
  }
  return client.get<SessionMeta>('sessions', {
    year: args.year,
    country_name: args.country,
    session_type: args.type,
  });
}

async function seedSession(
  s: SessionMeta,
  args: Args,
  client: OpenF1Client,
  persister: Persister,
  stats: Record<string, number>,
) {
  console.log(`\n=== session ${s.session_key} (${s.country_name} ${s.session_name}) ===`);

  // 幂等：先清空该 session 的旧事件数据，再重新写入（避免重复）
  persister.clearSession(s.session_key);

  // 元数据
  const meetings = await client.get<MeetingMeta>('meetings', { meeting_key: s.meeting_key });
  for (const m of meetings) persister.upsertMeeting(m);
  persister.upsertSession(s);

  const driverRows = await client.get<DriverRow>('drivers', { meeting_key: s.meeting_key });
  const drivers = dedupDrivers(driverRows);
  for (const d of drivers) persister.upsertDriver(d);
  console.log(`  车手 ${drivers.length} 名`);

  const telemetryDrivers = args.drivers === 'all' ? drivers : drivers.slice(0, args.drivers);

  // 圈速 / 排名 / 进站 / 天气 / 赛事控制 —— 按 session 一次性拉取
  await persistFrom(client, persister, 'laps', { session_key: s.session_key }, normalizeLap, stats);
  await persistFrom(client, persister, 'position', { session_key: s.session_key }, normalizePosition, stats);
  await persistFrom(client, persister, 'pit', { session_key: s.session_key }, normalizePit, stats);
  await persistFrom(client, persister, 'weather', { session_key: s.session_key }, normalizeWeather, stats);
  await persistFrom(client, persister, 'race_control', { session_key: s.session_key }, normalizeRaceControl, stats);

  if (!args.noTelemetry) {
    // 遥测 + 位置 —— 逐车手拉取（数据量大）
    for (const d of telemetryDrivers) {
      await persistFrom(
        client, persister, 'car_data',
        { session_key: s.session_key, driver_number: d.driver_number },
        normalizeCarData, stats,
      );
      await persistFrom(
        client, persister, 'location',
        { session_key: s.session_key, driver_number: d.driver_number },
        normalizeLocation, stats,
      );
    }
  }
}

function dedupDrivers(rows: DriverRow[]): DriverRow[] {
  const seen = new Set<number>();
  const out: DriverRow[] = [];
  for (const r of rows) {
    if (seen.has(r.driver_number)) continue;
    seen.add(r.driver_number);
    out.push(r);
  }
  return out;
}

async function persistFrom<T>(
  client: OpenF1Client,
  persister: Persister,
  endpoint: string,
  params: Record<string, string | number | undefined>,
  normalize: (row: T) => RaceEvent,
  stats: Record<string, number>,
) {
  const rows = await client.get<T>(endpoint, params);
  const events: RaceEvent[] = [];
  let skipped = 0;
  for (const row of rows) {
    try {
      events.push(normalize(row));
    } catch {
      skipped++;
    }
  }
  const n = persister.insertEvents(events);
  stats[endpoint] = (stats[endpoint] ?? 0) + n;
  const detail = params.driver_number ? ` (driver ${params.driver_number})` : '';
  console.log(`  ${endpoint}${detail}: ${n} 行${skipped ? ` (跳过 ${skipped})` : ''}`);
}

main();
