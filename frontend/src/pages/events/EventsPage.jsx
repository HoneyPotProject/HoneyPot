// ── EventsPage.jsx ─────────────────────────────────────────
// Searchable, filterable security events explorer

import { useState, useEffect, useCallback } from 'react';
import { apiRequest } from '../../services/api';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Search, Filter, RefreshCw, Terminal, Eye } from 'lucide-react';
import styles from '../dashboard/DashboardPage.module.css';

export function EventsPage() {
  const [events, setEvents] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);
  const [severityFilter, setSeverityFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState(null);

  const fetchEvents = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        page_size: String(pageSize),
        sort_by: 'timestamp',
        sort_dir: 'desc',
      });
      if (severityFilter) params.append('severity', severityFilter);
      if (categoryFilter) params.append('attack_category', categoryFilter);
      if (search) params.append('search', search);

      const res = await apiRequest(`/api/events?${params.toString()}`);
      setEvents(res.events || []);
      setTotal(res.total || 0);
    } catch (err) {
      console.error('Failed to fetch events:', err);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, severityFilter, categoryFilter, search]);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  const getSeverityBadgeVariant = (severity) => {
    switch (severity?.toLowerCase()) {
      case 'critical': return 'danger';
      case 'high': return 'warning';
      case 'medium': return 'info';
      default: return 'neutral';
    }
  };

  return (
    <div className={styles.page}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ fontSize: '1.6rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '-0.02em' }}>
            Events Explorer
          </h1>
          <p style={{ color: 'var(--text-faint)', fontSize: '0.9rem', marginTop: '2px' }}>
            Browse, filter, and inspect detailed attack payloads.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={fetchEvents}
          leftIcon={<RefreshCw size={14} className={loading ? 'animate-spin' : ''} />}
        >
          Refresh
        </Button>
      </div>

      {/* Filters Bar */}
      <Card style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ flex: '1 1 240px' }}>
          <Input
            placeholder="Search by IP, path, or reason..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            leftIcon={<Search size={16} />}
          />
        </div>

        <select
          value={severityFilter}
          onChange={(e) => {
            setSeverityFilter(e.target.value);
            setPage(1);
          }}
          style={{
            padding: '8px 12px',
            border: '2px solid var(--black)',
            borderRadius: '4px',
            fontWeight: 700,
            background: 'var(--cream-dark)',
            fontSize: '0.85rem',
          }}
        >
          <option value="">All Severities</option>
          <option value="critical">Critical</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>

        <select
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            setPage(1);
          }}
          style={{
            padding: '8px 12px',
            border: '2px solid var(--black)',
            borderRadius: '4px',
            fontWeight: 700,
            background: 'var(--cream-dark)',
            fontSize: '0.85rem',
          }}
        >
          <option value="">All Categories</option>
          <option value="sql_injection">SQL Injection</option>
          <option value="xss">XSS</option>
          <option value="path_traversal">Path Traversal</option>
          <option value="command_injection">Command Injection</option>
          <option value="directory_enumeration">Directory Enumeration</option>
          <option value="brute_force">Brute Force</option>
          <option value="suspicious_request">Suspicious Request</option>
        </select>

        <span style={{ fontSize: '0.85rem', fontWeight: 700, marginLeft: 'auto' }}>
          Total: {total} events
        </span>
      </Card>

      {/* Events Table */}
      <Card padding="none" className={styles.tableCard}>
        {events.length === 0 ? (
          <div className={styles.empty}>
            <Terminal size={32} />
            <p style={{ fontWeight: 700 }}>No security events match your filters.</p>
          </div>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Severity</th>
                  <th>Category</th>
                  <th>Source IP</th>
                  <th>Method & Target</th>
                  <th>Timestamp</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {events.map((evt) => (
                  <tr key={evt.event_id} className={styles.tableRow}>
                    <td>
                      <Badge variant={getSeverityBadgeVariant(evt.severity)}>
                        {evt.severity?.toUpperCase()}
                      </Badge>
                    </td>
                    <td><strong>{evt.attack_category}</strong></td>
                    <td>
                      <code style={{ background: 'var(--cream)', padding: '2px 6px', borderRadius: '4px', border: '1px solid var(--black)' }}>
                        {evt.source_ip}
                      </code>
                    </td>
                    <td>
                      <span style={{ fontWeight: 700, marginRight: '6px' }}>{evt.method}</span>
                      <code style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                        {evt.path?.length > 40 ? evt.path.slice(0, 40) + '...' : evt.path}
                      </code>
                    </td>
                    <td className={styles.updatedAt}>
                      {new Date(evt.timestamp).toLocaleString()}
                    </td>
                    <td>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setSelectedEvent(evt)}
                        leftIcon={<Eye size={14} />}
                      >
                        View
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Pagination Controls */}
      {total > pageSize && (
        <div style={{ display: 'flex', justifyContent: 'center', gap: '10px' }}>
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            Previous
          </Button>
          <span style={{ display: 'flex', alignItems: 'center', fontWeight: 700 }}>
            Page {page} of {Math.ceil(total / pageSize)}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= Math.ceil(total / pageSize)}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      )}

      {/* Detail Modal */}
      {selectedEvent && (
        <Modal
          isOpen={Boolean(selectedEvent)}
          onClose={() => setSelectedEvent(null)}
          title={`Event Details: ${selectedEvent.attack_category}`}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '0.9rem' }}>
            <div>
              <strong>Event ID:</strong> <code>{selectedEvent.event_id}</code>
            </div>
            <div>
              <strong>Source IP:</strong> <code>{selectedEvent.source_ip}</code>
            </div>
            <div>
              <strong>HTTP Request:</strong>{' '}
              <code style={{ wordBreak: 'break-all' }}>{selectedEvent.method} {selectedEvent.path}</code>
            </div>
            <div>
              <strong>Severity:</strong>{' '}
              <Badge variant={getSeverityBadgeVariant(selectedEvent.severity)}>
                {selectedEvent.severity} ({Math.round((selectedEvent.confidence || 0) * 100)}% confidence)
              </Badge>
            </div>
            <div>
              <strong>Detection Reasons:</strong>
              <ul style={{ margin: '6px 0 0 16px', padding: 0 }}>
                {(selectedEvent.detection_reasons || []).map((reason, idx) => (
                  <li key={idx}>{reason}</li>
                ))}
              </ul>
            </div>
            <div>
              <strong>Evidence Payload:</strong>
              <pre
                style={{
                  background: 'var(--black)',
                  color: 'var(--lime, #4ade80)',
                  padding: '12px',
                  borderRadius: '6px',
                  overflowX: 'auto',
                  fontSize: '0.8rem',
                  maxHeight: '180px',
                  marginTop: '6px',
                }}
              >
                {JSON.stringify(selectedEvent.evidence, null, 2)}
              </pre>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
