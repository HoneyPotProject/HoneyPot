// ── GlassPanel.jsx ────────────────────────────────────────
// Translucent dark-first glass panel with 1px gradient rim and elevation levels.

import styles from './GlassPanel.module.css';

export function GlassPanel({
  as = 'div',
  elevation = 2,
  padding = 'md',
  interactive = false,
  className = '',
  children,
  ...props
}) {
  const Tag = as;
  const classes = [
    styles.panel,
    styles[`elev-${elevation}`],
    styles[`pad-${padding}`],
    interactive ? styles.interactive : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <Tag className={classes} {...props}>
      {children}
    </Tag>
  );
}
