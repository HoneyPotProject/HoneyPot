// ── AuthPage.jsx ──────────────────────────────────────────
// Space-Arcade Login & Signup Portal with 3D Shield Core and Motion pops.

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { useAuth } from '../../hooks/useAuth';
import { LoginForm }  from '../../components/auth/LoginForm';
import { SignupForm } from '../../components/auth/SignupForm';
import { CyberCore3D } from '../../components/3d/CyberCore3D';
import {
  PixelLabel,
  PixelStarship,
  RetroIconBox,
  TwinkleSparkle,
} from '../../components/space/SpaceArcadeOrnaments';
import { Hexagon } from 'lucide-react';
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
      <motion.div
        className={styles.arcadeFrame}
        initial={{ opacity: 0, y: 20, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 320, damping: 24 }}
      >
        <div className={styles.card}>
          {/* Space Command Visor Header */}
          <div className={styles.header}>
            <div className={styles.topGarnish}>
              <PixelLabel>AUTH.GATE // SECTOR 8080</PixelLabel>
              <PixelStarship size={24} />
            </div>

            <div style={{ margin: '4px 0' }}>
              <CyberCore3D size={76} />
            </div>

            <div className={styles.logo}>
              <RetroIconBox tone="gold" size="md">
                <Hexagon size={20} strokeWidth={2.5} />
              </RetroIconBox>
              <TwinkleSparkle size={16} />
              <h1 className={`${styles.logoName} hud-title-text`}>HONEYPOT</h1>
              <TwinkleSparkle alt size={16} />
            </div>

            <p className={styles.tagline}>
              {tab === 'login'
                ? 'Insert Pilot Credentials to enter the Threat Observatory.'
                : 'Initialize your Starbase Operator access profile.'}
            </p>
          </div>

          {/* Crisp Arcade Tab Switcher */}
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
      </motion.div>
    </div>
  );
}
