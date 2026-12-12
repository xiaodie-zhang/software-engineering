import { useEffect, useState } from 'react';
import { api } from '../api';
import { useI18n } from '../i18n';
import type { MessageKey } from '../i18n/messages';

interface KeyRow { id: string; label: string | null; created_at: number; }

const ENDPOINTS: [string, MessageKey][] = [
  ['POST /api/auth/register', 'developers.epRegister'],
  ['POST /api/auth/login', 'developers.epLogin'],
  ['GET /api/keys / POST /api/keys', 'developers.epKeys'],
  ['GET /api/subscriptions / POST / PUT / DELETE', 'developers.epSubs'],
  ['GET /api/sessions', 'developers.epSessions'],
  ['GET /api/sessions/:key/laps', 'developers.epLaps'],
  ['GET /api/sessions/:key/telemetry', 'developers.epTelemetry'],
  ['GET /api/sessions/:key/weather', 'developers.epWeather'],
  ['GET /api/sessions/:key/race-control', 'developers.epRaceControl'],
  ['POST /api/replay/start · /stop', 'developers.epReplay'],
  ['WS /ws?apiKey=…', 'developers.epWs'],
];

export function Developers() {
  const { t } = useI18n();
  const [keys, setKeys] = useState<KeyRow[]>([]);
  const [label, setLabel] = useState('');
  const [freshKey, setFreshKey] = useState<string | null>(null);
  const [error, setError] = useState('');

  function load() {
    api<{ keys: KeyRow[] }>('/keys').then((r) => setKeys(r.keys)).catch((e) => setError(e.message));
  }
  useEffect(load, []);

  async function create() {
    setError('');
    try {
      const r = await api<{ id: string; key: string }>('/keys', { method: 'POST', body: JSON.stringify({ label: label || undefined }) });
      setFreshKey(r.key);
      setLabel('');
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('developers.createFailed'));
    }
  }
  async function remove(id: string) {
    await api(`/keys/${id}`, { method: 'DELETE' });
    load();
  }

  const sampleKey = freshKey ?? 'f1_xxxxxxxxxxxxxxxx';

  return (
    <>
      <header>
        <h1>{t('developers.title')}</h1>
        <p className="sub">{t('developers.subtitle')}</p>
      </header>

      {freshKey && (
        <div className="panel" style={{ marginBottom: 16, borderColor: 'rgba(0,200,83,0.5)' }}>
          <div className="panel-head"><span className="dot live" style={{ background: '#00c853' }} />{t('developers.freshKeyTitle')}</div>
          <div className="panel-body">
            <pre className="code" style={{ color: '#00c853' }}>{freshKey}</pre>
            <span className="hint-note">{t('developers.freshKeyHint')}</span>
          </div>
        </div>
      )}

      <div className="grid cols-2" style={{ alignItems: 'start', marginBottom: 16 }}>
        <div className="panel">
          <div className="panel-head">{t('developers.keyManagement')}</div>
          <div className="panel-body">
            <div className="row" style={{ alignItems: 'flex-end', marginBottom: 16 }}>
              <div className="field" style={{ flex: 1, marginBottom: 0 }}>
                <label>{t('developers.label')}</label>
                <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder={t('developers.labelPlaceholder')} />
              </div>
              <button className="btn primary" onClick={create}>{t('developers.generate')}</button>
            </div>
            {error && <div className="error" style={{ marginBottom: 12 }}>{error}</div>}
            {keys.length === 0 ? (
              <span className="hint-note">{t('developers.noKeys')}</span>
            ) : (
              <table className="data">
                <thead><tr><th>{t('developers.colLabel')}</th><th>{t('developers.colCreated')}</th><th></th></tr></thead>
                <tbody>
                  {keys.map((k) => (
                    <tr key={k.id}>
                      <td>{k.label || <span className="muted">{t('developers.unnamed')}</span>}</td>
                      <td className="mono muted">{new Date(k.created_at).toLocaleString()}</td>
                      <td><button className="btn sm danger" onClick={() => remove(k.id)}>{t('developers.delete')}</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className="panel">
          <div className="panel-head">{t('developers.examples')}</div>
          <div className="panel-body">
            <div className="field">
              <label>{t('developers.curlLabel')}</label>
              <pre className="code">{`curl -H "Authorization: Bearer ${sampleKey}" \\
  http://localhost:4000/api/sessions`}</pre>
            </div>
            <div className="field">
              <label>{t('developers.wsLabel')}</label>
              <pre className="code">{`const ws = new WebSocket(
  'ws://localhost:4000/ws?apiKey=${sampleKey}'
);
ws.onopen = () => ws.send(JSON.stringify({
  action: 'subscribe',
  filter: { eventTypes: ['telemetry'], driverNumber: 44 }
}));
ws.onmessage = (e) => console.log(JSON.parse(e.data));`}</pre>
            </div>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-head">{t('developers.apiRef')}</div>
        <div className="panel-body" style={{ padding: 0 }}>
          <table className="data">
            <thead><tr><th>{t('developers.endpoint')}</th><th>{t('developers.description')}</th></tr></thead>
            <tbody>
              {ENDPOINTS.map(([ep, descKey]) => (
                <tr key={ep}><td className="mono" style={{ fontSize: 12.5 }}>{ep}</td><td className="muted">{t(descKey)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
