import type { ReactNode } from 'react';
import { ROLE_LABEL, type Role } from '../types';

export type View = 'live' | 'subscriptions' | 'history' | 'developers' | 'profile';

interface NavItem {
  key: View;
  icon: string;
  label: string;
  developerOnly?: boolean;
}

const NAV: NavItem[] = [
  { key: 'live', icon: '●', label: '实时看板' },
  { key: 'subscriptions', icon: '◉', label: '订阅管理' },
  { key: 'history', icon: '▤', label: '历史查询' },
  { key: 'developers', icon: '{}', label: '开发者', developerOnly: true },
  { key: 'profile', icon: '◍', label: '个人中心' },
];

export function Layout(props: {
  user: { username: string; role: Role } | null;
  view: View;
  onNav: (v: View) => void;
  onLogout: () => void;
  onLogin?: () => void;
  children: ReactNode;
}) {
  const role = props.user?.role ?? 'fan';
  const items = props.user
    ? NAV.filter((n) => !n.developerOnly || role === 'developer')
    : NAV.filter((n) => n.key === 'history');

  return (
    <div className={`shell${props.user ? '' : ' guest'}`}>
      <div className="topbar">
        <span className="brand">
          F1 <span className="red">LIVE</span> DATA
        </span>
        <span className="sep">·</span>
        <span className="muted" style={{ fontSize: 13 }}>
          实时数据平台
        </span>
        <div className="status">
          {props.user ? (
            <>
              <span className={`badge ${role === 'developer' ? 'purple' : 'cyan'}`}>{ROLE_LABEL[role]}</span>
              <span className="user">{props.user.username}</span>
              <button className="logout" onClick={props.onLogout}>
                退出
              </button>
            </>
          ) : (
            <>
              <span className="badge">游客</span>
              <button className="logout" onClick={props.onLogin}>
                登录 / 注册
              </button>
            </>
          )}
        </div>
      </div>
      {props.user && (
        <nav className="rail">
          <div className="rail-label">导航</div>
          {items.map((n) => (
            <button
              key={n.key}
              className={`nav ${props.view === n.key ? 'active' : ''}`}
              onClick={() => props.onNav(n.key)}
            >
              <span className="nav-ico">{n.icon}</span>
              {n.label}
            </button>
          ))}
          <div className="spacer" />
          <div className="rail-foot">
            数据源 OpenF1
            <br />
            历史数据 2023 起
          </div>
        </nav>
      )}
      <main className="main">
        {!props.user && (
          <div className="guest-banner">
            <span>游客模式 · 正在浏览历史数据；登录后可观看实时回放、创建订阅。</span>
            <button className="btn sm" onClick={props.onLogin}>
              登录 / 注册
            </button>
          </div>
        )}
        {props.children}
      </main>
    </div>
  );
}
