// ── PageLayout.jsx ────────────────────────────────────────
// Y2K Liquid-Chrome & Translucent Gel Cyber-Console Shell.

import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { Avatar } from '../ui/Avatar';
import {
  GelOrb,
  LensFlareDivider,
  PixelLabel,
  WireframeGlobe,
} from '../y2k/Y2KOrnaments';
import { LayoutDashboard, ShieldAlert, Users, LogOut } from 'lucide-react';
import styles from './PageLayout.module.css';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', Icon: LayoutDashboard },
  { to: '/events', label: 'Events Explorer', Icon: ShieldAlert },
  { to: '/attackers', label: 'Attackers', Icon: Users },
];

const PAGE_SUBTITLES = {
  '/dashboard': 'Real-Time Intrusion Telemetry & Sensor Matrix',
  '/events': 'Live Attack Stream & Payload Forensics',
  '/attackers': 'Observed Threat Source Intelligence Directory',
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
    PAGE_SUBTITLES[location.pathname] || 'Synthetic Cyber-Defense Console';

  return (
    <div className={styles.pageWrap}>
      <div className={styles.column}>
        {/* Liquid-Chrome Console Header */}
        <div className={styles.chromeShell}>
          <header className={styles.headerVisor}>
            <div className={styles.brandGroup}>
              <WireframeGlobe size={38} />
              <div className={styles.brandText}>
                <h1 className={`${styles.siteTitle} y2k-chrome-text`}>
                  HONEYPOT // 2000
                </h1>
                <p className={styles.siteSubtitle}>{subtitle}</p>
              </div>
            </div>

            <div className={styles.telemetryCluster}>
              <PixelLabel>NET.NODE // 8080</PixelLabel>
              <span className={styles.statusCapsule}>
                <span className={styles.statusOrb} aria-hidden="true" />
                DECOY MATRIX ONLINE
              </span>
              <GelOrb size={24} />
            </div>
          </header>
        </div>

        {/* Metallic Rail + Glossy Gel Navigation */}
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
              OP: {user?.username || user?.name || 'Admin'}
            </span>
            <button type="button" className={styles.signOutBtn} onClick={handleLogout}>
              <LogOut size={14} aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </nav>

        <LensFlareDivider />

        {/* Main Workspace */}
        <main className={styles.content}>{children}</main>

        <LensFlareDivider />

        {/* Synthetic Telemetry Footer */}
        <footer className={styles.consoleFooter}>
          <span>HONEYPOT CYBER-CONSOLE // REV 2.0</span>
          <span className={styles.footerHolo}>IRIDESCENT DEFENSE GRID // PORT 8080</span>
        </footer>
      </div>
    </div>
  );
}
