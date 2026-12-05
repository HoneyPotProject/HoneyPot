import { useEffect, useState } from 'react';
import { CheckCircle2, Cpu, Database, Lock, Network, RefreshCw, ShieldCheck, XCircle } from 'lucide-react';
import { systemApi } from '../services/api';
import { formatCategory, formatDuration, formatTimestamp } from '../utils/formatters';
import { StatCard } from '../components/common/StatCard';
import { LabProbeRunner } from '../components/common/LabProbeRunner';
import { ErrorView, LoadingPanel } from '../components/common/StateViews';

export function SystemPage() {
  const [state, setState] = useState({
    status: null,
    detectors: [],
    audit: [],
    loading: true,
    error: '',
  });

  function refresh() {
    Promise.all([systemApi.metrics(), systemApi.detectors(), systemApi.audit(30)])
      .then(([status, detRes, auditRes]) => {
        setState({
          status,
          detectors: detRes?.detectors || [],
          audit: auditRes?.entries || [],
          loading: false,
          error: '',
        });
      })
      .catch((err) => {
        setState((prev) => ({
          ...prev,
          loading: false,
          error: err.message || 'Unable to load system status',
        }));
      });
  }

  useEffect(() => {
    let active = true;
    Promise.all([systemApi.metrics(), systemApi.detectors(), systemApi.audit(30)])
      .then(([status, detRes, auditRes]) => {
        if (!active) return;
        setState({
          status,
          detectors: detRes?.detectors || [],
          audit: auditRes?.entries || [],
          loading: false,
          error: '',
        });
      })
      .catch((err) => {
        if (!active) return;
        setState((prev) => ({
          ...prev,
          loading: false,
          error: err.message || 'Unable to load system status',
        }));
      });
    return () => {
      active = false;
    };
  }, []);

  const st = state.status;
  const limits = st?.engine_limits || {};

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <div className="hud-tag">RUNTIME HEALTH, HARDENING &amp; AUDIT</div>
          <h1 style={{ fontSize: '1.45rem', fontWeight: 700 }}>System &amp; Detectors</h1>
        </div>
        <button type="button" className="btn btn-sm" onClick={refresh}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {state.error && <ErrorView message={state.error} onRetry={refresh} />}
      {state.loading && <LoadingPanel rows={5} />}

      {!state.loading && !state.error && st && (
        <>
          <LabProbeRunner compact onExecuted={refresh} />

          <div className="kpi-grid">
            <StatCard
              label="Database"
              value={st.database_status?.toUpperCase()}
              hint="SQLite WAL mode + busy timeout"
              icon={Database}
              accent={st.database_status === 'ok' ? 'emerald' : 'critical'}
            />
            <StatCard
              label="HTTP Listener"
              value={st.honeypot_running ? `:${st.honeypot_port}` : 'EXTERNAL'}
              hint={st.honeypot_running ? 'Embedded HTTP decoy active' : 'Two-process standalone mode'}
              icon={Cpu}
              accent={st.honeypot_running ? 'emerald' : 'amber'}
            />
            <StatCard
              label="Decoy TCP Ports"
              value={st.decoy_ports_enabled ? `${st.decoy_ports?.length || 5} Ports` : 'Disabled'}
              hint={(st.decoy_ports || []).join(', ')}
              icon={Network}
              accent={st.decoy_monitor_running ? 'emerald' : 'amber'}
            />
            <StatCard
              label="Queue Depth"
              value={`${st.queue_depth} / ${st.queue_capacity}`}
              hint={`Dropped: ${st.dropped_events} | Errors: ${st.processing_errors}`}
              accent="cyan"
            />
            <StatCard
              label="Processed"
              value={st.processed_events}
              hint={`WS clients: ${st.ws_connections} | Up ${formatDuration(st.uptime_seconds)}`}
              accent="amber"
            />
          </div>

          <div className="panel panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600, fontSize: '0.92rem' }}>
              <Lock size={16} style={{ color: 'var(--accent-amber)' }} />
              Engine Isolation &amp; Hardening Limits (Active)
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.6rem' }}>
              {[
                ['Max Body Bytes', limits.max_body_bytes ?? 16384],
                ['Max Header Bytes', limits.max_header_bytes ?? 8192],
                ['Max URL Length', limits.max_url_length ?? 2048],
                ['Decode Round Cap', limits.max_decode_rounds ?? 3],
                ['Tracked IPs Cap', limits.max_tracked_sources ?? 10000],
                ['Endpoint Threshold', `${limits.endpoint_enum_distinct_paths ?? 15} paths`],
                ['Brute Force Cap', `${limits.brute_force_attempts ?? 5} tries`],
                ['Port Scan Cap', `${limits.port_scan_distinct_ports ?? 5} ports`],
              ].map(([label, val]) => (
                <div key={label} style={{ padding: '0.55rem 0.7rem', borderRadius: 8, background: 'var(--bg-void)', border: '1px solid var(--border-subtle)' }}>
                  <div className="hud-tag">{label}</div>
                  <div className="mono" style={{ fontSize: '0.92rem', fontWeight: 600, marginTop: 3 }}>{val}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <span className="panel-title">Registered Detection Modules ({state.detectors.length})</span>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Detector</th>
                    <th>Category</th>
                    <th>Rules</th>
                    <th>Status</th>
                    <th>Hits</th>
                    <th>Description</th>
                  </tr>
                </thead>
                <tbody>
                  {state.detectors.map((det) => (
                    <tr key={det.name}>
                      <td className="mono" style={{ fontWeight: 600 }}>{det.name}</td>
                      <td>{formatCategory(det.category)}</td>
                      <td className="mono">{det.rule_count || 'Stateful'}</td>
                      <td>
                        {det.enabled ? (
                          <span style={{ color: 'var(--accent-emerald)', display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '0.8rem' }}>
                            <CheckCircle2 size={14} /> Enabled
                          </span>
                        ) : (
                          <span style={{ color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '0.8rem' }}>
                            <XCircle size={14} /> Disabled
                          </span>
                        )}
                      </td>
                      <td className="mono">{det.detection_count}</td>
                      <td style={{ color: 'var(--text-secondary)' }}>{det.description || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <span className="panel-title">
                <ShieldCheck size={16} style={{ color: 'var(--accent-cyan)' }} />
                Management Audit Log ({state.audit.length})
              </span>
            </div>
            {state.audit.length === 0 ? (
              <div className="panel-body" style={{ color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                No audit entries recorded yet.
              </div>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Timestamp</th>
                      <th>Actor</th>
                      <th>Action</th>
                      <th>Source IP</th>
                      <th>Detail</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.audit.map((entry) => (
                      <tr key={entry.id}>
                        <td className="mono" style={{ color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                          {formatTimestamp(entry.timestamp)}
                        </td>
                        <td className="mono">{entry.actor}</td>
                        <td>
                          <span className="badge" style={{ background: 'var(--bg-void)', border: '1px solid var(--border-subtle)', color: 'var(--accent-cyan)', textTransform: 'none' }}>
                            {entry.action}
                          </span>
                        </td>
                        <td className="mono" style={{ color: 'var(--text-secondary)' }}>{entry.source_ip || '—'}</td>
                        <td style={{ color: 'var(--text-secondary)' }}>{entry.detail || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
