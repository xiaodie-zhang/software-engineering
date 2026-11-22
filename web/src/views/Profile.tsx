import { useState } from 'react';
import { api } from '../api';
import { ROLE_LABEL } from '../types';
import type { User } from '../App';

export function Profile(props: { user: User; refreshUser: () => void; onLogout: () => void }) {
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
      setInfoMsg('资料已更新');
      props.refreshUser();
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存失败');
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
      setInfoMsg('密码已修改');
      setOldPassword('');
      setNewPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : '修改失败');
    } finally {
      setBusy(false);
    }
  }

  async function deleteAccount() {
    const sure = window.confirm('确定要注销账号吗？此操作会删除你的订阅与 API Key，且不可恢复。');
    if (!sure) return;
    setBusy(true);
    setError('');
    try {
      await api('/auth/me', { method: 'DELETE' });
      props.onLogout();
    } catch (err) {
      setError(err instanceof Error ? err.message : '注销失败');
      setBusy(false);
    }
  }

  return (
    <>
      <header>
        <h1>个人中心</h1>
        <p className="sub">管理你的个人资料、密码与账号。</p>
      </header>

      {infoMsg && <div className="badge green" style={{ marginBottom: 14, fontSize: 13 }}>{infoMsg}</div>}
      {error && <div className="error" style={{ marginBottom: 14 }}>{error}</div>}

      <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', alignItems: 'start' }}>
        <div className="panel">
          <div className="panel-head">账号信息</div>
          <div className="panel-body">
            <div className="kv"><span className="k">用户名</span><span className="v">{props.user.username}</span></div>
            <div className="kv"><span className="k">账号类型</span><span className="v">{ROLE_LABEL[props.user.role]}</span></div>
            <div className="kv"><span className="k">昵称</span><span className="v">{props.user.display_name || '—'}</span></div>
            <div className="kv"><span className="k">邮箱</span><span className="v">{props.user.email || '—'}</span></div>
          </div>
        </div>

        <div className="panel">
          <div className="panel-head">编辑资料</div>
          <form className="panel-body" onSubmit={saveProfile}>
            <div className="field">
              <label>昵称</label>
              <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="你的显示名称" />
            </div>
            <div className="field">
              <label>邮箱</label>
              <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
            </div>
            <button className="btn primary" disabled={busy}>保存资料</button>
          </form>
        </div>

        <div className="panel">
          <div className="panel-head">修改密码</div>
          <form className="panel-body" onSubmit={changePassword}>
            <div className="field">
              <label>原密码</label>
              <input type="password" value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} required />
            </div>
            <div className="field">
              <label>新密码</label>
              <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required minLength={4} />
            </div>
            <button className="btn" disabled={busy}>修改密码</button>
          </form>
        </div>

        <div className="panel" style={{ borderColor: 'rgba(225,6,0,0.4)' }}>
          <div className="panel-head"><span className="dot live" />危险操作</div>
          <div className="panel-body">
            <p className="muted" style={{ fontSize: 13.5 }}>注销后你的账号、订阅规则与 API Key 都会被删除，且无法恢复。</p>
            <button className="btn danger" onClick={deleteAccount} disabled={busy}>注销账号</button>
          </div>
        </div>
      </div>
    </>
  );
}
