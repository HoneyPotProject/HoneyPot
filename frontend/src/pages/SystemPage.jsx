import { useEffect, useState } from 'react';
import { CheckCircle2, Cpu, Database, RefreshCw, XCircle } from 'lucide-react';
import { systemApi } from '../services/api';
import { formatCategory, formatDuration } from '../utils/formatters';
import { StatCard } from '../components/common/StatCard';
import { ErrorView, LoadingPanel } from '../components/common/StateViews';

export function SystemPage() {
  const [state, setState] = useState({ status: null, detectors: [], loading: true, error: '' });

  function refresh() {
    Promise.all([systemApi.metrics(), systemApi.detectors()])
      .then(([status, detRes]) => {
        setState({
          status,
          detectors: detRes?.detectors || [],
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
    Promise.all([systemApi.metrics(), systemApi.detectors()])
      .then(([status, detRes]) => {
        if (!active) return;
        setState({
          status,
          detectors: detRes?.detectors || [],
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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <div className="hud-tag">RUNTIME HEALTH &amp; REGISTRY</div>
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
          <div className="kpi-grid">
            <StatCard
              label="Database"
              value={st.database_status?.toUpperCase()}
              hint="SQLite WAL mode"
              icon={Database}
              accent={st.database_status === 'ok' ? 'emerald' : 'critical'}
            />
            <StatCard
              label="Decoy Listener"
              value={st.honeypot_running ? `:${st.honeypot_port}` : 'EXTERNAL'}
              hint={st.honeypot_running ? 'Embedded HTTP listener active' : 'Two-process standalone mode'}
              icon={Cpu}
              accent={st.honeypot_running ? 'emerald' : 'amber'}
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
        </>
      )}
    </div>
  );
}
