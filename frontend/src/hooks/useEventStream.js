// ── useEventStream.js ─────────────────────────────────────
// React hook that subscribes to /ws/events with auto-reconnect.

import { useEffect, useRef, useState } from 'react';
import { getEventsWebSocketUrl } from '../services/websocket';

const MAX_RECONNECT_DELAY_MS = 15000;

/**
 * Subscribe to real-time security events over WebSocket.
 *
 * @param {object} options
 * @param {boolean} [options.enabled=true] Whether the live stream should stay connected
 * @param {(eventData: object) => void} [options.onEvent] Called whenever a security_event arrives
 * @param {() => void} [options.onReconnect] Called after reconnecting following a drop
 */
export function useEventStream({ enabled = true, onEvent, onReconnect } = {}) {
  const [connectionState, setConnectionState] = useState('connecting');
  const [lastEventAt, setLastEventAt] = useState(null);

  const onEventRef = useRef(onEvent);
  const onReconnectRef = useRef(onReconnect);

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    onReconnectRef.current = onReconnect;
  }, [onReconnect]);

  useEffect(() => {
    if (!enabled) {
      return undefined;
    }

    let disposed = false;
    let socket = null;
    let reconnectTimer = null;
    let attempt = 0;
    let hasConnectedBefore = false;

    const updateState = (next) => {
      if (!disposed) {
        setConnectionState(next);
      }
    };

    const connect = () => {
      if (disposed) return;

      Promise.resolve().then(() => {
        updateState(attempt > 0 ? 'reconnecting' : 'connecting');
      });

      try {
        socket = new WebSocket(getEventsWebSocketUrl());
      } catch {
        scheduleReconnect();
        return;
      }

      socket.onopen = () => {
        if (disposed) {
          socket.close();
          return;
        }
        const reconnected = hasConnectedBefore;
        hasConnectedBefore = true;
        attempt = 0;
        updateState('connected');
        if (reconnected) {
          onReconnectRef.current?.();
        }
      };

      socket.onmessage = (msgEvent) => {
        if (disposed) return;
        try {
          const payload = JSON.parse(msgEvent.data);
          if (payload?.type === 'security_event' && payload.data) {
            setLastEventAt(Date.now());
            onEventRef.current?.(payload.data);
          } else if (payload?.type === 'ping' && socket?.readyState === WebSocket.OPEN) {
            socket.send('pong');
          }
        } catch {
          // Ignore malformed frames so the stream remains resilient.
        }
      };

      socket.onerror = () => {
        // onclose handles reconnect transitions consistently.
      };

      socket.onclose = (closeEvent) => {
        if (disposed) return;
        if (closeEvent.code === 4001) {
          updateState('unauthorized');
          return;
        }
        scheduleReconnect();
      };
    };

    const scheduleReconnect = () => {
      if (disposed) return;
      updateState('reconnecting');
      const delay = Math.min(1000 * 2 ** attempt, MAX_RECONNECT_DELAY_MS);
      attempt += 1;
      reconnectTimer = window.setTimeout(connect, delay);
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
      }
      if (
        socket &&
        (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)
      ) {
        socket.close(1000, 'Client unmounted');
      }
    };
  }, [enabled]);

  return {
    status: enabled ? connectionState : 'disconnected',
    lastEventAt,
  };
}
