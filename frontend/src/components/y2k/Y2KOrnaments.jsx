// ── Y2KOrnaments.jsx ──────────────────────────────────────
// Sparingly used Y2K synthetic digital garnishes: rendered orbs, wireframe globe, lens-flare rule.

import styles from './Y2KOrnaments.module.css';

export function GelOrb({ size = 28, chrome = false, className = '' }) {
  return (
    <span
      className={`${styles.orb} ${chrome ? styles.orbChrome : ''} ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    />
  );
}

export function WireframeGlobe({ size = 34 }) {
  return (
    <span className={`${styles.globeWrap} ${styles.globeSpin}`} aria-hidden="true">
      <svg width={size} height={size} viewBox="0 0 36 36" fill="none">
        <defs>
          <linearGradient id="y2k-wire" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#00EEFF" />
            <stop offset="55%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#EE33FF" />
          </linearGradient>
        </defs>
        <circle cx="18" cy="18" r="15" stroke="url(#y2k-wire)" strokeWidth="1.4" />
        <ellipse cx="18" cy="18" rx="8" ry="15" stroke="url(#y2k-wire)" strokeWidth="1.1" />
        <ellipse cx="18" cy="18" rx="15" ry="6" stroke="url(#y2k-wire)" strokeWidth="1.1" />
        <line x1="3" y1="18" x2="33" y2="18" stroke="url(#y2k-wire)" strokeWidth="1" />
        <line x1="18" y1="3" x2="18" y2="33" stroke="url(#y2k-wire)" strokeWidth="1" />
      </svg>
    </span>
  );
}

export function LensFlareDivider({ className = '' }) {
  return (
    <div className={`${styles.flareRule} ${className}`} aria-hidden="true">
      <span className={styles.flareCore} />
    </div>
  );
}

export function PixelLabel({ children, className = '' }) {
  return <span className={`${styles.pixelChip} ${className}`}>{children}</span>;
}
