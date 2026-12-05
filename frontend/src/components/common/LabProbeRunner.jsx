import { useState } from 'react';
import { Play, Terminal } from 'lucide-react';
import { systemApi } from '../../services/api';
import { useToast } from '../../hooks/useToast';

const SCENARIO_OPTIONS = [
  { value: 'all', label: 'All 9 Categories + Normal Traffic' },
  { value: 'directory', label: 'Directory Enumeration (/.env, /.git)' },
  { value: 'injection', label: 'SQL Injection & XSS' },
  { value: 'traversal', label: 'Path Traversal (../, double-encoded)' },
  { value: 'command', label: 'Command Injection (;id, && whoami)' },
  { value: 'bruteforce', label: 'Brute Force (5x POST /login)' },
  { value: 'endpoint', label: 'Endpoint Enumeration (16 distinct paths)' },
  { value: 'suspicious', label: 'Suspicious HTTP (TRACE, sqlmap UA)' },
  { value: 'portscan', label: 'Decoy TCP Port Scan (5 ports)' },
  { value: 'normal', label: 'Legitimate Normal Traffic (0 alerts)' },
];

export function LabProbeRunner({ onExecuted, compact = false }) {
  const { pushToast } = useToast();
  const [scenario, setScenario] = useState('all');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  async function handleRun() {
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
      const msg = err.message || 'Simulation endpoint unavailable (restart server if outdated).';
      setError(msg);
      pushToast({ type: 'error', title: 'Probe run failed', message: msg });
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
        gap: '0.65rem',
        borderColor: 'var(--border-strong)',
        background: 'linear-gradient(135deg, rgba(16, 22, 52, 0.9) 0%, rgba(45, 22, 16, 0.45) 100%)',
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
              display: 'grid',
              placeItems: 'center',
              flexShrink: 0,
            }}
          >
            <Terminal size={15} />
          </span>
          <div>
            <div style={{ fontWeight: 600, fontSize: '0.88rem', color: 'var(--text-primary)' }}>
              Solar Lab Probe Runner (127.0.0.1 Only)
            </div>
            {!compact && (
              <div style={{ fontSize: '0.77rem', color: 'var(--text-secondary)' }}>
                Executes harmless scenarios from scripts/simulate_attacks.py against your local decoy listener.
              </div>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <select
            className="field"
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
          <button type="button" className="btn btn-primary btn-sm" onClick={handleRun} disabled={running}>
            <Play size={14} /> {running ? 'Executing...' : 'Execute Scenario'}
          </button>
        </div>
      </div>

      {result && (
        <div className="mono" style={{ fontSize: '0.78rem', color: 'var(--accent-emerald)', fontWeight: 600 }}>
          Executed &quot;{result.scenario}&quot;: {result.requests_sent} HTTP probe(s) sent,{' '}
          {result.decoy_ports_connected}/{result.decoy_ports_probed} decoy TCP port(s) connected.
        </div>
      )}
      {error && (
        <div style={{ fontSize: '0.8rem', color: 'var(--sev-critical)', fontWeight: 500 }}>{error}</div>
      )}
    </div>
  );
}
