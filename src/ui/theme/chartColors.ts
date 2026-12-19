import { SERIES_COLORS } from './chartPalette';

/**
 * Cores para gráficos em SVG (Recharts) e elementos de dados. Neutros usam os tokens do
 * tema, então seguem o tema claro e o escuro. Matizes vêm da paleta Okabe-Ito.
 */
export const CHART = {
  surface: 'var(--color-surface)',
  raised: 'var(--color-surface-raised)',
  border: 'var(--color-border)',
  ink: 'var(--color-text)',
  muted: 'var(--color-text-muted)',
  accent: 'var(--color-accent)',
  good: 'var(--color-good)',
  warn: 'var(--color-warn)',
  bad: 'var(--color-bad)',
  /** Marcador do ano atual: neutro, igual em todo o app. */
  now: 'var(--color-text-muted)',
  blue: SERIES_COLORS[0],
  orange: SERIES_COLORS[1],
  green: SERIES_COLORS[2],
  pink: SERIES_COLORS[3],
  sky: SERIES_COLORS[4],
  vermilion: SERIES_COLORS[5],
  yellow: SERIES_COLORS[6],
} as const;
