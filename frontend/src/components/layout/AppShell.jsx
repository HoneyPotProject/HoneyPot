import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Cpu,
  LayoutDashboard,
  LogOut,
  Menu,
  Radio,
  Search,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useStream } from '../../hooks/useStream';
import { useToast } from '../../hooks/useToast';
import { HexLogo } from '../common/HexLogo';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { to: '/live', label: 'Live Feed', icon: Radio, showLiveCount: true },
  { to: '/events', label: 'Events Explorer', icon: Search },
  { to: '/attackers', label: 'Observed Sources', icon: Users },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/system', label: 'System & Detectors', icon: Cpu },
];

export function AppShell({ children }) {
  const { user, logout } = useAuth();
  const { status, events, reconnectNow } = useStream();
  const { pushToast } = useToast();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const statusLabel =
    status === 'live' ? 'WS LIVE' : status === 'reconnecting' ? 'RECONNECTING' : 'CONNECTING';
  const dotClass =
    status === 'live' ? 'live' : status === 'reconnecting' ? 'reconnecting' : 'offline';

  async function handleLogout() {
    await logout();
    pushToast({ type: 'info', title: 'Signed out' });
  }

  function handleReconnect() {
    reconnectNow();
    pushToast({ type: 'info', title: 'Reconnecting WebSocket stream...' });
  }

  return (
    <div className="app-layout">
      <div
        className={`sidebar-backdrop ${sidebarOpen ? 'open' : ''}`}
        onClick={() => setSidebarOpen(false)}
      />

      <aside className={`app-sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.2rem 0.4rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <HexLogo size={32} />
            <div>
              <div style={{ fontWeight: 700, fontSize: '1.06rem', letterSpacing: '0.02em', color: 'var(--text-primary)' }}>
                HoneyGrid
              </div>
              <div className="hud-tag" style={{ color: 'var(--accent-primary)' }}>
                GALAXY SOLAR
              </div>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-ghost mobile-menu-btn"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
          >
            <X size={16} />
          </button>
        </div>

        <nav style={{ display: 'flex', flexDirection: 'column', gap: '0.32rem', flex: 1 }}>
          {NAV_ITEMS.map(({ to, label, icon: Icon, showLiveCount }) => (
            <NavLink
              key={to}
              to={to}
              onClick={() => setSidebarOpen(false)}
              style={({ isActive }) => ({
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.65rem',
                padding: '0.62rem 0.78rem',
                borderRadius: '9px',
                fontSize: '0.88rem',
                fontWeight: isActive ? 600 : 500,
                textDecoration: 'none',
                color: isActive ? 'var(--accent-primary)' : 'var(--text-secondary)',
                background: isActive ? 'var(--accent-primary-soft)' : 'transparent',
                border: isActive ? '1px solid var(--border-strong)' : '1px solid transparent',
                transition: 'all 140ms ease',
              })}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <Icon size={17} />
                <span>{label}</span>
              </span>
              {showLiveCount && events.length > 0 && (
                <span className="badge mono" style={{ background: 'rgba(255,184,0,0.2)', border: '1px solid var(--border-strong)', color: 'var(--accent-primary)', fontSize: '0.68rem' }}>
                  {events.length}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        <div
          style={{
            padding: '0.82rem',
            borderRadius: '11px',
            background: 'var(--bg-panel-elevated)',
            border: '1px solid var(--border-subtle)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.55rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem' }}>
            <span className="hud-tag">OPERATOR</span>
            <button
              type="button"
              onClick={handleReconnect}
              title="Click to reconnect live stream"
              className="mono"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                fontSize: '0.7rem',
                border: '1px solid var(--border-subtle)',
                background: 'rgba(4, 7, 20, 0.8)',
                padding: '0.18rem 0.5rem',
                borderRadius: 999,
                color: 'var(--text-secondary)',
              }}
            >
              <span className={`pulse-dot ${dotClass}`} />
              {statusLabel}
            </button>
          </div>
          <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
            {user?.username || 'Analyst'}
          </div>
          <button
            type="button"
            className="btn btn-sm"
            onClick={handleLogout}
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
            padding: '0 1.35rem',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'rgba(6, 9, 24, 0.82)',
            backdropFilter: 'blur(12px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
            position: 'sticky',
            top: 0,
            zIndex: 20,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            <button
              type="button"
              className="btn btn-sm mobile-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={16} />
            </button>
            <Sparkles size={16} style={{ color: 'var(--accent-primary)', flexShrink: 0 }} />
            <span>Low-Interaction Honeypot Monitor — Pattern Evidence Only</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.76rem', color: 'var(--text-muted)' }} className="mono">
            <Activity size={14} style={{ color: 'var(--accent-emerald)' }} />
            <span>SOLAR TELEMETRY</span>
          </div>
        </header>

        <main className="main-container">{children}</main>
      </div>
    </div>
  );
}
