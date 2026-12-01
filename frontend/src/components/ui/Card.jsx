// ── Card.jsx ──────────────────────────────────────────────
// Dark-first GlassPanel wrapper preserving existing Card API.

import { GlassPanel } from '../primitives/GlassPanel';

export function Card({ children, className = '', hover = false, padding = 'md', ...props }) {
  return (
    <GlassPanel
      elevation={2}
      padding={padding}
      interactive={hover}
      className={className}
      {...props}
    >
      {children}
    </GlassPanel>
  );
}
