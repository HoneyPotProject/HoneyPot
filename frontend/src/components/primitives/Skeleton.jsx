// ── Skeleton.jsx ──────────────────────────────────────────
// Shimmer loading placeholder for cards, text lines, and table rows.

import styles from './Skeleton.module.css';

export function Skeleton({
  width = '100%',
  height = '16px',
  circle = false,
  className = '',
  style,
}) {
  return (
    <div
      aria-hidden="true"
      className={[styles.skeleton, circle ? styles.circle : '', className].filter(Boolean).join(' ')}
      style={{ width, height, ...style }}
    />
  );
}
