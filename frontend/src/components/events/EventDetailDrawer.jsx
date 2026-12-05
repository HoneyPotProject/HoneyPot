import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, Cpu, Link2, MessageSquarePlus, Shield, X } from 'lucide-react';
import { eventsApi } from '../../services/api';
import { formatTimestamp, getBehaviorBand, truncate } from '../../utils/formatters';
import { CategoryBadge } from '../common/CategoryBadge';
import { SeverityBadge } from '../common/SeverityBadge';

const STATUS_OPTIONS = ['new', 'under_review', 'reviewed', 'false_positive'];

export function EventDetailDrawer({ eventId, onClose, onSelectEvent, onAnnotated }) {
  const [state, setState] = useState({ id: null, detail: null, error: '' });
  const [status, setStatus] = useState('under_review');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');

  useEffect(() => {
    if (!eventId) return undefined;
    let active = true;
    eventsApi
      .get(eventId)
      .then((res) => {
        if (!active) return;
        setState({ id: eventId, detail: res, error: '' });
        setStatus(res.investigation_status || 'new');
        setSaveMsg('');
      })
      .catch((err) => {
        if (!active) return;
        setState({ id: eventId, detail: null, error: err.message || 'Could not load event detail' });
      });
    return () => {
      active = false;
    };
  }, [eventId]);

  if (!eventId) return null;

  const loading = state.id !== eventId;
  const detail = loading ? null : state.detail;
  const error = loading ? '' : state.error;

  const meta = detail?.metadata || {};
  const hasBehavior = meta.behavior_score !== undefined;
  const behaviorBand = getBehaviorBand(meta.behavior_score);
  const autoPct =
    meta.automation_score !== undefined ? Math.round(Number(meta.automation_score) * 100) : null;

  async function handleSaveAnnotation(e) {
    e.preventDefault();
    setSaving(true);
    setSaveMsg('');
    try {
      await eventsApi.annotate(eventId, { status, notes: notes.trim() || null });
      const refreshed = await eventsApi.get(eventId);
      setState({ id: eventId, detail: refreshed, error: '' });
      setNotes('');
      setSaveMsg('Annotation saved.');
      if (onAnnotated) onAnnotated();
    } catch (err) {
      setSaveMsg(err.message || 'Failed to save annotation.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 50,
        background: 'rgba(2, 6, 18, 0.72)',
        display: 'flex',
        justifyContent: 'flex-end',
      }}
      onClick={onClose}
    >
      <aside
        style={{
          width: 'min(580px, 100vw)',
          height: '100%',
          background: 'var(--bg-canvas)',
          borderLeft: '1px solid var(--border-strong)',
          overflowY: 'auto',
          padding: '1.25rem 1.4rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '1.05rem',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.85rem' }}>
          <div>
            <div className="hud-tag">EVENT INSPECTOR</div>
            <div className="mono" style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
              {truncate(eventId, 42)}
            </div>
          </div>
          <button type="button" className="btn btn-sm btn-ghost" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        {loading && <div className="skeleton-line" style={{ height: 64 }} />}
        {error && <div style={{ color: 'var(--sev-critical)', fontSize: '0.85rem' }}>{error}</div>}

        {detail && !loading && (
          <>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
              <SeverityBadge severity={detail.severity} />
              <CategoryBadge category={detail.attack_category} />
              <span className="badge" style={{ background: 'var(--bg-panel-elevated)', color: 'var(--text-secondary)' }}>
                Confidence {Math.round((detail.confidence || 0) * 100)}%
              </span>
              <span className="badge" style={{ background: 'var(--accent-amber-soft)', color: 'var(--accent-amber)' }}>
                Triage: {(detail.investigation_status || 'new').replace('_', ' ')}
              </span>
            </div>

            <div className="panel panel-body" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', fontSize: '0.84rem' }}>
              <div>
                <div className="hud-tag">Observed Source IP</div>
                <Link to={`/attackers/${encodeURIComponent(detail.source_ip)}`} className="mono">
                  {detail.source_ip}
                </Link>
              </div>
              <div>
                <div className="hud-tag">Timestamp</div>
                <div className="mono">{formatTimestamp(detail.timestamp)}</div>
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <div className="hud-tag">Request</div>
                <div className="mono" style={{ wordBreak: 'break-all' }}>
                  {detail.method} {truncate(detail.path || detail.target, 220)}
                </div>
              </div>
              {(detail.detector_names || []).length > 0 && (
                <div style={{ gridColumn: '1 / -1' }}>
                  <div className="hud-tag" style={{ marginBottom: 4 }}>Detectors Fired</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                    {detail.detector_names.map((d) => (
                      <span key={d} className="badge" style={{ background: 'var(--bg-void)', border: '1px solid var(--border-subtle)', color: 'var(--accent-cyan)', textTransform: 'none' }}>
                        <Cpu size={11} /> {d}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {(hasBehavior || autoPct !== null || meta.session_request_count !== undefined) && (
              <div className="panel panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.86rem', fontWeight: 600 }}>
                  <Activity size={15} style={{ color: 'var(--accent-cyan)' }} />
                  Behavioural &amp; Automation Analysis
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.65rem' }}>
                  <div>
                    <div className="hud-tag">Behaviour Score</div>
                    <div className="mono" style={{ fontSize: '1.05rem', fontWeight: 700, color: behaviorBand.color }}>
                      {hasBehavior ? `${meta.behavior_score}/100` : '—'}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: behaviorBand.color }}>{behaviorBand.label}</div>
                  </div>
                  <div>
                    <div className="hud-tag">Automation Hint</div>
                    <div className="mono" style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--accent-cyan)' }}>
                      {autoPct !== null ? `${autoPct}%` : '—'}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Timing/rate heuristic</div>
                  </div>
                  <div>
                    <div className="hud-tag">Session Hits</div>
                    <div className="mono" style={{ fontSize: '1.05rem', fontWeight: 700 }}>
                      {meta.session_request_count ?? '—'}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Idle-gap window</div>
                  </div>
                </div>
              </div>
            )}

            <div>
              <div className="hud-tag" style={{ marginBottom: '0.45rem' }}>
                Detection Reasons (Pattern Matches)
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                {(detail.detection_reasons || []).map((reason, idx) => (
                  <div
                    key={idx}
                    style={{
                      padding: '0.55rem 0.75rem',
                      borderRadius: 8,
                      background: 'var(--bg-panel)',
                      border: '1px solid var(--border-subtle)',
                      fontSize: '0.83rem',
                    }}
                  >
                    <Shield size={13} style={{ display: 'inline', marginRight: 6, color: 'var(--accent-amber)' }} />
                    {reason}
                  </div>
                ))}
              </div>
            </div>

            <div>
              <div className="hud-tag" style={{ marginBottom: '0.45rem' }}>
                Redacted Evidence Fragments
              </div>
              <pre
                className="mono"
                style={{
                  padding: '0.75rem',
                  borderRadius: 8,
                  background: '#050811',
                  border: '1px solid var(--border-subtle)',
                  fontSize: '0.76rem',
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                  color: '#cbd5e1',
                }}
              >
                {JSON.stringify(detail.evidence || {}, null, 2)}
              </pre>
            </div>

            {(detail.related_events || []).length > 0 && (
              <div>
                <div className="hud-tag" style={{ marginBottom: '0.45rem' }}>
                  Observed Together From {detail.source_ip}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  {detail.related_events.slice(0, 5).map((rel) => (
                    <button
                      key={rel.event_id}
                      type="button"
                      onClick={() => onSelectEvent && onSelectEvent(rel.event_id)}
                      className="btn btn-sm"
                      style={{
                        justifyContent: 'space-between',
                        textAlign: 'left',
                        width: '100%',
                        background: 'var(--bg-panel)',
                      }}
                    >
                      <span className="mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <Link2 size={12} style={{ color: 'var(--accent-cyan)' }} />
                        {truncate(rel.path, 32)}
                      </span>
                      <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
                        <SeverityBadge severity={rel.severity} />
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <form onSubmit={handleSaveAnnotation} className="panel panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 600, fontSize: '0.88rem' }}>
                <MessageSquarePlus size={16} style={{ color: 'var(--accent-amber)' }} />
                Analyst Review &amp; Notes
              </div>
              <select className="field" value={status} onChange={(e) => setStatus(e.target.value)}>
                {STATUS_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt.replace('_', ' ')}
                  </option>
                ))}
              </select>
              <textarea
                className="field"
                rows={2}
                placeholder="Add triage note (plain text)..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                <span style={{ fontSize: '0.78rem', color: 'var(--accent-emerald)' }}>{saveMsg}</span>
                <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
                  {saving ? 'Saving...' : 'Save Review'}
                </button>
              </div>

              {(detail.annotations || []).length > 0 && (
                <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '0.6rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                  {detail.annotations.map((ann) => (
                    <div key={ann.id} style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                      <strong style={{ color: 'var(--text-primary)' }}>{ann.status}</strong> — {ann.notes || 'No note'}{' '}
                      <span className="mono" style={{ color: 'var(--text-muted)' }}>
                        ({formatTimestamp(ann.created_at)})
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </form>
          </>
        )}
      </aside>
    </div>
  );
}
