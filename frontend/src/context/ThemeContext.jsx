// ── ThemeContext.jsx ───────────────────────────────────────
// Persists selected color theme ('tva' | 'blue' | 'purple' | 'green') and syncs data-theme on <html>.

import { useEffect, useState } from 'react';
import {
  DEFAULT_THEME_ID,
  THEME_STORAGE_KEY,
  THEMES,
  VALID_THEME_IDS,
} from '../config/themeConfig';
import { getItem, setItem } from '../utils/storage';
import { ThemeContext } from './themeContext';

function readInitialTheme() {
  const saved = getItem(THEME_STORAGE_KEY, DEFAULT_THEME_ID);
  const resolved = VALID_THEME_IDS.has(saved) ? saved : DEFAULT_THEME_ID;
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = resolved;
  }
  return resolved;
}

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(readInitialTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  const setTheme = (nextTheme) => {
    if (VALID_THEME_IDS.has(nextTheme)) {
      setThemeState(nextTheme);
    }
  };

  const cycleTheme = () => {
    setThemeState((prev) => {
      const idx = THEMES.findIndex((t) => t.id === prev);
      const next = THEMES[(idx + 1) % THEMES.length];
      return next ? next.id : DEFAULT_THEME_ID;
    });
  };

  return (
    <ThemeContext.Provider value={{ theme, setTheme, cycleTheme, themes: THEMES }}>
      {children}
    </ThemeContext.Provider>
  );
}
