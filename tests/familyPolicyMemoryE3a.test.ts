import { describe, expect, it } from 'vitest';
import rawCohort from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import { SIMULATION_CONFIG } from '../src/engine/config';
import { computeFamilyPolicyFertilityMultiplier } from '../src/engine/demography';
import { createSimulation, stepYear } from '../src/engine/simulation';
import { SCENARIO_PRESETS } from '../src/scenarios/presets';

const cohortData = rawCohort as RawHumanityData;

describe('E3a: a política familiar não esquece um declínio lento', () => {
  it('a referência guarda o pico com decaimento lento, e a resposta segue completa depois de séculos de declínio', () => {
    // The aging metropolis shrinks slowly for centuries: the old 100-year window let the reference fall
    // with the population, and the response faded.
    const st = createSimulation(
      cohortData,
      { ...SCENARIO_PRESETS.state_capitalism_tech!, seed: 2, durationYears: 400, openPopulation: false },
      { lightMode: true }
    );
    let checked = 0;
    for (let y = 1; y <= 400 && !st.civilizationEnded; y++) {
      stepYear(st, { lightMode: true });
      if (y % 50 !== 0) continue;
      // Peak of every finished year before this one (this year's births come after the policy is set).
      const peak = Math.max(...st.metrics.slice(0, -1).map((m) => m.population));
      const decay = SIMULATION_CONFIG.fertility.familyPolicyReferenceDecayPerYear;
      expect(st.city.familyPolicyReferencePopulation).toBeGreaterThanOrEqual(peak * (1 - decay) ** y - 1e-9);
      const pop = st.metrics[st.metrics.length - 1]!.population;
      const reference = st.city.familyPolicyReferencePopulation!;
      if (pop > 0 && pop <= reference * (1 - SIMULATION_CONFIG.fertility.familyPolicyFullLoss) * 0.9) {
        const full = computeFamilyPolicyFertilityMultiplier({
          population: 1,
          recentPeakPopulation: 100,
          gov: st.activeGovernment,
        });
        expect(st.city.familyPolicyDesiredMultiplier).toBeCloseTo(full, 9);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(0);
  }, 120_000);
});
