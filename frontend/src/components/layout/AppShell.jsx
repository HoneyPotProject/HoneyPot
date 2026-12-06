import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Cpu,
  LayoutDashboard,
  LogOut,
  Menu,
  Network,
  Radio,
  Search,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useStream } from '../../hooks/useStream';
import { useToast } from '../../hooks/useToast';
import { HexLogo } from '../common/HexLogo';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Command Deck', icon: LayoutDashboard },
  { to: '/honeyports', label: 'HoneyPorts Studio', icon: Network },
  { to: '/live', label: 'Live Feed', icon: Radio, showLiveCount: true },
  { to: '/defense', label: 'Active Defense', icon: ShieldAlert },
  { to: '/events', label: 'Events', icon: Search },
  { to: '/attackers', label: 'Sources', icon: Users },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/system', label: 'Detectors', icon: Cpu },
];

export function AppShell({ children }) {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { status, events, reconnectNow } = useStream();
  const { pushToast } = useToast();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [quickQuery, setQuickQuery] = useState('');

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

  function handleQuickSearch(e) {
    e.preventDefault();
    const q = quickQuery.trim();
    if (!q) return;
    if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(q) || q.includes(':')) {
      navigate(`/attackers/${encodeURIComponent(q)}`);
    } else {
      navigate(`/events?search=${encodeURIComponent(q)}`);
    }
    setQuickQuery('');
  }

  return (
    <div className="app-layout">
      <div
        className={`sidebar-backdrop ${sidebarOpen ? 'open' : ''}`}
        onClick={() => setSidebarOpen(false)}
      />

      {/* Mobile Navigation Drawer */}
      <aside className={`app-sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <HexLogo size={30} />
            <div>
              <div style={{ fontWeight: 700, fontSize: '1rem' }}>HoneyGrid</div>
              <div className="hud-tag" style={{ color: 'var(--accent-emerald)' }}>ONYX DECK</div>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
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
              className={({ isActive }) => `deck-nav-pill ${isActive ? 'active' : ''}`}
              style={{ justifyContent: 'space-between' }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
                <Icon size={15} />
                <span>{label}</span>
              </span>
              {showLiveCount && events.length > 0 && (
                <span className="mono" style={{ fontSize: '0.7rem' }}>
                  {events.length}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        <button type="button" className="btn btn-sm" onClick={handleLogout}>
          <LogOut size={14} /> Sign out ({user?.username || 'Analyst'})
        </button>
      </aside>

      {/* Dual-Tier Sticky Command Deck Header */}
      <header className="command-deck-header">
        <div className="deck-top-bar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <button
              type="button"
              className="btn btn-sm mobile-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={16} />
            </button>
            <NavLink to="/dashboard" style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', textDecoration: 'none' }}>
              <HexLogo size={32} />
              <div>
                <div style={{ fontWeight: 700, fontSize: '1.02rem', letterSpacing: '0.02em', color: 'var(--text-primary)', lineHeight: 1.15 }}>
                  HoneyGrid <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--accent-emerald)', fontWeight: 600 }}>// ONYX BLACK</span>
                </div>
                <div className="hud-tag">MULTI-SERVICE DECEPTION &amp; SOC TELEMETRY</div>
              </div>
            </NavLink>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            <form onSubmit={handleQuickSearch} style={{ display: 'flex', alignItems: 'center' }}>
              <input
                className="field mono"
                style={{ width: 195, minHeight: 32, fontSize: '0.76rem', padding: '0.26rem 0.65rem' }}
                placeholder="Jump IP / payload..."
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                aria-label="Quick search IP or payload"
              />
            </form>

            <button
              type="button"
              onClick={handleReconnect}
              title="Reconnect live telemetry WebSocket"
              className="btn btn-sm mono"
              style={{ minHeight: 32, fontSize: '0.72rem', padding: '0.2rem 0.65rem' }}
            >
              <span className={`pulse-dot ${dotClass}`} />
              {statusLabel}
            </button>

            <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', padding: '0 0.25rem' }}>
              {user?.username || 'Analyst'}
            </span>

            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={handleLogout}
              title="Sign out"
              style={{ minHeight: 32 }}
            >
              <LogOut size={14} />
            </button>
          </div>
        </div>

        {/* Horizontal Tab Navigation Dock */}
        <div className="deck-sub-bar">
          <nav className="deck-nav-scroll" aria-label="Primary workspace navigation">
            {NAV_ITEMS.map(({ to, label, icon: Icon, showLiveCount }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) => `deck-nav-pill ${isActive ? 'active' : ''}`}
              >
                <Icon size={14} />
                <span>{label}</span>
                {showLiveCount && events.length > 0 && (
                  <span
                    className="badge mono"
                    style={{
                      padding: '0.05rem 0.42rem',
                      fontSize: '0.66rem',
                      background: 'rgba(16, 185, 129, 0.22)',
                      color: 'var(--accent-emerald)',
                      border: '1px solid rgba(16, 185, 129, 0.42)',
                    }}
                  >
                    {events.length}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main className="main-container">{children}</main>
    </div>
  );
}
