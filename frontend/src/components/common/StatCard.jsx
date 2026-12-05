export function StatCard({ label, value, hint, icon: Icon, accent = 'amber' }) {
  const accentColor =
    accent === 'critical'
      ? 'var(--sev-critical)'
      : accent === 'cyan'
        ? 'var(--accent-cyan)'
        : accent === 'emerald'
          ? 'var(--accent-emerald)'
          : 'var(--accent-amber)';

  return (
    <div
      className="panel"
      style={{
        padding: '1rem 1.15rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.55rem',
        borderTop: `2px solid ${accentColor}`,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span className="hud-tag">{label}</span>
        {Icon && <Icon size={17} style={{ color: accentColor }} aria-hidden="true" />}
      </div>
      <div
        className="mono"
        style={{ fontSize: '1.75rem', fontWeight: 700, lineHeight: 1.15, color: 'var(--text-primary)' }}
      >
        {value ?? 0}
      </div>
      {hint && <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>{hint}</div>}
    </div>
  );
}
