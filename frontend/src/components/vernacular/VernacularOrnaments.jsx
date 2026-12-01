// ── VernacularOrnaments.jsx ───────────────────────────────
// Sincere 90s GeoCities-style decorative ornaments & collected-participation footer.

import { useState } from 'react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import styles from './VernacularOrnaments.module.css';

export function TwinkleSparkle({ alt = false, size = 18 }) {
  return (
    <span
      className={`${styles.sparkle} ${alt ? styles.sparkleAlt : ''}`}
      aria-hidden="true"
    >
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
        <path
          d="M8 0L9.5 6.5L16 8L9.5 9.5L8 16L6.5 9.5L0 8L6.5 6.5L8 0Z"
          fill={alt ? '#00FFFF' : '#FFFF00'}
        />
        <rect x="7" y="7" width="2" height="2" fill="#FFFFFF" />
      </svg>
    </span>
  );
}

export function UnderConstructionBadge({ label = 'UNDER CONSTRUCTION' }) {
  return (
    <span
      className={styles.constructionBadge}
      title="Decorative 90s homepage ornament"
    >
      <span className={styles.constructionInner}>
        <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M8 1L15 14H1L8 1Z" fill="#FFFF00" stroke="#FF6600" strokeWidth="1.2" />
          <rect x="7.2" y="5" width="1.6" height="5" fill="#111111" />
          <rect x="7.2" y="11" width="1.6" height="1.6" fill="#111111" />
        </svg>
        {label}
      </span>
    </span>
  );
}

export function RainbowRule({ className = '' }) {
  return <hr className={`${styles.rainbowHr} ${className}`} aria-hidden="true" />;
}

const INITIAL_GUESTBOOK_ENTRIES = [
  {
    id: 1,
    name: 'SysOp_Dave',
    date: 'Dec 01, 1999',
    note: 'Awesome packet trap setup! Bookmarking this cyber-observatory.',
  },
  {
    id: 2,
    name: 'NetSurfer97',
    date: 'Nov 28, 1999',
    note: 'Cool starry background!! Watch out for those SQLi probes on port 8080!',
  },
];

const WEBRING_NODES = [
  'NetSec Homestead (~*~)',
  'Packet Watcher Shrine',
  'SysAdmin Geo-Corner',
];

export function VernacularFooter() {
  const [guestbookOpen, setGuestbookOpen] = useState(false);
  const [entries, setEntries] = useState(INITIAL_GUESTBOOK_ENTRIES);
  const [guestName, setGuestName] = useState('');
  const [guestNote, setGuestNote] = useState('');
  const [webringIdx, setWebringIdx] = useState(null);

  const handleGuestbookSubmit = (e) => {
    e.preventDefault();
    const trimmedNote = guestNote.trim();
    if (!trimmedNote) return;
    setEntries((prev) => [
      {
        id: Date.now(),
        name: guestName.trim() || 'Anonymous Surfer',
        date: 'Just now',
        note: trimmedNote,
      },
      ...prev,
    ]);
    setGuestName('');
    setGuestNote('');
  };

  const stepWebring = (delta) => {
    setWebringIdx((prev) => {
      if (prev === null) return delta > 0 ? 0 : WEBRING_NODES.length - 1;
      return (prev + delta + WEBRING_NODES.length) % WEBRING_NODES.length;
    });
  };

  return (
    <footer className={styles.footer}>
      <div className={styles.footerRow}>
        {/* Decorative LED Visitor Counter */}
        <div
          className={styles.counterWrap}
          title="Decorative 90s visitor counter"
          aria-label="Decorative visitor counter"
        >
          <span>You are visitor #</span>
          <span className={styles.ledDigits}>004829</span>
        </div>

        {/* Sign My Guestbook */}
        <button
          type="button"
          className={styles.guestbookLink}
          onClick={() => setGuestbookOpen(true)}
        >
          <span aria-hidden="true">&#9997;</span>
          Sign My Guestbook!
        </button>

        {/* WebRing Badge */}
        <div className={styles.webringBox} aria-label="Decorative WebRing navigation">
          <button
            type="button"
            className={styles.webringBtn}
            onClick={() => stepWebring(-1)}
          >
            &lt;&lt; Prev
          </button>
          <span className={styles.webringTitle}>
            CyberDefense &amp; Honeypot WebRing
          </span>
          <button
            type="button"
            className={styles.webringBtn}
            onClick={() => stepWebring(1)}
          >
            Next &gt;&gt;
          </button>
        </div>
      </div>

      {webringIdx !== null && (
        <div className={styles.webringNote} role="status">
          Decorative WebRing preview: neighbor site &ldquo;{WEBRING_NODES[webringIdx]}&rdquo;
        </div>
      )}

      <p className={styles.bestViewed}>
        Best viewed at <strong>800x600</strong> resolution in{' '}
        <strong>Netscape Navigator 4.0</strong> or{' '}
        <strong>Internet Explorer 4.0</strong>.
      </p>

      <div className={styles.miniBadges} aria-hidden="true">
        <span className={styles.pixelBadge}>MADE WITH NOTEPAD</span>
        <span className={`${styles.pixelBadge} ${styles.pixelBadgeGold}`}>
          GEOCITIES HOMESTEAD
        </span>
        <span className={styles.pixelBadge}>HTML 3.2 READY</span>
      </div>

      <Modal
        isOpen={guestbookOpen}
        onClose={() => setGuestbookOpen(false)}
        title="HoneyPot Visitor Guestbook (Decorative)"
        size="md"
      >
        <div className={styles.gbWrap}>
          <p style={{ fontSize: '0.88rem' }}>
            Thanks for stopping by my HoneyPot Threat Observatory! Leave a friendly note below.
          </p>

          <form className={styles.gbForm} onSubmit={handleGuestbookSubmit}>
            <input
              type="text"
              className={styles.gbInput}
              placeholder="Your handle (e.g. CyberSurfer98)"
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              maxLength={40}
            />
            <textarea
              className={styles.gbTextarea}
              rows={2}
              placeholder="Write a guestbook message..."
              value={guestNote}
              onChange={(e) => setGuestNote(e.target.value)}
              maxLength={200}
            />
            <div>
              <Button type="submit" variant="primary" size="sm">
                Post to Guestbook
              </Button>
            </div>
          </form>

          <div className={styles.gbEntries}>
            {entries.map((entry) => (
              <div key={entry.id} className={styles.gbEntry}>
                <div className={styles.gbMeta}>
                  {entry.name} &mdash; <span>{entry.date}</span>
                </div>
                <div>{entry.note}</div>
              </div>
            ))}
          </div>
        </div>
      </Modal>
    </footer>
  );
}
