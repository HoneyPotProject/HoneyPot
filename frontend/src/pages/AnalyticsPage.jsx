import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { statisticsApi } from '../services/api';
import { truncate } from '../utils/formatters';
import { ErrorView, LoadingPanel } from '../components/common/StateViews';
import {
  DistributionBarList,
  HourlyPulseBars,
  TimelineAreaChart,
} from '../components/common/TelemetryCharts';

export function AnalyticsPage() {
  const [hours, setHours] = useState(24);
  const [state, setState] = useState({
    loadedHours: null,
    summary: null,
    timeline: [],
    hourly: [],
    targets: [],
    sources: [],
    error: '',
  });

  function loadAll(targetHours) {
    Promise.all([
      statisticsApi.summary(),
      statisticsApi.timeline(targetHours),
      statisticsApi.hourly(targetHours),
      statisticsApi.topTargets(10),
      statisticsApi.topSources(10),
    ])
      .then(([summary, tl, hr, targets, sources]) => {
        setState({
          loadedHours: targetHours,
          summary,
          timeline: tl?.timeline || [],
          hourly: hr?.hourly || [],
          targets: targets?.top_targets || [],
          sources: sources?.top_sources || [],
          error: '',
        });
      })
      .catch((err) => {
        setState((prev) => ({
          ...prev,
          loadedHours: targetHours,
          error: err.message || 'Unable to load analytics',
        }));
      });
  }

  useEffect(() => {
    let active = true;
    Promise.all([
      statisticsApi.summary(),
      statisticsApi.timeline(hours),
      statisticsApi.hourly(hours),
      statisticsApi.topTargets(10),
      statisticsApi.topSources(10),
    ])
      .then(([summary, tl, hr, targets, sources]) => {
        if (!active) return;
        setState({
          loadedHours: hours,
          summary,
          timeline: tl?.timeline || [],
          hourly: hr?.hourly || [],
          targets: targets?.top_targets || [],
          sources: sources?.top_sources || [],
          error: '',
        });
      })
      .catch((err) => {
        if (!active) return;
        setState((prev) => ({
          ...prev,
          loadedHours: hours,
          error: err.message || 'Unable to load analytics',
        }));
      });
    return () => {
      active = false;
    };
  }, [hours]);

  const loading = state.loadedHours !== hours;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <div className="hud-tag">TRENDS &amp; DISTRIBUTIONS</div>
          <h1 style={{ fontSize: '1.45rem', fontWeight: 700 }}>Threat Analytics</h1>
        </div>
        <div style={{ display: 'flex', gap: '0.4rem' }}>
          {[24, 72, 168].map((h) => (
            <button
              key={h}
              type="button"
              className={`btn btn-sm ${hours === h ? 'btn-primary' : ''}`}
              onClick={() => setHours(h)}
            >
              {h === 168 ? '7d' : `${h}h`}
            </button>
          ))}
        </div>
      </div>

      {!loading && state.error && <ErrorView message={state.error} onRetry={() => loadAll(hours)} />}
      {loading && <LoadingPanel rows={6} />}

      {!loading && !state.error && (
        <>
          <div className="two-col">
            <div className="panel">
              <div className="panel-header">
                <span className="panel-title">Detection Volume Over Time ({hours}h)</span>
              </div>
              <div className="panel-body">
                <TimelineAreaChart points={state.timeline} />
              </div>
            </div>

            <div className="panel">
              <div className="panel-header">
                <span className="panel-title">Activity by Hour of Day (UTC)</span>
              </div>
              <div className="panel-body">
                <HourlyPulseBars hours={state.hourly} />
              </div>
            </div>
          </div>

          <div className="two-col">
            <div className="panel">
              <div className="panel-header">
                <span className="panel-title">Most Targeted Paths</span>
              </div>
              <div className="panel-body">
                {state.targets.length === 0 ? (
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.84rem' }}>No paths recorded yet.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    {state.targets.map((row) => (
                      <div key={row.path} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.45rem 0.65rem', background: 'var(--bg-void)', borderRadius: 8, border: '1px solid var(--border-subtle)' }}>
                        <span className="mono" style={{ fontSize: '0.8rem' }}>{truncate(row.path, 48)}</span>
                        <span className="mono" style={{ color: 'var(--accent-amber)', fontWeight: 700 }}>{row.count}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="panel">
              <div className="panel-header">
                <span className="panel-title">Top Observed Source IPs</span>
              </div>
              <div className="panel-body">
                {state.sources.length === 0 ? (
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.84rem' }}>No sources recorded yet.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    {state.sources.map((row) => (
                      <div key={row.source_ip} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.45rem 0.65rem', background: 'var(--bg-void)', borderRadius: 8, border: '1px solid var(--border-subtle)' }}>
                        <Link to={`/attackers/${encodeURIComponent(row.source_ip)}`} className="mono" style={{ fontSize: '0.82rem' }}>
                          {row.source_ip}
                        </Link>
                        <span className="mono" style={{ color: 'var(--accent-cyan)', fontWeight: 700 }}>{row.count}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <span className="panel-title">Overall Category Breakdown</span>
            </div>
            <div className="panel-body">
              <DistributionBarList items={state.summary?.category_distribution || {}} color="var(--accent-cyan)" />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
