import { useCallback, useEffect, useRef, useState } from 'react';
import { StreamContext } from './streamContextValue';
import { getEventsWebSocketUrl } from '../services/websocket';

const MAX_BUFFER = 200;

export function StreamProvider({ enabled = true, children }) {
  const [status, setStatus] = useState('connecting');
  const [paused, setPaused] = useState(false);
  const [events, setEvents] = useState([]);
  const [reconnectCount, setReconnectCount] = useState(0);
  const [connectNonce, setConnectNonce] = useState(0);

  const wsRef = useRef(null);
  const timerRef = useRef(null);
  const attemptRef = useRef(0);
  const hadConnectionRef = useRef(false);
  const pausedRef = useRef(paused);
  const listenersRef = useRef(new Set());

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  const subscribe = useCallback((fn) => {
    listenersRef.current.add(fn);
    return () => {
      listenersRef.current.delete(fn);
    };
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;

    function connect() {
      if (cancelled) return;
      const url = getEventsWebSocketUrl();
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        if (cancelled) return;
        const wasReconnect = hadConnectionRef.current;
        hadConnectionRef.current = true;
        attemptRef.current = 0;
        setStatus('live');
        if (wasReconnect) {
          listenersRef.current.forEach((fn) => fn({ type: 'reconnect' }));
        }
      };

      ws.onmessage = (msg) => {
        if (cancelled) return;
        try {
          const payload = JSON.parse(msg.data);
          if (payload?.type === 'security_event' && payload.data) {
            if (!pausedRef.current) {
              setEvents((prev) => {
                if (prev.some((e) => e.event_id === payload.data.event_id)) return prev;
                return [payload.data, ...prev].slice(0, MAX_BUFFER);
              });
            }
            listenersRef.current.forEach((fn) => fn({ type: 'event', data: payload.data }));
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        if (cancelled) return;
        attemptRef.current += 1;
        setReconnectCount((c) => c + 1);
        setStatus('reconnecting');
        const delay = Math.min(15000, 1000 * 2 ** Math.min(attemptRef.current - 1, 4));
        timerRef.current = window.setTimeout(connect, delay);
      };

      ws.onerror = () => {
        ws.close();
      };
    }

    connect();

    return () => {
      cancelled = true;
      if (timerRef.current) window.clearTimeout(timerRef.current);
      if (wsRef.current) wsRef.current.close();
    };
  }, [enabled, connectNonce]);

  const clearEvents = useCallback(() => setEvents([]), []);
  const reconnectNow = useCallback(() => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    attemptRef.current = 0;
    if (wsRef.current) wsRef.current.close();
    setConnectNonce((n) => n + 1);
  }, []);

  return (
    <StreamContext.Provider
      value={{
        status: enabled ? status : 'offline',
        paused,
        setPaused,
        events,
        reconnectCount,
        clearEvents,
        reconnectNow,
        subscribe,
      }}
    >
      {children}
    </StreamContext.Provider>
  );
}
