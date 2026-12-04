// ── PageLayout.jsx ────────────────────────────────────────
// ONE 56px Sticky Top Navbar + Breadcrumb Path Bar + Full-Width Staggered Workspace.

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Check,
  ChevronDown,
  Command,
  LogOut,
  Menu,
  Palette,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useEffects } from '../../hooks/useEffects';
import { useTheme } from '../../hooks/useTheme';
import { apiRequest } from '../../services/api';
import { TOP_LEVEL_ROUTES, getActiveTopRoute } from '../../config/routeConfig';
import { navigateWithTransition } from '../../utils/viewTransition';
import { PixelStarship } from '../space/SpaceArcadeOrnaments';
import { Avatar } from '../ui/Avatar';
import { StatusDot } from '../primitives/StatusDot';
import { BreadcrumbBar } from './BreadcrumbBar';
import { CommandPalette } from './CommandPalette';
import styles from './PageLayout.module.css';

export function PageLayout({ children }) {
  const { user, logout } = useAuth();
  const { reduceEffects, toggleReduceEffects } = useEffects();
  const { theme, setTheme, themes } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();

  const [scrolled, setScrolled] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [backendStatus, setBackendStatus] = useState('reconnecting');

  const navItemRefs = useRef(new Map());
  const slidingBarRef = useRef(null);
  const menuWrapRef = useRef(null);
  const themeWrapRef = useRef(null);

  const activeTop = getActiveTopRoute(location);
  const activeTheme = themes.find((t) => t.id === theme) || themes[0];

  // Scroll-aware navbar depth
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

  // Close user & theme dropdowns on outside click or Escape
  useEffect(() => {
    if (!menuOpen && !themeMenuOpen) return undefined;
    const onPointerDown = (e) => {
      if (menuOpen && menuWrapRef.current && !menuWrapRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
      if (themeMenuOpen && themeWrapRef.current && !themeWrapRef.current.contains(e.target)) {
        setThemeMenuOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setThemeMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen, themeMenuOpen]);

  // Honest backend health status via /api/health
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

  // Slide active indicator bar smoothly under active top nav item
  useLayoutEffect(() => {
    const bar = slidingBarRef.current;
    const activeEl = navItemRefs.current.get(activeTop.id);
    if (!bar || !activeEl) return;

    bar.style.transform = `translateX(${activeEl.offsetLeft}px)`;
    bar.style.width = `${activeEl.offsetWidth}px`;
    bar.style.opacity = '1';
  }, [activeTop.id]);

  // Scroll smoothly to section anchor if hash is present on /dashboard
  useEffect(() => {
    if (!location.hash) return;
    const id = location.hash.slice(1);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [location.pathname, location.hash]);

  const handleNavigate = (e, to) => {
    e.preventDefault();
    setMobileNavOpen(false);
    navigateWithTransition(navigate, to, { currentPath: location.pathname });
  };

  const handleLogout = async () => {
    setMenuOpen(false);
    await logout();
    navigateWithTransition(navigate, '/auth', { direction: 'back' });
  };

  const statusText =
    backendStatus === 'connected'
      ? 'ONLINE'
      : backendStatus === 'reconnecting'
        ? 'CHECKING'
        : 'OFFLINE';

  return (
    <div className={styles.shell}>
      {/* Single 56px Compact Sticky Top Navbar */}
      <header className={[styles.navbar, scrolled ? styles.navbarScrolled : ''].filter(Boolean).join(' ')}>
        <div className={styles.navInner}>
          {/* Left: Starbase Logo */}
          <a
            href="/dashboard"
            className={styles.brand}
            onClick={(e) => handleNavigate(e, '/dashboard')}
          >
            <PixelStarship size={22} />
            <div className={styles.brandText}>
              <span className={styles.brandTitle}>HONEYPOT</span>
              <span className={styles.brandSub}>STARBASE // 8080</span>
            </div>
          </a>

          {/* Center: Main Nav with Sliding Indicator */}
          <nav className={styles.navCenter} aria-label="Primary">
            <ul className={styles.navList}>
              <span ref={slidingBarRef} className={styles.slidingBar} aria-hidden="true" />
              {TOP_LEVEL_ROUTES.map(({ id, to, label, Icon }) => {
                const isActive = activeTop.id === id;
                return (
                  <li key={id}>
                    <a
                      ref={(el) => {
                        if (el) navItemRefs.current.set(id, el);
                        else navItemRefs.current.delete(id);
                      }}
                      href={to}
                      aria-current={isActive ? 'page' : undefined}
                      className={[styles.navLink, isActive ? styles.navLinkActive : '']
                        .filter(Boolean)
                        .join(' ')}
                      onClick={(e) => handleNavigate(e, to)}
                    >
                      <Icon size={14} strokeWidth={2.4} aria-hidden="true" />
                      <span>{label}</span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </nav>

          {/* Right: Live Status + Cmd+K + User Menu + Mobile Toggle */}
          <div className={styles.navRight}>
            <div className={styles.statusChip} title="Backend API liveness">
              <StatusDot status={backendStatus} />
              <span className={`hud-label ${styles.statusLabel}`}>{statusText}</span>
            </div>

            <div ref={themeWrapRef} className={styles.themeWrap}>
              <button
                type="button"
                className={styles.themeBtn}
                onClick={() => {
                  setMenuOpen(false);
                  setThemeMenuOpen((o) => !o);
                }}
                aria-expanded={themeMenuOpen}
                aria-haspopup="menu"
                aria-label={`Change color theme (current: ${activeTheme.shortLabel})`}
                title={`Theme: ${activeTheme.label}`}
              >
                <Palette size={13} aria-hidden="true" />
                <span
                  className={styles.themeSwatch}
                  style={{ background: activeTheme.swatch }}
                  aria-hidden="true"
                />
                <span className={styles.themeLabel}>{activeTheme.shortLabel}</span>
              </button>

              {themeMenuOpen && (
                <div className={styles.themeDropdown} role="menu" aria-label="Color theme">
                  <div className={styles.themeMenuTitle}>COLOR THEME</div>
                  {themes.map((item) => {
                    const isSelected = theme === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={isSelected}
                        className={[
                          styles.themeOption,
                          isSelected ? styles.themeOptionActive : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                        onClick={() => {
                          setTheme(item.id);
                          setThemeMenuOpen(false);
                        }}
                      >
                        <span className={styles.themeOptionLeft}>
                          <span className={styles.themeOptionDots} aria-hidden="true">
                            <span
                              className={styles.themeSwatch}
                              style={{ background: item.swatch }}
                            />
                            <span
                              className={styles.themeSwatch}
                              style={{ background: item.accentSwatch }}
                            />
                          </span>
                          <span>{item.label}</span>
                        </span>
                        {isSelected && <Check size={13} strokeWidth={2.6} aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="button"
              className={styles.cmdBtn}
              onClick={() => setCmdOpen(true)}
              aria-label="Open command palette"
            >
              <Command size={13} aria-hidden="true" />
              <span className={styles.cmdLabel}>⌘K</span>
            </button>

            <div ref={menuWrapRef} className={styles.userMenuWrap}>
              <button
                type="button"
                className={styles.userTrigger}
                onClick={() => {
                  setThemeMenuOpen(false);
                  setMenuOpen((o) => !o);
                }}
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                aria-label="Operator menu"
              >
                <Avatar name={user?.username || user?.name || 'Admin'} src={user?.avatar} size="sm" />
                <ChevronDown size={14} aria-hidden="true" />
              </button>

              {menuOpen && (
                <div className={styles.userDropdown} role="menu" aria-label="Operator menu">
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

            <button
              type="button"
              className={styles.mobileMenuBtn}
              aria-expanded={mobileNavOpen}
              aria-label={mobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
              onClick={() => setMobileNavOpen((o) => !o)}
            >
              {mobileNavOpen ? <X size={16} /> : <Menu size={16} />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Collapsible Nav Menu */}
      {mobileNavOpen && (
        <nav
          className={[styles.mobileDrawer, styles.mobileDrawerOpen].join(' ')}
          aria-label="Mobile navigation"
        >
          {TOP_LEVEL_ROUTES.map(({ id, to, label, Icon }) => {
            const isActive = activeTop.id === id;
            return (
              <a
                key={id}
                href={to}
                aria-current={isActive ? 'page' : undefined}
                className={[styles.navLink, isActive ? styles.navLinkActive : '']
                  .filter(Boolean)
                  .join(' ')}
                onClick={(e) => handleNavigate(e, to)}
              >
                <Icon size={14} strokeWidth={2.4} aria-hidden="true" />
                <span>{label}</span>
              </a>
            );
          })}
        </nav>
      )}

      {/* Terminal-Style Breadcrumb Path Bar directly below Navbar */}
      <BreadcrumbBar />

      {/* Full-Width Staggered Workspace */}
      <main
        key={`${location.pathname}${location.hash}`}
        className={`${styles.content} stagger-reveal`}
      >
        {children}
      </main>

      <CommandPalette isOpen={cmdOpen} onClose={() => setCmdOpen(false)} />
    </div>
  );
}
