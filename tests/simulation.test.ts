import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import { computeScenarioScore } from '../src/engine/scoring';
import { createSimulation, runSimulation } from '../src/engine/simulation';
import { BASELINE_SCENARIO, SCENARIO_PRESETS, createScenario } from '../src/scenarios/presets';

const cohortData = rawData as RawHumanityData;

describe('Simulation Engine (Phase 1 Acceptance Criteria)', () => {
  it('is strictly deterministic for the same seed and scenario over 100 years', () => {
    const run1 = runSimulation(cohortData, BASELINE_SCENARIO, 100);
    const run2 = runSimulation(cohortData, BASELINE_SCENARIO, 100);

    expect(run1.metrics).toEqual(run2.metrics);
    expect(run1.events).toEqual(run2.events);
    expect(run1.persons).toEqual(run2.persons);

    const diffSeed = runSimulation(
      cohortData,
      createScenario({ ...BASELINE_SCENARIO, seed: 9999 }),
      50
    );
    expect(diffSeed.metrics[50]).not.toEqual(run1.metrics[50]);
  });

  it('runs 100 years in under 2 seconds with zero NaNs and non-negative population', () => {
    const t0 = performance.now();
    const state = runSimulation(cohortData, BASELINE_SCENARIO, 100);
    const elapsedMs = performance.now() - t0;

    console.info(
      `[Perf] 100 years baseline executed in ${elapsedMs.toFixed(1)} ms | final pop = ${state.metrics[state.metrics.length - 1]?.population}`
    );
    expect(elapsedMs).toBeLessThan(2000);
    expect(state.metrics).toHaveLength(101);

    for (const m of state.metrics) {
      expect(m.population).toBeGreaterThanOrEqual(0);
      for (const [k, v] of Object.entries(m)) {
        if (typeof v === 'number') {
          expect(Number.isFinite(v), `NaN/Inf in metric ${k} at year ${m.year}`).toBe(true);
        }
      }
      expect(m.incomeGini).toBeGreaterThanOrEqual(0);
      expect(m.incomeGini).toBeLessThanOrEqual(1);
      expect(m.wealthGini).toBeGreaterThanOrEqual(0);
      expect(m.wealthGini).toBeLessThanOrEqual(1);
      expect(m.avgHealth).toBeGreaterThanOrEqual(0);
      expect(m.avgHealth).toBeLessThanOrEqual(100);
      expect(m.avgHappiness).toBeGreaterThanOrEqual(0);
      expect(m.avgHappiness).toBeLessThanOrEqual(100);
    }

    for (const p of state.persons) {
      expect(Number.isFinite(p.health)).toBe(true);
      expect(Number.isFinite(p.happiness)).toBe(true);
      expect(Number.isFinite(p.annualIncome)).toBe(true);
      expect(Number.isFinite(p.wealth)).toBe(true);
    }
  });

  it('matches initial calibration targets (e0 ≈ 72, TFR ≈ 2.3, coherent Gini, stable/growing 50y pop)', () => {
    const state = runSimulation(cohortData, BASELINE_SCENARIO, 100);
    const y0 = state.metrics[0]!;
    const y50 = state.metrics[50]!;
    const earlyYearsTfr =
      state.metrics.slice(5, 16).reduce((s, m) => s + m.totalFertilityRate, 0) / 11;

    console.info(
      `[Calibration] Y0 e0=${y0.lifeExpectancy}, Y0 TFR=${y0.totalFertilityRate}, Y5-15 avg TFR=${earlyYearsTfr.toFixed(2)}, Y0 incGini=${y0.incomeGini}, Y0 wealthGini=${y0.wealthGini}, pop@50=${y50.population}, pop@100=${state.metrics[100]!.population}`
    );

    expect(y0.lifeExpectancy).toBeGreaterThanOrEqual(70);
    expect(y0.lifeExpectancy).toBeLessThanOrEqual(74);
    expect(y0.totalFertilityRate).toBeGreaterThanOrEqual(2.0);
    expect(y0.totalFertilityRate).toBeLessThanOrEqual(2.6);
    expect(earlyYearsTfr).toBeGreaterThanOrEqual(1.9);
    expect(earlyYearsTfr).toBeLessThanOrEqual(2.7);
    expect(y0.incomeGini).toBeGreaterThanOrEqual(0.5);
    // M-07: menores (<18) iniciam com renda e patrimônio zero, elevando wealthGini do Ano 0 para ~0.85
    expect(y0.wealthGini).toBeGreaterThanOrEqual(0.8);
    expect(y0.wealthGini).toBeLessThanOrEqual(0.92);
    expect(y50.population).toBeGreaterThanOrEqual(80);
    expect(y50.population).toBeLessThanOrEqual(220);
  });

  it('runs all scenario presets cleanly and produces visibly different Gini, happiness, and fertility', () => {
    const results = Object.values(SCENARIO_PRESETS).map((preset) => {
      const state = runSimulation(cohortData, { ...preset, seed: 42 }, 60);
      const regimeMetrics = state.metrics.filter((m) => m.governmentId === preset.government.id);
      const sample = regimeMetrics.length > 0 ? regimeMetrics : state.metrics;
      const avgGini = sample.reduce((s, m) => s + m.incomeGini, 0) / sample.length;
      const avgHappy = sample.reduce((s, m) => s + m.avgHappiness, 0) / sample.length;
      const avgTfr = sample.reduce((s, m) => s + m.totalFertilityRate, 0) / sample.length;

      for (const m of state.metrics) {
        expect(m.population).toBeGreaterThanOrEqual(0);
        expect(Number.isFinite(m.gdpPerCapita)).toBe(true);
        expect(Number.isFinite(m.avgHappiness)).toBe(true);
      }

      return { id: preset.id, avgGini, avgHappy, avgTfr, pop60: state.metrics[60]!.population };
    });

    console.table(
      results.map((r) => ({
        id: r.id,
        avgGini: r.avgGini.toFixed(3),
        avgHappy: r.avgHappy.toFixed(1),
        avgTfr: r.avgTfr.toFixed(2),
        pop60: r.pop60,
      }))
    );

    const byId = new Map(results.map((r) => [r.id, r]));
    const base = byId.get('baseline')!;
    const freeMarket = byId.get('free_market_minarchist')!;
    const planned = byId.get('central_planning_socialism')!;
    const autocracy = byId.get('autocracy')!;
    const theocracy = byId.get('theocracy')!;
    const anarchy = byId.get('anarchy')!;

    expect(Math.abs(planned.avgGini - freeMarket.avgGini)).toBeGreaterThan(0.1);
    expect(base.avgHappy - autocracy.avgHappy).toBeGreaterThan(5);
    expect(theocracy.avgTfr - base.avgTfr).toBeGreaterThan(0.2);
    expect(anarchy.avgTfr - freeMarket.avgTfr).toBeGreaterThan(0.3);
  });

  it('supports manual global event injection (e.g. pandemic in year 30)', () => {
    const noPandemic = runSimulation(
      cohortData,
      createScenario({
        ...BASELINE_SCENARIO,
        eventProbabilities: {
          drought: 0,
          pandemic: 0,
          economic_crisis: 0,
          tech_boom: 0,
          medical_advance: 0,
          natural_disaster: 0,
        },
      }),
      35
    );

    const withPandemic = runSimulation(
      cohortData,
      createScenario({
        ...BASELINE_SCENARIO,
        eventProbabilities: {
          drought: 0,
          pandemic: 0,
          economic_crisis: 0,
          tech_boom: 0,
          medical_advance: 0,
          natural_disaster: 0,
        },
        scheduledEvents: [{ year: 30, type: 'pandemic' }],
      }),
      35
    );

    expect(withPandemic.metrics[30]!.activeEventTypes).toContain('pandemic');
    expect(withPandemic.metrics[30]!.lifeExpectancy).toBeLessThan(
      noPandemic.metrics[30]!.lifeExpectancy
    );
  });

  it('handles zero-population civilization end gracefully without NaN', () => {
    const emptyData: RawHumanityData = { personagens: [] };
    const state = createSimulation(emptyData, BASELINE_SCENARIO);
    expect(state.civilizationEnded).toBe(true);
    expect(state.metrics[0]!.population).toBe(0);
    expect(Number.isFinite(state.metrics[0]!.incomeGini)).toBe(true);
  });

  it('produces bit-identical metrics, PRNG state, and composite score under lightMode: true while pruning dead persons & snapshots', () => {
    const normalizeMetricsWithoutIndividualHighlights = (
      metrics: ReturnType<typeof runSimulation>['metrics']
    ) =>
      metrics.map((m) => ({
        ...m,
        highlights: {
          ...m.highlights,
          topRiser: null,
          topFaller: null,
        },
      }));

    for (const preset of [
      SCENARIO_PRESETS.baseline!,
      SCENARIO_PRESETS.right_populism!,
      SCENARIO_PRESETS.absolute_monarchy!,
    ]) {
      const scen = createScenario({ ...preset, seed: 42, durationYears: 120 });
      const full = runSimulation(cohortData, scen, 120);
      const light = runSimulation(cohortData, scen, 120, { lightMode: true });

      expect(light.prngState).toBe(full.prngState);
      expect(light.year).toBe(full.year);
      expect(light.civilizationEnded).toBe(full.civilizationEnded);
      expect(light.activeGovernment).toEqual(full.activeGovernment);
      expect(light.activeEconomy).toEqual(full.activeEconomy);
      expect(light.activeRuler).toEqual(full.activeRuler);

      expect(normalizeMetricsWithoutIndividualHighlights(light.metrics)).toEqual(
        normalizeMetricsWithoutIndividualHighlights(full.metrics)
      );
      expect(computeScenarioScore(light.metrics, light.events)).toEqual(
        computeScenarioScore(full.metrics, full.events)
      );

      // Light mode skips snapshots, prunes dead persons, and retains only macro events
      expect(Object.keys(light.snapshotsByYear)).toHaveLength(0);
      expect(light.persons.every((p) => p.alive)).toBe(true);
      expect(light.persons.length).toBe(light.metrics[light.metrics.length - 1]!.population);
      expect(full.persons.length).toBeGreaterThan(light.persons.length);
      expect(
        light.events.every(
          (e) =>
            e.type === 'regime_change' ||
            e.type === 'election' ||
            e.type === 'global_event' ||
            e.type === 'civilization_end'
        )
      ).toBe(true);
    }
  });
});
