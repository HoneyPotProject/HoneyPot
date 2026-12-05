import { useEffect, useRef, useState } from 'react';

export function AnimatedNumber({ value }) {
  const numeric = typeof value === 'number' && !Number.isNaN(value);
  const [display, setDisplay] = useState(numeric ? value : 0);
  const prevRef = useRef(numeric ? value : 0);

  useEffect(() => {
    if (!numeric) return undefined;
    const from = prevRef.current;
    const to = value;
    if (from === to) return undefined;

    const start = performance.now();
    const duration = 520;
    let rafId = 0;

    function tick(now) {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - t) ** 3;
      setDisplay(Math.round(from + (to - from) * eased));
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        prevRef.current = to;
      }
    }

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [value, numeric]);

  if (!numeric) return <>{value ?? 0}</>;
  return <>{display}</>;
}
