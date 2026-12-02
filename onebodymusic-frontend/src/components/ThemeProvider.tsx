import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

interface ThemeContextValue { dark: boolean; toggleTheme: () => void }
const ThemeContext = createContext<ThemeContextValue | null>(null);

function initialDarkMode() {
  const saved = localStorage.getItem('theme');
  return saved ? saved === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [dark, setDark] = useState(initialDarkMode);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    localStorage.setItem('theme', dark ? 'dark' : 'light');
  }, [dark]);
  return <ThemeContext.Provider value={{ dark, toggleTheme: () => setDark(value => !value) }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('Theme provider missing');
  return value;
}
