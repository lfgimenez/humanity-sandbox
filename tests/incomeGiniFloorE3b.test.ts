import { describe, expect, it } from 'vitest';
import rawCohort from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import { SIMULATION_CONFIG } from '../src/engine/config';
import * as economy from '../src/engine/economy';
import { computeGini } from '../src/engine/metrics';
import { runSimulation } from '../src/engine/simulation';
import type { Person } from '../src/engine/types';
import { SCENARIO_PRESETS } from '../src/scenarios/presets';

const cohortData = rawCohort as RawHumanityData;
type FloorFn = (adults: Person[], floorGini: number) => number;
const floorFn = () =>
  (economy as unknown as { applyIncomeDispersionFloor?: FloorFn }).applyIncomeDispersionFloor;

const adult = (annualIncome: number, roleTier: number) => ({ annualIncome, roleTier }) as unknown as Person;

describe('E3b: piso de desigualdade de renda depois da redistribuição', () => {
  it('renda igualada demais volta a se espalhar pela produtividade, sem mudar o total', () => {
    const fn = floorFn();
    expect(fn).toBeTypeOf('function');
    const tiers = [0.4, 0.6, 0.8, 0.9, 1, 1, 1.1, 1.3, 1.6, 2.1];
    const flat = tiers.map((t) => adult(1000, t));
    expect(fn!(flat, 0.2)).toBeGreaterThan(0);
    const incomes = flat.map((p) => p.annualIncome);
    expect(computeGini(incomes)).toBeCloseTo(0.2, 3);
    expect(incomes.reduce((s, v) => s + v, 0)).toBeCloseTo(10_000, 6);
    // Richer in productivity stays richer in income.
    expect(flat[9]!.annualIncome).toBeGreaterThan(flat[0]!.annualIncome);
  });

  it('não mexe numa distribuição que já está acima do piso', () => {
    const unequal = [adult(200, 1), adult(800, 1), adult(3000, 1), adult(9000, 1)];
    const before = unequal.map((p) => p.annualIncome);
    expect(floorFn()!(unequal, 0.2)).toBe(0);
    expect(unequal.map((p) => p.annualIncome)).toEqual(before);
  });

  it('o comunismo utópico não termina com Gini de renda abaixo de 0,15', () => {
    const sim = runSimulation(
      cohortData,
      { ...SCENARIO_PRESETS.utopian_communism!, seed: 42, durationYears: 300 },
      300,
      { lightMode: true }
    );
    const ginis = sim.metrics.slice(10).map((m) => m.incomeGini).sort((a, b) => a - b);
    const median = ginis[Math.floor(ginis.length / 2)]!;
    expect(median).toBeGreaterThanOrEqual(SIMULATION_CONFIG.economy.minEffectiveIncomeGini - 0.03);
    expect(sim.metrics[sim.metrics.length - 1]!.incomeGini).toBeGreaterThanOrEqual(0.15);
  }, 120_000);
});
