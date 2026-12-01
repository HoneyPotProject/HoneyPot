// ── TiltCard.jsx ──────────────────────────────────────────
// Pointer-tracked 3D tilt panel (disabled on touch, reduced motion, and Reduce Effects).

import { useRef, useState } from 'react';
import { useEffects } from '../../hooks/useEffects';
import styles from './TiltCard.module.css';

const MAX_TILT_DEG = 6.5;

export function TiltCard({ children, className = '', style, ...props }) {
  const cardRef = useRef(null);
  const { reduceEffects } = useEffects();
  const [hovered, setHovered] = useState(false);

  const canTilt = () => {
    if (reduceEffects) return false;
    if (typeof window === 'undefined') return false;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    if (window.matchMedia('(hover: none)').matches) return false;
    return true;
  };

  const handlePointerMove = (e) => {
    const el = cardRef.current;
    if (!el || !canTilt()) return;

    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;

    const rotY = (px - 0.5) * (MAX_TILT_DEG * 2);
    const rotX = (0.5 - py) * (MAX_TILT_DEG * 2);

    el.style.transform = `rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) translateY(-2px)`;
    el.style.setProperty('--spot-x', `${(px * 100).toFixed(1)}%`);
    el.style.setProperty('--spot-y', `${(py * 100).toFixed(1)}%`);
  };

  const handlePointerEnter = () => {
    if (canTilt()) setHovered(true);
  };

  const handlePointerLeave = () => {
    setHovered(false);
    const el = cardRef.current;
    if (el) {
      el.style.transform = '';
    }
  };

  return (
    <div className={styles.wrap}>
      <div
        ref={cardRef}
        className={[styles.card, hovered ? styles.cardHovered : '', className]
          .filter(Boolean)
          .join(' ')}
        style={style}
        onPointerEnter={handlePointerEnter}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        {...props}
      >
        <div className={styles.specular} aria-hidden="true" />
        <div className={styles.inner}>{children}</div>
      </div>
    </div>
  );
}
