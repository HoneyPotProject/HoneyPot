// ── StatCard.jsx ──────────────────────────────────────────
// 3D depth-layered KPI card with optional real-metric 3D flip.

import { useState } from 'react';
import { Repeat } from 'lucide-react';
import { TiltCard } from './TiltCard';
import { AnimatedNumber } from './AnimatedNumber';
import styles from './StatCard.module.css';

export function StatCard({
  label,
  value = 0,
  subtitle,
  icon: Icon,
  tone = 'medium',
  backMetric = null,
  className = '',
}) {
  const [flipped, setFlipped] = useState(false);
  const canFlip = Boolean(backMetric);

  const handleToggle = () => {
    if (canFlip) setFlipped((f) => !f);
  };

  return (
    <div
      className={[styles.flipWrap, className].filter(Boolean).join(' ')}
      onClick={canFlip ? handleToggle : undefined}
      onKeyDown={
        canFlip
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleToggle();
              }
            }
          : undefined
      }
      role={canFlip ? 'button' : undefined}
      tabIndex={canFlip ? 0 : undefined}
      aria-pressed={canFlip ? flipped : undefined}
      aria-label={canFlip ? `${label}: ${value}. Press to view ${backMetric.label}` : undefined}
      style={canFlip ? { cursor: 'pointer' } : undefined}
    >
      <div className={[styles.flipInner, flipped ? styles.flipped : ''].filter(Boolean).join(' ')}>
        <div className={styles.face}>
          <TiltCard>
            {canFlip && (
              <span className={styles.flipHint} aria-hidden="true">
                <Repeat size={10} /> FLIP
              </span>
            )}
            <div className={styles.row}>
              {Icon && (
                <div className={[styles.iconLayer, styles[`tone-${tone}`]].join(' ')} aria-hidden="true">
                  <Icon size={20} strokeWidth={2.4} />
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
        </div>

        {canFlip && (
          <div className={styles.faceBack} aria-hidden={!flipped}>
            <TiltCard>
              <span className={styles.flipHint} aria-hidden="true">
                <Repeat size={10} /> BACK
              </span>
              <div className={styles.row}>
                {Icon && (
                  <div className={[styles.iconLayer, styles[`tone-${tone}`]].join(' ')} aria-hidden="true">
                    <Icon size={20} strokeWidth={2.4} />
                  </div>
                )}
                <div className={styles.content}>
                  <div className={styles.value}>
                    <AnimatedNumber value={backMetric.value} />
                  </div>
                  <div className={styles.label}>{backMetric.label}</div>
                  {backMetric.subtitle && <div className={styles.subtitle}>{backMetric.subtitle}</div>}
                </div>
              </div>
            </TiltCard>
          </div>
        )}
      </div>
    </div>
  );
}
