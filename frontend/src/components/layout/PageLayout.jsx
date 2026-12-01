// ── PageLayout.jsx ────────────────────────────────────────
// Dark-first Space SOC App Shell: Collapsible Left Nav Rail + Slim Top Bar + Cmd+K Palette.

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Command,
  Cpu,
  LayoutDashboard,
  LogOut,
  Shield,
  ShieldAlert,
  Sparkles,
  Users,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useEffects } from '../../hooks/useEffects';
import { apiRequest } from '../../services/api';
import { navigateWithTransition } from '../../utils/viewTransition';
import { Avatar } from '../ui/Avatar';
import { StatusDot } from '../primitives/StatusDot';
import { CommandPalette } from './CommandPalette';
import styles from './PageLayout.module.css';

const NAV_ITEMS = [
  { id: 'dashboard', to: '/dashboard', label: 'Dashboard', Icon: LayoutDashboard },
  { id: 'live', to: '/dashboard#live-stream', label: 'Live Monitoring', Icon: Activity },
  { id: 'events', to: '/events', label: 'Events Explorer', Icon: ShieldAlert },
  { id: 'attackers', to: '/attackers', label: 'Attackers', Icon: Users },
  { id: 'analytics', to: '/dashboard#analytics', label: 'Analytics', Icon: BarChart3 },
  { id: 'system', to: '/dashboard#system', label: 'System', Icon: Cpu },
];

const ROUTE_TITLES = {
  '/dashboard': 'Dashboard',
  '/events': 'Events Explorer',
  '/attackers': 'Observed Source IPs',
};

function getActiveItemId(location) {
  const full = `${location.pathname}${location.hash}`;
  if (full === '/dashboard#live-stream') return 'live';
  if (full === '/dashboard#analytics') return 'analytics';
  if (full === '/dashboard#system') return 'system';
  if (location.pathname === '/events') return 'events';
  if (location.pathname === '/attackers') return 'attackers';
  return 'dashboard';
}

export function PageLayout({ children }) {
  const { user, logout } = useAuth();
  const { reduceEffects, toggleReduceEffects } = useEffects();
  const location = useLocation();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [backendStatus, setBackendStatus] = useState('reconnecting');

  const navListRef = useRef(null);
  const itemRefs = useRef(new Map());
  const indicatorRef = useRef(null);
  const menuWrapRef = useRef(null);

  const activeId = getActiveItemId(location);
  const pageTitle = ROUTE_TITLES[location.pathname] || 'Command Console';

  // Scroll-aware top bar
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Global Cmd/Ctrl+K shortcut
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Close user menu on outside click or Escape
  useEffect(() => {
    if (!menuOpen) return undefined;
    const onPointerDown = (e) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  // Honest backend health probe using existing /api/health endpoint
  useEffect(() => {
    let cancelled = false;
    const checkHealth = async () => {
      try {
        const res = await apiRequest('/api/health');
        if (!cancelled) {
          setBackendStatus(res?.status === 'ok' ? 'connected' : 'reconnecting');
        }
      } catch {
        if (!cancelled) setBackendStatus('offline');
      }
    };
    checkHealth();
    const timer = window.setInterval(checkHealth, 30000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  // Slide glowing indicator bar cleanly to active nav item
  useLayoutEffect(() => {
    const indicator = indicatorRef.current;
    const activeEl = itemRefs.current.get(activeId);
    if (!indicator || !activeEl) return;

    indicator.style.transform = `translateY(${activeEl.offsetTop}px)`;
    indicator.style.height = `${activeEl.offsetHeight}px`;
    indicator.style.opacity = '1';
  }, [activeId, collapsed]);

  // Scroll to section anchor when hash changes on /dashboard
  useEffect(() => {
    if (!location.hash) return;
    const id = location.hash.slice(1);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [location.pathname, location.hash]);

  const handleNavClick = (e, to) => {
    e.preventDefault();
    navigateWithTransition(navigate, to);
  };

  const handleLogout = async () => {
    setMenuOpen(false);
    await logout();
    navigateWithTransition(navigate, '/auth');
  };

  const healthLabel =
    backendStatus === 'connected'
      ? 'API Healthy'
      : backendStatus === 'reconnecting'
        ? 'Checking API'
        : 'API Offline';

  return (
    <div className={styles.shell}>
      {/* Left Nav Rail (Desktop) / Bottom Tab Bar (Mobile) */}
      <aside
        className={[styles.rail, collapsed ? styles.railCollapsed : ''].filter(Boolean).join(' ')}
      >
        <div className={styles.brandRow}>
          <div className={styles.brandEmblem} aria-hidden="true">
            <Shield size={18} strokeWidth={2.2} />
          </div>
          {!collapsed && (
            <div className={styles.brandText}>
              <span className={styles.brandTitle}>HONEYPOT</span>
              <span className={styles.brandSub}>STARBASE // SOC</span>
            </div>
          )}
        </div>

        <nav className={styles.navScroll} aria-label="Primary">
          <ul ref={navListRef} className={styles.navList}>
            <span ref={indicatorRef} className={styles.slidingIndicator} aria-hidden="true" />
            {NAV_ITEMS.map(({ id, to, label, Icon }) => {
              const isActive = activeId === id;
              return (
                <li key={id}>
                  <a
                    ref={(el) => {
                      if (el) itemRefs.current.set(id, el);
                      else itemRefs.current.delete(id);
                    }}
                    href={to}
                    aria-current={isActive ? 'page' : undefined}
                    aria-label={label}
                    data-tooltip={collapsed ? label : undefined}
                    className={[styles.navItem, isActive ? styles.navItemActive : '']
                      .filter(Boolean)
                      .join(' ')}
                    onClick={(e) => handleNavClick(e, to)}
                  >
                    <span className={styles.navIcon} aria-hidden="true">
                      <Icon size={18} strokeWidth={2} />
                    </span>
                    {!collapsed && <span className={styles.navLabel}>{label}</span>}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className={styles.railFooter}>
          <button
            type="button"
            className={styles.collapseBtn}
            onClick={() => setCollapsed((c) => !c)}
            aria-expanded={!collapsed}
            aria-label={collapsed ? 'Expand navigation rail' : 'Collapse navigation rail'}
          >
            {collapsed ? (
              <ChevronRight size={16} />
            ) : (
              <>
                <ChevronLeft size={16} />
                <span>Collapse</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className={styles.mainWrap}>
        {/* Slim Scroll-Aware Top Bar */}
        <header className={[styles.topBar, scrolled ? styles.topBarScrolled : ''].filter(Boolean).join(' ')}>
          <div className={styles.topLeft}>
            <div className={styles.breadcrumb}>
              <span className={styles.crumbPrefix}>STARBASE</span>
              <span className={styles.crumbSep} aria-hidden="true">/</span>
              <h1 className={styles.pageTitle} tabIndex={-1}>
                {pageTitle}
              </h1>
            </div>
          </div>

          <div className={styles.topRight}>
            <div className={styles.healthPill} title="Backend API liveness status">
              <StatusDot status={backendStatus} />
              <span className={`hud-label ${styles.healthPillLabel}`}>{healthLabel}</span>
            </div>

            <button
              type="button"
              className={styles.cmdTrigger}
              onClick={() => setCmdOpen(true)}
              aria-label="Open command palette"
            >
              <Command size={13} aria-hidden="true" />
              <span>Search</span>
              <kbd className={styles.kbd}>⌘K</kbd>
            </button>

            <div ref={menuWrapRef} className={styles.userMenuWrap}>
              <button
                type="button"
                className={styles.userTrigger}
                onClick={() => setMenuOpen((o) => !o)}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                aria-label="Operator menu"
              >
                <Avatar name={user?.username || user?.name || 'Admin'} src={user?.avatar} size="sm" />
                <ChevronDown size={14} aria-hidden="true" />
              </button>

              {menuOpen && (
                <div className={styles.userDropdown} role="menu" aria-label="Operator controls">
                  <div className={styles.userHeader}>
                    <div className={styles.userName}>{user?.username || user?.name || 'Operator'}</div>
                    <div className={styles.userRole}>{user?.email || 'Authenticated Session'}</div>
                  </div>

                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={reduceEffects}
                    className={styles.menuAction}
                    onClick={toggleReduceEffects}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                      <Sparkles size={14} aria-hidden="true" />
                      <span>Reduce effects</span>
                    </span>
                    <span
                      className={[styles.togglePill, reduceEffects ? styles.togglePillOn : '']
                        .filter(Boolean)
                        .join(' ')}
                    >
                      {reduceEffects ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    className={[styles.menuAction, styles.menuActionDanger].join(' ')}
                    onClick={handleLogout}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                      <LogOut size={14} aria-hidden="true" />
                      <span>Sign out</span>
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Full-Width Responsive Workspace */}
        <main className={styles.content}>{children}</main>
      </div>

      <CommandPalette isOpen={cmdOpen} onClose={() => setCmdOpen(false)} />
    </div>
  );
}
