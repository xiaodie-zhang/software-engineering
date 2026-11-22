import { useEffect, useState } from 'react';
import { api } from '../api';

interface KeyRow { id: string; label: string | null; created_at: number; }

const ENDPOINTS: [string, string][] = [
  ['POST /api/auth/register', '注册（GUI 或第三方账号）'],
  ['POST /api/auth/login', '登录，获取 JWT'],
  ['GET /api/keys / POST /api/keys', '管理 API 访问凭证'],
  ['GET /api/subscriptions / POST / PUT / DELETE', '订阅规则 CRUD'],
  ['GET /api/sessions', '列出比赛 session'],
  ['GET /api/sessions/:key/laps', '圈速与分段（可按车手过滤）'],
  ['GET /api/sessions/:key/telemetry', '单圈/车手遥测'],
  ['GET /api/sessions/:key/weather', '天气时间线'],
  ['GET /api/sessions/:key/race-control', '赛事控制事件'],
  ['POST /api/replay/start · /stop', '回放控制'],
  ['WS /ws?apiKey=…', '实时订阅流'],
];

export function Developers() {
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
      setError(e instanceof Error ? e.message : '创建失败');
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
        <h1>开发者</h1>
        <p className="sub">第三方应用通过 API Key 访问数据、订阅实时流。Key 用 SHA-256 哈希存储，只完整展示一次。</p>
      </header>

      {freshKey && (
        <div className="panel" style={{ marginBottom: 16, borderColor: 'rgba(0,200,83,0.5)' }}>
          <div className="panel-head"><span className="dot live" style={{ background: '#00c853' }} />新 Key（仅此一次显示，请复制保存）</div>
          <div className="panel-body">
            <pre className="code" style={{ color: '#00c853' }}>{freshKey}</pre>
            <span className="hint-note">Key 只以哈希形式入库，无法再次查看。丢失后需重新生成。</span>
          </div>
        </div>
      )}

      <div className="grid cols-2" style={{ alignItems: 'start', marginBottom: 16 }}>
        <div className="panel">
          <div className="panel-head">API Key 管理</div>
          <div className="panel-body">
            <div className="row" style={{ alignItems: 'flex-end', marginBottom: 16 }}>
              <div className="field" style={{ flex: 1, marginBottom: 0 }}>
                <label>标签（可选）</label>
                <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="例如：我的分析脚本" />
              </div>
              <button className="btn primary" onClick={create}>生成 Key</button>
            </div>
            {error && <div className="error" style={{ marginBottom: 12 }}>{error}</div>}
            {keys.length === 0 ? (
              <span className="hint-note">还没有 API Key。</span>
            ) : (
              <table className="data">
                <thead><tr><th>标签</th><th>创建时间</th><th></th></tr></thead>
                <tbody>
                  {keys.map((k) => (
                    <tr key={k.id}>
                      <td>{k.label || <span className="muted">未命名</span>}</td>
                      <td className="mono muted">{new Date(k.created_at).toLocaleString()}</td>
                      <td><button className="btn sm danger" onClick={() => remove(k.id)}>删除</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className="panel">
          <div className="panel-head">REST 与 WebSocket 示例</div>
          <div className="panel-body">
            <div className="field">
              <label>curl · 查询 session 列表</label>
              <pre className="code">{`curl -H "Authorization: Bearer ${sampleKey}" \\
  http://localhost:4000/api/sessions`}</pre>
            </div>
            <div className="field">
              <label>WebSocket · 订阅某车手遥测</label>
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
        <div className="panel-head">API 参考</div>
        <div className="panel-body" style={{ padding: 0 }}>
          <table className="data">
            <thead><tr><th>端点</th><th>说明</th></tr></thead>
            <tbody>
              {ENDPOINTS.map(([ep, desc]) => (
                <tr key={ep}><td className="mono" style={{ fontSize: 12.5 }}>{ep}</td><td className="muted">{desc}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
