import { useState } from 'react';
import { KeyRound, Lock, ShieldCheck, UserPlus } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { HexLogo } from '../components/common/HexLogo';

export function AuthPage() {
  const { login, signup, loginWithApiKey } = useAuth();
  const { pushToast } = useToast();
  const [mode, setMode] = useState('login'); // login | signup | apikey
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(identifier, password);
        pushToast({ type: 'success', title: 'Signed in to HoneyGrid' });
      } else if (mode === 'signup') {
        await signup(username, email, password);
        pushToast({ type: 'success', title: 'Admin account created' });
      } else {
        await loginWithApiKey(apiKey);
        pushToast({ type: 'success', title: 'Authenticated with API Key' });
      }
    } catch (err) {
      setError(err.message || 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      style={{
        minHeight: '100dvh',
        display: 'grid',
        placeItems: 'center',
        padding: '1.5rem',
      }}
    >
      <div
        className="panel row-expand"
        style={{
          width: 'min(440px, 100%)',
          padding: '1.85rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '1.25rem',
          borderColor: 'var(--border-strong)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
          <HexLogo size={38} />
          <div>
            <h1 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              HoneyGrid SOC
            </h1>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              Galaxy Solar Telemetry Console — Loopback Protected
            </p>
          </div>
        </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: '0.35rem',
              background: 'rgba(4, 7, 20, 0.8)',
              padding: '0.3rem',
              borderRadius: 9,
              border: '1px solid var(--border-subtle)',
            }}
          >
            {[
              { id: 'login', label: 'Sign In', icon: Lock },
              { id: 'apikey', label: 'API Key', icon: KeyRound },
              { id: 'signup', label: 'First Setup', icon: UserPlus },
            ].map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setMode(id);
                  setError('');
                }}
                className="btn btn-sm"
                style={{
                  border: mode === id ? '1px solid var(--border-strong)' : '1px solid transparent',
                  background: mode === id ? 'var(--accent-primary-soft)' : 'transparent',
                  color: mode === id ? 'var(--accent-primary)' : 'var(--text-secondary)',
                }}
              >
                <Icon size={13} /> {label}
              </button>
            ))}
          </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          {mode === 'login' && (
            <>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: '0.82rem' }}>
                <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>Username or Email</span>
                <input
                  className="field"
                  type="text"
                  required
                  autoComplete="username"
                  placeholder="admin"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: '0.82rem' }}>
                <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>Password</span>
                <input
                  className="field"
                  type="password"
                  required
                  autoComplete="current-password"
                  placeholder="Configured password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
            </>
          )}

          {mode === 'apikey' && (
            <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: '0.82rem' }}>
              <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>Management API Key</span>
              <input
                className="field mono"
                type="password"
                required
                placeholder="Stored in sessionStorage only"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
              />
            </label>
          )}

          {mode === 'signup' && (
            <>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: '0.82rem' }}>
                <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>Administrator Username</span>
                <input
                  className="field"
                  type="text"
                  required
                  minLength={2}
                  placeholder="analyst"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: '0.82rem' }}>
                <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>Email</span>
                <input
                  className="field"
                  type="email"
                  required
                  placeholder="analyst@local.lab"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: '0.82rem' }}>
                <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>Password (min 12 chars)</span>
                <input
                  className="field"
                  type="password"
                  required
                  minLength={12}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
            </>
          )}

          {error && (
            <div style={{ fontSize: '0.82rem', color: 'var(--sev-critical)', padding: '0.55rem 0.75rem', background: 'var(--sev-critical-bg)', border: '1px solid var(--sev-critical-border)', borderRadius: 7 }}>
              {error}
            </div>
          )}

          <button type="submit" className="btn btn-primary" disabled={submitting} style={{ marginTop: '0.25rem' }}>
            <ShieldCheck size={16} />
            {submitting ? 'Authenticating...' : mode === 'signup' ? 'Create Admin & Enter' : 'Enter Console'}
          </button>
        </form>
      </div>
    </div>
  );
}
