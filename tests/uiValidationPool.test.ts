import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import { runSimulation } from '../src/engine/simulation';
import { runMonteCarloPool, runSeedMetricsPool } from '../src/engine/workerClient';
import { BASELINE_SCENARIO } from '../src/scenarios/presets';
import { makeMockWorker } from './helpers/mockWorker';

describe('P0-2: validação no pool de workers', () => {
  it('devolve só as métricas, iguais às da simulação completa, na ordem das sementes', async () => {
    const seeds = [42, 7];
    const series = await runSeedMetricsPool(BASELINE_SCENARIO, seeds, 12, { workerFactory: makeMockWorker });
    expect(series).toHaveLength(2);
    seeds.forEach((seed, i) => {
      const full = runSimulation(rawData as RawHumanityData, { ...BASELINE_SCENARIO, seed, durationYears: 12 }, 12);
      const got = series[i]!;
      expect(got[got.length - 1]!.year).toBe(12);
      expect(got[12]!.lifeExpectancy).toBeCloseTo(full.metrics[12]!.lifeExpectancy, 6);
      expect(got[12]!.incomeGini).toBeCloseTo(full.metrics[12]!.incomeGini, 6);
      expect(got[12]!.population).toBe(full.metrics[12]!.population);
    });
  });
});

describe('P1-3: Monte Carlo com sementes exatas', () => {
  it('usa as sementes pedidas em vez de semente + i × 7919', async () => {
    const r = await runMonteCarloPool(BASELINE_SCENARIO, 2, 8, { workerFactory: makeMockWorker, seeds: [1, 2, 3] });
    expect(r.seeds).toEqual([1, 2, 3]);
  });
});
