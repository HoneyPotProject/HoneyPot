// ── AttackerDetailPage.jsx ────────────────────────────────
// Deep-link view for /attackers/:ip using existing /api/attackers/{ip} endpoints.

import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Eye, RefreshCw, ShieldAlert } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { navigateWithTransition } from '../../utils/viewTransition';
import { truncate } from '../../utils/formatters';
import { Button } from '../../components/ui/Button';
import {
  EmptyState,
  ErrorState,
  GlassPanel,
  SeverityBadge,
  Skeleton,
  StatCard,
} from '../../components/primitives';
import styles from '../dashboard/DashboardPage.module.css';

export function AttackerDetailPage() {
  const { ip } = useParams();
  const decodedIp = decodeURIComponent(ip || '');
  const navigate = useNavigate();

  const [profile, setProfile] = useState(null);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadProfile = useCallback(async () => {
    if (!decodedIp) return;
    setLoading(true);
    setError('');
    try {
      const [profRes, evtRes] = await Promise.all([
        apiRequest(`/api/attackers/${encodeURIComponent(decodedIp)}`),
        apiRequest(`/api/attackers/${encodeURIComponent(decodedIp)}/events?page=1&page_size=50`),
      ]);
      setProfile(profRes);
      setEvents(evtRes?.events || []);
    } catch (err) {
      setError(err.message || 'Unable to load observed source IP profile.');
    } finally {
      setLoading(false);
    }
  }, [decodedIp]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadProfile();
    });
    return () => {
      active = false;
    };
  }, [loadProfile]);

  return (
    <div className={styles.page}>
      <div className={styles.compactHeader}>
        <div>
          <span className="hud-label">OBSERVED SOURCE IP PROFILE</span>
          <h1 className={styles.sectionMainTitle}>{decodedIp}</h1>
          <p style={{ fontSize: '0.86rem', color: 'var(--color-text-secondary)', marginTop: '2px' }}>
            Historical events and observed category breakdown for this remote source address.
          </p>
        </div>

        <div className={styles.headerActions}>
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigateWithTransition(navigate, '/attackers', { direction: 'back' })}
            leftIcon={<ArrowLeft size={14} />}
          >
            All Sources
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={loadProfile}
            leftIcon={<RefreshCw size={14} className={loading ? 'spinner' : ''} />}
          >
            Refresh
          </Button>
        </div>
      </div>

      {error && (
        <ErrorState title="Failed to load source IP" message={error} onRetry={loadProfile} />
      )}

      {profile && (
        <section className={styles.grid12}>
          <div className={styles.col3}>
            <StatCard
              label="Total Events"
              value={profile.total_events ?? 0}
              subtitle={`Last: ${profile.last_category || 'N/A'}`}
              icon={ShieldAlert}
              tone="medium"
            />
          </div>
          <div className={styles.col8}>
            <GlassPanel className={styles.panelFull}>
              <span className="hud-label">SEVERITY &amp; CATEGORY COUNTS</span>
              <div className={styles.vectorGrid}>
                {Object.entries(profile.severity_counts || {}).map(([sev, count]) => (
                  <div key={sev} className={styles.vectorChip}>
                    <SeverityBadge severity={sev} />
                    <span className={styles.vectorCount}>{count}</span>
                  </div>
                ))}
                {Object.entries(profile.category_counts || {}).map(([cat, count]) => (
                  <div key={cat} className={styles.vectorChip}>
                    <span className={styles.vectorName}>{cat.replace(/_/g, ' ')}</span>
                    <span className={styles.vectorCount}>{count}</span>
                  </div>
                ))}
              </div>
            </GlassPanel>
          </div>
        </section>
      )}

      <GlassPanel padding="none" className={styles.tablePanel}>
        <div className={styles.tableTop}>
          <div>
            <span className="hud-label">CAPTURED REQUESTS</span>
            <h2 className={styles.panelTitle}>Events from {decodedIp}</h2>
          </div>
        </div>

        {loading && events.length === 0 ? (
          <div style={{ padding: 'var(--space-5)' }}><Skeleton height="120px" /></div>
        ) : events.length === 0 ? (
          <EmptyState
            title="No events found for this source IP"
            description="This source IP currently has no logged event entries."
          />
        ) : (
          <div className={styles.tableWrap} role="region" aria-label={`Events from ${decodedIp}`}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Severity</th>
                  <th>Category</th>
                  <th>Method &amp; Target</th>
                  <th>Timestamp</th>
                  <th>Inspect</th>
                </tr>
              </thead>
              <tbody>
                {events.map((evt) => (
                  <tr
                    key={evt.event_id}
                    className={styles.tableRow}
                    onClick={() =>
                      navigateWithTransition(
                        navigate,
                        `/events/${encodeURIComponent(evt.event_id)}`,
                        { direction: 'forward' }
                      )
                    }
                  >
                    <td><SeverityBadge severity={evt.severity} /></td>
                    <td className={styles.catCell}>
                      {truncate(String(evt.attack_category || 'unknown').replace(/_/g, ' '), 40)}
                    </td>
                    <td>
                      <span className={styles.methodTag}>{evt.method}</span>
                      <code className={styles.pathCode}>{truncate(evt.path || '/', 54)}</code>
                    </td>
                    <td className={styles.timeCell}>{new Date(evt.timestamp).toLocaleString()}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          navigateWithTransition(
                            navigate,
                            `/events/${encodeURIComponent(evt.event_id)}`,
                            { direction: 'forward' }
                          )
                        }
                        leftIcon={<Eye size={14} />}
                      >
                        Inspect
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </GlassPanel>
    </div>
  );
}
