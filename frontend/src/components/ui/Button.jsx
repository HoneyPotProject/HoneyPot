// ── Button.jsx ────────────────────────────────────────────
// Arcade spring-pop button with tactile click burst animation via Motion.

import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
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
  onClick,
  ...props
}) {
  const [burstId, setBurstId] = useState(0);

  const classes = [
    styles.btn,
    styles[variant],
    styles[size],
    fullWidth ? styles.fullWidth : '',
    loading ? styles.loading : '',
    className,
  ].filter(Boolean).join(' ');

  const handleClick = (e) => {
    if (!disabled && !loading) {
      setBurstId((id) => id + 1);
    }
    if (onClick) onClick(e);
  };

  return (
    <motion.button
      type={type}
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading}
      onClick={handleClick}
      whileHover={disabled || loading ? undefined : { y: -2, scale: 1.025 }}
      whileTap={disabled || loading ? undefined : { scale: 0.94, x: 2, y: 2 }}
      transition={{ type: 'spring', stiffness: 550, damping: 22 }}
      {...props}
    >
      <AnimatePresence>
        {burstId > 0 && (
          <motion.span
            key={burstId}
            className={styles.clickBurst}
            aria-hidden="true"
            initial={{ scale: 0.3, opacity: 0.85 }}
            animate={{ scale: 1.9, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.42, ease: 'easeOut' }}
          />
        )}
      </AnimatePresence>

      {loading ? (
        <span className={styles.spinner} aria-hidden="true" />
      ) : leftIcon ? (
        <span className={styles.icon} aria-hidden="true">{leftIcon}</span>
      ) : null}
      {children && <span className={styles.label}>{children}</span>}
      {!loading && rightIcon && (
        <span className={styles.icon} aria-hidden="true">{rightIcon}</span>
      )}
    </motion.button>
  );
}
