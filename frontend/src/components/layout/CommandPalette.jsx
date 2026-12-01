// ── CommandPalette.jsx ────────────────────────────────────
// Pure client-side Cmd/Ctrl+K palette using native <dialog>.

import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Cpu,
  Crosshair,
  Flame,
  LayoutDashboard,
  Search,
  ShieldAlert,
  Sparkles,
  Users,
} from 'lucide-react';
import { useEffects } from '../../hooks/useEffects';
import { navigateWithTransition } from '../../utils/viewTransition';
import styles from './CommandPalette.module.css';

const IP_PATTERN = /^(?:\d{1,3}\.){3}\d{1,3}$|^[0-9a-fA-F:]{3,}$/;

function fuzzyMatch(query, text) {
  if (!query) return true;
  const q = query.toLowerCase().trim();
  const target = text.toLowerCase();
  if (target.includes(q)) return true;
  let qi = 0;
  for (let i = 0; i < target.length && qi < q.length; i += 1) {
    if (target[i] === q[qi]) qi += 1;
  }
  return qi === q.length;
}

export function CommandPalette({ isOpen, onClose }) {
  const dialogRef = useRef(null);
  const inputRef = useRef(null);
  const navigate = useNavigate();
  const { reduceEffects, toggleReduceEffects } = useEffects();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (isOpen && !dialog.open) {
      dialog.showModal();
      requestAnimationFrame(() => inputRef.current?.focus());
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  // Bounding-rect light-dismiss fallback when closedBy is unsupported
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };
    const onDown = (e) => { pressedOutside = isOutside(e); };
    const onUp = (e) => {
      if (pressedOutside && isOutside(e)) onClose();
      pressedOutside = false;
    };
    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, [onClose]);

  const commands = useMemo(() => {
    const base = [
      {
        id: 'nav-dashboard',
        group: 'Navigation',
        label: 'Dashboard Overview',
        hint: '/dashboard',
        icon: LayoutDashboard,
        run: () => navigateWithTransition(navigate, '/dashboard'),
      },
      {
        id: 'nav-live',
        group: 'Navigation',
        label: 'Live Monitoring Stream',
        hint: '/dashboard#live-stream',
        icon: Activity,
        run: () => navigateWithTransition(navigate, '/dashboard#live-stream'),
      },
      {
        id: 'nav-events',
        group: 'Navigation',
        label: 'Events Explorer',
        hint: '/events',
        icon: ShieldAlert,
        run: () => navigateWithTransition(navigate, '/events'),
      },
      {
        id: 'nav-attackers',
        group: 'Navigation',
        label: 'Observed Source IPs',
        hint: '/attackers',
        icon: Users,
        run: () => navigateWithTransition(navigate, '/attackers'),
      },
      {
        id: 'nav-analytics',
        group: 'Navigation',
        label: 'Vector Analytics',
        hint: '/dashboard#analytics',
        icon: BarChart3,
        run: () => navigateWithTransition(navigate, '/dashboard#analytics'),
      },
      {
        id: 'nav-system',
        group: 'Navigation',
        label: 'System Telemetry',
        hint: '/dashboard#system',
        icon: Cpu,
        run: () => navigateWithTransition(navigate, '/dashboard#system'),
      },
      {
        id: 'sev-critical',
        group: 'Severity Filters',
        label: 'Filter Events: Critical Severity',
        hint: 'critical',
        icon: Flame,
        run: () => navigateWithTransition(navigate, '/events?severity=critical'),
      },
      {
        id: 'sev-high',
        group: 'Severity Filters',
        label: 'Filter Events: High Severity',
        hint: 'high',
        icon: Flame,
        run: () => navigateWithTransition(navigate, '/events?severity=high'),
      },
      {
        id: 'sev-medium',
        group: 'Severity Filters',
        label: 'Filter Events: Medium Severity',
        hint: 'medium',
        icon: Flame,
        run: () => navigateWithTransition(navigate, '/events?severity=medium'),
      },
      {
        id: 'sev-low',
        group: 'Severity Filters',
        label: 'Filter Events: Low Severity',
        hint: 'low',
        icon: Flame,
        run: () => navigateWithTransition(navigate, '/events?severity=low'),
      },
      {
        id: 'pref-effects',
        group: 'Preferences',
        label: reduceEffects ? 'Enable Visual Effects (Blur & 3D)' : 'Reduce Visual Effects',
        hint: 'in-memory',
        icon: Sparkles,
        run: () => toggleReduceEffects(),
      },
    ];

    const trimmed = query.trim();
    const filtered = base.filter((c) => fuzzyMatch(trimmed, `${c.label} ${c.hint} ${c.group}`));

    if (trimmed && IP_PATTERN.test(trimmed)) {
      filtered.unshift({
        id: `ip-jump-${trimmed}`,
        group: 'Source IP Lookup',
        label: `Filter events by observed source IP ${trimmed}`,
        hint: trimmed,
        icon: Crosshair,
        run: () => navigateWithTransition(navigate, `/events?source_ip=${encodeURIComponent(trimmed)}`),
      });
    }

    return filtered;
  }, [navigate, query, reduceEffects, toggleReduceEffects]);

  const safeIndex = Math.min(activeIndex, Math.max(0, commands.length - 1));

  const execute = (item) => {
    if (!item) return;
    item.run();
    setQuery('');
    setActiveIndex(0);
    onClose();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => (commands.length ? (i + 1) % commands.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => (commands.length ? (i - 1 + commands.length) % commands.length : 0));
    } else if (e.key === 'Enter' && commands[safeIndex]) {
      e.preventDefault();
      execute(commands[safeIndex]);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      closedby="any"
      onClose={() => {
        setQuery('');
        setActiveIndex(0);
        if (isOpen) onClose();
      }}
      aria-label="Command palette"
    >
      <div className={styles.header}>
        <Search size={16} className={styles.searchIcon} aria-hidden="true" />
        <input
          ref={inputRef}
          type="search"
          className={styles.input}
          placeholder="Jump to page, severity, or type an observed source IP..."
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={handleKeyDown}
          aria-label="Command search"
        />
        <button type="button" className={styles.escBadge} onClick={onClose}>
          ESC
        </button>
      </div>

      <div className={styles.list} role="listbox" aria-label="Available commands">
        {commands.length === 0 ? (
          <div className={styles.empty}>
            No commands match &ldquo;{query}&rdquo;. Enter a valid IPv4/IPv6 to jump to source IP events.
          </div>
        ) : (
          commands.map((cmd, idx) => {
            const Icon = cmd.icon;
            const prevGroup = idx > 0 ? commands[idx - 1].group : null;
            const showGroup = cmd.group !== prevGroup;
            const isActive = idx === safeIndex;

            return (
              <div key={cmd.id}>
                {showGroup && <div className={styles.groupLabel}>{cmd.group}</div>}
                <button
                  type="button"
                  role="option"
                  aria-selected={isActive}
                  className={[styles.item, isActive ? styles.itemActive : ''].filter(Boolean).join(' ')}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => execute(cmd)}
                >
                  <span className={styles.itemLeft}>
                    <Icon size={15} className={styles.itemIcon} aria-hidden="true" />
                    <span>{cmd.label}</span>
                  </span>
                  <span className={styles.itemHint}>{cmd.hint}</span>
                </button>
              </div>
            );
          })
        )}
      </div>
    </dialog>
  );
}
