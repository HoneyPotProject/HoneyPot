export function StatCard({ label, value, hint, icon: Icon, accent = 'primary' }) {
  const accentColor =
    accent === 'critical'
      ? 'var(--sev-critical)'
      : accent === 'cyan'
        ? 'var(--accent-cyan)'
        : accent === 'emerald'
          ? 'var(--accent-emerald)'
          : accent === 'amber'
            ? 'var(--sev-medium)'
            : 'var(--accent-primary)';

  const iconBg =
    accent === 'critical'
      ? 'var(--sev-critical-bg)'
      : accent === 'emerald'
        ? 'var(--accent-emerald-soft)'
        : accent === 'amber'
          ? 'var(--sev-medium-bg)'
          : 'var(--accent-primary-soft)';

  return (
    <div
      className="panel"
      style={{
        padding: '1rem 1.15rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.55rem',
        borderTop: `3px solid ${accentColor}`,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span className="hud-tag">{label}</span>
        {Icon && (
          <span
            style={{
              width: 28,
              height: 28,
              borderRadius: 8,
              background: iconBg,
              display: 'grid',
              placeItems: 'center',
              color: accentColor,
            }}
          >
            <Icon size={15} aria-hidden="true" />
          </span>
        )}
      </div>
      <div
        className="mono"
        style={{ fontSize: '1.7rem', fontWeight: 700, lineHeight: 1.15, color: 'var(--text-primary)' }}
      >
        {value ?? 0}
      </div>
      {hint && <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>{hint}</div>}
    </div>
  );
}
