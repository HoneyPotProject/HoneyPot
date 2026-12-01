// ── Card.jsx ──────────────────────────────────────────────
// Motion-powered tactical card with scroll-reveal pop & hover lift.

import { motion } from 'motion/react';
import styles from './Card.module.css';

export function Card({
  children,
  className = '',
  hover = false,
  padding = 'md',
  animateOnScroll = true,
  ...props
}) {
  return (
    <motion.div
      className={[
        styles.card,
        hover ? styles.hover : '',
        styles[`pad-${padding}`],
        className,
      ].filter(Boolean).join(' ')}
      initial={animateOnScroll ? { opacity: 0, y: 16, scale: 0.985 } : false}
      whileInView={animateOnScroll ? { opacity: 1, y: 0, scale: 1 } : undefined}
      viewport={animateOnScroll ? { once: true, amount: 0.08 } : undefined}
      whileHover={hover ? { y: -3, scale: 1.012 } : undefined}
      transition={{ type: 'spring', stiffness: 360, damping: 26 }}
      {...props}
    >
      {children}
    </motion.div>
  );
}
