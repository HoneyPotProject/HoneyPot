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
                ? '#a7f3d0'
                : 'var(--sev-info-border)';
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
              style={{
                pointerEvents: 'auto',
                background: '#ffffff',
                border: `1px solid ${border}`,
                borderLeft: `4px solid ${accent}`,
                borderRadius: 10,
                padding: '0.7rem 0.85rem',
                boxShadow: '0 10px 26px rgba(15, 23, 42, 0.12)',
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
                style={{ padding: 2 }}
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
