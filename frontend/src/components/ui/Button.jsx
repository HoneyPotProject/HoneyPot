// ── Button.jsx ────────────────────────────────────────────
// Pure CSS + subtle pointer magnetic CTA pull (<= 6px) on primary buttons.

import { useRef } from 'react';
import { useEffects } from '../../hooks/useEffects';
import styles from './Button.module.css';

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  fullWidth = false,
  leftIcon,
  rightIcon,
  children,
  className = '',
  disabled,
  type = 'button',
  ...props
}) {
  const btnRef = useRef(null);
  const { reduceEffects } = useEffects();

  const canMagnet = () => {
    if (variant !== 'primary' || disabled || loading || reduceEffects) return false;
    if (typeof window === 'undefined') return false;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    if (window.matchMedia('(hover: none)').matches) return false;
    return true;
  };

  const handlePointerMove = (e) => {
    const el = btnRef.current;
    if (!el || !canMagnet()) return;
    const r = el.getBoundingClientRect();
    const dx = ((e.clientX - r.left) / r.width - 0.5) * 10;
    const dy = ((e.clientY - r.top) / r.height - 0.5) * 10;
    const clamp = (v) => Math.max(-6, Math.min(6, v));
    el.style.transform = `translate3d(${clamp(dx).toFixed(1)}px, ${clamp(dy).toFixed(1)}px, 0)`;
  };

  const handlePointerLeave = () => {
    const el = btnRef.current;
    if (el) el.style.transform = '';
  };

  const classes = [
    styles.btn,
    styles[variant],
    styles[size],
    fullWidth ? styles.fullWidth : '',
    loading ? styles.loading : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      ref={btnRef}
      type={type}
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      {...props}
    >
      {loading ? (
        <span className={styles.spinner} aria-hidden="true" />
      ) : leftIcon ? (
        <span className={styles.icon} aria-hidden="true">{leftIcon}</span>
      ) : null}
      {children && <span className={styles.label}>{children}</span>}
      {!loading && rightIcon && (
        <span className={styles.icon} aria-hidden="true">{rightIcon}</span>
      )}
    </button>
  );
}
