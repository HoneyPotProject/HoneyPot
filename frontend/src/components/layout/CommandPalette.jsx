// ── CommandPalette.jsx ────────────────────────────────────
// Pure client-side Cmd/Ctrl+K palette wired to TOP_LEVEL_ROUTES.

import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Crosshair,
  Flame,
  Radar,
  Search,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { useEffects } from '../../hooks/useEffects';
import { TOP_LEVEL_ROUTES } from '../../config/routeConfig';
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
  const location = useLocation();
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
    const navCmds = TOP_LEVEL_ROUTES.map((r) => ({
      id: `nav-${r.id}`,
      group: 'Navigation',
      label: r.label,
      hint: r.to,
      icon: r.Icon,
      run: () => navigateWithTransition(navigate, r.to, { currentPath: location.pathname }),
    }));

    const base = [
      ...navCmds,
      {
        id: 'sev-critical',
        group: 'Severity Filters',
        label: 'Filter Events: Critical Severity',
        hint: 'critical',
        icon: Flame,
        run: () => navigateWithTransition(navigate, '/events?severity=critical', { currentPath: location.pathname }),
      },
      {
        id: 'sev-high',
        group: 'Severity Filters',
        label: 'Filter Events: High Severity',
        hint: 'high',
        icon: Flame,
        run: () => navigateWithTransition(navigate, '/events?severity=high', { currentPath: location.pathname }),
      },
      {
        id: 'sev-medium',
        group: 'Severity Filters',
        label: 'Filter Events: Medium Severity',
        hint: 'medium',
        icon: Flame,
        run: () => navigateWithTransition(navigate, '/events?severity=medium', { currentPath: location.pathname }),
      },
      {
        id: 'sev-low',
        group: 'Severity Filters',
        label: 'Filter Events: Low Severity',
        hint: 'low',
        icon: Flame,
        run: () => navigateWithTransition(navigate, '/events?severity=low', { currentPath: location.pathname }),
      },
      {
        id: 'cat-port-scan',
        group: 'Attack Vectors',
        label: 'Filter Events: Port Scan',
        hint: 'port_scan',
        icon: Radar,
        run: () => navigateWithTransition(navigate, '/events?attack_category=port_scan', { currentPath: location.pathname }),
      },
      {
        id: 'cat-command-injection',
        group: 'Attack Vectors',
        label: 'Filter Events: Command Injection',
        hint: 'command_injection',
        icon: Terminal,
        run: () => navigateWithTransition(navigate, '/events?attack_category=command_injection', { currentPath: location.pathname }),
      },
      {
        id: 'pref-effects',
        group: 'Preferences',
        label: reduceEffects ? 'Enable Visual Effects (Blur & Tilt)' : 'Reduce Visual Effects',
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
        run: () =>
          navigateWithTransition(navigate, `/events?source_ip=${encodeURIComponent(trimmed)}`, {
            currentPath: location.pathname,
          }),
      });
    }

    return filtered;
  }, [location.pathname, navigate, query, reduceEffects, toggleReduceEffects]);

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
            No commands match &ldquo;{query}&rdquo;. Enter an IPv4/IPv6 to filter observed source IP events.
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
