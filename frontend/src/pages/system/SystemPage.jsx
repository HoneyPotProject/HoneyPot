// ── SystemPage.jsx ────────────────────────────────────────
// Real backend status, queue metrics, and registered detector status.

import { useCallback, useEffect, useState } from 'react';
import { Activity, Cpu, Database, Radio, RefreshCw } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { useToast } from '../../hooks/useToast';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import {
  EmptyState,
  ErrorState,
  GlassPanel,
  Skeleton,
  StatCard,
  StatusDot,
} from '../../components/primitives';
import styles from './SystemPage.module.css';

export function SystemPage() {
  const { pushToast } = useToast();
  const [metrics, setMetrics] = useState(null);
  const [detectors, setDetectors] = useState([]);
  const [togglingName, setTogglingName] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadSystem = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [sysRes, detRes] = await Promise.all([
        apiRequest('/api/system/metrics'),
        apiRequest('/api/detectors'),
      ]);
      setMetrics(sysRes);
      setDetectors(detRes?.detectors || []);
    } catch (err) {
      setError(err.message || 'Unable to load system metrics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadSystem();
    });
    return () => {
      active = false;
    };
  }, [loadSystem]);

  const handleToggleDetector = async (detector) => {
    setTogglingName(detector.name);
    try {
      const updated = await apiRequest(`/api/detectors/${encodeURIComponent(detector.name)}`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled: !detector.enabled }),
      });
      setDetectors((prev) => prev.map((d) => (d.name === detector.name ? updated : d)));
      pushToast({
        type: 'success',
        title: `${detector.name} ${updated.enabled ? 'enabled' : 'disabled'}`,
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Detector update failed',
        message: err.message || 'Unable to update detector state.',
      });
    } finally {
      setTogglingName(null);
    }
  };

  const queuePct = metrics ? Math.round((metrics.queue_utilization || 0) * 100) : 0;

  return (
    <div className={styles.page}>
      <div className={styles.compactHeader}>
        <div>
          <span className="hud-label">ENGINE DIAGNOSTICS</span>
          <h1 className={styles.pageTitle}>System &amp; Detectors</h1>
          <p style={{ fontSize: '0.86rem', color: 'var(--color-text-secondary)', marginTop: '2px' }}>
            Live listener health, queue capacity, WebSocket clients, and active detection modules.
          </p>
        </div>

        <Button
          variant="primary"
          size="sm"
          onClick={loadSystem}
          leftIcon={<RefreshCw size={14} className={loading ? 'spinner' : ''} />}
        >
          Refresh
        </Button>
      </div>

      {error && (
        <ErrorState title="System check failed" message={error} onRetry={loadSystem} />
      )}

      <section className={styles.grid12} aria-label="System KPIs">
        {loading && !metrics ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className={styles.col3}>
              <GlassPanel><Skeleton height="64px" /></GlassPanel>
            </div>
          ))
        ) : (
          <>
            <div className={styles.col3}>
              <StatCard
                label="Processed Events"
                value={metrics?.processed_events ?? 0}
                subtitle={`Dropped: ${metrics?.dropped_events ?? 0}`}
                icon={Activity}
                tone="medium"
              />
            </div>
            <div className={styles.col3}>
              <StatCard
                label="Queue Depth"
                value={metrics?.queue_depth ?? 0}
                subtitle={`Capacity ${metrics?.queue_capacity ?? 0} (${queuePct}%)`}
                icon={Cpu}
                tone={queuePct > 75 ? 'high' : 'low'}
              />
            </div>
            <div className={styles.col3}>
              <StatCard
                label="WS Connections"
                value={metrics?.ws_connections ?? 0}
                subtitle={`Honeypot port ${metrics?.honeypot_port ?? '—'}`}
                icon={Radio}
                tone="medium"
              />
            </div>
            <div className={styles.col3}>
              <StatCard
                label="Uptime (Seconds)"
                value={Math.round(metrics?.uptime_seconds ?? 0)}
                subtitle={`DB: ${metrics?.database_status || 'unknown'}`}
                icon={Database}
                tone={metrics?.database_status === 'ok' ? 'low' : 'critical'}
              />
            </div>
          </>
        )}
      </section>

      {metrics && (
        <GlassPanel>
          <div className={styles.metricsStrip}>
            <div className={styles.metricBox}>
              <span className="hud-label">Backend</span>
              <StatusDot
                status={metrics.backend_status === 'healthy' ? 'connected' : 'offline'}
                label={metrics.backend_status || 'unknown'}
              />
            </div>
            <div className={styles.metricBox}>
              <span className="hud-label">Honeypot Listener</span>
              <StatusDot
                status={metrics.honeypot_running ? 'connected' : 'offline'}
                label={metrics.honeypot_running ? 'Listening' : 'Stopped'}
              />
            </div>
            <div className={styles.metricBox}>
              <span className="hud-label">Decoy Port Monitor</span>
              <StatusDot
                status={
                  metrics.decoy_ports_running
                    ? 'connected'
                    : metrics.decoy_ports_enabled
                      ? 'reconnecting'
                      : 'offline'
                }
                label={
                  metrics.decoy_ports_running
                    ? `Active (${(metrics.decoy_ports || []).join(', ')})`
                    : metrics.decoy_ports_enabled
                      ? 'Configured / Not Bound'
                      : 'Disabled'
                }
              />
            </div>
            <div className={styles.metricBox}>
              <span className="hud-label">Database</span>
              <StatusDot
                status={metrics.database_status === 'ok' ? 'connected' : 'critical'}
                label={metrics.database_status === 'ok' ? 'Connected' : 'Error'}
              />
            </div>
            <div className={styles.metricBox}>
              <span className="hud-label">Processing Errors</span>
              <span className={styles.metricVal}>{metrics.processing_errors ?? 0}</span>
            </div>
          </div>
        </GlassPanel>
      )}

      <GlassPanel padding="none" className={styles.tablePanel}>
        <div className={styles.tableHead}>
          <div>
            <span className="hud-label">REGISTERED MODULES</span>
            <h2 style={{ fontSize: '1rem', fontWeight: 700 }}>Detection Engine Modules ({detectors.length})</h2>
          </div>
        </div>

        {loading && detectors.length === 0 ? (
          <div style={{ padding: 'var(--space-5)' }}><Skeleton height="120px" /></div>
        ) : detectors.length === 0 ? (
          <EmptyState title="No detectors reported" description="The backend returned an empty detector list." />
        ) : (
          <div className={styles.tableWrap} role="region" aria-label="Registered detectors">
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Detector</th>
                  <th>Category</th>
                  <th>Mode / Rules</th>
                  <th>Status</th>
                  <th>Detections</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {detectors.map((d) => (
                  <tr key={d.name}>
                    <td><strong className="mono-value">{d.name}</strong></td>
                    <td style={{ textTransform: 'capitalize' }}>{String(d.category || '').replace(/_/g, ' ')}</td>
                    <td className="mono-value">
                      {d.mode || 'stateless'} · {d.rule_count ?? 0}
                    </td>
                    <td>
                      <Badge variant={d.enabled ? 'success' : 'default'}>
                        {d.enabled ? 'ENABLED' : 'DISABLED'}
                      </Badge>
                    </td>
                    <td className="mono-value">{d.detection_count ?? 0}</td>
                    <td>
                      <Button
                        variant={d.enabled ? 'outline' : 'primary'}
                        size="sm"
                        loading={togglingName === d.name}
                        onClick={() => handleToggleDetector(d)}
                      >
                        {d.enabled ? 'Disable' : 'Enable'}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </GlassPanel>
    </div>
  );
}
