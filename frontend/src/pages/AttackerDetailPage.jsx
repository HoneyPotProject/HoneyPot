import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Info } from 'lucide-react';
import { attackersApi } from '../services/api';
import { formatTimestamp, getBehaviorBand, truncate } from '../utils/formatters';
import { CategoryBadge } from '../components/common/CategoryBadge';
import { SeverityBadge } from '../components/common/SeverityBadge';
import { ErrorView, LoadingPanel } from '../components/common/StateViews';
import { DistributionBarList, SeverityRing, TimelineAreaChart } from '../components/common/TelemetryCharts';
import { EventDetailDrawer } from '../components/events/EventDetailDrawer';

export function AttackerDetailPage() {
  const { ip } = useParams();
  const decodedIp = decodeURIComponent(ip || '');
  const [state, setState] = useState({
    id: null,
    summary: null,
    events: [],
    timeline: [],
    error: '',
  });
  const [selectedId, setSelectedId] = useState(null);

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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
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

      <div className="notice-banner">
        <Info size={16} style={{ color: 'var(--accent-cyan)', flexShrink: 0, marginTop: 2 }} />
        <span>
          Events below were observed together from this source IP and correlated by time — not proven to be a single person.
        </span>
      </div>

      {loading && <LoadingPanel rows={6} />}
      {!loading && state.error && <ErrorView message={state.error} />}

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
              <div className="mono" style={{ fontSize: '1.35rem', fontWeight: 700, marginTop: 6, color: 'var(--accent-cyan)' }}>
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
                <DistributionBarList items={state.summary.category_counts} color="var(--accent-amber)" />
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
      />
    </div>
  );
}
