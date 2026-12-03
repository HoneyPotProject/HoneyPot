// ── EffectsContext.jsx ────────────────────────────────────
// In-memory only preference for reducing heavy visual effects (blur, tilt, canvas).

import { useEffect, useState } from 'react';
import { EffectsContext } from './effectsContext';

export function EffectsProvider1({ children }) {
  const [reduceEffects, setReduceEffects] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.reduceEffects = reduceEffects ? 'true' : 'false';
  }, [reduceEffects]);

  const toggleReduceEffects = () => setReduceEffects((prev) => !prev);

  return (
    <EffectsContext.Provider value={{ reduceEffects, setReduceEffects, toggleReduceEffects }}>
      {children}
    </EffectsContext.Provider>
  );
}
