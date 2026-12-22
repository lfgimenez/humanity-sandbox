import { describe, expect, it } from 'vitest';
import rawCohort from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import { SIMULATION_CONFIG } from '../src/engine/config';
import { runHappinessStep } from '../src/engine/culture';
import { runSimulation } from '../src/engine/simulation';
import type { Person, ReligiousPolicyModule } from '../src/engine/types';
import { SCENARIO_PRESETS } from '../src/scenarios/presets';

const cohortData = rawCohort as RawHumanityData;

function theocracyWith(templeFunding: number, years: number) {
  const base = SCENARIO_PRESETS.theocracy!;
  return runSimulation(
    cohortData,
    { ...base, religiousPolicy: { ...base.religiousPolicy, templeFunding }, seed: 7, durationYears: years },
    years,
    { lightMode: true }
  );
}

describe('E2: o financiamento de templos tem custo e benefício', () => {
  it('custo: os templos levam parte do orçamento, proporcional ao financiamento, e tiram das outras linhas', () => {
    const funded = theocracyWith(0.9, 1).ledgers[0]!;
    const unfunded = theocracyWith(0, 1).ledgers[0]!;
    // Year 1 has the same taxes in both runs: the budget is the same and only its split changes.
    expect(funded.effectivePublicBudget).toBeCloseTo(unfunded.effectivePublicBudget, 6);
    const temple = funded.templeBudget ?? 0;
    const share = temple / funded.effectivePublicBudget;
    expect(share).toBeGreaterThan(0.9 * SIMULATION_CONFIG.culture.templeFundingBudgetShare * 0.9);
    expect(share).toBeLessThanOrEqual(0.9 * SIMULATION_CONFIG.culture.templeFundingBudgetShare + 1e-9);
    expect(unfunded.templeBudget ?? 0).toBe(0);
    expect(funded.healthBudget).toBeLessThan(unfunded.healthBudget);
    expect(funded.educationBudget).toBeLessThan(unfunded.educationBudget);
  });

  it('benefício: templos financiados deixam os fiéis da fé financiada um pouco mais felizes, e só eles', () => {
    const st = runSimulation(cohortData, { ...SCENARIO_PRESETS.theocracy!, seed: 7, durationYears: 5 }, 5, {
      lightMode: true,
    });
    const policy = st.activeReligionPolicy;
    const happinessWith = (templeFunding: number) => {
      const persons = structuredClone(st.persons) as Person[];
      const relPolicy: ReligiousPolicyModule = { ...policy, templeFunding };
      runHappinessStep(st.year, persons, st.city, st.activeGovernment, st.activeEconomy, relPolicy, 0.35);
      return persons;
    };
    const funded = happinessWith(0.9);
    const unfunded = happinessWith(0);
    const official = policy.officialReligion;
    expect(official).not.toBeNull();
    let believers = 0;
    for (let i = 0; i < funded.length; i++) {
      const p = funded[i]!;
      if (!p.alive) continue;
      const diff = p.happiness - unfunded[i]!.happiness;
      if (p.religion === official) {
        believers++;
        expect(diff).toBeGreaterThanOrEqual(0);
        // Modest: at most 0.35 × the happiness weight of religious fit (0.05) × 100 × the 0.35 update share.
        expect(diff).toBeLessThan(1);
      } else {
        expect(diff).toBe(0);
      }
    }
    expect(believers).toBeGreaterThan(0);
    const mean = (ps: Person[]) => {
      const b = ps.filter((p) => p.alive && p.religion === official);
      return b.reduce((s, p) => s + p.happiness, 0) / b.length;
    };
    expect(mean(funded)).toBeGreaterThan(mean(unfunded));
  });
});
