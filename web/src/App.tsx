import { useCallback, useEffect, useState } from 'react';
import { api, auth } from './api';
import { Layout, type View } from './components/Layout';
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
  const [token, setToken] = useState<string | null>(auth.token);
  const [user, setUser] = useState<User | null>(null);
  const [view, setView] = useState<View>('live');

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

  if (!token || !user) {
    return <Login onLogin={(t, u) => { auth.token = t; setToken(t); setUser(u); }} />;
  }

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
