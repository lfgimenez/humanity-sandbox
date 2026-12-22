import { describe, expect, it } from 'vitest';
import rawCohort from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import * as demographyEngine from '../src/engine/demography';
import { GOVERNMENT_PRESETS } from '../src/engine/institutions';
import { runSimulation } from '../src/engine/simulation';
import { SCENARIO_PRESETS, createScenario } from '../src/scenarios/presets';

const cohortData = rawCohort as RawHumanityData;

type FamilyPolicyFn = (input: {
  population: number;
  recentPeakPopulation: number;
  gov: (typeof GOVERNMENT_PRESETS)['social_democracy'];
}) => number;

describe('P2-18b: resposta da política familiar ao declínio populacional', () => {
  it('só responde a uma cidade que encolheu, na proporção do compromisso do Estado, e nunca sem Estado', () => {
    const fn = (demographyEngine as unknown as { computeFamilyPolicyFertilityMultiplier?: FamilyPolicyFn })
      .computeFamilyPolicyFertilityMultiplier;
    expect(fn).toBeTypeOf('function');
    const shrunk = { population: 60, recentPeakPopulation: 120 };
    const socdem = fn!({ ...shrunk, gov: GOVERNMENT_PRESETS.social_democracy });
    const liberal = fn!({ ...shrunk, gov: GOVERNMENT_PRESETS.liberal_democracy });
    const anarchy = fn!({ ...shrunk, gov: GOVERNMENT_PRESETS.anarchy });
    expect(socdem).toBeGreaterThan(liberal);
    expect(liberal).toBeGreaterThan(1);
    expect(socdem).toBeLessThanOrEqual(1.3);
    expect(anarchy).toBe(1);
    expect(fn!({ population: 120, recentPeakPopulation: 120, gov: GOVERNMENT_PRESETS.social_democracy })).toBe(1);
  });

  // R2: zero extinções em 10 sementes dependia da semente. Em 60 sementes de três democracias, houve 2
  // extinções em 180 histórias antes da R1 e 2 depois. O critério passou a ser a taxa, com limite de 5%.
  it.each(['social_democracy', 'baseline'] as const)(
    '%s: no máximo 5%% de 60 sementes se extinguem ou ficam abaixo de 30 habitantes em 500 anos',
    (presetId) => {
      const failures: string[] = [];
      const seeds = 60;
      for (let seed = 1; seed <= seeds; seed++) {
        const sim = runSimulation(
          cohortData,
          createScenario({ ...SCENARIO_PRESETS[presetId]!, seed, durationYears: 500 }),
          500,
          { lightMode: true }
        );
        const pop = sim.metrics[sim.metrics.length - 1]!.population;
        if (sim.civilizationEnded || pop < 30) failures.push(`${presetId} semente ${seed}: ${pop} no Ano ${sim.year}`);
      }
      expect(failures.length, failures.join('; ')).toBeLessThanOrEqual(seeds * 0.05);
    },
    900_000
  );
});
