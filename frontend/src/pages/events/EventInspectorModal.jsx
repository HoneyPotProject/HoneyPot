// ── EventInspectorModal.jsx ────────────────────────────────
// Dark-first Glass Forensic Inspector using native <dialog> + SeverityBadge.

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  FileCode2,
  Globe,
  MessageSquarePlus,
  ShieldAlert,
  Terminal,
  X,
} from 'lucide-react';
import { apiRequest } from '../../services/api';
import { useEffects } from '../../hooks/useEffects';
import { useToast } from '../../hooks/useToast';
import { truncate } from '../../utils/formatters';
import { Button } from '../../components/ui/Button';
import { SeverityBadge } from '../../components/primitives/SeverityBadge';
import styles from './EventInspectorModal.module.css';

const TABS = [
  { id: 'overview', label: 'Detections & Context', icon: ShieldAlert },
  { id: 'evidence', label: 'Payload & Evidence', icon: FileCode2 },
  { id: 'related', label: 'Related Activity', icon: Activity },
  { id: 'triage', label: 'Analyst Triage', icon: MessageSquarePlus },
];

const TRIAGE_STATUSES = [
  { value: 'new', label: 'New' },
  { value: 'under_review', label: 'Under Review' },
  { value: 'reviewed', label: 'Reviewed' },
  { value: 'false_positive', label: 'False Positive' },
];

function formatCategory(cat) {
  if (!cat) return 'Unknown Threat';
  return cat.replace(/_/g, ' ');
}

function formatRelativeTime(ts) {
  if (!ts) return '';
  const diffSec = Math.floor((Date.now() - new Date(ts).getTime()) / 1000);
  if (Number.isNaN(diffSec) || diffSec < 0) return '';
  if (diffSec < 60) return `${diffSec}s ago`;
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export function EventInspectorModal({
  event,
  isOpen,
  onClose,
  onPrev,
  onNext,
  hasPrev = false,
  hasNext = false,
  onSelectRelated,
  onFilterByIp,
}) {
  const dialogRef = useRef(null);
  const shellRef = useRef(null);
  const tablistRef = useRef(null);
  const tabIndicatorRef = useRef(null);
  const tabRefs = useRef({});
  const stepDirRef = useRef(0);
  const titleId = useId();
  const { reduceEffects } = useEffects();
  const { pushToast } = useToast();
  const [activeTab, setActiveTab] = useState('overview');
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [copiedKey, setCopiedKey] = useState(null);
  const [wrapJson, setWrapJson] = useState(true);

  const [triageStatus, setTriageStatus] = useState('under_review');
  const [triageNotes, setTriageNotes] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [noteError, setNoteError] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  // Fallback light-dismiss for browsers without <dialog closedby="any">
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    const onPointerDown = (e) => { pressedOutside = isOutside(e); };
    const onPointerUp = (e) => {
      if (pressedOutside && isOutside(e)) onClose();
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, [onClose]);

  useEffect(() => {
    if (!isOpen || !event?.event_id) return;

    let cancelled = false;
    const loadDetail = async () => {
      await Promise.resolve();
      if (cancelled) return;
      setDetail(null);
      setDetailLoading(true);
      setNoteError('');
      try {
        const res = await apiRequest(`/api/events/${encodeURIComponent(event.event_id)}`);
        if (!cancelled && res) {
          setDetail(res);
          if (res.investigation_status) {
            setTriageStatus(res.investigation_status);
          }
        }
      } catch {
        // Fallback to list-item event data silently
      } finally {
        if (!cancelled) setDetailLoading(false);
      }
    };

    loadDetail();
    return () => {
      cancelled = true;
    };
  }, [isOpen, event?.event_id]);

  useEffect(() => {
    if (!isOpen || !event?.event_id) return;
    const dir = stepDirRef.current;
    stepDirRef.current = 0;
    const reduced =
      reduceEffects || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (dir !== 0 && !reduced && shellRef.current?.animate) {
      shellRef.current.animate(
        [
          {
            opacity: 0.75,
            transform: `perspective(1000px) translate3d(${dir * 26}px, 0, 0) rotateY(${-dir * 7}deg)`,
          },
          {
            opacity: 1,
            transform: 'perspective(1000px) translate3d(0, 0, 0) rotateY(0deg)',
          },
        ],
        { duration: 220, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
      );
    }
  }, [isOpen, event?.event_id, reduceEffects]);

  useLayoutEffect(() => {
    if (!isOpen) return undefined;
    const syncIndicator = () => {
      const btn = tabRefs.current[activeTab];
      const bar = tabIndicatorRef.current;
      if (!btn || !bar) return;
      bar.style.transform = `translate3d(${btn.offsetLeft}px, 0, 0)`;
      bar.style.width = `${btn.offsetWidth}px`;
      bar.style.opacity = '1';
    };
    syncIndicator();
    window.addEventListener('resize', syncIndicator);
    return () => window.removeEventListener('resize', syncIndicator);
  }, [isOpen, activeTab, event?.event_id]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      const tag = document.activeElement?.tagName;
      const role = document.activeElement?.getAttribute?.('role');
      if (tag === 'TEXTAREA' || tag === 'INPUT' || role === 'tab') return;
      if (e.key === 'ArrowLeft' && hasPrev && onPrev) {
        e.preventDefault();
        stepDirRef.current = -1;
        onPrev();
      } else if (e.key === 'ArrowRight' && hasNext && onNext) {
        e.preventDefault();
        stepDirRef.current = 1;
        onNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, hasPrev, hasNext, onPrev, onNext]);

  const active = detail || event;
  if (!active) return null;

  const severity = (active.severity || 'low').toLowerCase();
  const confidencePct = Math.round((active.confidence || 0) * 100);
  const reasons = active.detection_reasons || [];
  const detectors = active.detector_names || [];
  const relatedEvents = detail?.related_events || [];
  const annotations = detail?.annotations || [];
  const metadata = active.metadata || {};
  const evidenceJson = JSON.stringify(active.evidence || {}, null, 2);

  const heroClass =
    severity === 'critical'
      ? styles.heroCritical
      : severity === 'high'
        ? styles.heroHigh
        : severity === 'medium'
          ? styles.heroMedium
          : styles.heroLow;

  const meterClass =
    severity === 'critical'
      ? styles.meterFillCritical
      : severity === 'high'
        ? styles.meterFillHigh
        : severity === 'medium'
          ? styles.meterFillMedium
          : styles.meterFillLow;

  const copyValue = async (key, text) => {
    const labels = {
      id: 'Event ID copied to clipboard',
      ip: 'Observed IP copied to clipboard',
      curl: 'cURL command copied to clipboard',
      json: 'Evidence JSON copied to clipboard',
    };
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      pushToast({
        type: 'success',
        title: 'Copied',
        message: labels[key] || 'Copied to clipboard',
      });
      setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1600);
    } catch {
      pushToast({
        type: 'warning',
        title: 'Clipboard blocked',
        message: 'Browser denied clipboard write access',
      });
    }
  };

  const handleSaveAnnotation = async (e) => {
    e.preventDefault();
    if (!triageNotes.trim()) {
      setNoteError('Please enter an investigation note.');
      return;
    }
    setSavingNote(true);
    setNoteError('');
    try {
      await apiRequest(`/api/events/${encodeURIComponent(active.event_id)}/annotation`, {
        method: 'POST',
        body: JSON.stringify({
          status: triageStatus,
          notes: triageNotes.trim(),
          analyst_id: 'soc-analyst',
        }),
      });
      setTriageNotes('');
      const refreshed = await apiRequest(`/api/events/${encodeURIComponent(active.event_id)}`);
      setDetail(refreshed);
      pushToast({
        type: 'success',
        title: 'Triage updated',
        message: `Status set to ${triageStatus.replace(/_/g, ' ')}`,
      });
    } catch (err) {
      const msg = err.message || 'Failed to save annotation.';
      setNoteError(msg);
      pushToast({ type: 'error', title: 'Triage failed', message: msg });
    } finally {
      setSavingNote(false);
    }
  };

  const handleTabKeyDown = (e, idx) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const next = TABS[(idx + 1) % TABS.length];
      setActiveTab(next.id);
      document.getElementById(`tab-${next.id}`)?.focus();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prev = TABS[(idx - 1 + TABS.length) % TABS.length];
      setActiveTab(prev.id);
      document.getElementById(`tab-${prev.id}`)?.focus();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      closedby="any"
      onClose={onClose}
      aria-labelledby={titleId}
    >
      <div ref={shellRef} className={styles.shell}>
        {/* Top Command Bar */}
        <div className={styles.topBar}>
          <div className={styles.topBarLeft}>
            <span className={styles.topBarLabel}>Forensic Inspector</span>
            <button
              type="button"
              className={styles.eventIdChip}
              onClick={() => copyValue('id', active.event_id)}
              title="Copy Event ID"
            >
              <span>{active.event_id}</span>
              {copiedKey === 'id' ? <Check size={12} /> : <Copy size={12} />}
            </button>
          </div>

          <div className={styles.topBarActions}>
            <button
              type="button"
              className={styles.navBtn}
              disabled={!hasPrev}
              onClick={() => {
                stepDirRef.current = -1;
                onPrev?.();
              }}
              title="Previous event (Left Arrow)"
            >
              <ChevronLeft size={14} /> Prev
            </button>
            <button
              type="button"
              className={styles.navBtn}
              disabled={!hasNext}
              onClick={() => {
                stepDirRef.current = 1;
                onNext?.();
              }}
              title="Next event (Right Arrow)"
            >
              Next <ChevronRight size={14} />
            </button>
            <button
              type="button"
              className={styles.closeBtn}
              onClick={onClose}
              aria-label="Close event inspector"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Scrollable Inspector Body */}
        <div className={styles.scrollArea}>
          <section className={`${styles.hero} ${heroClass}`}>
            <div className={styles.heroMain}>
              <div className={styles.heroBadges}>
                <SeverityBadge severity={severity} label={`${severity.toUpperCase()} SEVERITY`} />
                <span className={styles.statusPill}>
                  Status: {(detail?.investigation_status || 'new').replace(/_/g, ' ')}
                </span>
                {active.target && (
                  <span className={styles.statusPill}>Target: {truncate(active.target, 32)}</span>
                )}
              </div>

              <h1 id={titleId} className={styles.heroTitle}>
                {truncate(formatCategory(active.attack_category), 64)}
              </h1>

              <div className={styles.heroMetaRow}>
                <button
                  type="button"
                  className={`${styles.metaChip} ${styles.metaChipBtn}`}
                  onClick={() => copyValue('ip', active.source_ip)}
                  title="Copy Observed Source IP"
                >
                  <Globe size={14} />
                  <span>Observed IP: {active.source_ip}</span>
                  {copiedKey === 'ip' ? <Check size={13} /> : <Copy size={13} />}
                </button>

                {onFilterByIp && (
                  <button
                    type="button"
                    className={`${styles.metaChip} ${styles.metaChipBtn}`}
                    onClick={() => {
                      onFilterByIp(active.source_ip);
                      onClose();
                    }}
                  >
                    Filter all from IP
                  </button>
                )}

                <span className={styles.metaChip}>
                  <Clock size={14} />
                  <span>
                    {new Date(active.timestamp).toLocaleString()}
                    {formatRelativeTime(active.timestamp)
                      ? ` (${formatRelativeTime(active.timestamp)})`
                      : ''}
                  </span>
                </span>
              </div>
            </div>

            <div className={styles.confidenceCard}>
              <div className={styles.confidenceHeader}>
                <span className={styles.confidenceLabel}>Confidence</span>
                <span className={styles.confidenceValue}>{confidencePct}%</span>
              </div>
              <div
                className={styles.meterTrack}
                role="progressbar"
                aria-valuenow={confidencePct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Detection confidence"
              >
                <div
                  className={`${styles.meterFill} ${meterClass}`}
                  style={{ width: `${confidencePct}%` }}
                />
              </div>
              <span style={{ fontSize: '0.74rem', color: 'var(--color-text-muted)' }}>
                {detectors.length > 0
                  ? `${detectors.length} detector${detectors.length > 1 ? 's' : ''} triggered`
                  : 'Heuristic signature match'}
              </span>
            </div>
          </section>

          <div className={styles.wireStrip}>
            <div className={styles.wireLeft}>
              <span className={styles.methodPill}>{active.method || 'GET'}</span>
              <code className={styles.wirePath}>{truncate(active.path || '/', 240)}</code>
            </div>
            <button
              type="button"
              className={styles.copyBtn}
              onClick={() => {
                if (active.method === 'TCP') {
                  const safeIp = String(active.source_ip || '127.0.0.1').replace(/'/g, "'\\''");
                  const portMatch = String(active.path || '').match(/:(\d+)/);
                  const portArg = portMatch ? portMatch[1] : '2222,2121,3307,8081,9090';
                  copyValue('curl', `nc -vz '${safeIp}' ${portArg}`);
                  return;
                }
                const safeMethod = String(active.method || 'GET').replace(/[^A-Z]/gi, '') || 'GET';
                const safeUrl = `http://target${active.path || '/'}`.replace(/'/g, "'\\''");
                copyValue('curl', `curl -X ${safeMethod} '${safeUrl}'`);
              }}
            >
              {copiedKey === 'curl' ? <Check size={13} /> : <Terminal size={13} />}
              {copiedKey === 'curl' ? 'Copied' : active.method === 'TCP' ? 'Copy Probe' : 'Copy cURL'}
            </button>
          </div>

          <div ref={tablistRef} className={styles.tablist} role="tablist" aria-label="Event forensic sections">
            {TABS.map((tab, idx) => {
              const Icon = tab.icon;
              const isSelected = activeTab === tab.id;
              const count =
                tab.id === 'overview'
                  ? reasons.length
                  : tab.id === 'related'
                    ? relatedEvents.length
                    : tab.id === 'triage'
                      ? annotations.length
                      : null;

              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[tab.id] = el;
                  }}
                  id={`tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  tabIndex={isSelected ? 0 : -1}
                  className={styles.tab}
                  onClick={() => setActiveTab(tab.id)}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                >
                  <Icon size={15} />
                  <span>{tab.label}</span>
                  {count !== null && <span className={styles.tabCount}>{count}</span>}
                </button>
              );
            })}
            <span ref={tabIndicatorRef} className={styles.tabIndicator} aria-hidden="true" />
          </div>

          <div className={styles.panelWrap}>
            {activeTab === 'overview' && (
              <div
                role="tabpanel"
                aria-labelledby="tab-overview"
                tabIndex={0}
                className={styles.twoCol}
              >
                <div>
                  <h2 className={styles.sectionHeading}>
                    <AlertTriangle size={14} /> Detection Reasons ({reasons.length})
                  </h2>
                  {reasons.length === 0 ? (
                    <div className={styles.emptyState}>No explicit detection reasons recorded.</div>
                  ) : (
                    <div className={styles.reasonList}>
                      {reasons.map((reason, idx) => (
                        <div key={idx} className={styles.reasonCard}>
                          <span className={styles.reasonIndex}>
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <p className={styles.reasonText}>{truncate(String(reason), 240)}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h2 className={styles.sectionHeading}>
                    <ShieldAlert size={14} /> Telemetry &amp; Metadata
                  </h2>
                  <div className={styles.kvCard}>
                    <div className={styles.kvRow}>
                      <span className={styles.kvKey}>Request ID</span>
                      <span className={styles.kvVal}>{active.request_id || 'N/A'}</span>
                    </div>
                    <div className={styles.kvRow}>
                      <span className={styles.kvKey}>Target</span>
                      <span className={styles.kvVal}>{truncate(active.target || 'honeypot-core', 64)}</span>
                    </div>
                    <div className={styles.kvRow}>
                      <span className={styles.kvKey}>Detectors</span>
                      <div className={styles.detectorPills}>
                        {detectors.length > 0 ? (
                          detectors.map((d) => (
                            <span key={d} className={styles.detectorPill}>
                              {d}
                            </span>
                          ))
                        ) : (
                          <span className={styles.kvVal}>Default Engine</span>
                        )}
                      </div>
                    </div>
                    {Object.entries(metadata).map(([k, v]) => (
                      <div key={k} className={styles.kvRow}>
                        <span className={styles.kvKey}>{k.replace(/_/g, ' ')}</span>
                        <span className={styles.kvVal}>
                          {truncate(typeof v === 'object' ? JSON.stringify(v) : String(v), 180)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'evidence' && (
              <div role="tabpanel" aria-labelledby="tab-evidence" tabIndex={0}>
                <div className={styles.terminalBox}>
                  <div className={styles.terminalHeader}>
                    <span>evidence.json</span>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        type="button"
                        className={styles.copyBtn}
                        onClick={() => setWrapJson((w) => !w)}
                      >
                        {wrapJson ? 'No Wrap' : 'Wrap Lines'}
                      </button>
                      <button
                        type="button"
                        className={styles.copyBtn}
                        onClick={() => copyValue('json', evidenceJson)}
                      >
                        {copiedKey === 'json' ? <Check size={13} /> : <Copy size={13} />}
                        {copiedKey === 'json' ? 'Copied' : 'Copy JSON'}
                      </button>
                    </div>
                  </div>
                  <pre
                    className={`${styles.terminalPre} ${wrapJson ? styles.terminalPreWrap : ''}`}
                  >
                    {evidenceJson}
                  </pre>
                </div>
              </div>
            )}

            {activeTab === 'related' && (
              <div role="tabpanel" aria-labelledby="tab-related" tabIndex={0}>
                <h2 className={styles.sectionHeading}>
                  <Activity size={14} /> Other Events from Observed IP {active.source_ip}
                </h2>
                {detailLoading ? (
                  <div className={styles.emptyState}>Correlating source IP timeline...</div>
                ) : relatedEvents.length === 0 ? (
                  <div className={styles.emptyState}>
                    No other events recorded from {active.source_ip}.
                  </div>
                ) : (
                  <div className={styles.relatedList}>
                    {relatedEvents.map((rel) => (
                      <button
                        key={rel.event_id}
                        type="button"
                        className={styles.relatedItem}
                        onClick={() => onSelectRelated && onSelectRelated(rel.event_id)}
                      >
                        <div className={styles.relatedInfo}>
                          <strong style={{ textTransform: 'capitalize', fontSize: '0.86rem' }}>
                            {truncate(formatCategory(rel.attack_category), 48)}
                          </strong>
                          <span className={styles.relatedPath}>{truncate(rel.path || '/', 80)}</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
                          <SeverityBadge severity={rel.severity} />
                          <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                            {new Date(rel.timestamp).toLocaleString()}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'triage' && (
              <div role="tabpanel" aria-labelledby="tab-triage" tabIndex={0} className={styles.twoCol}>
                <form className={styles.triageForm} onSubmit={handleSaveAnnotation}>
                  <h2 className={styles.sectionHeading}>Update Investigation Status</h2>
                  <div className={styles.statusSelectRow}>
                    {TRIAGE_STATUSES.map((st) => (
                      <button
                        key={st.value}
                        type="button"
                        className={`${styles.statusChoice} ${
                          triageStatus === st.value ? styles.statusChoiceActive : ''
                        }`}
                        onClick={() => setTriageStatus(st.value)}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                  <textarea
                    className={styles.noteTextarea}
                    placeholder="Add investigation notes or observations..."
                    value={triageNotes}
                    onChange={(e) => setTriageNotes(e.target.value)}
                  />
                  {noteError && (
                    <span style={{ color: 'var(--sev-critical)', fontSize: '0.8rem', fontWeight: 600 }}>
                      {noteError}
                    </span>
                  )}
                  <div>
                    <Button type="submit" loading={savingNote} size="sm">
                      Save Triage Note
                    </Button>
                  </div>
                </form>

                <div>
                  <h2 className={styles.sectionHeading}>
                    Analyst Log ({annotations.length})
                  </h2>
                  {annotations.length === 0 ? (
                    <div className={styles.emptyState}>No analyst notes yet for this event.</div>
                  ) : (
                    <div className={styles.relatedList}>
                      {annotations.map((note) => (
                        <div key={note.id} className={styles.noteCard}>
                          <div className={styles.noteMeta}>
                            <span>
                              {note.analyst_id || 'Analyst'} ·{' '}
                              <strong style={{ textTransform: 'uppercase', color: 'var(--color-text-primary)' }}>
                                {note.status.replace(/_/g, ' ')}
                              </strong>
                            </span>
                            <span>{new Date(note.created_at).toLocaleString()}</span>
                          </div>
                          <p style={{ fontSize: '0.86rem', color: 'var(--color-text-primary)' }}>
                            {note.notes}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </dialog>
  );
}
