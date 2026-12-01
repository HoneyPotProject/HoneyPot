// ── StarfieldParallax.jsx ─────────────────────────────────
// Single-canvas 3-layer parallax starfield + grid floor (capped DPR & stars, pauses when hidden).

import { useEffect, useRef } from 'react';
import { useEffects } from '../../hooks/useEffects';

const DISTANT_STARS = 120;
const MID_DUST = 42;
const MAX_SHIFT_PX = 12;

export function StarfieldParallax() {
  const canvasRef = useRef(null);
  const { reduceEffects } = useEffects();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceEffects || prefersReduced) {
      return undefined;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const makeStar = (layer) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: layer === 1 ? Math.random() * 1.3 + 0.6 : Math.random() * 1.9 + 1.1,
      speed: layer === 1 ? 0.08 : 0.22,
      color:
        layer === 1
          ? ['#FFFFFF', '#BDD0F4', '#00EEFF'][Math.floor(Math.random() * 3)]
          : ['#00EEFF', '#FFE135', '#FF38B8', '#38FF66'][Math.floor(Math.random() * 4)],
      alpha: layer === 1 ? 0.45 + Math.random() * 0.4 : 0.35 + Math.random() * 0.45,
    });

    const distant = Array.from({ length: DISTANT_STARS }, () => makeStar(1));
    const dust = Array.from({ length: MID_DUST }, () => makeStar(2));

    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;
    let scrollFactor = window.scrollY * 0.04;
    let rafId = 0;
    let hidden = document.hidden;

    const onPointerMove = (e) => {
      targetX = (e.clientX / Math.max(width, 1) - 0.5) * 2;
      targetY = (e.clientY / Math.max(height, 1) - 0.5) * 2;
    };

    const onScroll = () => {
      scrollFactor = Math.min(window.scrollY * 0.04, 48);
    };

    const onVisibility = () => {
      hidden = document.hidden;
      if (!hidden && !rafId) {
        rafId = requestAnimationFrame(draw);
      }
    };

    const drawGridFloor = (ox, oy) => {
      const horizonY = height * 0.72 + oy * 0.5;
      const floorH = height - horizonY;
      if (floorH <= 20) return;

      ctx.save();
      ctx.strokeStyle = 'rgba(0, 238, 255, 0.08)';
      ctx.lineWidth = 1;

      const vanishX = width * 0.5 + ox * 1.2;
      const cols = 14;
      for (let i = -cols; i <= cols; i += 1) {
        ctx.beginPath();
        ctx.moveTo(vanishX + i * 28, horizonY);
        ctx.lineTo(vanishX + i * 165, height + 20);
        ctx.stroke();
      }

      const rows = 7;
      for (let r = 1; r <= rows; r += 1) {
        const t = Math.pow(r / rows, 1.7);
        const y = horizonY + t * floorH;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }
      ctx.restore();
    };

    const draw = () => {
      if (hidden) {
        rafId = 0;
        return;
      }

      curX += (targetX * MAX_SHIFT_PX - curX) * 0.06;
      curY += (targetY * MAX_SHIFT_PX - curY) * 0.06;

      ctx.clearRect(0, 0, width, height);

      // Layer 3: Perspective grid floor
      drawGridFloor(curX, -scrollFactor * 0.35);

      // Layer 1: Distant stars
      for (const s of distant) {
        s.y -= s.speed;
        if (s.y < -4) s.y = height + 4;
        const px = (s.x + curX * 0.35 + width) % width;
        const py = (s.y + curY * 0.35 - scrollFactor * 0.25 + height) % height;
        ctx.globalAlpha = s.alpha;
        ctx.fillStyle = s.color;
        ctx.fillRect(px, py, s.r, s.r);
      }

      // Layer 2: Mid dust
      for (const d of dust) {
        d.y -= d.speed;
        if (d.y < -4) d.y = height + 4;
        const px = (d.x + curX * 0.9 + width) % width;
        const py = (d.y + curY * 0.9 - scrollFactor * 0.6 + height) % height;
        ctx.globalAlpha = d.alpha;
        ctx.fillStyle = d.color;
        ctx.fillRect(px, py, d.r, d.r);
      }

      ctx.globalAlpha = 1;
      rafId = requestAnimationFrame(draw);
    };

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);

    rafId = requestAnimationFrame(draw);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [reduceEffects]);

  if (reduceEffects) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 'var(--z-bg)',
        pointerEvents: 'none',
      }}
    />
  );
}
