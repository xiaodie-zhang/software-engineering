import { useEffect, useState } from 'react';
import { api } from '../api';
import { useI18n } from '../i18n';
import type { MessageKey } from '../i18n/messages';
import { describeFilter } from '../liveSubscriptions';
import type { Driver, EventType, Session, Subscription } from '../types';
import { ALL_EVENT_TYPES } from '../types';

export function Subscriptions() {
  const { t } = useI18n();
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
      setError(err instanceof Error ? err.message : t('subscriptions.saveFailed'));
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
        <h1>{t('subscriptions.title')}</h1>
        <p className="sub">{t('subscriptions.subtitle')}</p>
      </header>

      <div className="grid" style={{ gridTemplateColumns: '1fr 1.4fr', alignItems: 'start' }}>
        <div className="panel">
          <div className="panel-head">{editing ? t('subscriptions.edit') : t('subscriptions.new')}</div>
          <form className="panel-body" onSubmit={submit}>
            <div className="field">
              <label>{t('subscriptions.name')}</label>
              <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder={t('subscriptions.namePlaceholder')} />
            </div>
            <div className="field">
              <label>{t('subscriptions.dataTypes')}</label>
              <div className="chip-row">
                {ALL_EVENT_TYPES.map((type) => (
                  <button
                    type="button"
                    key={type}
                    className={`chip ${types.includes(type) ? 'on' : ''}`}
                    onClick={() => setTypes((prev) => (prev.includes(type) ? prev.filter((x) => x !== type) : [...prev, type]))}
                  >
                    {t(`eventType.${type}` as MessageKey)}
                  </button>
                ))}
              </div>
            </div>
            <div className="field">
              <label>{t('subscriptions.sessionLimit')}</label>
              <select value={sessionKey ?? ''} onChange={(e) => setSessionKey(e.target.value ? Number(e.target.value) : null)}>
                <option value="">{t('subscriptions.any')}</option>
                {sessions.map((s) => <option key={s.session_key} value={s.session_key}>{s.country_name} · {s.session_name}</option>)}
              </select>
            </div>
            <div className="field">
              <label>{t('subscriptions.driverLimit')}</label>
              <select value={driverNumber ?? ''} onChange={(e) => setDriverNumber(e.target.value ? Number(e.target.value) : null)} disabled={!sessionKey}>
                <option value="">{t('subscriptions.any')}</option>
                {drivers.map((d) => <option key={d.driver_number} value={d.driver_number}>#{d.driver_number} {d.name_acronym}</option>)}
              </select>
            </div>
            {error && <div className="error" style={{ marginBottom: 12 }}>{error}</div>}
            <div className="row">
              <button className="btn primary" disabled={types.length === 0}>{editing ? t('subscriptions.save') : t('subscriptions.create')}</button>
              {editing && <button type="button" className="btn ghost" onClick={resetForm}>{t('subscriptions.cancel')}</button>}
            </div>
          </form>
        </div>

        <div className="panel">
          <div className="panel-head">{t('subscriptions.mine')}</div>
          <div className="panel-body" style={{ padding: 0 }}>
            {subs.length === 0 ? (
              <div style={{ padding: 20 }} className="hint-note">{t('subscriptions.empty')}</div>
            ) : (
              <table className="data">
                <thead>
                  <tr><th>{t('subscriptions.colName')}</th><th>{t('subscriptions.colRule')}</th><th>{t('subscriptions.colAction')}</th></tr>
                </thead>
                <tbody>
                  {subs.map((s) => (
                    <tr key={s.id}>
                      <td>{s.label || <span className="muted">{t('subscriptions.unnamed')}</span>}</td>
                      <td className="muted">{describeFilter(s.filter, t)}</td>
                      <td>
                        <button className="btn sm ghost" onClick={() => startEdit(s)}>{t('subscriptions.editAction')}</button>
                        <button className="btn sm danger" onClick={() => remove(s.id)}>{t('subscriptions.deleteAction')}</button>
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
