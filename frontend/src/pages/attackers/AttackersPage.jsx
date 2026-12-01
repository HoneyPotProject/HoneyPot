// ── AttackersPage.jsx ──────────────────────────────────────
// Hostile Fleet Index & Attacker Profiles in Space-Arcade HUD aesthetic.

import { useState, useEffect, useCallback } from 'react';
import { apiRequest } from '../../services/api';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import {
  LaserHorizonRule,
  PixelLabel,
  PixelStarship,
  RetroIconBox,
  TwinkleSparkle,
} from '../../components/space/SpaceArcadeOrnaments';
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
          <div className={styles.welcomeTitleRow}>
            <PixelStarship size={24} />
            <RetroIconBox tone="pink" size="sm">
              <Users size={15} strokeWidth={2.5} />
            </RetroIconBox>
            <h2 className={`${styles.greeting} hud-title-text`}>HOSTILE FLEET INDEX</h2>
            <TwinkleSparkle alt size={16} />
            <PixelLabel>HOST.RADAR</PixelLabel>
          </div>
          <p className={styles.subtitle}>
            Aggregated threat profiles grouped by observed intruder IP address.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={fetchAttackers}
          leftIcon={<RefreshCw size={14} strokeWidth={2.5} className={loading ? 'spinner' : ''} />}
        >
          Refresh
        </Button>
      </section>

      <LaserHorizonRule />

      <Card padding="none" className={styles.tableCard}>
        {sources.length === 0 ? (
          <div className={styles.empty}>
            <RetroIconBox tone="cyan" size="lg">
              <Users size={26} strokeWidth={2.5} />
            </RetroIconBox>
            <p style={{ fontWeight: 800, color: 'var(--black)' }}>
              No attacker source IPs observed yet.
            </p>
          </div>
        ) : (
          <div className={styles.tableWrap} role="region" aria-label="Attacker profiles table">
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
                      <code className={styles.ipCode}>{src.source_ip}</code>
                    </td>
                    <td>
                      <Badge variant="primary">{src.total_events} events</Badge>
                    </td>
                    <td>
                      <strong style={{ textTransform: 'uppercase', fontSize: '0.84rem' }}>
                        {src.last_category?.replace(/_/g, ' ') || 'N/A'}
                      </strong>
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
