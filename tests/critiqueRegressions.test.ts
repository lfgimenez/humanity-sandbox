import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import { applyDecreeToState } from '../src/engine/decrees';
import { ECONOMY_PRESETS, GOVERNMENT_PRESETS } from '../src/engine/institutions';
import {
  createSimulation,
  exportSimulationJSON,
  forkSimulationAtYear,
  runSimulation,
  scheduleEvent,
  stepYear,
} from '../src/engine/simulation';
import { createWorkerHandler } from '../src/engine/simulation.worker';
import { BASELINE_SCENARIO, SCENARIO_PRESETS, createScenario } from '../src/scenarios/presets';
import { parseImportedScenarioJson } from '../src/ui/utils/scenarioIO';

const cohortData = rawData as RawHumanityData;

describe('Critique Regression Suite (F-01 through F-08)', () => {
  it('F-01: forkSimulationAtYear preserves live-injected events (including multiple in same year and future events)', () => {
    const scenario = createScenario({
      ...BASELINE_SCENARIO,
      eventProbabilities: {
        drought: 0,
        pandemic: 0,
        economic_crisis: 0,
        tech_boom: 0,
        medical_advance: 0,
        natural_disaster: 0,
      },
    });
    const sim = createSimulation(cohortData, scenario);

    for (let y = 0; y < 8; y++) stepYear(sim);
    // Inject live events at year 12, year 15 (multiple), year 18, and future year 35
    scheduleEvent(sim, { year: 12, type: 'pandemic' });
    scheduleEvent(sim, { year: 15, type: 'drought' });
    scheduleEvent(sim, { year: 15, type: 'economic_crisis' });
    scheduleEvent(sim, { year: 18, type: 'natural_disaster', targetDistrict: 'popular' });
    scheduleEvent(sim, { year: 35, type: 'tech_boom' });

    for (let y = 8; y < 25; y++) stepYear(sim);

    const forkedKeepAgenda = forkSimulationAtYear(cohortData, sim, 20, {
      id: 'fork-keep',
      namePt: 'Fork Mantendo Agenda',
      government: GOVERNMENT_PRESETS.central_planning,
      economy: ECONOMY_PRESETS.central_planning,
    });

    // Exact historical identity up to forkYear=20 despite live-injected events (plus 1 fork event)
    expect(forkedKeepAgenda.metrics.slice(0, 21)).toEqual(sim.metrics.slice(0, 21));
    expect(
      forkedKeepAgenda.events.filter((e) => e.year <= 20 && e.metadata?.forkYear === undefined)
    ).toEqual(sim.events.filter((e) => e.year <= 20));
    expect(
      forkedKeepAgenda.events.some((e) => e.year === 20 && e.metadata?.forkYear === 20)
    ).toBe(true);
    expect(forkedKeepAgenda.metrics[12]!.activeEventTypes).toContain('pandemic');
    expect(forkedKeepAgenda.metrics[15]!.activeEventTypes).toContain('drought');
    expect(forkedKeepAgenda.metrics[15]!.activeEventTypes).toContain('economic_crisis');
    expect(
      forkedKeepAgenda.scheduledEvents.some((ev) => ev.year === 35 && ev.type === 'tech_boom')
    ).toBe(true);

    // Stepping past year 35 executes the preserved future live-injected event
    for (let y = 20; y < 35; y++) stepYear(forkedKeepAgenda);
    expect(
      forkedKeepAgenda.events.some(
        (ev) => ev.year === 35 && ev.type === 'global_event' && ev.metadata?.eventType === 'tech_boom'
      )
    ).toBe(true);

    // Overriding future scheduledEvents preserves pre-fork events <= 20
    const forkedOverrideFuture = forkSimulationAtYear(cohortData, sim, 20, {
      scheduledEvents: [{ year: 25, type: 'medical_advance' }],
    });
    expect(forkedOverrideFuture.metrics.slice(0, 21)).toEqual(sim.metrics.slice(0, 21));
    expect(
      forkedOverrideFuture.scheduledEvents.some((ev) => ev.year === 12 && ev.type === 'pandemic')
    ).toBe(true);
    expect(
      forkedOverrideFuture.scheduledEvents.some((ev) => ev.year === 35 && ev.type === 'tech_boom')
    ).toBe(false);
    expect(
      forkedOverrideFuture.scheduledEvents.some(
        (ev) => ev.year === 25 && ev.type === 'medical_advance'
      )
    ).toBe(true);
  });

  it('F-02 & F-08: Worker STEP and RUN enforce durationYears cap and validate injected event years across 10/100/250y horizons', () => {
    for (const horizon of [10, 100, 250]) {
      const worker = createWorkerHandler(cohortData);
      const scen = createScenario({ ...BASELINE_SCENARIO, durationYears: horizon });
      const init = worker({ id: 'init', type: 'INIT', scenario: scen });
      expect(init.ok).toBe(true);

      // Step up to horizon - 5
      const firstStep = Math.max(1, horizon - 5);
      const s1 = worker({ id: 's1', type: 'STEP', years: firstStep });
      expect(s1.ok && s1.type === 'STEP_DELTA' ? s1.payload.year : -1).toBe(firstStep);

      // Trying to step +10 beyond horizon stops strictly at durationYears
      const s2 = worker({ id: 's2', type: 'STEP', years: 10 });
      expect(s2.ok && s2.type === 'STEP_DELTA' ? s2.payload.year : -1).toBe(horizon);
      if (s2.ok && s2.type === 'STEP_DELTA') {
        expect(s2.payload.newMetrics).toHaveLength(horizon - firstStep);
      }

      // Stepping again at horizon performs 0 years
      const s3 = worker({ id: 's3', type: 'STEP', years: 5 });
      expect(s3.ok && s3.type === 'STEP_DELTA' ? s3.payload.year : -1).toBe(horizon);
      if (s3.ok && s3.type === 'STEP_DELTA') {
        expect(s3.payload.newMetrics).toHaveLength(0);
      }
    }

    // RUN beyond horizon is capped
    const workerRun = createWorkerHandler(cohortData);
    workerRun({
      id: 'init-run',
      type: 'INIT',
      scenario: createScenario({ ...BASELINE_SCENARIO, durationYears: 30 }),
    });
    const runRes = workerRun({ id: 'run-over', type: 'RUN', years: 120 });
    expect(runRes.ok && runRes.type === 'COMPLETED' ? runRes.payload.year : -1).toBe(30);

    // Event injection rejects past/current year and years > durationYears
    const workerEv = createWorkerHandler(cohortData);
    workerEv({
      id: 'init-ev',
      type: 'INIT',
      scenario: createScenario({ ...BASELINE_SCENARIO, durationYears: 40 }),
    });
    workerEv({ id: 'step-10', type: 'STEP', years: 10 });

    const pastEv = workerEv({
      id: 'ev-past',
      type: 'INJECT_EVENT',
      event: { year: 10, type: 'drought' },
    });
    expect(pastEv.ok).toBe(false);

    const beyondEv = workerEv({
      id: 'ev-beyond',
      type: 'INJECT_EVENT',
      event: { year: 41, type: 'drought' },
    });
    expect(beyondEv.ok).toBe(false);

    const validBoundaryEv = workerEv({
      id: 'ev-boundary',
      type: 'INJECT_EVENT',
      event: { year: 40, type: 'drought' },
    });
    expect(validBoundaryEv.ok).toBe(true);
  });

  it('F-03: individual adult health maintains age-stratified spread without collapsing to 100 across seeds and presets', () => {
    for (const seed of [42, 7, 123]) {
      const state = runSimulation(
        cohortData,
        createScenario({ ...BASELINE_SCENARIO, seed }),
        100
      );

      for (const year of [25, 50, 75, 100]) {
        const snaps = state.snapshotsByYear[year] ?? [];
        const adults = snaps.filter((s) => s.alive && s.age >= 18);
        expect(adults.length).toBeGreaterThan(20);

        const atCeiling = adults.filter((s) => s.health >= 99.5).length / adults.length;
        const mean = adults.reduce((acc, s) => acc + s.health, 0) / adults.length;
        const std = Math.sqrt(
          adults.reduce((acc, s) => acc + (s.health - mean) ** 2, 0) / adults.length
        );

        const youngAdults = adults.filter((s) => s.age >= 18 && s.age <= 39);
        const elderly = adults.filter((s) => s.age >= 65);

        expect(atCeiling, `seed=${seed} year=${year} ceiling share`).toBeLessThan(0.05);
        expect(std, `seed=${seed} year=${year} health std`).toBeGreaterThan(4);

        if (youngAdults.length > 0 && elderly.length > 0) {
          const youngMean =
            youngAdults.reduce((acc, s) => acc + s.health, 0) / youngAdults.length;
          const elderlyMean = elderly.reduce((acc, s) => acc + s.health, 0) / elderly.length;
          expect(
            youngMean - elderlyMean,
            `seed=${seed} year=${year} age stratification`
          ).toBeGreaterThan(6);
        }
      }
    }

    const baseline60 = runSimulation(cohortData, SCENARIO_PRESETS.baseline!, 60);
    const anarchy60 = runSimulation(cohortData, SCENARIO_PRESETS.anarchy!, 60);
    expect(baseline60.metrics[60]!.avgHealth).toBeGreaterThan(
      anarchy60.metrics[60]!.avgHealth
    );
  });

  it('F-07: exportSimulationJSON preserves live-injected events and decrees provenance cleanly for round-trip import', () => {
    const sim = createSimulation(cohortData, BASELINE_SCENARIO);
    for (let y = 0; y < 5; y++) stepYear(sim);
    applyDecreeToState(sim, 'green_transition');
    scheduleEvent(sim, { year: 14, type: 'medical_advance' });
    for (let y = 5; y < 15; y++) stepYear(sim);

    const rawJson = exportSimulationJSON(sim);
    const parsedRaw = JSON.parse(rawJson) as {
      schemaVersion: number;
      exportedAtYear: number;
      appliedDecrees: Array<{ year: number; decreeId: string }>;
      scenario: { scheduledEvents: Array<{ year: number; type: string }> };
    };

    expect(parsedRaw.schemaVersion).toBe(2);
    expect(parsedRaw.exportedAtYear).toBe(15);
    expect(parsedRaw.appliedDecrees).toEqual([{ year: 5, decreeId: 'green_transition' }]);
    expect(
      parsedRaw.scenario.scheduledEvents.some(
        (ev) => ev.year === 14 && ev.type === 'medical_advance'
      )
    ).toBe(true);

    const imported = parseImportedScenarioJson(rawJson);
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(
        imported.scenario.scheduledEvents.some(
          (ev) => ev.year === 14 && ev.type === 'medical_advance'
        )
      ).toBe(true);
      expect(imported.info).toContain('Ano 0');
    }
  });
});
