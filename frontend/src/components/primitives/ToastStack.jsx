import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useToast } from '../../hooks/useToast';
import styles from './ToastStack.module.css';

const TYPE_META = {
  success: { icon: CheckCircle2, className: styles.typeSuccess },
  warning: { icon: AlertTriangle, className: styles.typeWarning },
  error: { icon: XCircle, className: styles.typeError },
  info: { icon: Info, className: styles.typeInfo },
};

export function ToastStack() {
  const { toasts, dismissToast } = useToast();

  if (!toasts || toasts.length === 0) return null;

  return (
    <div className={styles.stack} role="region" aria-label="Notifications" aria-live="polite">
      {toasts.map((toast) => {
        const meta = TYPE_META[toast.type] || TYPE_META.info;
        const Icon = meta.icon;
        return (
          <div key={toast.id} className={`${styles.toast} ${meta.className}`} role="status">
            <span className={styles.iconWrap} aria-hidden="true">
              <Icon size={15} />
            </span>
            <div className={styles.body}>
              {toast.title ? <div className={styles.title}>{toast.title}</div> : null}
              {toast.message ? <div className={styles.message}>{toast.message}</div> : null}
            </div>
            <button
              type="button"
              className={styles.closeBtn}
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
            >
              <X size={13} aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
