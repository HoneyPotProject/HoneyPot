// ── BreadcrumbBar.jsx ─────────────────────────────────────
// Terminal-style chunky path bar with sibling dropdowns, copy chip & keyboard support.

import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Check, ChevronDown, Copy } from 'lucide-react';
import { buildBreadcrumbs } from '../../config/routeConfig';
import { navigateWithTransition } from '../../utils/viewTransition';
import styles from './BreadcrumbBar.module.css';

export function BreadcrumbBar() {
  const location = useLocation();
  const navigate = useNavigate();
  const { segments } = buildBreadcrumbs(location);

  const [openKey, setOpenKey] = useState(null);
  const [menuPos, setMenuPos] = useState({ top: 0, left: 0 });
  const [focusedIdx, setFocusedIdx] = useState(0);
  const [copiedKey, setCopiedKey] = useState(null);
  const barRef = useRef(null);
  const menuItemsRef = useRef([]);

  useEffect(() => {
    if (!openKey) return undefined;
    const onPointerDown = (e) => {
      if (barRef.current && !barRef.current.contains(e.target)) {
        setOpenKey(null);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setOpenKey(null);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [openKey]);

  const openDropdown = (segKey, triggerEl) => {
    const rect = triggerEl.getBoundingClientRect();
    setMenuPos({
      top: rect.bottom + 6,
      left: Math.min(rect.left, window.innerWidth - 210),
    });
    setFocusedIdx(0);
    setOpenKey((prev) => (prev === segKey ? null : segKey));
  };

  const handleDropdownKeyDown = (e, siblings) => {
    if (!siblings?.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = (focusedIdx + 1) % siblings.length;
      setFocusedIdx(next);
      menuItemsRef.current[next]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = (focusedIdx - 1 + siblings.length) % siblings.length;
      setFocusedIdx(prev);
      menuItemsRef.current[prev]?.focus();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const chosen = siblings[focusedIdx];
      if (chosen) {
        setOpenKey(null);
        navigateWithTransition(navigate, chosen.to, { currentPath: location.pathname });
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setOpenKey(null);
    }
  };

  const handleCopy = async (key, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1500);
    } catch {
      // Clipboard may be unavailable
    }
  };

  const activeDropdownSeg = segments.find((s) => s.key === openKey);

  return (
    <div ref={barRef} className={styles.bar}>
      <div className={styles.inner}>
        <nav aria-label="Breadcrumb">
          <ol className={styles.list}>
            {segments.map((seg, idx) => {
              const isLast = idx === segments.length - 1;
              const isMiddle = idx > 1 && !isLast;
              const Icon = seg.Icon;
              const hasSiblings = Boolean(seg.siblings?.length);

              return (
                <li key={seg.key} className={styles.itemWrap}>
                  {idx > 0 && (
                    <span className={styles.sep} aria-hidden="true">
                      /
                    </span>
                  )}

                  {isLast || !seg.to ? (
                    <span
                      aria-current={isLast ? 'page' : undefined}
                      title={seg.fullValue || seg.label}
                      className={[styles.chip, styles.chipCurrent].join(' ')}
                    >
                      {Icon && <Icon size={13} strokeWidth={2.3} aria-hidden="true" />}
                      <span className={styles.chipText}>{seg.label}</span>
                    </span>
                  ) : (
                    <a
                      href={seg.to}
                      title={seg.fullValue || seg.label}
                      className={[styles.chip, isMiddle ? styles.chipMiddle : '']
                        .filter(Boolean)
                        .join(' ')}
                      onClick={(e) => {
                        e.preventDefault();
                        setOpenKey(null);
                        navigateWithTransition(navigate, seg.to, {
                          currentPath: location.pathname,
                        });
                      }}
                    >
                      {Icon && <Icon size={13} strokeWidth={2.3} aria-hidden="true" />}
                      <span className={styles.chipText}>{seg.label}</span>
                    </a>
                  )}

                  {hasSiblings && (
                    <button
                      type="button"
                      className={styles.dropdownBtn}
                      aria-label={`Switch sibling section from ${seg.label}`}
                      aria-expanded={openKey === seg.key}
                      aria-haspopup="menu"
                      onClick={(e) => openDropdown(seg.key, e.currentTarget)}
                    >
                      <ChevronDown size={13} />
                    </button>
                  )}

                  {seg.copyValue && (
                    <button
                      type="button"
                      className={styles.copyBtn}
                      aria-label={`Copy ${seg.label}`}
                      title={`Copy ${seg.copyValue}`}
                      onClick={() => handleCopy(seg.key, seg.copyValue)}
                    >
                      {copiedKey === seg.key ? <Check size={12} /> : <Copy size={12} />}
                    </button>
                  )}
                </li>
              );
            })}
          </ol>
        </nav>
      </div>

      {/* Sibling Dropdown Menu */}
      {activeDropdownSeg?.siblings && (
        <div
          className={styles.dropdownMenu}
          role="menu"
          aria-label={`Sibling pages for ${activeDropdownSeg.label}`}
          style={{ top: menuPos.top, left: menuPos.left }}
          onKeyDown={(e) => handleDropdownKeyDown(e, activeDropdownSeg.siblings)}
        >
          {activeDropdownSeg.siblings.map((sib, sIdx) => {
            const SibIcon = sib.Icon;
            return (
              <button
                key={sib.id}
                ref={(el) => {
                  menuItemsRef.current[sIdx] = el;
                }}
                type="button"
                role="menuitem"
                className={[
                  styles.dropdownItem,
                  focusedIdx === sIdx ? styles.dropdownItemFocused : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onMouseEnter={() => setFocusedIdx(sIdx)}
                onClick={() => {
                  setOpenKey(null);
                  navigateWithTransition(navigate, sib.to, {
                    currentPath: location.pathname,
                  });
                }}
              >
                <SibIcon size={14} strokeWidth={2.2} aria-hidden="true" />
                <span>{sib.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
