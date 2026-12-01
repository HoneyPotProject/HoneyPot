// ── AttackersPage.jsx ──────────────────────────────────────
// Observed Source IP registry in dark-first Space SOC layout.

import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Crosshair, RefreshCw, Users } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { navigateWithTransition } from '../../utils/viewTransition';
import { truncate } from '../../utils/formatters';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import {
  EmptyState,
  ErrorState,
  GlassPanel,
  Skeleton,
} from '../../components/primitives';
import styles from '../dashboard/DashboardPage.module.css';

export function AttackersPage() {
  const [sources, setSources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const fetchAttackers = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest('/api/attackers');
      setSources(res.sources || []);
    } catch (err) {
      setError(err.message || 'Failed to load observed source IPs.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) fetchAttackers();
    });
    return () => {
      active = false;
    };
  }, [fetchAttackers]);

  return (
    <div className={styles.page}>
      <div className={styles.compactHeader}>
        <div>
          <span className="hud-label">SOURCE TELEMETRY</span>
          <h1 className={styles.sectionMainTitle}>Observed Source IPs</h1>
          <p style={{ fontSize: '0.86rem', color: 'var(--color-text-secondary)', marginTop: '2px' }}>
            Aggregated event counts and recent activity grouped by observed source IP.
          </p>
        </div>

        <Button
          variant="primary"
          size="sm"
          onClick={fetchAttackers}
          leftIcon={<RefreshCw size={14} className={loading ? 'spinner' : ''} />}
        >
          Refresh
        </Button>
      </div>

      {error && (
        <ErrorState
          title="Unable to load observed source IPs"
          message={error}
          onRetry={fetchAttackers}
        />
      )}

      <GlassPanel padding="none" className={styles.tablePanel}>
        {loading && sources.length === 0 ? (
          <div style={{ padding: 'var(--space-5)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <Skeleton height="36px" />
            <Skeleton height="36px" />
            <Skeleton height="36px" />
          </div>
        ) : sources.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No observed source IPs yet"
            description="Source IP profiles will appear here once incoming requests are detected."
          />
        ) : (
          <div className={styles.tableWrap} role="region" aria-label="Observed source IP profiles">
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Observed Source IP</th>
                  <th>Total Events</th>
                  <th>Last Category</th>
                  <th>First Observed</th>
                  <th>Last Observed</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {sources.map((src) => (
                  <tr
                    key={src.source_ip}
                    className={styles.tableRow}
                    onClick={() =>
                      navigateWithTransition(
                        navigate,
                        `/attackers/${encodeURIComponent(src.source_ip)}`,
                        { direction: 'forward' }
                      )
                    }
                  >
                    <td>
                      <code className={styles.ipCode}>{src.source_ip}</code>
                    </td>
                    <td>
                      <Badge variant="primary">{src.total_events} events</Badge>
                    </td>
                    <td className={styles.catCell}>
                      {truncate(String(src.last_category || 'N/A').replace(/_/g, ' '), 40)}
                    </td>
                    <td className={styles.timeCell}>
                      {src.first_seen ? new Date(src.first_seen).toLocaleString() : 'N/A'}
                    </td>
                    <td className={styles.timeCell}>
                      {src.last_seen ? new Date(src.last_seen).toLocaleString() : 'N/A'}
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          navigateWithTransition(
                            navigate,
                            `/attackers/${encodeURIComponent(src.source_ip)}`,
                            { direction: 'forward' }
                          )
                        }
                        leftIcon={<Crosshair size={14} />}
                      >
                        Inspect IP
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
