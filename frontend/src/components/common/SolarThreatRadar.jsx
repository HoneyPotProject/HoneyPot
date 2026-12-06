import { ALL_ATTACK_CATEGORIES, formatCategory } from '../../utils/formatters';

export function SolarThreatRadar({ categoryDistribution = {}, totalEvents = 0, onSelectCategory }) {
  const activeCount = ALL_ATTACK_CATEGORIES.filter((c) => (categoryDistribution[c] || 0) > 0).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>
      <div style={{ position: 'relative', width: 228, height: 228 }}>
        <svg viewBox="0 0 240 240" style={{ width: '100%', height: '100%' }}>
          <defs>
            <radialGradient id="obsidianCore" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#27272A" />
              <stop offset="70%" stopColor="#121216" />
              <stop offset="100%" stopColor="#050507" />
            </radialGradient>
            <radialGradient id="obsidianAura" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#10B981" stopOpacity="0.18" />
              <stop offset="70%" stopColor="#38BDF8" stopOpacity="0.05" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0" />
            </radialGradient>
          </defs>

          <circle cx="120" cy="120" r="112" fill="url(#obsidianAura)" />

          {/* Crosshairs */}
          <line x1="120" y1="12" x2="120" y2="228" stroke="rgba(255, 255, 255, 0.07)" strokeWidth="1" />
          <line x1="12" y1="120" x2="228" y2="120" stroke="rgba(255, 255, 255, 0.07)" strokeWidth="1" />

          {/* Tactical range rings */}
          <circle cx="120" cy="120" r="46" fill="none" stroke="rgba(255, 255, 255, 0.14)" strokeWidth="1" strokeDasharray="3 4" />
          <circle cx="120" cy="120" r="76" fill="none" stroke="rgba(16, 185, 129, 0.28)" strokeWidth="1" />
          <circle cx="120" cy="120" r="102" fill="none" stroke="rgba(255, 255, 255, 0.18)" strokeWidth="1" strokeDasharray="5 5" />

          {/* Sweeping radar sector */}
          <g className="orbit-slow">
            <path
              d="M120 120 L120 18 A102 102 0 0 1 192 48 Z"
              fill="rgba(16, 185, 129, 0.12)"
            />
            <line x1="120" y1="120" x2="120" y2="18" stroke="rgba(16, 185, 129, 0.72)" strokeWidth="1.6" />
          </g>

          {/* Counter-rotating vector nodes */}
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
                    fill={hits > 0 ? '#FF2E4C' : '#27272A'}
                    stroke={hits > 0 ? '#FFFFFF' : '#52525B'}
                    strokeWidth="1.5"
                  />
                </g>
              );
            })}
          </g>

          {/* Matte Obsidian center hub */}
          <circle cx="120" cy="120" r="26" fill="url(#obsidianCore)" stroke="rgba(255,255,255,0.32)" strokeWidth="1.4" className="solar-glow-pulse" />
          <text x="120" y="118" textAnchor="middle" fill="#FAFAFA" fontSize="13" fontWeight="700" fontFamily="Space Mono, monospace">
            {totalEvents}
          </text>
          <text x="120" y="130" textAnchor="middle" fill="#10B981" fontSize="7" fontWeight="700" fontFamily="Space Grotesk, sans-serif">
            HITS
          </text>
        </svg>
      </div>

      <div style={{ textAlign: 'center' }}>
        <div className="mono" style={{ fontSize: '0.8rem', color: 'var(--accent-primary)', fontWeight: 700 }}>
          {activeCount}/9 TACTICAL VECTORS ACTIVE
        </div>
        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
          Click any orbital blip to filter category
        </div>
      </div>
    </div>
  );
}
