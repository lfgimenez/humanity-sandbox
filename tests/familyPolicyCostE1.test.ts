import { afterEach, describe, expect, it } from 'vitest';
import rawCohort from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import { SIMULATION_CONFIG } from '../src/engine/config';
import * as economy from '../src/engine/economy';
import { validateYearLedger } from '../src/engine/ledger';
import { runSimulation } from '../src/engine/simulation';
import { SCENARIO_PRESETS } from '../src/scenarios/presets';

const cohortData = rawCohort as RawHumanityData;
const fertilityConfig = SIMULATION_CONFIG.fertility as unknown as Record<string, number>;
const originalCost = fertilityConfig.familyPolicyCostPerWoman;

type CostFn = (boost: number, fertileWomen: number, gdpPerCapita: number) => number;

function runShrinkingCity(years = 300) {
  // A rich technocracy in an aging environment: the city shrinks and the family policy responds.
  return runSimulation(
    cohortData,
    { ...SCENARIO_PRESETS.state_capitalism_tech!, seed: 1, durationYears: years, openPopulation: false },
    years,
    { lightMode: true }
  );
}

describe('E1: custo fiscal da política familiar', () => {
  afterEach(() => {
    fertilityConfig.familyPolicyCostPerWoman = originalCost;
  });

  it('a resposta completa custa entre 1% e 2% do PIB numa cidade com 22% de mulheres em idade fértil', () => {
    const cost = (economy as unknown as { computeFamilyPolicyCost?: CostFn }).computeFamilyPolicyCost;
    expect(cost).toBeTypeOf('function');
    const gdpPerCapita = 50_000;
    const share = cost!(SIMULATION_CONFIG.fertility.familyPolicyMaxBoost, 22, gdpPerCapita) / (100 * gdpPerCapita);
    expect(share).toBeGreaterThanOrEqual(0.01);
    expect(share).toBeLessThanOrEqual(0.02);
    expect(cost!(0, 22, gdpPerCapita)).toBe(0);
  });

  it('com a política ativa, o orçamento público paga a política familiar e o razão fecha', () => {
    const sim = runShrinkingCity();
    const paid = sim.ledgers.filter((l) => (l.familyPolicyBudget ?? 0) > 0);
    expect(paid.length).toBeGreaterThan(0);
    for (const l of paid) {
      expect(l.familyPolicyBudget! / l.gdp).toBeLessThanOrEqual(0.025);
      // The benefit is a transfer to families: it sits inside the transfer line and the budget still closes.
      expect(l.transferBudget).toBeGreaterThanOrEqual(l.familyPolicyBudget!);
      expect(validateYearLedger(l).balanced).toBe(true);
    }
  }, 120_000);

  it('com custo zero, a política familiar não tira nada do orçamento', () => {
    fertilityConfig.familyPolicyCostPerWoman = 0;
    const sim = runShrinkingCity();
    expect(sim.ledgers.every((l) => (l.familyPolicyBudget ?? 0) === 0)).toBe(true);
  }, 120_000);
});
