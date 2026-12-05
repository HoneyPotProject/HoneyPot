import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, AlertOctagon, Cpu, Network, RefreshCw, ShieldAlert, Users } from 'lucide-react';
import { eventsApi, statisticsApi, systemApi } from '../services/api';
import { useEventStream } from '../hooks/useEventStream';
import {
  ALL_ATTACK_CATEGORIES,
  formatCategory,
  formatRelativeTime,
  formatTriageLabel,
  getBehaviorBand,
  truncate,
} from '../utils/formatters';
import { CategoryBadge } from '../components/common/CategoryBadge';
import { LabProbeRunner } from '../components/common/LabProbeRunner';
import { SeverityBadge } from '../components/common/SeverityBadge';
import { StatCard } from '../components/common/StatCard';
import { EmptyView, ErrorView, LoadingPanel } from '../components/common/StateViews';
import { DistributionBarList, SeverityRing, TimelineAreaChart } from '../components/common/TelemetryCharts';
import { EventDetailDrawer } from '../components/events/EventDetailDrawer';

export function DashboardPage() {
  const [data, setData] = useState({
    stats: null,
    sys: null,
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
      const [stats, sys, tl, targets, evts] = await Promise.all([
        statisticsApi.summary(),
        systemApi.status().catch(() => null),
        statisticsApi.timeline(24),
        statisticsApi.topTargets(6),
        eventsApi.list({ page: 1, page_size: 10, sort_by: 'timestamp', sort_dir: 'desc' }),
      ]);
      setData({
        stats,
        sys,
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
      systemApi.status().catch(() => null),
      statisticsApi.timeline(24),
      statisticsApi.topTargets(6),
      eventsApi.list({ page: 1, page_size: 10, sort_by: 'timestamp', sort_dir: 'desc' }),
    ])
      .then(([stats, sys, tl, targets, evts]) => {
        if (!active) return;
        setData({
          stats,
          sys,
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
        const triage = { ...(prev.stats.triage_distribution || {}) };
        triage.new = (triage.new || 0) + 1;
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
            triage_distribution: triage,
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

  const triage = data.stats?.triage_distribution || {};
  const catMap = data.stats?.category_distribution || {};

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <div className="hud-tag">TELEMETRY OVERVIEW</div>
          <h1 style={{ fontSize: '1.45rem', fontWeight: 700 }}>Honeypot Command Overview</h1>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
          {data.sys && (
            <span className="badge" style={{ background: 'var(--bg-panel)', border: '1px solid var(--border-subtle)', color: data.sys.honeypot_running ? 'var(--accent-emerald)' : 'var(--accent-amber)', textTransform: 'none' }}>
              <Network size={12} />
              HTTP :{data.sys.honeypot_port} {data.sys.honeypot_running ? 'Active' : 'External'}
              {data.sys.decoy_ports_enabled ? ` · ${data.sys.decoy_ports?.length || 5} Decoy TCP` : ''}
            </span>
          )}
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
          <LabProbeRunner onExecuted={loadDashboard} />

          <div className="kpi-grid">
            <StatCard label="Total Events" value={data.stats.total_events} hint={`${data.stats.events_last_24h} in last 24h`} icon={Activity} accent="amber" />
            <StatCard label="Observed Source IPs" value={data.stats.unique_sources} hint="Not actor identity" icon={Users} accent="cyan" />
            <StatCard label="High Severity" value={data.stats.high_severity_events} hint="Matched high-risk patterns" icon={ShieldAlert} accent="amber" />
            <StatCard label="Critical Alerts" value={data.stats.critical_events} hint="Immediate triage priority" icon={AlertOctagon} accent="critical" />
            <StatCard label="Active Detectors" value={`${data.stats.enabled_detectors}${data.sys?.decoy_ports_enabled ? ' + 1' : ''}`} hint="8 HTTP + port-scan monitor" icon={Cpu} accent="emerald" />
          </div>

          <div className="panel panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
              <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>9-Category Detection Coverage</span>
              <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', fontSize: '0.76rem' }}>
                {['new', 'under_review', 'reviewed', 'false_positive'].map((st) => (
                  <span key={st} className="badge" style={{ background: 'var(--bg-void)', border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)', textTransform: 'none' }}>
                    {formatTriageLabel(st)}: <strong className="mono" style={{ color: 'var(--text-primary)' }}>{triage[st] || 0}</strong>
                  </span>
                ))}
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.55rem' }}>
              {ALL_ATTACK_CATEGORIES.map((cat) => {
                const count = catMap[cat] || 0;
                return (
                  <div
                    key={cat}
                    style={{
                      padding: '0.55rem 0.7rem',
                      borderRadius: 8,
                      background: count > 0 ? 'rgba(245, 158, 11, 0.08)' : 'var(--bg-void)',
                      border: count > 0 ? '1px solid var(--border-amber)' : '1px solid var(--border-subtle)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '0.4rem',
                    }}
                  >
                    <span style={{ fontSize: '0.76rem', color: count > 0 ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                      {formatCategory(cat)}
                    </span>
                    <span className="mono" style={{ fontSize: '0.8rem', fontWeight: 700, color: count > 0 ? 'var(--accent-amber)' : 'var(--text-muted)' }}>
                      {count}
                    </span>
                  </div>
                );
              })}
            </div>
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
                      <th>Behaviour</th>
                      <th>Triage</th>
                      <th>Target</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recent.map((evt) => {
                      const bScore = evt.metadata?.behavior_score;
                      const band = getBehaviorBand(bScore);
                      return (
                        <tr key={evt.event_id} className="clickable" onClick={() => setSelectedId(evt.event_id)}>
                          <td className="mono" style={{ whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                            {formatRelativeTime(evt.timestamp)}
                          </td>
                          <td className="mono">{evt.source_ip}</td>
                          <td><CategoryBadge category={evt.attack_category} /></td>
                          <td><SeverityBadge severity={evt.severity} /></td>
                          <td className="mono" style={{ color: band.color }}>
                            {bScore !== undefined ? `${bScore}/100` : '—'}
                          </td>
                          <td style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                            {formatTriageLabel(evt.investigation_status)}
                          </td>
                          <td className="mono">{evt.method} {truncate(evt.path || evt.target, 36)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      <EventDetailDrawer
        eventId={selectedId}
        onClose={() => setSelectedId(null)}
        onSelectEvent={(id) => setSelectedId(id)}
        onAnnotated={loadDashboard}
      />
    </div>
  );
}
