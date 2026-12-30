import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Building2,
  ChevronDown,
  ChevronRight,
  Handshake,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  Search,
  Settings,
  UserPlus,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useClickOutside } from '../../hooks/useClickOutside';
import { Logo } from '../ui/Logo';
import { Avatar } from '../ui/Avatar';
import { CommandPalette } from './CommandPalette';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
}

const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: 'Workspace',
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
      { to: '/contacts', label: 'Contacts', icon: Users },
      { to: '/companies', label: 'Companies', icon: Building2 },
      { to: '/deals', label: 'Deals', icon: Handshake },
      { to: '/tasks', label: 'Tasks', icon: ListChecks },
      { to: '/activity', label: 'Activity', icon: Activity },
    ],
  },
  {
    title: 'Insights',
    items: [{ to: '/reports', label: 'Reports', icon: BarChart3 }],
  },
  {
    title: 'Manage',
    items: [{ to: '/settings', label: 'Settings', icon: Settings }],
  },
];

const PAGE_TITLES: Record<string, string> = {
  '/': 'Dashboard',
  '/contacts': 'Contacts',
  '/companies': 'Companies',
  '/deals': 'Deals',
  '/tasks': 'Tasks',
  '/activity': 'Activity',
  '/reports': 'Reports',
  '/settings': 'Settings',
};

const QUICK_ADD_ITEMS = [
  { label: 'New contact', hint: 'Person', icon: UserPlus, to: '/contacts?new=1' },
  { label: 'New company', hint: 'Account', icon: Building2, to: '/companies?new=1' },
  { label: 'New deal', hint: 'Opportunity', icon: Handshake, to: '/deals?new=1' },
  { label: 'New task', hint: 'To-do', icon: ListChecks, to: '/tasks?new=1' },
  { label: 'Log activity', hint: 'Timeline', icon: MessageSquare, to: '/activity?new=1' },
];

function SidebarContent({ onOpenSearch, onNavigate }: { onOpenSearch: () => void; onNavigate?: () => void }) {
  const { user, workspace } = useAuth();
  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

  return (
    <>
      <div className="sidebar__brand">
        <Logo />
      </div>

      <div className="workspace-chip">
        <span className="workspace-chip__mark">{workspace?.name?.slice(0, 1).toUpperCase() ?? 'L'}</span>
        <span className="workspace-chip__text">
          <strong>{workspace?.name ?? 'Workspace'}</strong>
          <small>Sales workspace</small>
        </span>
        <ChevronDown size={15} className="workspace-chip__chevron" aria-hidden="true" />
      </div>

      <nav className="sidebar__nav" aria-label="Primary">
        {NAV_GROUPS.map((group) => (
          <div className="nav-group" key={group.title}>
            <div className="nav-group__title">{group.title}</div>
            {group.items.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={onNavigate}
                  className={({ isActive }) => `nav-link ${isActive ? 'is-active' : ''}`}
                >
                  <Icon size={18} strokeWidth={1.9} />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="sidebar__foot">
        <button type="button" className="sidebar-tip" onClick={onOpenSearch}>
          <span className="sidebar-tip__icon">
            <Search size={16} />
          </span>
          <span className="sidebar-tip__text">
            <strong>Quick find</strong>
            <small>Search anything</small>
          </span>
          <span className="sidebar-tip__kbd">{isMac ? '⌘K' : 'Ctrl K'}</span>
        </button>
        {user && (
          <div className="sidebar__user">
            <Avatar name={user.name} color={user.avatar_color} size="sm" />
            <span className="sidebar__user-text">
              <strong>{user.name}</strong>
              <small>{user.title || 'Team member'}</small>
            </span>
          </div>
        )}
      </div>
    </>
  );
}

export function AppLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, workspace, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);

  const quickRef = useClickOutside<HTMLDivElement>(() => setQuickOpen(false));
  const userRef = useClickOutside<HTMLDivElement>(() => setUserOpen(false));

  const pageTitle = PAGE_TITLES[location.pathname] ?? 'Workspace';
  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

  useEffect(() => {
    setMobileOpen(false);
    setQuickOpen(false);
    setUserOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((current) => !current);
      }
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [mobileOpen]);

  async function handleLogout() {
    setUserOpen(false);
    await logout();
    navigate('/login', { replace: true });
  }

  function goQuick(path: string) {
    setQuickOpen(false);
    navigate(path);
  }

  function openSearch() {
    setMobileOpen(false);
    setPaletteOpen(true);
  }

  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="Sidebar">
        <SidebarContent onOpenSearch={openSearch} />
      </aside>

      {mobileOpen && <button type="button" className="sidebar-scrim" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
      <aside className={`sidebar sidebar--mobile ${mobileOpen ? 'is-open' : ''}`} aria-label="Mobile sidebar">
        <SidebarContent onOpenSearch={openSearch} onNavigate={() => setMobileOpen(false)} />
      </aside>

      <div className="app-main">
        <header className="topbar">
          <div className="topbar__left">
            <button type="button" className="icon-btn topbar__menu" onClick={() => setMobileOpen(true)} aria-label="Open navigation">
              <Menu size={20} />
            </button>
            <div className="topbar__crumb">
              <span>{workspace?.name ?? 'Workspace'}</span>
              <ChevronRight size={14} />
              <strong>{pageTitle}</strong>
            </div>
          </div>

          <div className="topbar__actions">
            <button type="button" className="topbar__search" onClick={() => setPaletteOpen(true)}>
              <Search size={17} />
              <span className="topbar__search-text">Search contacts, deals…</span>
              <kbd>{isMac ? '⌘K' : 'Ctrl K'}</kbd>
            </button>

            <div className="menu-wrap" ref={quickRef}>
              <button
                type="button"
                className="btn btn-primary btn-sm topbar__add"
                onClick={() => {
                  setQuickOpen((current) => !current);
                  setUserOpen(false);
                }}
                aria-haspopup="menu"
                aria-expanded={quickOpen}
              >
                <Plus size={16} />
                <span>Quick add</span>
                <ChevronDown size={14} />
              </button>
              {quickOpen && (
                <div className="menu-panel menu-panel--quick" role="menu">
                  <div className="menu-panel__label">Create something new</div>
                  {QUICK_ADD_ITEMS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button key={item.to} type="button" role="menuitem" className="menu-item" onClick={() => goQuick(item.to)}>
                        <span className="menu-item__icon">
                          <Icon size={16} />
                        </span>
                        <span className="menu-item__text">
                          <strong>{item.label}</strong>
                          <small>{item.hint}</small>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="menu-wrap" ref={userRef}>
              <button
                type="button"
                className="topbar__user"
                onClick={() => {
                  setUserOpen((current) => !current);
                  setQuickOpen(false);
                }}
                aria-haspopup="menu"
                aria-expanded={userOpen}
              >
                <Avatar name={user?.name ?? 'User'} color={user?.avatar_color} size="sm" />
                <ChevronDown size={14} />
              </button>
              {userOpen && (
                <div className="menu-panel menu-panel--user" role="menu">
                  <div className="menu-panel__profile">
                    <Avatar name={user?.name ?? 'User'} color={user?.avatar_color} size="md" />
                    <div>
                      <strong>{user?.name}</strong>
                      <span>{user?.email}</span>
                    </div>
                  </div>
                  <div className="menu-panel__divider" />
                  <button
                    type="button"
                    role="menuitem"
                    className="menu-item menu-item--simple"
                    onClick={() => {
                      setUserOpen(false);
                      navigate('/settings');
                    }}
                  >
                    <span className="menu-item__icon">
                      <Settings size={16} />
                    </span>
                    <span className="menu-item__text">
                      <strong>Profile &amp; settings</strong>
                    </span>
                  </button>
                  <button type="button" role="menuitem" className="menu-item menu-item--simple menu-item--danger" onClick={handleLogout}>
                    <span className="menu-item__icon">
                      <LogOut size={16} />
                    </span>
                    <span className="menu-item__text">
                      <strong>Sign out</strong>
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="page">
          <Outlet />
        </main>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}
