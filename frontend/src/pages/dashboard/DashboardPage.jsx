// ── DashboardPage.jsx ─────────────────────────────────────
// HoneyPot Security Operations Center (SOC) Dashboard

import { useState, useEffect, useCallback, useRef } from 'react';
import { apiRequest } from '../../services/api';
import { useEventStream } from '../../hooks/useEventStream';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { GelOrb, LensFlareDivider, PixelLabel } from '../../components/y2k/Y2KOrnaments';
import {
  ShieldAlert,
  AlertOctagon,
  Users,
  Activity,
  Radio,
  RefreshCw,
  Terminal,
} from 'lucide-react';
import styles from './DashboardPage.module.css';

export function DashboardPage() {
  const [stats, setStats] = useState({
    total_events: 0,
    unique_sources: 0,
    critical_events: 0,
    high_severity_events: 0,
    events_last_24h: 0,
    enabled_detectors: 9,
    category_distribution: {},
    severity_distribution: {},
  });
  const [events, setEvents] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const seenIdsRef = useRef(new Set());
  const syncTimerRef = useRef(null);

  const fetchData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const [statsRes, eventsRes] = await Promise.all([
        apiRequest('/api/statistics').catch(() => null),
        apiRequest('/api/events?page=1&page_size=15&sort_by=timestamp&sort_dir=desc').catch(() => null),
      ]);

      if (statsRes) setStats(statsRes);
      if (eventsRes && eventsRes.events) {
        for (const evt of eventsRes.events) {
          if (evt?.event_id) seenIdsRef.current.add(evt.event_id);
        }
        if (seenIdsRef.current.size > 500) {
          seenIdsRef.current = new Set(Array.from(seenIdsRef.current).slice(-250));
        }
        setEvents(eventsRes.events);
      }
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
    } finally {
      setRefreshing(false);
    }
  }, []);

  const handleLiveEvent = useCallback(
    (incoming) => {
      if (!incoming?.event_id || seenIdsRef.current.has(incoming.event_id)) return;
      seenIdsRef.current.add(incoming.event_id);
      if (seenIdsRef.current.size > 500) {
        seenIdsRef.current = new Set(Array.from(seenIdsRef.current).slice(-250));
      }

      setEvents((prev) => {
        if (prev.some((e) => e.event_id === incoming.event_id)) return prev;
        return [incoming, ...prev].slice(0, 15);
      });

      const sev = incoming.severity?.toLowerCase();
      const cat = incoming.attack_category;
      setStats((prev) => ({
        ...prev,
        total_events: (prev.total_events || 0) + 1,
        events_last_24h: (prev.events_last_24h || 0) + 1,
        critical_events: (prev.critical_events || 0) + (sev === 'critical' ? 1 : 0),
        high_severity_events: (prev.high_severity_events || 0) + (sev === 'high' ? 1 : 0),
        category_distribution: cat
          ? {
              ...(prev.category_distribution || {}),
              [cat]: ((prev.category_distribution || {})[cat] || 0) + 1,
            }
          : prev.category_distribution,
      }));

      // Sync exact server stats (e.g., unique_sources) after a short debounce.
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = window.setTimeout(() => {
        fetchData(false);
      }, 600);
    },
    [fetchData]
  );

  const { status: streamStatus } = useEventStream({
    enabled: true,
    onEvent: handleLiveEvent,
    onReconnect: () => fetchData(false),
  });

  // Initial fetch and fallback polling when WebSocket is disconnected
  useEffect(() => {
    Promise.resolve().then(() => fetchData(false));
    const interval = setInterval(
      () => {
        fetchData(false);
      },
      streamStatus === 'connected' ? 15000 : 3000
    );
    return () => {
      clearInterval(interval);
      if (syncTimerRef.current) {
        window.clearTimeout(syncTimerRef.current);
      }
    };
  }, [fetchData, streamStatus]);

  const getSeverityBadgeVariant = (severity) => {
    switch (severity?.toLowerCase()) {
      case 'critical':
        return 'danger';
      case 'high':
        return 'warning';
      case 'medium':
        return 'info';
      default:
        return 'neutral';
    }
  };

  const statCards = [
    {
      label: 'Total Attacks Logged',
      value: stats.total_events || 0,
      Icon: ShieldAlert,
      desc: `${stats.events_last_24h || 0} in last 24h`,
    },
    {
      label: 'Critical Threats',
      value: stats.critical_events || 0,
      Icon: AlertOctagon,
      desc: 'Immediate action required',
    },
    {
      label: 'High Severity',
      value: stats.high_severity_events || 0,
      Icon: Activity,
      desc: 'Exploitation attempts',
    },
    {
      label: 'Unique Attacker IPs',
      value: stats.unique_sources || 0,
      Icon: Users,
      desc: 'Distinct probe sources',
    },
  ];

  return (
    <div className={styles.page}>
      {/* Decoy Status Header */}
      <section className={styles.welcome}>
        <div className={styles.welcomeText}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <GelOrb size={20} />
            <Radio size={18} color="#00EEFF" />
            <h2 className={`${styles.greeting} y2k-chrome-text`}>HONEYPOT DECOY ACTIVE</h2>
            <span className={styles.blinkNotice}>SENSOR // ONLINE</span>
          </div>
          <p className={styles.subtitle}>
            Listening for unauthorized probes on <strong>port 8080</strong>. All attacks are safely trapped and recorded.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <Button
            variant="primary"
            size="md"
            onClick={() => fetchData(true)}
            leftIcon={<RefreshCw size={15} className={refreshing ? 'spinner' : ''} />}
          >
            {refreshing ? 'Refreshing...' : 'Live Refresh'}
          </Button>
        </div>
      </section>

      <LensFlareDivider />

      {/* Top Stat Cards */}
      <section aria-label="Stats" className={styles.statsGrid}>
        {statCards.map((card) => (
          <Card key={card.label} className={styles.statCard} hover>
            <div className={styles.statIconWrap}>
              <card.Icon size={20} strokeWidth={2.5} aria-hidden="true" />
            </div>
            <div>
              <div className={styles.statValue}>{card.value}</div>
              <div className={styles.statLabel}>{card.label}</div>
              <div className={styles.statDesc}>{card.desc}</div>
            </div>
          </Card>
        ))}
      </section>

      {/* Attack Categories Distribution */}
      {stats.category_distribution && Object.keys(stats.category_distribution).length > 0 && (
        <Card>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px', gap: '8px', flexWrap: 'wrap' }}>
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '0.85rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#07102B' }}>
              Attacks by Category
            </h3>
            <PixelLabel>VECTOR.DIST</PixelLabel>
          </div>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            {Object.entries(stats.category_distribution).map(([cat, count]) => (
              <div
                key={cat}
                style={{
                  border: '1.5px solid #96AAC4',
                  borderRadius: '999px',
                  padding: '5px 12px',
                  background: 'var(--chrome-surface)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  boxShadow: '0 2px 6px rgba(3, 10, 32, 0.15)',
                }}
              >
                <span style={{ fontWeight: 700, fontSize: '0.78rem', fontFamily: 'var(--font-display)', color: '#07102B' }}>{cat.toUpperCase()}</span>
                <Badge variant="primary">{count}</Badge>
              </div>
            ))}
          </div>
        </Card>
      )}

      <LensFlareDivider />

      {/* Recent Attacks Stream Table */}
      <section className={styles.recentSection}>
        <div className={styles.sectionHeader}>
          <h2 className={styles.sectionTitle}>Recent Intercepted Attacks</h2>
          <span className={styles.streamStatus}>
            {streamStatus === 'connected'
              ? 'LIVE WEBSOCKET STREAM // ACTIVE'
              : 'POLLING // 3S INTERVAL'}
          </span>
        </div>

        <Card padding="none" className={styles.tableCard}>
          {events.length === 0 ? (
            <div className={styles.empty}>
              <div className={styles.emptyIcon}>
                <Terminal size={28} strokeWidth={2} />
              </div>
              <p style={{ fontWeight: 700, color: 'var(--black)' }}>No attacks captured yet.</p>
              <p style={{ fontSize: '0.85rem' }}>
                Run <code>python scripts/simulate_attacks.py</code> in your terminal to send harmless test probes to port 8000!
              </p>
            </div>
          ) : (
            <div className={styles.tableWrap} role="region" aria-label="Recent attacks table">
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Severity</th>
                    <th>Category</th>
                    <th>Attacker IP</th>
                    <th>Method & Target</th>
                    <th>Timestamp</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {events.map((evt) => (
                    <tr key={evt.event_id} className={styles.tableRow}>
                      <td>
                        <Badge variant={getSeverityBadgeVariant(evt.severity)}>
                          {evt.severity?.toUpperCase()}
                        </Badge>
                      </td>
                      <td>
                        <strong style={{ fontSize: '0.85rem' }}>
                          {evt.attack_category}
                        </strong>
                      </td>
                      <td>
                        <code style={{ background: '#E8F0FA', padding: '3px 8px', borderRadius: '6px', border: '1px solid #96AAC4', fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                          {evt.source_ip}
                        </code>
                      </td>
                      <td>
                        <span style={{ fontWeight: 700, marginRight: '6px', fontFamily: 'var(--font-mono)', color: '#0B5FFF' }}>{evt.method}</span>
                        <code style={{ fontSize: '0.82rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                          {evt.path?.length > 40 ? evt.path.slice(0, 40) + '...' : evt.path}
                        </code>
                      </td>
                      <td className={styles.updatedAt}>
                        {new Date(evt.timestamp).toLocaleTimeString()}
                      </td>
                      <td>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setSelectedEvent(evt)}
                        >
                          Inspect
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </section>

      {/* Attack Detail Modal */}
      {selectedEvent && (
        <Modal
          isOpen={Boolean(selectedEvent)}
          onClose={() => setSelectedEvent(null)}
          title={`Attack Evidence — ${selectedEvent.attack_category}`}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '0.9rem' }}>
            <div>
              <strong>Event ID:</strong> <code>{selectedEvent.event_id}</code>
            </div>
            <div>
              <strong>Source IP:</strong> <code>{selectedEvent.source_ip}</code>
            </div>
            <div>
              <strong>Full Request Target:</strong>{' '}
              <code style={{ wordBreak: 'break-all' }}>{selectedEvent.method} {selectedEvent.path}</code>
            </div>
            <div>
              <strong>Severity & Confidence:</strong>{' '}
              <Badge variant={getSeverityBadgeVariant(selectedEvent.severity)}>
                {selectedEvent.severity} ({Math.round((selectedEvent.confidence || 0) * 100)}%)
              </Badge>
            </div>
            <div>
              <strong>Detection Reasons:</strong>
              <ul style={{ margin: '6px 0 0 16px', padding: 0 }}>
                {(selectedEvent.detection_reasons || []).map((reason, idx) => (
                  <li key={idx}>{reason}</li>
                ))}
              </ul>
            </div>
            <div>
              <strong>Captured Evidence:</strong>
              <pre
                style={{
                  background: 'var(--black)',
                  color: 'var(--lime, #4ade80)',
                  padding: '12px',
                  borderRadius: '6px',
                  overflowX: 'auto',
                  fontSize: '0.8rem',
                  maxHeight: '180px',
                  marginTop: '6px',
                }}
              >
                {JSON.stringify(selectedEvent.evidence, null, 2)}
              </pre>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
