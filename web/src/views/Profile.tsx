import { useState } from 'react';
import { api } from '../api';
import { useI18n } from '../i18n';
import type { User } from '../App';

export function Profile(props: { user: User; refreshUser: () => void; onLogout: () => void }) {
  const { t } = useI18n();
  const [displayName, setDisplayName] = useState(props.user.display_name ?? '');
  const [email, setEmail] = useState(props.user.email ?? '');
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setInfoMsg('');
    try {
      await api('/auth/me', { method: 'PUT', body: JSON.stringify({ display_name: displayName || null, email: email || null }) });
      setInfoMsg(t('profile.updated'));
      props.refreshUser();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('profile.saveFailed'));
    } finally {
      setBusy(false);
    }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setInfoMsg('');
    try {
      await api('/auth/me/password', { method: 'PUT', body: JSON.stringify({ old_password: oldPassword, new_password: newPassword }) });
      setInfoMsg(t('profile.passwordChanged'));
      setOldPassword('');
      setNewPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('profile.changeFailed'));
    } finally {
      setBusy(false);
    }
  }

  async function deleteAccount() {
    const sure = window.confirm(t('profile.deleteConfirm'));
    if (!sure) return;
    setBusy(true);
    setError('');
    try {
      await api('/auth/me', { method: 'DELETE' });
      props.onLogout();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('profile.deleteFailed'));
      setBusy(false);
    }
  }

  return (
    <>
      <header>
        <h1>{t('profile.title')}</h1>
        <p className="sub">{t('profile.subtitle')}</p>
      </header>

      {infoMsg && <div className="badge green" style={{ marginBottom: 14, fontSize: 13 }}>{infoMsg}</div>}
      {error && <div className="error" style={{ marginBottom: 14 }}>{error}</div>}

      <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', alignItems: 'start' }}>
        <div className="panel">
          <div className="panel-head">{t('profile.accountInfo')}</div>
          <div className="panel-body">
            <div className="kv"><span className="k">{t('profile.username')}</span><span className="v">{props.user.username}</span></div>
            <div className="kv"><span className="k">{t('profile.accountType')}</span><span className="v">{t(props.user.role === 'developer' ? 'role.developer' : 'role.fan')}</span></div>
            <div className="kv"><span className="k">{t('profile.nickname')}</span><span className="v">{props.user.display_name || '—'}</span></div>
            <div className="kv"><span className="k">{t('profile.email')}</span><span className="v">{props.user.email || '—'}</span></div>
          </div>
        </div>

        <div className="panel">
          <div className="panel-head">{t('profile.editProfile')}</div>
          <form className="panel-body" onSubmit={saveProfile}>
            <div className="field">
              <label>{t('profile.nickname')}</label>
              <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder={t('profile.nicknamePlaceholder')} />
            </div>
            <div className="field">
              <label>{t('profile.email')}</label>
              <input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
              <span className="hint">{t('profile.emailHint')}</span>
            </div>
            <button className="btn primary" disabled={busy}>{t('profile.saveProfile')}</button>
          </form>
        </div>

        <div className="panel">
          <div className="panel-head">{t('profile.changePassword')}</div>
          <form className="panel-body" onSubmit={changePassword}>
            <div className="field">
              <label>{t('profile.oldPassword')}</label>
              <input type="password" value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} required />
            </div>
            <div className="field">
              <label>{t('profile.newPassword')}</label>
              <input
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                minLength={8}
              />
              <span className="hint">{t('profile.passwordHint')}</span>
            </div>
            <button className="btn" disabled={busy}>{t('profile.changePasswordButton')}</button>
          </form>
        </div>

        <div className="panel" style={{ borderColor: 'rgba(225,6,0,0.4)' }}>
          <div className="panel-head"><span className="dot live" />{t('profile.danger')}</div>
          <div className="panel-body">
            <p className="muted" style={{ fontSize: 13.5 }}>{t('profile.deleteWarning')}</p>
            <button className="btn danger" onClick={deleteAccount} disabled={busy}>{t('profile.deleteAccount')}</button>
          </div>
        </div>
      </div>
    </>
  );
}
