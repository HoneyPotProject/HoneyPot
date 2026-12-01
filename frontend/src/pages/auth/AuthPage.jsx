// ── AuthPage.jsx ──────────────────────────────────────────
// Combined Login + Signup page in Y2K liquid-chrome & translucent gel aesthetic.

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { LoginForm }  from '../../components/auth/LoginForm';
import { SignupForm } from '../../components/auth/SignupForm';
import {
  GelOrb,
  PixelLabel,
  WireframeGlobe,
} from '../../components/y2k/Y2KOrnaments';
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
      <div className={styles.chromeFrame}>
        <div className={styles.card}>
          {/* Dark Visor Header with Chromed Type */}
          <div className={styles.header}>
            <div className={styles.topGarnish}>
              <PixelLabel>AUTH.GATE // Y2K</PixelLabel>
              <GelOrb size={20} chrome />
            </div>

            <div className={styles.logo}>
              <WireframeGlobe size={34} />
              <h1 className={`${styles.logoName} y2k-chrome-text`}>HONEYPOT</h1>
            </div>

            <p className={styles.tagline}>
              {tab === 'login'
                ? 'Authenticate to access the Threat Observatory.'
                : 'Initialize your administrator access profile.'}
            </p>
          </div>

          {/* Tab Switcher */}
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
            <div className={styles.tabIndicator} aria-hidden="true" />
          </div>

          {/* Form Panels */}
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
        </div>
      </div>
    </div>
  );
}
