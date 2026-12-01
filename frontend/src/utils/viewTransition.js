// ── viewTransition.js ─────────────────────────────────────
// Native View Transitions API helper with graceful fallback.

export function navigateWithTransition(navigate, to, options) {
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const reduceEffects =
    typeof document !== 'undefined' &&
    document.documentElement.dataset.reduceEffects === 'true';

  if (
    typeof document === 'undefined' ||
    typeof document.startViewTransition !== 'function' ||
    prefersReduced ||
    reduceEffects
  ) {
    navigate(to, options);
    return;
  }

  document.startViewTransition(() => {
    navigate(to, options);
  });
}
