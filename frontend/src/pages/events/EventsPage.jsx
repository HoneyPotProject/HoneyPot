// ── EventsPage.jsx ─────────────────────────────────────────
// Searchable, filterable Events Explorer with sticky filter bar & honest states.

import { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Download,
  Eye,
  LayoutGrid,
  Radio,
  RefreshCw,
  Search,
  Table2,
  X,
} from 'lucide-react';
import { apiRequest } from '../../services/api';
import { useEventStream } from '../../hooks/useEventStream';
import { truncate } from '../../utils/formatters';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import {
  EmptyState,
  ErrorState,
  GlassPanel,
  SeverityBadge,
  Skeleton,
  StatusDot,
} from '../../components/primitives';
import { EventInspectorModal } from './EventInspectorModal';
import styles from './EventsPage.module.css';

const SEVERITY_OPTIONS = [
  { value: '', label: 'All', color: 'var(--color-text-muted)' },
  { value: 'critical', label: 'Critical', color: 'var(--sev-critical)' },
  { value: 'high', label: 'High', color: 'var(--sev-high)' },
  { value: 'medium', label: 'Medium', color: 'var(--sev-medium)' },
  { value: 'low', label: 'Low', color: 'var(--sev-low)' },
];

const CATEGORY_OPTIONS = [
  { value: '', label: 'All Categories' },
  { value: 'sql_injection', label: 'SQL Injection' },
  { value: 'xss', label: 'XSS' },
  { value: 'path_traversal', label: 'Path Traversal' },
  { value: 'command_injection', label: 'Command Injection' },
  { value: 'directory_enumeration', label: 'Directory Enumeration' },
  { value: 'brute_force', label: 'Brute Force' },
  { value: 'suspicious_request', label: 'Suspicious Request' },
];

function getSeverityBarClass(severity) {
  switch (severity?.toLowerCase()) {
    case 'critical': return styles.sevBarCritical;
    case 'high': return styles.sevBarHigh;
    case 'medium': return styles.sevBarMedium;
    default: return styles.sevBarLow;
  }
}

function formatCategory(cat) {
  return cat ? cat.replace(/_/g, ' ') : 'Unknown';
}

export function EventsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [events, setEvents] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [severityFilter, setSeverityFilter] = useState(() => searchParams.get('severity') || '');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [ipFilter, setIpFilter] = useState(() => searchParams.get('source_ip') || '');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('timestamp');
  const [sortDir, setSortDir] = useState('desc');
  const [viewMode, setViewMode] = useState('table');
  const [liveEnabled, setLiveEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [pendingNewCount, setPendingNewCount] = useState(0);
  const [liveEventIds, setLiveEventIds] = useState(() => new Set());
  const seenIdsRef = useRef(new Set());
  const highlightTimersRef = useRef(new Map());

  const urlSeverity = searchParams.get('severity') || '';
  const urlIp = searchParams.get('source_ip') || '';
  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      if (urlSeverity) {
        setSeverityFilter(urlSeverity);
        setPage(1);
      }
      if (urlIp) {
        setIpFilter(urlIp);
        setPage(1);
      }
    });
    return () => {
      active = false;
    };
  }, [urlSeverity, urlIp]);

  const buildFilterParams = useCallback(
    (includePagination = true) => {
      const params = new URLSearchParams();
      if (includePagination) {
        params.append('page', String(page));
        params.append('page_size', String(pageSize));
        params.append('sort_by', sortBy);
        params.append('sort_dir', sortDir);
      }
      if (severityFilter) params.append('severity', severityFilter);
      if (categoryFilter) params.append('attack_category', categoryFilter);
      if (ipFilter) params.append('source_ip', ipFilter);
      if (search) params.append('search', search);
      return params;
    },
    [page, pageSize, sortBy, sortDir, severityFilter, categoryFilter, ipFilter, search]
  );

  const fetchEvents = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = buildFilterParams(true);
      const res = await apiRequest(`/api/events?${params.toString()}`);
      const fetched = res.events || [];
      for (const evt of fetched) {
        if (evt?.event_id) seenIdsRef.current.add(evt.event_id);
      }
      if (seenIdsRef.current.size > 1000) {
        seenIdsRef.current = new Set(Array.from(seenIdsRef.current).slice(-500));
      }
      setEvents(fetched);
      setTotal(res.total || 0);
      if (page === 1 && sortBy === 'timestamp' && sortDir === 'desc') {
        setPendingNewCount(0);
      }
    } catch (err) {
      setError(err.message || 'Unable to load security events.');
    } finally {
      setLoading(false);
    }
  }, [buildFilterParams, page, sortBy, sortDir]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) fetchEvents();
    });
    return () => {
      active = false;
    };
  }, [fetchEvents]);

  useEffect(() => {
    const timers = highlightTimersRef.current;
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      timers.clear();
    };
  }, []);

  const matchesActiveFilters = useCallback(
    (evt) => {
      if (severityFilter && evt.severity?.toLowerCase() !== severityFilter.toLowerCase()) {
        return false;
      }
      if (categoryFilter && evt.attack_category !== categoryFilter) {
        return false;
      }
      if (ipFilter && evt.source_ip !== ipFilter) {
        return false;
      }
      if (search) {
        const needle = search.toLowerCase();
        const haystack = [
          evt.source_ip,
          evt.path,
          ...(Array.isArray(evt.detection_reasons) ? evt.detection_reasons : []),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(needle)) {
          return false;
        }
      }
      return true;
    },
    [severityFilter, categoryFilter, ipFilter, search]
  );

  const handleLiveEvent = useCallback(
    (incoming) => {
      if (!incoming?.event_id) return;
      if (seenIdsRef.current.has(incoming.event_id)) return;
      if (!matchesActiveFilters(incoming)) return;

      seenIdsRef.current.add(incoming.event_id);
      if (seenIdsRef.current.size > 1000) {
        seenIdsRef.current = new Set(Array.from(seenIdsRef.current).slice(-500));
      }

      setTotal((prev) => prev + 1);

      if (page === 1 && sortBy === 'timestamp' && sortDir === 'desc') {
        setEvents((prev) => {
          if (prev.some((e) => e.event_id === incoming.event_id)) return prev;
          return [incoming, ...prev].slice(0, pageSize);
        });

        setLiveEventIds((prev) => {
          const next = new Set(prev);
          next.add(incoming.event_id);
          return next;
        });

        const existingTimer = highlightTimersRef.current.get(incoming.event_id);
        if (existingTimer) window.clearTimeout(existingTimer);
        const timerId = window.setTimeout(() => {
          setLiveEventIds((prev) => {
            if (!prev.has(incoming.event_id)) return prev;
            const next = new Set(prev);
            next.delete(incoming.event_id);
            return next;
          });
          highlightTimersRef.current.delete(incoming.event_id);
        }, 2500);
        highlightTimersRef.current.set(incoming.event_id, timerId);
      } else {
        setPendingNewCount((prev) => prev + 1);
      }
    },
    [matchesActiveFilters, page, pageSize, sortBy, sortDir]
  );

  const { status: streamStatus } = useEventStream({
    enabled: liveEnabled,
    onEvent: handleLiveEvent,
    onReconnect: fetchEvents,
  });

  useEffect(() => {
    if (!liveEnabled || streamStatus === 'connected') return undefined;
    const id = setInterval(fetchEvents, 5000);
    return () => clearInterval(id);
  }, [liveEnabled, streamStatus, fetchEvents]);

  const handleExportCsv = () => {
    const params = buildFilterParams(false);
    const base = import.meta.env.VITE_API_BASE_URL || '';
    window.open(`${base}/api/events/export?${params.toString()}`, '_blank', 'noopener');
  };

  const hasActiveFilters = Boolean(severityFilter || categoryFilter || ipFilter || search);

  const clearFilters = () => {
    setSeverityFilter('');
    setCategoryFilter('');
    setIpFilter('');
    setSearch('');
    setSearchParams({});
    setPage(1);
  };

  const selectedIndex = selectedEvent
    ? events.findIndex((e) => e.event_id === selectedEvent.event_id)
    : -1;

  const handleOpenRelated = async (eventId) => {
    const existing = events.find((e) => e.event_id === eventId);
    if (existing) {
      setSelectedEvent(existing);
      return;
    }
    try {
      const fetched = await apiRequest(`/api/events/${encodeURIComponent(eventId)}`);
      if (fetched) setSelectedEvent(fetched);
    } catch {
      // Keep current selection if lookup fails
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const dotStatus = !liveEnabled
    ? 'offline'
    : streamStatus === 'connected'
      ? 'connected'
      : streamStatus === 'reconnecting' || streamStatus === 'connecting'
        ? 'reconnecting'
        : 'offline';

  const streamLabel = !liveEnabled
    ? 'Stream Paused'
    : streamStatus === 'connected'
      ? 'Stream Active'
      : streamStatus === 'reconnecting'
        ? 'Reconnecting'
        : streamStatus === 'unauthorized'
          ? 'Auth Required'
          : 'Connecting';

  const jumpToNewest = () => {
    setSortBy('timestamp');
    setSortDir('desc');
    setPage(1);
    setPendingNewCount(0);
    if (page === 1 && sortBy === 'timestamp' && sortDir === 'desc') {
      fetchEvents();
    }
  };

  return (
    <div className={styles.page}>
      {/* Compact Header */}
      <div className={styles.compactHeader}>
        <div className={styles.titleGroup}>
          <span className="hud-label">DETECTION LOGS</span>
          <h2 className={styles.pageHeading}>Events Explorer</h2>
        </div>

        <div className={styles.headerActions}>
          <StatusDot status={dotStatus} label={streamLabel} />
          <Button
            variant={liveEnabled ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setLiveEnabled((v) => !v)}
            leftIcon={<Radio size={14} />}
          >
            {liveEnabled ? 'Live: On' : 'Live: Off'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            leftIcon={<Download size={14} />}
          >
            Export CSV
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={fetchEvents}
            leftIcon={<RefreshCw size={14} className={loading ? 'spinner' : ''} />}
          >
            Refresh
          </Button>
        </div>
      </div>

      {/* Sticky Filter & Toolbar Bar */}
      <div className={styles.stickyFilters}>
        <div className={styles.toolbarRow}>
          <div className={styles.severityPills} role="group" aria-label="Filter by severity">
            {SEVERITY_OPTIONS.map((opt) => {
              const active = severityFilter === opt.value;
              return (
                <button
                  key={opt.label}
                  type="button"
                  className={[styles.sevPill, active ? styles.sevPillActive : ''].filter(Boolean).join(' ')}
                  onClick={() => {
                    setSeverityFilter(opt.value);
                    setPage(1);
                  }}
                >
                  <span
                    className={styles.sevDot}
                    style={{ background: opt.color }}
                    aria-hidden="true"
                  />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          <div className={styles.viewToggle} role="group" aria-label="Layout view mode">
            <button
              type="button"
              className={[styles.viewBtn, viewMode === 'table' ? styles.viewBtnActive : ''].filter(Boolean).join(' ')}
              onClick={() => setViewMode('table')}
            >
              <Table2 size={14} /> Table
            </button>
            <button
              type="button"
              className={[styles.viewBtn, viewMode === 'feed' ? styles.viewBtnActive : ''].filter(Boolean).join(' ')}
              onClick={() => setViewMode('feed')}
            >
              <LayoutGrid size={14} /> Cards
            </button>
          </div>
        </div>

        <div className={styles.filterRow}>
          <div className={styles.searchWrap}>
            <Input
              placeholder="Search observed source IP, path, or detection reason..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              leftIcon={<Search size={15} />}
            />
          </div>

          {ipFilter && (
            <span className={styles.ipChip}>
              Observed IP: {ipFilter}
              <button
                type="button"
                aria-label="Clear source IP filter"
                onClick={() => {
                  setIpFilter('');
                  setSearchParams({});
                  setPage(1);
                }}
                style={{ background: 'none', border: 'none', display: 'inline-flex', color: 'inherit' }}
              >
                <X size={13} />
              </button>
            </span>
          )}

          <select
            className={styles.selectInput}
            aria-label="Filter by attack category"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
          >
            {CATEGORY_OPTIONS.map((cat) => (
              <option key={cat.value} value={cat.value}>
                {cat.label}
              </option>
            ))}
          </select>

          <select
            className={styles.selectInput}
            aria-label="Sort events"
            value={`${sortBy}:${sortDir}`}
            onChange={(e) => {
              const [by, dir] = e.target.value.split(':');
              setSortBy(by);
              setSortDir(dir);
              setPage(1);
            }}
          >
            <option value="timestamp:desc">Newest First</option>
            <option value="timestamp:asc">Oldest First</option>
            <option value="confidence:desc">Highest Confidence</option>
            <option value="severity:desc">Highest Severity</option>
          </select>

          {hasActiveFilters && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              Clear
            </Button>
          )}

          <span className={styles.totalCount}>{total} events</span>
        </div>
      </div>

      {error && (
        <ErrorState
          title="Unable to load events"
          message={error}
          onRetry={fetchEvents}
        />
      )}

      {pendingNewCount > 0 && (
        <div className={styles.pendingBanner} role="status" aria-live="polite">
          <span>
            {pendingNewCount} new {pendingNewCount === 1 ? 'event' : 'events'} arrived while viewing this page.
          </span>
          <Button variant="primary" size="sm" onClick={jumpToNewest}>
            Jump to Live Feed
          </Button>
        </div>
      )}

      {/* Events Content */}
      {loading && events.length === 0 ? (
        <GlassPanel>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <Skeleton height="36px" />
            <Skeleton height="36px" />
            <Skeleton height="36px" />
          </div>
        </GlassPanel>
      ) : events.length === 0 ? (
        <GlassPanel>
          <EmptyState
            title="No matching security events"
            description="No captured events match your current filters."
            action={
              hasActiveFilters ? (
                <Button variant="outline" size="sm" onClick={clearFilters}>
                  Reset Filters
                </Button>
              ) : null
            }
          />
        </GlassPanel>
      ) : viewMode === 'table' ? (
        <GlassPanel padding="none" className={styles.tablePanel}>
          <div
            tabIndex={0}
            role="region"
            aria-labelledby="events-table-caption"
            className={styles.tableRegion}
          >
            <table className={styles.table}>
              <caption id="events-table-caption" className={styles.tableCaption}>
                Captured security events
              </caption>
              <thead>
                <tr>
                  <th>Severity</th>
                  <th>Category</th>
                  <th>Observed Source IP</th>
                  <th>Method &amp; Target</th>
                  <th>Confidence</th>
                  <th>Timestamp</th>
                  <th>Inspect</th>
                </tr>
              </thead>
              <tbody>
                {events.map((evt) => {
                  const confPct = Math.round((evt.confidence || 0) * 100);
                  const isSelected = selectedEvent?.event_id === evt.event_id;
                  const isLiveNew = liveEventIds.has(evt.event_id);
                  return (
                    <tr
                      key={evt.event_id}
                      className={[
                        styles.tableRow,
                        isSelected ? styles.tableRowSelected : '',
                        isLiveNew ? styles.tableRowLive : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      onClick={() => setSelectedEvent(evt)}
                    >
                      <td
                        data-label="Severity"
                        className={`${styles.sevBarCell} ${getSeverityBarClass(evt.severity)}`}
                      >
                        <SeverityBadge severity={evt.severity} />
                      </td>
                      <td data-label="Category">
                        <span className={styles.categoryTitle}>
                          {truncate(formatCategory(evt.attack_category), 36)}
                        </span>
                        {isLiveNew && <span className={styles.liveTag}>LIVE</span>}
                      </td>
                      <td data-label="Observed Source IP">
                        <code className={styles.ipCode}>{evt.source_ip}</code>
                      </td>
                      <td data-label="Request">
                        <span className={styles.methodTag}>{evt.method}</span>
                        <code className={styles.pathCode}>{truncate(evt.path || '/', 44)}</code>
                      </td>
                      <td data-label="Confidence">
                        <div className={styles.confWrap}>
                          <div className={styles.confTrack}>
                            <div className={styles.confFill} style={{ width: `${confPct}%` }} />
                          </div>
                          <span className={styles.confNum}>{confPct}%</span>
                        </div>
                      </td>
                      <td data-label="Timestamp" className={styles.timestampCell}>
                        {new Date(evt.timestamp).toLocaleString()}
                      </td>
                      <td data-label="Action" onClick={(e) => e.stopPropagation()}>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setSelectedEvent(evt)}
                          leftIcon={<Eye size={14} />}
                          aria-label={`Inspect event ${evt.event_id}`}
                        >
                          Inspect
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </GlassPanel>
      ) : (
        <div className={styles.feedGrid}>
          {events.map((evt) => {
            const confPct = Math.round((evt.confidence || 0) * 100);
            const firstReason = truncate(
              evt.detection_reasons?.[0] || 'Signature / heuristic match',
              110
            );
            const isLiveNew = liveEventIds.has(evt.event_id);
            return (
              <button
                key={evt.event_id}
                type="button"
                className={[styles.feedCard, isLiveNew ? styles.feedCardLive : ''].filter(Boolean).join(' ')}
                onClick={() => setSelectedEvent(evt)}
              >
                <div className={styles.feedCardTop}>
                  <SeverityBadge
                    severity={evt.severity}
                    label={`${String(evt.severity || 'low').toUpperCase()} · ${confPct}%`}
                  />
                  <code className={styles.ipCode}>{evt.source_ip}</code>
                </div>

                <h3 className={styles.feedCardTitle}>
                  {truncate(formatCategory(evt.attack_category), 42)}
                  {isLiveNew && <span className={styles.liveTag}>LIVE</span>}
                </h3>

                <div className={styles.feedCardPath}>
                  <strong>{evt.method}</strong> {truncate(evt.path || '/', 64)}
                </div>

                <p className={styles.feedCardReason}>{firstReason}</p>

                <div className={styles.feedCardFooter}>
                  <span>{new Date(evt.timestamp).toLocaleString()}</span>
                  <span style={{ color: 'var(--color-accent-cyan)' }}>Inspect →</span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {total > pageSize && (
        <div className={styles.pagination}>
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            Previous
          </Button>
          <span className={styles.pageInfo}>
            Page {page} / {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      )}

      <EventInspectorModal
        event={selectedEvent}
        isOpen={Boolean(selectedEvent)}
        onClose={() => setSelectedEvent(null)}
        hasPrev={selectedIndex > 0}
        hasNext={selectedIndex >= 0 && selectedIndex < events.length - 1}
        onPrev={() => selectedIndex > 0 && setSelectedEvent(events[selectedIndex - 1])}
        onNext={() =>
          selectedIndex >= 0 &&
          selectedIndex < events.length - 1 &&
          setSelectedEvent(events[selectedIndex + 1])
        }
        onSelectRelated={handleOpenRelated}
        onFilterByIp={(ip) => {
          setIpFilter(ip);
          setPage(1);
        }}
      />
    </div>
  );
}
