import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Info, RefreshCw, Search } from 'lucide-react';
import { attackersApi } from '../services/api';
import { useToast } from '../hooks/useToast';
import { formatCategory, formatRelativeTime, formatTimestamp, getBehaviorBand } from '../utils/formatters';
import { CategoryBadge } from '../components/common/CategoryBadge';
import { EmptyView, ErrorView, LoadingPanel } from '../components/common/StateViews';

export function AttackersPage() {
  const navigate = useNavigate();
  const { pushToast } = useToast();
  const [page, setPage] = useState(1);
  const [ipQuery, setIpQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [state, setState] = useState({ sources: [], total: 0, loading: true, error: '' });

  function reload(targetPage = page, notify = false) {
    setRefreshing(true);
    attackersApi
      .list({ page: targetPage, page_size: 25 })
      .then((res) => {
        setState({ sources: res.sources || [], total: res.total || 0, loading: false, error: '' });
        if (notify) pushToast({ type: 'success', title: 'Observed sources refreshed' });
      })
      .catch((err) => {
        setState((prev) => ({ ...prev, loading: false, error: err.message || 'Failed to load sources' }));
        if (notify) pushToast({ type: 'error', title: 'Refresh failed', message: err.message });
      })
      .finally(() => setRefreshing(false));
  }

  useEffect(() => {
    let active = true;
    attackersApi
      .list({ page, page_size: 25 })
      .then((res) => {
        if (!active) return;
        setState({ sources: res.sources || [], total: res.total || 0, loading: false, error: '' });
      })
      .catch((err) => {
        if (!active) return;
        setState((prev) => ({ ...prev, loading: false, error: err.message || 'Failed to load sources' }));
      });
    return () => {
      active = false;
    };
  }, [page]);

  const totalPages = Math.max(1, Math.ceil((state.total || 0) / 25));
  const filtered = ipQuery.trim()
    ? state.sources.filter((s) => s.source_ip.toLowerCase().includes(ipQuery.trim().toLowerCase()))
    : state.sources;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <div className="hud-tag">SOURCE CORRELATION</div>
          <h1 style={{ fontSize: '1.45rem', fontWeight: 700 }}>Observed Source IPs</h1>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <div style={{ position: 'relative' }}>
            <Search size={14} style={{ position: 'absolute', left: 10, top: 11, color: 'var(--text-muted)' }} />
            <input
              className="field mono"
              style={{ paddingLeft: 30, width: 190 }}
              placeholder="Filter IP..."
              value={ipQuery}
              onChange={(e) => setIpQuery(e.target.value)}
            />
          </div>
          <button type="button" className="btn btn-sm" onClick={() => reload(page, true)} disabled={refreshing}>
            <RefreshCw size={14} className={refreshing ? 'spin' : ''} /> Refresh
          </button>
        </div>
      </div>

      <div className="notice-banner">
        <Info size={17} style={{ color: 'var(--accent-primary)', flexShrink: 0, marginTop: 2 }} />
        <span>
          <strong>Observed source IP is not identity.</strong> Proxies, VPNs, shared NAT, and spoofing mean an IP address only shows where traffic appeared to come from — never treat it as proof of the same actor.
        </span>
      </div>

      {state.error && <ErrorView message={state.error} onRetry={() => reload(page, true)} />}
      {state.loading && <LoadingPanel rows={6} />}

      {!state.loading && !state.error && (
        <div className="panel">
          {filtered.length === 0 ? (
            <EmptyView
              title="No observed source IPs match"
              subtitle="Source summaries are created automatically whenever the engine persists an event."
            />
          ) : (
            <>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Observed Source IP</th>
                      <th>Watchlist</th>
                      <th>Events</th>
                      <th>Behaviour Score</th>
                      <th>Automation</th>
                      <th>Latest Category</th>
                      <th>Categories Observed</th>
                      <th>First Seen</th>
                      <th>Last Seen</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((src) => {
                      const cats = Object.keys(src.category_counts || {});
                      const band = getBehaviorBand(src.latest_behavior_score);
                      const autoPct =
                        src.latest_automation_score !== null && src.latest_automation_score !== undefined
                          ? `${Math.round(src.latest_automation_score * 100)}%`
                          : '—';
                      const flag = src.watchlist_flag || 'none';
                      return (
                        <tr
                          key={src.source_ip}
                          className="clickable"
                          onClick={() => navigate(`/attackers/${encodeURIComponent(src.source_ip)}`)}
                        >
                          <td className="mono" style={{ fontWeight: 600, color: 'var(--accent-primary)' }}>
                            {src.source_ip}
                          </td>
                          <td>
                            {flag !== 'none' ? (
                              <span
                                className="badge"
                                style={{
                                  background: flag === 'high_risk' ? 'var(--sev-critical-bg)' : flag === 'trusted' ? 'var(--accent-emerald-soft)' : 'var(--accent-primary-soft)',
                                  color: flag === 'high_risk' ? 'var(--sev-critical)' : flag === 'trusted' ? 'var(--accent-emerald)' : 'var(--accent-primary)',
                                  border: '1px solid var(--border-subtle)',
                                }}
                              >
                                {flag.replace('_', ' ')}
                              </span>
                            ) : (
                              <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>—</span>
                            )}
                          </td>
                          <td className="mono" style={{ fontWeight: 700 }}>{src.total_events}</td>
                          <td className="mono" style={{ color: band.color, fontWeight: 600 }}>
                            {src.latest_behavior_score !== null && src.latest_behavior_score !== undefined
                              ? `${src.latest_behavior_score}/100 (${band.label})`
                              : '—'}
                          </td>
                          <td className="mono" style={{ color: 'var(--accent-primary)' }}>{autoPct}</td>
                          <td>
                            {src.last_category ? (
                              <CategoryBadge category={src.last_category} />
                            ) : (
                              '—'
                            )}
                          </td>
                          <td style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>
                            {cats.map((c) => formatCategory(c)).join(', ') || '—'}
                          </td>
                          <td className="mono" style={{ color: 'var(--text-secondary)' }}>
                            {formatTimestamp(src.first_seen)}
                          </td>
                          <td className="mono" style={{ color: 'var(--text-secondary)' }}>
                            {formatRelativeTime(src.last_seen)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.85rem 1rem', borderTop: '1px solid var(--border-subtle)', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                <span>Page {page} of {totalPages} ({state.total} observed IPs)</span>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button type="button" className="btn btn-sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                    Previous
                  </button>
                  <button type="button" className="btn btn-sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                    Next
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
