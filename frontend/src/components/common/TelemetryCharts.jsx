import { useState } from 'react';
import { formatCategory, SEVERITY_COLORS, SEVERITY_ORDER } from '../../utils/formatters';

export function TimelineAreaChart({ points = [], height = 190 }) {
  const [hoverIdx, setHoverIdx] = useState(null);

  if (!points.length) {
    return (
      <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
        No timeline samples in this window yet.
      </div>
    );
  }

  const width = 680;
  const padX = 28;
  const padY = 20;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;
  const maxVal = Math.max(1, ...points.map((p) => p.count || 0));

  const coords = points.map((p, i) => {
    const x = points.length === 1 ? padX + innerW / 2 : padX + (i / (points.length - 1)) * innerW;
    const y = padY + innerH - ((p.count || 0) / maxVal) * innerH;
    return { x, y, ...p };
  });

  const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
  const areaPath = `${linePath} L ${coords[coords.length - 1].x} ${padY + innerH} L ${coords[0].x} ${padY + innerH} Z`;
  const active = hoverIdx !== null ? coords[hoverIdx] : null;

  return (
    <div style={{ position: 'relative' }}>
      <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
        <defs>
          <linearGradient id="arcticPulseFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0284C7" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#0EA5E9" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {[0, 0.5, 1].map((frac) => {
          const y = padY + innerH * (1 - frac);
          return (
            <g key={frac}>
              <line x1={padX} y1={y} x2={width - padX} y2={y} stroke="#dbe4f0" strokeDasharray="3 4" />
              <text x={4} y={y + 4} fill="#64748b" fontSize="10" fontFamily="Space Mono, monospace">
                {Math.round(maxVal * frac)}
              </text>
            </g>
          );
        })}

        <path d={areaPath} fill="url(#arcticPulseFill)" />
        <path d={linePath} fill="none" stroke="#0284C7" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />

        {coords.map((c, idx) => (
          <g key={c.time + idx}>
            <circle
              cx={c.x}
              cy={c.y}
              r={hoverIdx === idx ? 5.5 : 3.4}
              fill={hoverIdx === idx ? '#4F46E5' : '#0284C7'}
              stroke="#ffffff"
              strokeWidth="1.6"
            />
            <rect
              x={c.x - 14}
              y={padY}
              width={28}
              height={innerH + 12}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
            />
          </g>
        ))}
      </svg>

      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: '0.74rem',
          color: 'var(--text-muted)',
          marginTop: '0.35rem',
        }}
        className="mono"
      >
        <span>{points[0]?.time ? new Date(points[0].time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}</span>
        {active ? (
          <span style={{ color: 'var(--accent-primary)', fontWeight: 600 }}>
            {new Date(active.time).toLocaleString()} — {active.count} event(s)
          </span>
        ) : (
          <span>Hover points to inspect bucket count</span>
        )}
        <span>
          {points[points.length - 1]?.time
            ? new Date(points[points.length - 1].time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            : ''}
        </span>
      </div>
    </div>
  );
}

export function DistributionBarList({ items = [], color = 'var(--accent-primary)', formatLabel = formatCategory, onSelect }) {
  const entries = Object.entries(items).sort((a, b) => b[1] - a[1]);
  if (!entries.length) {
    return <div style={{ color: 'var(--text-muted)', fontSize: '0.84rem' }}>No category hits yet.</div>;
  }
  const max = Math.max(1, ...entries.map(([, v]) => v));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
      {entries.map(([key, count]) => (
        <button
          key={key}
          type="button"
          onClick={() => onSelect && onSelect(key)}
          className="tile-btn"
          style={{
            background: 'transparent',
            border: '1px solid transparent',
            borderRadius: 8,
            padding: '0.25rem 0.35rem',
            cursor: onSelect ? 'pointer' : 'default',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.28rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', width: '100%' }}>
            <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{formatLabel(key)}</span>
            <span className="mono" style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>
              {count}
            </span>
          </div>
          <div style={{ height: 7, width: '100%', borderRadius: 999, background: '#e2eaf4', overflow: 'hidden' }}>
            <div
              style={{
                height: '100%',
                width: `${Math.max(4, (count / max) * 100)}%`,
                background: color,
                borderRadius: 999,
              }}
            />
          </div>
        </button>
      ))}
    </div>
  );
}

export function SeverityRing({ distribution = {} }) {
  const total = SEVERITY_ORDER.reduce((acc, s) => acc + (distribution[s] || 0), 0);
  const radius = 52;
  const circumference = 2 * Math.PI * radius;

  if (!total) {
    return <div style={{ color: 'var(--text-muted)', fontSize: '0.84rem' }}>No severity data yet.</div>;
  }

  const segments = SEVERITY_ORDER.filter((s) => (distribution[s] || 0) > 0).reduce(
    (acc, sev) => {
      const value = distribution[sev] || 0;
      const length = (value / total) * circumference;
      return {
        offset: acc.offset + length,
        items: [...acc.items, { sev, value, length, offset: acc.offset, color: SEVERITY_COLORS[sev] }],
      };
    },
    { offset: 0, items: [] }
  ).items;

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem', flexWrap: 'wrap' }}>
      <svg width="136" height="136" viewBox="0 0 136 136">
        <circle cx="68" cy="68" r={radius} fill="none" stroke="#e2eaf4" strokeWidth="14" />
        <g transform="rotate(-90 68 68)">
          {segments.map((seg) => (
            <circle
              key={seg.sev}
              cx="68"
              cy="68"
              r={radius}
              fill="none"
              stroke={seg.color}
              strokeWidth="14"
              strokeDasharray={`${seg.length} ${circumference - seg.length}`}
              strokeDashoffset={-seg.offset}
            />
          ))}
        </g>
        <text x="68" y="65" textAnchor="middle" fill="#0f172a" fontSize="20" fontWeight="700" fontFamily="Space Mono, monospace">
          {total}
        </text>
        <text x="68" y="82" textAnchor="middle" fill="#64748b" fontSize="10" fontFamily="Space Grotesk, sans-serif">
          EVENTS
        </text>
      </svg>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', flex: 1, minWidth: 140 }}>
        {SEVERITY_ORDER.map((sev) => {
          const val = distribution[sev] || 0;
          return (
            <div key={sev} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.82rem' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', textTransform: 'capitalize', color: 'var(--text-primary)' }}>
                <span style={{ width: 9, height: 9, borderRadius: 2, background: SEVERITY_COLORS[sev], display: 'inline-block' }} />
                {sev}
              </span>
              <span className="mono" style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>
                {val}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function HourlyPulseBars({ hours = [] }) {
  const [hovered, setHovered] = useState(null);
  const max = Math.max(1, ...hours.map((h) => h.count || 0));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 140, paddingTop: '1rem' }}>
        {hours.map((h) => {
          const pct = Math.max(5, Math.round(((h.count || 0) / max) * 100));
          return (
            <div
              key={h.hour}
              onMouseEnter={() => setHovered(h)}
              onMouseLeave={() => setHovered(null)}
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 5,
                height: '100%',
                justifyContent: 'flex-end',
                cursor: 'pointer',
              }}
            >
              <div
                style={{
                  width: '100%',
                  height: `${pct}%`,
                  minHeight: 4,
                  borderRadius: '4px 4px 1px 1px',
                  background:
                    h.count > 0
                      ? 'linear-gradient(180deg, #0284C7 0%, #38BDF8 100%)'
                      : '#e2eaf4',
                  opacity: hovered && hovered.hour !== h.hour ? 0.65 : 1,
                }}
              />
              <span className="mono" style={{ fontSize: '0.62rem', color: 'var(--text-muted)' }}>
                {h.hour % 4 === 0 ? String(h.hour).padStart(2, '0') : ''}
              </span>
            </div>
          );
        })}
      </div>
      <div className="mono" style={{ fontSize: '0.73rem', color: hovered ? 'var(--accent-primary)' : 'var(--text-muted)', textAlign: 'right' }}>
        {hovered
          ? `${String(hovered.hour).padStart(2, '0')}:00 UTC — ${hovered.count} event(s)`
          : 'Hover bar to inspect UTC hour'}
      </div>
    </div>
  );
}
