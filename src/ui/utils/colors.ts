import { computeLivingCostIndex } from '../../engine/config';
import { classifyIncomeBracket } from '../../engine/metrics';
import type {
  CityState,
  IncomeBracket,
  PersonStaticMeta,
  PersonYearSnapshot,
  Religion,
} from '../../engine/types';

export interface IncomeColorContext {
  costIndex: number;
  adultMedianIncome: number;
}

export function computeIncomeColorContext(
  snapshots: readonly PersonYearSnapshot[],
  city?: Pick<CityState, 'technology' | 'priceIndex'> | null
): IncomeColorContext {
  const costIndex = city ? computeLivingCostIndex(city.technology, city.priceIndex) : 1;
  const adultIncomes: number[] = [];
  for (const s of snapshots) {
    if (s.alive && s.age >= 18) adultIncomes.push(Math.max(0, s.annualIncome));
  }
  if (adultIncomes.length === 0) return { costIndex, adultMedianIncome: 0 };
  adultIncomes.sort((a, b) => a - b);
  const mid = Math.floor(adultIncomes.length / 2);
  const adultMedianIncome =
    adultIncomes.length % 2 === 1
      ? adultIncomes[mid]!
      : (adultIncomes[mid - 1]! + adultIncomes[mid]!) / 2;
  return { costIndex, adultMedianIncome };
}

export function getIncomeBracketColors(colorblind: boolean): Record<IncomeBracket, string> {
  return colorblind
    ? { extreme: '#D55E00', moderate: '#E69F00', middle: '#56B4E9', high: '#009E73' }
    : { extreme: '#ef4444', moderate: '#f59e0b', middle: '#38bdf8', high: '#10b981' };
}

export type MapColorMode =
  | 'income'
  | 'health'
  | 'happiness'
  | 'religion'
  | 'ethnicity'
  | 'age'
  | 'education';

export type HeatmapMode = 'none' | 'wealth' | 'happiness' | 'health';

export const MAP_COLOR_MODE_LABELS: Record<MapColorMode, string> = {
  income: 'Renda anual',
  health: 'Saúde',
  happiness: 'Felicidade',
  religion: 'Religião',
  ethnicity: 'Etnia',
  age: 'Faixa etária',
  education: 'Escolaridade',
};

export const HEATMAP_MODE_LABELS: Record<HeatmapMode, string> = {
  none: 'Sem mapa de calor',
  wealth: 'Calor: Riqueza',
  happiness: 'Calor: Felicidade',
  health: 'Calor: Saúde',
};

export interface LegendItem {
  label: string;
  color: string;
}

export const RELIGION_COLORS_STANDARD: Record<Religion, string> = {
  cristianismo: '#3b82f6',
  islamismo: '#10b981',
  hinduísmo: '#f97316',
  budismo: '#eab308',
  'sem religião': '#94a3b8',
  outras: '#a855f7',
};

// Okabe-Ito colorblind-safe palette
export const RELIGION_COLORS_CB: Record<Religion, string> = {
  cristianismo: '#0072B2',
  islamismo: '#009E73',
  hinduísmo: '#D55E00',
  budismo: '#F0E442',
  'sem religião': '#999999',
  outras: '#CC79A7',
};

const ETHNICITY_PALETTE_STANDARD = [
  '#38bdf8',
  '#f472b6',
  '#34d399',
  '#fbbf24',
  '#a78bfa',
  '#fb7185',
  '#2dd4bf',
  '#f97316',
];

const ETHNICITY_PALETTE_CB = [
  '#0072B2',
  '#E69F00',
  '#009E73',
  '#CC79A7',
  '#56B4E9',
  '#D55E00',
  '#F0E442',
  '#888888',
];

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function sequentialScale(t: number, colorblind: boolean): string {
  const clamped = Math.max(0, Math.min(1, t));
  if (colorblind) {
    // Blue-to-Orange/Gold (colorblind-safe diverging/sequential)
    if (clamped < 0.35) return '#D55E00';
    if (clamped < 0.65) return '#E69F00';
    if (clamped < 0.85) return '#56B4E9';
    return '#0072B2';
  }
  if (clamped < 0.25) return '#ef4444';
  if (clamped < 0.5) return '#f59e0b';
  if (clamped < 0.75) return '#38bdf8';
  return '#10b981';
}

export function getPersonColor(
  snapshot: PersonYearSnapshot,
  mode: MapColorMode,
  colorblind: boolean,
  meta?: PersonStaticMeta,
  incomeContext?: IncomeColorContext
): string {
  switch (mode) {
    case 'income': {
      const bracket = classifyIncomeBracket(
        snapshot.annualIncome,
        incomeContext?.costIndex ?? 1,
        incomeContext?.adultMedianIncome ?? 0,
        { homeless: snapshot.homeless, hunger: snapshot.hunger }
      );
      return getIncomeBracketColors(colorblind)[bracket];
    }
    case 'health':
      return sequentialScale(snapshot.health / 100, colorblind);
    case 'happiness':
      return sequentialScale(snapshot.happiness / 100, colorblind);
    case 'religion': {
      const map = colorblind ? RELIGION_COLORS_CB : RELIGION_COLORS_STANDARD;
      return map[snapshot.religion] ?? '#94a3b8';
    }
    case 'ethnicity': {
      const eth = meta?.ethnicity ?? 'outra';
      if (eth === 'mista') return colorblind ? '#CC79A7' : '#c084fc';
      const palette = colorblind ? ETHNICITY_PALETTE_CB : ETHNICITY_PALETTE_STANDARD;
      return palette[hashString(eth) % palette.length]!;
    }
    case 'age': {
      if (snapshot.age < 15) return colorblind ? '#56B4E9' : '#38bdf8';
      if (snapshot.age < 30) return colorblind ? '#009E73' : '#34d399';
      if (snapshot.age < 60) return colorblind ? '#E69F00' : '#fbbf24';
      return colorblind ? '#CC79A7' : '#a78bfa';
    }
    case 'education': {
      const palette = colorblind
        ? ['#D55E00', '#E69F00', '#F0E442', '#56B4E9', '#0072B2', '#009E73']
        : ['#ef4444', '#f97316', '#eab308', '#38bdf8', '#3b82f6', '#10b981'];
      const idx = Math.max(0, Math.min(5, Math.round(snapshot.education)));
      return palette[idx]!;
    }
  }
}

export function getHeatmapRgba(value01: number, colorblind: boolean): string {
  const t = Math.max(0, Math.min(1, value01));
  if (colorblind) {
    // Low: orange-red (213, 94, 0), High: blue (0, 114, 178)
    const r = Math.round(213 * (1 - t));
    const g = Math.round(94 * (1 - t) + 114 * t);
    const b = Math.round(178 * t);
    return `rgba(${r}, ${g}, ${b}, 0.24)`;
  }
  const r = Math.round(239 * (1 - t) + 16 * t);
  const g = Math.round(68 * (1 - t) + 185 * t);
  const b = Math.round(68 * (1 - t) + 129 * t);
  return `rgba(${r}, ${g}, ${b}, 0.22)`;
}

export function getLegendItems(
  mode: MapColorMode,
  colorblind: boolean,
  incomeContext?: IncomeColorContext
): LegendItem[] {
  switch (mode) {
    case 'income': {
      const palette = getIncomeBracketColors(colorblind);
      if (incomeContext && (incomeContext.adultMedianIncome > 0 || incomeContext.costIndex > 1.05)) {
        return [
          { label: 'Pob. extrema (OCDE/priv.)', color: palette.extreme },
          { label: 'Pob. moderada (≤50% med.)', color: palette.moderate },
          { label: 'Renda média (≤180% med.)', color: palette.middle },
          { label: 'Renda alta (>180% med.)', color: palette.high },
        ];
      }
      return [
        { label: '< US$ 785', color: palette.extreme },
        { label: '785–2,5k', color: palette.moderate },
        { label: '2,5k–25k', color: palette.middle },
        { label: '> US$ 25k', color: palette.high },
      ];
    }
    case 'health':
    case 'happiness':
      return [
        { label: 'Baixo (<35)', color: colorblind ? '#D55E00' : '#ef4444' },
        { label: 'Médio (35–65)', color: colorblind ? '#E69F00' : '#f59e0b' },
        { label: 'Bom (65–85)', color: colorblind ? '#56B4E9' : '#38bdf8' },
        { label: 'Alto (>85)', color: colorblind ? '#0072B2' : '#10b981' },
      ];
    case 'religion': {
      const map = colorblind ? RELIGION_COLORS_CB : RELIGION_COLORS_STANDARD;
      return [
        { label: 'Cristianismo', color: map.cristianismo },
        { label: 'Islamismo', color: map.islamismo },
        { label: 'Hinduísmo', color: map['hinduísmo'] },
        { label: 'Budismo', color: map.budismo },
        { label: 'Sem religião', color: map['sem religião'] },
        { label: 'Outras', color: map.outras },
      ];
    }
    case 'ethnicity':
      return [
        { label: 'Grupos de origem (cor por etnia)', color: colorblind ? '#0072B2' : '#38bdf8' },
        { label: 'Mista (interétnica)', color: colorblind ? '#CC79A7' : '#c084fc' },
      ];
    case 'age':
      return [
        { label: '0–14 anos', color: colorblind ? '#56B4E9' : '#38bdf8' },
        { label: '15–29 anos', color: colorblind ? '#009E73' : '#34d399' },
        { label: '30–59 anos', color: colorblind ? '#E69F00' : '#fbbf24' },
        { label: '60+ anos', color: colorblind ? '#CC79A7' : '#a78bfa' },
      ];
    case 'education': {
      const palette = colorblind
        ? ['#D55E00', '#E69F00', '#F0E442', '#56B4E9', '#0072B2', '#009E73']
        : ['#ef4444', '#f97316', '#eab308', '#38bdf8', '#3b82f6', '#10b981'];
      return [
        { label: '0 Nenhuma', color: palette[0]! },
        { label: '1 Primário', color: palette[1]! },
        { label: '2 Fund.', color: palette[2]! },
        { label: '3 Médio', color: palette[3]! },
        { label: '4 Superior', color: palette[4]! },
        { label: '5 Pós', color: palette[5]! },
      ];
    }
  }
}

/*
 * Paleta única e acessível (Okabe-Ito). O botão "Daltônico" deixou de existir: a interface
 * usa sempre a variante segura. As funções acima mantêm o parâmetro `colorblind` por
 * compatibilidade com tests/uiColors.test.ts; a interface chama estas versões.
 */
export const UI_PALETTE_SAFE = true;

export function personColor(
  snapshot: PersonYearSnapshot,
  mode: MapColorMode,
  meta?: PersonStaticMeta,
  incomeContext?: IncomeColorContext
): string {
  return getPersonColor(snapshot, mode, UI_PALETTE_SAFE, meta, incomeContext);
}

export function legendItemsFor(mode: MapColorMode, incomeContext?: IncomeColorContext): LegendItem[] {
  return getLegendItems(mode, UI_PALETTE_SAFE, incomeContext);
}

export function heatmapRgba(value01: number): string {
  return getHeatmapRgba(value01, UI_PALETTE_SAFE);
}

export function incomeBracketColors(): Record<IncomeBracket, string> {
  return getIncomeBracketColors(UI_PALETTE_SAFE);
}

export const RELIGION_COLORS_UI = RELIGION_COLORS_CB;
