import { useCallback, useEffect, useState } from 'react';
import type { SessionData, ThemeMode } from './types';
import { getSession, logout } from './lib/api';
import { AdminPage } from './components/AdminPage';
import { AuthPage } from './components/AuthPage';
import { ChatWorkspace } from './components/ChatWorkspace';

function getInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem('luoseek-theme');
    if (saved === 'dark' || saved === 'light') return saved;
    if (window.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark';
  } catch {
    // ignore storage errors
  }
  return 'light';
}

function getRoute(): 'chat' | 'admin' {
  return window.location.pathname.startsWith('/admin') ? 'admin' : 'chat';
}

export default function App() {
  const [session, setSession] = useState<SessionData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [route, setRoute] = useState<'chat' | 'admin'>(getRoute);

  // Sync theme with BOTH upstream DeepSeek CSS (`body[data-ds-dark-theme]`, `body.dark`)
  // and Tailwind CSS (`html.dark`)
  useEffect(() => {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    document.body.classList.toggle('dark', isDark);
    if (isDark) {
      document.body.setAttribute('data-ds-dark-theme', 'dark');
    } else {
      document.body.removeAttribute('data-ds-dark-theme');
    }
    try {
      localStorage.setItem('luoseek-theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  // Allow page scrolling on auth/admin views while chat shell uses upstream full-viewport lock
  useEffect(() => {
    const needsScroll = route === 'admin' || !session?.user || session.setupRequired;
    document.body.classList.toggle('ls-scrollable', needsScroll);
  }, [route, session]);

  useEffect(() => {
    const onPopState = () => setRoute(getRoute());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((next: 'chat' | 'admin') => {
    const targetPath = next === 'admin' ? '/admin' : '/';
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath);
    }
    setRoute(next);
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const data = await getSession();
      setSession(data);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : '无法连接服务，请稍后重试');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSession();
    const onExpired = () => void refreshSession();
    window.addEventListener('session-expired',onExpired);
    return () => window.removeEventListener('session-expired',onExpired);
  }, [refreshSession]);

  useEffect(() => {
    const name = session?.settings?.siteName || 'LuoSeek';
    document.title = session?.setupRequired ? '首次安装' : route === 'admin' ? `${name} - 管理后台` : name;
  }, [session?.settings?.siteName, session?.setupRequired, route]);

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const handleLogout = async () => {
    try {
      await logout();
    } catch {
      // ignore logout error
    }
    navigate('chat');
    await refreshSession();
  };

  if (loading) {
    return (
      <div
        className="ds-theme h-full w-full flex items-center justify-center text-sm"
        style={{
          backgroundColor: 'var(--dsw-alias-bg-base)',
          color: 'var(--dsw-alias-label-tertiary)',
        }}
      >
        正在加载...
      </div>
    );
  }

  if (!session) {
    return (
      <div
        className="ds-theme h-full w-full flex flex-col items-center justify-center gap-3 p-6 text-center"
        style={{ backgroundColor: 'var(--dsw-alias-bg-base)' }}
      >
        <div className="text-sm" style={{ color: 'var(--dsw-alias-state-error-primary)' }}>
          {error || '无法获取会话状态'}
        </div>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            void refreshSession();
          }}
          className="px-4 py-2 rounded-xl border-0 text-white text-sm font-medium cursor-pointer"
          style={{ backgroundColor: 'var(--dsw-alias-brand-primary)' }}
        >
          重试
        </button>
      </div>
    );
  }

  if (session.setupRequired || !session.user) {
    return (
      <AuthPage
        setupRequired={session.setupRequired}
        settings={session.settings}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onAuthenticated={(nextSession, jumpToAdmin) => {
          if (jumpToAdmin) return window.location.replace('/admin');
          setSession(nextSession);
        }}
      />
    );
  }

  if (route === 'admin') {
    return (
      <AdminPage
        user={session.user}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onBackToChat={() => navigate('chat')}
        onConfigSaved={refreshSession}
      />
    );
  }

  return (
    <ChatWorkspace
      user={session.user}
      settings={session.settings}
      theme={theme}
      onToggleTheme={handleToggleTheme}
      onOpenAdmin={() => navigate('admin')}
      onLogout={() => void handleLogout()}
    />
  );
}
