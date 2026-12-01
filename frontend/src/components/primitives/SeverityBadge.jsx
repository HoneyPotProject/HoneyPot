// ── SeverityBadge.jsx ─────────────────────────────────────
// Consistent severity badge: low=green (no glow), medium=cyan, high=orange, critical=magenta/red + pulse.

import styles from './SeverityBadge.module.css';

const NORMALIZED = {
  low: 'low',
  medium: 'medium',
  high: 'high',
  critical: 'critical',
};

export function SeverityBadge({ severity = 'low', dot = true, label, className = '' }) {
  const key = NORMALIZED[String(severity).toLowerCase()] || 'low';
  const text = label || String(severity || 'low').toUpperCase();

  return (
    <span className={[styles.badge, styles[key], className].filter(Boolean).join(' ')}>
      {dot && <span className={styles.dot} aria-hidden="true" />}
      <span>{text}</span>
    </span>
  );
}
