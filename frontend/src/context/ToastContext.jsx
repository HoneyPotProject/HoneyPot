import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ToastContext } from './toastContext';

const DEFAULT_DURATION = 3200;
const MAX_TOASTS = 4;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());
  const seqRef = useRef(0);

  const dismissToast = useCallback((id) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const pushToast = useCallback(
    ({ type = 'info', title, message, duration = DEFAULT_DURATION }) => {
      seqRef.current += 1;
      const id = `toast-${Date.now()}-${seqRef.current}`;
      const entry = {
        id,
        type,
        title: title ? String(title) : '',
        message: message ? String(message) : '',
      };

      setToasts((prev) => {
        const next = [...prev, entry];
        if (next.length > MAX_TOASTS) {
          const removed = next.slice(0, next.length - MAX_TOASTS);
          removed.forEach((r) => {
            const t = timersRef.current.get(r.id);
            if (t) {
              window.clearTimeout(t);
              timersRef.current.delete(r.id);
            }
          });
          return next.slice(next.length - MAX_TOASTS);
        }
        return next;
      });

      if (duration > 0) {
        const timer = window.setTimeout(() => {
          dismissToast(id);
        }, duration);
        timersRef.current.set(id, timer);
      }

      return id;
    },
    [dismissToast]
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
    };
  }, []);

  const value = useMemo(
    () => ({ toasts, pushToast, dismissToast }),
    [toasts, pushToast, dismissToast]
  );

  return <ToastContext.Provider value={value}>{children}</ToastContext.Provider>;
}
