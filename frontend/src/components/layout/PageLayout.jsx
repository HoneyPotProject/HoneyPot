// ── PageLayout.jsx ────────────────────────────────────────
// Centered single-column 90s GeoCities homepage shell.

import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { Avatar } from '../ui/Avatar';
import {
  RainbowRule,
  TwinkleSparkle,
  UnderConstructionBadge,
  VernacularFooter,
} from '../vernacular/VernacularOrnaments';
import { LayoutDashboard, ShieldAlert, Users, LogOut } from 'lucide-react';
import styles from './PageLayout.module.css';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', Icon: LayoutDashboard },
  { to: '/events', label: 'Events Explorer', Icon: ShieldAlert },
  { to: '/attackers', label: 'Attackers', Icon: Users },
];

const PAGE_SUBTITLES = {
  '/dashboard': 'Welcome to my Security Operations Center & Packet Trap Homepage!',
  '/events': 'Threat Telemetry Logbook & Live Attack Feed',
  '/attackers': 'Observed Intruder IP Registry & Profile Directory',
};

export function PageLayout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const handleLogout = async () => {
    await logout();
    navigate('/auth');
  };

  const subtitle =
    PAGE_SUBTITLES[location.pathname] ||
    'A Personal Cyber-Defense & Honeypot Monitoring Homepage';

  return (
    <div className={styles.pageWrap}>
      <div className={styles.column}>
        {/* GeoCities Header Banner */}
        <header className={styles.headerBanner}>
          <div className={styles.titleRow}>
            <TwinkleSparkle size={22} />
            <h1 className={styles.siteTitle}>~* HoneyPot Threat Observatory *~</h1>
            <TwinkleSparkle alt size={22} />
          </div>

          <p className={styles.siteSubtitle}>{subtitle}</p>

          <div className={styles.ornamentBar}>
            <UnderConstructionBadge />
            <span className={styles.liveBlinkBadge}>
              <span className={`${styles.liveBlinkWord} blink-90s`}>[LIVE!]</span>
              <span>PORT 8080 DECOY ONLINE</span>
            </span>
          </div>
        </header>

        {/* Classic 90s Beveled Navigation Strip */}
        <nav className={styles.navBar} aria-label="Main navigation">
          <ul className={styles.navLinks}>
            {NAV_ITEMS.map(({ to, label, Icon }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  className={({ isActive }) =>
                    [styles.navLink, isActive ? styles.navLinkActive : '']
                      .filter(Boolean)
                      .join(' ')
                  }
                >
                  <Icon size={15} aria-hidden="true" />
                  <span>{label}</span>
                </NavLink>
              </li>
            ))}
          </ul>

          <div className={styles.userStrip}>
            <Avatar name={user?.username || user?.name || 'Admin'} src={user?.avatar} size="sm" />
            <span className={styles.userGreeting}>
              SysOp: <strong>{user?.username || user?.name || 'Admin'}</strong>
            </span>
            <button type="button" className={styles.signOutBtn} onClick={handleLogout}>
              <LogOut size={14} aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </nav>

        <RainbowRule />

        {/* Single-Column Page Content */}
        <main className={styles.content}>{children}</main>

        <RainbowRule />

        {/* Collected-Participation Footer */}
        <VernacularFooter />
      </div>
    </div>
  );
}
