import { useEffect, useState } from 'react';
import { api, auth } from './api';
import { Layout, type View } from './components/Layout';
import { Login } from './views/Login';
import { Live } from './views/Live';
import { Subscriptions } from './views/Subscriptions';
import { History } from './views/History';
import { Developers } from './views/Developers';

interface User {
  id: string;
  username: string;
}

export default function App() {
  const [token, setToken] = useState<string | null>(auth.token);
  const [user, setUser] = useState<User | null>(null);
  const [view, setView] = useState<View>('live');

  useEffect(() => {
    if (!token) {
      setUser(null);
      return;
    }
    api<{ user: User }>('/auth/me')
      .then((r) => setUser(r.user))
      .catch(() => {
        auth.token = null;
        setToken(null);
      });
  }, [token]);

  if (!token || !user) {
    return <Login onLogin={(t, u) => { auth.token = t; setToken(t); setUser(u); }} />;
  }

  return (
    <Layout
      user={user}
      view={view}
      onNav={setView}
      onLogout={() => {
        auth.token = null;
        setToken(null);
      }}
    >
      {view === 'live' && <Live />}
      {view === 'subscriptions' && <Subscriptions />}
      {view === 'history' && <History />}
      {view === 'developers' && <Developers />}
    </Layout>
  );
}
