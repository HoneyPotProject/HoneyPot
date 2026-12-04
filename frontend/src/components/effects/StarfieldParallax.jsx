// ── StarfieldParallax.jsx ─────────────────────────────────
// h-ui-v2 style 3D deep-space starfighter forward warp + perspective vector horizon grid
// rendered via pure HTML5 Canvas 2D (no external 3D libs, capped DPR, pauses when hidden).

import { useEffect, useRef } from 'react';
import { useEffects } from '../../hooks/useEffects';
import { useTheme } from '../../hooks/useTheme';
import { THEME_CANVAS_PALETTES } from '../../config/themeConfig';

const STAR_COUNT = 260;
const FIELD_DEPTH = 900;
const FIELD_SPREAD = 1100;

export function StarfieldParallax() {
  const canvasRef = useRef(null);
  const { reduceEffects } = useEffects();
  const { theme } = useTheme();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || reduceEffects) return undefined;

    const palette = THEME_CANVAS_PALETTES[theme] || THEME_CANVAS_PALETTES.tva;
    const starColors = [
      palette.creamHex,
      palette.amberHex,
      palette.accentHex,
      palette.paperHex,
      palette.oliveHex,
    ];

    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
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

    const makeStar = (initial = false) => ({
      x: (Math.random() - 0.5) * FIELD_SPREAD,
      y: (Math.random() - 0.5) * FIELD_SPREAD,
      z: initial ? 60 + Math.random() * (FIELD_DEPTH - 60) : FIELD_DEPTH,
      pz: FIELD_DEPTH,
      color: starColors[Math.floor(Math.random() * starColors.length)],
    });

    const stars = Array.from({ length: STAR_COUNT }, () => makeStar(true));
    for (const s of stars) s.pz = s.z;

    let pointerX = 0;
    let pointerY = 0;
    let camX = 0;
    let camY = 0;
    let gridOffset = 0;
    let rafId = 0;
    let hidden = document.hidden;
    let lastTime = performance.now();

    const onPointerMove = (e) => {
      pointerX = (e.clientX / Math.max(width, 1) - 0.5) * 2;
      pointerY = (e.clientY / Math.max(height, 1) - 0.5) * 2;
    };

    const onVisibility = () => {
      hidden = document.hidden;
      if (!hidden && !prefersReduced && !rafId) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(draw);
      }
    };

    const drawHorizonGrid = (vanishX, vanishY) => {
      const horizonY = vanishY + height * 0.16;
      const floorBottom = height + 40;
      if (floorBottom <= horizonY + 12) return;

      const floorHeight = floorBottom - horizonY;
      ctx.save();

      // Perspective horizon glow line + circular dial crosshair motif
      ctx.strokeStyle = `rgba(${palette.amberRgb}, 0.18)`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      ctx.lineTo(width, horizonY);
      ctx.stroke();

      // Subtle analog telemetry dial rings behind the vanishing point
      for (const radius of [90, 175, 265]) {
        ctx.strokeStyle = `rgba(${palette.accentRgb}, 0.1)`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(vanishX, vanishY, radius, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Converging longitudinal rays forming the space fabric mesh
      const cols = 16;
      for (let i = -cols; i <= cols; i += 1) {
        const isCenterAxis = i === 0 || i % 4 === 0;
        ctx.strokeStyle = isCenterAxis
          ? `rgba(${palette.amberRgb}, 0.2)`
          : `rgba(${palette.accentRgb}, 0.16)`;
        ctx.lineWidth = isCenterAxis ? 1.15 : 0.85;
        ctx.beginPath();
        ctx.moveTo(vanishX + i * 26, horizonY);
        ctx.lineTo(vanishX + i * 195, floorBottom);
        ctx.stroke();
      }

      // Scrolling horizontal depth grid lines accelerating toward viewer
      const rows = 10;
      for (let r = 0; r < rows; r += 1) {
        const phase = (r + gridOffset) / rows;
        const depthT = Math.pow(phase, 2.15);
        const y = horizonY + depthT * floorHeight;
        const alpha = 0.07 + depthT * 0.18;
        ctx.strokeStyle = r % 2 === 0
          ? `rgba(${palette.amberRgb}, ${alpha.toFixed(3)})`
          : `rgba(${palette.accentRgb}, ${(alpha * 1.1).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      ctx.restore();
    };

    const renderFrame = (dt, animateMotion) => {
      ctx.clearRect(0, 0, width, height);

      if (animateMotion) {
        camX += (pointerX * 32 - camX) * 0.045;
        camY += (pointerY * 20 - camY) * 0.045;
      }

      const cx = width * 0.5 - camX;
      const cy = height * 0.44 - camY;
      const focal = Math.min(width, height) * 0.65;

      // 3D Vector Horizon Grid below (matching h-ui-v2 SpaceWarpCanvas)
      drawHorizonGrid(cx, cy);

      if (animateMotion) {
        gridOffset = (gridOffset + dt * 1.65) % 1;
      }

      // 3D Starfighter forward warp stars
      const warpSpeed = 165 * dt;
      for (const s of stars) {
        if (animateMotion) {
          s.pz = s.z;
          s.z -= warpSpeed;
          if (s.z <= 8) {
            s.x = (Math.random() - 0.5) * FIELD_SPREAD;
            s.y = (Math.random() - 0.5) * FIELD_SPREAD;
            s.z = FIELD_DEPTH;
            s.pz = FIELD_DEPTH;
          }
        }

        const scale = focal / Math.max(s.z, 1);
        const sx = cx + (s.x - camX * 1.5) * scale;
        const sy = cy + (s.y - camY * 1.5) * scale;

        if (sx < -40 || sx > width + 40 || sy < -40 || sy > height + 40) {
          continue;
        }

        const depthFactor = 1 - s.z / FIELD_DEPTH;
        const size = Math.max(0.8, depthFactor * 2.9);
        const alpha = Math.min(0.95, 0.25 + depthFactor * 0.72);

        ctx.globalAlpha = alpha;
        ctx.fillStyle = s.color;

        if (animateMotion && s.pz > s.z) {
          const prevScale = focal / Math.max(s.pz, 1);
          const px = cx + (s.x - camX * 1.5) * prevScale;
          const py = cy + (s.y - camY * 1.5) * prevScale;
          ctx.strokeStyle = s.color;
          ctx.lineWidth = Math.max(0.9, size * 0.72);
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(sx, sy);
          ctx.stroke();
        } else {
          ctx.fillRect(sx - size * 0.5, sy - size * 0.5, size, size);
        }
      }

      ctx.globalAlpha = 1;
    };

    const draw = (now) => {
      if (hidden) {
        rafId = 0;
        return;
      }
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      renderFrame(dt, true);
      rafId = requestAnimationFrame(draw);
    };

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);

    // Render static frame (also covers prefers-reduced-motion: reduce)
    renderFrame(0.016, false);

    if (!prefersReduced) {
      rafId = requestAnimationFrame(draw);
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [reduceEffects, theme]);

  if (reduceEffects) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: -2,
        pointerEvents: 'none',
      }}
    />
  );
}
