import { describe, expect, it } from 'vitest';
import { summarizeSeedScores } from '../src/engine/seedScores';
import { SCENARIO_PRESETS } from '../src/scenarios/presets';
import {
  RANKING_BASE_SEED,
  rankingSeeds,
  runRankingJob,
  type RunScoreAcrossSeeds,
} from '../src/ui/screens/compare/useRanking';

const scenario = SCENARIO_PRESETS.baseline!;

describe('Interface: lote do ranking com a nota entre sementes (F-01)', () => {
  it('gera as sementes 1 a N', () => {
    expect(rankingSeeds(3)).toEqual([RANKING_BASE_SEED, RANKING_BASE_SEED + 1, RANKING_BASE_SEED + 2]);
  });

  it('roda um cenário por vez com as mesmas sementes e os pesos pedidos', async () => {
    const calls: Array<{ seeds: readonly number[]; years: number; weights: unknown }> = [];
    const run: RunScoreAcrossSeeds = async (_s, seeds, years, options) => {
      calls.push({ seeds, years, weights: options?.weights });
      options?.onProgress?.({ completedRuns: seeds.length, totalRuns: seeds.length, elapsedMs: 1 });
      return summarizeSeedScores(seeds.map((seed) => ({ seed, overall: 6, extinct: false })));
    };
    const progress: number[] = [];
    const entries = await runRankingJob(
      {
        scenarios: [
          { key: 'a', scenario },
          { key: 'b', scenario },
        ],
        runs: 4,
        years: 80,
        weights: { wellbeing: 1, prosperity: 0, equity: 0, institutions: 0, environment: 0, demography: 0 },
      },
      run,
      new AbortController().signal,
      { onProgress: (p) => progress.push(p.scenarioIndex) }
    );
    expect(entries.map((e) => e.key)).toEqual(['a', 'b']);
    expect(calls.map((c) => c.seeds)).toEqual([[1, 2, 3, 4], [1, 2, 3, 4]]);
    expect(calls[0]!.years).toBe(80);
    expect(calls[0]!.weights).toMatchObject({ wellbeing: 1 });
    expect(progress).toContain(1);
    expect(entries[0]!.scenario.durationYears).toBe(80);
  });

  it('cancela por AbortSignal com AbortError', async () => {
    const controller = new AbortController();
    const run: RunScoreAcrossSeeds = (_s, _seeds, _y, options) =>
      new Promise((_resolve, reject) => {
        options?.signal?.addEventListener('abort', () => {
          const err = new Error('cancelado');
          err.name = 'AbortError';
          reject(err);
        });
      });
    const pending = runRankingJob({ scenarios: [{ key: 'a', scenario }], runs: 3, years: 50 }, run, controller.signal);
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('sem cenários devolve lista vazia (estado vazio)', async () => {
    const run: RunScoreAcrossSeeds = async () => summarizeSeedScores([]);
    expect(await runRankingJob({ scenarios: [], runs: 3, years: 50 }, run, new AbortController().signal)).toEqual([]);
  });
});
