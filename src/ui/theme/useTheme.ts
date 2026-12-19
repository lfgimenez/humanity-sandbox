import { useCallback, useEffect, useState } from 'react';

export type ThemeName = 'light' | 'dark';

const STORAGE_KEY = 'sandbox.theme';

function readStored(): ThemeName | null {
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    return v === 'light' || v === 'dark' ? v : null;
  } catch {
    return null;
  }
}

/** Valor inicial: escolha guardada; senão a preferência do sistema. */
export function resolveInitialTheme(): ThemeName {
  const stored = readStored();
  if (stored) return stored;
  if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: light)').matches) {
    return 'light';
  }
  return 'dark';
}

export function applyTheme(theme: ThemeName): void {
  const root = document.documentElement;
  root.classList.toggle('dark', theme === 'dark');
  root.style.colorScheme = theme;
}

/** Tema com classe `dark` no `<html>`, lembrado em localStorage. */
export function useTheme(): { theme: ThemeName; darkTheme: boolean; toggleTheme: () => void } {
  const [theme, setTheme] = useState<ThemeName>(resolveInitialTheme);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((t) => {
      const next: ThemeName = t === 'dark' ? 'light' : 'dark';
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        /* armazenamento indisponível: o tema vale só nesta sessão */
      }
      return next;
    });
  }, []);

  return { theme, darkTheme: theme === 'dark', toggleTheme };
}
