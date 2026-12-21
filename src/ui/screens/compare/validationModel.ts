import type { YearMetrics } from '../../../engine/types';

/** Anos que o modo validação compara (F-07). */
export const VALIDATION_YEARS = [0, 50] as const;
export type ValidationYear = (typeof VALIDATION_YEARS)[number];

/** Sementes do baseline usadas na validação. A tela mostra a mediana e a faixa entre elas. */
export const VALIDATION_SEEDS = [42, 7, 99, 123, 2024] as const;

export type ValidationId = 'lifeExpectancy' | 'totalFertilityRate' | 'incomeGini' | 'infantMortalityRate' | 'capitalOutput';

export interface ValidationReference {
  id: ValidationId;
  label: string;
  unit: string;
  /** Valor de referência do mundo real, arredondado. */
  ref: number;
  /** Faixa em que o modelo conta como coerente com a referência. */
  low: number;
  high: number;
  digits: number;
  /** De onde vem a referência e o que ela mede. */
  source: string;
  read: (m: YearMetrics) => number;
}

/**
 * Referências do mundo real, em ordem de grandeza. Os números são médias mundiais ou medianas de países
 * arredondadas, tiradas de memória de publicações das Nações Unidas, do Banco Mundial e da Penn World Table.
 * Confira na fonte antes de citar fora do app.
 */
export const VALIDATION_REFERENCES: readonly ValidationReference[] = [
  {
    id: 'lifeExpectancy',
    label: 'Expectativa de vida',
    unit: 'anos',
    ref: 73,
    low: 68,
    high: 78,
    digits: 1,
    source: 'ONU, mundo, início dos anos 2020: cerca de 73 anos.',
    read: (m) => m.lifeExpectancy,
  },
  {
    id: 'totalFertilityRate',
    label: 'Taxa de fecundidade',
    unit: 'filhos por mulher',
    ref: 2.3,
    low: 1.8,
    high: 2.8,
    digits: 2,
    source: 'ONU, mundo, início dos anos 2020: cerca de 2,3 filhos por mulher.',
    read: (m) => m.totalFertilityRate,
  },
  {
    id: 'incomeGini',
    label: 'Desigualdade de renda',
    unit: 'Gini',
    ref: 0.4,
    low: 0.3,
    high: 0.5,
    digits: 2,
    source: 'Banco Mundial, média dos países: de 0,38 a 0,41.',
    read: (m) => m.incomeGini,
  },
  {
    id: 'infantMortalityRate',
    label: 'Mortalidade infantil',
    unit: 'por mil nascidos vivos',
    ref: 27,
    low: 10,
    high: 40,
    digits: 0,
    source: 'ONU, mundo, início dos anos 2020: cerca de 27 mortes por mil nascidos vivos.',
    read: (m) => m.infantMortalityRate,
  },
  {
    id: 'capitalOutput',
    label: 'Razão capital/produto',
    unit: 'anos de PIB',
    ref: 3,
    low: 2,
    high: 4,
    digits: 1,
    source: 'Penn World Table, mediana dos países: perto de 3 anos de PIB.',
    read: (m) => (m.gdp > 0 ? m.capital / m.gdp : 0),
  },
];

export function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

export type ValidationStatus = 'dentro' | 'fora';

export interface ValidationCell {
  year: ValidationYear;
  /** Mediana entre as sementes. */
  value: number;
  min: number;
  max: number;
  /** (modelo − referência) / referência. */
  deviation: number;
  status: ValidationStatus;
}

export interface ValidationRow {
  reference: ValidationReference;
  cells: ValidationCell[];
}

/** Desvio relativo do modelo em relação à referência. */
export function deviationOf(value: number, ref: number): number {
  return ref === 0 ? 0 : (value - ref) / ref;
}

export function statusOf(value: number, low: number, high: number): ValidationStatus {
  return value >= low && value <= high ? 'dentro' : 'fora';
}

/** Compara as séries de métricas (uma por semente) com as referências, nos anos 0 e 50. */
export function evaluateValidation(
  seriesBySeed: ReadonlyArray<readonly YearMetrics[]>,
  references: readonly ValidationReference[] = VALIDATION_REFERENCES
): ValidationRow[] {
  return references.map((reference) => ({
    reference,
    cells: VALIDATION_YEARS.map((year) => {
      const values = seriesBySeed
        .map((series) => series.find((m) => m.year === year))
        .filter((m): m is YearMetrics => m !== undefined)
        .map((m) => reference.read(m));
      const value = median(values);
      return {
        year,
        value,
        min: values.length > 0 ? Math.min(...values) : 0,
        max: values.length > 0 ? Math.max(...values) : 0,
        deviation: deviationOf(value, reference.ref),
        status: statusOf(value, reference.low, reference.high),
      };
    }),
  }));
}

/** Quantos indicadores ficam dentro da faixa em cada ano. */
export function summarizeValidation(rows: readonly ValidationRow[]): Record<ValidationYear, { inside: number; total: number }> {
  const out = { 0: { inside: 0, total: 0 }, 50: { inside: 0, total: 0 } } as Record<
    ValidationYear,
    { inside: number; total: number }
  >;
  for (const row of rows) {
    for (const cell of row.cells) {
      out[cell.year].total += 1;
      if (cell.status === 'dentro') out[cell.year].inside += 1;
    }
  }
  return out;
}
