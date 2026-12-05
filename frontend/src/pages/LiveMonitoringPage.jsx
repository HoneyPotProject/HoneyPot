import { useState } from 'react';
import { Pause, Play, Radio, Trash2 } from 'lucide-react';
import { useEventStream } from '../hooks/useEventStream';
import { ALL_ATTACK_CATEGORIES, formatCategory, formatTimestamp, getBehaviorBand, truncate } from '../utils/formatters';
import { CategoryBadge } from '../components/common/CategoryBadge';
import { LabProbeRunner } from '../components/common/LabProbeRunner';
import { SeverityBadge } from '../components/common/SeverityBadge';
import { EmptyView } from '../components/common/StateViews';
import { EventDetailDrawer } from '../components/events/EventDetailDrawer';

export function LiveMonitoringPage() {
  const { status, paused, setPaused, events, reconnectCount, clearEvents } = useEventStream({
    enabled: true,
  });
  const [severityFilter, setSeverityFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [selectedId, setSelectedId] = useState(null);

  const visible = events.filter((e) => {
    const sevOk = severityFilter === 'all' || (e.severity || '').toLowerCase() === severityFilter;
    const catOk = categoryFilter === 'all' || (e.attack_category || '').toLowerCase() === categoryFilter;
    return sevOk && catOk;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <div className="hud-tag">WEBSOCKET /WS/EVENTS</div>
          <h1 style={{ fontSize: '1.45rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
            <Radio size={20} style={{ color: status === 'live' ? 'var(--accent-emerald)' : 'var(--accent-amber)' }} />
            Live Attack Stream
          </h1>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
          <span className="badge" style={{ background: 'var(--bg-panel)', border: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}>
            Status: {status} (reconnects: {reconnectCount})
          </span>
          <select className="field" value={severityFilter} onChange={(e) => setSeverityFilter(e.target.value)}>
            <option value="all">All Severities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
          <select className="field" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
            <option value="all">All Categories</option>
            {ALL_ATTACK_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {formatCategory(c)}
              </option>
            ))}
          </select>
          <button type="button" className="btn btn-sm" onClick={() => setPaused((p) => !p)}>
            {paused ? <><Play size={14} /> Resume</> : <><Pause size={14} /> Pause</>}
          </button>
          <button type="button" className="btn btn-sm" onClick={clearEvents}>
            <Trash2 size={14} /> Clear ({events.length}/200)
          </button>
        </div>
      </div>

      <LabProbeRunner compact />

      <div className="panel">
        {visible.length === 0 ? (
          <EmptyView
            title={paused ? 'Stream paused' : 'Listening for incoming probes...'}
            subtitle="New requests hitting the honeypot decoy port or decoy TCP ports stream here in real time. Buffer is capped at 200 recent events."
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Observed Source IP</th>
                  <th>Attack Type</th>
                  <th>Severity</th>
                  <th>Behaviour</th>
                  <th>Target</th>
                  <th>Reason</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((evt) => {
                  const bScore = evt.metadata?.behavior_score;
                  const band = getBehaviorBand(bScore);
                  return (
                    <tr key={evt.event_id} className="clickable" onClick={() => setSelectedId(evt.event_id)}>
                      <td className="mono" style={{ whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                        {formatTimestamp(evt.timestamp)}
                      </td>
                      <td className="mono">{evt.source_ip}</td>
                      <td><CategoryBadge category={evt.attack_category} /></td>
                      <td><SeverityBadge severity={evt.severity} /></td>
                      <td className="mono" style={{ color: band.color }}>
                        {bScore !== undefined ? `${bScore}/100` : '—'}
                      </td>
                      <td className="mono">{evt.method} {truncate(evt.target || evt.path, 36)}</td>
                      <td style={{ color: 'var(--text-secondary)' }}>
                        {truncate((evt.detection_reasons || [])[0] || 'Pattern matched', 62)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <EventDetailDrawer
        eventId={selectedId}
        onClose={() => setSelectedId(null)}
        onSelectEvent={(id) => setSelectedId(id)}
      />
    </div>
  );
}
