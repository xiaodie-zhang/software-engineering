import { useEffect, useState } from 'react';
import { api } from '../api';
import type { Driver, EventType, Session, Subscription } from '../types';
import { ALL_EVENT_TYPES, EVENT_TYPE_LABEL } from '../types';

function describeFilter(s: Subscription): string {
  const f = s.filter;
  const types = f.eventTypes.length > 0 ? f.eventTypes.map((t) => EVENT_TYPE_LABEL[t]).join('、') : '全部类型';
  const parts = [types];
  if (f.driverNumber != null) parts.push(`车手 #${f.driverNumber}`);
  if (f.sessionKey != null) parts.push(`session ${f.sessionKey}`);
  return parts.join(' · ');
}

export function Subscriptions() {
  const [subs, setSubs] = useState<Subscription[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<Subscription | null>(null);

  const [label, setLabel] = useState('');
  const [types, setTypes] = useState<EventType[]>(['telemetry']);
  const [sessionKey, setSessionKey] = useState<number | null>(null);
  const [driverNumber, setDriverNumber] = useState<number | null>(null);

  function load() {
    api<{ subscriptions: Subscription[] }>('/subscriptions')
      .then((r) => setSubs(r.subscriptions))
      .catch((e) => setError(e.message));
  }

  useEffect(() => {
    load();
    api<{ sessions: Session[] }>('/sessions').then((r) => setSessions(r.sessions)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!sessionKey) {
      setDrivers([]);
      return;
    }
    api<{ session: Session; drivers: Driver[] }>(`/sessions/${sessionKey}`)
      .then((r) => setDrivers(r.drivers))
      .catch(() => {});
  }, [sessionKey]);

  function resetForm() {
    setEditing(null);
    setLabel('');
    setTypes(['telemetry']);
    setSessionKey(null);
    setDriverNumber(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const body = {
      label: label || undefined,
      filter: {
        eventTypes: types,
        ...(sessionKey != null ? { sessionKey } : {}),
        ...(driverNumber != null ? { driverNumber } : {}),
      },
    };
    try {
      if (editing) {
        await api(`/subscriptions/${editing.id}`, { method: 'PUT', body: JSON.stringify(body) });
      } else {
        await api('/subscriptions', { method: 'POST', body: JSON.stringify(body) });
      }
      resetForm();
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败');
    }
  }

  async function remove(id: string) {
    await api(`/subscriptions/${id}`, { method: 'DELETE' });
    load();
  }

  function startEdit(s: Subscription) {
    setEditing(s);
    setLabel(s.label ?? '');
    setTypes(s.filter.eventTypes);
    setSessionKey(s.filter.sessionKey ?? null);
    setDriverNumber(s.filter.driverNumber ?? null);
  }

  return (
    <>
      <header>
        <h1>订阅管理</h1>
        <p className="sub">创建、修改、取消你的数据订阅规则——按数据类型、比赛、车手缩小到只关心的一小部分。</p>
      </header>

      <div className="grid" style={{ gridTemplateColumns: '1fr 1.4fr', alignItems: 'start' }}>
        <div className="panel">
          <div className="panel-head">{editing ? '编辑订阅' : '新建订阅'}</div>
          <form className="panel-body" onSubmit={submit}>
            <div className="field">
              <label>名称（可选）</label>
              <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="例如：汉密尔顿的遥测" />
            </div>
            <div className="field">
              <label>数据类型</label>
              <div className="chip-row">
                {ALL_EVENT_TYPES.map((t) => (
                  <button
                    type="button"
                    key={t}
                    className={`chip ${types.includes(t) ? 'on' : ''}`}
                    onClick={() => setTypes((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]))}
                  >
                    {EVENT_TYPE_LABEL[t]}
                  </button>
                ))}
              </div>
            </div>
            <div className="field">
              <label>限定比赛 session（可选）</label>
              <select value={sessionKey ?? ''} onChange={(e) => setSessionKey(e.target.value ? Number(e.target.value) : null)}>
                <option value="">不限定</option>
                {sessions.map((s) => <option key={s.session_key} value={s.session_key}>{s.country_name} · {s.session_name}</option>)}
              </select>
            </div>
            <div className="field">
              <label>限定车手（可选）</label>
              <select value={driverNumber ?? ''} onChange={(e) => setDriverNumber(e.target.value ? Number(e.target.value) : null)} disabled={!sessionKey}>
                <option value="">不限定</option>
                {drivers.map((d) => <option key={d.driver_number} value={d.driver_number}>#{d.driver_number} {d.name_acronym}</option>)}
              </select>
            </div>
            {error && <div className="error" style={{ marginBottom: 12 }}>{error}</div>}
            <div className="row">
              <button className="btn primary" disabled={types.length === 0}>{editing ? '保存修改' : '创建订阅'}</button>
              {editing && <button type="button" className="btn ghost" onClick={resetForm}>取消</button>}
            </div>
          </form>
        </div>

        <div className="panel">
          <div className="panel-head">我的订阅</div>
          <div className="panel-body" style={{ padding: 0 }}>
            {subs.length === 0 ? (
              <div style={{ padding: 20 }} className="hint-note">还没有订阅规则，先创建一个。</div>
            ) : (
              <table className="data">
                <thead>
                  <tr><th>名称</th><th>规则</th><th>操作</th></tr>
                </thead>
                <tbody>
                  {subs.map((s) => (
                    <tr key={s.id}>
                      <td>{s.label || <span className="muted">未命名</span>}</td>
                      <td className="muted">{describeFilter(s)}</td>
                      <td>
                        <button className="btn sm ghost" onClick={() => startEdit(s)}>编辑</button>
                        <button className="btn sm danger" onClick={() => remove(s.id)}>删除</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
