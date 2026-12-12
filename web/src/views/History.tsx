import { useEffect, useMemo, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../api';
import { FlagIcon } from '../components/FlagIcon';
import { LapTrackMap } from '../components/LapTrackMap';
import { useI18n } from '../i18n';
import type { TrackPoint } from '../trackMap';
import type { Driver, Lap, Session } from '../types';
import { seriesColor } from '../viz';

interface WeatherRow { ts: number; air_temperature: number; track_temperature: number; humidity: number; wind_speed: number; rainfall: number; }
interface RaceEventRow { ts: number; category: string; flag: string; message: string; driver_number: number | null; lap_number: number | null; }

function TooltipBox({ active, payload, label, unit }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: number; unit?: string }) {
  const { t } = useI18n();
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div style={{ background: '#151920', border: '1px solid #333b48', borderRadius: 6, padding: '8px 11px', fontSize: 12.5 }}>
      <div className="mono" style={{ color: '#9aa1ac', marginBottom: 4 }}>{t('history.lapTooltip', { n: label ?? '' })}</div>
      {payload.map((p) => (
        <div key={p.name} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span style={{ width: 8, height: 8, borderRadius: 2, background: p.color }} />
          <span className="muted">{p.name}</span>
          <span className="mono">{Math.round(p.value * 1000) / 1000}{unit ?? ''}</span>
        </div>
      ))}
    </div>
  );
}

export function History() {
  const { t } = useI18n();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [sessionKey, setSessionKey] = useState<number | null>(null);
  const [laps, setLaps] = useState<Lap[]>([]);
  const [shownDrivers, setShownDrivers] = useState<number[]>([]);
  const [weather, setWeather] = useState<WeatherRow[]>([]);
  const [events, setEvents] = useState<RaceEventRow[]>([]);
  const [telemetry, setTelemetry] = useState<{ i: number; speed: number }[]>([]);
  const [lapDriver, setLapDriver] = useState<number | null>(null);
  const [lapNumber, setLapNumber] = useState(1);
  const [track, setTrack] = useState<TrackPoint[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api<{ sessions: Session[] }>('/sessions').then((r) => {
      setSessions(r.sessions);
      if (r.sessions.length) setSessionKey(r.sessions[0].session_key);
    }).catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    if (!sessionKey) return;
    api<{ session: Session; drivers: Driver[] }>(`/sessions/${sessionKey}`)
      .then((r) => {
        setDrivers(r.drivers);
        setShownDrivers(r.drivers.slice(0, 4).map((d) => d.driver_number));
        setLapDriver(r.drivers[0]?.driver_number ?? null);
      })
      .catch((e) => setError(e.message));
    api<{ laps: Lap[] }>(`/sessions/${sessionKey}/laps`).then((r) => setLaps(r.laps)).catch(() => {});
    api<{ weather: WeatherRow[] }>(`/sessions/${sessionKey}/weather`).then((r) => setWeather(r.weather)).catch(() => {});
    api<{ events: RaceEventRow[] }>(`/sessions/${sessionKey}/race-control`).then((r) => setEvents(r.events)).catch(() => {});
  }, [sessionKey]);

  const maxLap = useMemo(() => {
    if (!lapDriver) return 0;
    return laps.filter((l) => l.driver_number === lapDriver).reduce((m, l) => Math.max(m, l.lap_number), 0);
  }, [laps, lapDriver]);

  const lapCompareData = useMemo(() => {
    const byDriver = new Map<number, Map<number, number>>();
    for (const l of laps) {
      if (!shownDrivers.includes(l.driver_number)) continue;
      if (l.lap_duration == null) continue;
      if (!byDriver.has(l.driver_number)) byDriver.set(l.driver_number, new Map());
      byDriver.get(l.driver_number)!.set(l.lap_number, l.lap_duration);
    }
    const maxN = Math.max(0, ...Array.from(byDriver.values()).flatMap((m) => Array.from(m.keys())));
    const rows: Record<string, number>[] = [];
    for (let n = 1; n <= maxN; n++) {
      const row: Record<string, number> = { lap: n };
      for (const dn of shownDrivers) {
        const v = byDriver.get(dn)?.get(n);
        if (v != null) row[`d${dn}`] = v;
      }
      rows.push(row);
    }
    return rows;
  }, [laps, shownDrivers]);

  const weatherData = useMemo(
    () => weather.map((w) => ({ t: w.ts, track: w.track_temperature, air: w.air_temperature })),
    [weather],
  );

  useEffect(() => {
    if (!sessionKey || !lapDriver) return;
    api<{ telemetry: { speed: number }[] }>(`/sessions/${sessionKey}/telemetry?driver_number=${lapDriver}&lap_number=${lapNumber}`)
      .then((r) => setTelemetry(r.telemetry.map((t, i) => ({ i, speed: t.speed }))))
      .catch(() => {});
  }, [sessionKey, lapDriver, lapNumber]);

  useEffect(() => {
    if (!sessionKey || !lapDriver) return;
    api<{ location: { x: number; y: number }[] }>(
      `/sessions/${sessionKey}/location?driver_number=${lapDriver}&lap_number=${lapNumber}`,
    )
      .then((r) => setTrack(r.location.map((p) => ({ x: p.x, y: p.y }))))
      .catch(() => setTrack([]));
  }, [sessionKey, lapDriver, lapNumber]);

  const driverName = (dn: number) => drivers.find((d) => d.driver_number === dn)?.name_acronym ?? `#${dn}`;
  const trackTitle = lapDriver != null
    ? t('history.trackMapTitle', { driver: driverName(lapDriver), lap: lapNumber })
    : t('history.trackMapTitleNoDriver', { lap: lapNumber });

  return (
    <>
      <header>
        <h1>{t('history.title')}</h1>
        <p className="sub">{t('history.subtitle')}</p>
      </header>

      <div className="field" style={{ maxWidth: 360, marginBottom: 18 }}>
        <label>{t('history.session')}</label>
        <select value={sessionKey ?? ''} onChange={(e) => setSessionKey(Number(e.target.value))}>
          {sessions.map((s) => (
            <option key={s.session_key} value={s.session_key}>
              {t('common.sessionOption', { country: s.country_name, session: s.session_name, key: s.session_key })}
            </option>
          ))}
        </select>
      </div>

      {error && <div className="error" style={{ marginBottom: 12 }}>{error}</div>}

      <div className="panel" style={{ marginBottom: 16 }}>
        <div className="panel-head">{t('history.lapCompare')}</div>
        <div className="panel-body">
          <div className="chip-row" style={{ marginBottom: 12 }}>
            {drivers.map((d) => (
              <button
                key={d.driver_number}
                className={`chip ${shownDrivers.includes(d.driver_number) ? 'on' : ''}`}
                onClick={() => setShownDrivers((prev) => (prev.includes(d.driver_number) ? prev.filter((x) => x !== d.driver_number) : [...prev, d.driver_number].slice(0, 6)))}
              >
                {d.name_acronym}
              </button>
            ))}
          </div>
          <div style={{ height: 280 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={lapCompareData} margin={{ top: 8, right: 12, bottom: 0, left: -10 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" />
                <XAxis dataKey="lap" tick={{ fill: '#5f6773', fontSize: 11 }} axisLine={false} tickLine={false} label={{ value: t('history.lapAxis'), fill: '#5f6773', fontSize: 11, position: 'insideBottomRight', dy: 10 }} />
                <YAxis tick={{ fill: '#5f6773', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip content={<TooltipBox unit="s" />} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                {shownDrivers.map((dn, i) => (
                  <Line key={dn} type="monotone" dataKey={`d${dn}`} name={driverName(dn)} stroke={seriesColor(i)} dot={false} strokeWidth={1.6} connectNulls />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="grid cols-2" style={{ marginBottom: 16 }}>
        <div className="panel">
          <div className="panel-head">{t('history.singleLap')}</div>
          <div className="panel-body">
            <div className="row" style={{ marginBottom: 10 }}>
              <select value={lapDriver ?? ''} onChange={(e) => setLapDriver(Number(e.target.value))} style={{ background: '#0e1116', border: '1px solid #232933', color: '#e8eaee', padding: '7px 10px', borderRadius: 4 }}>
                {drivers.map((d) => <option key={d.driver_number} value={d.driver_number}>#{d.driver_number} {d.name_acronym}</option>)}
              </select>
              <select value={lapNumber} onChange={(e) => setLapNumber(Number(e.target.value))} style={{ background: '#0e1116', border: '1px solid #232933', color: '#e8eaee', padding: '7px 10px', borderRadius: 4 }}>
                {Array.from({ length: maxLap }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{t('history.lapOption', { n })}</option>)}
              </select>
            </div>
            <div style={{ height: 220 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={telemetry} margin={{ top: 8, right: 10, bottom: 0, left: -10 }}>
                  <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" />
                  <XAxis dataKey="i" tick={false} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#5f6773', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Line type="monotone" dataKey="speed" name="Speed" stroke="#ff2e1f" dot={false} strokeWidth={1.6} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        <div className="panel">
          <div className="panel-head">{t('history.weather')}</div>
          <div className="panel-body">
            <div style={{ height: 250 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={weatherData} margin={{ top: 8, right: 12, bottom: 0, left: -10 }}>
                  <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" />
                  <XAxis dataKey="t" tick={false} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#5f6773', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line type="monotone" dataKey="track" name={t('history.trackTemp')} stroke="#d95926" dot={false} strokeWidth={1.6} />
                  <Line type="monotone" dataKey="air" name={t('history.airTemp')} stroke="#3987e5" dot={false} strokeWidth={1.6} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>

      <div style={{ marginBottom: 16 }}>
        <LapTrackMap points={track} title={trackTitle} />
      </div>

      <div className="panel">
        <div className="panel-head">{t('history.events')}</div>
        <div className="panel-body" style={{ padding: '8px 16px' }}>
          {events.length === 0 ? <span className="hint-note">{t('history.noEvents')}</span> : (
            <div className="feed" style={{ maxHeight: 320 }}>
              {events.map((e, i) => (
                <div className="item" key={i}>
                  <span className="t">{new Date(e.ts).toISOString().slice(11, 19)}</span>
                  <span className="msg">
                    <FlagIcon flag={e.flag} category={e.category} />
                    {e.message}
                    {e.driver_number != null ? t('history.eventDriver', { n: e.driver_number }) : ''}
                    {e.lap_number != null ? t('history.eventLap', { n: e.lap_number }) : ''}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
