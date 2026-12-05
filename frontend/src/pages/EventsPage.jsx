import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, RotateCcw, Search } from 'lucide-react';
import { eventsApi } from '../services/api';
import { useDebounce } from '../hooks/useDebounce';
import { useToast } from '../hooks/useToast';
import {
  ALL_ATTACK_CATEGORIES,
  formatCategory,
  formatTimestamp,
  formatTriageLabel,
  getBehaviorBand,
  truncate,
} from '../utils/formatters';
import { CategoryBadge } from '../components/common/CategoryBadge';
import { SeverityBadge } from '../components/common/SeverityBadge';
import { EmptyView, ErrorView, LoadingPanel } from '../components/common/StateViews';
import { EventDetailDrawer } from '../components/events/EventDetailDrawer';

export function EventsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { pushToast } = useToast();

  const [search, setSearch] = useState(() => searchParams.get('search') || '');
  const [severity, setSeverity] = useState(() => searchParams.get('severity') || '');
  const [category, setCategory] = useState(() => searchParams.get('category') || '');
  const [sourceIp, setSourceIp] = useState(() => searchParams.get('source_ip') || '');
  const [sortDir, setSortDir] = useState('desc');
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState(null);
  const [exporting, setExporting] = useState(false);

  const debouncedSearch = useDebounce(search, 250);
  const debouncedIp = useDebounce(sourceIp, 250);

  const [state, setState] = useState({
    events: [],
    total: 0,
    totalPages: 0,
    loading: true,
    error: '',
  });

  const fetchEvents = useCallback(() => {
    eventsApi
      .list({
        page,
        page_size: 25,
        severity,
        attack_category: category,
        source_ip: debouncedIp,
        search: debouncedSearch,
        sort_by: 'timestamp',
        sort_dir: sortDir,
      })
      .then((res) => {
        setState({
          events: res.events || [],
          total: res.total || 0,
          totalPages: res.total_pages || 0,
          loading: false,
          error: '',
        });
      })
      .catch((err) => {
        setState((prev) => ({
          ...prev,
          loading: false,
          error: err.message || 'Could not query events',
        }));
      });
  }, [page, severity, category, debouncedIp, debouncedSearch, sortDir]);

  useEffect(() => {
    let active = true;
    eventsApi
      .list({
        page,
        page_size: 25,
        severity,
        attack_category: category,
        source_ip: debouncedIp,
        search: debouncedSearch,
        sort_by: 'timestamp',
        sort_dir: sortDir,
      })
      .then((res) => {
        if (!active) return;
        setState({
          events: res.events || [],
          total: res.total || 0,
          totalPages: res.total_pages || 0,
          loading: false,
          error: '',
        });
      })
      .catch((err) => {
        if (!active) return;
        setState((prev) => ({
          ...prev,
          loading: false,
          error: err.message || 'Could not query events',
        }));
      });
    return () => {
      active = false;
    };
  }, [page, severity, category, debouncedIp, debouncedSearch, sortDir]);

  function handleResetFilters() {
    setSearch('');
    setSeverity('');
    setCategory('');
    setSourceIp('');
    setSortDir('desc');
    setPage(1);
    setSearchParams({});
    pushToast({ type: 'info', title: 'Filters cleared' });
  }

  async function handleExportCsv() {
    setExporting(true);
    try {
      const csvText = await eventsApi.exportCsv({
        severity,
        attack_category: category,
        source_ip: debouncedIp,
        search: debouncedSearch,
      });
      const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'honeypot-events.csv';
      a.click();
      URL.revokeObjectURL(url);
      pushToast({ type: 'success', title: 'Exported CSV', message: 'Downloaded honeypot-events.csv' });
    } catch (err) {
      pushToast({ type: 'error', title: 'CSV export failed', message: err.message });
    } finally {
      setExporting(false);
    }
  }

  const hasFilters = Boolean(search || severity || category || sourceIp || sortDir !== 'desc');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <div className="hud-tag">FORENSIC LOG</div>
          <h1 style={{ fontSize: '1.45rem', fontWeight: 700 }}>Events Explorer</h1>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          {hasFilters && (
            <button type="button" className="btn btn-sm" onClick={handleResetFilters}>
              <RotateCcw size={14} /> Reset Filters
            </button>
          )}
          <button type="button" className="btn btn-primary btn-sm" onClick={handleExportCsv} disabled={exporting}>
            <Download size={14} /> {exporting ? 'Exporting...' : 'Export CSV'}
          </button>
        </div>
      </div>

      <div className="panel panel-body" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))', gap: '0.7rem' }}>
        <div style={{ position: 'relative' }}>
          <Search size={14} style={{ position: 'absolute', left: 10, top: 12, color: 'var(--text-muted)' }} />
          <input
            className="field"
            style={{ width: '100%', paddingLeft: 32 }}
            placeholder="Search path, reason..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <input
          className="field mono"
          placeholder="Observed IP..."
          value={sourceIp}
          onChange={(e) => {
            setSourceIp(e.target.value);
            setPage(1);
          }}
        />
        <select
          className="field"
          value={severity}
          onChange={(e) => {
            setSeverity(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All Severities</option>
          <option value="critical">Critical</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
        <select
          className="field"
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All Categories</option>
          {ALL_ATTACK_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {formatCategory(c)}
            </option>
          ))}
        </select>
        <select
          className="field"
          value={sortDir}
          onChange={(e) => {
            setSortDir(e.target.value);
            setPage(1);
          }}
        >
          <option value="desc">Newest First</option>
          <option value="asc">Oldest First</option>
        </select>
      </div>

      {state.error && <ErrorView message={state.error} onRetry={fetchEvents} />}
      {state.loading && <LoadingPanel rows={8} />}

      {!state.loading && !state.error && (
        <div className="panel">
          {state.events.length === 0 ? (
            <EmptyView
              title="No matching events"
              subtitle="Adjust filters or run a local lab scenario to populate events."
              action={
                hasFilters && (
                  <button type="button" className="btn btn-sm" onClick={handleResetFilters}>
                    Reset Filters
                  </button>
                )
              }
            />
          ) : (
            <>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Timestamp</th>
                      <th>Observed Source IP</th>
                      <th>Category</th>
                      <th>Severity</th>
                      <th>Behaviour</th>
                      <th>Triage</th>
                      <th>Request</th>
                      <th>Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.events.map((evt) => {
                      const bScore = evt.metadata?.behavior_score;
                      const band = getBehaviorBand(bScore);
                      return (
                        <tr key={evt.event_id} className="clickable" onClick={() => setSelectedId(evt.event_id)}>
                          <td className="mono" style={{ whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                            {formatTimestamp(evt.timestamp)}
                          </td>
                          <td className="mono">{evt.source_ip}</td>
                          <td><CategoryBadge category={evt.attack_category} /></td>
                          <td><SeverityBadge severity={evt.severity} /></td>
                          <td className="mono" style={{ color: band.color, fontWeight: 600 }}>
                            {bScore !== undefined ? `${bScore}/100` : '—'}
                          </td>
                          <td style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                            {formatTriageLabel(evt.investigation_status)}
                          </td>
                          <td className="mono">{evt.method} {truncate(evt.path || evt.target, 32)}</td>
                          <td style={{ color: 'var(--text-secondary)' }}>
                            {truncate((evt.detection_reasons || [])[0] || '', 48)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.85rem 1rem', borderTop: '1px solid var(--border-subtle)', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                <span>
                  Showing page {page} of {Math.max(1, state.totalPages)} ({state.total} total)
                </span>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button type="button" className="btn btn-sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                    Previous
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={page >= state.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      <EventDetailDrawer
        eventId={selectedId}
        onClose={() => setSelectedId(null)}
        onSelectEvent={(id) => setSelectedId(id)}
        onAnnotated={fetchEvents}
      />
    </div>
  );
}
