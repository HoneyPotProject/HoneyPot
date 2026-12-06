import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Copy,
  Cpu,
  Download,
  FileCode2,
  Globe,
  Layers,
  Link2,
  MessageSquarePlus,
  Shield,
  Target,
  X,
} from 'lucide-react';
import { eventsApi } from '../../services/api';
import { useToast } from '../../hooks/useToast';
import { formatCategory, formatTimestamp, getBehaviorBand, truncate } from '../../utils/formatters';
import { CategoryBadge } from '../common/CategoryBadge';
import { SeverityBadge } from '../common/SeverityBadge';

const STATUS_OPTIONS = ['new', 'under_review', 'reviewed', 'false_positive'];

export function EventDetailDrawer({ eventId, onClose, onSelectEvent, onAnnotated }) {
  const { pushToast } = useToast();
  const [state, setState] = useState({ id: null, detail: null, error: '' });
  const [tab, setTab] = useState('rules'); // rules | envelope | triage
  const [status, setStatus] = useState('under_review');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!eventId) return undefined;
    let active = true;
    eventsApi
      .get(eventId)
      .then((res) => {
        if (!active) return;
        setState({ id: eventId, detail: res, error: '' });
        setStatus(res.investigation_status || 'new');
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
  const mitre = meta.mitre;
  const hasBehavior = meta.behavior_score !== undefined;
  const behaviorBand = getBehaviorBand(meta.behavior_score);
  const autoPct =
    meta.automation_score !== undefined ? Math.round(Number(meta.automation_score) * 100) : null;

  const matchedRules =
    Array.isArray(meta.matched_rules) && meta.matched_rules.length > 0
      ? meta.matched_rules
      : (detail?.detection_reasons || []).map((reason, idx) => ({
          detector: (detail?.detector_names || [])[idx] || detail?.attack_category || 'detector',
          category: detail?.attack_category,
          severity: detail?.severity,
          confidence: detail?.confidence || 0,
          reason,
          evidence: detail?.evidence?.[(detail?.detector_names || [])[idx]] || '',
        }));

  const headersMap = meta.redacted_headers || {};
  const queryMap = meta.redacted_query_params || {};
  const decodedQueryMap = meta.decoded_query || {};

  async function handleSaveAnnotation(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await eventsApi.annotate(eventId, { status, notes: notes.trim() || null });
      const refreshed = await eventsApi.get(eventId);
      setState({ id: eventId, detail: refreshed, error: '' });
      setNotes('');
      pushToast({ type: 'success', title: 'Review saved', message: `Status set to ${status}` });
      if (onAnnotated) onAnnotated();
    } catch (err) {
      pushToast({ type: 'error', title: 'Failed to save review', message: err.message });
    } finally {
      setSaving(false);
    }
  }

  function handleCopyForensics() {
    if (!detail) return;
    navigator.clipboard
      ?.writeText(JSON.stringify(detail, null, 2))
      .then(() => pushToast({ type: 'success', title: 'Forensic JSON copied' }))
      .catch(() => pushToast({ type: 'error', title: 'Clipboard unavailable' }));
  }

  async function handleDownloadReport() {
    if (!detail) return;
    try {
      const md = await eventsApi.reportMd(detail.event_id);
      const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `incident-${detail.event_id.slice(0, 12)}.md`;
      a.click();
      URL.revokeObjectURL(url);
      pushToast({ type: 'success', title: 'Incident report downloaded' });
    } catch (err) {
      pushToast({ type: 'error', title: 'Report export failed', message: err.message });
    }
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 60,
        background: 'rgba(2, 4, 14, 0.72)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        justifyContent: 'flex-end',
      }}
      onClick={onClose}
    >
      <aside
        className="drawer-enter"
        style={{
          width: 'min(650px, 100vw)',
          height: '100%',
          background: 'rgba(7, 7, 10, 0.98)',
          borderLeft: '1px solid var(--border-strong)',
          boxShadow: '-16px 0 48px rgba(0, 0, 0, 0.85)',
          overflowY: 'auto',
          padding: '1.25rem 1.4rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '1rem',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.85rem', gap: '0.5rem', flexWrap: 'wrap' }}>
          <div>
            <div className="hud-tag" style={{ color: 'var(--accent-primary)' }}>DEEP FORENSIC INSPECTOR</div>
            <div className="mono" style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              {truncate(eventId, 40)}
            </div>
          </div>
          <div style={{ display: 'flex', gap: '0.4rem' }}>
            {detail && (
              <>
                <button type="button" className="btn btn-sm" onClick={handleDownloadReport} title="Export Markdown Incident Report">
                  <Download size={14} /> Report .md
                </button>
                <button type="button" className="btn btn-sm" onClick={handleCopyForensics} title="Copy redacted JSON">
                  <Copy size={14} /> JSON
                </button>
              </>
            )}
            <button type="button" className="btn btn-sm btn-ghost" onClick={onClose} aria-label="Close">
              <X size={18} />
            </button>
          </div>
        </div>

        {loading && <div className="skeleton-line" style={{ height: 74 }} />}
        {error && <div style={{ color: 'var(--sev-critical)', fontSize: '0.85rem' }}>{error}</div>}

        {detail && !loading && (
          <>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', alignItems: 'center' }}>
              <SeverityBadge severity={detail.severity} />
              <CategoryBadge category={detail.attack_category} />
              {mitre && (
                <span className="badge mono" style={{ background: 'rgba(255,46,76,0.14)', color: '#fda4af', border: '1px solid rgba(255,46,76,0.36)' }}>
                  <Target size={11} /> {mitre.technique_id} · {mitre.tactic}
                </span>
              )}
              {meta.kill_chain_stage && (
                <span className="badge mono" style={{ background: 'var(--accent-emerald-soft)', color: 'var(--accent-emerald)', border: '1px solid rgba(16,185,129,0.35)' }}>
                  {meta.kill_chain_stage}
                </span>
              )}
              {meta.risk_score !== undefined && (
                <span className="badge mono" style={{ background: 'rgba(255,255,255,0.08)', color: 'var(--text-primary)', border: '1px solid var(--border-strong)' }}>
                  Risk {meta.risk_score}/100 ({meta.risk_grade || 'HIGH'})
                </span>
              )}
              {meta.ip_scope && (
                <span className="badge" style={{ background: '#111116', color: 'var(--text-secondary)', border: '1px solid var(--border-subtle)' }}>
                  <Globe size={11} /> {meta.ip_scope}
                </span>
              )}
              {meta.trap_cookie_reused && (
                <span className="badge" style={{ background: 'var(--sev-critical-bg)', color: 'var(--sev-critical)', border: '1px solid var(--sev-critical-border)' }}>
                  Trap Cookie Reused
                </span>
              )}
              <span className="badge" style={{ background: 'var(--accent-primary-soft)', color: 'var(--accent-primary)', border: '1px solid var(--border-strong)' }}>
                Confidence {Math.round((detail.confidence || 0) * 100)}%
              </span>
            </div>

            <div className="panel panel-body" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.7rem', fontSize: '0.83rem' }}>
              <div>
                <div className="hud-tag">Observed Source IP</div>
                <Link to={`/attackers/${encodeURIComponent(detail.source_ip)}`} className="mono" onClick={onClose}>
                  {detail.source_ip}
                  {meta.source_port ? `:${meta.source_port}` : ''}
                </Link>
              </div>
              <div>
                <div className="hud-tag">Timestamp</div>
                <div className="mono">{formatTimestamp(detail.timestamp)}</div>
              </div>
              <div>
                <div className="hud-tag">Decoy Reply Served</div>
                <div className="mono" style={{ color: 'var(--accent-emerald)' }}>
                  {meta.decoy_status_code ? `HTTP ${meta.decoy_status_code}` : '—'}{' '}
                  {meta.decoy_lure ? `(${meta.decoy_lure})` : ''}
                </div>
              </div>
              <div>
                <div className="hud-tag">Client / Tool Profile</div>
                <div className="mono" style={{ color: 'var(--accent-primary)', fontSize: '0.79rem' }}>
                  {meta.client_class || 'Unknown'}{meta.client_tool_hint ? ` · ${meta.client_tool_hint}` : ''}
                </div>
              </div>
              <div>
                <div className="hud-tag">Wire Stats</div>
                <div className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  {meta.http_version || 'HTTP/1.1'} · {meta.raw_request_bytes ?? '—'} B
                  {meta.processing_ms !== undefined ? ` · ${meta.processing_ms}ms` : ''}
                </div>
              </div>
              {meta.attempted_username && (
                <div>
                  <div className="hud-tag" style={{ color: 'var(--sev-critical)' }}>Attempted Login Username</div>
                  <div className="mono" style={{ color: '#fecdd3', fontWeight: 700 }}>
                    {meta.attempted_username} <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(pwd redacted)</span>
                  </div>
                </div>
              )}
              {meta.forwarded_for && (
                <div>
                  <div className="hud-tag">Claimed X-Forwarded-For</div>
                  <div className="mono" style={{ color: 'var(--accent-cyan)' }}>{meta.forwarded_for}</div>
                </div>
              )}
              {meta.actor_fingerprint && (
                <div>
                  <div className="hud-tag">Non-IP Actor Fingerprint</div>
                  <div className="mono" style={{ color: 'var(--accent-emerald)', fontWeight: 700 }}>
                    {meta.actor_fingerprint}
                  </div>
                </div>
              )}
              {(meta.vpn_proxy_likelihood && meta.vpn_proxy_likelihood !== 'LOW') || (meta.vpn_masking_indicators || []).length > 0 ? (
                <div style={{ gridColumn: '1 / -1' }}>
                  <div className="hud-tag" style={{ color: 'var(--sev-high)', marginBottom: 4 }}>
                    VPN / Proxy Masking Signals ({meta.vpn_proxy_likelihood || 'MEDIUM'})
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                    {(meta.vpn_masking_indicators || []).map((ind) => (
                      <span key={ind} className="badge mono" style={{ background: 'var(--sev-high-bg)', color: 'var(--sev-high)', border: '1px solid var(--sev-high-border)', textTransform: 'none' }}>
                        {ind.replace(/_/g, ' ')}
                      </span>
                    ))}
                    {(meta.header_leaked_ips || []).map((lip) => (
                      <span key={lip} className="badge mono" style={{ background: 'var(--sev-critical-bg)', color: '#fecdd3', border: '1px solid var(--sev-critical-border)', textTransform: 'none' }}>
                        header_leak: {lip}
                      </span>
                    ))}
                    {(meta.linked_ips || []).length > 1 && (
                      <span className="badge mono" style={{ background: 'var(--accent-cyan-soft)', color: 'var(--accent-cyan)', border: '1px solid rgba(56,189,248,0.35)', textTransform: 'none' }}>
                        linked IPs: {meta.linked_ips.join(', ')}
                      </span>
                    )}
                  </div>
                </div>
              ) : null}
              {meta.payload_sha256 && (
                <div>
                  <div className="hud-tag">Payload SHA-256</div>
                  <div className="mono" style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                    {meta.payload_sha256}
                  </div>
                </div>
              )}
              {(meta.obfuscation_techniques || []).length > 0 && (
                <div style={{ gridColumn: '1 / -1' }}>
                  <div className="hud-tag" style={{ marginBottom: 4 }}>Obfuscation &amp; Evasion Techniques</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                    {meta.obfuscation_techniques.map((obf) => (
                      <span key={obf} className="badge mono" style={{ background: 'rgba(255,184,0,0.16)', color: 'var(--accent-primary)', border: '1px solid var(--border-strong)', textTransform: 'none' }}>
                        {obf.replace(/_/g, ' ')}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {(meta.header_anomalies || []).length > 0 && (
                <div style={{ gridColumn: '1 / -1' }}>
                  <div className="hud-tag" style={{ marginBottom: 4 }}>HTTP Header Fingerprint &amp; Anomalies</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginBottom: 4 }}>
                    {meta.header_anomalies.map((anom) => (
                      <span key={anom} className="badge mono" style={{ background: 'var(--sev-high-bg)', color: 'var(--sev-high)', border: '1px solid var(--sev-high-border)', textTransform: 'none' }}>
                        {anom.replace(/_/g, ' ')}
                      </span>
                    ))}
                  </div>
                  {(meta.header_order || []).length > 0 && (
                    <div className="mono" style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                      Order: {meta.header_order.join(' → ')}
                    </div>
                  )}
                </div>
              )}
              {meta.decoy_service && (
                <div style={{ gridColumn: '1 / -1' }}>
                  <div className="hud-tag" style={{ color: 'var(--accent-cyan)' }}>Interactive TCP Decoy Service</div>
                  <div className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', wordBreak: 'break-all' }}>
                    {meta.decoy_service} (:{meta.decoy_port}) · proto={meta.protocol_hint || 'tcp'}
                    {meta.tls_sni ? ` · SNI=${meta.tls_sni}` : ''}
                    {meta.client_banner ? ` · client_banner=${meta.client_banner}` : ''}
                    {(meta.probe_commands || []).length > 0 ? ` · cmds=${meta.probe_commands.join(',')}` : ''}
                    {meta.probe_preview ? ` · probe=${meta.probe_preview}` : ''}
                  </div>
                </div>
              )}
              <div style={{ gridColumn: '1 / -1' }}>
                <div className="hud-tag">Raw Target Path</div>
                <div className="mono" style={{ wordBreak: 'break-all', color: 'var(--accent-cyan)' }}>
                  {detail.method} {truncate(detail.path || detail.target, 260)}
                </div>
              </div>
              {meta.decoded_path && meta.decoded_path !== (detail.path || '') && (
                <div style={{ gridColumn: '1 / -1' }}>
                  <div className="hud-tag" style={{ color: 'var(--accent-primary)' }}>Normalized / Decoded Path</div>
                  <div className="mono" style={{ wordBreak: 'break-all', color: '#fde68a' }}>
                    {meta.decoded_path}
                  </div>
                </div>
              )}
            </div>

            {/* Tab Switcher */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.4rem', background: '#050507', padding: '0.32rem', borderRadius: 10, border: '1px solid var(--border-subtle)' }}>
              {[
                { id: 'rules', label: `Rules (${matchedRules.length})`, icon: Layers },
                { id: 'envelope', label: 'Decoded & HTTP', icon: FileCode2 },
                { id: 'triage', label: `Correlated (${(detail.related_events || []).length})`, icon: MessageSquarePlus },
              ].map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className="btn btn-sm"
                  style={{
                    border: tab === id ? '1px solid var(--border-strong)' : '1px solid transparent',
                    background: tab === id ? 'var(--accent-primary-soft)' : 'transparent',
                    color: tab === id ? 'var(--accent-primary)' : 'var(--text-secondary)',
                  }}
                >
                  <Icon size={13} /> {label}
                </button>
              ))}
            </div>

            {tab === 'rules' && (
              <div className="row-expand" style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                {mitre && (
                  <div className="panel panel-body" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                    <div>
                      <div className="hud-tag">MITRE ATT&amp;CK Classification</div>
                      <div style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--text-primary)' }}>
                        {mitre.technique_id}: {mitre.technique_name}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>{mitre.summary}</div>
                    </div>
                    <span className="badge" style={{ background: 'rgba(255,94,26,0.16)', color: '#fdba74', border: '1px solid rgba(255,94,26,0.38)' }}>
                      {mitre.tactic}
                    </span>
                  </div>
                )}

                {(hasBehavior || autoPct !== null || meta.session_request_count !== undefined) && (
                  <div className="panel panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.86rem', fontWeight: 600 }}>
                      <Activity size={15} style={{ color: 'var(--accent-primary)' }} />
                      Behavioural &amp; Automation Vector
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.7rem' }}>
                      <div>
                        <div className="hud-tag">Behaviour Score</div>
                        <div className="mono" style={{ fontSize: '1.05rem', fontWeight: 700, color: behaviorBand.color }}>
                          {hasBehavior ? `${meta.behavior_score}/100` : '—'}
                        </div>
                        <div style={{ height: 5, borderRadius: 99, background: 'rgba(148,163,184,0.16)', marginTop: 4, overflow: 'hidden' }}>
                          <div style={{ height: '100%', width: `${Math.min(100, meta.behavior_score || 0)}%`, background: behaviorBand.color }} />
                        </div>
                        <div style={{ fontSize: '0.72rem', color: behaviorBand.color, marginTop: 3 }}>{behaviorBand.label}</div>
                      </div>
                      <div>
                        <div className="hud-tag">Automation Hint</div>
                        <div className="mono" style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--accent-cyan)' }}>
                          {autoPct !== null ? `${autoPct}%` : '—'}
                        </div>
                        <div style={{ height: 5, borderRadius: 99, background: 'rgba(148,163,184,0.16)', marginTop: 4, overflow: 'hidden' }}>
                          <div style={{ height: '100%', width: `${Math.min(100, autoPct || 0)}%`, background: 'var(--accent-cyan)' }} />
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 3 }}>Timing/rate heuristic</div>
                      </div>
                      <div>
                        <div className="hud-tag">Session Hits</div>
                        <div className="mono" style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--accent-primary)' }}>
                          {meta.session_request_count ?? '—'}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 7 }}>Idle-gap window</div>
                      </div>
                    </div>
                  </div>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                  <div className="hud-tag">All Matched Rules &amp; Evidence Fragments</div>
                  {matchedRules.map((rule, idx) => (
                    <div
                      key={idx}
                      className="panel panel-body"
                      style={{ padding: '0.75rem 0.9rem', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.4rem' }}>
                        <span className="mono" style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--accent-cyan)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                          <Cpu size={13} /> {rule.detector} ({formatCategory(rule.category)})
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          <SeverityBadge severity={rule.severity} />
                          <span className="mono" style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                            {Math.round((rule.confidence || 0) * 100)}%
                          </span>
                        </div>
                      </div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-primary)' }}>
                        <Shield size={13} style={{ display: 'inline', marginRight: 6, color: 'var(--accent-primary)' }} />
                        {rule.reason}
                      </div>
                      {rule.evidence && (
                        <pre
                          className="mono"
                          style={{
                            padding: '0.48rem 0.65rem',
                            borderRadius: 6,
                            background: '#050507',
                            border: '1px solid var(--border-subtle)',
                            fontSize: '0.74rem',
                            color: '#fde68a',
                            whiteSpace: 'pre-wrap',
                            wordBreak: 'break-word',
                          }}
                        >
                          {rule.evidence}
                        </pre>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'envelope' && (
              <div className="row-expand" style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                <div className="panel panel-body" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.65rem', fontSize: '0.8rem' }}>
                  <div>
                    <div className="hud-tag">Host Header</div>
                    <div className="mono">{meta.host || '—'}</div>
                  </div>
                  <div>
                    <div className="hud-tag">Headers / Query / Body</div>
                    <div className="mono">
                      {meta.header_count ?? Object.keys(headersMap).length}h / {meta.query_param_count ?? Object.keys(queryMap).length}q / {meta.body_length ?? 0}B
                    </div>
                  </div>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <div className="hud-tag">User-Agent Fingerprint</div>
                    <div className="mono" style={{ wordBreak: 'break-all', color: 'var(--accent-cyan)' }}>
                      {meta.user_agent || '(missing User-Agent)'}
                    </div>
                  </div>
                  {meta.referer && (
                    <div style={{ gridColumn: '1 / -1' }}>
                      <div className="hud-tag">Referer</div>
                      <div className="mono" style={{ wordBreak: 'break-all' }}>{meta.referer}</div>
                    </div>
                  )}
                </div>

                <div>
                  <div className="hud-tag" style={{ marginBottom: '0.4rem' }}>
                    Query Parameters: Raw vs Multi-Round Decoded ({Object.keys(queryMap).length})
                  </div>
                  {Object.keys(queryMap).length === 0 ? (
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>No query parameters on this request.</div>
                  ) : (
                    <div className="panel" style={{ overflow: 'hidden' }}>
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Key</th>
                            <th>Collector Value</th>
                            <th>Normalized Decoded</th>
                          </tr>
                        </thead>
                        <tbody>
                          {Object.entries(queryMap).map(([k, v]) => (
                            <tr key={k}>
                              <td className="mono" style={{ color: 'var(--accent-primary)', fontWeight: 600 }}>{k}</td>
                              <td className="mono" style={{ wordBreak: 'break-all', color: v === '[REDACTED]' ? 'var(--sev-critical)' : 'var(--text-secondary)' }}>{v || '(empty)'}</td>
                              <td className="mono" style={{ wordBreak: 'break-all', color: '#fde68a' }}>{decodedQueryMap[k] ?? v}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div>
                  <div className="hud-tag" style={{ marginBottom: '0.4rem' }}>
                    Redacted Request Headers ({Object.keys(headersMap).length})
                  </div>
                  {Object.keys(headersMap).length === 0 ? (
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>No stored header map (pre-forensics event).</div>
                  ) : (
                    <div className="panel" style={{ overflow: 'hidden' }}>
                      <table className="data-table">
                        <tbody>
                          {Object.entries(headersMap).map(([k, v]) => (
                            <tr key={k}>
                              <td className="mono" style={{ width: '36%', color: 'var(--accent-cyan)', fontWeight: 600 }}>{k}</td>
                              <td className="mono" style={{ wordBreak: 'break-all', color: v === '[REDACTED]' ? 'var(--sev-critical)' : 'var(--text-secondary)' }}>{v}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div>
                  <div className="hud-tag" style={{ marginBottom: '0.4rem' }}>
                    Body Preview: Raw vs Normalized Decoded
                  </div>
                  <pre
                    className="mono"
                    style={{
                      padding: '0.75rem',
                      borderRadius: 8,
                      background: 'rgba(4, 7, 20, 0.92)',
                      border: '1px solid var(--border-subtle)',
                      fontSize: '0.74rem',
                      whiteSpace: 'pre-wrap',
                      wordBreak: 'break-word',
                      color: '#cbd5e1',
                    }}
                  >
                    {`RAW: ${meta.body_preview || '(empty body)'}${
                      meta.decoded_body_preview && meta.decoded_body_preview !== meta.body_preview
                        ? `\nDECODED: ${meta.decoded_body_preview}`
                        : ''
                    }`}
                  </pre>
                </div>
              </div>
            )}

            {tab === 'triage' && (
              <div className="row-expand" style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                {(detail.related_events || []).length > 0 && (
                  <div>
                    <div className="hud-tag" style={{ marginBottom: '0.45rem' }}>
                      Observed Together From {detail.source_ip}
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                      {detail.related_events.slice(0, 6).map((rel) => (
                        <button
                          key={rel.event_id}
                          type="button"
                          onClick={() => onSelectEvent && onSelectEvent(rel.event_id)}
                          className="btn btn-sm"
                          style={{
                            justifyContent: 'space-between',
                            textAlign: 'left',
                            width: '100%',
                          }}
                        >
                          <span className="mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <Link2 size={12} style={{ color: 'var(--accent-primary)' }} />
                            {truncate(rel.path, 34)}
                          </span>
                          <SeverityBadge severity={rel.severity} />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <form onSubmit={handleSaveAnnotation} className="panel panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 600, fontSize: '0.88rem' }}>
                    <MessageSquarePlus size={16} style={{ color: 'var(--accent-primary)' }} />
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
                    rows={3}
                    placeholder="Add triage note (plain text)..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.5rem' }}>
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
              </div>
            )}
          </>
        )}
      </aside>
    </div>
  );
}
