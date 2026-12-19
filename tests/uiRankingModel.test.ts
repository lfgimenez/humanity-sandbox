import { describe, expect, it } from 'vitest';
import { SCORE_WEIGHT_PROFILES } from '../src/engine/scoring';
import { summarizeSeedScores, type SeedScore, type SeedScoreSummary } from '../src/engine/seedScores';
import type { ScenarioConfig } from '../src/engine/types';
import { SCENARIO_PRESETS } from '../src/scenarios/presets';
import {
  SPREAD_THRESHOLD,
  buildRanking,
  profileWeightsPercent,
  rankChanges,
  rankMap,
  rankingTotals,
  type RankEntry,
} from '../src/ui/screens/compare/rankingModel';

/** Resumo com a mediana e o desvio dados (F-01: o ranking usa o resumo do motor). */
function summary(median: number, p10: number, p90: number, stdDev: number, extinctSeeds = 0, n = 10): SeedScoreSummary {
  const scores: SeedScore[] = Array.from({ length: n }, (_, i) => ({
    seed: i + 1,
    overall: median,
    extinct: i < extinctSeeds,
  }));
  return { ...summarizeSeedScores(scores), median, p10, p90, stdDev };
}

function entry(key: string, s: SeedScoreSummary): RankEntry {
  const scenario = { ...SCENARIO_PRESETS.baseline!, id: key, namePt: key } as ScenarioConfig;
  return { key, namePt: key, scenario, summary: s };
}

describe('Interface: ranking por sementes (F-01)', () => {
  it('ordena pela mediana, do maior para o menor', () => {
    const rows = buildRanking([
      entry('b', summary(6, 5, 7, 0.1)),
      entry('a', summary(9, 8, 9.5, 0.1)),
      entry('c', summary(2, 1, 3, 0.1)),
    ]);
    expect(rows.map((r) => r.key)).toEqual(['a', 'b', 'c']);
    expect(rows.map((r) => r.rank)).toEqual([1, 2, 3]);
  });

  it('marca empate técnico pelo critério do motor: diferença menor que o desvio entre sementes', () => {
    const rows = buildRanking([
      entry('a', summary(8.45, 8.3, 8.6, 0.2)),
      entry('b', summary(8.38, 8.2, 8.5, 0.2)),
      entry('c', summary(7.5, 7.4, 7.6, 0.2)),
    ]);
    expect(rows[0]!.tieNote).toBe('Empate técnico com o 2º');
    expect(rows[1]!.tieNote).toBe('Empate técnico com o 1º');
    expect(rows[2]!.tieNote).toBeNull();
  });

  it('escreve o empate de uma sequência', () => {
    const rows = buildRanking([
      entry('a', summary(9, 8.9, 9.1, 0.05)),
      entry('d', summary(7.9, 7.5, 8.3, 0.3)),
      entry('e', summary(7.87, 7.5, 8.3, 0.3)),
      entry('f', summary(7.86, 7.5, 8.3, 0.3)),
    ]);
    expect(rows[0]!.tieNote).toBeNull();
    expect(rows[1]!.tieNote).toBe('Empate técnico do 2º ao 4º');
    expect(rows[3]!.tieNote).toBe('Empate técnico do 2º ao 4º');
  });

  it('avisa que depende da semente quando a faixa p10–p90 é larga', () => {
    const rows = buildRanking([
      entry('largo', summary(6.68, 4.15, 7.39, 1.2)),
      entry('curto', summary(6.88, 6.43, 7.2, 0.3)),
    ]);
    const largo = rows.find((r) => r.key === 'largo')!;
    expect(largo.p90 - largo.p10).toBeGreaterThanOrEqual(SPREAD_THRESHOLD);
    expect(largo.dependsOnSeed).toBe(true);
    expect(rows.find((r) => r.key === 'curto')!.dependsOnSeed).toBe(false);
  });

  it('conta as extinções no total', () => {
    const rows = buildRanking([
      entry('x', summary(6, 5, 7, 0.5, 2)),
      entry('y', summary(6.5, 5, 7, 0.5, 0)),
    ]);
    expect(rows.find((r) => r.key === 'x')!.extinctRuns).toBe(2);
    expect(rankingTotals(rows)).toEqual({ executions: 20, extinctions: 2 });
  });

  it('sem cenários, a tabela fica vazia (estado vazio)', () => {
    expect(buildRanking([])).toEqual([]);
    expect(rankingTotals([])).toEqual({ executions: 0, extinctions: 0 });
  });
});

describe('Interface: perfis de peso no ranking (F-06)', () => {
  it('mostra os pesos de cada perfil em pontos percentuais, somando 100', () => {
    for (const id of Object.keys(SCORE_WEIGHT_PROFILES) as Array<keyof typeof SCORE_WEIGHT_PROFILES>) {
      const pct = profileWeightsPercent(id);
      expect(pct).toHaveLength(6);
      expect(pct.reduce((a, b) => a + b, 0)).toBe(100);
    }
    expect(profileWeightsPercent('balanced')).toEqual([25, 20, 18, 15, 12, 10]);
  });

  it('diz quem subiu e quem desceu entre dois perfis', () => {
    const before = buildRanking([
      entry('a', summary(9, 8, 9.5, 0.1)),
      entry('b', summary(7, 6, 8, 0.1)),
      entry('c', summary(5, 4, 6, 0.1)),
    ]);
    const after = buildRanking([
      entry('a', summary(6, 5, 7, 0.1)),
      entry('b', summary(7, 6, 8, 0.1)),
      entry('c', summary(8, 7, 9, 0.1)),
      entry('d', summary(1, 0, 2, 0.1)),
    ]);
    const changes = rankChanges(after, rankMap(before));
    expect(changes).toEqual({ c: 2, b: 0, a: -2 });
  });
});
