// ── DashboardPage.jsx ─────────────────────────────────────
// HoneyPot Starfighter Threat Radar & SOC Dashboard

import { useState, useEffect, useCallback, useRef } from 'react';
import { apiRequest } from '../../services/api';
import { useEventStream } from '../../hooks/useEventStream';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import {
  LaserHorizonRule,
  PixelLabel,
  PixelStarship,
  RetroIconBox,
  TwinkleSparkle,
} from '../../components/space/SpaceArcadeOrnaments';
import { EventInspectorModal } from '../events/EventInspectorModal';
import {
  ShieldAlert,
  AlertOctagon,
  Users,
  Activity,
  Radio,
  RefreshCw,
  Terminal,
  Eye,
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
        return 'success';
    }
  };

  const statCards = [
    {
      label: 'Total Attacks Logged',
      value: stats.total_events || 0,
      Icon: ShieldAlert,
      tone: 'cyan',
      desc: `${stats.events_last_24h || 0} in last 24h`,
    },
    {
      label: 'Critical Threats',
      value: stats.critical_events || 0,
      Icon: AlertOctagon,
      tone: 'pink',
      desc: 'Immediate action required',
    },
    {
      label: 'High Severity',
      value: stats.high_severity_events || 0,
      Icon: Activity,
      tone: 'gold',
      desc: 'Exploitation attempts',
    },
    {
      label: 'Unique Attacker IPs',
      value: stats.unique_sources || 0,
      Icon: Users,
      tone: 'lime',
      desc: 'Distinct probe sources',
    },
  ];

  const selectedIndex = selectedEvent
    ? events.findIndex((e) => e.event_id === selectedEvent.event_id)
    : -1;

  const handleOpenRelated = async (eventId) => {
    const existing = events.find((e) => e.event_id === eventId);
    if (existing) {
      setSelectedEvent(existing);
      return;
    }
    try {
      const fetched = await apiRequest(`/api/events/${encodeURIComponent(eventId)}`);
      if (fetched) setSelectedEvent(fetched);
    } catch (err) {
      console.error('Failed to load related event:', err);
    }
  };

  return (
    <div className={styles.page}>
      {/* Starfighter Command Header */}
      <section className={styles.welcome}>
        <div className={styles.welcomeText}>
          <div className={styles.welcomeTitleRow}>
            <PixelStarship size={24} />
            <RetroIconBox tone="cyan" size="sm">
              <Radio size={15} strokeWidth={2.5} />
            </RetroIconBox>
            <h2 className={`${styles.greeting} hud-title-text`}>STARBASE DECOY ACTIVE</h2>
            <TwinkleSparkle size={16} />
            <span className={styles.blinkNotice}>
              <span className="blink-arcade">[RADAR ON]</span> SENSOR // 8080
            </span>
          </div>
          <p className={styles.subtitle}>
            Scanning inbound sector traffic on <strong>port 8080</strong>. Hostile payloads are trapped and logged.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
          <Button
            variant="secondary"
            size="md"
            onClick={() => fetchData(true)}
            leftIcon={<RefreshCw size={15} strokeWidth={2.5} className={refreshing ? 'spinner' : ''} />}
          >
            {refreshing ? 'Scanning...' : 'Scan Now'}
          </Button>
        </div>
      </section>

      <LaserHorizonRule />

      {/* Top Stat Cards with Engine-H3 Style Chunky Icon Blocks */}
      <section aria-label="Stats" className={styles.statsGrid}>
        {statCards.map((card) => (
          <Card key={card.label} className={styles.statCard} hover>
            <RetroIconBox tone={card.tone} size="lg">
              <card.Icon size={22} strokeWidth={2.5} />
            </RetroIconBox>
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
          <div className={styles.distHeader}>
            <h3 className={styles.distTitle}>Hostile Vectors Intercepted</h3>
            <PixelLabel>VECTOR.DIST</PixelLabel>
          </div>
          <div className={styles.distList}>
            {Object.entries(stats.category_distribution).map(([cat, count]) => (
              <div key={cat} className={styles.distChip}>
                <span className={styles.distCat}>{cat.replace(/_/g, ' ').toUpperCase()}</span>
                <Badge variant="primary">{count}</Badge>
              </div>
            ))}
          </div>
        </Card>
      )}

      <LaserHorizonRule />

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
              <RetroIconBox tone="gold" size="lg">
                <Terminal size={26} strokeWidth={2.5} />
              </RetroIconBox>
              <p style={{ fontWeight: 800, color: 'var(--black)' }}>No hostile probes captured yet.</p>
              <p style={{ fontSize: '0.85rem' }}>
                Run <code>python scripts/simulate_attacks.py</code> in your terminal to launch test probes.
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
                    <th>Method &amp; Target</th>
                    <th>Timestamp</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {events.map((evt) => (
                    <tr
                      key={evt.event_id}
                      className={styles.tableRow}
                      onClick={() => setSelectedEvent(evt)}
                    >
                      <td>
                        <Badge variant={getSeverityBadgeVariant(evt.severity)} dot>
                          {evt.severity?.toUpperCase()}
                        </Badge>
                      </td>
                      <td>
                        <strong style={{ fontSize: '0.84rem', textTransform: 'uppercase' }}>
                          {evt.attack_category?.replace(/_/g, ' ')}
                        </strong>
                      </td>
                      <td>
                        <code className={styles.ipCode}>{evt.source_ip}</code>
                      </td>
                      <td>
                        <span className={styles.methodTag}>{evt.method}</span>
                        <code className={styles.pathCode}>
                          {evt.path?.length > 40 ? evt.path.slice(0, 40) + '...' : evt.path}
                        </code>
                      </td>
                      <td className={styles.updatedAt}>
                        {new Date(evt.timestamp).toLocaleTimeString()}
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setSelectedEvent(evt)}
                          leftIcon={<Eye size={14} strokeWidth={2.5} />}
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

      {/* Immersive Forensic Inspector */}
      <EventInspectorModal
        event={selectedEvent}
        isOpen={Boolean(selectedEvent)}
        onClose={() => setSelectedEvent(null)}
        hasPrev={selectedIndex > 0}
        hasNext={selectedIndex >= 0 && selectedIndex < events.length - 1}
        onPrev={() => selectedIndex > 0 && setSelectedEvent(events[selectedIndex - 1])}
        onNext={() =>
          selectedIndex >= 0 &&
          selectedIndex < events.length - 1 &&
          setSelectedEvent(events[selectedIndex + 1])
        }
        onSelectRelated={handleOpenRelated}
      />
    </div>
  );
}
