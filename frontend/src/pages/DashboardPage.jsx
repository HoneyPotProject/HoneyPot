import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, AlertOctagon, Cpu, RefreshCw, ShieldAlert, Users } from 'lucide-react';
import { eventsApi, statisticsApi } from '../services/api';
import { useEventStream } from '../hooks/useEventStream';
import { formatRelativeTime, truncate } from '../utils/formatters';
import { CategoryBadge } from '../components/common/CategoryBadge';
import { SeverityBadge } from '../components/common/SeverityBadge';
import { StatCard } from '../components/common/StatCard';
import { EmptyView, ErrorView, LoadingPanel } from '../components/common/StateViews';
import { DistributionBarList, SeverityRing, TimelineAreaChart } from '../components/common/TelemetryCharts';
import { EventDetailDrawer } from '../components/events/EventDetailDrawer';

export function DashboardPage() {
  const [data, setData] = useState({
    stats: null,
    timeline: [],
    topTargets: [],
    recent: [],
    loading: true,
    error: '',
  });
  const [refreshing, setRefreshing] = useState(false);
  const [selectedId, setSelectedId] = useState(null);

  const loadDashboard = useCallback(async () => {
    try {
      const [stats, tl, targets, evts] = await Promise.all([
        statisticsApi.summary(),
        statisticsApi.timeline(24),
        statisticsApi.topTargets(6),
        eventsApi.list({ page: 1, page_size: 10, sort_by: 'timestamp', sort_dir: 'desc' }),
      ]);
      setData({
        stats,
        timeline: tl?.timeline || [],
        topTargets: targets?.top_targets || [],
        recent: evts?.events || [],
        loading: false,
        error: '',
      });
    } catch (err) {
      setData((prev) => ({
        ...prev,
        loading: false,
        error: err.message || 'Unable to load dashboard summary',
      }));
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      statisticsApi.summary(),
      statisticsApi.timeline(24),
      statisticsApi.topTargets(6),
      eventsApi.list({ page: 1, page_size: 10, sort_by: 'timestamp', sort_dir: 'desc' }),
    ])
      .then(([stats, tl, targets, evts]) => {
        if (!active) return;
        setData({
          stats,
          timeline: tl?.timeline || [],
          topTargets: targets?.top_targets || [],
          recent: evts?.events || [],
          loading: false,
          error: '',
        });
      })
      .catch((err) => {
        if (!active) return;
        setData((prev) => ({
          ...prev,
          loading: false,
          error: err.message || 'Unable to load dashboard summary',
        }));
      });
    return () => {
      active = false;
    };
  }, []);

  useEventStream({
    enabled: true,
    onEvent: (liveEvent) => {
      setData((prev) => {
        if (!prev.stats) return prev;
        const already = prev.recent.some((e) => e.event_id === liveEvent.event_id);
        if (already) return prev;
        const catDist = { ...(prev.stats.category_distribution || {}) };
        catDist[liveEvent.attack_category] = (catDist[liveEvent.attack_category] || 0) + 1;
        const sevDist = { ...(prev.stats.severity_distribution || {}) };
        sevDist[liveEvent.severity] = (sevDist[liveEvent.severity] || 0) + 1;
        return {
          ...prev,
          stats: {
            ...prev.stats,
            total_events: (prev.stats.total_events || 0) + 1,
            events_last_24h: (prev.stats.events_last_24h || 0) + 1,
            critical_events:
              (prev.stats.critical_events || 0) + (liveEvent.severity === 'critical' ? 1 : 0),
            high_severity_events:
              (prev.stats.high_severity_events || 0) + (liveEvent.severity === 'high' ? 1 : 0),
            category_distribution: catDist,
            severity_distribution: sevDist,
          },
          recent: [liveEvent, ...prev.recent].slice(0, 10),
        };
      });
    },
    onReconnect: loadDashboard,
  });

  function handleRefresh() {
    setRefreshing(true);
    loadDashboard();
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <div className="hud-tag">TELEMETRY OVERVIEW</div>
          <h1 style={{ fontSize: '1.45rem', fontWeight: 700 }}>Honeypot Command Overview</h1>
        </div>
        <div style={{ display: 'flex', gap: '0.55rem' }}>
          <Link to="/live" className="btn btn-sm">
            Open Live Feed
          </Link>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleRefresh} disabled={refreshing}>
            <RefreshCw size={14} /> {refreshing ? 'Syncing...' : 'Sync Now'}
          </button>
        </div>
      </div>

      {data.error && <ErrorView message={data.error} onRetry={handleRefresh} />}
      {data.loading && <LoadingPanel rows={6} />}

      {!data.loading && !data.error && data.stats && (
        <>
          <div className="kpi-grid">
            <StatCard label="Total Events" value={data.stats.total_events} hint={`${data.stats.events_last_24h} in last 24h`} icon={Activity} accent="amber" />
            <StatCard label="Observed Source IPs" value={data.stats.unique_sources} hint="Not actor identity" icon={Users} accent="cyan" />
            <StatCard label="High Severity" value={data.stats.high_severity_events} hint="Matched high-risk patterns" icon={ShieldAlert} accent="amber" />
            <StatCard label="Critical Alerts" value={data.stats.critical_events} hint="Immediate triage priority" icon={AlertOctagon} accent="critical" />
            <StatCard label="Enabled Detectors" value={data.stats.enabled_detectors} hint="Isolated engine modules" icon={Cpu} accent="emerald" />
          </div>

          <div className="split-wide">
            <div className="panel">
              <div className="panel-header">
                <span className="panel-title">24-Hour Detection Pulse</span>
                <span className="hud-tag">UTC BUCKETS</span>
              </div>
              <div className="panel-body">
                <TimelineAreaChart points={data.timeline} />
              </div>
            </div>

            <div className="panel">
              <div className="panel-header">
                <span className="panel-title">Severity Distribution</span>
                <span className="hud-tag">CONFIDENCE &lt; 1.0</span>
              </div>
              <div className="panel-body">
                <SeverityRing distribution={data.stats.severity_distribution} />
              </div>
            </div>
          </div>

          <div className="two-col">
            <div className="panel">
              <div className="panel-header">
                <span className="panel-title">Attack Categories</span>
              </div>
              <div className="panel-body">
                <DistributionBarList items={data.stats.category_distribution} color="var(--accent-amber)" />
              </div>
            </div>

            <div className="panel">
              <div className="panel-header">
                <span className="panel-title">Top Targeted Endpoints</span>
              </div>
              <div className="panel-body">
                {data.topTargets.length === 0 ? (
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.84rem' }}>No decoy targets probed yet.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                    {data.topTargets.map((t) => (
                      <div key={t.path} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', padding: '0.45rem 0.65rem', borderRadius: 8, background: 'var(--bg-void)', border: '1px solid var(--border-subtle)' }}>
                        <span className="mono" style={{ fontSize: '0.8rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {truncate(t.path, 54)}
                        </span>
                        <span className="badge" style={{ background: 'var(--accent-cyan-soft)', color: 'var(--accent-cyan)' }}>
                          {t.count}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <span className="panel-title">Recent Pattern Matches</span>
              <Link to="/events" className="btn btn-sm btn-ghost">
                View all →
              </Link>
            </div>
            {data.recent.length === 0 ? (
              <EmptyView
                title="No security events yet"
                subtitle="Run scripts/simulate_attacks.py against your local honeypot or scripts/seed_demo_data.py to populate sample telemetry."
              />
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Time</th>
                      <th>Observed Source IP</th>
                      <th>Category</th>
                      <th>Severity</th>
                      <th>Target</th>
                      <th>Pattern Match Summary</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recent.map((evt) => (
                      <tr key={evt.event_id} className="clickable" onClick={() => setSelectedId(evt.event_id)}>
                        <td className="mono" style={{ whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                          {formatRelativeTime(evt.timestamp)}
                        </td>
                        <td className="mono">{evt.source_ip}</td>
                        <td><CategoryBadge category={evt.attack_category} /></td>
                        <td><SeverityBadge severity={evt.severity} /></td>
                        <td className="mono">{evt.method} {truncate(evt.path || evt.target, 38)}</td>
                        <td style={{ color: 'var(--text-secondary)' }}>
                          {truncate((evt.detection_reasons || [])[0] || 'Pattern matched', 68)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      <EventDetailDrawer eventId={selectedId} onClose={() => setSelectedId(null)} />
    </div>
  );
}
