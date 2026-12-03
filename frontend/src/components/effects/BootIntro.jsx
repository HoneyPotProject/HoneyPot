import { useCallback, useEffect, useState } from 'react';
import { useEffects } from '../../hooks/useEffects';
import styles from './BootIntro.module.css';

// Module-level once-per-page-load flag (no storage used)
let hasPlayedBootIntro = false;

const BOOT_DURATION_MS = 1050;

export function BootIntro() {
  const { reduceEffects } = useEffects();
  const [visible, setVisible] = useState(() => {
    if (hasPlayedBootIntro) return false;
    if (typeof window !== 'undefined') {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        hasPlayedBootIntro = true;
        return false;
      }
    }
    return true;
  });

  const dismiss = useCallback(() => {
    hasPlayedBootIntro = true;
    setVisible(false);
  }, []);

  useEffect(() => {
    if (reduceEffects && visible) {
      const id = window.setTimeout(() => {
        dismiss();
      }, 0);
      return () => window.clearTimeout(id);
    }
    return undefined;
  }, [reduceEffects, visible, dismiss]);

  useEffect(() => {
    if (!visible) return undefined;
    const timer = window.setTimeout(dismiss, BOOT_DURATION_MS);
    const onKeyDown = (e) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        dismiss();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [visible, dismiss]);

  if (!visible) return null;

  return (
    <div
      className={styles.overlay}
      role="status"
      aria-label="Honeypot Starbase initializing"
    >
      <div className={styles.frame}>
        <div className={styles.badge}>SYS // BOOT</div>
        <div className={styles.title}>HONEYPOT // STARBASE</div>
        <div className={styles.barTrack} aria-hidden="true">
          <div className={styles.barFill} />
        </div>
        <div className={styles.footerRow}>
          <span className={styles.status}>LINKING TELEMETRY CONSOLE...</span>
          <button type="button" className={styles.skipBtn} onClick={dismiss}>
            SKIP [ESC]
          </button>
        </div>
      </div>
    </div>
  );
}
