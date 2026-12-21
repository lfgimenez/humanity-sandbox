import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import { createWorkerHandler } from '../src/engine/simulation.worker';
import type { DecreeId, WorkerRequest, WorkerResponse } from '../src/engine/types';
import { BASELINE_SCENARIO } from '../src/scenarios/presets';
import { applyDecreesAt, stepWithDecrees, type DecreeStepClient } from '../src/ui/components/scenarios/comparatorDecrees';

function makeClient() {
  const handler = createWorkerHandler(rawData as RawHumanityData);
  let n = 0;
  const send = (req: Omit<WorkerRequest, 'id'>): WorkerResponse => handler({ ...req, id: `r${++n}` } as WorkerRequest);
  const client: DecreeStepClient & { init(): void; decreeYears: number[]; year: number } = {
    decreeYears: [],
    year: 0,
    init() {
      send({ type: 'INIT', scenario: { ...BASELINE_SCENARIO, seed: 42, durationYears: 60 } } as Omit<WorkerRequest, 'id'>);
    },
    async step(years: number) {
      const res = send({ type: 'STEP', years } as Omit<WorkerRequest, 'id'>);
      if (!res.ok || res.type !== 'STEP_DELTA') throw new Error('step');
      client.year = res.payload.year;
      return res.payload;
    },
    async applyDecree(decreeId: DecreeId) {
      client.decreeYears.push(client.year);
      const res = send({ type: 'APPLY_DECREE', decreeId } as Omit<WorkerRequest, 'id'>);
      if (!res.ok || res.type !== 'DECREE_APPLIED') throw new Error('decree');
      return { event: res.event };
    },
  };
  return client;
}

describe('P1-8: Comparar refaz os decretos do cenário atual', () => {
  const decrees = [{ year: 30, decreeId: 'education_expansion' as DecreeId }];

  it('aplica o decreto no mesmo ano, mesmo avançando de 60 em 60', async () => {
    const c = makeClient();
    c.init();
    const delta = await stepWithDecrees(c, 0, 60, decrees);
    expect(c.decreeYears).toEqual([30]);
    expect(delta.year).toBe(60);
    expect(delta.newMetrics).toHaveLength(60);
    expect(delta.newEvents.some((e) => e.type === 'decree' && e.year === 30)).toBe(true);
  });

  it('dá a mesma história da tela Simular (passo a passo com o decreto no Ano 30)', async () => {
    const sim = makeClient();
    sim.init();
    await sim.step(30);
    await applyDecreesAt(sim, 30, decrees);
    const simEnd = await sim.step(30);

    const cmp = makeClient();
    cmp.init();
    await stepWithDecrees(cmp, 0, 10, decrees);
    const cmpEnd = await stepWithDecrees(cmp, 10, 50, decrees);

    const a = simEnd.newMetrics[simEnd.newMetrics.length - 1]!;
    const b = cmpEnd.newMetrics[cmpEnd.newMetrics.length - 1]!;
    expect(b.year).toBe(60);
    expect(b.population).toBe(a.population);
    expect(b.gdpPerCapita).toBeCloseTo(a.gdpPerCapita, 6);
  });
});
