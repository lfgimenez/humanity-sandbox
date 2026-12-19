import type { MonteCarloResult, ScenarioConfig } from '../../../engine/types';

/** Largura da faixa (pior a melhor semente) a partir da qual a nota "depende da semente". */
export const SPREAD_THRESHOLD = 2.5;

export interface RankEntry {
  key: string;
  namePt: string;
  scenario: ScenarioConfig;
  result: MonteCarloResult;
}

export interface RankRow {
  key: string;
  namePt: string;
  rank: number;
  median: number;
  min: number;
  max: number;
  runs: number;
  extinctRuns: number;
  regimeChangeRuns: number;
  dependsOnSeed: boolean;
  tieNote: string | null;
  entry: RankEntry;
}

const EPS = 1e-9;

function within(v: number, lo: number, hi: number): boolean {
  return v >= lo - EPS && v <= hi + EPS;
}

/** Empate técnico: a mediana de cada um cai dentro da faixa do outro. */
export function isTechnicalTie(
  a: { median: number; min: number; max: number },
  b: { median: number; min: number; max: number }
): boolean {
  return within(a.median, b.min, b.max) && within(b.median, a.min, a.max);
}

export function tieNote(index: number, from: number, to: number): string {
  if (to - from === 1) {
    const other = index === from ? to : from;
    return `Empate técnico com o ${other + 1}º`;
  }
  return `Empate técnico do ${from + 1}º ao ${to + 1}º`;
}

/** Ordena por mediana e marca empates e dependência da semente. */
export function buildRanking(entries: RankEntry[]): RankRow[] {
  const rows: RankRow[] = entries
    .map((entry) => {
      const s = entry.result.summary;
      return {
        key: entry.key,
        namePt: entry.namePt,
        rank: 0,
        median: s.overallScore.p50,
        min: s.overallScore.min,
        max: s.overallScore.max,
        runs: entry.result.runs,
        extinctRuns: s.extinctRuns,
        regimeChangeRuns: Math.round((1 - s.regimeStabilityRate) * entry.result.runs),
        dependsOnSeed: s.overallScore.max - s.overallScore.min >= SPREAD_THRESHOLD,
        tieNote: null as string | null,
        entry,
      };
    })
    .sort((a, b) => b.median - a.median || a.namePt.localeCompare(b.namePt, 'pt-BR'));

  rows.forEach((r, i) => {
    r.rank = i + 1;
  });

  let start = 0;
  for (let i = 0; i < rows.length; i += 1) {
    const last = i === rows.length - 1;
    if (!last && isTechnicalTie(rows[i]!, rows[i + 1]!)) continue;
    if (i > start) {
      for (let j = start; j <= i; j += 1) rows[j]!.tieNote = tieNote(j, start, i);
    }
    start = i + 1;
  }
  return rows;
}

export function rankingTotals(rows: RankRow[]): { executions: number; extinctions: number; regimeChanges: number } {
  return rows.reduce(
    (acc, r) => ({
      executions: acc.executions + r.runs,
      extinctions: acc.extinctions + r.extinctRuns,
      regimeChanges: acc.regimeChanges + r.regimeChangeRuns,
    }),
    { executions: 0, extinctions: 0, regimeChanges: 0 }
  );
}
