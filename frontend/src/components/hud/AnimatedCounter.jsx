// ── AnimatedCounter.jsx ───────────────────────────────────
// Spring-animated numeric counter using Motion useMotionValue + useSpring.

import { useEffect } from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'motion/react';

export function AnimatedCounter({ value = 0 }) {
  const numeric = Number(value) || 0;
  const mv = useMotionValue(numeric);
  const spring = useSpring(mv, { stiffness: 120, damping: 20, mass: 0.8 });
  const rounded = useTransform(spring, (v) => Math.round(v));

  useEffect(() => {
    mv.set(numeric);
  }, [mv, numeric]);

  return <motion.span>{rounded}</motion.span>;
}
