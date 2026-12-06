import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  ChevronRight,
  Eye,
  Flame,
  Globe,
  Network,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Target,
  Terminal,
  Users,
} from 'lucide-react';
import { eventsApi, honeyportsApi, statisticsApi, systemApi } from '../services/api';
import { useStream } from '../hooks/useStream';
import { useToast } from '../hooks/useToast';
import { formatRelativeTime, truncate } from '../utils/formatters';
import { CategoryBadge } from '../components/common/CategoryBadge';
import { LabProbeRunner } from '../components/common/LabProbeRunner';
import { SeverityBadge } from '../components/common/SeverityBadge';
import { SolarThreatRadar } from '../components/common/SolarThreatRadar';
import { StatCard } from '../components/common/StatCard';
import { EmptyView, ErrorView, LoadingPanel } from '../components/common/StateViews';
import { SeverityRing, TimelineAreaChart } from '../components/common/TelemetryCharts';
import { EventDetailDrawer } from '../components/events/EventDetailDrawer';

export function DashboardPage() {
  const navigate = useNavigate();
  const { subscribe } = useStream();
  const { pushToast } = useToast();

  const [data, setData] = useState({
    stats: null,
    sys: null,
    forensics: null,
    honeyports: [],
    timeline: [],
    recent: [],
    loading: true,
    error: '',
  });
  const [refreshing, setRefreshing] = useState(false);
  const [showLab, setShowLab] = useState(false);
  const [chartTab, setChartTab] = useState('radar'); // radar | severity
  const [intelTab, setIntelTab] = useState('hacker'); // hacker | vpn
  const [selectedId, setSelectedId] = useState(null);

  const loadDashboard = useCallback(
    async (notify = false) => {
      try {
        const [stats, sys, forensics, hpRes, tl, evts] = await Promise.all([
          statisticsApi.summary(),
          systemApi.status().catch(() => null),
          statisticsApi.forensics(250).catch(() => null),
          honeyportsApi.list().catch(() => ({ honeyports: [] })),
          statisticsApi.timeline(24),
          eventsApi.list({ page: 1, page_size: 10, sort_by: 'timestamp', sort_dir: 'desc' }),
        ]);
        setData({
          stats,
          sys,
          forensics,
          honeyports: hpRes?.honeyports || [],
          timeline: tl?.timeline || [],
          recent: evts?.events || [],
          loading: false,
          error: '',
        });
        if (notify) {
          pushToast({
            type: 'success',
            title: 'Telemetry synced',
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
      honeyportsApi.list().catch(() => ({ honeyports: [] })),
      statisticsApi.timeline(24),
      eventsApi.list({ page: 1, page_size: 10, sort_by: 'timestamp', sort_dir: 'desc' }),
    ])
      .then(([stats, sys, forensics, hpRes, tl, evts]) => {
        if (!active) return;
        setData({
          stats,
          sys,
          forensics,
          honeyports: hpRes?.honeyports || [],
          timeline: tl?.timeline || [],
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
      }
    });
  }, [subscribe, loadDashboard]);

  function handleRefresh() {
    setRefreshing(true);
    loadDashboard(true);
  }

  const catMap = data.stats?.category_distribution || {};
  const forensics = data.forensics;
  const activeHpCount = data.honeyports.filter((h) => h.listening).length;
  const clusterCount = (forensics?.actor_clusters || []).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }} className="stagger-in">
      {/* Executive SOC Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <div className="hud-tag" style={{ color: 'var(--accent-emerald)' }}>
            EXECUTIVE OVERVIEW // {data.sys?.open_entry_mode || 'HONEYPOT SOC'}
          </div>
          <h1 style={{ fontSize: '1.52rem', fontWeight: 700 }}>Security Operations Overview</h1>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn btn-sm ${showLab ? 'btn-primary' : ''}`}
            onClick={() => setShowLab((v) => !v)}
          >
            <Terminal size={13} /> {showLab ? 'Hide Attack Lab' : 'Simulate / Lab'}
          </button>
          <Link to="/honeyports" className="btn btn-sm">
            <Plus size={13} /> HoneyPorts ({activeHpCount})
          </Link>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleRefresh} disabled={refreshing}>
            <RefreshCw size={14} className={refreshing ? 'spin' : ''} /> {refreshing ? 'Syncing...' : 'Sync'}
          </button>
        </div>
      </div>

      {showLab && <LabProbeRunner onExecuted={() => loadDashboard(false)} />}

      {data.error && <ErrorView message={data.error} onRetry={handleRefresh} />}
      {data.loading && <LoadingPanel rows={6} />}

      {!data.loading && !data.error && data.stats && (
        <>
          {/* 4-Card Clean KPI Row */}
          <div className="kpi-grid">
            <StatCard
              label="Total Captures"
              value={data.stats.total_events}
              hint={`${data.stats.events_last_24h} last 24h · Avg Risk ${forensics?.avg_risk_score ?? 0}/100`}
              icon={Activity}
              accent="primary"
            />
            <StatCard
              label="Sources & Actor Clusters"
              value={`${data.stats.unique_sources} / ${clusterCount}`}
              hint="IP addresses vs non-IP fingerprints"
              icon={Users}
              accent="cyan"
            />
            <StatCard
              label="VPN Evasion & Canaries"
              value={`${forensics?.vpn_evasion_events ?? 0} / ${forensics?.canary_triggered_events ?? 0}`}
              hint={`${forensics?.ip_rotation_events ?? 0} cross-IP rotation hits`}
              icon={ShieldAlert}
              accent="critical"
            />
            <StatCard
              label="Open Entry Port"
              value={data.sys?.honeypot_running ? `:${data.sys.honeypot_port}` : 'OFFLINE'}
              hint={`${data.sys?.honeypot_host || '127.0.0.1'} · ${activeHpCount} TCP HoneyPort(s)`}
              icon={Network}
              accent={data.sys?.honeypot_running ? 'emerald' : 'amber'}
            />
          </div>

          {/* Unified Analytics Bento Grid: Left Activity + Kill-Chain | Right Radar / Severity Toggle */}
          <div className="bento-hero">
            <div className="panel hud-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
              <div className="panel-header">
                <span className="panel-title">
                  <Flame size={15} style={{ color: 'var(--accent-primary)' }} /> 24-Hour Threat Activity &amp; Kill-Chain Progression
                </span>
                <span className="hud-tag">UTC STREAM</span>
              </div>
              <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <TimelineAreaChart points={data.timeline} height={190} />

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(112px, 1fr))', gap: '0.45rem' }}>
                  {['Reconnaissance', 'Exploit Probe', 'Credential Access', 'Cloud & Pivot', 'Execution', 'Canary Triggered'].map((stage) => {
                    const cnt = forensics?.kill_chain_distribution?.[stage] || 0;
                    const isCanary = stage === 'Canary Triggered';
                    return (
                      <div
                        key={stage}
                        style={{
                          padding: '0.45rem 0.58rem',
                          borderRadius: 7,
                          background: cnt > 0 ? (isCanary ? 'var(--sev-critical-bg)' : 'rgba(255,255,255,0.05)') : '#070709',
                          border: cnt > 0 ? (isCanary ? '1px solid var(--sev-critical-border)' : '1px solid var(--border-strong)') : '1px solid var(--border-subtle)',
                        }}
                      >
                        <div style={{ fontSize: '0.67rem', color: cnt > 0 ? 'var(--text-primary)' : 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {stage}
                        </div>
                        <div className="mono" style={{ fontSize: '0.96rem', fontWeight: 700, color: isCanary && cnt > 0 ? 'var(--sev-critical)' : 'var(--text-primary)' }}>
                          {cnt}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="panel hud-card" style={{ display: 'flex', flexDirection: 'column' }}>
              <div className="panel-header">
                <span className="panel-title">Threat Breakdown</span>
                <div style={{ display: 'flex', gap: '0.3rem' }}>
                  {[
                    { id: 'radar', label: 'Vector Radar' },
                    { id: 'severity', label: 'Severity Ring' },
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className={`btn btn-sm ${chartTab === t.id ? 'btn-primary' : ''}`}
                      style={{ minHeight: 28, padding: '0.2rem 0.58rem', fontSize: '0.73rem' }}
                      onClick={() => setChartTab(t.id)}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="panel-body" style={{ flex: 1, display: 'grid', placeItems: 'center' }}>
                {chartTab === 'radar' ? (
                  <SolarThreatRadar
                    categoryDistribution={catMap}
                    totalEvents={data.stats.total_events}
                    onSelectCategory={(cat) => navigate(`/events?category=${encodeURIComponent(cat)}`)}
                  />
                ) : (
                  <div style={{ width: '100%' }}>
                    <SeverityRing distribution={data.stats.severity_distribution} />
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Two Clean Actionable Panels: Open Entry Surface + Attacker & VPN Intel */}
          <div className="two-col">
            <div className="panel hud-card">
              <div className="panel-header">
                <span className="panel-title">
                  <Globe size={15} style={{ color: 'var(--accent-emerald)' }} /> Attacker Entry Port &amp; Protocol Decoys
                </span>
                <Link to="/honeyports" className="btn btn-sm btn-ghost">
                  Configure →
                </Link>
              </div>
              <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
                <div
                  style={{
                    padding: '0.68rem 0.85rem',
                    borderRadius: 9,
                    background: '#070709',
                    border: '1px solid rgba(16, 185, 129, 0.32)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.25rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <span className="mono" style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--accent-emerald)' }}>
                      PRIMARY OPEN ENTRY // {data.sys?.honeypot_host || '127.0.0.1'}:{data.sys?.honeypot_port || 8080}
                    </span>
                    <span className="hud-tag">
                      {data.sys?.honeypot_host === '0.0.0.0' ? 'PUBLIC / LAN EXPOSED' : 'USE --PUBLIC FOR LAN'}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                    Exposes interactive gateway <code className="mono">/</code>, <code className="mono">/console</code>, <code className="mono">/login</code>, <code className="mono">/api/v1/users</code>, and <code className="mono">/.aws/credentials</code> while locking the SOC Dashboard strictly on localhost.
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: '0.45rem' }}>
                  {data.honeyports.slice(0, 8).map((hp) => {
                    const probed = (forensics?.decoy_services_probed || []).find((d) => d.port === hp.port);
                    const hits = Math.max(hp.probe_count || 0, probed?.hits || 0);
                    return (
                      <button
                        key={hp.port}
                        type="button"
                        onClick={() => navigate('/honeyports')}
                        className="tile-btn"
                        style={{
                          padding: '0.48rem 0.65rem',
                          borderRadius: 7,
                          background: hits > 0 ? 'rgba(56,189,248,0.08)' : '#070709',
                          border: hits > 0 ? '1px solid rgba(56,189,248,0.34)' : '1px solid var(--border-subtle)',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                        }}
                      >
                        <span className="mono" style={{ fontSize: '0.76rem', fontWeight: 700, color: hits > 0 ? 'var(--accent-cyan)' : 'var(--text-primary)' }}>
                          :{hp.port} {hp.protocol_preset.toUpperCase()}
                        </span>
                        <span className="mono" style={{ fontSize: '0.72rem', color: hp.listening ? 'var(--accent-emerald)' : 'var(--text-muted)' }}>
                          {hits}x
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="panel hud-card">
              <div className="panel-header">
                <span className="panel-title">
                  <Target size={15} style={{ color: 'var(--sev-critical)' }} /> Hacker Forensics &amp; VPN Shield
                </span>
                <div style={{ display: 'flex', gap: '0.3rem' }}>
                  {[
                    { id: 'hacker', label: 'Hacker Intel' },
                    { id: 'vpn', label: 'VPN / Proxy Shield' },
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className={`btn btn-sm ${intelTab === t.id ? 'btn-primary' : ''}`}
                      style={{ minHeight: 28, padding: '0.2rem 0.58rem', fontSize: '0.73rem' }}
                      onClick={() => setIntelTab(t.id)}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {intelTab === 'hacker' ? (
                  <>
                    {(forensics?.usernames_tried || []).length > 0 && (
                      <div>
                        <div className="hud-tag" style={{ marginBottom: 4, color: 'var(--sev-critical)' }}>
                          Attempted Login Usernames (Passwords Redacted)
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.32rem' }}>
                          {forensics.usernames_tried.slice(0, 8).map((u) => (
                            <span key={u.username} className="badge mono" style={{ background: 'var(--sev-critical-bg)', color: '#fecdd3', border: '1px solid var(--sev-critical-border)', textTransform: 'none' }}>
                              {u.username} ({u.count})
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.32rem' }}>
                      {Object.entries(forensics?.obfuscation_distribution || {}).map(([obf, cnt]) => (
                        <span key={obf} className="badge mono" style={{ background: 'rgba(255,255,255,0.07)', color: 'var(--text-primary)', border: '1px solid var(--border-subtle)', textTransform: 'none' }}>
                          {obf.replace(/_/g, ' ')}: {cnt}
                        </span>
                      ))}
                      {(forensics?.mitre_techniques || []).slice(0, 5).map((m) => (
                        <span key={m.technique_id} className="badge mono" style={{ background: 'rgba(255,46,76,0.12)', color: '#fda4af', border: '1px solid rgba(255,46,76,0.34)', textTransform: 'none' }}>
                          {m.technique_id} · {m.count}
                        </span>
                      ))}
                    </div>

                    {(forensics?.top_user_agents || []).length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                        <div className="hud-tag">Top Scanner Tools &amp; User-Agents</div>
                        {forensics.top_user_agents.slice(0, 4).map((ua) => (
                          <div key={ua.user_agent} className="mono" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', padding: '0.36rem 0.6rem', background: '#070709', borderRadius: 6, border: '1px solid var(--border-subtle)' }}>
                            <span style={{ color: 'var(--accent-cyan)' }}>{truncate(ua.user_agent, 50)}</span>
                            <span style={{ color: 'var(--text-primary)', fontWeight: 700 }}>{ua.count}x</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
                    <div style={{ padding: '0.6rem 0.75rem', borderRadius: 8, background: '#070709', border: '1px solid var(--border-subtle)', fontSize: '0.77rem', color: 'var(--text-secondary)' }}>
                      <strong style={{ color: 'var(--text-primary)' }}>
                        <ShieldCheck size={13} style={{ display: 'inline', marginRight: 5, color: 'var(--accent-cyan)' }} />
                        If the hacker uses a VPN / Proxy:
                      </strong>{' '}
                      The raw socket sees only the VPN exit IP — not their ISP IP. HoneyGrid defends by generating an <strong>IP-independent stack fingerprint (<code className="mono">fp:...</code>)</strong>, tracking <strong>decoy trap cookies across VPN IP rotations</strong>, and flagging <strong>RFC1918 proxy header leaks</strong>.
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                      {Object.entries(forensics?.vpn_indicator_distribution || {}).map(([ind, cnt]) => (
                        <span key={ind} className="badge mono" style={{ background: 'rgba(56,189,248,0.12)', color: 'var(--accent-cyan)', border: '1px solid rgba(56,189,248,0.34)', textTransform: 'none' }}>
                          {ind.replace(/_/g, ' ')}: {cnt}
                        </span>
                      ))}
                      {(forensics?.private_ip_leaks || []).map((leak) => (
                        <span key={leak.ip} className="badge mono" style={{ background: 'var(--sev-critical-bg)', color: '#fecdd3', border: '1px solid var(--sev-critical-border)', textTransform: 'none' }}>
                          Header Leak: {leak.ip} ({leak.count}x)
                        </span>
                      ))}
                    </div>

                    {(forensics?.actor_clusters || []).length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                        <div className="hud-tag">Top Correlated Actor Clusters (Non-IP Stack Signatures)</div>
                        {forensics.actor_clusters.slice(0, 4).map((cl) => (
                          <div key={cl.actor_fingerprint} className="mono" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.73rem', padding: '0.36rem 0.6rem', background: '#070709', borderRadius: 6, border: '1px solid var(--border-subtle)' }}>
                            <span style={{ color: 'var(--text-primary)' }}>
                              {cl.actor_fingerprint} · {cl.tools.join(', ') || 'client'}
                            </span>
                            <span style={{ color: cl.distinct_ips > 1 ? 'var(--sev-critical)' : 'var(--accent-cyan)' }}>
                              {cl.distinct_ips} IP(s) · {cl.event_count} hits
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Clean Live Incidents Table (No Duplicate Accordion) */}
          <div className="panel">
            <div className="panel-header">
              <span className="panel-title">Recent Detections</span>
              <Link to="/events" className="btn btn-sm btn-ghost">
                All Events <ChevronRight size={14} />
              </Link>
            </div>
            {data.recent.length === 0 ? (
              <EmptyView
                title="No security events captured yet"
                subtitle="Click Simulate / Lab above or connect to the open HoneyPort to record live telemetry."
              />
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Time</th>
                      <th>Observed IP</th>
                      <th>Fingerprint / Tool</th>
                      <th>Category</th>
                      <th>Severity</th>
                      <th>Risk</th>
                      <th>Target</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recent.map((evt) => {
                      const meta = evt.metadata || {};
                      const risk = meta.risk_score;
                      const vpnHigh = meta.vpn_proxy_likelihood === 'HIGH';
                      return (
                        <tr key={evt.event_id} className="clickable" onClick={() => setSelectedId(evt.event_id)}>
                          <td className="mono" style={{ whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                            {formatRelativeTime(evt.timestamp)}
                          </td>
                          <td className="mono">
                            {evt.source_ip}
                            {vpnHigh && (
                              <span className="badge mono" style={{ marginLeft: 6, background: 'var(--sev-high-bg)', color: 'var(--sev-high)', border: '1px solid var(--sev-high-border)', fontSize: '0.62rem' }}>
                                VPN/PROXY
                              </span>
                            )}
                          </td>
                          <td className="mono" style={{ fontSize: '0.75rem', color: 'var(--accent-cyan)' }}>
                            {meta.actor_fingerprint || meta.client_tool_hint || '—'}
                          </td>
                          <td><CategoryBadge category={evt.attack_category} /></td>
                          <td><SeverityBadge severity={evt.severity} /></td>
                          <td className="mono" style={{ fontWeight: 700, color: risk >= 80 ? 'var(--sev-critical)' : 'var(--text-primary)' }}>
                            {risk !== undefined ? `${risk}/100` : '—'}
                          </td>
                          <td className="mono">{evt.method} {truncate(evt.path || evt.target, 34)}</td>
                          <td>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedId(evt.event_id);
                              }}
                            >
                              <Eye size={13} /> Inspect
                            </button>
                          </td>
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
        onAnnotated={() => loadDashboard(false)}
      />
    </div>
  );
}
