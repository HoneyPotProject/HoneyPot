// ── CommandPalette.jsx ────────────────────────────────────
// Vercel cmdk Command Launcher with Motion pop animation.

import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Command } from 'cmdk';
import { AnimatePresence, motion } from 'motion/react';
import {
  LayoutDashboard,
  ShieldAlert,
  Users,
  Sparkles,
  Search,
  Terminal,
  Flame,
} from 'lucide-react';
import { RetroIconBox } from '../space/SpaceArcadeOrnaments';
import styles from './CommandPalette.module.css';

export function CommandPalette({ open, onClose, warpPaused, onToggleWarp }) {
  const navigate = useNavigate();

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (open) onClose();
        else onClose('toggle');
      } else if (e.key === 'Escape' && open) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const runAction = (fn) => {
    fn();
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className={styles.backdrop}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onClick={onClose}
        >
          <motion.div
            className={styles.dialogBox}
            initial={{ opacity: 0, scale: 0.92, y: -16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: -12 }}
            transition={{ type: 'spring', stiffness: 460, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label="Starbase Command Palette"
          >
            <div className={styles.topStrip}>
              <span>STARBASE // COMMAND LAUNCHER (CMD+K)</span>
              <button type="button" className={styles.escBtn} onClick={onClose}>
                ESC
              </button>
            </div>

            <Command label="Command Menu">
              <div className={styles.inputRow}>
                <Search size={16} strokeWidth={2.5} color="#00EEFF" />
                <Command.Input
                  autoFocus
                  placeholder="Type a sector, severity filter, or action..."
                  className={styles.cmdInput}
                />
              </div>

              <Command.List className={styles.cmdList}>
                <Command.Empty className={styles.cmdEmpty}>
                  NO MATCHING COMMANDS IN SECTOR.
                </Command.Empty>

                <Command.Group heading="Navigation" className={styles.cmdGroupHeading}>
                  <Command.Item
                    className={styles.cmdItem}
                    onSelect={() => runAction(() => navigate('/dashboard'))}
                  >
                    <span className={styles.cmdItemLeft}>
                      <RetroIconBox tone="cyan" size="sm">
                        <LayoutDashboard size={13} strokeWidth={2.5} />
                      </RetroIconBox>
                      <span>Go to Dashboard Radar</span>
                    </span>
                    <span className={styles.cmdShortcut}>SECTOR 01</span>
                  </Command.Item>

                  <Command.Item
                    className={styles.cmdItem}
                    onSelect={() => runAction(() => navigate('/events'))}
                  >
                    <span className={styles.cmdItemLeft}>
                      <RetroIconBox tone="gold" size="sm">
                        <ShieldAlert size={13} strokeWidth={2.5} />
                      </RetroIconBox>
                      <span>Go to Events Explorer</span>
                    </span>
                    <span className={styles.cmdShortcut}>SECTOR 02</span>
                  </Command.Item>

                  <Command.Item
                    className={styles.cmdItem}
                    onSelect={() => runAction(() => navigate('/attackers'))}
                  >
                    <span className={styles.cmdItemLeft}>
                      <RetroIconBox tone="lime" size="sm">
                        <Users size={13} strokeWidth={2.5} />
                      </RetroIconBox>
                      <span>Go to Hostile Fleet (Attackers)</span>
                    </span>
                    <span className={styles.cmdShortcut}>SECTOR 03</span>
                  </Command.Item>
                </Command.Group>

                <Command.Group heading="Quick Threat Filters" className={styles.cmdGroupHeading}>
                  <Command.Item
                    className={styles.cmdItem}
                    onSelect={() => runAction(() => navigate('/events?severity=critical'))}
                  >
                    <span className={styles.cmdItemLeft}>
                      <RetroIconBox tone="pink" size="sm">
                        <Flame size={13} strokeWidth={2.5} />
                      </RetroIconBox>
                      <span>Filter Critical Events Only</span>
                    </span>
                    <span className={styles.cmdShortcut}>CRITICAL</span>
                  </Command.Item>

                  <Command.Item
                    className={styles.cmdItem}
                    onSelect={() => runAction(() => navigate('/events?severity=high'))}
                  >
                    <span className={styles.cmdItemLeft}>
                      <RetroIconBox tone="orange" size="sm">
                        <Terminal size={13} strokeWidth={2.5} />
                      </RetroIconBox>
                      <span>Filter High Severity Events</span>
                    </span>
                    <span className={styles.cmdShortcut}>HIGH</span>
                  </Command.Item>
                </Command.Group>

                <Command.Group heading="3D Engine Controls" className={styles.cmdGroupHeading}>
                  <Command.Item
                    className={styles.cmdItem}
                    onSelect={() => runAction(() => onToggleWarp && onToggleWarp())}
                  >
                    <span className={styles.cmdItemLeft}>
                      <RetroIconBox tone="blue" size="sm">
                        <Sparkles size={13} strokeWidth={2.5} />
                      </RetroIconBox>
                      <span>{warpPaused ? 'Resume 3D Starfield Warp' : 'Pause 3D Starfield Warp'}</span>
                    </span>
                    <span className={styles.cmdShortcut}>WEBGL 3D</span>
                  </Command.Item>
                </Command.Group>
              </Command.List>
            </Command>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
