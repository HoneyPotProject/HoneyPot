// ── AnalyticsPage.jsx ─────────────────────────────────────
// Real telemetry charts powered by /api/statistics endpoints.

import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { truncate } from '../../utils/formatters';
import { Button } from '../../components/ui/Button';
import {
  EmptyState,
  ErrorState,
  GlassPanel,
  SeverityBadge,
  Skeleton,
  TiltCard,
} from '../../components/primitives';
import styles from './AnalyticsPage.module.css';

export function AnalyticsPage() {
  const [timeline, setTimeline] = useState([]);
  const [topTargets, setTopTargets] = useState([]);
  const [topSources, setTopSources] = useState([]);
  const [stats, setStats] = useState(null);
  const [hoveredPoint, setHoveredPoint] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [statRes, tlRes, targetRes, sourceRes] = await Promise.all([
        apiRequest('/api/statistics'),
        apiRequest('/api/statistics/timeline?hours=24'),
        apiRequest('/api/statistics/top-targets?limit=8'),
        apiRequest('/api/statistics/top-sources?limit=8'),
      ]);
      setStats(statRes);
      setTimeline(tlRes?.timeline || []);
      setTopTargets(targetRes?.top_targets || []);
      setTopSources(sourceRes?.top_sources || []);
    } catch (err) {
      setError(err.message || 'Unable to load analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadAnalytics();
    });
    return () => {
      active = false;
    };
  }, [loadAnalytics]);

  const maxBucket = Math.max(1, ...timeline.map((p) => p.count || 0));
  const maxTarget = Math.max(1, ...topTargets.map((t) => t.count || 0));
  const maxSource = Math.max(1, ...topSources.map((s) => s.count || 0));

  const chartW = 720;
  const chartH = 180;
  const points = timeline.map((pt, idx) => {
    const x = timeline.length <= 1 ? chartW / 2 : (idx / (timeline.length - 1)) * chartW;
    const y = chartH - ((pt.count || 0) / maxBucket) * (chartH - 20) - 6;
    return { ...pt, x, y };
  });

  const polylinePts = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const areaPts = points.length
    ? `0,${chartH} ${polylinePts} ${chartW},${chartH}`
    : '';

  const severities = Object.entries(stats?.severity_distribution || {});

  return (
    <div className={styles.page}>
      <div className={styles.compactHeader}>
        <div>
          <span className="hud-label">VECTOR TELEMETRY</span>
          <h1 className={styles.pageTitle}>Analytics &amp; Trends</h1>
          <p style={{ fontSize: '0.86rem', color: 'var(--color-text-secondary)', marginTop: '2px' }}>
            Hourly request volume, top targeted paths, and top observed source IPs from stored detections.
          </p>
        </div>

        <Button
          variant="primary"
          size="sm"
          onClick={loadAnalytics}
          leftIcon={<RefreshCw size={14} className={loading ? 'spinner' : ''} />}
        >
          Refresh
        </Button>
      </div>

      {error && (
        <ErrorState title="Failed to load analytics" message={error} onRetry={loadAnalytics} />
      )}

      {/* 24h Timeline Chart */}
      <TiltCard>
        <div className={styles.panelHead}>
          <div>
            <span className="hud-label">24H BUCKETED TIMELINE</span>
            <h2 className={styles.panelTitle}>Detection Volume Over Time</h2>
          </div>
          <span className="mono-value" style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)' }}>
            {timeline.length} buckets
          </span>
        </div>

        {loading && timeline.length === 0 ? (
          <Skeleton height="190px" />
        ) : timeline.length === 0 ? (
          <EmptyState
            title="No timeline data yet"
            description="Hourly buckets populate automatically as detections are persisted."
          />
        ) : (
          <div className={styles.chartWrap}>
            {hoveredPoint && (
              <div className={styles.chartTooltip}>
                {hoveredPoint.bucket}: {hoveredPoint.count} events
              </div>
            )}
            <svg viewBox={`0 0 ${chartW} ${chartH}`} className={styles.svgChart} role="img" aria-label="24 hour detection volume chart">
              <defs>
                <linearGradient id="chartAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--tva-amber)" stopOpacity="0.34" />
                  <stop offset="100%" stopColor="var(--tva-accent)" stopOpacity="0" />
                </linearGradient>
              </defs>
              <line x1="0" y1={chartH * 0.25} x2={chartW} y2={chartH * 0.25} className={styles.gridLine} />
              <line x1="0" y1={chartH * 0.55} x2={chartW} y2={chartH * 0.55} className={styles.gridLine} />
              <line x1="0" y1={chartH * 0.85} x2={chartW} y2={chartH * 0.85} className={styles.gridLine} />
              {areaPts && <polygon points={areaPts} className={styles.areaPath} />}
              {polylinePts && <polyline points={polylinePts} className={styles.linePath} />}
              {points.map((pt, i) => {
                const barH = Math.max(4, ((pt.count || 0) / maxBucket) * (chartH - 22));
                const barW = Math.max(6, Math.min(20, chartW / Math.max(points.length * 1.8, 1)));
                return (
                  <rect
                    key={pt.bucket || i}
                    x={Math.max(0, pt.x - barW / 2)}
                    y={chartH - barH}
                    width={barW}
                    height={barH}
                    className={styles.barCol}
                    onMouseEnter={() => setHoveredPoint(pt)}
                    onMouseLeave={() => setHoveredPoint(null)}
                  />
                );
              })}
            </svg>
          </div>
        )}
      </TiltCard>

      {/* Severity Summary */}
      <GlassPanel>
        <div className={styles.panelHead}>
          <div>
            <span className="hud-label">SEVERITY DISTRIBUTION</span>
            <h2 className={styles.panelTitle}>Events by Severity</h2>
          </div>
        </div>
        {loading && !stats ? (
          <Skeleton height="54px" />
        ) : severities.length === 0 ? (
          <EmptyState title="No severity metrics yet" description="Waiting for recorded detections." />
        ) : (
          <div className={styles.sevRow}>
            {severities.map(([sev, count]) => (
              <div key={sev} className={styles.sevStat}>
                <SeverityBadge severity={sev} />
                <strong className="mono-value" style={{ fontSize: '1.1rem', color: 'var(--color-accent-yellow)' }}>
                  {count}
                </strong>
              </div>
            ))}
          </div>
        )}
      </GlassPanel>

      {/* Top Targets & Top Observed Sources */}
      <div className={styles.grid12}>
        <div className={styles.col6}>
          <TiltCard>
            <div className={styles.panelHead}>
              <div>
                <span className="hud-label">ENDPOINTS PROBED</span>
                <h2 className={styles.panelTitle}>Top Targeted Paths</h2>
              </div>
            </div>
            {loading && topTargets.length === 0 ? (
              <Skeleton height="160px" />
            ) : topTargets.length === 0 ? (
              <EmptyState title="No targets recorded" description="No request paths logged yet." />
            ) : (
              <div className={styles.barList}>
                {topTargets.map((item) => {
                  const pct = Math.max(4, Math.round(((item.count || 0) / maxTarget) * 100));
                  return (
                    <div key={item.path} className={styles.barItem}>
                      <div className={styles.barMeta}>
                        <span className={styles.barLabel} title={item.path}>
                          {truncate(item.path || '/', 54)}
                        </span>
                        <span className={styles.barCount}>{item.count}</span>
                      </div>
                      <div className={styles.barTrack}>
                        <div className={styles.barFill} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </TiltCard>
        </div>

        <div className={styles.col6}>
          <TiltCard>
            <div className={styles.panelHead}>
              <div>
                <span className="hud-label">REMOTE ADDRESSES</span>
                <h2 className={styles.panelTitle}>Top Observed Source IPs</h2>
              </div>
            </div>
            {loading && topSources.length === 0 ? (
              <Skeleton height="160px" />
            ) : topSources.length === 0 ? (
              <EmptyState title="No source IPs recorded" description="No remote addresses logged yet." />
            ) : (
              <div className={styles.barList}>
                {topSources.map((item) => {
                  const pct = Math.max(4, Math.round(((item.count || 0) / maxSource) * 100));
                  return (
                    <div key={item.source_ip} className={styles.barItem}>
                      <div className={styles.barMeta}>
                        <span className={styles.barLabel}>{item.source_ip}</span>
                        <span className={styles.barCount}>{item.count}</span>
                      </div>
                      <div className={styles.barTrack}>
                        <div className={`${styles.barFill} ${styles.barFillPink}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </TiltCard>
        </div>
      </div>
    </div>
  );
}
