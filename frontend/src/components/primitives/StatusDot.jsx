// ── StatusDot.jsx ─────────────────────────────────────────
// Honest live connection / health indicator dot.

import styles from './StatusDot.module.css';

export function StatusDot({ status = 'offline', label, className = '' }) {
  const tone = ['connected', 'reconnecting', 'offline', 'critical'].includes(status)
    ? status
    : 'offline';
  const shouldPulse = tone !== 'offline';

  return (
    <span className={[styles.wrap, className].filter(Boolean).join(' ')}>
      <span
        className={[styles.dot, styles[tone], shouldPulse ? styles.pulse : ''].filter(Boolean).join(' ')}
        aria-hidden="true"
      />
      {label && <span>{label}</span>}
    </span>
  );
}
