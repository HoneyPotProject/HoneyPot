// ── DashboardPage.jsx ─────────────────────────────────────
// Dark-first Space SOC Dashboard with 12-col grid & honest telemetry states.

import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertOctagon,
  Eye,
  RefreshCw,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { apiRequest } from '../../services/api';
import { useEventStream } from '../../hooks/useEventStream';
import { useToast } from '../../hooks/useToast';
import { navigateWithTransition } from '../../utils/viewTransition';
import { truncate } from '../../utils/formatters';
import { Button } from '../../components/ui/Button';
import { ThreatRadar } from '../../components/effects/ThreatRadar';
import {
  EmptyState,
  ErrorState,
  GlassPanel,
  SeverityBadge,
  Skeleton,
  StatCard,
  StatusDot,
} from '../../components/primitives';
import { EventInspectorModal } from '../events/EventInspectorModal';
import styles from './DashboardPage.module.css';

export function DashboardPage() {
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const [stats, setStats] = useState(null);
  const [events, setEvents] = useState([]);
  const [latestLiveEvent, setLatestLiveEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [selectedEvent, setSelectedEvent] = useState(null);
  const seenIdsRef = useRef(new Set());
  const syncTimerRef = useRef(null);

  const fetchData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    setLoadError('');
    try {
      const [statsRes, eventsRes] = await Promise.all([
        apiRequest('/api/statistics'),
        apiRequest('/api/events?page=1&page_size=15&sort_by=timestamp&sort_dir=desc'),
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
      if (isRefresh) {
        pushToast({
          type: 'success',
          title: 'Telemetry synced',
          message: `${eventsRes?.events?.length ?? 0} recent events loaded`,
        });
      }
    } catch (err) {
      const msg = err.message || 'Unable to load dashboard telemetry.';
      setLoadError(msg);
      if (isRefresh) {
        pushToast({ type: 'error', title: 'Sync failed', message: msg });
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [pushToast]);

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
      setLatestLiveEvent(incoming);

      const sev = incoming.severity?.toLowerCase();
      const cat = incoming.attack_category;
      setStats((prev) => {
        if (!prev) return prev;
        return {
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
        };
      });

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

  const statCards = [
    {
      label: 'Total Events',
      value: stats?.total_events ?? 0,
      icon: ShieldAlert,
      tone: 'medium',
      subtitle: `${stats?.events_last_24h ?? 0} in last 24h`,
      backMetric: stats
        ? {
            label: 'Events (Last 24h)',
            value: stats.events_last_24h ?? 0,
            subtitle: 'Recent 24h window',
          }
        : null,
    },
    {
      label: 'Critical Severity',
      value: stats?.critical_events ?? 0,
      icon: AlertOctagon,
      tone: 'critical',
      subtitle: 'Requires immediate review',
      backMetric: stats
        ? {
            label: 'High Severity',
            value: stats.high_severity_events ?? 0,
            subtitle: 'Elevated threat score',
          }
        : null,
    },
    {
      label: 'High Severity',
      value: stats?.high_severity_events ?? 0,
      icon: Activity,
      tone: 'high',
      subtitle: 'Elevated threat score',
      backMetric: stats
        ? {
            label: 'Critical Severity',
            value: stats.critical_events ?? 0,
            subtitle: 'Requires immediate review',
          }
        : null,
    },
    {
      label: 'Observed Source IPs',
      value: stats?.unique_sources ?? 0,
      icon: Users,
      tone: 'low',
      subtitle: 'Distinct remote addresses',
      backMetric: stats
        ? {
            label: 'Enabled Detectors',
            value: stats.enabled_detectors ?? 0,
            subtitle: 'Active detection rules',
          }
        : null,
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
    } catch {
      // Keep current selection if lookup fails
    }
  };

  const dotStatus =
    streamStatus === 'connected'
      ? 'connected'
      : streamStatus === 'reconnecting' || streamStatus === 'connecting'
        ? 'reconnecting'
        : 'offline';

  const streamText =
    streamStatus === 'connected'
      ? 'WebSocket Connected'
      : streamStatus === 'reconnecting'
        ? 'Reconnecting Stream...'
        : streamStatus === 'connecting'
          ? 'Connecting Stream...'
          : streamStatus === 'unauthorized'
            ? 'Stream Unauthorized'
            : 'Stream Disconnected';

  const categories = Object.entries(stats?.category_distribution || {});

  return (
    <div className={styles.page}>
      {/* Compact Page Header */}
      <div className={styles.compactHeader}>
        <div>
          <span className="hud-label">TELEMETRY OVERVIEW</span>
          <h1 className={styles.sectionMainTitle}>Honeypot Operations Center</h1>
          <p style={{ fontSize: '0.86rem', color: 'var(--color-text-secondary)', marginTop: '2px' }}>
            Real-time listener metrics, observed category distribution, and live detection stream.
          </p>
        </div>

        <div className={styles.headerActions}>
          <StatusDot status={dotStatus} label={streamText} />
          <Button
            variant="primary"
            size="sm"
            onClick={() => fetchData(true)}
            leftIcon={<RefreshCw size={14} className={refreshing ? 'spinner' : ''} />}
          >
            {refreshing ? 'Syncing...' : 'Refresh'}
          </Button>
        </div>
      </div>

      {streamStatus === 'reconnecting' && (
        <div className={styles.reconnectBanner} role="status">
          <StatusDot status="reconnecting" label="Reconnecting to live WebSocket stream — falling back to periodic polling." />
        </div>
      )}

      {loadError && (
        <ErrorState
          title="Telemetry fetch failed"
          message={loadError}
          onRetry={() => fetchData(true)}
        />
      )}

      {/* 12-Column KPI Grid */}
      <section aria-label="Key telemetry metrics" className={styles.grid12}>
        {loading && !stats
          ? Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className={styles.col3}>
                <GlassPanel>
                  <Skeleton height="64px" />
                </GlassPanel>
              </div>
            ))
          : statCards.map((card) => (
              <div key={card.label} className={styles.col3}>
                <StatCard
                  label={card.label}
                  value={card.value}
                  subtitle={card.subtitle}
                  icon={card.icon}
                  tone={card.tone}
                  backMetric={card.backMetric}
                />
              </div>
            ))}
      </section>

      {/* Analytics + Live Radar + System Status Split (12-Col Grid) */}
      <div className={styles.grid12}>
        <section id="analytics" className={styles.col5}>
          <GlassPanel className={styles.panelFull}>
            <div className={styles.panelHeader}>
              <div>
                <span className="hud-label">VECTOR BREAKDOWN</span>
                <h3 className={styles.panelTitle}>Observed Categories</h3>
              </div>
              <span className="mono-value" style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)' }}>
                {categories.length} active categories
              </span>
            </div>

            {loading && !stats ? (
              <Skeleton height="84px" />
            ) : categories.length === 0 ? (
              <EmptyState
                title="No categories recorded yet"
                description="Category distribution will appear once events are logged by the honeypot listener."
              />
            ) : (
              <div className={styles.vectorGrid}>
                {categories.map(([cat, count]) => (
                  <button
                    key={cat}
                    type="button"
                    className={styles.vectorChip}
                    onClick={() =>
                      navigateWithTransition(
                        navigate,
                        `/events?attack_category=${encodeURIComponent(cat)}`,
                        { direction: 'forward' }
                      )
                    }
                    title={`Filter events by ${cat.replace(/_/g, ' ')}`}
                  >
                    <span className={styles.vectorName}>{cat.replace(/_/g, ' ')}</span>
                    <span className={styles.vectorCount}>{count}</span>
                  </button>
                ))}
              </div>
            )}
          </GlassPanel>
        </section>

        <section aria-label="Live event sector radar" className={styles.col4}>
          <ThreatRadar latestLiveEvent={latestLiveEvent} streamStatus={streamStatus} />
        </section>

        <section id="system" className={styles.col3}>
          <GlassPanel className={styles.panelFull}>
            <div className={styles.panelHeader}>
              <div>
                <span className="hud-label">ENGINE STATUS</span>
                <h3 className={styles.panelTitle}>System Telemetry</h3>
              </div>
              <StatusDot status={dotStatus} />
            </div>

            <div className={styles.sysList}>
              <div className={styles.sysRow}>
                <span>Enabled Detectors</span>
                <strong className="mono-value">{stats?.enabled_detectors ?? '—'}</strong>
              </div>
              <div className={styles.sysRow}>
                <span>Events (Last 24h)</span>
                <strong className="mono-value">{stats?.events_last_24h ?? '—'}</strong>
              </div>
              <div className={styles.sysRow}>
                <span>Event Stream</span>
                <strong className="mono-value">{streamStatus}</strong>
              </div>
            </div>
          </GlassPanel>
        </section>
      </div>

      {/* Live Stream Table */}
      <section id="live-stream">
        <GlassPanel padding="none" className={styles.tablePanel}>
          <div className={styles.tableTop}>
            <div>
              <span className="hud-label">LIVE TELEMETRY</span>
              <h3 className={styles.panelTitle}>Recent Intercepted Events</h3>
            </div>
            <StatusDot status={dotStatus} label={streamText} />
          </div>

          {loading && events.length === 0 ? (
            <div style={{ padding: 'var(--space-5)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <Skeleton height="36px" />
              <Skeleton height="36px" />
              <Skeleton height="36px" />
            </div>
          ) : events.length === 0 ? (
            <EmptyState
              title="No events captured yet"
              description="Run harmless probes against the honeypot listener to inspect real detections here."
            />
          ) : (
            <div className={styles.tableWrap} role="region" aria-label="Recent intercepted events">
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Severity</th>
                    <th>Category</th>
                    <th>Observed Source IP</th>
                    <th>Method &amp; Target</th>
                    <th>Timestamp</th>
                    <th>Inspect</th>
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
                        <SeverityBadge severity={evt.severity} />
                      </td>
                      <td className={styles.catCell}>
                        {truncate(String(evt.attack_category || 'unknown').replace(/_/g, ' '), 40)}
                      </td>
                      <td>
                        <code className={styles.ipCode}>{evt.source_ip}</code>
                      </td>
                      <td>
                        <span className={styles.methodTag}>{evt.method}</span>
                        <code className={styles.pathCode}>{truncate(evt.path || '/', 48)}</code>
                      </td>
                      <td className={styles.timeCell}>
                        {new Date(evt.timestamp).toLocaleTimeString()}
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setSelectedEvent(evt)}
                          leftIcon={<Eye size={14} />}
                          aria-label={`Inspect event ${evt.event_id}`}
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
        </GlassPanel>
      </section>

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
