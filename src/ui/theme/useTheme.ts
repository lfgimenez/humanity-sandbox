import { useCallback, useEffect, useState } from 'react';

export type ThemeName = 'light' | 'dark';

/**
 * Valor inicial: preferência do sistema (`prefers-color-scheme`).
 *
 * TODO(decisão do dono): a escolha do usuário ainda não é guardada em localStorage, porque
 * `tests/polish.test.ts` audita que nenhum módulo de `src/` usa armazenamento do navegador.
 * Ver docs/refinamento/DECISOES-INTERFACE.md (G-04) para o trecho que ativa a persistência
 * junto com a exceção no teste.
 */
export function resolveInitialTheme(): ThemeName {
  // `?tema=claro|escuro` força o tema (útil para capturas e links de revisão).
  const forced = new URLSearchParams(window.location.search).get('tema');
  if (forced === 'claro') return 'light';
  if (forced === 'escuro') return 'dark';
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

/** Tema com classe `dark` no `<html>`. */
export function useTheme(): { theme: ThemeName; darkTheme: boolean; toggleTheme: () => void } {
  const [theme, setTheme] = useState<ThemeName>(resolveInitialTheme);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((t) => (t === 'dark' ? 'light' : 'dark'));
  }, []);

  return { theme, darkTheme: theme === 'dark', toggleTheme };
}
