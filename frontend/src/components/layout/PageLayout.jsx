// ── PageLayout.jsx ────────────────────────────────────────
// Fused Space-Shooter HUD + Motion Page Transitions + Vercel cmdk Launcher.

import { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { useAuth } from '../../hooks/useAuth';
import { Avatar } from '../ui/Avatar';
import { CommandPalette } from '../hud/CommandPalette';
import {
  LaserHorizonRule,
  PixelLabel,
  PixelStarship,
  RetroIconBox,
  SpaceArcadeFooter,
  TwinkleSparkle,
  WireframeGlobe,
} from '../space/SpaceArcadeOrnaments';
import {
  LayoutDashboard,
  ShieldAlert,
  Users,
  LogOut,
  Command as CommandIcon,
  Pause,
  Play,
} from 'lucide-react';
import styles from './PageLayout.module.css';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', Icon: LayoutDashboard, tone: 'cyan' },
  { to: '/events', label: 'Events Explorer', Icon: ShieldAlert, tone: 'gold' },
  { to: '/attackers', label: 'Attackers', Icon: Users, tone: 'lime' },
];

const PAGE_SUBTITLES = {
  '/dashboard': 'Sector Telemetry & Real-Time 3D Intrusion Radar',
  '/events': 'Live Attack Stream & Deep Payload Forensics',
  '/attackers': 'Hostile Fleet Index & Observed Intruder IPs',
};

export function PageLayout({ children, warpPaused = false, onToggleWarp }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [cmdOpen, setCmdOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/auth');
  };

  const subtitle =
    PAGE_SUBTITLES[location.pathname] || 'Space-Arcade Cyber Defense Console';

  return (
    <div className={styles.pageWrap}>
      <CommandPalette
        open={cmdOpen}
        onClose={(mode) => setCmdOpen((prev) => (mode === 'toggle' ? !prev : false))}
        warpPaused={warpPaused}
        onToggleWarp={onToggleWarp}
      />

      <div className={styles.column}>
        {/* Space-Shooter Command Visor Header */}
        <motion.div
          className={styles.arcadeFrame}
          initial={{ opacity: 0, y: -14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 320, damping: 26 }}
        >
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
              {onToggleWarp && (
                <button
                  type="button"
                  className={styles.warpBtn}
                  onClick={onToggleWarp}
                  title={warpPaused ? 'Play 3D Starfield Warp' : 'Pause 3D Starfield Warp'}
                >
                  {warpPaused ? <Play size={12} strokeWidth={2.5} /> : <Pause size={12} strokeWidth={2.5} />}
                  <span>{warpPaused ? 'Play 3D' : 'Pause 3D'}</span>
                </button>
              )}
            </div>
          </header>
        </motion.div>

        {/* Crisp Retro Gaming Nav Rail with Shared Motion Active Indicator */}
        <nav className={styles.navBar} aria-label="Main navigation">
          <ul className={styles.navLinks}>
            {NAV_ITEMS.map(({ to, label, Icon, tone }) => {
              const isActive = location.pathname === to;
              return (
                <li key={to} style={{ position: 'relative' }}>
                  <NavLink
                    to={to}
                    className={[styles.navLink, isActive ? styles.navLinkActive : '']
                      .filter(Boolean)
                      .join(' ')}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="activeNavGlow"
                        className={styles.navActiveBar}
                        transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                      />
                    )}
                    <RetroIconBox tone={tone} size="sm">
                      <Icon size={14} strokeWidth={2.5} aria-hidden="true" />
                    </RetroIconBox>
                    <span style={{ position: 'relative', zIndex: 1 }}>{label}</span>
                  </NavLink>
                </li>
              );
            })}
          </ul>

          <div className={styles.userStrip}>
            <motion.button
              type="button"
              className={styles.cmdBtn}
              onClick={() => setCmdOpen(true)}
              whileHover={{ y: -1, scale: 1.03 }}
              whileTap={{ scale: 0.94 }}
              title="Open Command Palette (Ctrl/Cmd + K)"
            >
              <CommandIcon size={13} strokeWidth={2.5} aria-hidden="true" />
              <span>CMD+K</span>
            </motion.button>

            <Avatar name={user?.username || user?.name || 'Admin'} src={user?.avatar} size="sm" />
            <span className={styles.userGreeting}>
              PILOT: {user?.username || user?.name || 'Admin'}
            </span>
            <motion.button
              type="button"
              className={styles.signOutBtn}
              onClick={handleLogout}
              whileHover={{ y: -1, scale: 1.03 }}
              whileTap={{ scale: 0.94 }}
            >
              <LogOut size={14} strokeWidth={2.5} aria-hidden="true" />
              <span>Eject</span>
            </motion.button>
          </div>
        </nav>

        <LaserHorizonRule />

        {/* Animated Page Content Transitions */}
        <AnimatePresence mode="wait">
          <motion.main
            key={location.pathname}
            className={styles.content}
            initial={{ opacity: 0, y: 14, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.99 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
          >
            {children}
          </motion.main>
        </AnimatePresence>

        <LaserHorizonRule />

        {/* Retro Space-Arcade Console Footer */}
        <SpaceArcadeFooter />
      </div>
    </div>
  );
}
