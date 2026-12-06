import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Network,
  Play,
  Plus,
  Power,
  RefreshCw,
  Shield,
  Terminal,
  Trash2,
} from 'lucide-react';
import { honeyportsApi } from '../services/api';
import { useToast } from '../hooks/useToast';
import { StatCard } from '../components/common/StatCard';
import { EmptyView, ErrorView, LoadingPanel } from '../components/common/StateViews';

const PRESET_LABELS = {
  ftp: 'FTP (ProFTPD Banner)',
  ssh: 'SSH (OpenSSH 8.9)',
  telnet: 'Telnet (Edge Router Login)',
  mysql: 'MySQL (v5.7 Handshake)',
  redis: 'Redis (RESP Emulator)',
  proxy: 'HTTP Proxy (407 Trap)',
  tls: 'Alt-HTTPS (TLS SNI Parser)',
  elastic: 'Elasticsearch (JSON Node)',
  custom: 'Custom TCP Banner',
};

export function HoneyPortsStudioPage() {
  const { pushToast } = useToast();
  const [refreshing, setRefreshing] = useState(false);
  const [state, setState] = useState({
    honeyports: [],
    total: 0,
    activeListening: 0,
    presets: Object.keys(PRESET_LABELS),
    loading: true,
    error: '',
  });

  // Add HoneyPort form
  const [port, setPort] = useState('2525');
  const [serviceName, setServiceName] = useState('smtp-canary');
  const [preset, setPreset] = useState('custom');
  const [banner, setBanner] = useState('220 mail-decoy.internal.local ESMTP Postfix');
  const [tarpitMs, setTarpitMs] = useState('0');
  const [creating, setCreating] = useState(false);

  const [probeTranscript, setProbeTranscript] = useState(null);
  const [probingPort, setProbingPort] = useState(null);

  const loadPorts = useCallback(
    async (notify = false) => {
      setRefreshing(true);
      try {
        const res = await honeyportsApi.list();
        setState({
          honeyports: res.honeyports || [],
          total: res.total || 0,
          activeListening: res.active_listening || 0,
          presets: res.presets || Object.keys(PRESET_LABELS),
          loading: false,
          error: '',
        });
        if (notify) pushToast({ type: 'success', title: 'HoneyPorts inventory synced' });
      } catch (err) {
        const msg = err.message || 'Could not load HoneyPorts';
        setState((prev) => ({ ...prev, loading: false, error: msg }));
        if (notify) pushToast({ type: 'error', title: 'Sync failed', message: msg });
      } finally {
        setRefreshing(false);
      }
    },
    [pushToast]
  );

  useEffect(() => {
    let active = true;
    honeyportsApi
      .list()
      .then((res) => {
        if (!active) return;
        setState({
          honeyports: res.honeyports || [],
          total: res.total || 0,
          activeListening: res.active_listening || 0,
          presets: res.presets || Object.keys(PRESET_LABELS),
          loading: false,
          error: '',
        });
      })
      .catch((err) => {
        if (!active) return;
        setState((prev) => ({ ...prev, loading: false, error: err.message || 'Could not load HoneyPorts' }));
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleAddPort(e) {
    e.preventDefault();
    setCreating(true);
    try {
      const pNum = Number(port);
      await honeyportsApi.add({
        port: pNum,
        service_name: serviceName.trim(),
        protocol_preset: preset,
        banner: banner.trim(),
        tarpit_ms: Number(tarpitMs) || 0,
      });
      pushToast({
        type: 'success',
        title: `Deployed HoneyPort :${pNum}`,
        message: `${serviceName} (${preset}) will bind within ~1s.`,
      });
      setPort(String(pNum + 1 <= 65535 ? pNum + 1 : 2526));
      window.setTimeout(() => loadPorts(false), 1100);
    } catch (err) {
      pushToast({ type: 'error', title: 'Add HoneyPort failed', message: err.message });
    } finally {
      setCreating(false);
    }
  }

  async function handleToggle(hp) {
    try {
      await honeyportsApi.update(hp.port, { enabled: !hp.enabled });
      pushToast({
        type: 'info',
        title: hp.enabled ? `Pausing :${hp.port}` : `Activating :${hp.port}`,
      });
      window.setTimeout(() => loadPorts(false), 1100);
    } catch (err) {
      pushToast({ type: 'error', title: 'Toggle failed', message: err.message });
    }
  }

  async function handleCycleTarpit(hp) {
    const nextMs = hp.tarpit_ms >= 500 ? 0 : 250;
    try {
      await honeyportsApi.update(hp.port, { tarpit_ms: nextMs });
      pushToast({ type: 'success', title: `Tarpit :${hp.port} set to ${nextMs}ms` });
      loadPorts(false);
    } catch (err) {
      pushToast({ type: 'error', title: 'Update failed', message: err.message });
    }
  }

  async function handleRemove(hp) {
    try {
      await honeyportsApi.remove(hp.port);
      pushToast({ type: 'info', title: `Removed HoneyPort :${hp.port}` });
      window.setTimeout(() => loadPorts(false), 1100);
    } catch (err) {
      pushToast({ type: 'error', title: 'Remove failed', message: err.message });
    }
  }

  async function handleProbe(hp) {
    setProbingPort(hp.port);
    try {
      const res = await honeyportsApi.probe(hp.port);
      setProbeTranscript(res);
      pushToast({
        type: 'success',
        title: `Probed :${hp.port} (${hp.protocol_preset.toUpperCase()})`,
        message: 'Captured live protocol reply and logged event.',
      });
      window.setTimeout(() => loadPorts(false), 600);
    } catch (err) {
      pushToast({ type: 'error', title: 'Probe failed', message: err.message });
    } finally {
      setProbingPort(null);
    }
  }

  const totalHits = state.honeyports.reduce((acc, h) => acc + (h.probe_count || 0), 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <div className="hud-tag" style={{ color: 'var(--accent-emerald)' }}>DYNAMIC PROTOCOL DECEPTION ENGINE</div>
          <h1 style={{ fontSize: '1.48rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
            <Network size={21} style={{ color: 'var(--accent-cyan)' }} />
            HoneyPorts Studio &amp; Banner Builder
          </h1>
        </div>
        <button type="button" className="btn btn-sm" onClick={() => loadPorts(true)} disabled={refreshing}>
          <RefreshCw size={14} className={refreshing ? 'spin' : ''} /> {refreshing ? 'Syncing...' : 'Sync Ports'}
        </button>
      </div>

      <div className="kpi-grid stagger-in">
        <StatCard label="Configured HoneyPorts" value={state.total} hint="Persistent multi-protocol traps" icon={Network} accent="primary" />
        <StatCard label="Actively Listening" value={state.activeListening} hint="Bound TCP socket listeners" icon={Activity} accent="emerald" />
        <StatCard label="TCP Traps Triggered" value={totalHits} hint="Live banner & handshake probes" icon={Shield} accent="cyan" />
        <StatCard label="Supported Emulators" value={state.presets.length} hint="FTP, SSH, Telnet, MySQL, Redis, TLS, Proxy..." icon={Terminal} accent="amber" />
      </div>

      {/* Add New Custom HoneyPort Form */}
      <form onSubmit={handleAddPort} className="panel hud-card panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600, fontSize: '0.94rem' }}>
            <Plus size={16} style={{ color: 'var(--accent-emerald)' }} />
            Deploy Custom HoneyPort Listener (Hot-Reloads Live)
          </div>
          <span className="hud-tag">BINDS 127.0.0.1:&lt;PORT&gt; IN ~1S</span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.6rem' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.76rem' }}>
            <span className="hud-tag">TCP Port (1024-65535)</span>
            <input
              className="field mono"
              type="number"
              min={1024}
              max={65535}
              required
              value={port}
              onChange={(e) => setPort(e.target.value)}
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.76rem' }}>
            <span className="hud-tag">Service Label</span>
            <input
              className="field mono"
              type="text"
              minLength={2}
              maxLength={50}
              required
              placeholder="e.g. smtp-canary"
              value={serviceName}
              onChange={(e) => setServiceName(e.target.value)}
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.76rem' }}>
            <span className="hud-tag">Protocol Emulator</span>
            <select
              className="field"
              value={preset}
              onChange={(e) => setPreset(e.target.value)}
            >
              {Object.entries(PRESET_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>
                  {lbl}
                </option>
              ))}
            </select>
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.76rem' }}>
            <span className="hud-tag">Tarpit Delay (ms)</span>
            <input
              className="field mono"
              type="number"
              min={0}
              max={1500}
              value={tarpitMs}
              onChange={(e) => setTarpitMs(e.target.value)}
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.76rem', gridColumn: '1 / -1' }}>
            <span className="hud-tag">Custom Server Banner / Prompt (optional override)</span>
            <input
              className="field mono"
              type="text"
              maxLength={250}
              placeholder="Leave empty to use protocol preset banner..."
              value={banner}
              onChange={(e) => setBanner(e.target.value)}
            />
          </label>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="submit" className="btn btn-primary btn-sm" disabled={creating}>
            <Plus size={14} /> {creating ? 'Deploying...' : 'Deploy HoneyPort'}
          </button>
        </div>
      </form>

      {/* Probe Transcript Viewer */}
      {probeTranscript && (
        <div className="panel panel-body row-expand" style={{ borderColor: 'var(--accent-cyan)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem' }}>
            <span className="mono" style={{ fontSize: '0.82rem', color: 'var(--accent-cyan)', fontWeight: 700 }}>
              LIVE PROTOCOL TRANSCRIPT // 127.0.0.1:{probeTranscript.port} ({probeTranscript.preset.toUpperCase()})
            </span>
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => setProbeTranscript(null)}>
              Dismiss
            </button>
          </div>
          <pre
            className="mono"
            style={{
              margin: 0,
              padding: '0.75rem',
              borderRadius: 8,
              background: '#050507',
              border: '1px solid var(--border-subtle)',
              fontSize: '0.75rem',
              color: 'var(--accent-emerald)',
              whiteSpace: 'pre-wrap',
            }}
          >
            {`>> SENT:\n${probeTranscript.probe_sent || '(connect / binary handshake)'}\n\n<< HONEYPORT REPLY:\n${probeTranscript.banner_reply || '(closed quietly after logging probe)'}`}
          </pre>
        </div>
      )}

      {state.error && <ErrorView message={state.error} onRetry={() => loadPorts(true)} />}
      {state.loading && <LoadingPanel rows={5} />}

      {!state.loading && !state.error && (
        <div className="panel">
          <div className="panel-header">
            <span className="panel-title">Configured Protocol Traps ({state.honeyports.length})</span>
            <span className="hud-tag">INTERACTIVE DECOYS &amp; TLS-SNI</span>
          </div>
          {state.honeyports.length === 0 ? (
            <EmptyView title="No HoneyPorts configured" subtitle="Deploy a HoneyPort above to start trapping TCP/service probes." />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Port</th>
                    <th>Service</th>
                    <th>Protocol</th>
                    <th>State</th>
                    <th>Probes</th>
                    <th>Tarpit</th>
                    <th>Captured Banner / TLS SNI</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {state.honeyports.map((hp) => (
                    <tr key={hp.port}>
                      <td className="mono" style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--accent-cyan)' }}>
                        :{hp.port}
                      </td>
                      <td className="mono" style={{ fontWeight: 600 }}>{hp.service_name}</td>
                      <td>
                        <span className="badge" style={{ background: '#111116', border: '1px solid var(--border-strong)', color: 'var(--text-primary)' }}>
                          {hp.protocol_preset}
                        </span>
                      </td>
                      <td>
                        <span
                          className="badge"
                          style={{
                            background: hp.listening ? 'var(--accent-emerald-soft)' : 'var(--sev-low-bg)',
                            color: hp.listening ? 'var(--accent-emerald)' : 'var(--text-muted)',
                            border: hp.listening ? '1px solid rgba(16,185,129,0.4)' : '1px solid var(--border-subtle)',
                          }}
                        >
                          {hp.listening ? 'LISTENING' : hp.enabled ? 'SYNCING' : 'PAUSED'}
                        </span>
                      </td>
                      <td className="mono" style={{ fontWeight: 700 }}>{hp.probe_count}</td>
                      <td>
                        <button type="button" className="btn btn-sm" onClick={() => handleCycleTarpit(hp)} title="Toggle 0ms / 250ms tarpit slowdown">
                          {hp.tarpit_ms}ms
                        </button>
                      </td>
                      <td className="mono" style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {hp.last_sni ? `SNI: ${hp.last_sni}` : hp.last_client_banner || hp.banner || hp.default_banner || '—'}
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            disabled={!hp.listening || probingPort === hp.port}
                            onClick={() => handleProbe(hp)}
                          >
                            <Play size={12} /> {probingPort === hp.port ? 'Probing...' : 'Test Probe'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => handleToggle(hp)}
                            title={hp.enabled ? 'Pause listener' : 'Activate listener'}
                          >
                            <Power size={12} /> {hp.enabled ? 'Pause' : 'Enable'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-danger"
                            onClick={() => handleRemove(hp)}
                            title="Remove HoneyPort"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
