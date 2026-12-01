// ── routeConfig.js ────────────────────────────────────────
// Central route & breadcrumb configuration.

import {
  BarChart3,
  Cpu,
  LayoutDashboard,
  ShieldAlert,
  Users,
} from 'lucide-react';

export const TOP_LEVEL_ROUTES = [
  {
    id: 'dashboard',
    to: '/dashboard',
    matchPath: '/dashboard',
    label: 'Dashboard',
    crumb: 'dashboard',
    description: 'Overview telemetry, category breakdown, and live detection feed.',
    Icon: LayoutDashboard,
    depth: 1,
  },
  {
    id: 'events',
    to: '/events',
    matchPath: '/events',
    label: 'Events',
    crumb: 'events',
    description: 'Search, filter, export, and inspect captured security detections.',
    Icon: ShieldAlert,
    depth: 1,
  },
  {
    id: 'attackers',
    to: '/attackers',
    matchPath: '/attackers',
    label: 'Attackers',
    crumb: 'attackers',
    description: 'Observed source IPs and aggregated activity profiles.',
    Icon: Users,
    depth: 1,
  },
  {
    id: 'analytics',
    to: '/analytics',
    matchPath: '/analytics',
    label: 'Analytics',
    crumb: 'analytics',
    description: '24h hourly timeline, top targeted paths, and top observed source IPs.',
    Icon: BarChart3,
    depth: 1,
  },
  {
    id: 'system',
    to: '/system',
    matchPath: '/system',
    label: 'System',
    crumb: 'system',
    description: 'Detection engine health, queue metrics, and registered detectors.',
    Icon: Cpu,
    depth: 1,
  },
];

export function getRouteDepth(toPath = '') {
  const clean = String(toPath).split('#')[0].split('?')[0];
  const parts = clean.split('/').filter(Boolean);
  return parts.length || 1;
}

export function getActiveTopRoute(location) {
  if (location.pathname.startsWith('/events')) return TOP_LEVEL_ROUTES.find((r) => r.id === 'events');
  if (location.pathname.startsWith('/attackers')) return TOP_LEVEL_ROUTES.find((r) => r.id === 'attackers');
  if (location.pathname.startsWith('/analytics')) return TOP_LEVEL_ROUTES.find((r) => r.id === 'analytics');
  if (location.pathname.startsWith('/system')) return TOP_LEVEL_ROUTES.find((r) => r.id === 'system');
  return TOP_LEVEL_ROUTES[0];
}

export function buildBreadcrumbs(location) {
  const activeRoute = getActiveTopRoute(location);
  const searchParams = new URLSearchParams(location.search || '');
  const segments = [
    {
      key: 'root-home',
      label: '~',
      to: '/dashboard',
      isRoot: true,
      siblings: null,
    },
    {
      key: 'root-starbase',
      label: 'starbase',
      to: '/dashboard',
      siblings: null,
    },
    {
      key: `route-${activeRoute.id}`,
      label: activeRoute.crumb,
      to: activeRoute.to,
      Icon: activeRoute.Icon,
      siblings: TOP_LEVEL_ROUTES,
    },
  ];

  // Dynamic nested segment (/events/:eventId or /attackers/:ip)
  const pathParts = location.pathname.split('/').filter(Boolean);
  if (pathParts.length > 1) {
    const detailParam = decodeURIComponent(pathParts.slice(1).join('/'));
    const isAttacker = pathParts[0] === 'attackers';
    segments.push({
      key: `detail-${detailParam}`,
      label: detailParam,
      fullValue: isAttacker ? `Observed Source IP: ${detailParam}` : `Event ID: ${detailParam}`,
      copyValue: detailParam,
      to: null,
      siblings: null,
    });
  } else {
    const sourceIp = searchParams.get('source_ip');
    const severity = searchParams.get('severity');
    if (sourceIp) {
      segments.push({
        key: `ip-${sourceIp}`,
        label: sourceIp,
        fullValue: `Observed Source IP: ${sourceIp}`,
        copyValue: sourceIp,
        to: null,
        siblings: null,
      });
    } else if (severity) {
      segments.push({
        key: `sev-${severity}`,
        label: `severity:${severity}`,
        fullValue: `Severity filter: ${severity}`,
        copyValue: null,
        to: null,
        siblings: null,
      });
    }
  }

  return { activeRoute, segments };
}
