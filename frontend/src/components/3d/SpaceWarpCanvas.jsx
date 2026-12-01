// ── SpaceWarpCanvas.jsx ───────────────────────────────────
// Three.js 3D deep-space starfighter warp field backdrop.

import { useEffect, useRef } from 'react';
import * as THREE from 'three';

const STAR_COUNT = 750;
const FIELD_DEPTH = 900;
const FIELD_SPREAD = 750;
const PALETTE = [0xffffff, 0x00eeff, 0xffe135, 0xff38b8, 0x38ff66];

export function SpaceWarpCanvas({ paused = false }) {
  const containerRef = useRef(null);
  const pausedRef = useRef(paused);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = window.innerWidth;
    let height = window.innerHeight;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false, powerPreference: 'low-power' });
    } catch {
      return undefined;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(62, width / height, 1, FIELD_DEPTH + 100);
    camera.position.z = 220;

    // 3D Starfield Geometry
    const positions = new Float32Array(STAR_COUNT * 3);
    const colors = new Float32Array(STAR_COUNT * 3);
    const color = new THREE.Color();

    for (let i = 0; i < STAR_COUNT; i += 1) {
      const i3 = i * 3;
      positions[i3] = (Math.random() - 0.5) * FIELD_SPREAD;
      positions[i3 + 1] = (Math.random() - 0.5) * FIELD_SPREAD;
      positions[i3 + 2] = -Math.random() * FIELD_DEPTH + 150;

      color.setHex(PALETTE[i % PALETTE.length]);
      colors[i3] = color.r;
      colors[i3 + 1] = color.g;
      colors[i3 + 2] = color.b;
    }

    const starGeometry = new THREE.BufferGeometry();
    starGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const starMaterial = new THREE.PointsMaterial({
      size: 2.8,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      sizeAttenuation: true,
    });

    const stars = new THREE.Points(starGeometry, starMaterial);
    scene.add(stars);

    // Subtle 3D Vector Horizon Grid below
    const gridHelper = new THREE.GridHelper(1200, 32, 0x00eeff, 0x0b5fff);
    gridHelper.position.y = -170;
    gridHelper.position.z = -240;
    gridHelper.material.opacity = 0.22;
    gridHelper.material.transparent = true;
    scene.add(gridHelper);

    let pointerX = 0;
    let pointerY = 0;
    const onPointerMove = (e) => {
      pointerX = (e.clientX / window.innerWidth - 0.5) * 2;
      pointerY = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const onResize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    };
    window.addEventListener('resize', onResize);

    // Render initial static frame (also covers reduced motion)
    renderer.render(scene, camera);

    let rafId = 0;
    let lastTime = performance.now();

    const animate = (now) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      if (!prefersReduced && !pausedRef.current) {
        const posAttr = starGeometry.getAttribute('position');
        const arr = posAttr.array;
        const speed = 135 * dt;

        for (let i = 0; i < STAR_COUNT; i += 1) {
          const zIdx = i * 3 + 2;
          arr[zIdx] += speed;
          if (arr[zIdx] > 210) {
            arr[zIdx] = -FIELD_DEPTH + 150;
            arr[i * 3] = (Math.random() - 0.5) * FIELD_SPREAD;
            arr[i * 3 + 1] = (Math.random() - 0.5) * FIELD_SPREAD;
          }
        }
        posAttr.needsUpdate = true;

        // Smooth camera parallax
        camera.position.x += (pointerX * 26 - camera.position.x) * 0.04;
        camera.position.y += (-pointerY * 18 - camera.position.y) * 0.04;
        camera.lookAt(0, 0, -180);

        gridHelper.position.z = ((gridHelper.position.z + speed * 0.35 + 240) % 37.5) - 240;
      }

      renderer.render(scene, camera);
    };

    if (!prefersReduced) {
      rafId = requestAnimationFrame(animate);
    }

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      starGeometry.dispose();
      starMaterial.dispose();
      gridHelper.geometry.dispose();
      gridHelper.material.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 0,
        pointerEvents: 'none',
        overflow: 'hidden',
      }}
    />
  );
}
