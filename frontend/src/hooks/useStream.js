import { useContext } from 'react';
import { StreamContext } from '../context/streamContextValue';

export function useStream() {
  const ctx = useContext(StreamContext);
  if (!ctx) throw new Error('useStream must be used inside StreamProvider');
  return ctx;
}
