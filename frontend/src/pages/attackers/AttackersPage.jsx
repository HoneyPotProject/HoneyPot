// ── AttackersPage.jsx ──────────────────────────────────────
// Source IP intelligence and attacker profiles

import { useState, useEffect } from 'react';
import { apiRequest } from '../../services/api';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Users, RefreshCw, Shield, AlertTriangle } from 'lucide-react';
import styles from '../dashboard/DashboardPage.module.css';

export function AttackersPage() {
  const [sources, setSources] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchAttackers = async () => {
    setLoading(true);
    try {
      const res = await apiRequest('/api/attackers');
      setSources(res.sources || []);
    } catch (err) {
      console.error('Failed to load attackers:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAttackers();
  }, []);

  return (
    <div className={styles.page}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ fontSize: '1.6rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '-0.02em' }}>
            Attacker Intelligence
          </h1>
          <p style={{ color: 'var(--text-faint)', fontSize: '0.9rem', marginTop: '2px' }}>
            Aggregated threat profiles grouped by source IP address.
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={fetchAttackers}
          leftIcon={<RefreshCw size={14} className={loading ? 'animate-spin' : ''} />}
        >
          Refresh
        </Button>
      </div>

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
                      <code style={{ background: 'var(--cream)', padding: '4px 8px', borderRadius: '4px', border: '1.5px solid var(--black)', fontWeight: 700 }}>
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
