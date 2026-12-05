import { ALL_ATTACK_CATEGORIES, formatCategory } from '../../utils/formatters';

export function SolarThreatRadar({ categoryDistribution = {}, totalEvents = 0, onSelectCategory }) {
  const activeCount = ALL_ATTACK_CATEGORIES.filter((c) => (categoryDistribution[c] || 0) > 0).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>
      <div style={{ position: 'relative', width: 228, height: 228 }}>
        <svg viewBox="0 0 240 240" style={{ width: '100%', height: '100%' }}>
          <defs>
            <radialGradient id="solarCore" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FFF3C4" />
              <stop offset="45%" stopColor="#FFB800" />
              <stop offset="100%" stopColor="#FF5E1A" stopOpacity="0.85" />
            </radialGradient>
            <radialGradient id="coronaGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FFB800" stopOpacity="0.45" />
              <stop offset="65%" stopColor="#A855F7" stopOpacity="0.12" />
              <stop offset="100%" stopColor="#040714" stopOpacity="0" />
            </radialGradient>
          </defs>

          <circle cx="120" cy="120" r="112" fill="url(#coronaGlow)" />

          {/* Orbital tracks */}
          <circle cx="120" cy="120" r="46" fill="none" stroke="rgba(255, 184, 0, 0.25)" strokeWidth="1" strokeDasharray="3 4" />
          <circle cx="120" cy="120" r="76" fill="none" stroke="rgba(56, 189, 248, 0.24)" strokeWidth="1" />
          <circle cx="120" cy="120" r="102" fill="none" stroke="rgba(168, 85, 247, 0.28)" strokeWidth="1" strokeDasharray="5 5" />

          {/* Sweeping radar sector */}
          <g className="orbit-slow">
            <path
              d="M120 120 L120 18 A102 102 0 0 1 192 48 Z"
              fill="rgba(255, 184, 0, 0.1)"
            />
            <line x1="120" y1="120" x2="120" y2="18" stroke="rgba(255, 184, 0, 0.5)" strokeWidth="1.5" />
          </g>

          {/* Counter-rotating telemetry ring */}
          <g className="orbit-reverse">
            {ALL_ATTACK_CATEGORIES.map((cat, idx) => {
              const angle = (idx / ALL_ATTACK_CATEGORIES.length) * Math.PI * 2;
              const radius = idx % 2 === 0 ? 76 : 102;
              const cx = 120 + Math.cos(angle) * radius;
              const cy = 120 + Math.sin(angle) * radius;
              const hits = categoryDistribution[cat] || 0;
              return (
                <g
                  key={cat}
                  style={{ cursor: onSelectCategory ? 'pointer' : 'default' }}
                  onClick={() => onSelectCategory && onSelectCategory(cat)}
                >
                  <title>{`${formatCategory(cat)}: ${hits} hits`}</title>
                  <circle
                    cx={cx}
                    cy={cy}
                    r={hits > 0 ? 6.5 : 4}
                    fill={hits > 0 ? '#FFB800' : '#334155'}
                    stroke={hits > 0 ? '#FFF3C4' : '#64748b'}
                    strokeWidth="1.5"
                  />
                </g>
              );
            })}
          </g>

          {/* Pulsing solar core */}
          <circle cx="120" cy="120" r="24" fill="url(#solarCore)" className="solar-glow-pulse" />
          <text x="120" y="118" textAnchor="middle" fill="#060916" fontSize="13" fontWeight="700" fontFamily="Space Mono, monospace">
            {totalEvents}
          </text>
          <text x="120" y="130" textAnchor="middle" fill="#060916" fontSize="7" fontWeight="700" fontFamily="Space Grotesk, sans-serif">
            HITS
          </text>
        </svg>
      </div>

      <div style={{ textAlign: 'center' }}>
        <div className="mono" style={{ fontSize: '0.8rem', color: 'var(--accent-primary)', fontWeight: 700 }}>
          {activeCount}/9 SOLAR VECTORS ACTIVE
        </div>
        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
          Click any orbital node to filter category
        </div>
      </div>
    </div>
  );
}
