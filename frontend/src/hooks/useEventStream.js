import { useCallback, useEffect, useRef, useState } from 'react';
import { getEventsWebSocketUrl } from '../services/websocket';

const MAX_BUFFER = 200;

export function useEventStream({ enabled = true, onEvent, onReconnect } = {}) {
  const [status, setStatus] = useState('connecting');
  const [paused, setPaused] = useState(false);
  const [events, setEvents] = useState([]);
  const [reconnectCount, setReconnectCount] = useState(0);

  const wsRef = useRef(null);
  const timerRef = useRef(null);
  const attemptRef = useRef(0);
  const hadConnectionRef = useRef(false);
  const pausedRef = useRef(paused);
  const onEventRef = useRef(onEvent);
  const onReconnectRef = useRef(onReconnect);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    onReconnectRef.current = onReconnect;
  }, [onReconnect]);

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
        if (wasReconnect && onReconnectRef.current) {
          onReconnectRef.current();
        }
      };

      ws.onmessage = (msg) => {
        if (cancelled) return;
        try {
          const payload = JSON.parse(msg.data);
          if (payload?.type === 'security_event' && payload.data) {
            if (!pausedRef.current) {
              setEvents((prev) => {
                const seen = new Set(prev.map((e) => e.event_id));
                if (seen.has(payload.data.event_id)) return prev;
                return [payload.data, ...prev].slice(0, MAX_BUFFER);
              });
            }
            if (onEventRef.current) {
              onEventRef.current(payload.data);
            }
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
  }, [enabled]);

  const clearEvents = useCallback(() => setEvents([]), []);

  return {
    status: enabled ? status : 'offline',
    paused,
    setPaused,
    events,
    reconnectCount,
    clearEvents,
  };
}
