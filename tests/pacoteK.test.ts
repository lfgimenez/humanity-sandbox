// Pacote K: pendências da trilha do motor.
import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import { computeOpenPopulationInflow } from '../src/engine/demography';
import { inferExtinctionCausePt, runSimulation } from '../src/engine/simulation';
import { createScenario, SCENARIO_PRESETS } from '../src/scenarios/presets';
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

describe('Pacote K — item 5: F-05, população aberta', () => {
  const town = {
    population: 40,
    recentPeakPopulation: 100,
    unemploymentRate: 0.04,
    avgHunger: 0,
    incomeToSubsistence: 3,
    security: 0.8,
    civilLiberty: 0.8,
    threatened: false,
  };

  it('uma cidade próspera que perdeu gente atrai colonos; com fome, ameaça ou no pico, não', () => {
    expect(computeOpenPopulationInflow(town)).toBeGreaterThan(1);
    expect(computeOpenPopulationInflow({ ...town, avgHunger: 0.15 })).toBe(0);
    expect(computeOpenPopulationInflow({ ...town, threatened: true })).toBe(0);
    expect(computeOpenPopulationInflow({ ...town, recentPeakPopulation: 40 })).toBe(0);
    expect(computeOpenPopulationInflow({ ...town, unemploymentRate: 0.3, civilLiberty: 0.1 })).toBeLessThan(
      computeOpenPopulationInflow(town)
    );
  });

  it('a população é fechada por padrão e openPopulation: true traz colonos', () => {
    expect(createScenario({ ...SCENARIO_PRESETS.state_capitalism_tech!, openPopulation: undefined }).openPopulation).toBe(false);
    const run = (openPopulation: boolean) =>
      runSimulation(
        rawData as never,
        createScenario({ ...SCENARIO_PRESETS.state_capitalism_tech!, seed: 1, durationYears: 300, regimeLocked: true, openPopulation }),
        300,
        { lightMode: true }
      );
    const closed = run(false);
    const open = run(true);
    expect(closed.metrics.reduce((s, m) => s + (m.immigrants ?? 0), 0)).toBe(0);
    expect(open.metrics.reduce((s, m) => s + (m.immigrants ?? 0), 0)).toBeGreaterThan(0);
    expect(open.metrics[open.metrics.length - 1]!.population).toBeGreaterThan(
      closed.metrics[closed.metrics.length - 1]!.population
    );
  }, 120_000);
});

describe('Pacote K — item 6: versão da nota', () => {
  it('o modelo da nota do Pacote F é a versão 2', async () => {
    const scoring = await import('../src/engine/scoring');
    expect(scoring.SCORE_MODEL_VERSION).toBe(2);
  });
});

describe('Pacote K — item 7: carregador da coorte', () => {
  it('"saúde de primeira" na biografia reduz a fragilidade, mesmo sem renda alta', async () => {
    const { loadInitialCohort } = await import('../src/data/loader');
    const { SeededPRNG } = await import('../src/engine/prng');
    const fragilityOf = (bio: string): number => {
      const data = JSON.parse(JSON.stringify(rawData)) as typeof rawData;
      const emma = data.personagens.find((p) => p.id === 5)!;
      emma.renda = 'renda média';
      emma.bio = bio;
      const world = loadInitialCohort(data as never, new SeededPRNG(42));
      return world.persons.find((p) => p.id === 5)!.healthFragility;
    };
    const withPhrase = fragilityOf('Ex-professora, viúva, vive de pensão e imóvel próprio, com saúde de primeira linha.');
    const without = fragilityOf('Ex-professora, viúva, vive de pensão e imóvel próprio.');
    expect(without - withPhrase).toBeCloseTo(0.12, 5);
  });
});
