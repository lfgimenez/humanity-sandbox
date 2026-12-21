/** Variação de legitimidade abaixo deste valor (em pontos percentuais) não merece cor de alerta. */
export const SMALL_PP_CHANGE = 2;

export type DeltaTone = 'good' | 'bad' | 'neutral';

/** Tom de uma variação em pontos percentuais: neutro quando pequena, verde ou vermelho quando relevante. */
export function ppChangeTone(deltaPp: number, threshold = SMALL_PP_CHANGE): DeltaTone {
  if (!Number.isFinite(deltaPp) || Math.abs(deltaPp) < threshold) return 'neutral';
  return deltaPp > 0 ? 'good' : 'bad';
}

/** Corta o texto no limite de caracteres sem partir palavra, com reticências. */
export function truncateAtWord(text: string, max: number): string {
  const t = text.trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  const base = lastSpace > max * 0.5 ? cut.slice(0, lastSpace) : cut;
  return `${base.replace(/[\s,;:.\-–—]+$/, '')}…`;
}
