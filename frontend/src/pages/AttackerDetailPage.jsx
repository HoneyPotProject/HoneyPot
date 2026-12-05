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
