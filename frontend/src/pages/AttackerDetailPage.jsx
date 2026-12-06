import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Flag, Info, RefreshCw } from 'lucide-react';
import { attackersApi } from '../services/api';
import { useToast } from '../hooks/useToast';
import { formatTimestamp, getBehaviorBand, truncate } from '../utils/formatters';
import { CategoryBadge } from '../components/common/CategoryBadge';
import { SeverityBadge } from '../components/common/SeverityBadge';
import { ErrorView, LoadingPanel } from '../components/common/StateViews';
import { DistributionBarList, SeverityRing, TimelineAreaChart } from '../components/common/TelemetryCharts';
import { EventDetailDrawer } from '../components/events/EventDetailDrawer';

export function AttackerDetailPage() {
  const { ip } = useParams();
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const decodedIp = decodeURIComponent(ip || '');
  const [refreshing, setRefreshing] = useState(false);
  const [state, setState] = useState({
    id: null,
    summary: null,
    events: [],
    timeline: [],
    error: '',
  });
  const [selectedId, setSelectedId] = useState(null);
  const [flagVal, setFlagVal] = useState('watchlisted');
  const [flagNote, setFlagNote] = useState('');
  const [flagSaving, setFlagSaving] = useState(false);

  const reload = useCallback(
    (notify = false) => {
      if (!decodedIp) return;
      setRefreshing(true);
      Promise.all([
        attackersApi.get(decodedIp),
        attackersApi.events(decodedIp, { page: 1, page_size: 25 }),
        attackersApi.timeline(decodedIp, 48),
      ])
        .then(([summary, evts, tl]) => {
          setState({
            id: decodedIp,
            summary,
            events: evts?.events || [],
            timeline: tl?.timeline || [],
            error: '',
          });
          setFlagVal(summary?.watchlist_flag && summary.watchlist_flag !== 'none' ? summary.watchlist_flag : 'watchlisted');
          setFlagNote(summary?.watchlist_note || '');
          if (notify) pushToast({ type: 'success', title: `Refreshed ${decodedIp}` });
        })
        .catch((err) => {
          setState({
            id: decodedIp,
            summary: null,
            events: [],
            timeline: [],
            error: err.message || 'Unable to load source IP profile',
          });
          if (notify) pushToast({ type: 'error', title: 'Refresh failed', message: err.message });
        })
        .finally(() => setRefreshing(false));
    },
    [decodedIp, pushToast]
  );

  useEffect(() => {
    if (!decodedIp) return undefined;
    let active = true;
    Promise.all([
      attackersApi.get(decodedIp),
      attackersApi.events(decodedIp, { page: 1, page_size: 25 }),
      attackersApi.timeline(decodedIp, 48),
    ])
      .then(([summary, evts, tl]) => {
        if (!active) return;
        setState({
          id: decodedIp,
          summary,
          events: evts?.events || [],
          timeline: tl?.timeline || [],
          error: '',
        });
      })
      .catch((err) => {
        if (!active) return;
        setState({
          id: decodedIp,
          summary: null,
          events: [],
          timeline: [],
          error: err.message || 'Unable to load source IP profile',
        });
      });
    return () => {
      active = false;
    };
  }, [decodedIp]);

  const loading = state.id !== decodedIp;
  const band = getBehaviorBand(state.summary?.latest_behavior_score);
  const autoPct =
    state.summary?.latest_automation_score !== null &&
    state.summary?.latest_automation_score !== undefined
      ? `${Math.round(state.summary.latest_automation_score * 100)}%`
      : '—';

  async function handleSaveFlag(e) {
    e.preventDefault();
    setFlagSaving(true);
    try {
      await attackersApi.flag(decodedIp, { flag: flagVal, note: flagNote });
      pushToast({ type: 'success', title: `IP marked as ${flagVal.replace('_', ' ')}` });
      reload(false);
    } catch (err) {
      pushToast({ type: 'error', title: 'Flag update failed', message: err.message });
    } finally {
      setFlagSaving(false);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <Link to="/attackers" className="btn btn-sm">
            <ArrowLeft size={14} /> Back
          </Link>
          <div>
            <div className="hud-tag">OBSERVED SOURCE IP</div>
            <h1 className="mono" style={{ fontSize: '1.4rem', fontWeight: 700 }}>
              {decodedIp}
            </h1>
          </div>
        </div>
        <button type="button" className="btn btn-sm" onClick={() => reload(true)} disabled={refreshing}>
          <RefreshCw size={14} className={refreshing ? 'spin' : ''} /> Refresh
        </button>
      </div>

      <div className="notice-banner">
        <Info size={16} style={{ color: 'var(--accent-primary)', flexShrink: 0, marginTop: 2 }} />
        <span>
          Events below were observed together from this source IP and correlated by time — not proven to be a single person.
        </span>
      </div>

      {loading && <LoadingPanel rows={6} />}
      {!loading && state.error && <ErrorView message={state.error} onRetry={() => reload(true)} />}

      {!loading && !state.error && state.summary && (
        <>
          <div className="kpi-grid">
            <div className="panel panel-body">
              <div className="hud-tag">Total Events</div>
              <div className="mono" style={{ fontSize: '1.6rem', fontWeight: 700, marginTop: 6 }}>
                {state.summary.total_events}
              </div>
            </div>
            <div className="panel panel-body">
              <div className="hud-tag">Behaviour Score</div>
              <div className="mono" style={{ fontSize: '1.35rem', fontWeight: 700, marginTop: 6, color: band.color }}>
                {state.summary.latest_behavior_score !== null && state.summary.latest_behavior_score !== undefined
                  ? `${state.summary.latest_behavior_score}/100`
                  : '—'}
              </div>
              <div style={{ fontSize: '0.74rem', color: band.color }}>{band.label}</div>
            </div>
            <div className="panel panel-body">
              <div className="hud-tag">Automation Likelihood</div>
              <div className="mono" style={{ fontSize: '1.35rem', fontWeight: 700, marginTop: 6, color: 'var(--accent-primary)' }}>
                {autoPct}
              </div>
            </div>
            <div className="panel panel-body">
              <div className="hud-tag">First Seen</div>
              <div className="mono" style={{ fontSize: '0.88rem', marginTop: 8 }}>
                {formatTimestamp(state.summary.first_seen)}
              </div>
            </div>
            <div className="panel panel-body">
              <div className="hud-tag">Last Seen</div>
              <div className="mono" style={{ fontSize: '0.88rem', marginTop: 8 }}>
                {formatTimestamp(state.summary.last_seen)}
              </div>
            </div>
          </div>

          <form onSubmit={handleSaveFlag} className="panel panel-body" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.65rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600, fontSize: '0.88rem' }}>
              <Flag size={15} style={{ color: 'var(--accent-primary)' }} />
              Source Watchlist Tag:
              <span className="badge" style={{ background: 'var(--accent-primary-soft)', color: 'var(--accent-primary)', border: '1px solid var(--border-strong)' }}>
                {(state.summary.watchlist_flag || 'none').replace('_', ' ')}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', flex: '1 1 320px', justifyContent: 'flex-end' }}>
              <select className="field" value={flagVal} onChange={(e) => setFlagVal(e.target.value)}>
                <option value="watchlisted">Watchlisted</option>
                <option value="high_risk">High Risk</option>
                <option value="quarantined">Quarantined (SOAR)</option>
                <option value="trusted">Trusted / Lab</option>
                <option value="none">Clear Tag</option>
              </select>
              <input
                className="field"
                style={{ minWidth: 200 }}
                placeholder="Analyst note..."
                value={flagNote}
                onChange={(e) => setFlagNote(e.target.value)}
              />
              <button type="submit" className="btn btn-primary btn-sm" disabled={flagSaving}>
                {flagSaving ? 'Saving...' : 'Update Tag'}
              </button>
            </div>
          </form>

          {state.summary.dossier && (
            <div className="two-col">
              <div className="panel panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
                <div className="hud-tag" style={{ color: 'var(--accent-primary)' }}>
                  HACKER / CLIENT FORENSIC DOSSIER
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                  <span className="badge mono" style={{ background: '#070709', color: 'var(--text-secondary)', border: '1px solid var(--border-subtle)' }}>
                    scope: {state.summary.dossier.ip_scope}
                  </span>
                  {state.summary.dossier.max_risk_score > 0 && (
                    <span className="badge mono" style={{ background: 'var(--sev-critical-bg)', color: 'var(--sev-critical)', border: '1px solid var(--sev-critical-border)' }}>
                      max risk: {state.summary.dossier.max_risk_score}/100
                    </span>
                  )}
                  {(state.summary.dossier.source_ports_seen || []).length > 0 && (
                    <span className="badge mono" style={{ background: 'var(--accent-cyan-soft)', color: 'var(--accent-cyan)', border: '1px solid rgba(56,189,248,0.3)' }}>
                      ports: {state.summary.dossier.source_ports_seen.slice(0, 5).join(', ')}
                    </span>
                  )}
                  {state.summary.dossier.trap_cookie_reused_count > 0 && (
                    <span className="badge" style={{ background: 'var(--sev-critical-bg)', color: 'var(--sev-critical)', border: '1px solid var(--sev-critical-border)' }}>
                      Trap Cookie Reused ({state.summary.dossier.trap_cookie_reused_count}x)
                    </span>
                  )}
                </div>

                <div>
                  <div className="hud-tag" style={{ marginBottom: 4 }}>Tools &amp; User-Agents Observed</div>
                  {(state.summary.dossier.tools_observed || []).length === 0 ? (
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>None recorded yet.</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                      {state.summary.dossier.tools_observed.slice(0, 5).map((t) => (
                        <div key={t.user_agent} className="mono" style={{ fontSize: '0.75rem', color: 'var(--accent-cyan)', display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                          <span style={{ wordBreak: 'break-all' }}>{truncate(t.user_agent, 64)}</span>
                          <span style={{ color: 'var(--accent-primary)' }}>{t.count}x</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {(state.summary.dossier.usernames_tried || []).length > 0 && (
                  <div>
                    <div className="hud-tag" style={{ marginBottom: 4, color: 'var(--sev-critical)' }}>
                      Attempted Login Usernames (Passwords Redacted)
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                      {state.summary.dossier.usernames_tried.map((u) => (
                        <span key={u.username} className="badge mono" style={{ background: 'var(--sev-critical-bg)', color: '#fecdd3', border: '1px solid var(--sev-critical-border)', textTransform: 'none' }}>
                          {u.username} ({u.count})
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {(state.summary.dossier.forwarded_ips_claimed || []).length > 0 && (
                  <div>
                    <div className="hud-tag" style={{ marginBottom: 4 }}>Unverified Proxy Claims (X-Forwarded-For)</div>
                    <div className="mono" style={{ fontSize: '0.76rem', color: 'var(--accent-cyan)' }}>
                      {state.summary.dossier.forwarded_ips_claimed.join(', ')}
                    </div>
                  </div>
                )}
                {(state.summary.dossier.actor_fingerprints || []).length > 0 && (
                  <div>
                    <div className="hud-tag" style={{ marginBottom: 4, color: 'var(--accent-emerald)' }}>
                      IP-Independent Actor Fingerprints &amp; VPN Correlation
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                      {state.summary.dossier.actor_fingerprints.map((fp) => (
                        <span key={fp.fingerprint} className="badge mono" style={{ background: 'var(--accent-emerald-soft)', color: 'var(--accent-emerald)', border: '1px solid rgba(16,185,129,0.35)', textTransform: 'none' }}>
                          {fp.fingerprint} ({fp.count}x)
                        </span>
                      ))}
                      {(state.summary.dossier.header_leaked_ips || []).map((lip) => (
                        <span key={lip} className="badge mono" style={{ background: 'var(--sev-critical-bg)', color: '#fecdd3', border: '1px solid var(--sev-critical-border)', textTransform: 'none' }}>
                          leaked: {lip}
                        </span>
                      ))}
                      {(state.summary.dossier.linked_vpn_ips || []).map((vip) => (
                        <span key={vip} className="badge mono" style={{ background: 'var(--sev-high-bg)', color: 'var(--sev-high)', border: '1px solid var(--sev-high-border)', textTransform: 'none' }}>
                          rotated_ip: {vip}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="panel panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
                <div className="hud-tag" style={{ color: 'var(--accent-flare)' }}>
                  EVASION, MITRE &amp; TOP TARGETS
                </div>
                {Object.keys(state.summary.dossier.obfuscation_counts || {}).length > 0 && (
                  <div>
                    <div className="hud-tag" style={{ marginBottom: 4 }}>Obfuscation Techniques Used</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                      {Object.entries(state.summary.dossier.obfuscation_counts).map(([k, v]) => (
                        <span key={k} className="badge mono" style={{ background: 'var(--accent-primary-soft)', color: 'var(--accent-primary)', border: '1px solid var(--border-strong)', textTransform: 'none' }}>
                          {k.replace(/_/g, ' ')} ({v})
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {(state.summary.dossier.mitre_techniques || []).length > 0 && (
                  <div>
                    <div className="hud-tag" style={{ marginBottom: 4 }}>MITRE ATT&amp;CK Techniques</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                      {state.summary.dossier.mitre_techniques.map((m) => (
                        <span key={m.technique_id} className="badge mono" style={{ background: 'rgba(255,94,26,0.16)', color: '#fdba74', border: '1px solid rgba(255,94,26,0.38)', textTransform: 'none' }}>
                          {m.technique_id} ({m.tactic}) · {m.count}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {(state.summary.dossier.top_paths || []).length > 0 && (
                  <div>
                    <div className="hud-tag" style={{ marginBottom: 4 }}>Most Targeted Endpoints</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.28rem' }}>
                      {state.summary.dossier.top_paths.slice(0, 5).map((p) => (
                        <div key={p.path} className="mono" style={{ fontSize: '0.74rem', display: 'flex', justifyContent: 'space-between', gap: '0.5rem', color: 'var(--text-secondary)' }}>
                          <span style={{ wordBreak: 'break-all' }}>{truncate(p.path, 52)}</span>
                          <span style={{ color: 'var(--accent-primary)' }}>{p.count}x</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="panel">
            <div className="panel-header">
              <span className="panel-title">48-Hour Activity Timeline</span>
            </div>
            <div className="panel-body">
              <TimelineAreaChart points={state.timeline} />
            </div>
          </div>

          <div className="two-col">
            <div className="panel">
              <div className="panel-header">
                <span className="panel-title">Categories Triggered</span>
              </div>
              <div className="panel-body">
                <DistributionBarList
                  items={state.summary.category_counts}
                  color="var(--accent-primary)"
                  onSelect={(cat) => navigate(`/events?source_ip=${encodeURIComponent(decodedIp)}&category=${encodeURIComponent(cat)}`)}
                />
              </div>
            </div>
            <div className="panel">
              <div className="panel-header">
                <span className="panel-title">Severity Mix</span>
              </div>
              <div className="panel-body">
                <SeverityRing distribution={state.summary.severity_counts} />
              </div>
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <span className="panel-title">Recent Events From {decodedIp}</span>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Timestamp</th>
                    <th>Category</th>
                    <th>Severity</th>
                    <th>Method &amp; Path</th>
                  </tr>
                </thead>
                <tbody>
                  {state.events.map((evt) => (
                    <tr key={evt.event_id} className="clickable" onClick={() => setSelectedId(evt.event_id)}>
                      <td className="mono" style={{ color: 'var(--text-secondary)' }}>
                        {formatTimestamp(evt.timestamp)}
                      </td>
                      <td><CategoryBadge category={evt.attack_category} /></td>
                      <td><SeverityBadge severity={evt.severity} /></td>
                      <td className="mono">{evt.method} {truncate(evt.path, 68)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      <EventDetailDrawer
        eventId={selectedId}
        onClose={() => setSelectedId(null)}
        onSelectEvent={(id) => setSelectedId(id)}
        onAnnotated={() => reload(false)}
      />
    </div>
  );
}
