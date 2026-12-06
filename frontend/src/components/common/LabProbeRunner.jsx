import { useState } from 'react';
import { Flame, Play, SlidersHorizontal, Terminal } from 'lucide-react';
import { systemApi } from '../../services/api';
import { useToast } from '../../hooks/useToast';

const SCENARIO_OPTIONS = [
  { value: 'all', label: 'All Attack Suites + VPN Evasion + SSRF/SSTI/API + Canary + TCP' },
  { value: 'vpn_evasion', label: 'VPN / Proxy Evasion, IP Leaks & Cross-IP Fingerprint (3 probes)' },
  { value: 'ssrf', label: 'SSRF & Cloud Metadata IMDS (5 vectors)' },
  { value: 'ssti', label: 'SSTI Template & Log4j JNDI RCE (4 vectors)' },
  { value: 'api_abuse', label: 'API Auth Bypass, JWT None, GraphQL & __proto__ (4 vectors)' },
  { value: 'honeytoken', label: 'Honeytoken Canary Bait + AWS Creds + Trap Cookie Replay' },
  { value: 'portscan', label: 'Interactive Decoy TCP Service Banners (2121/2222/3307/8081/8443)' },
  { value: 'sqli', label: 'SQL Injection Suite (7 variants)' },
  { value: 'xss', label: 'XSS Payload Suite (6 variants)' },
  { value: 'directory', label: 'Directory & Cloud Recon Lures (11 paths)' },
  { value: 'traversal', label: 'Path Traversal & Filter Bypasses' },
  { value: 'command', label: 'Command Injection & Shellshock' },
  { value: 'bruteforce', label: 'Credential Brute Force (6 usernames)' },
  { value: 'endpoint', label: 'Wordlist Endpoint Fuzzing (18 paths)' },
  { value: 'suspicious', label: 'Scanner Fingerprints & Header Smuggling' },
  { value: 'multivector', label: 'Multi-Vector Combined Attack' },
  { value: 'normal', label: 'Legitimate Normal Traffic (0 alerts)' },
];

export function LabProbeRunner({ onExecuted, compact = false }) {
  const { pushToast } = useToast();
  const [mode, setMode] = useState('preset'); // preset | custom
  const [scenario, setScenario] = useState('all');
  const [method, setMethod] = useState('GET');
  const [target, setTarget] = useState("/search?q=1'%20OR%201%3D1--");
  const [userAgent, setUserAgent] = useState('sqlmap/1.8-lab');
  const [body, setBody] = useState('');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [customReply, setCustomReply] = useState(null);
  const [error, setError] = useState('');

  async function handleRunPreset() {
    setRunning(true);
    setError('');
    setResult(null);
    try {
      const res = await systemApi.simulate(scenario);
      setResult(res);
      pushToast({
        type: 'success',
        title: `Executed "${res.scenario}"`,
        message: `${res.requests_sent} HTTP probe(s), ${res.decoy_ports_connected}/${res.decoy_ports_probed} decoy port(s)`,
      });
      if (onExecuted) {
        window.setTimeout(() => onExecuted(res), 350);
      }
    } catch (err) {
      const msg = err.message || 'Simulation endpoint unavailable.';
      setError(msg);
      pushToast({ type: 'error', title: 'Probe run failed', message: msg });
    } finally {
      setRunning(false);
    }
  }

  async function handleRunCustom(e) {
    e.preventDefault();
    setRunning(true);
    setError('');
    setCustomReply(null);
    try {
      const res = await systemApi.probeCustom({ method, target, user_agent: userAgent, body });
      setCustomReply(res);
      pushToast({
        type: 'success',
        title: 'Custom probe sent',
        message: `${res.method} ${res.target} -> ${res.status_line || 'done'}`,
      });
      if (onExecuted) {
        window.setTimeout(() => onExecuted(res), 350);
      }
    } catch (err) {
      const msg = err.message || 'Custom probe failed';
      setError(msg);
      pushToast({ type: 'error', title: 'Probe failed', message: msg });
    } finally {
      setRunning(false);
    }
  }

  return (
    <div
      className="panel panel-body"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.75rem',
        borderColor: 'var(--border-strong)',
        background: 'linear-gradient(135deg, #0d0d11 0%, #050507 100%)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.65rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
          <span
            style={{
              width: 32,
              height: 32,
              borderRadius: 9,
              background: 'var(--accent-primary-soft)',
              color: 'var(--accent-primary)',
              border: '1px solid var(--border-subtle)',
              display: 'grid',
              placeItems: 'center',
              flexShrink: 0,
            }}
          >
            <Terminal size={15} />
          </span>
          <div>
            <div style={{ fontWeight: 600, fontSize: '0.88rem', color: 'var(--text-primary)' }}>
              Obsidian Attack Lab &amp; Decoy Sandbox (127.0.0.1 Only)
            </div>
            {!compact && (
              <div style={{ fontSize: '0.77rem', color: 'var(--text-secondary)' }}>
                Fire preset attack vectors or craft custom payloads against your local honeypot and inspect its decoy reply.
              </div>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn btn-sm ${mode === 'preset' ? 'btn-primary' : ''}`}
            onClick={() => setMode('preset')}
          >
            <Flame size={13} /> Scenarios
          </button>
          <button
            type="button"
            className={`btn btn-sm ${mode === 'custom' ? 'btn-primary' : ''}`}
            onClick={() => setMode('custom')}
          >
            <SlidersHorizontal size={13} /> Custom Probe
          </button>
        </div>
      </div>

      {mode === 'preset' ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
          <select
            className="field"
            style={{ flex: '1 1 250px' }}
            value={scenario}
            onChange={(e) => setScenario(e.target.value)}
            aria-label="Probe scenario"
          >
            {SCENARIO_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleRunPreset} disabled={running}>
            <Play size={14} /> {running ? 'Executing...' : 'Execute Scenario'}
          </button>
        </div>
      ) : (
        <form onSubmit={handleRunCustom} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.55rem' }}>
          <select className="field mono" value={method} onChange={(e) => setMethod(e.target.value)}>
            {['GET', 'POST', 'HEAD', 'OPTIONS', 'PUT', 'TRACE'].map((m) => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
          <input
            className="field mono"
            style={{ gridColumn: 'span 2' }}
            placeholder="/path?q=payload"
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            required
          />
          <input
            className="field mono"
            placeholder="User-Agent"
            value={userAgent}
            onChange={(e) => setUserAgent(e.target.value)}
          />
          {method === 'POST' || method === 'PUT' ? (
            <input
              className="field mono"
              style={{ gridColumn: '1 / -1' }}
              placeholder="Optional body (e.g. q=1'+or+1=1&cmd=;id)"
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          ) : null}
          <button type="submit" className="btn btn-primary btn-sm" disabled={running}>
            <Play size={14} /> {running ? 'Sending...' : 'Fire Local Probe'}
          </button>
        </form>
      )}

      {result && mode === 'preset' && (
        <div className="mono row-expand" style={{ fontSize: '0.78rem', color: 'var(--accent-emerald)', fontWeight: 600 }}>
          Executed &quot;{result.scenario}&quot;: {result.requests_sent} HTTP probe(s) sent,{' '}
          {result.decoy_ports_connected}/{result.decoy_ports_probed} decoy TCP port(s) connected.
        </div>
      )}

      {customReply && mode === 'custom' && (
        <div className="row-expand" style={{ padding: '0.65rem 0.8rem', borderRadius: 8, background: '#050507', border: '1px solid var(--border-subtle)' }}>
          <div className="mono" style={{ fontSize: '0.76rem', color: 'var(--accent-emerald)', marginBottom: 4 }}>
            Decoy Reply: {customReply.status_line || 'No response'}
          </div>
          <pre className="mono" style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
            {(customReply.response_headers || []).join('\n')}
            {customReply.response_body ? `\n\n${customReply.response_body.slice(0, 320)}` : ''}
          </pre>
        </div>
      )}

      {error && (
        <div style={{ fontSize: '0.8rem', color: 'var(--sev-critical)', fontWeight: 500 }}>{error}</div>
      )}
    </div>
  );
}
