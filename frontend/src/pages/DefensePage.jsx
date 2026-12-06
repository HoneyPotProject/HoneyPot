import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  Copy,
  Download,
  FileCode2,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldBan,
  ShieldCheck,
  Target,
} from 'lucide-react';
import { attackersApi, defenseApi, statisticsApi } from '../services/api';
import { useToast } from '../hooks/useToast';
import { formatCategory, formatRelativeTime, truncate } from '../utils/formatters';
import { StatCard } from '../components/common/StatCard';
import { EmptyView, ErrorView, LoadingPanel } from '../components/common/StateViews';

const FLAG_STYLES = {
  quarantined: { bg: 'var(--sev-critical-bg)', color: 'var(--sev-critical)', border: 'var(--sev-critical-border)' },
  high_risk: { bg: 'var(--sev-high-bg)', color: 'var(--sev-high)', border: 'var(--sev-high-border)' },
  watchlisted: { bg: 'var(--sev-medium-bg)', color: 'var(--sev-medium)', border: 'var(--sev-medium-border)' },
  trusted: { bg: 'var(--accent-emerald-soft)', color: 'var(--accent-emerald)', border: 'rgba(16,185,129,0.4)' },
  none: { bg: 'rgba(255,255,255,0.06)', color: 'var(--text-muted)', border: 'var(--border-subtle)' },
};

export function DefensePage() {
  const { pushToast } = useToast();
  const [refreshing, setRefreshing] = useState(false);
  const [state, setState] = useState({ overview: null, iocs: null, forensics: null, loading: true, error: '' });
  const [fwFormat, setFwFormat] = useState('iptables');
  const [fwText, setFwText] = useState('');
  const [minRisk, setMinRisk] = useState(70);
  const [minEvents, setMinEvents] = useState(3);
  const [policyBusy, setPolicyBusy] = useState(false);
  const [policyRes, setPolicyRes] = useState(null);
  const [copiedFw, setCopiedFw] = useState(false);

  const loadAll = useCallback(
    async (notify = false, targetFmt = fwFormat) => {
      setRefreshing(true);
      try {
        const [overview, iocs, fw, forensics] = await Promise.all([
          defenseApi.overview(),
          defenseApi.iocs(300),
          defenseApi.firewallExport(targetFmt, true),
          statisticsApi.forensics(250).catch(() => null),
        ]);
        setState({ overview, iocs, forensics, loading: false, error: '' });
        setFwText(typeof fw === 'string' ? fw : JSON.stringify(fw, null, 2));
        if (notify) pushToast({ type: 'success', title: 'Defense & IOC feed refreshed' });
      } catch (err) {
        const msg = err.message || 'Could not load defense telemetry';
        setState((prev) => ({ ...prev, loading: false, error: msg }));
        if (notify) pushToast({ type: 'error', title: 'Refresh failed', message: msg });
      } finally {
        setRefreshing(false);
      }
    },
    [fwFormat, pushToast]
  );

  useEffect(() => {
    let active = true;
    Promise.all([
      defenseApi.overview(),
      defenseApi.iocs(300),
      defenseApi.firewallExport('iptables', true),
      statisticsApi.forensics(250).catch(() => null),
    ])
      .then(([overview, iocs, fw, forensics]) => {
        if (!active) return;
        setState({ overview, iocs, forensics, loading: false, error: '' });
        setFwText(typeof fw === 'string' ? fw : JSON.stringify(fw, null, 2));
      })
      .catch((err) => {
        if (!active) return;
        setState((prev) => ({ ...prev, loading: false, error: err.message || 'Could not load defense telemetry' }));
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleFormatSwitch(fmt) {
    setFwFormat(fmt);
    try {
      const fw = await defenseApi.firewallExport(fmt, true);
      setFwText(typeof fw === 'string' ? fw : JSON.stringify(fw, null, 2));
    } catch (err) {
      pushToast({ type: 'error', title: 'Export error', message: err.message });
    }
  }

  async function handleQuickFlag(ip, flag) {
    try {
      await attackersApi.flag(ip, { flag, note: `Updated from Active Defense Studio (${flag})` });
      pushToast({ type: 'success', title: `${ip} -> ${flag.replace('_', ' ')}` });
      loadAll(false);
    } catch (err) {
      pushToast({ type: 'error', title: 'Flag update failed', message: err.message });
    }
  }

  async function handleEvaluatePolicy(dryRun) {
    setPolicyBusy(true);
    try {
      const res = await defenseApi.evaluateQuarantine({
        min_risk_score: Number(minRisk),
        min_total_events: Number(minEvents),
        include_loopback: false,
        dry_run: dryRun,
      });
      setPolicyRes(res);
      pushToast({
        type: dryRun ? 'info' : 'success',
        title: dryRun ? 'Policy simulation complete' : 'Auto-quarantine policy enforced',
        message: `${res.matched_count} external IP(s) matched threshold (>=${minRisk} risk, >=${minEvents} events).`,
      });
      if (!dryRun) loadAll(false);
    } catch (err) {
      pushToast({ type: 'error', title: 'Policy evaluation failed', message: err.message });
    } finally {
      setPolicyBusy(false);
    }
  }

  function handleCopyFirewall() {
    navigator.clipboard
      ?.writeText(fwText)
      .then(() => {
        setCopiedFw(true);
        pushToast({ type: 'success', title: `Copied ${fwFormat} rules` });
        window.setTimeout(() => setCopiedFw(false), 1800);
      })
      .catch(() => pushToast({ type: 'error', title: 'Clipboard unavailable' }));
  }

  function handleDownloadIocs() {
    if (!state.iocs) return;
    const blob = new Blob([JSON.stringify(state.iocs, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'honeygrid-ioc-bundle.json';
    a.click();
    URL.revokeObjectURL(url);
    pushToast({ type: 'success', title: 'Downloaded IOC threat bundle' });
  }

  const ov = state.overview;
  const iocs = state.iocs;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <div className="hud-tag">SOAR CONTAINMENT &amp; THREAT INTEL</div>
          <h1 style={{ fontSize: '1.45rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
            <ShieldAlert size={21} style={{ color: 'var(--sev-critical)' }} />
            Active Defense &amp; IOC Matrix
          </h1>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-sm" onClick={handleDownloadIocs} disabled={!iocs}>
            <Download size={14} /> Export IOC Bundle JSON
          </button>
          <button type="button" className="btn btn-sm" onClick={() => loadAll(true)} disabled={refreshing}>
            <RefreshCw size={14} className={refreshing ? 'spin' : ''} /> {refreshing ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>
      </div>

      {state.error && <ErrorView message={state.error} onRetry={() => loadAll(true)} />}
      {state.loading && <LoadingPanel rows={6} />}

      {!state.loading && !state.error && ov && (
        <>
          <div className="kpi-grid stagger-in">
            <StatCard label="Observed Sources" value={ov.total_observed_sources} hint="Correlated distinct IPs" icon={Target} accent="primary" />
            <StatCard label="Quarantined IPs" value={ov.quarantined_count} hint="Explicitly blocked in SOAR registry" icon={ShieldBan} accent="critical" />
            <StatCard label="High-Risk Flagged" value={ov.high_risk_count} hint="Manual analyst escalations" icon={ShieldAlert} accent="amber" />
            <StatCard label="Unique Payload Hashes" value={(iocs?.payload_sha256 || []).length} hint="Deduplicated SHA-256 signatures" icon={FileCode2} accent="cyan" />
            <StatCard label="MITRE Techniques" value={(iocs?.mitre_techniques || []).length} hint="Active ATT&CK IDs observed" icon={ShieldCheck} accent="emerald" />
          </div>

          {/* Automated Quarantine Policy Evaluator + Firewall Exporter */}
          <div className="two-col">
            <div className="panel">
              <div className="panel-header">
                <span className="panel-title">
                  <ShieldBan size={15} style={{ color: 'var(--sev-critical)' }} /> Automated Quarantine Policy Engine
                </span>
              </div>
              <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                  Automatically flag external sources exceeding your composite risk &amp; event volume thresholds. Loopback (<code className="mono">127.0.0.1</code>) is protected by default.
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.78rem' }}>
                    <span className="hud-tag">Min Risk Score (0-100)</span>
                    <input className="field mono" type="number" min={20} max={100} value={minRisk} onChange={(e) => setMinRisk(e.target.value)} />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.78rem' }}>
                    <span className="hud-tag">Min Event Hits</span>
                    <input className="field mono" type="number" min={1} max={500} value={minEvents} onChange={(e) => setMinEvents(e.target.value)} />
                  </label>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <button type="button" className="btn btn-sm" onClick={() => handleEvaluatePolicy(true)} disabled={policyBusy}>
                    <Play size={13} /> Dry-Run Preview
                  </button>
                  <button type="button" className="btn btn-sm btn-danger" onClick={() => handleEvaluatePolicy(false)} disabled={policyBusy}>
                    <ShieldBan size={13} /> Enforce Quarantine Policy
                  </button>
                </div>
                {policyRes && (
                  <div className="mono row-expand" style={{ padding: '0.65rem 0.78rem', borderRadius: 8, background: '#050507', border: '1px solid var(--border-subtle)', fontSize: '0.77rem' }}>
                    {policyRes.dry_run ? '[DRY RUN]' : '[ENFORCED]'} matched={policyRes.matched_count}, newly_quarantined={policyRes.quarantined_new}
                    {policyRes.matched_count === 0 && ' — No non-loopback sources crossed threshold.'}
                  </div>
                )}
              </div>
            </div>

            <div className="panel">
              <div className="panel-header">
                <span className="panel-title">
                  <FileCode2 size={15} style={{ color: 'var(--accent-cyan)' }} /> Perimeter Blocklist Export
                </span>
                <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                  {['iptables', 'nftables', 'nginx', 'json'].map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      className={`btn btn-sm ${fwFormat === fmt ? 'btn-primary' : ''}`}
                      onClick={() => handleFormatSwitch(fmt)}
                    >
                      {fmt}
                    </button>
                  ))}
                  <button type="button" className="btn btn-sm" onClick={handleCopyFirewall}>
                    {copiedFw ? <Check size={13} /> : <Copy size={13} />} {copiedFw ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>
              <div className="panel-body">
                <pre
                  className="mono"
                  style={{
                    margin: 0,
                    padding: '0.75rem 0.85rem',
                    borderRadius: 9,
                    background: '#050507',
                    border: '1px solid var(--border-subtle)',
                    fontSize: '0.75rem',
                    color: 'var(--accent-emerald)',
                    maxHeight: 165,
                    overflowY: 'auto',
                    whiteSpace: 'pre-wrap',
                  }}
                >
                  {fwText || '# No non-loopback quarantined/high_risk IPs yet.'}
                </pre>
              </div>
            </div>
          </div>

          {/* Source Risk Matrix */}
          <div className="panel">
            <div className="panel-header">
              <span className="panel-title">Source Containment Matrix &amp; Kill-Chain Posture</span>
            </div>
            {ov.entries.length === 0 ? (
              <EmptyView title="No observed sources yet" subtitle="Run probes in the Command Center to populate risk posture." />
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Observed IP</th>
                      <th>Risk Score</th>
                      <th>Kill-Chain Stage</th>
                      <th>Actor FP / VPN</th>
                      <th>Tool / Hint</th>
                      <th>Last Vector</th>
                      <th>Events</th>
                      <th>Containment State</th>
                      <th>Last Seen</th>
                      <th>SOAR Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ov.entries.map((row) => {
                      const fs = FLAG_STYLES[row.watchlist_flag] || FLAG_STYLES.none;
                      return (
                        <tr key={row.source_ip}>
                          <td className="mono" style={{ fontWeight: 700 }}>
                            <Link to={`/attackers/${encodeURIComponent(row.source_ip)}`} style={{ color: 'var(--accent-cyan)' }}>
                              {row.source_ip}
                            </Link>
                            {row.is_loopback && <span className="hud-tag" style={{ marginLeft: 6 }}>(LAB)</span>}
                          </td>
                          <td className="mono" style={{ fontWeight: 700, color: row.risk_score >= 80 ? 'var(--sev-critical)' : row.risk_score >= 60 ? 'var(--sev-high)' : 'var(--text-primary)' }}>
                            {row.risk_score}/100 ({row.risk_grade})
                          </td>
                          <td className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                            {row.kill_chain_stage}
                          </td>
                          <td className="mono" style={{ fontSize: '0.74rem' }}>
                            <span style={{ color: 'var(--accent-emerald)' }}>{row.actor_fingerprint || '—'}</span>
                            {row.vpn_likelihood && row.vpn_likelihood !== 'LOW' && (
                              <span className="badge mono" style={{ marginLeft: 5, background: 'var(--sev-high-bg)', color: 'var(--sev-high)', border: '1px solid var(--sev-high-border)', fontSize: '0.62rem' }}>
                                {row.vpn_likelihood} VPN
                              </span>
                            )}
                          </td>
                          <td className="mono" style={{ fontSize: '0.78rem' }}>{truncate(row.client_tool_hint || '—', 22)}</td>
                          <td>{formatCategory(row.last_category)}</td>
                          <td className="mono">{row.total_events}</td>
                          <td>
                            <span className="badge" style={{ background: fs.bg, color: fs.color, border: `1px solid ${fs.border}` }}>
                              {row.watchlist_flag.replace('_', ' ')}
                            </span>
                          </td>
                          <td className="mono" style={{ color: 'var(--text-muted)' }}>{formatRelativeTime(row.last_seen)}</td>
                          <td>
                            <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap' }}>
                              <button type="button" className="btn btn-sm btn-danger" onClick={() => handleQuickFlag(row.source_ip, 'quarantined')}>
                                Quarantine
                              </button>
                              <button type="button" className="btn btn-sm" onClick={() => handleQuickFlag(row.source_ip, 'trusted')}>
                                Trust
                              </button>
                              {row.watchlist_flag !== 'none' && (
                                <button type="button" className="btn btn-sm btn-ghost" onClick={() => handleQuickFlag(row.source_ip, 'none')}>
                                  Clear
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* VPN / Proxy Evasion & Cross-IP Fingerprint Clusters */}
          {state.forensics && (
            <div className="panel">
              <div className="panel-header">
                <span className="panel-title">
                  <ShieldCheck size={15} style={{ color: 'var(--accent-emerald)' }} /> VPN / Proxy Masking &amp; Cross-IP Fingerprint Clusters
                </span>
                <span className="hud-tag">
                  VPN EVENTS: {state.forensics.vpn_evasion_events ?? 0} · IP ROTATIONS: {state.forensics.ip_rotation_events ?? 0}
                </span>
              </div>
              <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  Because attackers behind VPNs or Tor appear with a masked exit IP, HoneyGrid correlates requests by <strong style={{ color: 'var(--text-primary)' }}>non-IP HTTP header stack fingerprints</strong>, tracks <strong style={{ color: 'var(--text-primary)' }}>decoy trap cookies across IP switches</strong>, and flags any leaked RFC1918 proxy headers.
                </div>
                {(state.forensics.actor_clusters || []).length === 0 ? (
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>No actor clusters sampled yet.</div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '0.55rem' }}>
                    {state.forensics.actor_clusters.slice(0, 6).map((cl) => (
                      <div key={cl.actor_fingerprint} style={{ padding: '0.58rem 0.72rem', borderRadius: 8, background: '#070709', border: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span className="mono" style={{ color: 'var(--accent-emerald)', fontWeight: 700, fontSize: '0.78rem' }}>{cl.actor_fingerprint}</span>
                          <span className="badge mono" style={{ background: cl.distinct_ips > 1 ? 'var(--sev-critical-bg)' : '#111116', color: cl.distinct_ips > 1 ? 'var(--sev-critical)' : 'var(--text-secondary)', fontSize: '0.64rem' }}>
                            {cl.distinct_ips} IP(s) · {cl.vpn_likelihood} VPN
                          </span>
                        </div>
                        <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                          IPs: {(cl.ips || []).join(', ')}
                        </div>
                        <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--accent-cyan)' }}>
                          Tools: {(cl.tools || []).join(', ') || 'client'} · {cl.event_count} hits
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Deduplicated IOC Feed */}
          {iocs && (
            <div className="two-col">
              <div className="panel">
                <div className="panel-header">
                  <span className="panel-title">Deduplicated Payload SHA-256 IOCs</span>
                </div>
                <div className="panel-body" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.38rem', maxHeight: 210, overflowY: 'auto' }}>
                  {(iocs.payload_sha256 || []).length === 0 ? (
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>No payload digests collected yet.</span>
                  ) : (
                    iocs.payload_sha256.slice(0, 36).map((h) => (
                      <span key={h} className="badge mono" style={{ background: '#070709', border: '1px solid var(--border-subtle)', color: 'var(--accent-cyan)', textTransform: 'none' }}>
                        {h}
                      </span>
                    ))
                  )}
                </div>
              </div>

              <div className="panel">
                <div className="panel-header">
                  <span className="panel-title">Observed Scanner Tools &amp; Attempted Logins</span>
                </div>
                <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                    {(iocs.attempted_usernames || []).map((u) => (
                      <span key={u} className="badge mono" style={{ background: 'var(--sev-critical-bg)', color: '#fda4af', border: '1px solid var(--sev-critical-border)', textTransform: 'none' }}>
                        user:{u}
                      </span>
                    ))}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                    {(iocs.attacker_user_agents || []).slice(0, 10).map((ua) => (
                      <span key={ua.user_agent} className="badge mono" style={{ background: '#070709', border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)', textTransform: 'none' }}>
                        {truncate(ua.user_agent, 36)} ({ua.hits})
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
