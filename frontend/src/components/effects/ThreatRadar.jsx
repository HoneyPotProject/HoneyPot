// ── ThreatRadar.jsx ───────────────────────────────────────
// SVG/CSS 3D rotating radar that ripples ONLY on real incoming live events.

import { useEffect, useState } from 'react';
import { StatusDot } from '../primitives/StatusDot';
import styles from './ThreatRadar.module.css';

function hashToCoords(id = '') {
  let h = 0;
  for (let i = 0; i < id.length; i += 1) {
    h = (h * 31 + id.charCodeAt(i)) % 3600;
  }
  const angle = (h % 360) * (Math.PI / 180);
  const radiusPct = 18 + ((h >> 3) % 24);
  return {
    left: `${(50 + Math.cos(angle) * radiusPct).toFixed(1)}%`,
    top: `${(50 + Math.sin(angle) * radiusPct).toFixed(1)}%`,
  };
}

export function ThreatRadar({ latestLiveEvent, streamStatus = 'connecting' }) {
  const [pings, setPings] = useState([]);

  useEffect(() => {
    if (!latestLiveEvent?.event_id) return undefined;
    const coords = hashToCoords(latestLiveEvent.event_id);
    const sev = ['low', 'medium', 'high', 'critical'].includes(
      String(latestLiveEvent.severity || '').toLowerCase()
    )
      ? String(latestLiveEvent.severity).toLowerCase()
      : 'medium';

    const pingId = `${latestLiveEvent.event_id}-${Date.now()}`;
    const addFrame = requestAnimationFrame(() => {
      setPings((prev) => [
        ...prev.slice(-4),
        { id: pingId, sev, ...coords, ip: latestLiveEvent.source_ip },
      ]);
    });

    const timer = window.setTimeout(() => {
      setPings((prev) => prev.filter((p) => p.id !== pingId));
    }, 2200);

    return () => {
      cancelAnimationFrame(addFrame);
      window.clearTimeout(timer);
    };
  }, [latestLiveEvent]);

  const isConnected = streamStatus === 'connected';
  const statusLabel = latestLiveEvent
    ? `${String(latestLiveEvent.severity || '').toUpperCase()} · ${latestLiveEvent.source_ip}`
    : isConnected
      ? 'IDLE // LISTENING FOR LIVE EVENTS'
      : `STREAM ${String(streamStatus).toUpperCase()}`;

  return (
    <div className={styles.card}>
      <div className={styles.header}>
        <span className={styles.title}>SECTOR RADAR</span>
        <StatusDot status={isConnected ? 'connected' : streamStatus === 'reconnecting' ? 'reconnecting' : 'offline'} />
      </div>

      <div className={styles.stage} aria-hidden="true">
        <div className={styles.disc}>
          <div className={[styles.sweep, !isConnected ? styles.sweepIdle : ''].filter(Boolean).join(' ')} />
          <svg viewBox="0 0 100 100" className={styles.svgOverlay}>
            <circle cx="50" cy="50" r="16" fill="none" stroke="var(--tva-amber)" strokeOpacity="0.28" strokeWidth="0.9" />
            <circle cx="50" cy="50" r="32" fill="none" stroke="var(--tva-amber)" strokeOpacity="0.3" strokeWidth="0.9" strokeDasharray="3 2" />
            <circle cx="50" cy="50" r="46" fill="none" stroke="var(--tva-accent)" strokeOpacity="0.45" strokeWidth="1" />
            <line x1="50" y1="2" x2="50" y2="98" stroke="var(--tva-amber)" strokeOpacity="0.22" strokeWidth="0.8" />
            <line x1="2" y1="50" x2="98" y2="50" stroke="var(--tva-amber)" strokeOpacity="0.22" strokeWidth="0.8" />
          </svg>

          {pings.map((p) => (
            <span
              key={p.id}
              className={`${styles.ping} ${styles[`sev-${p.sev}`]}`}
              style={{ left: p.left, top: p.top }}
            >
              <span className={styles.pingDot} />
              <span className={styles.pingRipple} />
            </span>
          ))}
        </div>
      </div>

      <div className={styles.footerStatus} role="status" aria-live="polite">
        {statusLabel}
      </div>
    </div>
  );
}
