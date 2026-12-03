// ── useEffects.js ─────────────────────────────────────────
import { useContext } from 'react';
import { EffectsContext } from '../context/effectsContext';

export function useEffects() {
  return useContext(EffectsContext);
}
