import { getStoredApiKey } from './api';

export function getEventsWebSocketUrl() {
  const explicit = import.meta.env.VITE_WS_URL?.trim();
  const base = explicit
    ? explicit.replace(/\/+$/, '')
    : (() => {
        const apiBase = import.meta.env.VITE_API_BASE_URL?.trim();
        if (apiBase) {
          return `${apiBase.replace(/^http(s?):\/\//i, 'ws$1://').replace(/\/+$/, '')}/ws/events`;
        }
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        return `${proto}//${window.location.host}/ws/events`;
      })();

  const apiKey = getStoredApiKey();
  if (!apiKey) return base;
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}api_key=${encodeURIComponent(apiKey)}`;
}
