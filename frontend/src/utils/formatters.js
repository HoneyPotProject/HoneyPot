// Safe text formatting & display helpers (plain text only, never injects HTML).

export function truncate(value, maxLen = 80) {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (str.length <= maxLen) return str;
  return `${str.slice(0, Math.max(0, maxLen - 1))}…`;
}

export function formatCategory(cat) {
  if (!cat) return 'Unknown';
  return String(cat)
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export function formatTimestamp(ts) {
  if (!ts) return '—';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return String(ts);
  return d.toLocaleString(undefined, {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function formatRelativeTime(ts) {
  if (!ts) return '—';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return String(ts);
  const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
  if (diffSec < 5) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

export function formatDuration(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return `${h}h ${m}m ${rem}s`;
  if (m > 0) return `${m}m ${rem}s`;
  return `${rem}s`;
}

export const SEVERITY_ORDER = ['critical', 'high', 'medium', 'low', 'info'];

export const ALL_ATTACK_CATEGORIES = [
  'directory_enumeration',
  'endpoint_enumeration',
  'sql_injection',
  'xss',
  'path_traversal',
  'command_injection',
  'brute_force',
  'suspicious_request',
  'port_scan',
];

export const SEVERITY_COLORS = {
  critical: '#ff2e4c',
  high: '#fb7124',
  medium: '#f59e0b',
  low: '#a1a1aa',
  info: '#38bdf8',
};

export function getBehaviorBand(score) {
  if (score === null || score === undefined || Number.isNaN(Number(score))) {
    return { label: 'N/A', color: 'var(--text-muted)' };
  }
  const n = Number(score);
  if (n >= 80) return { label: 'Very High', color: 'var(--sev-critical)' };
  if (n >= 60) return { label: 'High', color: 'var(--sev-high)' };
  if (n >= 30) return { label: 'Medium', color: 'var(--sev-medium)' };
  return { label: 'Low', color: 'var(--accent-emerald)' };
}

export function formatTriageLabel(status) {
  const s = (status || 'new').toLowerCase();
  if (s === 'under_review') return 'Under Review';
  if (s === 'false_positive') return 'False Positive';
  if (s === 'reviewed') return 'Reviewed';
  return 'New';
}
