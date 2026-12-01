// ── AttackersPage.jsx ──────────────────────────────────────
// Hostile Fleet Index with 3D Threat Globe & click-to-filter navigation.

import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import { apiRequest } from '../../services/api';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ThreatGlobe3D } from '../../components/3d/ThreatGlobe3D';
import {
  LaserHorizonRule,
  PixelLabel,
  PixelStarship,
  RetroIconBox,
  TwinkleSparkle,
} from '../../components/space/SpaceArcadeOrnaments';
import { Users, RefreshCw, Crosshair } from 'lucide-react';
import styles from '../dashboard/DashboardPage.module.css';

export function AttackersPage() {
  const [sources, setSources] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  const fetchAttackers = useCallback(async (manual = false) => {
    setLoading(true);
    try {
      const res = await apiRequest('/api/attackers');
      setSources(res.sources || []);
      if (manual) toast.success('Hostile fleet index updated');
    } catch (err) {
      console.error('Failed to load attackers:', err);
      if (manual) toast.error('Failed to refresh attackers');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) fetchAttackers(false);
    });
    return () => {
      active = false;
    };
  }, [fetchAttackers]);

  return (
    <div className={styles.page}>
      <motion.section
        className={styles.welcome}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 300, damping: 24 }}
      >
        <div className={styles.welcomeLeft}>
          <ThreatGlobe3D size={115} activeCount={sources.length} />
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
              Aggregated threat profiles grouped by observed intruder IP. Click any row to lock onto its events!
            </p>
          </div>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => fetchAttackers(true)}
          leftIcon={<RefreshCw size={14} strokeWidth={2.5} className={loading ? 'spinner' : ''} />}
        >
          Refresh
        </Button>
      </motion.section>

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
                  <th>Target</th>
                </tr>
              </thead>
              <tbody>
                {sources.map((src, idx) => (
                  <motion.tr
                    key={src.source_ip}
                    className={styles.tableRow}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.2, delay: Math.min(idx * 0.03, 0.3) }}
                    whileHover={{ x: 2 }}
                    onClick={() => navigate(`/events?source_ip=${encodeURIComponent(src.source_ip)}`)}
                  >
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
                    <td onClick={(e) => e.stopPropagation()}>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => navigate(`/events?source_ip=${encodeURIComponent(src.source_ip)}`)}
                        leftIcon={<Crosshair size={14} strokeWidth={2.5} />}
                      >
                        Track IP
                      </Button>
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
