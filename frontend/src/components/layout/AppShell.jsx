import { NavLink } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Cpu,
  LayoutDashboard,
  LogOut,
  Radio,
  Search,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useEventStream } from '../../hooks/useEventStream';
import { HexLogo } from '../common/HexLogo';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { to: '/live', label: 'Live Feed', icon: Radio },
  { to: '/events', label: 'Events Explorer', icon: Search },
  { to: '/attackers', label: 'Observed Sources', icon: Users },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/system', label: 'System & Detectors', icon: Cpu },
];

export function AppShell({ children }) {
  const { user, logout } = useAuth();
  const { status } = useEventStream({ enabled: true });

  const statusLabel =
    status === 'live' ? 'WS LIVE' : status === 'reconnecting' ? 'RECONNECTING' : 'CONNECTING';
  const dotClass =
    status === 'live' ? 'live' : status === 'reconnecting' ? 'reconnecting' : 'offline';

  return (
    <div style={{ display: 'flex', minHeight: '100dvh' }}>
      <aside
        style={{
          width: 244,
          flexShrink: 0,
          background: 'rgba(7, 11, 20, 0.92)',
          borderRight: '1px solid var(--border-subtle)',
          display: 'flex',
          flexDirection: 'column',
          padding: '1.1rem 0.85rem',
          gap: '1.25rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', padding: '0.25rem 0.4rem' }}>
          <HexLogo size={32} />
          <div>
            <div style={{ fontWeight: 700, fontSize: '1.02rem', letterSpacing: '0.02em' }}>
              HoneyGrid
            </div>
            <div className="hud-tag" style={{ color: 'var(--accent-amber)' }}>
              DECOY TELEMETRY
            </div>
          </div>
        </div>

        <nav style={{ display: 'flex', flexDirection: 'column', gap: '0.28rem', flex: 1 }}>
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              style={({ isActive }) => ({
                display: 'flex',
                alignItems: 'center',
                gap: '0.65rem',
                padding: '0.62rem 0.78rem',
                borderRadius: '8px',
                fontSize: '0.88rem',
                fontWeight: isActive ? 600 : 500,
                textDecoration: 'none',
                color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
                background: isActive ? 'var(--accent-amber-soft)' : 'transparent',
                border: isActive
                  ? '1px solid var(--border-amber)'
                  : '1px solid transparent',
              })}
            >
              <Icon size={17} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div
          style={{
            padding: '0.78rem',
            borderRadius: '10px',
            background: 'var(--bg-panel)',
            border: '1px solid var(--border-subtle)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.55rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span className="hud-tag">OPERATOR</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.72rem' }} className="mono">
              <span className={`pulse-dot ${dotClass}`} />
              {statusLabel}
            </span>
          </div>
          <div style={{ fontSize: '0.84rem', fontWeight: 600 }}>
            {user?.username || 'Analyst'}
          </div>
          <button
            type="button"
            className="btn btn-sm"
            onClick={logout}
            style={{ width: '100%' }}
          >
            <LogOut size={14} /> Sign out
          </button>
        </div>
      </aside>

      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <header
          style={{
            height: 56,
            padding: '0 1.5rem',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'rgba(11, 18, 32, 0.78)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
            position: 'sticky',
            top: 0,
            zIndex: 20,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            <ShieldAlert size={16} style={{ color: 'var(--accent-amber)' }} />
            <span>Low-Interaction Honeypot Monitor — Pattern Evidence Only</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.78rem', color: 'var(--text-muted)' }} className="mono">
            <Activity size={14} style={{ color: 'var(--accent-cyan)' }} />
            <span>LOCAL-FIRST SOC</span>
          </div>
        </header>

        <main style={{ padding: '1.4rem 1.5rem 2.2rem', maxWidth: 1420, width: '100%', margin: '0 auto' }}>
          {children}
        </main>
      </div>
    </div>
  );
}
