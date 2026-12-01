// ── AuthPage.jsx ──────────────────────────────────────────
// Dark-first Space SOC Login & Signup gate.

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Shield } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { LoginForm }  from '../../components/auth/LoginForm';
import { SignupForm } from '../../components/auth/SignupForm';
import { GlassPanel } from '../../components/primitives/GlassPanel';
import styles from './AuthPage.module.css';

export function AuthPage() {
  const [tab, setTab] = useState('login');
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  if (isAuthenticated) {
    navigate('/dashboard', { replace: true });
    return null;
  }

  return (
    <div className={styles.page}>
      <GlassPanel elevation={4} padding="none" className={styles.card}>
        <div className={styles.header}>
          <div className={styles.logoRow}>
            <span className={styles.emblem} aria-hidden="true">
              <Shield size={20} strokeWidth={2.2} />
            </span>
            <div>
              <h1 className={styles.logoName}>HONEYPOT // STARBASE</h1>
              <span className="hud-label">AUTH.GATE // PORT 8080</span>
            </div>
          </div>

          <p className={styles.tagline}>
            {tab === 'login'
              ? 'Authenticate to access telemetry and observed source IP logs.'
              : 'Initialize an operator profile for this telemetry console.'}
          </p>
        </div>

        <div className={styles.tabs} role="tablist" aria-label="Authentication mode">
          <button
            type="button"
            role="tab"
            id="tab-login"
            aria-selected={tab === 'login'}
            aria-controls="panel-login"
            className={[styles.tab, tab === 'login' ? styles.activeTab : ''].filter(Boolean).join(' ')}
            onClick={() => setTab('login')}
          >
            Sign In
          </button>
          <button
            type="button"
            role="tab"
            id="tab-signup"
            aria-selected={tab === 'signup'}
            aria-controls="panel-signup"
            className={[styles.tab, tab === 'signup' ? styles.activeTab : ''].filter(Boolean).join(' ')}
            onClick={() => setTab('signup')}
          >
            Sign Up
          </button>
        </div>

        <div
          id="panel-login"
          role="tabpanel"
          aria-labelledby="tab-login"
          hidden={tab !== 'login'}
          className={styles.panel}
        >
          <LoginForm onSuccess={() => navigate('/dashboard')} onSwitchTab={() => setTab('signup')} />
        </div>

        <div
          id="panel-signup"
          role="tabpanel"
          aria-labelledby="tab-signup"
          hidden={tab !== 'signup'}
          className={styles.panel}
        >
          <SignupForm onSuccess={() => navigate('/dashboard')} onSwitchTab={() => setTab('login')} />
        </div>
      </GlassPanel>
    </div>
  );
}
