import { AnimatedNumber } from './AnimatedNumber';

export function StatCard({ label, value, hint, icon: Icon, accent = 'primary' }) {
  const accentColor =
    accent === 'critical'
      ? 'var(--sev-critical)'
      : accent === 'cyan'
        ? 'var(--accent-cyan)'
        : accent === 'emerald'
          ? 'var(--accent-emerald)'
          : accent === 'amber'
            ? 'var(--accent-flare)'
            : 'var(--accent-primary)';

  const iconBg =
    accent === 'critical'
      ? 'var(--sev-critical-bg)'
      : accent === 'cyan'
        ? 'var(--accent-cyan-soft)'
        : accent === 'emerald'
          ? 'var(--accent-emerald-soft)'
          : 'var(--accent-primary-soft)';

  return (
    <div
      className="panel panel-interactive"
      style={{
        padding: '1rem 1.15rem',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.52rem',
        borderTop: `2.5px solid ${accentColor}`,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span className="hud-tag">{label}</span>
        {Icon && (
          <span
            style={{
              width: 30,
              height: 30,
              borderRadius: 9,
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
        style={{ fontSize: '1.72rem', fontWeight: 700, lineHeight: 1.15, color: 'var(--text-primary)' }}
      >
        {typeof value === 'number' ? <AnimatedNumber value={value} /> : (value ?? 0)}
      </div>
      {hint && <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{hint}</div>}
    </div>
  );
}
