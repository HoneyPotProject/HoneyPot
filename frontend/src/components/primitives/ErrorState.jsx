// ── ErrorState.jsx ────────────────────────────────────────
// Honest error state with optional retry action.

import { AlertTriangle } from 'lucide-react';
import styles from './ErrorState.module.css';

export function ErrorState({
  title = 'Telemetry request failed',
  message = 'Unable to reach the backend service.',
  onRetry,
  retryLabel = 'Retry',
}) {
  return (
    <div className={styles.wrap} role="alert">
      <div className={styles.left}>
        <div className={styles.iconWrap} aria-hidden="true">
          <AlertTriangle size={18} strokeWidth={2.2} />
        </div>
        <div>
          <div className={styles.title}>{title}</div>
          <div className={styles.message}>{message}</div>
        </div>
      </div>

      {onRetry && (
        <button type="button" className={styles.retryBtn} onClick={onRetry}>
          {retryLabel}
        </button>
      )}
    </div>
  );
}
