import { createContext } from 'react';

export const EffectsContext = createContext({
  reduceEffects: false,
  setReduceEffects: () => {},
  toggleReduceEffects: () => {},
});
