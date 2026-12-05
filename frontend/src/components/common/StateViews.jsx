import { AlertTriangle, Inbox, RefreshCw } from 'lucide-react';

export function LoadingPanel({ rows = 5 }) {
  return (
    <div className="panel panel-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="skeleton-line" style={{ width: `${94 - (i % 3) * 12}%` }} />
      ))}
    </div>
  );
}

export function EmptyView({ title = 'No telemetry recorded yet', subtitle, action }) {
  return (
    <div
      style={{
        padding: '2.75rem 1.5rem',
        textAlign: 'center',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '0.65rem',
      }}
    >
      <div
        style={{
          width: 46,
          height: 46,
          borderRadius: '50%',
          display: 'grid',
          placeItems: 'center',
          background: 'var(--accent-primary-soft)',
          color: 'var(--accent-primary)',
        }}
      >
        <Inbox size={20} />
      </div>
      <div style={{ fontWeight: 600, fontSize: '0.96rem', color: 'var(--text-primary)' }}>{title}</div>
      {subtitle && (
        <div style={{ color: 'var(--text-secondary)', fontSize: '0.84rem', maxWidth: 460 }}>
          {subtitle}
        </div>
      )}
      {action}
    </div>
  );
}

export function ErrorView({ message, onRetry }) {
  return (
    <div
      className="panel panel-body"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '1rem',
        borderColor: 'var(--sev-critical-border)',
        background: 'var(--sev-critical-bg)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        <AlertTriangle size={19} style={{ color: 'var(--sev-critical)', flexShrink: 0 }} />
        <div>
          <div style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--text-primary)' }}>
            Telemetry request failed
          </div>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            {message || 'Could not reach the management API.'}
          </div>
        </div>
      </div>
      {onRetry && (
        <button type="button" className="btn btn-sm" onClick={onRetry}>
          <RefreshCw size={14} /> Retry
        </button>
      )}
    </div>
  );
}
