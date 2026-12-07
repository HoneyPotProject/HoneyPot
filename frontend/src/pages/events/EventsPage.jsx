// ── EventsPage.jsx ─────────────────────────────────────────
// Searchable, filterable Events Explorer with sticky filter bar & honest states.

import { useState, useEffect, useLayoutEffect, useCallback, useRef } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowDown,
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
import { useDebounce } from '../../hooks/useDebounce';
import { useEffects } from '../../hooks/useEffects';
import { useEventStream } from '../../hooks/useEventStream';
import { useToast } from '../../hooks/useToast';
import { navigateWithTransition } from '../../utils/viewTransition';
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
  { value: 'port_scan', label: 'Port Scan' },
  { value: 'command_injection', label: 'Command Injection' },
  { value: 'sql_injection', label: 'SQL Injection' },
  { value: 'xss', label: 'XSS' },
  { value: 'path_traversal', label: 'Path Traversal' },
  { value: 'directory_enumeration', label: 'Directory Enumeration' },
  { value: 'endpoint_enumeration', label: 'Endpoint Enumeration' },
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

const MAX_LIVE_ROWS = 200;

export function EventsPage() {
  const { eventId: routeEventId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { reduceEffects } = useEffects();
  const { pushToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [events, setEvents] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [severityFilter, setSeverityFilter] = useState(() => searchParams.get('severity') || '');
  const [categoryFilter, setCategoryFilter] = useState(() => searchParams.get('attack_category') || '');
  const [ipFilter, setIpFilter] = useState(() => searchParams.get('source_ip') || '');
  const [search, setSearch] = useState(() => searchParams.get('search') || '');
  const debouncedSearch = useDebounce(search, 250);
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
  const abortRef = useRef(null);
  const fetchSeqRef = useRef(0);
  const sevPillRefs = useRef({});
  const sevGliderRef = useRef(null);
  const viewBtnRefs = useRef({});
  const viewGliderRef = useRef(null);
  const tableRegionRef = useRef(null);
  const feedGridRef = useRef(null);

  const urlSeverity = searchParams.get('severity') || '';
  const urlCategory = searchParams.get('attack_category') || '';
  const urlIp = searchParams.get('source_ip') || '';
  const urlSearch = searchParams.get('search') || '';
  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      if (urlSeverity) {
        setSeverityFilter(urlSeverity);
        setPage(1);
      }
      if (urlCategory) {
        setCategoryFilter(urlCategory);
        setPage(1);
      }
      if (urlIp) {
        setIpFilter(urlIp);
        setPage(1);
      }
      if (urlSearch) {
        setSearch(urlSearch);
        setPage(1);
      }
    });
    return () => {
      active = false;
    };
  }, [urlSeverity, urlCategory, urlIp, urlSearch]);

  const buildFilterParams = useCallback(
    (includePagination = true, searchOverride = null) => {
      const params = new URLSearchParams();
      if (includePagination) {
        params.append('page', String(page));
        params.append('page_size', String(pageSize));
        params.append('sort_by', sortBy);
        params.append('sort_dir', sortDir);
      }
      const q = (searchOverride !== null ? searchOverride : debouncedSearch).trim();
      if (severityFilter) params.append('severity', severityFilter);
      if (categoryFilter) params.append('attack_category', categoryFilter);
      if (ipFilter) params.append('source_ip', ipFilter);
      if (q) params.append('search', q);
      return params;
    },
    [page, pageSize, sortBy, sortDir, severityFilter, categoryFilter, ipFilter, debouncedSearch]
  );

  const fetchEvents = useCallback(
    async (searchOverride = null) => {
      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;
      const seq = fetchSeqRef.current + 1;
      fetchSeqRef.current = seq;

      setLoading(true);
      setError('');
      try {
        const effectiveOverride = typeof searchOverride === 'string' ? searchOverride : null;
        const params = buildFilterParams(true, effectiveOverride);
        const res = await apiRequest(`/api/events?${params.toString()}`, {
          signal: controller.signal,
        });
        if (controller.signal.aborted || seq !== fetchSeqRef.current) return;

        const fetched = res?.events || [];
        for (const evt of fetched) {
          if (evt?.event_id) seenIdsRef.current.add(evt.event_id);
        }
        if (seenIdsRef.current.size > 1000) {
          seenIdsRef.current = new Set(Array.from(seenIdsRef.current).slice(-500));
        }
        setEvents(fetched);
        setTotal(res?.total || 0);
        if (page === 1 && sortBy === 'timestamp' && sortDir === 'desc') {
          setPendingNewCount(0);
        }
      } catch (err) {
        if (err?.name === 'AbortError' || controller.signal.aborted || seq !== fetchSeqRef.current) {
          return;
        }
        setError(err.message || 'Unable to load security events.');
      } finally {
        if (!controller.signal.aborted && seq === fetchSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [buildFilterParams, page, sortBy, sortDir]
  );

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
      if (abortRef.current) {
        abortRef.current.abort();
      }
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
      const trimmedSearch = search.trim();
      if (trimmedSearch) {
        const needle = trimmedSearch.toLowerCase();
        const haystack = [
          evt.event_id,
          evt.source_ip,
          evt.path,
          evt.target,
          evt.method,
          evt.severity,
          evt.attack_category,
          formatCategory(evt.attack_category),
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
          return [incoming, ...prev].slice(0, MAX_LIVE_ROWS);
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
    [matchesActiveFilters, page, sortBy, sortDir]
  );

  // Keep selectedEvent synced with /events/:eventId URL parameter
  useEffect(() => {
    let active = true;
    const syncRouteEvent = async () => {
      await Promise.resolve();
      if (!active) return;

      if (!routeEventId) {
        setSelectedEvent(null);
        return;
      }

      const decodedId = decodeURIComponent(routeEventId);
      const localMatch = events.find((e) => e.event_id === decodedId);
      if (localMatch) {
        setSelectedEvent(localMatch);
        return;
      }

      try {
        const fetched = await apiRequest(`/api/events/${encodeURIComponent(decodedId)}`);
        if (active && fetched) {
          setSelectedEvent(fetched);
        }
      } catch {
        if (active) {
          pushToast({
            type: 'warning',
            title: 'Event not found',
            message: `Could not load ${truncate(decodedId, 24)}`,
          });
          navigate(`/events${location.search}`, { replace: true });
        }
      }
    };

    syncRouteEvent();
    return () => {
      active = false;
    };
  }, [routeEventId, events, location.search, navigate, pushToast]);

  // Sliding highlights for severity pills & table/cards toggle
  useLayoutEffect(() => {
    const syncGliders = () => {
      const sevKey = severityFilter || '__all__';
      const sevEl = sevPillRefs.current[sevKey];
      const sevGlider = sevGliderRef.current;
      if (sevEl && sevGlider) {
        sevGlider.style.transform = `translate3d(${sevEl.offsetLeft}px, ${sevEl.offsetTop}px, 0)`;
        sevGlider.style.width = `${sevEl.offsetWidth}px`;
        sevGlider.style.height = `${sevEl.offsetHeight}px`;
        sevGlider.style.opacity = '1';
      }

      const viewEl = viewBtnRefs.current[viewMode];
      const viewGlider = viewGliderRef.current;
      if (viewEl && viewGlider) {
        viewGlider.style.transform = `translate3d(${viewEl.offsetLeft}px, ${viewEl.offsetTop}px, 0)`;
        viewGlider.style.width = `${viewEl.offsetWidth}px`;
        viewGlider.style.height = `${viewEl.offsetHeight}px`;
        viewGlider.style.opacity = '1';
      }
    };

    syncGliders();
    window.addEventListener('resize', syncGliders);
    return () => window.removeEventListener('resize', syncGliders);
  }, [severityFilter, viewMode]);

  // IntersectionObserver scroll-animation fallback when CSS view() timelines are unsupported
  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      reduceEffects ||
      !window.matchMedia('(prefers-reduced-motion: no-preference)').matches ||
      (typeof CSS !== 'undefined' &&
        CSS.supports('(animation-timeline: view()) and (animation-range: entry)'))
    ) {
      return undefined;
    }

    const root = viewMode === 'table' ? tableRegionRef.current : null;
    const container = viewMode === 'table' ? tableRegionRef.current : feedGridRef.current;
    if (!container) return undefined;

    const items = Array.from(container.querySelectorAll('[data-scroll-item]'));
    if (items.length === 0) return undefined;

    items.forEach((el) => {
      el.classList.add(styles.scrollFallbackItem);
    });

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add(styles.scrollFallbackVisible);
          } else {
            entry.target.classList.remove(styles.scrollFallbackVisible);
          }
        }
      },
      { root, threshold: 0.1 }
    );

    items.forEach((el) => observer.observe(el));

    return () => {
      observer.disconnect();
      items.forEach((el) => {
        el.classList.remove(styles.scrollFallbackItem, styles.scrollFallbackVisible);
      });
    };
  }, [events, viewMode, reduceEffects]);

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

  const hasActiveFilters = Boolean(severityFilter || categoryFilter || ipFilter || search);

  const handleExportCsv = () => {
    const params = buildFilterParams(false, search);
    const base = import.meta.env.VITE_API_BASE_URL || '';
    window.open(`${base}/api/events/export?${params.toString()}`, '_blank', 'noopener');
    pushToast({
      type: 'info',
      title: 'CSV export started',
      message: hasActiveFilters ? 'Filtered detection export opened' : 'Full detection export opened',
    });
  };

  const clearFilters = () => {
    setSeverityFilter('');
    setCategoryFilter('');
    setIpFilter('');
    setSearch('');
    setSearchParams({});
    setPage(1);
  };

  const openInspectorFor = useCallback(
    (evt) => {
      if (!evt?.event_id) return;
      setSelectedEvent(evt);
      navigateWithTransition(
        navigate,
        `/events/${encodeURIComponent(evt.event_id)}${location.search}`,
        { direction: routeEventId ? 'sibling' : 'forward', currentPath: location.pathname }
      );
    },
    [navigate, location.pathname, location.search, routeEventId]
  );

  const stepInspectorTo = useCallback(
    (evt) => {
      if (!evt?.event_id) return;
      setSelectedEvent(evt);
      navigate(`/events/${encodeURIComponent(evt.event_id)}${location.search}`);
    },
    [navigate, location.search]
  );

  const closeInspector = useCallback(() => {
    setSelectedEvent(null);
    if (routeEventId) {
      navigateWithTransition(navigate, `/events${location.search}`, {
        direction: 'back',
        currentPath: location.pathname,
      });
    }
  }, [navigate, location.pathname, location.search, routeEventId]);

  const selectedIndex = selectedEvent
    ? events.findIndex((e) => e.event_id === selectedEvent.event_id)
    : -1;

  const handleOpenRelated = async (eventId) => {
    const existing = events.find((e) => e.event_id === eventId);
    if (existing) {
      stepInspectorTo(existing);
      return;
    }
    try {
      const fetched = await apiRequest(`/api/events/${encodeURIComponent(eventId)}`);
      if (fetched) stepInspectorTo(fetched);
    } catch {
      pushToast({ type: 'warning', title: 'Related event unavailable' });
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
          <h1 className={styles.pageHeading}>Events Explorer</h1>
          <p style={{ fontSize: '0.86rem', color: 'var(--color-text-secondary)', marginTop: '2px' }}>
            Search, filter, export, and inspect captured payload detections.
          </p>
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
            <span ref={sevGliderRef} className={styles.sevGlider} aria-hidden="true" />
            {SEVERITY_OPTIONS.map((opt) => {
              const active = severityFilter === opt.value;
              const pillKey = opt.value || '__all__';
              return (
                <button
                  key={opt.label}
                  ref={(el) => {
                    sevPillRefs.current[pillKey] = el;
                  }}
                  type="button"
                  aria-pressed={active}
                  className={[styles.sevPill, active ? styles.sevPillActive : ''].filter(Boolean).join(' ')}
                  onClick={() => {
                    setSeverityFilter(opt.value);
                    if (urlSeverity) {
                      const next = new URLSearchParams(searchParams);
                      if (opt.value) {
                        next.set('severity', opt.value);
                      } else {
                        next.delete('severity');
                      }
                      setSearchParams(next);
                    }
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
            <span ref={viewGliderRef} className={styles.viewGlider} aria-hidden="true" />
            <button
              ref={(el) => {
                viewBtnRefs.current.table = el;
              }}
              type="button"
              aria-pressed={viewMode === 'table'}
              className={[styles.viewBtn, viewMode === 'table' ? styles.viewBtnActive : ''].filter(Boolean).join(' ')}
              onClick={() => setViewMode('table')}
            >
              <Table2 size={14} /> Table
            </button>
            <button
              ref={(el) => {
                viewBtnRefs.current.feed = el;
              }}
              type="button"
              aria-pressed={viewMode === 'feed'}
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
              aria-label="Search events by IP, path, category, method, or detection reason"
              placeholder="Search IP, path, category, method, severity, or reason..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  fetchEvents(search);
                }
              }}
              leftIcon={<Search size={15} />}
              rightElement={
                search ? (
                  <button
                    type="button"
                    aria-label="Clear search query"
                    onClick={() => {
                      setSearch('');
                      setPage(1);
                      fetchEvents('');
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: 'var(--color-text-muted)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      padding: '2px',
                      cursor: 'pointer',
                    }}
                  >
                    <X size={14} />
                  </button>
                ) : null
              }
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
              const val = e.target.value;
              setCategoryFilter(val);
              if (urlCategory) {
                const next = new URLSearchParams(searchParams);
                if (val) next.set('attack_category', val);
                else next.delete('attack_category');
                setSearchParams(next);
              }
              setPage(1);
            }}
          >
            {CATEGORY_OPTIONS.map((cat) => (
              <option key={cat.value} value={cat.value}>
                {cat.label}
              </option>
            ))}
          </select>

          <div className={styles.sortGroup}>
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
              <option value="timestamp:desc">Timestamp (Newest)</option>
              <option value="timestamp:asc">Timestamp (Oldest)</option>
              <option value="confidence:desc">Confidence (High → Low)</option>
              <option value="confidence:asc">Confidence (Low → High)</option>
              <option value="severity:desc">Severity (Critical → Low)</option>
              <option value="severity:asc">Severity (Low → Critical)</option>
            </select>
            <button
              type="button"
              className={styles.sortDirBtn}
              onClick={() => {
                setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
                setPage(1);
              }}
              aria-label={`Toggle sort direction (currently ${sortDir === 'desc' ? 'descending' : 'ascending'})`}
              title={sortDir === 'desc' ? 'Descending (click to flip)' : 'Ascending (click to flip)'}
            >
              <ArrowDown
                size={14}
                className={[styles.sortArrow, sortDir === 'asc' ? styles.sortArrowAsc : '']
                  .filter(Boolean)
                  .join(' ')}
              />
            </button>
          </div>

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
            ref={tableRegionRef}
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
                  const sevKey = String(evt.severity || 'low').toLowerCase();
                  return (
                    <tr
                      key={evt.event_id}
                      data-scroll-item
                      className={[
                        styles.tableRow,
                        isSelected ? styles.tableRowSelected : '',
                        isLiveNew ? styles.tableRowLive : '',
                        isLiveNew ? styles[`liveSev-${sevKey}`] || '' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      onClick={() => openInspectorFor(evt)}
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
                          onClick={() => openInspectorFor(evt)}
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
        <div ref={feedGridRef} className={styles.feedGrid}>
          {events.map((evt) => {
            const confPct = Math.round((evt.confidence || 0) * 100);
            const firstReason = truncate(
              evt.detection_reasons?.[0] || 'Signature / heuristic match',
              110
            );
            const isLiveNew = liveEventIds.has(evt.event_id);
            const sevKey = String(evt.severity || 'low').toLowerCase();
            return (
              <button
                key={evt.event_id}
                type="button"
                data-scroll-item
                className={[
                  styles.feedCard,
                  isLiveNew ? styles.feedCardLive : '',
                  isLiveNew ? styles[`liveSev-${sevKey}`] || '' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={() => openInspectorFor(evt)}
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
        onClose={closeInspector}
        hasPrev={selectedIndex > 0}
        hasNext={selectedIndex >= 0 && selectedIndex < events.length - 1}
        onPrev={() => selectedIndex > 0 && stepInspectorTo(events[selectedIndex - 1])}
        onNext={() =>
          selectedIndex >= 0 &&
          selectedIndex < events.length - 1 &&
          stepInspectorTo(events[selectedIndex + 1])
        }
        onSelectRelated={handleOpenRelated}
        onFilterByIp={(ip) => {
          setIpFilter(ip);
          setPage(1);
          if (routeEventId) {
            navigateWithTransition(navigate, `/events?source_ip=${encodeURIComponent(ip)}`, {
              direction: 'back',
              currentPath: location.pathname,
            });
          }
        }}
      />
    </div>
  );
}
