import { useContext } from 'react';
import { ToastContext } from '../context/toastContext';

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      toasts: [],
      pushToast: () => null,
      dismissToast: () => {},
    };
  }
  return ctx;
}
