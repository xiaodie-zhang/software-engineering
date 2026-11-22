import type { ReactNode } from 'react';

export type View = 'live' | 'subscriptions' | 'history' | 'developers';

const NAV: { key: View; icon: string; label: string }[] = [
  { key: 'live', icon: '●', label: '实时看板' },
  { key: 'subscriptions', icon: '◉', label: '订阅管理' },
  { key: 'history', icon: '▤', label: '历史查询' },
  { key: 'developers', icon: '{}', label: '开发者' },
];

export function Layout(props: {
  user: { username: string } | null;
  view: View;
  onNav: (v: View) => void;
  onLogout: () => void;
  children: ReactNode;
}) {
  return (
    <div className="shell">
      <div className="topbar">
        <span className="brand">
          F1 <span className="red">LIVE</span> DATA
        </span>
        <span className="sep">·</span>
        <span className="muted" style={{ fontSize: 13 }}>
          实时数据平台
        </span>
        <div className="status">
          <span className="user">{props.user?.username}</span>
          <button className="logout" onClick={props.onLogout}>
            退出
          </button>
        </div>
      </div>
      <nav className="rail">
        <div className="rail-label">导航</div>
        {NAV.map((n) => (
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
      <main className="main">{props.children}</main>
    </div>
  );
}
