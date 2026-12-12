import { useState } from 'react';
import { api } from '../api';
import { Brand } from '../components/Brand';
import { LangSwitch } from '../components/LangSwitch';
import { ThemeSwitch } from '../components/ThemeSwitch';
import { useI18n } from '../i18n';
import type { Role } from '../types';

export function Login(props: {
  onLogin: (token: string, user: { id: string; username: string; display_name: string | null; email: string | null; role: Role }) => void;
  onGuest?: () => void;
}) {
  const { t } = useI18n();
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
      const body = mode === 'register' ? { email: username, password, role } : { username, password };
      const r = await api<{ token: string; user: { id: string; username: string; display_name: string | null; email: string | null; role: Role } }>(
        `/auth/${mode}`,
        { method: 'POST', body: JSON.stringify(body) },
      );
      props.onLogin(r.token, r.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('common.requestFailed'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-wrap auth-hero">
      <form className="auth-card" onSubmit={submit}>
        <h1>
          <Brand />
        </h1>
        <p className="sub">{t('login.subtitle')}</p>
        <div className="field">
          <label>{t(mode === 'register' ? 'login.email' : 'login.identifier')}</label>
          <input
            type={mode === 'register' ? 'email' : 'text'}
            autoComplete={mode === 'register' ? 'email' : 'username'}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoFocus
            required
          />
        </div>
        <div className="field">
          <label>{t('login.password')}</label>
          <input
            type="password"
            autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
            minLength={mode === 'register' ? 8 : undefined}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          {mode === 'register' && <span className="hint">{t('login.passwordHint')}</span>}
        </div>
        {mode === 'register' && (
          <div className="field">
            <label>{t('login.accountType')}</label>
            <div className="chip-row">
              {(['fan', 'developer'] as Role[]).map((r) => (
                <button type="button" key={r} className={`chip ${role === r ? 'on' : ''}`} onClick={() => setRole(r)}>
                  {t(r === 'developer' ? 'role.developer' : 'role.fan')}
                </button>
              ))}
            </div>
            <span className="hint">{t(role === 'developer' ? 'login.hintDeveloper' : 'login.hintFan')}</span>
          </div>
        )}
        {error && <div className="error" style={{ marginBottom: 12 }}>{error}</div>}
        <button className="btn primary" style={{ width: '100%', justifyContent: 'center' }} disabled={busy}>
          {t(mode === 'login' ? 'login.login' : 'login.register')}
        </button>
        <div className="auth-switch">
          {t(mode === 'login' ? 'login.noAccount' : 'login.hasAccount')}
          <button type="button" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
            {t(mode === 'login' ? 'login.register' : 'login.login')}
          </button>
        </div>
        {props.onGuest && (
          <div className="auth-switch">
            <button type="button" onClick={props.onGuest}>
              {t('login.guestBrowse')}
            </button>
          </div>
        )}
        <div className="auth-prefs">
          <LangSwitch />
          <ThemeSwitch />
        </div>
      </form>
    </div>
  );
}
