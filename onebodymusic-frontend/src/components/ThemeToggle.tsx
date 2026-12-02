import { Moon, Sun } from 'lucide-react';
import { useTheme } from './ThemeProvider';

export function ThemeToggle() {
  const { dark, toggleTheme } = useTheme();
  return <button className="icon-btn" aria-label={dark ? 'Use light theme' : 'Use dark theme'} onClick={toggleTheme}>
    {dark ? <Sun size={20}/> : <Moon size={20}/>}
  </button>;
}
