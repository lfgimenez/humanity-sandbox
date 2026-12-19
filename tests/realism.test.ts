import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import { applyDecreeToState } from '../src/engine/decrees';
import {
  ECONOMY_PRESETS,
  GOVERNMENT_PRESETS,
  RELIGIOUS_POLICY_PRESETS,
} from '../src/engine/institutions';
import { computeLineageReport } from '../src/engine/metrics';
import {
  createSimulation,
  forkSimulationAtYear,
  runMonteCarlo,
  runSimulation,
  stepYear,
} from '../src/engine/simulation';
import { BASELINE_SCENARIO, createScenario } from '../src/scenarios/presets';

const cohortData = rawData as RawHumanityData;

describe('Realistic Sandbox Features (Phase 1.5)', () => {
  it('preserves realistic intra-sectoral income Gini via roleTier in Year 1+', () => {
    const state = runSimulation(cohortData, BASELINE_SCENARIO, 10);
    // Previously Gini collapsed from ~0.57 to ~0.35 in Year 1; with roleTier it stays realistic (> 0.45)
    expect(state.metrics[1]!.incomeGini).toBeGreaterThan(0.45);
    expect(state.metrics[10]!.incomeGini).toBeGreaterThan(0.42);
  });

  it('grows organic non-family social ties over time', () => {
    const state0 = createSimulation(cohortData, BASELINE_SCENARIO);
    const initialTieCount = state0.persons.reduce((s, p) => s + p.ties.length, 0);

    const state15 = runSimulation(cohortData, BASELINE_SCENARIO, 15);
    const laterTieCount = state15.persons
      .filter((p) => p.alive)
      .reduce((s, p) => s + p.ties.length, 0);

    expect(laterTieCount).toBeGreaterThan(initialTieCount);
  });

  it('runs periodic elections and identifies emergent opinion leaders', () => {
    const state = runSimulation(cohortData, BASELINE_SCENARIO, 20);
    const elections = state.events.filter((e) => e.type === 'election');
    expect(elections.length).toBeGreaterThanOrEqual(4); // Years 4, 8, 12, 16, 20
    expect(state.metrics[20]!.opinionLeaders.length).toBeGreaterThan(0);
    expect(state.metrics[20]!.causalBreakdown.legitimacy.happinessContrib).toBeGreaterThan(0);
    expect(state.metrics[20]!.causalBreakdown.happiness.healthContrib).toBeGreaterThan(0);
  });

  it('tracks environmental health and soil fertility feedback', () => {
    const state = runSimulation(cohortData, BASELINE_SCENARIO, 30);
    const env = state.metrics[30]!.environmentHealth;
    const soil = state.metrics[30]!.soilFertility;
    expect(env).toBeGreaterThanOrEqual(10);
    expect(env).toBeLessThanOrEqual(100);
    expect(soil).toBeGreaterThanOrEqual(0.55);
    expect(soil).toBeLessThanOrEqual(1.15);
  });

  it('supports live decrees and reproducible Fork at Year X', () => {
    const sim = createSimulation(cohortData, BASELINE_SCENARIO);
    for (let y = 0; y < 15; y++) stepYear(sim);
    applyDecreeToState(sim, 'universal_basic_income');
    for (let y = 15; y < 30; y++) stepYear(sim);

    const forkA = forkSimulationAtYear(cohortData, sim, 20, {
      id: 'fork-central',
      namePt: 'Fork Planejado',
      government: { ...GOVERNMENT_PRESETS.central_planning },
      economy: { ...ECONOMY_PRESETS.central_planning },
    });
    const forkB = forkSimulationAtYear(cohortData, sim, 20, {
      id: 'fork-market',
      namePt: 'Fork Livre Mercado',
      government: { ...GOVERNMENT_PRESETS.liberal_democracy },
      economy: { ...ECONOMY_PRESETS.free_market },
    });

    // At the fork year (20), both forks share identical history up to year 20
    expect(forkA.metrics.slice(0, 21)).toEqual(sim.metrics.slice(0, 21));
    expect(forkB.metrics.slice(0, 21)).toEqual(sim.metrics.slice(0, 21));

    // After stepping 15 years forward from fork, paths diverge
    for (let i = 0; i < 15; i++) {
      stepYear(forkA);
      stepYear(forkB);
    }
    expect(forkA.metrics[35]!.incomeGini).not.toEqual(forkB.metrics[35]!.incomeGini);
  });

  it('computes 100 founder lineages report and Monte Carlo confidence bands', () => {
    const state = runSimulation(cohortData, BASELINE_SCENARIO, 40);
    const report = computeLineageReport(state.persons, state.year);
    expect(report.entries).toHaveLength(100);
    expect(report.survivingLineagesCount).toBeGreaterThan(40);

    const mc = runMonteCarlo(
      cohortData,
      createScenario({ ...BASELINE_SCENARIO, durationYears: 20 }),
      5,
      20
    );
    expect(mc.runs).toBe(5);
    expect(mc.series.population).toHaveLength(21);
    for (const pt of mc.series.population) {
      expect(pt.p10).toBeLessThanOrEqual(pt.p50);
      expect(pt.p50).toBeLessThanOrEqual(pt.p90);
    }
  });

  it('maintains realistic 100-year macro bounds (diminishing tech, longevity, env pressure, frictional unemployment)', () => {
    const state = runSimulation(cohortData, BASELINE_SCENARIO, 100);
    const y100 = state.metrics[100]!;
    const avgUnemp =
      state.metrics.slice(1).reduce((s, m) => s + m.unemploymentRate, 0) / 100;

    const plannedAtheist = runSimulation(
      cohortData,
      createScenario({
        id: 'custom_planned_atheist',
        namePt: 'Planejamento + Ateísmo',
        descriptionPt: 'Teste comparativo',
        seed: 42,
        government: GOVERNMENT_PRESETS.central_planning,
        economy: ECONOMY_PRESETS.central_planning,
        religiousPolicy: RELIGIOUS_POLICY_PRESETS.state_atheism,
        regimeLocked: true,
      }),
      100
    );
    const p100 = plannedAtheist.metrics[100]!;

    console.info(
      `[Realism100y] Baseline Y100: pop=${y100.population}, gdp/cap=${y100.gdpPerCapita.toFixed(0)}, e0=${y100.lifeExpectancy}, TFR=${y100.totalFertilityRate}, happy=${y100.avgHappiness}, incGini=${y100.incomeGini}, env=${y100.environmentHealth}%, avgUnemp=${(avgUnemp * 100).toFixed(1)}%`
    );
    console.info(
      `[Realism100y] Planned+Atheist Y100: pop=${p100.population}, gdp/cap=${p100.gdpPerCapita.toFixed(0)}, e0=${p100.lifeExpectancy}, TFR=${p100.totalFertilityRate}, happy=${p100.avgHappiness}, incGini=${p100.incomeGini}, legit=${(p100.legitimacy * 100).toFixed(0)}%, env=${p100.environmentHealth}%`
    );

    expect(y100.gdpPerCapita).toBeGreaterThan(18000);
    expect(y100.gdpPerCapita).toBeLessThan(95000);
    expect(y100.lifeExpectancy).toBeGreaterThan(77);
    expect(y100.lifeExpectancy).toBeLessThan(88);
    expect(y100.environmentHealth).toBeLessThan(100);
    expect(avgUnemp).toBeGreaterThan(0.005);

    expect(p100.lifeExpectancy).toBeLessThan(87);
    expect(p100.avgHappiness).toBeLessThan(y100.avgHappiness);
  });
});
