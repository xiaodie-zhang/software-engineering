import { useState } from 'react';
import { api } from '../api';
import { ROLE_LABEL, type Role } from '../types';

export function Login(props: {
  onLogin: (token: string, user: { id: string; username: string; display_name: string | null; email: string | null; role: Role }) => void;
  onGuest?: () => void;
}) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('fan');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const body = mode === 'register' ? { username, password, role } : { username, password };
      const r = await api<{ token: string; user: { id: string; username: string; display_name: string | null; email: string | null; role: Role } }>(
        `/auth/${mode}`,
        { method: 'POST', body: JSON.stringify(body) },
      );
      props.onLogin(r.token, r.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : '请求失败');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-wrap">
      <form className="auth-card" onSubmit={submit}>
        <h1>F1 Live Data</h1>
        <p className="sub">赛车实时数据平台 · 登录后订阅你关心的车手与数据类型</p>
        <div className="field">
          <label>用户名</label>
          <input value={username} onChange={(e) => setUsername(e.target.value)} autoFocus required />
        </div>
        <div className="field">
          <label>密码</label>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </div>
        {mode === 'register' && (
          <div className="field">
            <label>账号类型</label>
            <div className="chip-row">
              {(['fan', 'developer'] as Role[]).map((r) => (
                <button type="button" key={r} className={`chip ${role === r ? 'on' : ''}`} onClick={() => setRole(r)}>
                  {ROLE_LABEL[r]}
                </button>
              ))}
            </div>
            <span className="hint">{role === 'developer' ? '开发者可生成 API Key，通过 API / WebSocket 访问数据。' : '普通用户通过 GUI 使用平台。'}</span>
          </div>
        )}
        {error && <div className="error" style={{ marginBottom: 12 }}>{error}</div>}
        <button className="btn primary" style={{ width: '100%', justifyContent: 'center' }} disabled={busy}>
          {mode === 'login' ? '登录' : '注册'}
        </button>
        <div className="auth-switch">
          {mode === 'login' ? '还没有账号？' : '已有账号？'}
          <button type="button" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
            {mode === 'login' ? '注册' : '登录'}
          </button>
        </div>
        {props.onGuest && (
          <div className="auth-switch">
            <button type="button" onClick={props.onGuest}>
              以游客身份浏览
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
