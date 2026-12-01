// ── StatCard.jsx ──────────────────────────────────────────
// 3D depth-layered KPI card built on TiltCard + AnimatedNumber.

import { TiltCard } from './TiltCard';
import { AnimatedNumber } from './AnimatedNumber';
import styles from './StatCard.module.css';

export function StatCard({
  label,
  value = 0,
  subtitle,
  icon: Icon,
  tone = 'medium',
  className = '',
}) {
  return (
    <TiltCard className={className}>
      <div className={styles.row}>
        {Icon && (
          <div className={[styles.iconLayer, styles[`tone-${tone}`]].join(' ')} aria-hidden="true">
            <Icon size={20} strokeWidth={2.2} />
          </div>
        )}
        <div className={styles.content}>
          <div className={styles.value}>
            <AnimatedNumber value={value} />
          </div>
          <div className={styles.label}>{label}</div>
          {subtitle && <div className={styles.subtitle}>{subtitle}</div>}
        </div>
      </div>
    </TiltCard>
  );
}
