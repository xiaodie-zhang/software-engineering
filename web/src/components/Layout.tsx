import type { ReactNode } from 'react';
import { useI18n } from '../i18n';
import type { MessageKey } from '../i18n/messages';
import type { Role } from '../types';
import { Brand } from './Brand';
import { LangSwitch } from './LangSwitch';
import { ThemeSwitch } from './ThemeSwitch';

export type View = 'live' | 'subscriptions' | 'history' | 'developers' | 'profile';

interface NavItem {
  key: View;
  icon: string;
  labelKey: MessageKey;
  developerOnly?: boolean;
}

const NAV: NavItem[] = [
  { key: 'live', icon: '●', labelKey: 'nav.live' },
  { key: 'subscriptions', icon: '◉', labelKey: 'nav.subscriptions' },
  { key: 'history', icon: '▤', labelKey: 'nav.history' },
  { key: 'developers', icon: '{}', labelKey: 'nav.developers', developerOnly: true },
  { key: 'profile', icon: '◍', labelKey: 'nav.profile' },
];

export function Layout(props: {
  user: { username: string; role: Role } | null;
  view: View;
  onNav: (v: View) => void;
  onLogout: () => void;
  onLogin?: () => void;
  children: ReactNode;
}) {
  const { t } = useI18n();
  const role = props.user?.role ?? 'fan';
  const items = props.user
    ? NAV.filter((n) => !n.developerOnly || role === 'developer')
    : NAV.filter((n) => n.key === 'history');

  return (
    <div className={`shell${props.user ? '' : ' guest'}`}>
      <div className="topbar">
        <span className="brand">
          <Brand />
        </span>
        <span className="sep">·</span>
        <span className="muted" style={{ fontSize: 13 }}>
          {t('app.tagline')}
        </span>
        <div className="status">
          <ThemeSwitch />
          <LangSwitch />
          {props.user ? (
            <>
              <span className={`badge ${role === 'developer' ? 'purple' : 'cyan'}`}>
                {t(role === 'developer' ? 'role.developer' : 'role.fan')}
              </span>
              <span className="user">{props.user.username}</span>
              <button className="logout" onClick={props.onLogout}>
                {t('common.logout')}
              </button>
            </>
          ) : (
            <>
              <span className="badge">{t('common.guest')}</span>
              <button className="logout" onClick={props.onLogin}>
                {t('common.loginRegister')}
              </button>
            </>
          )}
        </div>
      </div>
      {props.user && (
        <nav className="rail">
          <div className="rail-label">{t('nav.label')}</div>
          {items.map((n) => (
            <button
              key={n.key}
              className={`nav ${props.view === n.key ? 'active' : ''}`}
              onClick={() => props.onNav(n.key)}
            >
              <span className="nav-ico">{n.icon}</span>
              {t(n.labelKey)}
            </button>
          ))}
          <div className="spacer" />
          <div className="rail-foot">
            {t('common.railSource')}
            <br />
            {t('common.railHistory')}
          </div>
        </nav>
      )}
      <main className="main">
        {!props.user && (
          <div className="guest-banner">
            <span>{t('common.guestBanner')}</span>
            <button className="btn sm" onClick={props.onLogin}>
              {t('common.loginRegister')}
            </button>
          </div>
        )}
        {props.children}
      </main>
    </div>
  );
}
