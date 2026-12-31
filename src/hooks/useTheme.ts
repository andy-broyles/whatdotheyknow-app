import { useEffect, useState } from 'react';

export function useTheme() {
  const [darkMode, setDarkMode] = useState(() => {
    if (typeof window === 'undefined') return true;
    try {
      const stored = localStorage.getItem('wdtk-theme');
      if (stored === 'light') return false;
      if (stored === 'dark') return true;
    } catch {
      // storage blocked
    }
    return !window.matchMedia?.('(prefers-color-scheme: light)').matches;
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', darkMode ? 'dark' : 'light');
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.setAttribute('content', darkMode ? '#000000' : '#ffffff');
  }, [darkMode]);

  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const onChange = (e: MediaQueryListEvent) => {
      try {
        if (localStorage.getItem('wdtk-theme')) return;
      } catch {
        // storage blocked
      }
      setDarkMode(!e.matches);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const toggleTheme = () => {
    const next = !darkMode;
    setDarkMode(next);
    try {
      localStorage.setItem('wdtk-theme', next ? 'dark' : 'light');
    } catch {
      // storage blocked
    }
  };

  return { darkMode, toggleTheme };
}
