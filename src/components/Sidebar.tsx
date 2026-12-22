import {
  BarChart3,
  Bell,
  ChevronLeft,
  CircleDollarSign,
  CreditCard,
  Folder,
  Gauge,
  KeyRound,
  LogOut,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  ShieldCheck,
  Sun,
  X,
  type LucideIcon,
} from 'lucide-react';
import type { PageId } from '../types';
import { Brand } from './Brand';

interface SidebarProps {
  page: PageId;
  onNavigate: (page: PageId) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onOpenSearch: () => void;
  onNotify: () => void;
  userName?: string;
  userEmail?: string;
  onLogout?: () => void;
  onOpenAdmin?: () => void;
}

interface NavItem {
  id: PageId;
  label: string;
  icon: LucideIcon;
}

const SECTIONS: { label: string; items: NavItem[] }[] = [
  {
    label: 'Project',
    items: [
      { id: 'keys', label: 'API Keys', icon: KeyRound },
      { id: 'projects', label: 'Projects', icon: Folder },
    ],
  },
  {
    label: 'Usage & billing',
    items: [
      { id: 'usage', label: 'Usage', icon: BarChart3 },
      { id: 'rate-limit', label: 'Rate Limit', icon: Gauge },
      { id: 'spend', label: 'Spend', icon: CircleDollarSign },
      { id: 'billing', label: 'Billing', icon: CreditCard },
    ],
  },
];

export function Sidebar({
  page,
  onNavigate,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  theme,
  onToggleTheme,
  onOpenSearch,
  onNotify,
  userName,
  userEmail,
  onLogout,
  onOpenAdmin,
}: SidebarProps) {
  const go = (next: PageId) => {
    onNavigate(next);
    onCloseMobile();
  };

  return (
    <>
      <aside
        className={`sidebar${collapsed ? ' is-collapsed' : ''}${mobileOpen ? ' is-mobile-open' : ''}`}
        aria-label="Main navigation"
      >
        <div className="sidebar-head">
          {collapsed ? (
            <Brand compact />
          ) : (
            <Brand />
          )}
          <button
            type="button"
            className="icon-plain sidebar-collapse"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}
          </button>
          <button
            type="button"
            className="icon-plain sidebar-close-mobile"
            onClick={onCloseMobile}
            aria-label="Close menu"
          >
            <X size={20} />
          </button>
        </div>

        <div className="sidebar-scroll">
          <button type="button" className="back-link" onClick={() => go('keys')}>
            <ChevronLeft size={16} />
            {!collapsed && <span>Dashboard</span>}
          </button>

          {SECTIONS.map((section) => (
            <div className="nav-section" key={section.label}>
              {!collapsed && <div className="nav-label">{section.label}</div>}
              {collapsed && <div className="nav-divider" aria-hidden="true" />}
              <div className="nav-list">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const active = page === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`nav-item${active ? ' is-active' : ''}`}
                      onClick={() => go(item.id)}
                      aria-current={active ? 'page' : undefined}
                      title={collapsed ? item.label : undefined}
                    >
                      <Icon size={18} strokeWidth={1.8} />
                      {!collapsed && <span>{item.label}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}


          </div>

        <div className="sidebar-bottom">
          <div className="utility-row">
            <button
              type="button"
              className="utility-btn"
              onClick={onNotify}
              aria-label="Notifications"
              title="Notifications"
            >
              <Bell size={18} strokeWidth={1.8} />
            </button>
            <button
              type="button"
              className="utility-btn"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            >
              {theme === 'dark' ? <Sun size={18} strokeWidth={1.8} /> : <Moon size={18} strokeWidth={1.8} />}
            </button>
            <button
              type="button"
              className="utility-btn"
              onClick={onOpenSearch}
              aria-label="Search"
              title="Search (Ctrl + /)"
            >
              <Search size={18} strokeWidth={1.8} />
            </button>
            <button
              type="button"
              className="utility-btn utility-key"
              onClick={() => go('keys')}
              aria-label="Go to API keys"
              title="Get API key"
            >
              <KeyRound size={18} strokeWidth={1.8} />
            </button>
          </div>

          {onOpenAdmin && (
          <button
            type="button"
            className="btn btn-secondary btn-block"
            onClick={onOpenAdmin}
            style={{ marginBottom: 8 }}
          >
            <ShieldCheck size={16} /> Admin console
          </button>
        )}

        <div className="account-card" title={userName || 'Account'}>
            <span className="avatar" aria-hidden="true">
              {(userName || 'U').split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase()}
            </span>
            {!collapsed && (
              <>
                <span className="account-text">
                  <span className="account-name">{userName || 'User'}</span>
                  <span className="account-plan">{userEmail || ''}</span>
                </span>
                {onLogout && (
                  <button type="button" className="utility-btn" onClick={onLogout} aria-label="Sign out" title="Sign out">
                    <LogOut size={16} strokeWidth={1.8} />
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </aside>

      {mobileOpen && (
        <button
          type="button"
          className="sidebar-scrim"
          aria-label="Close navigation"
          onClick={onCloseMobile}
        />
      )}
    </>
  );
}
