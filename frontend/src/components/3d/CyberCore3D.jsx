// ── CyberCore3D.jsx ───────────────────────────────────────
// Interactive Three.js 3D rotating defense core + dual laser orbital rings.

import { useEffect, useRef } from 'react';
import * as THREE from 'three';

export function CyberCore3D({ size = 112 }) {
  const hostRef = useRef(null);
  const hoveredRef = useRef(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    } catch {
      return undefined;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(size, size);
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
    camera.position.z = 4.2;

    // Inner glowing octahedron core
    const innerGeo = new THREE.OctahedronGeometry(0.82, 0);
    const innerMat = new THREE.MeshBasicMaterial({
      color: 0x0b5fff,
      wireframe: true,
    });
    const innerMesh = new THREE.Mesh(innerGeo, innerMat);
    scene.add(innerMesh);

    // Outer icosahedron shield
    const outerGeo = new THREE.IcosahedronGeometry(1.22, 0);
    const outerMat = new THREE.MeshBasicMaterial({
      color: 0x00eeff,
      wireframe: true,
    });
    const outerMesh = new THREE.Mesh(outerGeo, outerMat);
    scene.add(outerMesh);

    // Orbital ring 1 (Arcade Gold)
    const ring1Geo = new THREE.TorusGeometry(1.55, 0.035, 8, 42);
    const ring1Mat = new THREE.MeshBasicMaterial({ color: 0xffe135 });
    const ring1 = new THREE.Mesh(ring1Geo, ring1Mat);
    ring1.rotation.x = Math.PI / 3;
    scene.add(ring1);

    // Orbital ring 2 (Plasma Pink)
    const ring2Geo = new THREE.TorusGeometry(1.4, 0.03, 8, 42);
    const ring2Mat = new THREE.MeshBasicMaterial({ color: 0xff38b8 });
    const ring2 = new THREE.Mesh(ring2Geo, ring2Mat);
    ring2.rotation.y = Math.PI / 3;
    scene.add(ring2);

    renderer.render(scene, camera);

    let rafId = 0;
    let last = performance.now();

    const animate = (now) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;

      const mult = hoveredRef.current ? 2.6 : 1;
      innerMesh.rotation.y -= 1.2 * dt * mult;
      innerMesh.rotation.x += 0.6 * dt * mult;
      outerMesh.rotation.y += 0.7 * dt * mult;
      outerMesh.rotation.z -= 0.4 * dt * mult;
      ring1.rotation.z += 1.4 * dt * mult;
      ring2.rotation.x -= 1.1 * dt * mult;

      renderer.render(scene, camera);
    };

    if (!prefersReduced) {
      rafId = requestAnimationFrame(animate);
    }

    return () => {
      cancelAnimationFrame(rafId);
      innerGeo.dispose();
      innerMat.dispose();
      outerGeo.dispose();
      outerMat.dispose();
      ring1Geo.dispose();
      ring1Mat.dispose();
      ring2Geo.dispose();
      ring2Mat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, [size]);

  return (
    <div
      ref={hostRef}
      onMouseEnter={() => {
        hoveredRef.current = true;
      }}
      onMouseLeave={() => {
        hoveredRef.current = false;
      }}
      title="Interactive 3D Defense Shield Core"
      aria-hidden="true"
      style={{
        width: size,
        height: size,
        flexShrink: 0,
        background: 'radial-gradient(circle, rgba(0, 238, 255, 0.16) 0%, rgba(4, 9, 30, 0.9) 72%)',
        border: '2px solid #00EEFF',
        borderRadius: '2px',
        boxShadow: '3px 3px 0 #FF38B8',
        cursor: 'pointer',
      }}
    />
  );
}
