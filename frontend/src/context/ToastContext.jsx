import { useCallback, useState } from 'react';
import { CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { ToastContext } from './toastContextValue';

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    ({ type = 'info', title, message = '' }) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, title, message }]);
      window.setTimeout(() => {
        dismiss(id);
      }, 3600);
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <div
        aria-live="polite"
        style={{
          position: 'fixed',
          bottom: '1.1rem',
          right: '1.1rem',
          zIndex: 80,
          display: 'flex',
          flexDirection: 'column',
          gap: '0.55rem',
          width: 'min(340px, calc(100vw - 2rem))',
          pointerEvents: 'none',
        }}
      >
        {toasts.map((t) => {
          const border =
            t.type === 'error'
              ? 'var(--sev-critical-border)'
              : t.type === 'success'
                ? 'rgba(16, 185, 129, 0.45)'
                : 'var(--border-strong)';
          const accent =
            t.type === 'error'
              ? 'var(--sev-critical)'
              : t.type === 'success'
                ? 'var(--accent-emerald)'
                : 'var(--accent-primary)';
          const Icon = t.type === 'error' ? XCircle : t.type === 'success' ? CheckCircle2 : Info;
          return (
            <div
              key={t.id}
              className="row-expand"
              style={{
                pointerEvents: 'auto',
                background: 'rgba(11, 16, 38, 0.96)',
                backdropFilter: 'blur(12px)',
                border: `1px solid ${border}`,
                borderLeft: `4px solid ${accent}`,
                borderRadius: 11,
                padding: '0.72rem 0.85rem',
                boxShadow: '0 14px 32px rgba(0, 0, 0, 0.55)',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '0.6rem',
              }}
            >
              <Icon size={17} style={{ color: accent, flexShrink: 0, marginTop: 2 }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                  {t.title}
                </div>
                {t.message && (
                  <div style={{ fontSize: '0.77rem', color: 'var(--text-secondary)' }}>
                    {t.message}
                  </div>
                )}
              </div>
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                style={{ padding: 2, minHeight: 24 }}
                onClick={() => dismiss(t.id)}
                aria-label="Dismiss notification"
              >
                <X size={14} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
