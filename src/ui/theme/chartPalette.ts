// Paleta única de dados para Recharts e canvas. Copie para src/ui/theme/chartPalette.ts.
// Base Okabe-Ito: distinguível com daltonismo. Cada série também muda o traço,
// então a leitura não depende só da cor. O botão "Daltônico" deixou de existir.

export const SERIES_COLORS = [
  '#0072b2', // azul
  '#e69f00', // laranja
  '#009e73', // verde
  '#cc79a7', // rosa
  '#56b4e9', // azul-claro
  '#d55e00', // vermelhão
  '#f0e442', // amarelo (não usar em linha fina sobre fundo claro)
] as const;

export const SERIES_DASHES = ['', '6 3', '2 3', '8 3 2 3', '1 4', '10 4', '4 2 1 2'] as const;

/** Religiões: cor fixa por categoria, igual em todos os gráficos e no mapa. */
export const RELIGION_COLORS: Record<string, string> = {
  'sem religião': '#9db0ba',
  islamismo: '#009e73',
  cristianismo: '#0072b2',
  hinduísmo: '#e69f00',
  budismo: '#56b4e9',
  outras: '#cc79a7',
};

/** Forma por tipo de evento na linha do tempo. A forma distingue; a cor reforça. */
export const EVENT_MARKS = {
  drought: { shape: 'triangle', token: '--color-warn', labelPt: 'Seca' },
  economic_crisis: { shape: 'diamond', token: '--color-bad', labelPt: 'Crise econômica' },
  pandemic: { shape: 'circle', token: '--color-text-muted', labelPt: 'Pandemia' },
  regime_change: { shape: 'square', token: '--color-accent', labelPt: 'Troca de regime' },
} as const;

/** Lê um token CSS em tempo de execução. Use no canvas, que não entende var(). */
export function token(name: string, el: Element = document.documentElement): string {
  return getComputedStyle(el).getPropertyValue(name).trim();
}

/** Rampa sequencial de 5 passos do tema atual, do menor para o maior. */
export function sequentialRamp(el?: Element): string[] {
  return [1, 2, 3, 4, 5].map((i) => token(`--color-seq-${i}`, el));
}

export function seriesStyle(index: number): { stroke: string; strokeDasharray: string } {
  return {
    stroke: SERIES_COLORS[index % SERIES_COLORS.length],
    strokeDasharray: SERIES_DASHES[index % SERIES_DASHES.length],
  };
}

