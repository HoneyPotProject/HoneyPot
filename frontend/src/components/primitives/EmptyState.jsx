// ── EmptyState.jsx ────────────────────────────────────────
// Honest empty state with subtle animated radar illustration.

import { Radar } from 'lucide-react';
import styles from './EmptyState.module.css';

export function EmptyState({
  icon: Icon = Radar,
  title = 'No telemetry recorded',
  description = 'Waiting for incoming events from the honeypot listener.',
  action = null,
}) {
  return (
    <div className={styles.wrap} role="status">
      <div className={styles.radarWrap} aria-hidden="true">
        <span className={styles.radarRing} />
        <Icon size={26} strokeWidth={1.9} />
      </div>
      <h3 className={styles.title}>{title}</h3>
      {description && <p className={styles.description}>{description}</p>}
      {action && <div className={styles.actions}>{action}</div>}
    </div>
  );
}
