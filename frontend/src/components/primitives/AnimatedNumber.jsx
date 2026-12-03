// ── AnimatedNumber.jsx ────────────────────────────────────
// Pure requestAnimationFrame count-up when numeric value changes.

import { useEffect, useRef, useState } from 'react';
import { useEffects } from '../../hooks/useEffects';

export function AnimatedNumber({ value = 0, duration = 450 }) {
  const target = Number(value) || 0;
  const [display, setDisplay] = useState(target);
  const currentRef = useRef(target);
  const { reduceEffects } = useEffects();

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const startVal = currentRef.current;
    if (startVal === target) return undefined;

    if (reduceEffects || prefersReduced) {
      currentRef.current = target;
      const id = requestAnimationFrame(() => setDisplay(target));
      return () => cancelAnimationFrame(id);
    }

    let rafId = 0;
    const startTime = performance.now();

    const tick = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      // Ease-out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = Math.round(startVal + (target - startVal) * eased);
      currentRef.current = next;
      setDisplay(next);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, duration, reduceEffects]);

  return <span>{display.toLocaleString()}</span>;
}
