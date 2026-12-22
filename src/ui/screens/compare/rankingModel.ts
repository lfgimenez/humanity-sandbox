import {
  SCORE_PILLAR_META,
  SCORE_WEIGHT_PROFILES,
  type ScoreWeightProfileId,
  type ScoreWeights,
} from '../../../engine/scoring';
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

/**
 * Q1: faixas de posições em empate técnico, em índices. Cada membro empata com o primeiro da faixa:
 * o empate não passa de vizinho em vizinho, senão o 1º acabaria empatado com o último.
 */
export function tieRanges(entries: readonly RankEntry[]): Array<{ from: number; to: number }> {
  const ranges: Array<{ from: number; to: number }> = [];
  let from = 0;
  for (let i = 1; i <= entries.length; i += 1) {
    if (i < entries.length && isTechnicalTie(entries[from]!.summary, entries[i]!.summary)) continue;
    if (i - 1 > from) ranges.push({ from, to: i - 1 });
    from = i;
  }
  return ranges;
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

  for (const { from, to } of tieRanges(rows.map((r) => r.entry))) {
    for (let j = from; j <= to; j += 1) rows[j]!.tieNote = tieNote(j, from, to);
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

/** F-06: pesos de um perfil em pontos percentuais, na ordem dos pilares de `SCORE_PILLAR_META`. */
export function profileWeightsPercent(id: ScoreWeightProfileId): number[] {
  const weights = SCORE_WEIGHT_PROFILES[id].weights;
  return (Object.keys(SCORE_PILLAR_META) as Array<keyof ScoreWeights>).map((k) => Math.round(weights[k] * 100));
}

/** Posição de cada cenário por chave, para comparar dois perfis de peso. */
export function rankMap(rows: RankRow[]): Record<string, number> {
  return Object.fromEntries(rows.map((r) => [r.key, r.rank]));
}

/**
 * F-06: quantas posições cada cenário subiu (positivo) ou desceu (negativo) em relação ao perfil anterior.
 * Cenário que não estava no ranking anterior fica de fora.
 */
export function rankChanges(rows: RankRow[], previous: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of rows) {
    const before = previous[r.key];
    if (before !== undefined) out[r.key] = before - r.rank;
  }
  return out;
}

/** Escolha de pesos na tela: um perfil pronto ou o modo livre. */
export type WeightChoice = ScoreWeightProfileId | 'free';

export const WEIGHT_PILLAR_KEYS = Object.keys(SCORE_PILLAR_META) as Array<keyof ScoreWeights>;

/** Pesos livres iniciais: o perfil equilibrado, em pontos de 0 a 100. */
export function initialFreeWeights(): ScoreWeights {
  const base = SCORE_WEIGHT_PROFILES.balanced.weights;
  return Object.fromEntries(WEIGHT_PILLAR_KEYS.map((k) => [k, Math.round(base[k] * 100)])) as ScoreWeights;
}

/**
 * Normaliza pesos livres para somar 1. Se todos forem zero, volta ao perfil equilibrado, porque uma nota sem
 * nenhum pilar não existe.
 */
export function normalizeFreeWeights(raw: ScoreWeights): ScoreWeights {
  const clean = WEIGHT_PILLAR_KEYS.map((k) => (Number.isFinite(raw[k]) ? Math.max(0, raw[k]) : 0));
  const sum = clean.reduce((s, v) => s + v, 0);
  if (sum <= 0) return { ...SCORE_WEIGHT_PROFILES.balanced.weights };
  return Object.fromEntries(WEIGHT_PILLAR_KEYS.map((k, i) => [k, clean[i]! / sum])) as ScoreWeights;
}

/** Pesos em pontos percentuais inteiros, na ordem dos pilares. */
export function weightsPercent(weights: ScoreWeights): number[] {
  return WEIGHT_PILLAR_KEYS.map((k) => Math.round(weights[k] * 100));
}

/** Pesos e rótulo que vão ao ranking para a escolha atual. */
export function resolveWeightChoice(
  choice: WeightChoice,
  freeRaw: ScoreWeights
): { weights: ScoreWeights; label: string; description: string } {
  if (choice === 'free') {
    const weights = normalizeFreeWeights(freeRaw);
    return {
      weights,
      label: `Livre (${weightsPercent(weights).join('/')})`,
      description: 'Pesos escolhidos por você. Eles somam 100% depois de normalizados.',
    };
  }
  const profile = SCORE_WEIGHT_PROFILES[choice];
  return { weights: profile.weights, label: profile.labelPt, description: profile.descriptionPt };
}
