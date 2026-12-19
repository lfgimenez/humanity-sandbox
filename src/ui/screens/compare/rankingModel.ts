import { isTechnicalTie, type SeedScoreSummary } from '../../../engine/seedScores';
import type { ScenarioConfig } from '../../../engine/types';

/** Largura da faixa p10–p90 a partir da qual a nota "depende da semente". */
export const SPREAD_THRESHOLD = 2;

export interface RankEntry {
  key: string;
  namePt: string;
  scenario: ScenarioConfig;
  summary: SeedScoreSummary;
}

export interface RankRow {
  key: string;
  namePt: string;
  rank: number;
  median: number;
  p10: number;
  p90: number;
  runs: number;
  /** Quantas sementes terminaram em extinção. */
  extinctRuns: number;
  extinctShare: number;
  dependsOnSeed: boolean;
  tieNote: string | null;
  entry: RankEntry;
}

export function tieNote(index: number, from: number, to: number): string {
  if (to - from === 1) {
    const other = index === from ? to : from;
    return `Empate técnico com o ${other + 1}º`;
  }
  return `Empate técnico do ${from + 1}º ao ${to + 1}º`;
}

/** Ordena por mediana e marca empates (`isTechnicalTie` do motor) e dependência da semente. */
export function buildRanking(entries: RankEntry[]): RankRow[] {
  const rows: RankRow[] = entries
    .map((entry) => {
      const s = entry.summary;
      return {
        key: entry.key,
        namePt: entry.namePt,
        rank: 0,
        median: s.median,
        p10: s.p10,
        p90: s.p90,
        runs: s.n,
        extinctRuns: s.scores.filter((x) => x.extinct).length,
        extinctShare: s.extinctShare,
        dependsOnSeed: s.p90 - s.p10 >= SPREAD_THRESHOLD,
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
    if (!last && isTechnicalTie(rows[i]!.entry.summary, rows[i + 1]!.entry.summary)) continue;
    if (i > start) {
      for (let j = start; j <= i; j += 1) rows[j]!.tieNote = tieNote(j, start, i);
    }
    start = i + 1;
  }
  return rows;
}

export function rankingTotals(rows: RankRow[]): { executions: number; extinctions: number } {
  return rows.reduce(
    (acc, r) => ({
      executions: acc.executions + r.runs,
      extinctions: acc.extinctions + r.extinctRuns,
    }),
    { executions: 0, extinctions: 0 }
  );
}
