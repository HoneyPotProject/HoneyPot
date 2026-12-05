export function SeverityBadge({ severity }) {
  const norm = (severity || 'low').toLowerCase();
  const allowed = ['critical', 'high', 'medium', 'low', 'info'].includes(norm) ? norm : 'low';
  return <span className={`badge badge-${allowed}`}>{allowed}</span>;
}
