import { describe, expect, it } from 'vitest';
import type { MonteCarloResult, ScenarioConfig } from '../src/engine/types';
import { SCENARIO_PRESETS } from '../src/scenarios/presets';
import {
  SPREAD_THRESHOLD,
  buildRanking,
  isTechnicalTie,
  rankingTotals,
  type RankEntry,
} from '../src/ui/screens/compare/rankingModel';

function entry(key: string, min: number, median: number, max: number, extra: { stable?: number; extinct?: number } = {}): RankEntry {
  const scenario = { ...SCENARIO_PRESETS.baseline!, id: key, namePt: key } as ScenarioConfig;
  const result = {
    runs: 10,
    summary: {
      overallScore: { min, p10: min, p50: median, mean: median, p90: max, max, stdDev: 0 },
      regimeStabilityRate: extra.stable ?? 1,
      extinctRuns: extra.extinct ?? 0,
    },
  } as unknown as MonteCarloResult;
  return { key, namePt: key, scenario, result };
}

describe('Interface: ranking por sementes (H4)', () => {
  it('ordena pela mediana, do maior para o menor', () => {
    const rows = buildRanking([entry('b', 5, 6, 7), entry('a', 8, 9, 9.5), entry('c', 1, 2, 3)]);
    expect(rows.map((r) => r.key)).toEqual(['a', 'b', 'c']);
    expect(rows.map((r) => r.rank)).toEqual([1, 2, 3]);
  });

  it('marca empate técnico quando a mediana de cada um cai na faixa do outro', () => {
    const a = { median: 8.45, min: 8.38, max: 8.57 };
    const b = { median: 8.38, min: 8.26, max: 8.49 };
    const c = { median: 8.24, min: 8.09, max: 8.32 };
    expect(isTechnicalTie(a, b)).toBe(true);
    expect(isTechnicalTie(b, c)).toBe(false);
  });

  it('escreve o empate de dois e o de uma sequência', () => {
    const rows = buildRanking([
      entry('a', 8.38, 8.45, 8.57),
      entry('b', 8.26, 8.38, 8.49),
      entry('c', 8.09, 8.24, 8.32),
      entry('d', 7.8, 7.9, 7.98),
      entry('e', 7.71, 7.87, 7.96),
      entry('f', 7.7, 7.86, 7.96),
    ]);
    expect(rows[0]!.tieNote).toBe('Empate técnico com o 2º');
    expect(rows[1]!.tieNote).toBe('Empate técnico com o 1º');
    expect(rows[2]!.tieNote).toBeNull();
    expect(rows[3]!.tieNote).toBe('Empate técnico do 4º ao 6º');
    expect(rows[5]!.tieNote).toBe('Empate técnico do 4º ao 6º');
  });

  it('avisa que depende da semente quando a faixa é larga', () => {
    const rows = buildRanking([entry('largo', 4.15, 6.68, 7.39), entry('curto', 6.43, 6.88, 7.2)]);
    const largo = rows.find((r) => r.key === 'largo')!;
    expect(largo.max - largo.min).toBeGreaterThanOrEqual(SPREAD_THRESHOLD);
    expect(largo.dependsOnSeed).toBe(true);
    expect(rows.find((r) => r.key === 'curto')!.dependsOnSeed).toBe(false);
  });

  it('conta troca de regime e extinções no total', () => {
    const rows = buildRanking([
      entry('x', 5, 6, 7, { stable: 0.7, extinct: 1 }),
      entry('y', 5, 6.5, 7, { stable: 1, extinct: 0 }),
    ]);
    expect(rows.find((r) => r.key === 'x')!.regimeChangeRuns).toBe(3);
    expect(rankingTotals(rows)).toEqual({ executions: 20, extinctions: 1, regimeChanges: 3 });
  });
});
