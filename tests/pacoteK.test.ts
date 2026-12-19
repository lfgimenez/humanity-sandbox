// Pacote K: pendências da trilha do motor.
import { describe, expect, it } from 'vitest';
import { inferExtinctionCausePt } from '../src/engine/simulation';
import type { SimulationEvent, YearMetrics } from '../src/engine/types';

describe('Pacote K — item 5: causa da extinção', () => {
  const metric = (year: number, population: number, avgHunger: number, totalFertilityRate: number) =>
    ({ year, population, avgHunger, totalFertilityRate }) as unknown as YearMetrics;
  const drought: SimulationEvent = {
    year: 427,
    type: 'global_event',
    descriptionPt: 'Seca / Safra ruim atingiu a cidade (−30% de alimentos por 2 anos).',
  };

  it('uma seca recente sem fome não vira "catástrofe" no fim de uma sociedade envelhecida', () => {
    const cause = inferExtinctionCausePt(
      {
        events: [drought],
        metrics: [metric(436, 3, 0, 1.2), metric(437, 1, 0.02, 1.2), metric(438, 0, 0, 0)],
        activeChallenges: [],
        activeEvents: [],
        city: { security: 0.8 } as never,
      },
      438,
      []
    );
    expect(cause).toBe('Envelhecimento populacional e fecundidade abaixo da reposição');
  });

  it('a seca recente com fome alta continua contando como catástrofe', () => {
    const cause = inferExtinctionCausePt(
      {
        events: [drought],
        metrics: [metric(436, 30, 0.3, 1.2), metric(437, 9, 0.3, 1.2), metric(438, 0, 0, 0)],
        activeChallenges: [],
        activeEvents: [],
        city: { security: 0.8 } as never,
      },
      438,
      []
    );
    expect(cause).toBe('Catástrofe severa e colapso das condições ambientais e alimentares');
  });
});
