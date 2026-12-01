// ── PageLayout.jsx ────────────────────────────────────────
// Fused Space-Shooter HUD + Retro Gaming Crisp Arcade Shell + Engine-H3 Icon Badges.

import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { Avatar } from '../ui/Avatar';
import {
  LaserHorizonRule,
  PixelLabel,
  PixelStarship,
  RetroIconBox,
  SpaceArcadeFooter,
  TwinkleSparkle,
  WireframeGlobe,
} from '../space/SpaceArcadeOrnaments';
import { LayoutDashboard, ShieldAlert, Users, LogOut } from 'lucide-react';
import styles from './PageLayout.module.css';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', Icon: LayoutDashboard, tone: 'cyan' },
  { to: '/events', label: 'Events Explorer', Icon: ShieldAlert, tone: 'gold' },
  { to: '/attackers', label: 'Attackers', Icon: Users, tone: 'lime' },
];

const PAGE_SUBTITLES = {
  '/dashboard': 'Sector Telemetry & Real-Time Intrusion Radar',
  '/events': 'Live Attack Stream & Deep Payload Forensics',
  '/attackers': 'Hostile Fleet Index & Observed Intruder IPs',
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
    PAGE_SUBTITLES[location.pathname] || 'Space-Arcade Cyber Defense Console';

  return (
    <div className={styles.pageWrap}>
      <div className={styles.column}>
        {/* Space-Shooter Command Visor Header */}
        <div className={styles.arcadeFrame}>
          <header className={styles.headerVisor}>
            <div className={styles.brandGroup}>
              <PixelStarship size={30} />
              <WireframeGlobe size={34} />
              <div className={styles.brandText}>
                <div className={styles.titleRow}>
                  <TwinkleSparkle size={16} />
                  <h1 className={`${styles.siteTitle} hud-title-text`}>
                    HONEYPOT // STARBASE
                  </h1>
                  <TwinkleSparkle alt size={16} />
                </div>
                <p className={styles.siteSubtitle}>{subtitle}</p>
              </div>
            </div>

            <div className={styles.telemetryCluster}>
              <PixelLabel>SECTOR // 8080</PixelLabel>
              <span className={styles.statusCapsule}>
                <span className={`${styles.statusLed} blink-arcade`} aria-hidden="true" />
                [LIVE] DECOY MATRIX ONLINE
              </span>
            </div>
          </header>
        </div>

        {/* Crisp Retro Gaming Nav Rail with Engine-H3 Ink-Framed Icons */}
        <nav className={styles.navBar} aria-label="Main navigation">
          <ul className={styles.navLinks}>
            {NAV_ITEMS.map(({ to, label, Icon, tone }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  className={({ isActive }) =>
                    [styles.navLink, isActive ? styles.navLinkActive : '']
                      .filter(Boolean)
                      .join(' ')
                  }
                >
                  <RetroIconBox tone={tone} size="sm">
                    <Icon size={14} strokeWidth={2.5} aria-hidden="true" />
                  </RetroIconBox>
                  <span>{label}</span>
                </NavLink>
              </li>
            ))}
          </ul>

          <div className={styles.userStrip}>
            <Avatar name={user?.username || user?.name || 'Admin'} src={user?.avatar} size="sm" />
            <span className={styles.userGreeting}>
              PILOT: {user?.username || user?.name || 'Admin'}
            </span>
            <button type="button" className={styles.signOutBtn} onClick={handleLogout}>
              <LogOut size={14} strokeWidth={2.5} aria-hidden="true" />
              <span>Eject</span>
            </button>
          </div>
        </nav>

        <LaserHorizonRule />

        {/* Main Workspace */}
        <main className={styles.content}>{children}</main>

        <LaserHorizonRule />

        {/* Retro Space-Arcade Console Footer */}
        <SpaceArcadeFooter />
      </div>
    </div>
  );
}
