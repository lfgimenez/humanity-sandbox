import type { MonteCarloMetricSummary, MonteCarloResult, ScenarioConfig } from '../../../engine/types';
import { type ParamSpec, getParam, setParam } from '../setup/scenarioDraft';

/** Quantos valores o controle percorre (F-04). */
export const SWEEP_POINTS = 5;

/** Indicadores que a análise pode mostrar ao lado da nota. */
export type SensitivityIndicator =
  | 'gdpPerCapita'
  | 'avgHappiness'
  | 'lifeExpectancy'
  | 'incomeGini'
  | 'legitimacy'
  | 'population';

export const SENSITIVITY_INDICATORS: Array<{
  id: SensitivityIndicator;
  label: string;
  unit: string;
  /** Casas decimais ao mostrar o valor. */
  digits: number;
}> = [
  { id: 'gdpPerCapita', label: 'Renda por pessoa', unit: 'US$/ano', digits: 0 },
  { id: 'avgHappiness', label: 'Felicidade', unit: 'de 100', digits: 1 },
  { id: 'lifeExpectancy', label: 'Expectativa de vida', unit: 'anos', digits: 1 },
  { id: 'incomeGini', label: 'Desigualdade', unit: 'Gini', digits: 2 },
  { id: 'legitimacy', label: 'Legitimidade', unit: '%', digits: 0 },
  { id: 'population', label: 'População', unit: 'habitantes', digits: 0 },
];

/** Faixa do controle: usa os limites da interface de ajuste, ou 0 a 1. */
export function sweepRange(spec: ParamSpec): { min: number; max: number } {
  return { min: spec.min ?? 0, max: spec.max ?? 1 };
}

/**
 * Cinco valores igualmente espaçados entre o mínimo e o máximo do controle, com duas casas.
 * Com `baseValue` (o valor do cenário atual), o ponto interno mais próximo dá lugar a ele, para
 * que a curva sempre mostre o cenário de partida. Os extremos da faixa ficam.
 */
export function sweepValues(spec: ParamSpec, points = SWEEP_POINTS, baseValue?: number): number[] {
  const { min, max } = sweepRange(spec);
  const n = Math.max(2, Math.floor(points));
  const round2 = (v: number) => Math.round(v * 100) / 100;
  const values = Array.from({ length: n }, (_, i) => round2(min + ((max - min) * i) / (n - 1)));
  if (baseValue === undefined || !Number.isFinite(baseValue)) return values;
  const base = round2(Math.min(max, Math.max(min, baseValue)));
  if (values.includes(base) || n < 3) return values;
  let nearest = 1;
  for (let i = 2; i < n - 1; i += 1) {
    if (Math.abs(values[i]! - base) < Math.abs(values[nearest]! - base)) nearest = i;
  }
  values[nearest] = base;
  return values.sort((a, b) => a - b);
}

/** Cenário igual ao base, só com o controle trocado. O id muda para não herdar a leitura de um modelo pronto. */
export function sweepScenario(base: ScenarioConfig, spec: ParamSpec, value: number): ScenarioConfig {
  const next = setParam(base, spec, value);
  return { ...next, id: `sensibilidade-${spec.module}-${spec.key}-${value}`, namePt: `${base.namePt} (${spec.label} ${value})` };
}

export interface SensitivityPoint {
  value: number;
  score: { p10: number; p50: number; p90: number };
  indicators: Record<SensitivityIndicator, { p10: number; p50: number; p90: number }>;
  extinctRuns: number;
  runs: number;
}

function band(m: MonteCarloMetricSummary): { p10: number; p50: number; p90: number } {
  return { p10: m.p10, p50: m.p50, p90: m.p90 };
}

/** Resume uma rodada de sementes em um ponto da curva. */
export function pointFromResult(value: number, result: MonteCarloResult): SensitivityPoint {
  const f = result.summary.finalStats;
  return {
    value,
    score: band(result.summary.overallScore),
    indicators: {
      gdpPerCapita: band(f.gdpPerCapita),
      avgHappiness: band(f.avgHappiness),
      lifeExpectancy: band(f.lifeExpectancy),
      incomeGini: band(f.incomeGini),
      legitimacy: band(f.legitimacy),
      population: band(f.population),
    },
    extinctRuns: result.summary.extinctRuns,
    runs: result.runs,
  };
}

export interface SensitivityVerdict {
  /** Mudança da nota mediana entre o menor e o maior valor do controle. */
  delta: number;
  best: SensitivityPoint;
  worst: SensitivityPoint;
  /** 'forte' pesa mais de 1 ponto, 'moderado' de 0,3 a 1, 'fraco' abaixo disso. */
  strength: 'forte' | 'moderado' | 'fraco';
  /** A maior distância p10–p90 entre os pontos, para avisar quando o ruído é maior que o efeito. */
  maxSpread: number;
  /** O efeito é menor que a dispersão entre sementes. */
  noisy: boolean;
}

/** Lê a curva: quanto a nota muda e se a mudança passa do ruído entre sementes. */
export function judgeSweep(points: readonly SensitivityPoint[]): SensitivityVerdict | null {
  if (points.length < 2) return null;
  const sorted = [...points].sort((a, b) => a.value - b.value);
  const first = sorted[0]!;
  const last = sorted[sorted.length - 1]!;
  const best = points.reduce((a, b) => (b.score.p50 > a.score.p50 ? b : a));
  const worst = points.reduce((a, b) => (b.score.p50 < a.score.p50 ? b : a));
  const delta = last.score.p50 - first.score.p50;
  const range = best.score.p50 - worst.score.p50;
  const maxSpread = Math.max(...points.map((p) => p.score.p90 - p.score.p10));
  const strength = range >= 1 ? 'forte' : range >= 0.3 ? 'moderado' : 'fraco';
  return { delta, best, worst, strength, maxSpread, noisy: range < maxSpread / 2 };
}

/** Valor atual do controle no cenário base, para marcar na curva. */
export function currentValue(base: ScenarioConfig, spec: ParamSpec): number {
  return getParam(base, spec);
}
