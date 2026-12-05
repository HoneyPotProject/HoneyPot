import { useState } from 'react';
import { Play, Terminal } from 'lucide-react';
import { systemApi } from '../../services/api';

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
      if (onExecuted) {
        window.setTimeout(() => onExecuted(res), 350);
      }
    } catch (err) {
      setError(err.message || 'Simulation failed');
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
        borderColor: 'var(--border-amber)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.65rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Terminal size={16} style={{ color: 'var(--accent-amber)' }} />
          <div>
            <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>
              Local Lab Probe Runner (127.0.0.1 Only)
            </div>
            {!compact && (
              <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                Executes harmless scenarios from scripts/simulate_attacks.py against your local decoy listener.
              </div>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <select className="field" value={scenario} onChange={(e) => setScenario(e.target.value)}>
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
        <div className="mono" style={{ fontSize: '0.78rem', color: 'var(--accent-emerald)' }}>
          Executed &quot;{result.scenario}&quot;: {result.requests_sent} HTTP probe(s) sent,{' '}
          {result.decoy_ports_connected}/{result.decoy_ports_probed} decoy TCP port(s) connected.
        </div>
      )}
      {error && (
        <div style={{ fontSize: '0.8rem', color: 'var(--sev-critical)' }}>{error}</div>
      )}
    </div>
  );
}
