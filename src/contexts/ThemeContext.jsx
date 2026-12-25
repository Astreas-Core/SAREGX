import { createContext, useState, useContext, useEffect } from 'react';
import { THEMES, normalizeThemeKey } from '../utils/themes';

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const [currentTheme, setCurrentThemeState] = useState(() => {
    const saved = localStorage.getItem('saregx_theme');
    return normalizeThemeKey(saved);
  });

  const setCurrentTheme = (themeKey) => {
    setCurrentThemeState(normalizeThemeKey(themeKey));
  };

  useEffect(() => {
    const theme = THEMES[currentTheme] || THEMES.olive;
    const root = document.documentElement.style;

    root.setProperty('--bg', theme.bg);
    root.setProperty('--surface', theme.surface);
    root.setProperty('--surface-variant', theme.surfaceVariant);
    root.setProperty('--primary', theme.primary);
    root.setProperty('--secondary', theme.secondary);
    root.setProperty('--on-primary', theme.onPrimary);
    root.setProperty('--text', theme.text);
    root.setProperty('--text-muted', theme.textMuted);
    root.setProperty('--ambient-glow', theme.ambientGlow);
    root.setProperty('--ambient-soft', theme.ambientSoft);
    root.setProperty('--glass-surface', theme.glassSurface);
    root.setProperty('--dock-surface', theme.dockSurface);
    root.setProperty('--mini-surface', theme.miniPlayerSurface);
    root.setProperty('--control-surface', theme.controlSurface);
    root.setProperty('--top-button-surface', theme.topButtonSurface);
    root.setProperty('--accent-hex', theme.primary);
    root.setProperty('--accent-pink', theme.primary);
    root.setProperty('--accent-rgb', theme.rgb);
    root.setProperty('--glow-rgb', theme.glowRgb);
    root.setProperty('--soft-rgb', theme.softRgb);

    document.documentElement.setAttribute('data-theme', theme.id);
    const metaThemeColor = document.querySelector('meta[name="theme-color"]');
    if (metaThemeColor) {
      metaThemeColor.setAttribute('content', theme.bg);
    }

    localStorage.setItem('saregx_theme', theme.id);
  }, [currentTheme]);

  return (
    <ThemeContext.Provider
      value={{
        currentTheme,
        setCurrentTheme,
        themeObj: THEMES[currentTheme] || THEMES.olive,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useTheme() {
  return useContext(ThemeContext);
}
