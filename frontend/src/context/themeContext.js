// ── themeContext.js ─────────────────────────────────────────
import { createContext } from 'react';
import { DEFAULT_THEME_ID, THEMES } from '../config/themeConfig';

export const ThemeContext = createContext({
  theme: DEFAULT_THEME_ID,
  setTheme: () => {},
  cycleTheme: () => {},
  themes: THEMES,
});
