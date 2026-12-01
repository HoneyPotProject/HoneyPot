// ── websocket.js ──────────────────────────────────────────
// Helpers for resolving the backend WebSocket URL in dev and prod.

/**
 * Resolve the WebSocket URL for /ws/events.
 *
 * Priority:
 * 1. Explicit VITE_WS_URL
 * 2. Derived from VITE_API_BASE_URL (http -> ws, https -> wss)
 * 3. Same-origin window.location host (uses Vite dev proxy /ws)
 */
export function getEventsWebSocketUrl() {
  const explicitWsUrl = import.meta.env.VITE_WS_URL?.trim();
  if (explicitWsUrl) {
    return explicitWsUrl;
  }

  const apiBase = import.meta.env.VITE_API_BASE_URL?.trim();
  if (apiBase) {
    const wsBase = apiBase.replace(/^http(s?):\/\//i, 'ws$1://').replace(/\/+$/, '');
    return `${wsBase}/ws/events`;
  }

  const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${wsProtocol}//${window.location.host}/ws/events`;
}
