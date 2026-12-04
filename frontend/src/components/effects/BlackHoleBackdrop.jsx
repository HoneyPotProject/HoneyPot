// ── BlackHoleBackdrop.jsx ──────────────────────────────────
// Single plain-Canvas 2D background combining:
// 1. Upper-right TVA-themed black hole with swirling accretion disk & inward particles
// 2. Left-side 30s looping "Incursion" sequence of two Earths drifting, cracking, and colliding
// Fixed behind all content, pauses when hidden, renders a close-approach still under reduced motion.

import { useEffect, useRef } from 'react';
import { useEffects } from '../../hooks/useEffects';
import { useTheme } from '../../hooks/useTheme';
import { THEME_CANVAS_PALETTES } from '../../config/themeConfig';

const DISK_TILT_ANGLE = -0.3;
const DISK_Y_SQUASH = 0.28;
const INCURSION_CYCLE_SEC = 30;
const REDUCED_MOTION_SNAPSHOT_SEC = 13.4; // Close-approach still with warm proximity cracks

function buildDiskBands(palette) {
  return [
    { rMult: 1.24, width: 7,  alpha: 0.42, color: palette.creamHex,  speed: 0.14,  dash: [52, 24, 28, 18] },
    { rMult: 1.46, width: 12, alpha: 0.5,  color: palette.amberHex,  speed: 0.105, dash: [76, 26, 40, 22] },
    { rMult: 1.74, width: 15, alpha: 0.42, color: palette.accentHex, speed: 0.08,  dash: [90, 32, 54, 26] },
    { rMult: 2.08, width: 11, alpha: 0.28, color: palette.amberHex,  speed: 0.06,  dash: [66, 38, 36, 30] },
    { rMult: 2.44, width: 7,  alpha: 0.18, color: palette.accentHex, speed: 0.045, dash: [48, 44, 26, 36] },
  ];
}

// Deterministic landmass blobs in normalized [-1..1] planet coordinates
const CONTINENTS_PRIMARY = [
  { x: -0.34, y: -0.22, rx: 0.34, ry: 0.24, rot: -0.3 },
  { x: 0.22,  y: -0.1,  rx: 0.28, ry: 0.36, rot: 0.4 },
  { x: -0.12, y: 0.36,  rx: 0.32, ry: 0.18, rot: 0.15 },
  { x: 0.44,  y: 0.32,  rx: 0.16, ry: 0.2,  rot: -0.5 },
];

const CONTINENTS_ALT = [
  { x: -0.26, y: 0.18,  rx: 0.36, ry: 0.22, rot: 0.35 },
  { x: 0.18,  y: -0.28, rx: 0.3,  ry: 0.28, rot: -0.25 },
  { x: -0.05, y: -0.38, rx: 0.24, ry: 0.14, rot: 0.1 },
  { x: 0.38,  y: 0.16,  rx: 0.2,  ry: 0.26, rot: 0.45 },
];

// Deterministic glowing surface crack paths facing the collision point
const CRACK_PATHS = [
  [
    [0.05, -0.55], [0.22, -0.3], [0.14, -0.08], [0.46, 0.1], [0.78, 0.02],
  ],
  [
    [-0.1, 0.48], [0.16, 0.28], [0.42, 0.34], [0.68, 0.18],
  ],
  [
    [0.2, -0.06], [0.5, -0.2], [0.82, -0.16],
  ],
];

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smoothstep = (t) => {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
};

export function BlackHoleBackdrop() {
  const canvasRef = useRef(null);
  const elapsedRef = useRef(0);
  const { reduceEffects } = useEffects();
  const { theme } = useTheme();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const palette = THEME_CANVAS_PALETTES[theme] || THEME_CANVAS_PALETTES.tva;
    const diskBands = buildDiskBands(palette);
    const particleColors = [palette.creamHex, palette.amberHex, palette.accentHex];

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let prefersReduced = motionQuery.matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let isMobile = width < 768;

    const getBlackHoleGeometry = () => {
      const baseDim = Math.min(width, height);
      const horizonR = isMobile
        ? Math.max(30, Math.min(48, baseDim * 0.088))
        : Math.max(46, Math.min(86, baseDim * 0.11));
      const cx = isMobile ? width * 0.76 : width * 0.79;
      const cy = isMobile ? height * 0.21 : height * 0.25;
      return { cx, cy, horizonR };
    };

    const getPlanetRadius = () => {
      const baseDim = Math.min(width, height);
      return isMobile
        ? Math.max(18, Math.min(28, baseDim * 0.058))
        : Math.max(32, Math.min(54, baseDim * 0.07));
    };

    const buildFragments = (mobileView) => {
      const count = mobileView ? 16 : 34;
      const list = [];
      for (let i = 0; i < count; i += 1) {
        const isAlt = i % 2 === 1;
        const angle = (i / count) * Math.PI * 2 + (i * 0.618) % 0.5;
        const speedMult = 0.45 + ((i * 37) % 100) / 100;
        const sizeMult = 0.08 + ((i * 23) % 60) / 420;
        const spin = ((i % 2 === 0 ? 1 : -1) * (0.25 + ((i * 19) % 50) / 100));
        const fragPalette = isAlt
          ? [palette.altRedHex, palette.accentHex, palette.amberHex]
          : palette.primaryFragments;
        list.push({
          angle,
          speedMult,
          sizeMult,
          spin,
          color: fragPalette[i % fragPalette.length],
          glow: i % 3 === 0,
        });
      }
      return list;
    };

    let fragments = buildFragments(isMobile);

    const spawnParticle = (horizonR, randomProgress = false) => {
      const minR = horizonR * 1.15;
      const maxR = horizonR * 3.7;
      const radius = randomProgress
        ? minR + Math.random() * (maxR - minR)
        : horizonR * (2.65 + Math.random() * 1.05);
      return {
        angle: Math.random() * Math.PI * 2,
        radius,
        minR,
        maxR,
        angularSpeed: 0.07 + Math.random() * 0.09,
        infallSpeed: (isMobile ? 2.4 : 3.4) + Math.random() * 3.2,
        size: (isMobile ? 0.95 : 1.2) + Math.random() * 1.2,
        alpha: 0.18 + Math.random() * 0.36,
        color: particleColors[Math.floor(Math.random() * particleColors.length)],
      };
    };

    let particles = [];
    const syncParticles = (horizonR) => {
      const targetCount = isMobile ? 16 : 36;
      if (particles.length === 0) {
        particles = Array.from({ length: targetCount }, () => spawnParticle(horizonR, true));
      } else if (particles.length > targetCount) {
        particles = particles.slice(0, targetCount);
      } else {
        while (particles.length < targetCount) {
          particles.push(spawnParticle(horizonR, true));
        }
      }
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const nextMobile = width < 768;
      if (nextMobile !== isMobile) {
        isMobile = nextMobile;
        fragments = buildFragments(isMobile);
      }
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      syncParticles(getBlackHoleGeometry().horizonR);
    };

    resize();

    let elapsed = elapsedRef.current;
    let rafId = 0;
    let lastTime = performance.now();

    // ── Black Hole Drawing Helpers ─────────────────────────
    const drawDiskHalf = (cx, cy, horizonR, phaseTime, isFrontHalf) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(DISK_TILT_ANGLE);
      ctx.scale(1, DISK_Y_SQUASH);

      const startAng = isFrontHalf ? 0 : Math.PI;
      const endAng = isFrontHalf ? Math.PI : Math.PI * 2;

      const sheetRadius = horizonR * 2.95;
      const diskGrad = ctx.createRadialGradient(0, 0, horizonR * 1.04, 0, 0, sheetRadius);
      diskGrad.addColorStop(0, `rgba(${palette.creamRgb}, 0.34)`);
      diskGrad.addColorStop(0.24, `rgba(${palette.amberRgb}, 0.28)`);
      diskGrad.addColorStop(0.56, `rgba(${palette.accentRgb}, 0.16)`);
      diskGrad.addColorStop(1, `rgba(${palette.bgRgb}, 0)`);

      ctx.fillStyle = diskGrad;
      ctx.beginPath();
      ctx.arc(0, 0, sheetRadius, startAng, endAng);
      ctx.arc(0, 0, horizonR * 1.02, endAng, startAng, true);
      ctx.closePath();
      ctx.fill();

      for (const band of diskBands) {
        const r = horizonR * band.rMult;
        const rotOffset = phaseTime * band.speed;
        ctx.save();
        ctx.globalAlpha = isFrontHalf ? band.alpha : band.alpha * 0.72;
        ctx.strokeStyle = band.color;
        ctx.lineWidth = band.width;
        ctx.lineCap = 'round';
        ctx.setLineDash(band.dash);
        ctx.lineDashOffset = -rotOffset * r;
        ctx.beginPath();
        ctx.arc(0, 0, r, startAng - 0.08, endAng + 0.08);
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.globalAlpha = isFrontHalf ? 0.16 : 0.1;
      ctx.strokeStyle = palette.creamHex;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 14]);
      ctx.lineDashOffset = -phaseTime * 14;
      ctx.beginPath();
      ctx.arc(0, 0, horizonR * 2.68, startAng, endAng);
      ctx.stroke();
      ctx.restore();

      ctx.restore();
    };

    const drawParticles = (cx, cy, horizonR, dt, animateMotion) => {
      const cosT = Math.cos(DISK_TILT_ANGLE);
      const sinT = Math.sin(DISK_TILT_ANGLE);

      for (const p of particles) {
        if (animateMotion) {
          const speedBoost = horizonR / Math.max(p.radius, horizonR);
          p.angle += p.angularSpeed * (0.7 + speedBoost * 0.9) * dt;
          p.radius -= p.infallSpeed * (0.75 + speedBoost * 0.65) * dt;

          if (p.radius <= p.minR) {
            const fresh = spawnParticle(horizonR, false);
            p.angle = fresh.angle;
            p.radius = fresh.radius;
            p.minR = fresh.minR;
            p.maxR = fresh.maxR;
            p.angularSpeed = fresh.angularSpeed;
            p.infallSpeed = fresh.infallSpeed;
          }
        }

        const norm = (p.radius - p.minR) / Math.max(p.maxR - p.minR, 1);
        const edgeFade = Math.min(1, norm * 4) * Math.min(1, (1 - norm) * 2.5 + 0.35);
        const alpha = p.alpha * edgeFade;
        if (alpha <= 0.01) continue;

        const lx = Math.cos(p.angle) * p.radius;
        const ly = Math.sin(p.angle) * p.radius * DISK_Y_SQUASH;
        const px = cx + lx * cosT - ly * sinT;
        const py = cy + lx * sinT + ly * cosT;

        const dx = px - cx;
        const dy = py - cy;
        const distSq = dx * dx + dy * dy;
        const isBehind = Math.sin(p.angle) < 0 && distSq < horizonR * horizonR;
        if (isBehind) continue;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(px, py, p.size, 0, Math.PI * 2);
        ctx.fill();

        const prevAngle = p.angle - 0.08;
        const plx = Math.cos(prevAngle) * (p.radius + 1.5);
        const ply = Math.sin(prevAngle) * (p.radius + 1.5) * DISK_Y_SQUASH;
        const ppx = cx + plx * cosT - ply * sinT;
        const ppy = cy + plx * sinT + ply * cosT;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size * 0.9;
        ctx.beginPath();
        ctx.moveTo(ppx, ppy);
        ctx.lineTo(px, py);
        ctx.stroke();
        ctx.restore();
      }
    };

    const drawBlackHole = (dt, animateMotion) => {
      const { cx, cy, horizonR } = getBlackHoleGeometry();

      const outerR = horizonR * 4.5;
      const outerGlow = ctx.createRadialGradient(cx, cy, horizonR * 0.85, cx, cy, outerR);
      outerGlow.addColorStop(0, `rgba(${palette.amberRgb}, 0.24)`);
      outerGlow.addColorStop(0.28, `rgba(${palette.accentRgb}, 0.14)`);
      outerGlow.addColorStop(0.6, `rgba(${palette.oliveRgb}, 0.04)`);
      outerGlow.addColorStop(1, `rgba(${palette.bgRgb}, 0)`);
      ctx.fillStyle = outerGlow;
      ctx.beginPath();
      ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
      ctx.fill();

      const lensGrad = ctx.createRadialGradient(
        cx,
        cy - horizonR * 0.1,
        horizonR * 0.92,
        cx,
        cy,
        horizonR * 1.55
      );
      lensGrad.addColorStop(0, `rgba(${palette.creamRgb}, 0.28)`);
      lensGrad.addColorStop(0.35, `rgba(${palette.amberRgb}, 0.16)`);
      lensGrad.addColorStop(0.72, `rgba(${palette.accentRgb}, 0.06)`);
      lensGrad.addColorStop(1, `rgba(${palette.bgRgb}, 0)`);
      ctx.fillStyle = lensGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, horizonR * 1.55, 0, Math.PI * 2);
      ctx.fill();

      drawDiskHalf(cx, cy, horizonR, elapsed, false);

      ctx.save();
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(cx, cy, horizonR, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(${palette.amberRgb}, 0.55)`;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(cx, cy, horizonR + 1, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = palette.creamHex;
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      ctx.arc(cx, cy, horizonR + 0.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      drawDiskHalf(cx, cy, horizonR, elapsed, true);
      drawParticles(cx, cy, horizonR, dt, animateMotion);
    };

    // ── Incursion Earths Drawing Helpers ───────────────────
    const drawEarthBody = (
      x,
      y,
      r,
      { isAltUniverse, crackLevel, driftOffset, facingAngle, alpha }
    ) => {
      if (alpha <= 0.01 || r <= 2) return;

      ctx.save();
      ctx.globalAlpha = alpha;

      // Soft outer atmospheric halo
      const haloR = r * 1.42;
      const halo = ctx.createRadialGradient(x, y, r * 0.85, x, y, haloR);
      if (isAltUniverse) {
        halo.addColorStop(0, `rgba(${palette.accentRgb}, 0.36)`);
        halo.addColorStop(0.6, `rgba(${palette.altRedRgb}, 0.14)`);
      } else {
        halo.addColorStop(0, `rgba(${palette.amberRgb}, 0.28)`);
        halo.addColorStop(0.6, `rgba(${palette.oliveRgb}, 0.1)`);
      }
      halo.addColorStop(1, `rgba(${palette.bgRgb}, 0)`);
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(x, y, haloR, 0, Math.PI * 2);
      ctx.fill();

      // Clip inside circular sphere
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.clip();

      // Base ocean sphere gradient (theme-matched; distinct alternate Earth tint)
      const oceanGrad = ctx.createRadialGradient(
        x - r * 0.28,
        y - r * 0.28,
        r * 0.12,
        x,
        y,
        r * 1.05
      );
      if (isAltUniverse) {
        oceanGrad.addColorStop(0, palette.altOcean[0]);
        oceanGrad.addColorStop(0.65, palette.altOcean[1]);
        oceanGrad.addColorStop(1, palette.altOcean[2]);
      } else {
        oceanGrad.addColorStop(0, palette.primaryOcean[0]);
        oceanGrad.addColorStop(0.65, palette.primaryOcean[1]);
        oceanGrad.addColorStop(1, palette.primaryOcean[2]);
      }
      ctx.fillStyle = oceanGrad;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);

      // Slowly drifting procedural continents
      const continents = isAltUniverse ? CONTINENTS_ALT : CONTINENTS_PRIMARY;
      ctx.fillStyle = isAltUniverse ? palette.accentHex : palette.oliveHex;
      for (const c of continents) {
        const cxOffset = ((c.x + driftOffset + 1.4) % 2.2) - 1.1;
        ctx.save();
        ctx.translate(x + cxOffset * r, y + c.y * r);
        ctx.rotate(c.rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, c.rx * r, c.ry * r, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Soft cream atmospheric cloud wisps
      ctx.fillStyle = isAltUniverse ? `rgba(${palette.amberRgb}, 0.2)` : `rgba(${palette.creamRgb}, 0.24)`;
      for (let i = -1; i <= 1; i += 1) {
        ctx.save();
        ctx.translate(x + ((i * 0.35 + driftOffset * 1.3) % 1.2 - 0.3) * r, y + i * 0.34 * r);
        ctx.rotate(-0.2);
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.52, r * 0.08, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Glowing orange surface cracks oriented toward the colliding partner
      if (crackLevel > 0.01) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(facingAngle);
        for (const path of CRACK_PATHS) {
          ctx.beginPath();
          path.forEach(([px, py], idx) => {
            if (idx === 0) ctx.moveTo(px * r, py * r);
            else ctx.lineTo(px * r, py * r);
          });
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.strokeStyle = palette.accentHex;
          ctx.globalAlpha = alpha * crackLevel * 0.85;
          ctx.lineWidth = Math.max(2.2, r * 0.085);
          ctx.stroke();

          ctx.strokeStyle = palette.amberHex;
          ctx.globalAlpha = alpha * crackLevel;
          ctx.lineWidth = Math.max(1.2, r * 0.045);
          ctx.stroke();

          ctx.strokeStyle = palette.creamHex;
          ctx.globalAlpha = alpha * crackLevel * 0.7;
          ctx.lineWidth = Math.max(0.6, r * 0.02);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Spherical night-side vignette shadow
      const limbShadow = ctx.createRadialGradient(
        x - r * 0.32,
        y - r * 0.32,
        r * 0.2,
        x,
        y,
        r
      );
      limbShadow.addColorStop(0, 'rgba(0, 0, 0, 0)');
      limbShadow.addColorStop(0.75, 'rgba(18, 10, 6, 0.25)');
      limbShadow.addColorStop(1, 'rgba(15, 8, 5, 0.72)');
      ctx.fillStyle = limbShadow;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);

      ctx.restore(); // end sphere clip

      // Subtle rim stroke
      ctx.strokeStyle = isAltUniverse ? `rgba(${palette.amberRgb}, 0.52)` : `rgba(${palette.creamRgb}, 0.42)`;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.restore();
    };

    const drawInterPlanetCracks = (ax, ay, bx, by, r, intensity, baseAlpha) => {
      if (intensity <= 0.01) return;
      const mx = (ax + bx) * 0.5;
      const my = (ay + by) * 0.5;
      const dx = bx - ax;
      const dy = by - ay;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;

      ctx.save();
      ctx.lineCap = 'round';
      for (let i = -1; i <= 1; i += 1) {
        const spread = r * 0.26 * i;
        ctx.beginPath();
        ctx.moveTo(ax + (dx / len) * (r * 0.72), ay + (dy / len) * (r * 0.72));
        ctx.quadraticCurveTo(
          mx + nx * spread,
          my + ny * spread,
          bx - (dx / len) * (r * 0.72),
          by - (dy / len) * (r * 0.72)
        );
        ctx.strokeStyle = palette.accentHex;
        ctx.globalAlpha = baseAlpha * intensity * 0.72;
        ctx.lineWidth = 2.6;
        ctx.stroke();

        ctx.strokeStyle = palette.creamHex;
        ctx.globalAlpha = baseAlpha * intensity * 0.65;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.restore();
    };

    const drawIncursion = (cycleSec) => {
      const t = cycleSec % INCURSION_CYCLE_SEC;
      // Quiet pause before loop restart (26.6s -> 30.0s)
      if (t >= 26.6) return;

      const r = getPlanetRadius();
      // Keep Incursion cleanly on the left side, clear of upper-right black hole
      const meetX = isMobile ? width * 0.24 : width * 0.25;
      const meetY = isMobile ? height * 0.64 : height * 0.56;

      const startLowerX = isMobile ? -r * 0.4 : width * 0.06;
      const startLowerY = isMobile ? height * 0.88 : height * 0.86;
      const startUpperX = isMobile ? width * 0.08 : width * 0.1;
      const startUpperY = isMobile ? height * 0.34 : height * 0.18;

      // Phase 0: soft fade-in (0..1.8s), base ~50% opacity for foreground text readability
      const baseOpacity = 0.5 * smoothstep(t / 1.8);

      // Phase 1: slow drift toward contact (0..16.0s)
      const driftProgress = smoothstep(t / 16.0);

      // Separate final contact offsets so planet edges kiss right at t = 16.0s
      const dirX = startUpperX - startLowerX;
      const dirY = startUpperY - startLowerY;
      const dirLen = Math.hypot(dirX, dirY) || 1;
      const ux = dirX / dirLen;
      const uy = dirY / dirLen;

      const endLowerX = meetX - ux * (r * 0.92);
      const endLowerY = meetY - uy * (r * 0.92);
      const endUpperX = meetX + ux * (r * 0.92);
      const endUpperY = meetY + uy * (r * 0.92);

      const lowerX = startLowerX + (endLowerX - startLowerX) * driftProgress;
      const lowerY = startLowerY + (endLowerY - startLowerY) * driftProgress;
      const upperX = startUpperX + (endUpperX - startUpperX) * driftProgress;
      const upperY = startUpperY + (endUpperY - startUpperY) * driftProgress;

      // Phase 2: glowing orange cracks ramp smoothly from 9.2s -> 15.8s
      const crackLevel = smoothstep((t - 9.2) / 5.4);
      const tetherIntensity = smoothstep((t - 10.8) / 4.2) * (1 - smoothstep((t - 16.2) / 0.8));

      // Planet bodies fade smoothly between 16.3s -> 18.2s as they shatter into fragments
      const bodyFadeOut = 1 - smoothstep((t - 16.3) / 1.9);
      const planetAlpha = baseOpacity * bodyFadeOut;

      if (planetAlpha > 0.01) {
        const lowerAngle = Math.atan2(upperY - lowerY, upperX - lowerX);
        const upperAngle = lowerAngle + Math.PI;

        drawInterPlanetCracks(lowerX, lowerY, upperX, upperY, r, tetherIntensity, baseOpacity);

        drawEarthBody(lowerX, lowerY, r, {
          isAltUniverse: false,
          crackLevel,
          driftOffset: t * 0.018,
          facingAngle: lowerAngle,
          alpha: planetAlpha,
        });

        drawEarthBody(upperX, upperY, r * 0.94, {
          isAltUniverse: true,
          crackLevel,
          driftOffset: -t * 0.015 + 0.4,
          facingAngle: upperAngle,
          alpha: planetAlpha,
        });
      }

      // Phase 3: soft, gradual collision amber flash + expanding shockwave ring (15.4s -> 20.5s)
      if (t >= 15.4 && t <= 21.0) {
        const flashPhase = (t - 15.4) / 3.4;
        if (flashPhase <= 1) {
          // Smooth bell curve: gradual swell then slow decay (no abrupt strobe)
          const bell = Math.sin(flashPhase * Math.PI);
          const smoothFlash = bell * bell * 0.42;
          const flashR = r * (1.8 + flashPhase * 2.6);
          const flashGrad = ctx.createRadialGradient(meetX, meetY, 0, meetX, meetY, flashR);
          flashGrad.addColorStop(0, `rgba(${palette.creamRgb}, ${(smoothFlash * 0.95).toFixed(3)})`);
          flashGrad.addColorStop(0.32, `rgba(${palette.amberRgb}, ${(smoothFlash * 0.75).toFixed(3)})`);
          flashGrad.addColorStop(0.68, `rgba(${palette.accentRgb}, ${(smoothFlash * 0.35).toFixed(3)})`);
          flashGrad.addColorStop(1, `rgba(${palette.bgRgb}, 0)`);
          ctx.fillStyle = flashGrad;
          ctx.beginPath();
          ctx.arc(meetX, meetY, flashR, 0, Math.PI * 2);
          ctx.fill();
        }

        const ringPhase = clamp01((t - 15.8) / 4.6);
        if (ringPhase > 0 && ringPhase < 1) {
          const easedRing = 1 - Math.pow(1 - ringPhase, 2.2);
          const ringR = r * 0.4 + easedRing * r * 4.4;
          const ringAlpha = 0.48 * Math.sin(ringPhase * Math.PI) * (1 - ringPhase * 0.45);
          ctx.save();
          ctx.globalAlpha = ringAlpha;
          ctx.strokeStyle = palette.amberHex;
          ctx.lineWidth = Math.max(1.2, 4.2 * (1 - ringPhase));
          ctx.beginPath();
          ctx.arc(meetX, meetY, ringR, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = palette.creamHex;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(meetX, meetY, Math.max(2, ringR - 3), 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Phase 4: fragments drift outward and fade cleanly (16.1s -> 26.5s)
      if (t >= 16.1 && t <= 26.5) {
        const fragPhase = clamp01((t - 16.1) / 10.4);
        const enterFade = smoothstep(fragPhase / 0.14);
        const exitFade = 1 - smoothstep((fragPhase - 0.38) / 0.62);
        const fragAlpha = 0.5 * enterFade * exitFade;

        if (fragAlpha > 0.01) {
          const maxSpread = r * 3.8;
          for (const f of fragments) {
            const travel = (0.14 + 0.86 * (1 - Math.pow(1 - fragPhase, 1.5))) * maxSpread * f.speedMult;
            const fx = meetX + Math.cos(f.angle) * travel;
            const fy = meetY + Math.sin(f.angle) * travel;
            const fSize = r * f.sizeMult;

            ctx.save();
            ctx.translate(fx, fy);
            ctx.rotate(f.angle + fragPhase * 2.2 * f.spin);
            ctx.globalAlpha = fragAlpha;
            ctx.fillStyle = f.color;
            ctx.beginPath();
            ctx.moveTo(-fSize, -fSize * 0.55);
            ctx.lineTo(fSize * 0.7, -fSize * 0.8);
            ctx.lineTo(fSize, fSize * 0.45);
            ctx.lineTo(-fSize * 0.45, fSize * 0.85);
            ctx.closePath();
            ctx.fill();

            if (f.glow) {
              ctx.strokeStyle = palette.amberHex;
              ctx.lineWidth = 1;
              ctx.stroke();
            }
            ctx.restore();
          }
        }
      }
    };

    const renderFrame = (dt, animateMotion) => {
      ctx.clearRect(0, 0, width, height);

      if (animateMotion) {
        elapsed += dt;
        elapsedRef.current = elapsed;
      }

      const useReducedStill = prefersReduced || reduceEffects;
      const incursionTime = useReducedStill ? REDUCED_MOTION_SNAPSHOT_SEC : elapsed;
      drawIncursion(incursionTime);
      drawBlackHole(dt, animateMotion);
    };

    const stopLoop = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const tick = (now) => {
      if (document.hidden || prefersReduced || reduceEffects) {
        rafId = 0;
        return;
      }
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      renderFrame(dt, true);
      rafId = requestAnimationFrame(tick);
    };

    const startLoopIfAllowed = () => {
      if (!document.hidden && !prefersReduced && !reduceEffects && !rafId) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    const onVisibility = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        startLoopIfAllowed();
      }
    };

    const onResize = () => {
      resize();
      renderFrame(0, false);
    };

    const onMotionChange = (e) => {
      prefersReduced = e.matches;
      if (prefersReduced) {
        stopLoop();
        renderFrame(0, false);
      } else {
        startLoopIfAllowed();
      }
    };

    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVisibility);
    if (typeof motionQuery.addEventListener === 'function') {
      motionQuery.addEventListener('change', onMotionChange);
    }

    // Draw initial frame (also serves as the permanent still close-approach image under reduced motion)
    renderFrame(0, false);
    startLoopIfAllowed();

    return () => {
      stopLoop();
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      if (typeof motionQuery.removeEventListener === 'function') {
        motionQuery.removeEventListener('change', onMotionChange);
      }
    };
  }, [reduceEffects, theme]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: -1,
        pointerEvents: 'none',
      }}
    />
  );
}
