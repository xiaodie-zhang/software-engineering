import { useCallback, useEffect, useState } from 'react';
import { api, auth } from './api';
import { Layout, type View } from './components/Layout';
import { useI18n } from './i18n';
import type { Role } from './types';
import { Login } from './views/Login';
import { Live } from './views/Live';
import { Subscriptions } from './views/Subscriptions';
import { History } from './views/History';
import { Developers } from './views/Developers';
import { Profile } from './views/Profile';

export interface User {
  id: string;
  username: string;
  display_name: string | null;
  email: string | null;
  role: Role;
}

export default function App() {
  const { t } = useI18n();
  const [token, setToken] = useState<string | null>(auth.token);
  const [user, setUser] = useState<User | null>(null);
  const [view, setView] = useState<View>('live');
  const [showAuth, setShowAuth] = useState(false);

  const refreshUser = useCallback(() => {
    api<{ user: User }>('/auth/me')
      .then((r) => setUser(r.user))
      .catch(() => {
        auth.token = null;
        setToken(null);
      });
  }, []);

  useEffect(() => {
    if (!token) {
      setUser(null);
      return;
    }
    refreshUser();
  }, [token, refreshUser]);

  const logout = () => {
    auth.token = null;
    setToken(null);
  };

  if (token && !user) {
    return (
      <div className="auth-wrap">
        <span className="hint-note">{t('common.loading')}</span>
      </div>
    );
  }

  if (!token) {
    if (showAuth) {
      return (
        <Login
          onLogin={(t, u) => {
            auth.token = t;
            setToken(t);
            setUser(u);
            setShowAuth(false);
            setView('history');
          }}
          onGuest={() => setShowAuth(false)}
        />
      );
    }
    return (
      <Layout
        user={null}
        view="history"
        onNav={() => {}}
        onLogout={() => {}}
        onLogin={() => setShowAuth(true)}
      >
        <History />
      </Layout>
    );
  }

  // 到这里 token 与 user 都必然存在（上面两个分支已返回）
  if (!user) return null;

  return (
    <Layout user={user} view={view} onNav={setView} onLogout={logout}>
      {view === 'live' && <Live />}
      {view === 'subscriptions' && <Subscriptions />}
      {view === 'history' && <History />}
      {view === 'developers' && user.role === 'developer' && <Developers />}
      {view === 'profile' && <Profile user={user} refreshUser={refreshUser} onLogout={logout} />}
    </Layout>
  );
}
