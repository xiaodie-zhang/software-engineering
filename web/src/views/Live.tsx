import { useEffect, useRef, useState } from 'react';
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
import { api, auth } from '../api';
import { LiveClient } from '../ws';
import type { Driver, EventType, RaceEvent, Session } from '../types';
import { ALL_EVENT_TYPES, EVENT_TYPE_LABEL } from '../types';

interface TPoint {
  i: number;
  speed: number;
  throttle: number;
  brake: number;
  rpm: number;
  gear: number;
}

interface ActiveSub {
  id: string;
  eventTypes: EventType[];
  sessionKey?: number;
  driverNumber?: number;
}

interface FeedItem {
  id: number;
  t: string;
  msg: string;
  kind: string;
}

const SPEED_COLOR = '#ff2e1f';
const THROTTLE_COLOR = '#3987e5';
const BRAKE_COLOR = '#d95926';

function fmtClock(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
}

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: { name: string; value: number; color: string }[]; label?: number }) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div style={{ background: '#151920', border: '1px solid #333b48', borderRadius: 6, padding: '8px 11px', fontSize: 12.5 }}>
      {payload.map((p) => (
        <div key={p.name} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span style={{ width: 8, height: 8, borderRadius: 2, background: p.color }} />
          <span className="muted">{p.name}</span>
          <span className="mono">{Math.round(p.value * 10) / 10}</span>
        </div>
      ))}
    </div>
  );
}

export function Live() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [selectedSession, setSelectedSession] = useState<number | null>(null);
  const [selectedDriver, setSelectedDriver] = useState<number | null>(null);
  const [speed, setSpeed] = useState(60);
  const [wsState, setWsState] = useState<'connecting' | 'open' | 'closed'>('connecting');
  const [activeSubs, setActiveSubs] = useState<ActiveSub[]>([]);
  const [replay, setReplay] = useState<{ running: boolean; emitted: number }>({ running: false, emitted: 0 });
  const [weather, setWeather] = useState<Record<string, number | string | null> | null>(null);
  const [positions, setPositions] = useState<Map<number, number>>(new Map());
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [error, setError] = useState('');

  // 订阅面板选择
  const [subTypes, setSubTypes] = useState<EventType[]>(['telemetry']);
  const [subDriver, setSubDriver] = useState<number | null>(null);

  const bufRef = useRef<TPoint[]>([]);
  const seqRef = useRef(0);
  const feedIdRef = useRef(0);
  const clientRef = useRef<LiveClient | null>(null);
  const autoSubKeyRef = useRef('');
  const [, setTick] = useState(0);

  // 拉取 sessions
  useEffect(() => {
    api<{ sessions: Session[] }>('/sessions')
      .then((r) => {
        setSessions(r.sessions);
        if (r.sessions.length > 0) setSelectedSession(r.sessions[0].session_key);
      })
      .catch((e) => setError(e.message));
  }, []);

  // 拉取所选 session 的车手
  useEffect(() => {
    if (!selectedSession) return;
    api<{ session: Session; drivers: Driver[] }>(`/sessions/${selectedSession}`)
      .then((r) => {
        setDrivers(r.drivers);
        setSelectedDriver((cur) => cur ?? r.drivers[0]?.driver_number ?? null);
        setSubDriver((cur) => cur ?? r.drivers[0]?.driver_number ?? null);
      })
      .catch((e) => setError(e.message));
  }, [selectedSession]);

  // 建立 WS 连接
  useEffect(() => {
    const client = new LiveClient(auth.token ?? '');
    clientRef.current = client;
    client.onMessage((m) => handleMessage(m));
    client.connect();
    return () => client.close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 渲染节拍：高频数据写 ref，低频 tick 触发重绘
  useEffect(() => {
    const iv = setInterval(() => setTick((t) => t + 1), 150);
    return () => clearInterval(iv);
  }, []);

  function handleMessage(m: { type: string; [k: string]: unknown }) {
    switch (m.type) {
      case 'open':
        setWsState('open');
        break;
      case 'closed':
        setWsState('closed');
        break;
      case 'subscribed': {
        const id = m.id as string;
        const f = (m.filter ?? {}) as { eventTypes?: EventType[]; sessionKey?: number; driverNumber?: number };
        setActiveSubs((prev) => {
          if (prev.some((s) => s.id === id)) return prev;
          return [...prev, { id, eventTypes: f.eventTypes ?? [], sessionKey: f.sessionKey, driverNumber: f.driverNumber }];
        });
        break;
      }
      case 'unsubscribed':
        setActiveSubs((prev) => prev.filter((s) => s.id !== (m.id as string)));
        break;
      case 'cleared':
        setActiveSubs([]);
        break;
      case 'replay':
        if (m.status === 'started') setReplay({ running: true, emitted: 0 });
        else if (m.status === 'finished') setReplay({ running: false, emitted: (m.emitted as number) ?? 0 });
        else if (m.status === 'stopped') setReplay((prev) => ({ ...prev, running: false }));
        break;
      case 'event':
        onEvent(m.event as RaceEvent);
        break;
    }
  }

  function onEvent(ev: RaceEvent) {
    switch (ev.type) {
      case 'telemetry': {
        const d = ev.data;
        seqRef.current += 1;
        bufRef.current.push({
          i: seqRef.current,
          speed: (d.speed as number) ?? 0,
          throttle: (d.throttle as number) ?? 0,
          brake: (d.brake as number) ?? 0,
          rpm: (d.rpm as number) ?? 0,
          gear: (d.gear as number) ?? 0,
        });
        if (bufRef.current.length > 240) bufRef.current.shift();
        break;
      }
      case 'weather':
        setWeather(ev.data);
        break;
      case 'position':
        setPositions((prev) => {
          const next = new Map(prev);
          next.set(ev.driverNumber as number, (ev.data.position as number) ?? 0);
          return next;
        });
        break;
      case 'race_control': {
        const d = ev.data;
        pushFeed(`红旗/赛事事件：${d.message ?? d.flag}`, 'race_control');
        break;
      }
      case 'lap':
        pushFeed(`车手 #${ev.driverNumber} 完成第 ${ev.data.lapNumber} 圈 · ${ev.data.lapDuration}s`, 'lap');
        break;
      case 'pit':
        pushFeed(`车手 #${ev.driverNumber} 进站 · 用时 ${ev.data.duration}s`, 'pit');
        break;
    }
  }

  function pushFeed(msg: string, kind: string) {
    setFeed((prev) => {
      const next = [{ id: feedIdRef.current++, t: fmtClock(Date.now()), msg, kind }, ...prev];
      return next.slice(0, 40);
    });
  }

  function autoSubscribe() {
    if (!selectedSession || !selectedDriver) return;
    const key = `${selectedSession}:${selectedDriver}`;
    if (autoSubKeyRef.current === key) return;
    autoSubKeyRef.current = key;
    const client = clientRef.current;
    if (!client) return;
    client.subscribe({ eventTypes: ['telemetry'], sessionKey: selectedSession, driverNumber: selectedDriver });
    client.subscribe({ eventTypes: ['weather', 'race_control'], sessionKey: selectedSession });
  }

  useEffect(() => {
    if (wsState === 'open' && selectedSession && selectedDriver != null) autoSubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wsState, selectedSession, selectedDriver]);

  async function startReplay() {
    if (!selectedSession) return;
    try {
      await api('/replay/start', { method: 'POST', body: JSON.stringify({ sessionKey: selectedSession, speed }) });
    } catch (e) {
      setError(e instanceof Error ? e.message : '启动回放失败');
    }
  }
  async function stopReplay() {
    try {
      await api('/replay/stop', { method: 'POST' });
    } catch (e) {
      setError(e instanceof Error ? e.message : '停止回放失败');
    }
  }

  function addSubscription() {
    const client = clientRef.current;
    if (!client || !selectedSession) return;
    client.subscribe({
      eventTypes: subTypes,
      sessionKey: selectedSession,
      ...(subDriver != null ? { driverNumber: subDriver } : {}),
    });
  }

  const data = [...bufRef.current];
  const latest = data[data.length - 1];

  return (
    <>
      <header>
        <h1>实时看板</h1>
        <p className="sub">回放一场已入库的历史比赛，数据像直播一样流入。你只会收到订阅范围内的数据。</p>
      </header>

      <div className="grid" style={{ marginBottom: 16 }}>
        <div className="panel">
          <div className="panel-head"><span className={`dot ${replay.running ? 'live' : ''}`} />回放控制</div>
          <div className="panel-body">
            <div className="row" style={{ alignItems: 'flex-end' }}>
              <div className="field" style={{ flex: 1, marginBottom: 0, minWidth: 220 }}>
                <label>比赛 session</label>
                <select value={selectedSession ?? ''} onChange={(e) => { setSelectedSession(Number(e.target.value)); autoSubKeyRef.current = ''; setSelectedDriver(null); clientRef.current?.clear(); bufRef.current = []; setPositions(new Map()); setFeed([]); setWeather(null); }}>
                  {sessions.map((s) => (
                    <option key={s.session_key} value={s.session_key}>
                      {s.country_name} · {s.session_name}（{s.session_key}）
                    </option>
                  ))}
                </select>
              </div>
              <div className="field" style={{ marginBottom: 0, width: 120 }}>
                <label>回放倍速</label>
                <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
                  {[10, 30, 60, 120, 300].map((s) => <option key={s} value={s}>{s}×</option>)}
                </select>
              </div>
              {replay.running ? (
                <button className="btn danger" onClick={stopReplay}>停止</button>
              ) : (
                <button className="btn primary" onClick={startReplay} disabled={!selectedSession}>开始回放</button>
              )}
              <span className="hint-note">已推送 {replay.emitted} 条事件</span>
            </div>
          </div>
        </div>

        <div className="panel">
          <div className="panel-head"><span className="dot" />订阅（只收你订的数据）</div>
          <div className="panel-body">
            <div className="chip-row" style={{ marginBottom: 12 }}>
              {ALL_EVENT_TYPES.map((t) => (
                <button
                  key={t}
                  className={`chip ${subTypes.includes(t) ? 'on' : ''}`}
                  onClick={() => setSubTypes((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]))}
                >
                  {EVENT_TYPE_LABEL[t]}
                </button>
              ))}
            </div>
            <div className="row" style={{ alignItems: 'flex-end' }}>
              <div className="field" style={{ marginBottom: 0, minWidth: 180 }}>
                <label>限定车手（可选）</label>
                <select value={subDriver ?? ''} onChange={(e) => setSubDriver(e.target.value ? Number(e.target.value) : null)}>
                  <option value="">全部车手</option>
                  {drivers.map((d) => <option key={d.driver_number} value={d.driver_number}>#{d.driver_number} {d.name_acronym}</option>)}
                </select>
              </div>
              <button className="btn" onClick={addSubscription} disabled={subTypes.length === 0 || !selectedSession}>添加订阅</button>
            </div>
            <div className="chip-row" style={{ marginTop: 14 }}>
              {activeSubs.length === 0 && <span className="hint-note">还没有活跃订阅</span>}
              {activeSubs.map((s) => (
                <span key={s.id} className="chip on">
                  {s.eventTypes.map((t) => EVENT_TYPE_LABEL[t]).join('+')}
                  {s.driverNumber != null ? ` · #${s.driverNumber}` : ''}
                  <button onClick={() => clientRef.current?.unsubscribe(s.id)}>×</button>
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {error && <div className="error" style={{ marginBottom: 12 }}>{error}</div>}

      <div className="readout-row" style={{ marginBottom: 16 }}>
        <div className="panel"><div className="panel-body"><div className="readout"><span className="lbl">Speed</span><span className="val">{latest ? Math.round(latest.speed) : '—'}</span><span className="unit">km/h</span></div></div></div>
        <div className="panel"><div className="panel-body"><div className="readout"><span className="lbl">RPM</span><span className="val">{latest ? latest.rpm : '—'}</span><span className="unit">rpm</span></div></div></div>
        <div className="panel"><div className="panel-body"><div className="readout"><span className="lbl">Gear</span><span className="val">{latest ? latest.gear : '—'}</span><span className="unit">n_gear</span></div></div></div>
        <div className="panel"><div className="panel-body"><div className="readout"><span className="lbl">Throttle</span><span className="val">{latest ? latest.throttle : '—'}</span><span className="unit">%</span></div></div></div>
        <div className="panel"><div className="panel-body"><div className="readout"><span className="lbl">Brake</span><span className="val">{latest ? latest.brake : '—'}</span><span className="unit">%</span></div></div></div>
      </div>

      <div className="grid cols-2" style={{ marginBottom: 16 }}>
        <div className="panel">
          <div className="panel-head">速度 Speed（km/h）</div>
          <div className="panel-body" style={{ height: 220 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data} margin={{ top: 8, right: 10, bottom: 0, left: -18 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" />
                <XAxis dataKey="i" tick={false} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#5f6773', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTooltip />} />
                <Line type="monotone" dataKey="speed" name="Speed" stroke={SPEED_COLOR} dot={false} isAnimationActive={false} strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="panel">
          <div className="panel-head">油门 / 刹车（%）</div>
          <div className="panel-body" style={{ height: 220 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data} margin={{ top: 8, right: 10, bottom: 0, left: -18 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" />
                <XAxis dataKey="i" tick={false} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fill: '#5f6773', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip content={<ChartTooltip />} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="throttle" name="Throttle" stroke={THROTTLE_COLOR} dot={false} isAnimationActive={false} strokeWidth={1.5} />
                <Line type="monotone" dataKey="brake" name="Brake" stroke={BRAKE_COLOR} dot={false} isAnimationActive={false} strokeWidth={1.5} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="grid cols-3">
        <div className="panel">
          <div className="panel-head">天气</div>
          <div className="panel-body">
            {weather ? (
              <div>
                <div className="kv"><span className="k">气温</span><span className="v">{weather.airTemperature} °C</span></div>
                <div className="kv"><span className="k">赛道温度</span><span className="v">{weather.trackTemperature} °C</span></div>
                <div className="kv"><span className="k">湿度</span><span className="v">{weather.humidity} %</span></div>
                <div className="kv"><span className="k">风速</span><span className="v">{weather.wind} m/s</span></div>
                <div className="kv"><span className="k">降雨</span><span className="v">{weather.rainfall} mm</span></div>
              </div>
            ) : (
              <span className="hint-note">等待天气数据…</span>
            )}
          </div>
        </div>
        <div className="panel">
          <div className="panel-head">当前排名</div>
          <div className="panel-body">
            {positions.size === 0 ? (
              <span className="hint-note">等待排名数据…</span>
            ) : (
              <table className="data">
                <thead><tr><th>#</th><th className="num">车手</th></tr></thead>
                <tbody>
                  {[...positions.entries()].sort((a, b) => a[1] - b[1]).slice(0, 8).map(([dn, pos]) => (
                    <tr key={dn}><td className="num">{pos}</td><td className="num">#{dn}</td></tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
        <div className="panel">
          <div className="panel-head">事件流</div>
          <div className="panel-body" style={{ padding: '8px 16px' }}>
            {feed.length === 0 ? <span className="hint-note">等待事件…</span> : (
              <div className="feed">
                {feed.map((f) => (
                  <div className="item" key={f.id}>
                    <span className="t">{f.t}</span>
                    <span className="msg">{f.msg}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
