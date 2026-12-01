// ── ScrollProgressBar.jsx ─────────────────────────────────
// Top arcade laser scroll progress indicator driven by Motion useScroll + useSpring.

import { motion, useScroll, useSpring } from 'motion/react';

export function ScrollProgressBar() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 240,
    damping: 30,
    restDelta: 0.001,
  });

  return (
    <motion.div
      aria-hidden="true"
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        height: '4px',
        zIndex: 110,
        transformOrigin: '0% 50%',
        scaleX,
        background: 'linear-gradient(90deg, #00EEFF, #FFE135, #FF38B8)',
        boxShadow: '0 0 10px rgba(0, 238, 255, 0.7)',
        pointerEvents: 'none',
      }}
    />
  );
}
