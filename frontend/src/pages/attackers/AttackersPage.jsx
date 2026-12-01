// ── AttackersPage.jsx ──────────────────────────────────────
// Source IP intelligence and attacker profiles in Vernacular Web 90s style.

import { useState, useEffect, useCallback } from 'react';
import { apiRequest } from '../../services/api';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { RainbowRule, TwinkleSparkle } from '../../components/vernacular/VernacularOrnaments';
import { Users, RefreshCw } from 'lucide-react';
import styles from '../dashboard/DashboardPage.module.css';

export function AttackersPage() {
  const [sources, setSources] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchAttackers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest('/api/attackers');
      setSources(res.sources || []);
    } catch (err) {
      console.error('Failed to load attackers:', err);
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
      <section className={styles.welcome}>
        <div className={styles.welcomeText}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <TwinkleSparkle size={16} />
            <h2 className={styles.greeting}>Attacker Intelligence Registry</h2>
          </div>
          <p className={styles.subtitle}>
            Aggregated threat profiles grouped by observed intruder IP address.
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
      </section>

      <RainbowRule />

      <Card padding="none" className={styles.tableCard}>
        {sources.length === 0 ? (
          <div className={styles.empty}>
            <Users size={32} />
            <p style={{ fontWeight: 700 }}>No attacker source IPs observed yet.</p>
          </div>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Attacker Source IP</th>
                  <th>Total Attacks</th>
                  <th>Last Category</th>
                  <th>First Observed</th>
                  <th>Last Observed</th>
                </tr>
              </thead>
              <tbody>
                {sources.map((src) => (
                  <tr key={src.source_ip} className={styles.tableRow}>
                    <td>
                      <code
                        style={{
                          background: '#ECE8D8',
                          padding: '3px 7px',
                          border: '1px inset #808080',
                          fontFamily: 'var(--font-mono)',
                          fontWeight: 700,
                        }}
                      >
                        {src.source_ip}
                      </code>
                    </td>
                    <td>
                      <Badge variant="primary">{src.total_events} events</Badge>
                    </td>
                    <td>
                      <strong>{src.last_category || 'N/A'}</strong>
                    </td>
                    <td className={styles.updatedAt}>
                      {src.first_seen ? new Date(src.first_seen).toLocaleString() : 'N/A'}
                    </td>
                    <td className={styles.updatedAt}>
                      {src.last_seen ? new Date(src.last_seen).toLocaleString() : 'N/A'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
