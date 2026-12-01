// ── EventsPage.jsx ─────────────────────────────────────────
// Searchable, filterable Space-Arcade SOC events explorer with 3D Core & Motion pops

import { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import { apiRequest } from '../../services/api';
import { useEventStream } from '../../hooks/useEventStream';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { CyberCore3D } from '../../components/3d/CyberCore3D';
import {
  LaserHorizonRule,
  PixelStarship,
  RetroIconBox,
  TwinkleSparkle,
} from '../../components/space/SpaceArcadeOrnaments';
import {
  Search,
  RefreshCw,
  Terminal,
  Eye,
  Download,
  LayoutGrid,
  Table2,
  Radio,
  X,
} from 'lucide-react';
import { EventInspectorModal } from './EventInspectorModal';
import styles from './EventsPage.module.css';

const SEVERITY_OPTIONS = [
  { value: '', label: 'All', color: '#DCE5F4' },
  { value: 'critical', label: 'Critical', color: '#FF38B8' },
  { value: 'high', label: 'High', color: '#FF6B00' },
  { value: 'medium', label: 'Medium', color: '#00EEFF' },
  { value: 'low', label: 'Low', color: '#38FF66' },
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

function getSeverityBadgeVariant(severity) {
  switch (severity?.toLowerCase()) {
    case 'critical': return 'danger';
    case 'high': return 'warning';
    case 'medium': return 'info';
    case 'low': return 'success';
    default: return 'default';
  }
}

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
  const [loading, setLoading] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [pendingNewCount, setPendingNewCount] = useState(0);
  const [liveEventIds, setLiveEventIds] = useState(() => new Set());
  const seenIdsRef = useRef(new Set());
  const highlightTimersRef = useRef(new Map());

  // Sync URL query params (e.g. from CommandPalette or AttackersPage)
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
    try {
      const params = buildFilterParams(true);
      const res = await apiRequest(`/api/events?${params.toString()}`);
      const fetched = res.events || [];
      for (const evt of fetched) {
        if (evt?.event_id) seenIdsRef.current.add(evt.event_id);
      }
      if (seenIdsRef.current.size > 1000) {
        const recent = Array.from(seenIdsRef.current).slice(-500);
        seenIdsRef.current = new Set(recent);
      }
      setEvents(fetched);
      setTotal(res.total || 0);
      if (page === 1 && sortBy === 'timestamp' && sortDir === 'desc') {
        setPendingNewCount(0);
      }
    } catch (err) {
      console.error('Failed to fetch events:', err);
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
        const recent = Array.from(seenIdsRef.current).slice(-500);
        seenIdsRef.current = new Set(recent);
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
    toast.success('Exporting filtered events as CSV');
  };

  const hasActiveFilters = Boolean(severityFilter || categoryFilter || ipFilter || search);

  const clearFilters = () => {
    setSeverityFilter('');
    setCategoryFilter('');
    setIpFilter('');
    setSearch('');
    setSearchParams({});
    setPage(1);
    toast('Filters cleared');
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
    } catch (err) {
      console.error('Failed to load related event:', err);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const streamLabel = !liveEnabled
    ? 'Paused'
    : streamStatus === 'connected'
      ? 'Stream Active'
      : streamStatus === 'reconnecting'
        ? 'Reconnecting'
        : streamStatus === 'unauthorized'
          ? 'Auth Required'
          : 'Connecting';

  const pulseClass = !liveEnabled
    ? styles.pulseDotPaused
    : streamStatus === 'connected'
      ? styles.pulseDotLive
      : styles.pulseDotConnecting;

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
      {/* Space Command Hero with 3D Defense Core */}
      <motion.header
        className={styles.heroBanner}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 300, damping: 24 }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
          <CyberCore3D size={76} />
          <div className={styles.heroTitleGroup}>
            <span className={styles.heroEyebrow}>
              <PixelStarship size={20} />
              <span className={`${styles.pulseDot} ${pulseClass}`} aria-hidden="true" />
              THREAT TELEMETRY STREAM
              <span
                className={`${styles.streamBadge} ${
                  !liveEnabled || streamStatus !== 'connected' ? styles.streamBadgeMuted : ''
                }`}
              >
                {streamLabel}
              </span>
            </span>
            <div className={styles.heroTitleRow}>
              <TwinkleSparkle size={16} />
              <h2 className={`${styles.heroTitle} hud-title-text`}>EVENTS EXPLORER</h2>
              <TwinkleSparkle alt size={16} />
            </div>
            <p className={styles.heroSubtitle}>
              Inspect attack payloads, correlate attacker IPs, and triage live honeypot detections.
            </p>
          </div>
        </div>

        <div className={styles.heroActions}>
          <Button
            variant={liveEnabled ? 'primary' : 'outline'}
            size="sm"
            onClick={() => {
              setLiveEnabled((v) => !v);
              toast(liveEnabled ? 'Live radar paused' : 'Live radar resumed');
            }}
            leftIcon={<Radio size={14} strokeWidth={2.5} />}
          >
            {liveEnabled ? 'Live: On' : 'Live: Off'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            leftIcon={<Download size={14} strokeWidth={2.5} />}
          >
            Export CSV
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              fetchEvents();
              toast.success('Event stream refreshed');
            }}
            leftIcon={<RefreshCw size={14} strokeWidth={2.5} className={loading ? 'spinner' : ''} />}
          >
            Refresh
          </Button>
        </div>
      </motion.header>

      <LaserHorizonRule />

      {/* Severity Quick Pills + View Mode Switcher */}
      <div className={styles.toolbarRow}>
        <div className={styles.severityPills} role="group" aria-label="Filter by severity">
          {SEVERITY_OPTIONS.map((opt) => {
            const active = severityFilter === opt.value;
            return (
              <motion.button
                key={opt.label}
                type="button"
                whileHover={{ y: -2, scale: 1.04 }}
                whileTap={{ scale: 0.93 }}
                transition={{ type: 'spring', stiffness: 520, damping: 22 }}
                className={`${styles.sevPill} ${active ? styles.sevPillActive : ''}`}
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
                {opt.label}
              </motion.button>
            );
          })}
        </div>

        <div className={styles.viewToggle} role="group" aria-label="Layout view mode">
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            className={`${styles.viewBtn} ${viewMode === 'table' ? styles.viewBtnActive : ''}`}
            onClick={() => setViewMode('table')}
          >
            <Table2 size={14} strokeWidth={2.5} /> Table
          </motion.button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            className={`${styles.viewBtn} ${viewMode === 'feed' ? styles.viewBtnActive : ''}`}
            onClick={() => setViewMode('feed')}
          >
            <LayoutGrid size={14} strokeWidth={2.5} /> Cards
          </motion.button>
        </div>
      </div>

      {/* Filters Bar */}
      <Card className={styles.filterCard}>
        <div className={styles.searchWrap}>
          <Input
            placeholder="Search by IP, path, or detection reason..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            leftIcon={<Search size={16} strokeWidth={2.5} />}
          />
        </div>

        {ipFilter && (
          <span className={styles.ipChip}>
            IP: {ipFilter}
            <button
              type="button"
              aria-label="Clear IP filter"
              onClick={() => {
                setIpFilter('');
                setSearchParams({});
                setPage(1);
              }}
              style={{ background: 'none', border: 'none', display: 'inline-flex' }}
            >
              <X size={13} strokeWidth={2.5} />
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
      </Card>

      {pendingNewCount > 0 && (
        <motion.div
          className={styles.pendingBanner}
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
        >
          <span>
            {pendingNewCount} new live {pendingNewCount === 1 ? 'attack' : 'attacks'} captured while viewing this page.
          </span>
          <Button variant="secondary" size="sm" onClick={jumpToNewest}>
            Jump to Live Feed
          </Button>
        </motion.div>
      )}

      {/* Events Content (Table or Feed Cards) */}
      {events.length === 0 ? (
        <Card padding="none">
          <div className={styles.emptyState}>
            <RetroIconBox tone="gold" size="lg">
              <Terminal size={26} strokeWidth={2.5} />
            </RetroIconBox>
            <p style={{ fontWeight: 800, color: 'var(--black)' }}>
              No security events match your current filters.
            </p>
            {hasActiveFilters && (
              <Button variant="outline" size="sm" onClick={clearFilters}>
                Reset Filters
              </Button>
            )}
          </div>
        </Card>
      ) : viewMode === 'table' ? (
        <Card padding="none" style={{ overflow: 'hidden' }}>
          <div
            tabIndex={0}
            role="region"
            aria-labelledby="events-table-caption"
            className={styles.tableRegion}
          >
            <table className={styles.table}>
              <caption id="events-table-caption" className={styles.tableCaption}>
                Security events log
              </caption>
              <thead>
                <tr>
                  <th>Severity</th>
                  <th>Attack Category</th>
                  <th>Source IP</th>
                  <th>Method &amp; Target</th>
                  <th>Confidence</th>
                  <th>Timestamp</th>
                  <th>Inspect</th>
                </tr>
              </thead>
              <tbody>
                {events.map((evt, idx) => {
                  const confPct = Math.round((evt.confidence || 0) * 100);
                  const isSelected = selectedEvent?.event_id === evt.event_id;
                  const isLiveNew = liveEventIds.has(evt.event_id);
                  return (
                    <motion.tr
                      key={evt.event_id}
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.18, delay: Math.min(idx * 0.025, 0.28) }}
                      whileHover={{ x: 2 }}
                      className={`${styles.tableRow} ${isSelected ? styles.tableRowSelected : ''} ${isLiveNew ? styles.tableRowLive : ''}`}
                      onClick={() => setSelectedEvent(evt)}
                    >
                      <td
                        data-label="Severity"
                        className={`${styles.sevBarCell} ${getSeverityBarClass(evt.severity)}`}
                      >
                        <Badge variant={getSeverityBadgeVariant(evt.severity)} dot>
                          {evt.severity?.toUpperCase()}
                        </Badge>
                      </td>
                      <td data-label="Category">
                        <span className={styles.categoryTitle}>
                          {formatCategory(evt.attack_category)}
                        </span>
                        {isLiveNew && <span className={styles.liveTag}>LIVE</span>}
                      </td>
                      <td data-label="Source IP">
                        <code className={styles.ipCode}>{evt.source_ip}</code>
                      </td>
                      <td data-label="Request">
                        <span className={styles.methodTag}>{evt.method}</span>
                        <code className={styles.pathCode}>
                          {evt.path?.length > 42 ? `${evt.path.slice(0, 42)}…` : evt.path}
                        </code>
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
                          variant="outline"
                          size="sm"
                          onClick={() => setSelectedEvent(evt)}
                          leftIcon={<Eye size={14} strokeWidth={2.5} />}
                        >
                          Inspect
                        </Button>
                      </td>
                    </motion.tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <div className={styles.feedGrid}>
          {events.map((evt, idx) => {
            const confPct = Math.round((evt.confidence || 0) * 100);
            const firstReason = evt.detection_reasons?.[0] || 'Signature / heuristic match';
            const isLiveNew = liveEventIds.has(evt.event_id);
            return (
              <motion.button
                key={evt.event_id}
                type="button"
                initial={{ opacity: 0, y: 14, scale: 0.97 }}
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                viewport={{ once: true, amount: 0.1 }}
                whileHover={{ y: -3, scale: 1.015 }}
                whileTap={{ scale: 0.97 }}
                transition={{ type: 'spring', stiffness: 360, damping: 24, delay: Math.min(idx * 0.03, 0.25) }}
                className={`${styles.feedCard} ${isLiveNew ? styles.feedCardLive : ''}`}
                onClick={() => setSelectedEvent(evt)}
              >
                <div className={styles.feedCardTop}>
                  <Badge variant={getSeverityBadgeVariant(evt.severity)} dot>
                    {evt.severity?.toUpperCase()} · {confPct}%
                  </Badge>
                  <code className={styles.ipCode}>{evt.source_ip}</code>
                </div>

                <div>
                  <h2 className={styles.feedCardTitle}>
                    {formatCategory(evt.attack_category)}
                    {isLiveNew && <span className={styles.liveTag}>LIVE</span>}
                  </h2>
                </div>

                <div className={styles.feedCardPath}>
                  <strong>{evt.method}</strong> {evt.path}
                </div>

                <p className={styles.feedCardReason}>{firstReason}</p>

                <div className={styles.feedCardFooter}>
                  <span>{new Date(evt.timestamp).toLocaleString()}</span>
                  <span style={{ color: '#0B5FFF', fontWeight: 800 }}>
                    INSPECT →
                  </span>
                </div>
              </motion.button>
            );
          })}
        </div>
      )}

      {/* Pagination Controls */}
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

      {/* Immersive Forensic Event Inspector */}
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
          toast(`Filtered events by IP ${ip}`);
        }}
      />
    </div>
  );
}
