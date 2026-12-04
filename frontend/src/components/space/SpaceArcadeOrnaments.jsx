// ── SpaceArcadeOrnaments.jsx ──────────────────────────────
// Fused Space-Shooter + Retro Gaming ornaments & Engine-H3 chunky ink-framed icons.

import styles from './SpaceArcadeOrnaments.module.css';

const TONE_MAP = {
  gold: styles.toneGold,
  cyan: styles.toneCyan,
  pink: styles.tonePink,
  lime: styles.toneLime,
  orange: styles.toneOrange,
  blue: styles.toneBlue,
  silver: styles.toneSilver,
};

const SIZE_MAP = {
  sm: styles.iconBoxSm,
  md: styles.iconBoxMd,
  lg: styles.iconBoxLg,
};

/** Engine-H3 inspired chunky ink-bordered square icon tile */
export function RetroIconBox({ children, tone = 'gold', size = 'md', className = '' }) {
  return (
    <span
      className={[
        styles.iconBox,
        TONE_MAP[tone] || styles.toneGold,
        SIZE_MAP[size] || styles.iconBoxMd,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      aria-hidden="true"
    >
      {children}
    </span>
  );
}

/** Classic 90s space-shooter twinkling pixel star */
export function TwinkleSparkle({ alt = false, size = 18 }) {
  return (
    <span
      className={`${styles.sparkle} ${alt ? styles.sparkleAlt : ''}`}
      aria-hidden="true"
    >
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
        <path
          d="M8 0L9.5 6.5L16 8L9.5 9.5L8 16L6.5 9.5L0 8L6.5 6.5L8 0Z"
          fill={alt ? 'var(--tva-accent)' : 'var(--tva-amber)'}
        />
        <rect x="7" y="7" width="2" height="2" fill="var(--tva-cream)" />
      </svg>
    </span>
  );
}

/** Crisp emblem icon */
export function PixelStarship({ size = 28 }) {
  return (
    <span className={styles.starshipWrap} aria-hidden="true">
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none" shapeRendering="crispEdges">
        {/* Nose & fuselage */}
        <rect x="7" y="1" width="2" height="2" fill="var(--tva-amber)" />
        <rect x="6" y="3" width="4" height="3" fill="var(--tva-cream)" />
        <rect x="7" y="4" width="2" height="2" fill="var(--tva-accent)" />
        <rect x="5" y="6" width="6" height="4" fill="var(--tva-paper)" />
        {/* Wings + trim */}
        <rect x="2" y="8" width="3" height="3" fill="var(--tva-olive)" />
        <rect x="11" y="8" width="3" height="3" fill="var(--tva-olive)" />
        <rect x="1" y="9" width="1" height="3" fill="var(--tva-accent)" />
        <rect x="14" y="9" width="1" height="3" fill="var(--tva-accent)" />
        <rect x="2" y="6" width="1" height="2" fill="var(--tva-amber)" />
        <rect x="13" y="6" width="1" height="2" fill="var(--tva-amber)" />
        {/* Base */}
        <rect x="6" y="10" width="4" height="2" fill="var(--tva-bg)" />
        <rect x="6" y="12" width="1" height="3" fill="var(--tva-accent)" />
        <rect x="9" y="12" width="1" height="3" fill="var(--tva-accent)" />
        <rect x="7" y="12" width="2" height="2" fill="var(--tva-amber)" />
      </svg>
    </span>
  );
}

export function WireframeGlobe({ size = 34 }) {
  return (
    <span className={styles.globeWrap} aria-hidden="true">
      <svg width={size} height={size} viewBox="0 0 36 36" fill="none">
        <defs>
          <linearGradient id="hui-wire" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--tva-amber)" />
            <stop offset="55%" stopColor="var(--tva-paper)" />
            <stop offset="100%" stopColor="var(--tva-accent)" />
          </linearGradient>
        </defs>
        <circle cx="18" cy="18" r="15" stroke="url(#hui-wire)" strokeWidth="1.6" />
        <ellipse cx="18" cy="18" rx="8" ry="15" stroke="url(#hui-wire)" strokeWidth="1.2" />
        <ellipse cx="18" cy="18" rx="15" ry="6" stroke="url(#hui-wire)" strokeWidth="1.2" />
        <line x1="3" y1="18" x2="33" y2="18" stroke="url(#hui-wire)" strokeWidth="1.1" />
        <line x1="18" y1="3" x2="18" y2="33" stroke="url(#hui-wire)" strokeWidth="1.1" />
      </svg>
    </span>
  );
}

export function LaserHorizonRule({ className = '' }) {
  return <hr className={`${styles.laserRule} ${className}`} aria-hidden="true" />;
}

export function PixelLabel({ children, className = '' }) {
  return <span className={`${styles.pixelChip} ${className}`}>{children}</span>;
}

export function SpaceArcadeFooter({ totalEvents }) {
  const scoreDisplay = String(totalEvents ?? 4829).padStart(6, '0');
  return (
    <footer className={styles.footer}>
      <div className={styles.footerRow}>
        <div className={styles.counterWrap}>
          <span>PACKETS TRAPPED //</span>
          <span className={styles.ledDigits}>{scoreDisplay}</span>
        </div>

        <div className={styles.sectorBadges} aria-hidden="true">
          <span className={`${styles.pixelBadge} ${styles.pixelBadgeGold}`}>
            STARBASE 8080
          </span>
          <span className={styles.pixelBadge}>Y2K ARCADE HUD</span>
          <span className={`${styles.pixelBadge} ${styles.pixelBadgePink}`}>
            DEFENSE GRID READY
          </span>
        </div>
      </div>
    </footer>
  );
}
