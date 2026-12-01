// ── EventInspectorModal.jsx ────────────────────────────────
// Immersive Space-Arcade forensic inspector with Motion pops & Sonner toasts.

import { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { toast } from 'sonner';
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
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { RetroIconBox } from '../../components/space/SpaceArcadeOrnaments';
import styles from './EventInspectorModal.module.css';

const SEVERITY_BADGE = {
  critical: 'danger',
  high: 'warning',
  medium: 'info',
  low: 'success',
};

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
  const titleId = useId();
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

    const onPointerDown = (e) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e) => {
      if (pressedOutside && isOutside(e)) {
        onClose();
      }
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
    if (!isOpen) return;
    const onKeyDown = (e) => {
      const tag = document.activeElement?.tagName;
      const role = document.activeElement?.getAttribute?.('role');
      if (tag === 'TEXTAREA' || tag === 'INPUT' || role === 'tab') return;
      if (e.key === 'ArrowLeft' && hasPrev && onPrev) {
        e.preventDefault();
        onPrev();
      } else if (e.key === 'ArrowRight' && hasNext && onNext) {
        e.preventDefault();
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

  const copyValue = async (key, text, label) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      toast.success(`Copied ${label} to clipboard`);
      setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1600);
    } catch {
      toast.error('Clipboard permission unavailable');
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
      toast.success('Analyst triage note saved');
    } catch (err) {
      setNoteError(err.message || 'Failed to save annotation.');
      toast.error('Failed to save triage note');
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
      <motion.div
        key={active.event_id}
        className={styles.shell}
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: 'spring', stiffness: 360, damping: 26 }}
      >
        {/* Top Command Bar */}
        <div className={styles.topBar}>
          <div className={styles.topBarLeft}>
            <span className={styles.liveDot} aria-hidden="true" />
            <span className={styles.topBarLabel}>Forensic Inspector</span>
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              className={styles.eventIdChip}
              onClick={() => copyValue('id', active.event_id, 'Event ID')}
              title="Copy Event ID"
            >
              <span>{active.event_id}</span>
              {copiedKey === 'id' ? <Check size={12} strokeWidth={2.5} /> : <Copy size={12} strokeWidth={2.5} />}
            </motion.button>
          </div>

          <div className={styles.topBarActions}>
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              className={styles.navBtn}
              disabled={!hasPrev}
              onClick={onPrev}
              title="Previous event (Left Arrow)"
            >
              <ChevronLeft size={14} strokeWidth={2.5} /> Prev
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              className={styles.navBtn}
              disabled={!hasNext}
              onClick={onNext}
              title="Next event (Right Arrow)"
            >
              Next <ChevronRight size={14} strokeWidth={2.5} />
            </motion.button>
            <motion.button
              type="button"
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.9 }}
              className={styles.closeBtn}
              onClick={onClose}
              aria-label="Close event inspector"
            >
              <X size={16} strokeWidth={2.5} />
            </motion.button>
          </div>
        </div>

        {/* Scrollable Inspector Body */}
        <div className={styles.scrollArea}>
          {/* Threat Hero Banner */}
          <section className={`${styles.hero} ${heroClass}`}>
            <div className={styles.heroMain}>
              <div className={styles.heroBadges}>
                <Badge variant={SEVERITY_BADGE[severity] || 'default'} dot>
                  {severity.toUpperCase()} SEVERITY
                </Badge>
                <span className={styles.statusPill}>
                  Status: {(detail?.investigation_status || 'new').replace(/_/g, ' ')}
                </span>
                {active.target && (
                  <span className={styles.statusPill}>Target: {active.target}</span>
                )}
              </div>

              <h1 id={titleId} className={styles.heroTitle}>
                {formatCategory(active.attack_category)}
              </h1>

              <div className={styles.heroMetaRow}>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  className={`${styles.metaChip} ${styles.metaChipBtn}`}
                  onClick={() => copyValue('ip', active.source_ip, 'Source IP')}
                  title="Copy Source IP"
                >
                  <Globe size={14} strokeWidth={2.5} />
                  <span>{active.source_ip}</span>
                  {copiedKey === 'ip' ? <Check size={13} strokeWidth={2.5} /> : <Copy size={13} strokeWidth={2.5} />}
                </motion.button>

                {onFilterByIp && (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.94 }}
                    className={`${styles.metaChip} ${styles.metaChipBtn}`}
                    onClick={() => {
                      onFilterByIp(active.source_ip);
                      onClose();
                    }}
                  >
                    Filter all from IP
                  </motion.button>
                )}

                <span className={styles.metaChip}>
                  <Clock size={14} strokeWidth={2.5} />
                  <span>
                    {new Date(active.timestamp).toLocaleString()}
                    {formatRelativeTime(active.timestamp)
                      ? ` (${formatRelativeTime(active.timestamp)})`
                      : ''}
                  </span>
                </span>
              </div>
            </div>

            {/* Confidence Gauge */}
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
                <motion.div
                  className={`${styles.meterFill} ${meterClass}`}
                  initial={{ width: 0 }}
                  animate={{ width: `${confidencePct}%` }}
                  transition={{ type: 'spring', stiffness: 160, damping: 22 }}
                />
              </div>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-faint)', fontWeight: 700 }}>
                {detectors.length > 0
                  ? `${detectors.length} detector${detectors.length > 1 ? 's' : ''} triggered`
                  : 'Heuristic signature match'}
              </span>
            </div>
          </section>

          {/* HTTP Wire Replay Strip */}
          <div className={styles.wireStrip}>
            <div className={styles.wireLeft}>
              <span className={styles.methodPill}>{active.method || 'GET'}</span>
              <code className={styles.wirePath}>{active.path || '/'}</code>
            </div>
            <motion.button
              type="button"
              whileTap={{ scale: 0.93 }}
              className={styles.copyBtn}
              onClick={() =>
                copyValue(
                  'curl',
                  `curl -X ${active.method || 'GET'} "http://target${active.path || '/'}"`,
                  'cURL command'
                )
              }
            >
              {copiedKey === 'curl' ? <Check size={13} strokeWidth={2.5} /> : <Terminal size={13} strokeWidth={2.5} />}
              {copiedKey === 'curl' ? 'Copied cURL' : 'Copy cURL'}
            </motion.button>
          </div>

          {/* Tablist */}
          <div className={styles.tablist} role="tablist" aria-label="Event forensic sections">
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
                <motion.button
                  key={tab.id}
                  id={`tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  tabIndex={isSelected ? 0 : -1}
                  whileTap={{ scale: 0.95 }}
                  className={styles.tab}
                  onClick={() => setActiveTab(tab.id)}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                >
                  <Icon size={15} strokeWidth={2.5} />
                  <span>{tab.label}</span>
                  {count !== null && <span className={styles.tabCount}>{count}</span>}
                </motion.button>
              );
            })}
          </div>

          {/* Animated Tab Panels */}
          <div className={styles.panelWrap}>
            <AnimatePresence mode="wait">
              {activeTab === 'overview' && (
                <motion.div
                  key="overview"
                  role="tabpanel"
                  aria-labelledby="tab-overview"
                  tabIndex={0}
                  className={styles.twoCol}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16 }}
                >
                  <div>
                    <h2 className={styles.sectionHeading}>
                      <RetroIconBox tone="gold" size="sm">
                        <AlertTriangle size={14} strokeWidth={2.5} />
                      </RetroIconBox>
                      <span>Detection Reasons ({reasons.length})</span>
                    </h2>
                    {reasons.length === 0 ? (
                      <div className={styles.emptyState}>No explicit detection reasons recorded.</div>
                    ) : (
                      <div className={styles.reasonList}>
                        {reasons.map((reason, idx) => (
                          <motion.div
                            key={idx}
                            className={styles.reasonCard}
                            initial={{ opacity: 0, x: -8 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ delay: idx * 0.04 }}
                          >
                            <span className={styles.reasonIndex}>
                              {String(idx + 1).padStart(2, '0')}
                            </span>
                            <p className={styles.reasonText}>{reason}</p>
                          </motion.div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <h2 className={styles.sectionHeading}>
                      <RetroIconBox tone="cyan" size="sm">
                        <ShieldAlert size={14} strokeWidth={2.5} />
                      </RetroIconBox>
                      <span>Telemetry &amp; Metadata</span>
                    </h2>
                    <div className={styles.kvCard}>
                      <div className={styles.kvRow}>
                        <span className={styles.kvKey}>Request ID</span>
                        <span className={styles.kvVal}>{active.request_id || 'N/A'}</span>
                      </div>
                      <div className={styles.kvRow}>
                        <span className={styles.kvKey}>Target</span>
                        <span className={styles.kvVal}>{active.target || 'honeypot-core'}</span>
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
                            {typeof v === 'object' ? JSON.stringify(v) : String(v)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </motion.div>
              )}

              {activeTab === 'evidence' && (
                <motion.div
                  key="evidence"
                  role="tabpanel"
                  aria-labelledby="tab-evidence"
                  tabIndex={0}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16 }}
                >
                  <div className={styles.terminalBox}>
                    <div className={styles.terminalHeader}>
                      <span>evidence.json</span>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.93 }}
                          className={styles.copyBtn}
                          onClick={() => setWrapJson((w) => !w)}
                        >
                          {wrapJson ? 'No Wrap' : 'Wrap Lines'}
                        </motion.button>
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.93 }}
                          className={styles.copyBtn}
                          onClick={() => copyValue('json', evidenceJson, 'Evidence JSON')}
                        >
                          {copiedKey === 'json' ? <Check size={13} strokeWidth={2.5} /> : <Copy size={13} strokeWidth={2.5} />}
                          {copiedKey === 'json' ? 'Copied' : 'Copy JSON'}
                        </motion.button>
                      </div>
                    </div>
                    <pre
                      className={`${styles.terminalPre} ${wrapJson ? styles.terminalPreWrap : ''}`}
                    >
                      {evidenceJson}
                    </pre>
                  </div>
                </motion.div>
              )}

              {activeTab === 'related' && (
                <motion.div
                  key="related"
                  role="tabpanel"
                  aria-labelledby="tab-related"
                  tabIndex={0}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16 }}
                >
                  <h2 className={styles.sectionHeading}>
                    <RetroIconBox tone="lime" size="sm">
                      <Activity size={14} strokeWidth={2.5} />
                    </RetroIconBox>
                    <span>Other Events from {active.source_ip}</span>
                  </h2>
                  {detailLoading ? (
                    <div className={styles.emptyState}>Correlating attacker timeline...</div>
                  ) : relatedEvents.length === 0 ? (
                    <div className={styles.emptyState}>
                      No other events recorded from {active.source_ip}.
                    </div>
                  ) : (
                    <div className={styles.relatedList}>
                      {relatedEvents.map((rel) => (
                        <motion.button
                          key={rel.event_id}
                          type="button"
                          whileHover={{ x: 3 }}
                          whileTap={{ scale: 0.98 }}
                          className={styles.relatedItem}
                          onClick={() => onSelectRelated && onSelectRelated(rel.event_id)}
                        >
                          <div className={styles.relatedInfo}>
                            <strong style={{ textTransform: 'uppercase', fontSize: '0.85rem' }}>
                              {formatCategory(rel.attack_category)}
                            </strong>
                            <span className={styles.relatedPath}>{rel.path}</span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
                            <Badge variant={SEVERITY_BADGE[rel.severity?.toLowerCase()] || 'default'}>
                              {rel.severity?.toUpperCase()}
                            </Badge>
                            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-faint)' }}>
                              {new Date(rel.timestamp).toLocaleString()}
                            </span>
                          </div>
                        </motion.button>
                      ))}
                    </div>
                  )}
                </motion.div>
              )}

              {activeTab === 'triage' && (
                <motion.div
                  key="triage"
                  role="tabpanel"
                  aria-labelledby="tab-triage"
                  tabIndex={0}
                  className={styles.twoCol}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16 }}
                >
                  <form className={styles.triageForm} onSubmit={handleSaveAnnotation}>
                    <h2 className={styles.sectionHeading}>
                      <RetroIconBox tone="pink" size="sm">
                        <MessageSquarePlus size={14} strokeWidth={2.5} />
                      </RetroIconBox>
                      <span>Update Investigation Status</span>
                    </h2>
                    <div className={styles.statusSelectRow}>
                      {TRIAGE_STATUSES.map((st) => (
                        <motion.button
                          key={st.value}
                          type="button"
                          whileTap={{ scale: 0.94 }}
                          className={`${styles.statusChoice} ${
                            triageStatus === st.value ? styles.statusChoiceActive : ''
                          }`}
                          onClick={() => setTriageStatus(st.value)}
                        >
                          {st.label}
                        </motion.button>
                      ))}
                    </div>
                    <textarea
                      className={styles.noteTextarea}
                      placeholder="Add forensic notes, IOCs, or mitigation steps..."
                      value={triageNotes}
                      onChange={(e) => setTriageNotes(e.target.value)}
                    />
                    {noteError && (
                      <span style={{ color: 'var(--pink-dark)', fontSize: '0.8rem', fontWeight: 700 }}>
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
                                <strong style={{ textTransform: 'uppercase', color: 'var(--black)' }}>
                                  {note.status.replace(/_/g, ' ')}
                                </strong>
                              </span>
                              <span>{new Date(note.created_at).toLocaleString()}</span>
                            </div>
                            <p style={{ fontSize: '0.86rem', color: 'var(--black)' }}>{note.notes}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </motion.div>
    </dialog>
  );
}
