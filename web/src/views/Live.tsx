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
import { useI18n } from '../i18n';
import { localizeServerError } from '../i18n/localizeError';
import { deriveDisplayDriver, describeFilter, displayDriverLabel, isFilterCompatible } from '../liveSubscriptions';
import { LiveClient } from '../ws';
import type { RaceEvent, Session, Subscription, SubscriptionFilter } from '../types';

interface TPoint {
  i: number;
  driverNumber: number | null;
  speed: number;
  throttle: number;
  brake: number;
  rpm: number;
  gear: number;
}

interface ActiveSub {
  wsId: string;
  subscriptionId: string;
  label?: string | null;
  filter: SubscriptionFilter;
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
  const { t } = useI18n();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [selectedSession, setSelectedSession] = useState<number | null>(null);
  const [speed, setSpeed] = useState(60);
  const [subs, setSubs] = useState<Subscription[]>([]);
  const [pendingIds, setPendingIds] = useState<string[]>([]);
  const [activeSubs, setActiveSubs] = useState<ActiveSub[]>([]);
  const [replay, setReplay] = useState<{ running: boolean; emitted: number }>({ running: false, emitted: 0 });
  const [weather, setWeather] = useState<Record<string, number | string | null> | null>(null);
  const [positions, setPositions] = useState<Map<number, number>>(new Map());
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [error, setError] = useState('');

  const bufRef = useRef<TPoint[]>([]);
  const seqRef = useRef(0);
  const feedIdRef = useRef(0);
  const clientRef = useRef<LiveClient | null>(null);
  const subsRef = useRef<Subscription[]>([]);
  const activeSubsRef = useRef<ActiveSub[]>([]);
  const pendingRef = useRef<Set<string>>(new Set());
  const tRef = useRef(t);
  const [, setTick] = useState(0);

  useEffect(() => { subsRef.current = subs; }, [subs]);
  useEffect(() => { activeSubsRef.current = activeSubs; }, [activeSubs]);
  useEffect(() => { tRef.current = t; }, [t]);

  // 拉取 sessions
  useEffect(() => {
    api<{ sessions: Session[] }>('/sessions')
      .then((r) => {
        setSessions(r.sessions);
        if (r.sessions.length > 0) setSelectedSession(r.sessions[0].session_key);
      })
      .catch((e) => setError(e.message));
  }, []);

  // 拉取我在「订阅管理」中创建的订阅
  useEffect(() => {
    api<{ subscriptions: Subscription[] }>('/subscriptions')
      .then((r) => setSubs(r.subscriptions))
      .catch((e) => setError(e.message));
  }, []);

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
      case 'subscribed': {
        const wsId = m.id as string;
        const subscriptionId = m.subscriptionId as string | undefined;
        if (!subscriptionId) break;
        const filter = (m.filter ?? { eventTypes: [] }) as SubscriptionFilter;
        const label = subsRef.current.find((s) => s.id === subscriptionId)?.label ?? null;
        setActiveSubs((prev) =>
          prev.some((s) => s.wsId === wsId) ? prev : [...prev, { wsId, subscriptionId, label, filter }],
        );
        pendingRef.current.delete(subscriptionId);
        setPendingIds((prev) => prev.filter((id) => id !== subscriptionId));
        break;
      }
      case 'unsubscribed': {
        const wsId = m.id as string;
        const sub = activeSubsRef.current.find((s) => s.wsId === wsId);
        setActiveSubs((prev) => prev.filter((s) => s.wsId !== wsId));
        if (sub) {
          pendingRef.current.delete(sub.subscriptionId);
          setPendingIds((prev) => prev.filter((id) => id !== sub.subscriptionId));
        }
        break;
      }
      case 'cleared':
        pendingRef.current.clear();
        setPendingIds([]);
        setActiveSubs([]);
        break;
      case 'error':
        setError(localizeServerError(typeof m.code === 'string' ? m.code : undefined, m.message as string));
        pendingRef.current.clear();
        setPendingIds([]);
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
          driverNumber: ev.driverNumber,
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
        pushFeed(tRef.current('live.feedRaceControl', { msg: String(d.message ?? d.flag ?? '') }), 'race_control');
        break;
      }
      case 'lap':
        pushFeed(
          tRef.current('live.feedLap', {
            n: ev.driverNumber ?? '',
            lap: ev.data.lapNumber ?? '',
            duration: ev.data.lapDuration ?? '',
          }),
          'lap',
        );
        break;
      case 'pit':
        pushFeed(tRef.current('live.feedPit', { n: ev.driverNumber ?? '', duration: ev.data.duration ?? '' }), 'pit');
        break;
    }
  }

  function pushFeed(msg: string, kind: string) {
    setFeed((prev) => {
      const next = [{ id: feedIdRef.current++, t: fmtClock(Date.now()), msg, kind }, ...prev];
      return next.slice(0, 40);
    });
  }

  function deactivate(wsId: string): void {
    const target = activeSubsRef.current.find((s) => s.wsId === wsId);
    if (!target || pendingRef.current.has(target.subscriptionId)) return;
    pendingRef.current.add(target.subscriptionId);
    setPendingIds((prev) => [...prev, target.subscriptionId]);
    clientRef.current?.unsubscribe(wsId);
  }

  function toggleSubscription(sub: Subscription): void {
    if (!selectedSession || pendingRef.current.has(sub.id)) return;
    if (!isFilterCompatible(sub.filter, selectedSession)) return;
    const active = activeSubs.find((s) => s.subscriptionId === sub.id);
    if (active) {
      deactivate(active.wsId);
      return;
    }
    pendingRef.current.add(sub.id);
    setPendingIds((prev) => [...prev, sub.id]);
    clientRef.current?.subscribeById(sub.id);
  }

  async function startReplay() {
    if (!selectedSession) return;
    try {
      await api('/replay/start', { method: 'POST', body: JSON.stringify({ sessionKey: selectedSession, speed }) });
    } catch (e) {
      setError(e instanceof Error ? e.message : t('live.startFailed'));
    }
  }
  async function stopReplay() {
    try {
      await api('/replay/stop', { method: 'POST' });
    } catch (e) {
      setError(e instanceof Error ? e.message : t('live.stopFailed'));
    }
  }

  const displayDriver = deriveDisplayDriver(activeSubs.map((s) => s.filter));
  const driverLabel = displayDriverLabel(activeSubs.map((s) => s.filter), t);
  const data = [...bufRef.current];
  const viewData = displayDriver == null ? data : data.filter((p) => p.driverNumber === displayDriver);
  const latest = viewData[viewData.length - 1];

  return (
    <>
      <header>
        <h1>{t('live.title')}</h1>
        <p className="sub">{t('live.subtitle')}</p>
      </header>

      <div className="grid" style={{ marginBottom: 16 }}>
        <div className="panel">
          <div className="panel-head"><span className={`dot ${replay.running ? 'live' : ''}`} />{t('live.replayControl')}</div>
          <div className="panel-body">
            <div className="row" style={{ alignItems: 'flex-end' }}>
              <div className="field" style={{ flex: 1, marginBottom: 0, minWidth: 220 }}>
                <label>{t('live.session')}</label>
                <select value={selectedSession ?? ''} onChange={(e) => {
                  setSelectedSession(Number(e.target.value));
                  clientRef.current?.clear();
                  bufRef.current = [];
                  seqRef.current = 0;
                  setPositions(new Map());
                  setFeed([]);
                  setWeather(null);
                  pendingRef.current.clear();
                  setPendingIds([]);
                }}>
                  {sessions.map((s) => (
                    <option key={s.session_key} value={s.session_key}>
                      {t('common.sessionOption', { country: s.country_name, session: s.session_name, key: s.session_key })}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field" style={{ marginBottom: 0, width: 120 }}>
                <label>{t('live.speed')}</label>
                <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
                  {[10, 30, 60, 120, 300].map((s) => <option key={s} value={s}>{s}×</option>)}
                </select>
              </div>
              {replay.running ? (
                <button className="btn danger" onClick={stopReplay}>{t('live.stop')}</button>
              ) : (
                <button className="btn primary" onClick={startReplay} disabled={!selectedSession}>{t('live.start')}</button>
              )}
              <span className="hint-note">{t('live.emitted', { n: replay.emitted })}</span>
            </div>
          </div>
        </div>

        <div className="panel">
          <div className="panel-head"><span className="dot" />{t('live.subscriptions')}</div>
          <div className="panel-body">
            {subs.length === 0 ? (
              <div className="hint-note">{t('live.noSubscriptions')}</div>
            ) : (
              <table className="data">
                <thead><tr><th>{t('live.colAction')}</th><th>{t('live.colName')}</th><th>{t('live.colRule')}</th></tr></thead>
                <tbody>
                  {subs.map((s) => {
                    const compatible = isFilterCompatible(s.filter, selectedSession);
                    const active = activeSubs.some((a) => a.subscriptionId === s.id);
                    const pending = pendingIds.includes(s.id);
                    return (
                      <tr key={s.id} style={compatible ? undefined : { opacity: 0.45 }}>
                        <td>
                          <button
                            className="btn sm"
                            disabled={!compatible || !selectedSession || pending}
                            onClick={() => toggleSubscription(s)}
                          >
                            {active ? t('live.deactivate') : t('live.activate')}
                          </button>
                        </td>
                        <td>{s.label || <span className="muted">{t('live.unnamed')}</span>}</td>
                        <td className="muted">
                          {describeFilter(s.filter, t)}
                          {!compatible && (
                            <div className="hint-note">{t('live.sessionMismatch', { n: s.filter.sessionKey ?? '' })}</div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
            <div className="chip-row" style={{ marginTop: 14 }}>
              {activeSubs.length === 0 ? (
                <span className="hint-note">{t('live.noActive')}</span>
              ) : (
                activeSubs.map((a) => (
                  <span key={a.wsId} className="chip on">
                    {a.label || describeFilter(a.filter, t)}
                    <button onClick={() => deactivate(a.wsId)}>×</button>
                  </span>
                ))
              )}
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
          <div className="panel-head">{t('live.speedChart')}{driverLabel ? ` · ${driverLabel}` : ''}</div>
          <div className="panel-body" style={{ height: 220 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={viewData} margin={{ top: 8, right: 10, bottom: 0, left: -18 }}>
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
          <div className="panel-head">{t('live.throttleBrakeChart')}{driverLabel ? ` · ${driverLabel}` : ''}</div>
          <div className="panel-body" style={{ height: 220 }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={viewData} margin={{ top: 8, right: 10, bottom: 0, left: -18 }}>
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
          <div className="panel-head">{t('live.weather')}</div>
          <div className="panel-body">
            {weather ? (
              <div>
                <div className="kv"><span className="k">{t('live.airTemp')}</span><span className="v">{weather.airTemperature} °C</span></div>
                <div className="kv"><span className="k">{t('live.trackTemp')}</span><span className="v">{weather.trackTemperature} °C</span></div>
                <div className="kv"><span className="k">{t('live.humidity')}</span><span className="v">{weather.humidity} %</span></div>
                <div className="kv"><span className="k">{t('live.wind')}</span><span className="v">{weather.wind} m/s</span></div>
                <div className="kv"><span className="k">{t('live.rain')}</span><span className="v">{weather.rainfall} mm</span></div>
              </div>
            ) : (
              <span className="hint-note">{t('live.waitingWeather')}</span>
            )}
          </div>
        </div>
        <div className="panel">
          <div className="panel-head">{t('live.positions')}</div>
          <div className="panel-body">
            {positions.size === 0 ? (
              <span className="hint-note">{t('live.waitingPositions')}</span>
            ) : (
              <table className="data">
                <thead><tr><th>#</th><th className="num">{t('live.driver')}</th></tr></thead>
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
          <div className="panel-head">{t('live.feed')}</div>
          <div className="panel-body" style={{ padding: '8px 16px' }}>
            {feed.length === 0 ? <span className="hint-note">{t('live.waitingEvents')}</span> : (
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
