// ── viewTransition.js ─────────────────────────────────────
// Direction-aware native View Transitions API helper with CSS fallback.

import { getRouteDepth } from '../config/routeConfig';

export function resolveNavDirection(fromPath, toPath) {
  const fromDepth = getRouteDepth(fromPath);
  const toDepth = getRouteDepth(toPath);
  if (toDepth > fromDepth) return 'forward';
  if (toDepth < fromDepth) return 'back';
  return 'sibling';
}

export function navigateWithTransition(navigate, to, options = {}) {
  const { direction, currentPath, ...routerOptions } = options;

  const resolvedDirection =
    direction ||
    resolveNavDirection(
      currentPath || (typeof window !== 'undefined' ? window.location.pathname : '/'),
      typeof to === 'string' ? to : to?.pathname || '/'
    );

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
    navigate(to, routerOptions);
    return;
  }

  document.documentElement.dataset.navDirection = resolvedDirection;
  const transition = document.startViewTransition(() => {
    navigate(to, routerOptions);
  });

  transition.finished.finally(() => {
    delete document.documentElement.dataset.navDirection;
  });
}
