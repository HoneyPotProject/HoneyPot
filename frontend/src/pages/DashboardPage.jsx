import { Fragment, useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertOctagon,
  ChevronDown,
  ChevronRight,
  Cpu,
  Eye,
  Flame,
  Layers,
  Network,
  RefreshCw,
  ShieldAlert,
  Target,
  Terminal,
  Users,
} from 'lucide-react';
import { eventsApi, statisticsApi, systemApi } from '../services/api';
import { useStream } from '../hooks/useStream';
import { useToast } from '../hooks/useToast';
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
import { SolarThreatRadar } from '../components/common/SolarThreatRadar';
import { StatCard } from '../components/common/StatCard';
import { EmptyView, ErrorView, LoadingPanel } from '../components/common/StateViews';
import { DistributionBarList, SeverityRing, TimelineAreaChart } from '../components/common/TelemetryCharts';
import { EventDetailDrawer } from '../components/events/EventDetailDrawer';

export function DashboardPage() {
  const navigate = useNavigate();
  const { subscribe } = useStream();
  const { pushToast } = useToast();

  const [data, setData] = useState({
    stats: null,
    sys: null,
    forensics: null,
    timeline: [],
    topTargets: [],
    recent: [],
    loading: true,
    error: '',
  });
  const [refreshing, setRefreshing] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [expandedRowId, setExpandedRowId] = useState(null);

  const loadDashboard = useCallback(
    async (notify = false) => {
      try {
        const [stats, sys, forensics, tl, targets, evts] = await Promise.all([
          statisticsApi.summary(),
          systemApi.status().catch(() => null),
          statisticsApi.forensics(250).catch(() => null),
          statisticsApi.timeline(24),
          statisticsApi.topTargets(6),
          eventsApi.list({ page: 1, page_size: 12, sort_by: 'timestamp', sort_dir: 'desc' }),
        ]);
        setData({
          stats,
          sys,
          forensics,
          timeline: tl?.timeline || [],
          topTargets: targets?.top_targets || [],
          recent: evts?.events || [],
          loading: false,
          error: '',
        });
        if (notify) {
          pushToast({
            type: 'success',
            title: 'Obsidian telemetry synced',
            message: `${stats?.total_events ?? 0} total events indexed`,
          });
        }
      } catch (err) {
        const msg = err.message || 'Unable to load dashboard summary';
        setData((prev) => ({ ...prev, loading: false, error: msg }));
        if (notify) pushToast({ type: 'error', title: 'Sync failed', message: msg });
      } finally {
        setRefreshing(false);
      }
    },
    [pushToast]
  );

  useEffect(() => {
    let active = true;
    Promise.all([
      statisticsApi.summary(),
      systemApi.status().catch(() => null),
      statisticsApi.forensics(250).catch(() => null),
      statisticsApi.timeline(24),
      statisticsApi.topTargets(6),
      eventsApi.list({ page: 1, page_size: 12, sort_by: 'timestamp', sort_dir: 'desc' }),
    ])
      .then(([stats, sys, forensics, tl, targets, evts]) => {
        if (!active) return;
        setData({
          stats,
          sys,
          forensics,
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

  useEffect(() => {
    return subscribe((msg) => {
      if (msg.type === 'reconnect') {
        loadDashboard(false);
        return;
      }
      if (msg.type === 'event' && msg.data) {
        const liveEvent = msg.data;
        setData((prev) => {
          if (!prev.stats) return prev;
          if (prev.recent.some((e) => e.event_id === liveEvent.event_id)) return prev;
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
            recent: [liveEvent, ...prev.recent].slice(0, 12),
          };
        });
      }
    });
  }, [subscribe, loadDashboard]);

  function handleRefresh() {
    setRefreshing(true);
    loadDashboard(true);
  }

  const triage = data.stats?.triage_distribution || {};
  const catMap = data.stats?.category_distribution || {};
  const forensics = data.forensics;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }} className="stagger-in">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <div className="hud-tag" style={{ color: 'var(--accent-emerald)' }}>OBSIDIAN BLACK // DECEPTION COMMAND</div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 700 }}>Honeypot Command &amp; Deep Forensics</h1>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
          {data.sys && (
            <button
              type="button"
              onClick={() => navigate('/system')}
              className="btn btn-sm"
              style={{
                borderColor: data.sys.honeypot_running ? 'rgba(16,185,129,0.45)' : 'var(--border-subtle)',
                color: data.sys.honeypot_running ? 'var(--accent-emerald)' : 'var(--text-secondary)',
              }}
            >
              <Network size={13} />
              HTTP :{data.sys.honeypot_port} {data.sys.honeypot_running ? 'Active' : 'Offline'}
              {data.sys.decoy_ports_enabled ? ` · ${data.sys.decoy_ports?.length || 5} Decoy TCP` : ''}
            </button>
          )}
          <Link to="/defense" className="btn btn-sm btn-danger">
            Active Defense
          </Link>
          <Link to="/live" className="btn btn-sm">
            Open Live Feed
          </Link>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleRefresh} disabled={refreshing}>
            <RefreshCw size={14} className={refreshing ? 'spin' : ''} /> {refreshing ? 'Syncing...' : 'Sync Now'}
          </button>
        </div>
      </div>

      {data.error && <ErrorView message={data.error} onRetry={handleRefresh} />}
      {data.loading && <LoadingPanel rows={6} />}

      {!data.loading && !data.error && data.stats && (
        <>
          <LabProbeRunner onExecuted={() => loadDashboard(false)} />

          <div className="kpi-grid">
            <StatCard label="Total Events" value={data.stats.total_events} hint={`${data.stats.events_last_24h} in last 24h · Avg risk ${forensics?.avg_risk_score ?? 0}/100`} icon={Activity} accent="primary" />
            <StatCard label="Observed Source IPs" value={data.stats.unique_sources} hint="Not actor identity" icon={Users} accent="cyan" />
            <StatCard label="Multi-Vector / Canary" value={`${forensics?.multi_vector_events ?? 0} / ${forensics?.canary_triggered_events ?? 0}`} hint="Multi-detector & honeytoken hits" icon={Layers} accent="amber" />
            <StatCard label="High / Critical" value={(data.stats.high_severity_events || 0) + (data.stats.critical_events || 0)} hint={`${data.stats.critical_events} critical`} icon={AlertOctagon} accent="critical" />
            <StatCard label="Active Detectors" value={`${data.stats.enabled_detectors}${data.sys?.decoy_ports_enabled ? ' + 1' : ''}`} hint={`${data.stats.enabled_detectors} HTTP + decoy TCP monitor`} icon={Cpu} accent="emerald" />
          </div>

          <div className="radar-split">
            <div className="panel">
              <div className="panel-header">
                <span className="panel-title"><Flame size={16} style={{ color: 'var(--accent-primary)' }} /> 24-Hour Threat Pulse</span>
                <span className="hud-tag">UTC BUCKETS</span>
              </div>
              <div className="panel-body">
                <TimelineAreaChart points={data.timeline} height={205} />
              </div>
            </div>

            <div className="panel">
              <div className="panel-header">
                <span className="panel-title">Tactical Vector Radar</span>
                <span className="hud-tag">LIVE SWEEP</span>
              </div>
              <div className="panel-body" style={{ display: 'grid', placeItems: 'center' }}>
                <SolarThreatRadar
                  categoryDistribution={catMap}
                  totalEvents={data.stats.total_events}
                  onSelectCategory={(cat) => navigate(`/events?category=${encodeURIComponent(cat)}`)}
                />
              </div>
            </div>
          </div>

          {/* Kill-Chain Progression + Decoy TCP Services */}
          <div className="two-col">
            <div className="panel panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.4rem' }}>
                <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>Adversary Kill-Chain Stages</span>
                <span className="hud-tag">{forensics?.sampled_events || 0} SAMPLED</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(125px, 1fr))', gap: '0.45rem' }}>
                {['Reconnaissance', 'Exploit Probe', 'Credential Access', 'Cloud & Pivot', 'Execution', 'Canary Triggered'].map((stage) => {
                  const cnt = forensics?.kill_chain_distribution?.[stage] || 0;
                  const isCanary = stage === 'Canary Triggered';
                  return (
                    <div
                      key={stage}
                      style={{
                        padding: '0.52rem 0.65rem',
                        borderRadius: 8,
                        background: cnt > 0 ? (isCanary ? 'var(--sev-critical-bg)' : 'rgba(255,255,255,0.06)') : '#070709',
                        border: cnt > 0 ? (isCanary ? '1px solid var(--sev-critical-border)' : '1px solid var(--border-strong)') : '1px solid var(--border-subtle)',
                      }}
                    >
                      <div style={{ fontSize: '0.72rem', color: cnt > 0 ? 'var(--text-primary)' : 'var(--text-muted)' }}>{stage}</div>
                      <div className="mono" style={{ fontSize: '1.05rem', fontWeight: 700, color: isCanary && cnt > 0 ? 'var(--sev-critical)' : 'var(--text-primary)' }}>
                        {cnt}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="panel panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.4rem' }}>
                <span style={{ fontWeight: 600, fontSize: '0.9rem' }}>Interactive TCP Service Decoys</span>
                <span className="hud-tag">{data.sys?.decoy_ports_enabled ? 'BANNERS ACTIVE' : 'DECOY PORTS OFF'}</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))', gap: '0.45rem' }}>
                {[
                  { port: 2121, svc: 'ftp-decoy' },
                  { port: 2222, svc: 'ssh-decoy' },
                  { port: 3307, svc: 'mysql-decoy' },
                  { port: 8081, svc: 'proxy-decoy' },
                  { port: 8443, svc: 'tls-alt-decoy' },
                ].map(({ port, svc }) => {
                  const found = (forensics?.decoy_services_probed || []).find((d) => d.port === port);
                  const hits = found?.hits || 0;
                  return (
                    <div
                      key={port}
                      style={{
                        padding: '0.52rem 0.65rem',
                        borderRadius: 8,
                        background: hits > 0 ? 'rgba(56, 189, 248, 0.08)' : '#070709',
                        border: hits > 0 ? '1px solid rgba(56, 189, 248, 0.35)' : '1px solid var(--border-subtle)',
                      }}
                    >
                      <div className="mono" style={{ fontSize: '0.75rem', fontWeight: 700, color: hits > 0 ? 'var(--accent-cyan)' : 'var(--text-secondary)' }}>
                        :{port} {svc.replace('-decoy', '').toUpperCase()}
                      </div>
                      <div className="mono" style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                        {hits} probe(s)
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 9 Category Tiles */}
          <div className="panel panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
              <span style={{ fontWeight: 600, fontSize: '0.92rem' }}>
                9-Category Detection Coverage <span style={{ fontSize: '0.77rem', color: 'var(--text-muted)', fontWeight: 400 }}>(click any vector)</span>
              </span>
              <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', fontSize: '0.76rem' }}>
                {['new', 'under_review', 'reviewed', 'false_positive'].map((st) => (
                  <span key={st} className="badge" style={{ background: '#070709', border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)', textTransform: 'none' }}>
                    {formatTriageLabel(st)}: <strong className="mono" style={{ color: 'var(--text-primary)' }}>{triage[st] || 0}</strong>
                  </span>
                ))}
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))', gap: '0.55rem' }}>
              {ALL_ATTACK_CATEGORIES.map((cat) => {
                const count = catMap[cat] || 0;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => navigate(`/events?category=${encodeURIComponent(cat)}`)}
                    className="tile-btn"
                    style={{
                      padding: '0.6rem 0.78rem',
                      borderRadius: 9,
                      background: count > 0 ? 'rgba(255, 255, 255, 0.06)' : '#070709',
                      border: count > 0 ? '1px solid var(--border-strong)' : '1px solid var(--border-subtle)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '0.4rem',
                    }}
                  >
                    <span style={{ fontSize: '0.78rem', fontWeight: 500, color: count > 0 ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                      {formatCategory(cat)}
                    </span>
                    <span className="mono" style={{ fontSize: '0.84rem', fontWeight: 700, color: count > 0 ? 'var(--accent-primary)' : 'var(--text-muted)' }}>
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* MITRE ATT&CK & Decoy Lures */}
          {(forensics?.mitre_techniques || []).length > 0 && (
            <div className="panel panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                <span style={{ fontWeight: 600, fontSize: '0.92rem', display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                  <Target size={16} style={{ color: 'var(--sev-critical)' }} />
                  MITRE ATT&amp;CK Techniques Observed
                </span>
                <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                  {Object.entries(forensics?.lure_distribution || {}).map(([lure, cnt]) => (
                    <span key={lure} className="badge mono" style={{ background: 'var(--accent-emerald-soft)', color: 'var(--accent-emerald)', border: '1px solid rgba(16,185,129,0.35)', textTransform: 'none' }}>
                      lure:{lure} ({cnt})
                    </span>
                  ))}
                  {(forensics?.trap_cookie_reused_events || 0) > 0 && (
                    <span className="badge" style={{ background: 'var(--sev-critical-bg)', color: 'var(--sev-critical)', border: '1px solid var(--sev-critical-border)' }}>
                      Trap Cookie Reused: {forensics.trap_cookie_reused_events}
                    </span>
                  )}
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.55rem' }}>
                {forensics.mitre_techniques.map((m) => (
                  <div
                    key={m.technique_id}
                    style={{
                      padding: '0.62rem 0.78rem',
                      borderRadius: 9,
                      background: '#070709',
                      border: '1px solid var(--border-subtle)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.25rem',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span className="mono" style={{ color: '#fdba74', fontWeight: 700, fontSize: '0.8rem' }}>
                        {m.technique_id}
                      </span>
                      <span className="badge" style={{ background: 'rgba(255,94,26,0.16)', color: '#fdba74', fontSize: '0.66rem' }}>
                        {m.tactic} · {m.count}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-primary)', fontWeight: 500 }}>
                      {m.technique_name}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Hidden Attacking Details Section */}
          <div className="two-col">
            <div className="panel">
              <div className="panel-header">
                <span className="panel-title"><Terminal size={15} style={{ color: 'var(--accent-cyan)' }} /> Hidden Client Fingerprints (User-Agents &amp; Scopes)</span>
              </div>
              <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                  {Object.entries(forensics?.method_distribution || {}).map(([m, cnt]) => (
                    <span key={m} className="badge mono" style={{ background: 'var(--accent-cyan-soft)', color: 'var(--accent-cyan)', border: '1px solid rgba(56,189,248,0.3)' }}>
                      {m}: {cnt}
                    </span>
                  ))}
                  {Object.entries(forensics?.ip_scope_distribution || {}).map(([scope, cnt]) => (
                    <span key={scope} className="badge mono" style={{ background: '#111116', color: 'var(--text-secondary)', border: '1px solid var(--border-subtle)' }}>
                      scope:{scope}: {cnt}
                    </span>
                  ))}
                  {Object.entries(forensics?.obfuscation_distribution || {}).map(([obf, cnt]) => (
                    <span key={obf} className="badge mono" style={{ background: 'var(--accent-primary-soft)', color: 'var(--accent-primary)', border: '1px solid var(--border-strong)', textTransform: 'none' }}>
                      {obf.replace(/_/g, ' ')}: {cnt}
                    </span>
                  ))}
                </div>

                {(forensics?.usernames_tried || []).length > 0 && (
                  <div>
                    <div className="hud-tag" style={{ marginBottom: 4, color: 'var(--sev-critical)' }}>
                      Attempted Login Usernames (Passwords Redacted)
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                      {forensics.usernames_tried.map((u) => (
                        <span key={u.username} className="badge mono" style={{ background: 'var(--sev-critical-bg)', color: '#fecdd3', border: '1px solid var(--sev-critical-border)', textTransform: 'none' }}>
                          {u.username} ({u.count})
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {Object.keys(forensics?.client_class_distribution || {}).length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                    {Object.entries(forensics.client_class_distribution).map(([cls, cnt]) => (
                      <span key={cls} className="badge" style={{ background: 'rgba(16,185,129,0.12)', color: 'var(--accent-emerald)', border: '1px solid rgba(16,185,129,0.3)', textTransform: 'none' }}>
                        {cls}: {cnt}
                      </span>
                    ))}
                  </div>
                )}

                {(forensics?.top_user_agents || []).length === 0 ? (
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>No header fingerprints captured yet. Trigger probes above to capture full HTTP metadata.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                    {forensics.top_user_agents.map((row) => (
                      <div
                        key={row.user_agent}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '0.65rem',
                          padding: '0.45rem 0.7rem',
                          borderRadius: 8,
                          background: '#070709',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
                        <span className="mono" style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', wordBreak: 'break-all' }}>
                          {truncate(row.user_agent, 56)}
                        </span>
                        <span className="mono" style={{ color: 'var(--accent-primary)', fontWeight: 700, fontSize: '0.8rem' }}>
                          {row.count}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="panel">
              <div className="panel-header">
                <span className="panel-title"><ShieldAlert size={15} style={{ color: 'var(--accent-flare)' }} /> Captured Hidden Payload &amp; Evidence Fragments</span>
              </div>
              <div className="panel-body">
                {(forensics?.payload_samples || []).length === 0 ? (
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>No payload evidence fragments yet.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', maxHeight: 300, overflowY: 'auto' }}>
                    {forensics.payload_samples.slice(0, 6).map((sample) => (
                      <button
                        key={sample.event_id}
                        type="button"
                        onClick={() => setSelectedId(sample.event_id)}
                        className="tile-btn"
                        style={{
                          padding: '0.58rem 0.75rem',
                          borderRadius: 9,
                          background: '#070709',
                          border: '1px solid var(--border-subtle)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.32rem',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', width: '100%' }}>
                          <span className="mono" style={{ fontSize: '0.76rem', color: 'var(--accent-cyan)' }}>
                            {sample.method} {truncate(sample.path, 38)}
                          </span>
                          <SeverityBadge severity={sample.severity} />
                        </div>
                        <div className="mono" style={{ fontSize: '0.73rem', color: '#fde68a', wordBreak: 'break-all' }}>
                          {truncate(JSON.stringify(sample.evidence), 110)}
                        </div>
                        {sample.body_preview && (
                          <div className="mono" style={{ fontSize: '0.71rem', color: 'var(--text-muted)' }}>
                            body: {truncate(sample.body_preview, 80)}
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="two-col">
            <div className="panel">
              <div className="panel-header">
                <span className="panel-title">Severity &amp; Category Distribution</span>
              </div>
              <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                <SeverityRing distribution={data.stats.severity_distribution} />
                <DistributionBarList
                  items={data.stats.category_distribution}
                  onSelect={(cat) => navigate(`/events?category=${encodeURIComponent(cat)}`)}
                />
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
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                    {data.topTargets.map((t) => (
                      <button
                        key={t.path}
                        type="button"
                        onClick={() => navigate(`/events?search=${encodeURIComponent(t.path)}`)}
                        className="tile-btn"
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '0.75rem',
                          padding: '0.52rem 0.72rem',
                          borderRadius: 8,
                          background: '#070709',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
                        <span className="mono" style={{ fontSize: '0.8rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-primary)' }}>
                          {truncate(t.path, 54)}
                        </span>
                        <span className="badge" style={{ background: 'var(--accent-primary-soft)', color: 'var(--accent-primary)', border: '1px solid var(--border-strong)' }}>
                          {t.count}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Recent Pattern Matches with Inline Expandable Hidden Forensics */}
          <div className="panel">
            <div className="panel-header">
              <span className="panel-title">Recent Pattern Matches (Expand Row for Hidden Forensics)</span>
              <Link to="/events" className="btn btn-sm btn-ghost">
                View all →
              </Link>
            </div>
            {data.recent.length === 0 ? (
              <EmptyView
                title="No security events yet"
                subtitle="Use Execute Scenario above or run scripts/simulate_attacks.py against your local honeypot."
              />
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th style={{ width: 34 }}></th>
                      <th>Time</th>
                      <th>Observed Source IP</th>
                      <th>Category</th>
                      <th>Severity</th>
                      <th>Detectors</th>
                      <th>Behaviour</th>
                      <th>Target</th>
                      <th>Inspect</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recent.map((evt) => {
                      const bScore = evt.metadata?.behavior_score;
                      const band = getBehaviorBand(bScore);
                      const isExpanded = expandedRowId === evt.event_id;
                      const detNames = evt.detector_names || [];
                      return (
                        <Fragment key={evt.event_id}>
                          <tr className="clickable" onClick={() => setExpandedRowId(isExpanded ? null : evt.event_id)}>
                            <td>
                              {isExpanded ? <ChevronDown size={15} style={{ color: 'var(--accent-primary)' }} /> : <ChevronRight size={15} style={{ color: 'var(--text-muted)' }} />}
                            </td>
                            <td className="mono" style={{ whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                              {formatRelativeTime(evt.timestamp)}
                            </td>
                            <td className="mono">{evt.source_ip}</td>
                            <td><CategoryBadge category={evt.attack_category} /></td>
                            <td><SeverityBadge severity={evt.severity} /></td>
                            <td className="mono" style={{ color: detNames.length > 1 ? 'var(--accent-primary)' : 'var(--text-secondary)' }}>
                              {detNames.length || 1} rule{detNames.length > 1 ? 's' : ''}
                            </td>
                            <td className="mono" style={{ color: band.color, fontWeight: 600 }}>
                              {bScore !== undefined ? `${bScore}/100` : '—'}
                            </td>
                            <td className="mono">{evt.method} {truncate(evt.path || evt.target, 32)}</td>
                            <td>
                              <button
                                type="button"
                                className="btn btn-sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedId(evt.event_id);
                                }}
                              >
                                <Eye size={13} /> Deep View
                              </button>
                            </td>
                          </tr>
                          {isExpanded && (
                            <tr className="row-expand" style={{ background: 'rgba(255, 255, 255, 0.03)' }}>
                              <td colSpan={9} style={{ padding: '0.85rem 1.25rem' }}>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.75rem', fontSize: '0.78rem' }}>
                                  <div>
                                    <div className="hud-tag">Client Profile &amp; Port</div>
                                    <div className="mono" style={{ color: 'var(--accent-cyan)', wordBreak: 'break-all' }}>
                                      {evt.metadata?.client_class || 'Unknown'}
                                      {evt.metadata?.source_port ? ` · :${evt.metadata.source_port}` : ''}
                                      {evt.metadata?.user_agent ? ` · ${evt.metadata.user_agent}` : ''}
                                    </div>
                                  </div>
                                  <div>
                                    <div className="hud-tag">Detectors &amp; MITRE</div>
                                    <div className="mono" style={{ color: 'var(--text-primary)' }}>
                                      {detNames.join(', ') || evt.attack_category}
                                      {evt.metadata?.mitre?.technique_id ? ` [${evt.metadata.mitre.technique_id}]` : ''}
                                    </div>
                                  </div>
                                  <div>
                                    <div className="hud-tag">Obfuscation &amp; Username</div>
                                    <div className="mono" style={{ color: 'var(--accent-primary)' }}>
                                      {(evt.metadata?.obfuscation_techniques || []).join(', ') || 'none'}
                                      {evt.metadata?.attempted_username ? ` · user=${evt.metadata.attempted_username}` : ''}
                                    </div>
                                  </div>
                                  <div>
                                    <div className="hud-tag">Evidence Snapshot</div>
                                    <div className="mono" style={{ color: '#fde68a', wordBreak: 'break-all' }}>
                                      {truncate(JSON.stringify(evt.evidence || {}), 140)}
                                    </div>
                                  </div>
                                  {evt.metadata?.body_preview && (
                                    <div style={{ gridColumn: '1 / -1' }}>
                                      <div className="hud-tag">Redacted Body Preview</div>
                                      <div className="mono" style={{ color: 'var(--text-secondary)', wordBreak: 'break-all' }}>
                                        {evt.metadata.body_preview}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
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
        onAnnotated={() => loadDashboard(false)}
      />
    </div>
  );
}
