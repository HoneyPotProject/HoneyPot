// ── ThreatGlobe3D.jsx ─────────────────────────────────────
// Interactive 3D WebGL Globe powered by Vercel's COBE library.

import { useEffect, useRef } from 'react';
import createGlobe from 'cobe';

const DEFAULT_MARKERS = [
  { location: [37.7749, -122.4194], size: 0.06 }, // SF
  { location: [40.7128, -74.006], size: 0.06 },   // NYC
  { location: [51.5072, -0.1276], size: 0.055 },  // London
  { location: [50.1109, 8.6821], size: 0.055 },   // Frankfurt
  { location: [35.6762, 139.6503], size: 0.06 },  // Tokyo
  { location: [1.3521, 103.8198], size: 0.055 },  // Singapore
  { location: [28.6139, 77.209], size: 0.065 },   // New Delhi
  { location: [-23.5505, -46.6333], size: 0.05 }, // Sao Paulo
];

export function ThreatGlobe3D({ size = 240, activeCount = 0 }) {
  const canvasRef = useRef(null);
  const pointerInteracting = useRef(null);
  const pointerInteractionMovement = useRef(0);
  const phiRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let globe;
    try {
      globe = createGlobe(canvas, {
        devicePixelRatio: Math.min(window.devicePixelRatio || 1, 2),
        width: size * 2,
        height: size * 2,
        phi: 0,
        theta: 0.25,
        dark: 1,
        diffuse: 1.35,
        mapSamples: 14000,
        mapBrightness: 6.5,
        baseColor: [0.06, 0.14, 0.42],
        markerColor: [0.0, 0.93, 1.0],
        glowColor: [0.18, 0.55, 1.0],
        markers: DEFAULT_MARKERS,
        onRender: (state) => {
          if (!pointerInteracting.current && !prefersReduced) {
            phiRef.current += 0.005;
          }
          state.phi = phiRef.current + pointerInteractionMovement.current;
          state.width = size * 2;
          state.height = size * 2;
        },
      });
    } catch {
      return undefined;
    }

    return () => {
      globe?.destroy();
    };
  }, [size]);

  return (
    <div
      style={{
        position: 'relative',
        width: size,
        height: size,
        margin: '0 auto',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <canvas
        ref={canvasRef}
        aria-label="Interactive 3D Global Threat Telemetry Globe — drag to rotate"
        onPointerDown={(e) => {
          pointerInteracting.current = e.clientX - pointerInteractionMovement.current;
          e.currentTarget.style.cursor = 'grabbing';
        }}
        onPointerUp={(e) => {
          pointerInteracting.current = null;
          e.currentTarget.style.cursor = 'grab';
        }}
        onPointerOut={(e) => {
          pointerInteracting.current = null;
          e.currentTarget.style.cursor = 'grab';
        }}
        onPointerMove={(e) => {
          if (pointerInteracting.current !== null) {
            const delta = e.clientX - pointerInteracting.current;
            pointerInteractionMovement.current = delta / 140;
          }
        }}
        style={{
          width: size,
          height: size,
          cursor: 'grab',
          touchAction: 'none',
        }}
      />
      <span
        style={{
          position: 'absolute',
          bottom: 4,
          left: '50%',
          transform: 'translateX(-50%)',
          padding: '2px 8px',
          background: '#000000',
          border: '1.5px solid #00EEFF',
          color: '#FFE135',
          fontFamily: 'var(--font-pixel)',
          fontSize: '0.58rem',
          letterSpacing: '0.06em',
          whiteSpace: 'nowrap',
          pointerEvents: 'none',
        }}
      >
        DRAG 3D GLOBE // {activeCount} HITS
      </span>
    </div>
  );
}
