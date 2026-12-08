// src/useDarkMode.js — persisted, system-aware theme
import { useEffect, useState } from 'react';

const STORAGE_KEY = 'darkMode';

const getInitialMode = () => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved !== null) return JSON.parse(saved) === true;
  } catch {
    // Ignore a corrupted preference and fall back to the system setting.
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
};

export const useDarkMode = () => {
  const [darkMode, setDarkMode] = useState(getInitialMode);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark-mode', darkMode);
    document.body.classList.toggle('dark-mode', darkMode);
    root.style.colorScheme = darkMode ? 'dark' : 'light';

    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.setAttribute('content', darkMode ? '#0b1020' : '#4f46e5');
  }, [darkMode]);

  // Follow the OS preference until the user makes an explicit choice.
  useEffect(() => {
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!media) return undefined;

    const handleChange = (event) => {
      if (localStorage.getItem(STORAGE_KEY) === null) setDarkMode(event.matches);
    };

    media.addEventListener?.('change', handleChange);
    return () => media.removeEventListener?.('change', handleChange);
  }, []);

  // Persist only an explicit choice, so the theme keeps following the OS
  // preference for users who never used the toggle.
  const toggleDarkMode = () => {
    setDarkMode((current) => {
      const next = !current;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Private mode / storage disabled: the theme still works for this session.
      }
      return next;
    });
  };

  return [darkMode, toggleDarkMode];
};
