import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, KeyRound, Menu, Moon, Sun } from 'lucide-react';
import { AdminPage } from './components/AdminPage';
import { AdminLoginPage } from './components/AdminLoginPage';
import { ApiKeysPage } from './components/ApiKeysPage';
import { DashboardPage } from './components/DashboardPage';
import { LandingPage } from './components/LandingPage';
import { LoginPage } from './components/LoginPage';
import { Brand } from './components/Brand';
import {
  BillingPage,
  ProjectsPage,
  RateLimitPage,
  SpendPage,
  UsagePage,
} from './components/SecondaryPages';
import {
  CreateKeyModal,
  DeleteKeyModal,
  ImportProjectsModal,
  KeyDetailModal,
  QuickstartModal,
  RenameKeyModal,
  RevealKeyModal,
  SearchModal,
} from './components/Modals';
import { Sidebar } from './components/Sidebar';
import { initialKeys, initialProjects } from './data';
import { createApiKey, deleteApiKey, fetchApiKeys, fetchMe, logout, renameApiKey } from './lib/proxyApi';
import type { ApiKey, ModalState, PageId, Project } from './types';
import { copyText } from './utils';

const SIGNUP_PATH = '/signup';

function isSignupPath() {
  return window.location.pathname.replace(/\/+$/, '') === SIGNUP_PATH;
}

const PAGE_TITLES: Record<PageId, string> = {
  dashboard: 'Dashboard',
  keys: 'API Keys',
  projects: 'Projects',
  usage: 'Usage',
  'rate-limit': 'Rate Limit',
  spend: 'Spend',
  billing: 'Billing',
  users: 'Users',
};

const ADMIN_HASH = '#/admin';

function loadStored<T>(key: string, fallback: T): T {
  try {
    const stored = window.localStorage.getItem(key);
    if (!stored) return fallback;
    return JSON.parse(stored) as T;
  } catch {
    return fallback;
  }
}

function store(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* Storage can be unavailable in private mode. The app still works in memory. */
  }
}

interface ToastState {
  id: number;
  message: string;
}

export default function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      return window.localStorage.getItem('claude.theme') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });
  const [page, setPage] = useState<PageId>('dashboard');
  const [authView, setAuthView] = useState<'landing' | 'login'>(() => (isSignupPath() ? 'login' : 'landing'));
  const [isAdmin, setIsAdmin] = useState(() => window.location.hash === ADMIN_HASH);
  const [isAdminRoute, setIsAdminRoute] = useState(() => window.location.hash === ADMIN_HASH);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [keys, setKeys] = useState<ApiKey[]>(() => loadStored('claude.keys', initialKeys));
  const [projects, setProjects] = useState<Project[]>(() => loadStored('claude.projects', initialProjects));
  const [groupBy, setGroupBy] = useState<'key' | 'project'>('key');
  const [filterProject, setFilterProject] = useState('all');
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [modal, setModal] = useState<ModalState>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimer = useRef<number | null>(null);

  const projectMap = useMemo(() => new Map(projects.map((project) => [project.id, project])), [projects]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      window.localStorage.setItem('claude.theme', theme);
    } catch {
      /* Ignore storage errors. */
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#111214' : '#ffffff');
  }, [theme]);

  useEffect(() => {
    store('claude.keys', keys);
  }, [keys]);

  useEffect(() => {
    let active = true;
    fetchMe()
      .then((user) => {
        if (active) setCurrentUser(user);
      })
      .catch(() => {
        if (active) setCurrentUser(null);
      })
      .finally(() => {
        if (active) setAuthChecked(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    fetchApiKeys()
      .then((list) => {
        if (active) setKeys(list);
      })
      .catch(() => {
        /* Keep the cached list when the proxy server is not running. */
      });
    return () => {
      active = false;
    };
  }, [currentUser]);

  useEffect(() => {
    store('claude.projects', projects);
  }, [projects]);

  useEffect(() => {
    if (!currentUser) {
      document.title = 'DIL · Claude API gateway';
      return;
    }
    document.title = isAdmin ? 'API Limits · DIL' : `${PAGE_TITLES[page]} · DIL`;
  }, [page, isAdmin, currentUser]);

  useEffect(() => {
    const onHashChange = () => {
      const admin = window.location.hash === ADMIN_HASH;
      setIsAdmin(admin);
      setIsAdminRoute(admin);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setAuthView(isSignupPath() ? 'login' : 'landing');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (currentUser && isSignupPath()) {
      window.history.replaceState({}, '', '/');
    }
  }, [currentUser]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === '/') {
        event.preventDefault();
        setModal({ type: 'search' });
      }
      if (event.key === 'Escape') {
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, []);

  const showToast = useCallback((message: string) => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    setToast({ id: Date.now(), message });
    toastTimer.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  const closeModal = useCallback(() => setModal(null), []);

  const navigate = useCallback((next: PageId) => {
    setPage(next);
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const copyWithToast = useCallback(
    async (text: string, message = 'API key copied to clipboard') => {
      const ok = await copyText(text);
      showToast(ok ? message : 'Could not copy. Select the text and copy it manually.');
    },
    [showToast],
  );

  const handleCopyKey = useCallback(
    (apiKey: ApiKey) => {
      void copyWithToast(apiKey.secret, `“${apiKey.name}” copied to clipboard`);
    },
    [copyWithToast],
  );

  const handleCreate = useCallback(
    async (name: string, projectId: string, adminKeyId?: string) => {
      try {
        const newKey = await createApiKey(name, projectId, adminKeyId);
        setKeys((current) => [...current, newKey]);
        setFilterProject((current) => (current === 'all' ? 'all' : projectId));
        setModal({ type: 'reveal', keyId: newKey.id });
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'Could not create the key.');
      }
    },
    [showToast],
  );

  const handleRename = useCallback(
    async (keyId: string, name: string) => {
      try {
        const updated = await renameApiKey(keyId, name);
        setKeys((current) => current.map((key) => (key.id === keyId ? { ...key, name: updated.name } : key)));
        setModal(null);
        showToast('Key renamed');
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'Could not rename the key.');
      }
    },
    [showToast],
  );

  const handleDelete = useCallback(
    async (keyId: string) => {
      try {
        await deleteApiKey(keyId);
        setKeys((current) => current.filter((key) => key.id !== keyId));
        setModal(null);
        showToast('API key deleted');
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'Could not delete the key.');
      }
    },
    [showToast],
  );

  const handleImport = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      setProjects((current) =>
        current.map((project) => (ids.includes(project.id) ? { ...project, imported: true } : project)),
      );
      setModal(null);
      showToast(`${ids.length} ${ids.length === 1 ? 'project' : 'projects'} imported`);
    },
    [showToast],
  );

  const handleImportProject = useCallback(
    (id: string) => {
      setProjects((current) =>
        current.map((project) => (project.id === id ? { ...project, imported: true } : project)),
      );
      showToast('Project imported');
    },
    [showToast],
  );

  const handleViewProjectKeys = useCallback(
    (projectId: string) => {
      setFilterProject(projectId);
      navigate('keys');
    },
    [navigate],
  );

  const handleSearchPage = useCallback(
    (next: PageId) => {
      setModal(null);
      navigate(next);
    },
    [navigate],
  );

  const handleSearchKey = useCallback(
    (keyId: string) => {
      setPage('keys');
      setFilterProject('all');
      window.scrollTo({ top: 0, behavior: 'auto' });
      setModal({ type: 'detail', keyId, view: 'usage' });
    },
    [],
  );

  const selectedKey = modal && 'keyId' in modal ? keys.find((key) => key.id === modal.keyId) : undefined;

  const handleLogin = useCallback((user: any) => {
    if (isSignupPath()) window.history.replaceState({}, '', '/');
    setCurrentUser(user);
  }, []);

  const openLogin = useCallback(() => {
    window.history.pushState({}, '', SIGNUP_PATH);
    setAuthView('login');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const backToHome = useCallback(() => {
    window.history.pushState({}, '', '/');
    setAuthView('landing');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleLogout = useCallback(async () => {
    try {
      await logout();
    } catch {
      /* Ignore. */
    }
    if (isSignupPath()) window.history.replaceState({}, '', '/');
    setCurrentUser(null);
    setAuthView('landing');
    window.location.hash = '';
    setIsAdmin(false);
  }, []);

  const exitAdmin = useCallback(() => {
    window.location.hash = '';
    setIsAdmin(false);
  }, []);

  if (!authChecked) {
    return <div className="loading-shell">Loading…</div>;
  }

  if (!currentUser) {
    if (isAdminRoute) {
      return (
        <AdminLoginPage
          onLogin={handleLogin}
          onBack={() => {
            window.location.hash = '';
            setIsAdminRoute(false);
            setIsAdmin(false);
          }}
        />
      );
    }
    if (authView === 'login') {
      return <LoginPage onBack={backToHome} />;
    }
    return <LandingPage onLogin={openLogin} />;
  }

  if (isAdminRoute && currentUser?.role !== 'admin') {
    return (
      <AdminLoginPage
        onLogin={handleLogin}
        onBack={() => {
          window.location.hash = '';
          setIsAdminRoute(false);
          setIsAdmin(false);
        }}
      />
    );
  }

  if (isAdmin && currentUser?.role === 'admin') {
    return <AdminPage onExit={exitAdmin} currentUser={currentUser} onToast={showToast} />;
  }

  return (
    <div className="app">
      <Sidebar
        page={page}
        onNavigate={navigate}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((value) => !value)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        theme={theme}
        onToggleTheme={() => setTheme((value) => (value === 'dark' ? 'light' : 'dark'))}
        onOpenSearch={() => setModal({ type: 'search' })}
        onNotify={() => showToast("You're all caught up. No new notifications.")}
        userName={currentUser?.name}
        userEmail={currentUser?.email}
        onLogout={handleLogout}
        onOpenAdmin={currentUser?.role === 'admin' ? () => { window.location.hash = ADMIN_HASH; } : undefined}
      />

      <div className="main-shell">
        <header className="mobile-topbar">
          <button
            type="button"
            className="icon-plain"
            onClick={() => {
              setCollapsed(false);
              setMobileOpen(true);
            }}
            aria-label="Open navigation"
          >
            <Menu size={22} />
          </button>
          <Brand />
          <div className="mobile-topbar-actions">
            <button
              type="button"
              className="icon-plain"
              onClick={() => setTheme((value) => (value === 'dark' ? 'light' : 'dark'))}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            >
              {theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}
            </button>
            <button
              type="button"
              className="icon-plain"
              onClick={() => navigate('keys')}
              aria-label="Go to API keys"
            >
              <KeyRound size={19} />
            </button>
          </div>
        </header>

        <main className="main">
          {page === 'dashboard' && (
            <DashboardPage
              keys={keys}
              projects={projects}
              onNavigate={navigate}
              onCreate={() => setModal({ type: 'create' })}
              onQuickstart={() => setModal({ type: 'quickstart' })}
              onCopyText={(text, message) => {
                void copyWithToast(text, message);
              }}
            />
          )}
          {page === 'keys' && (
            <ApiKeysPage
              keys={keys}
              projects={projects}
              groupBy={groupBy}
              onGroupByChange={setGroupBy}
              filterProject={filterProject}
              onFilterChange={setFilterProject}
              onCopy={handleCopyKey}
              onOpenDetail={(keyId, view) => setModal({ type: 'detail', keyId, view })}
              onRename={(keyId) => setModal({ type: 'rename', keyId })}
              onDelete={(keyId) => setModal({ type: 'delete', keyId })}
              onCreate={() => setModal({ type: 'create' })}
              onQuickstart={() => setModal({ type: 'quickstart' })}
              onImport={() => setModal({ type: 'import' })}
              onLearnMore={() => navigate('projects')}
              onOpenBilling={() => navigate('billing')}
            />
          )}
          {page === 'projects' && (
            <ProjectsPage
              projects={projects}
              keys={keys}
              onOpenImport={() => setModal({ type: 'import' })}
              onImportProject={handleImportProject}
              onViewKeys={handleViewProjectKeys}
            />
          )}
          {page === 'usage' && <UsagePage keys={keys} projects={projects} />}
          {page === 'rate-limit' && <RateLimitPage keys={keys} projects={projects} />}
          {page === 'spend' && (
            <SpendPage
              keys={keys}
              projects={projects}
              onManageBilling={() => navigate('billing')}
            />
          )}
          {page === 'billing' && (
            <BillingPage
              projects={projects}
              userEmail={currentUser?.email}
              onToast={showToast}
            />
          )}
        </main>
      </div>

      {modal?.type === 'create' && (
        <CreateKeyModal
          projects={projects}
          defaultProjectId={filterProject === 'all' ? undefined : filterProject}
          onClose={closeModal}
          onCreate={handleCreate}
        />
      )}

      {modal?.type === 'reveal' && selectedKey && (
        <RevealKeyModal
          apiKey={selectedKey}
          project={projectMap.get(selectedKey.projectId)}
          onCopy={handleCopyKey}
          onClose={closeModal}
        />
      )}

      {modal?.type === 'rename' && selectedKey && (
        <RenameKeyModal apiKey={selectedKey} onClose={closeModal} onRename={handleRename} />
      )}

      {modal?.type === 'delete' && selectedKey && (
        <DeleteKeyModal
          apiKey={selectedKey}
          project={projectMap.get(selectedKey.projectId)}
          onClose={closeModal}
          onDelete={handleDelete}
        />
      )}

      {modal?.type === 'import' && (
        <ImportProjectsModal projects={projects} onClose={closeModal} onImport={handleImport} />
      )}

      {modal?.type === 'quickstart' && (
        <QuickstartModal
          onClose={closeModal}
          onCopyText={(text, message) => {
            void copyWithToast(text, message);
          }}
        />
      )}

      {modal?.type === 'detail' && selectedKey && (
        <KeyDetailModal
          apiKey={selectedKey}
          project={projectMap.get(selectedKey.projectId)}
          view={modal.view}
          onViewChange={(view) => setModal({ type: 'detail', keyId: selectedKey.id, view })}
          onClose={closeModal}
          onCopy={handleCopyKey}
        />
      )}

      {modal?.type === 'search' && (
        <SearchModal
          keys={keys}
          projects={projects}
          onClose={closeModal}
          onSelectPage={handleSearchPage}
          onSelectKey={handleSearchKey}
        />
      )}

      {toast && (
        <div className="toast" role="status" aria-live="polite" key={toast.id}>
          <CheckCircle2 size={18} strokeWidth={2} />
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
