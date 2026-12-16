import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import { createWorkerHandler } from '../src/engine/simulation.worker';
import { runMonteCarlo } from '../src/engine/simulation';
import type { MonteCarloProgress, WorkerRequest, WorkerResponse } from '../src/engine/types';
import { runMonteCarloPool } from '../src/engine/workerClient';
import { BASELINE_SCENARIO } from '../src/scenarios/presets';

const cohortData = rawData as RawHumanityData;

describe('Simulation Web Worker Protocol (Deltas & Queries)', () => {
  it('handles INIT -> STEP_DELTA -> INJECT_EVENT -> APPLY_DECREE -> RUN -> GET_SNAPSHOT -> GET_PERSON_TIMELINE -> GET_LINEAGES -> FORK -> RUN_MONTE_CARLO', () => {
    const workerA = createWorkerHandler(cohortData);
    const workerB = createWorkerHandler(cohortData);

    const initA = workerA({ id: '1', type: 'INIT', scenario: BASELINE_SCENARIO });
    const initB = workerB({ id: '1', type: 'INIT', scenario: BASELINE_SCENARIO });
    expect(initA.ok && initA.type === 'INITIALIZED').toBe(true);
    expect(initB.ok && initB.type === 'INITIALIZED').toBe(true);

    const stepA = workerA({ id: '2', type: 'STEP', years: 5 });
    const stepB = workerB({ id: '2', type: 'STEP', years: 5 });
    expect(stepA.ok && stepA.type === 'STEP_DELTA').toBe(true);
    if (stepA.ok && stepA.type === 'STEP_DELTA') {
      expect(stepA.payload.year).toBe(5);
      expect(stepA.payload.newMetrics).toHaveLength(5);
      expect(stepA.payload.latestSnapshot.length).toBeGreaterThan(0);
    }
    expect(stepA).toEqual(stepB);

    const decA = workerA({ id: '3', type: 'APPLY_DECREE', decreeId: 'green_transition' });
    expect(decA.ok && decA.type === 'DECREE_APPLIED').toBe(true);

    const injA = workerA({
      id: '4',
      type: 'INJECT_EVENT',
      event: { year: 10, type: 'tech_boom' },
    });
    expect(injA.ok && injA.type === 'EVENT_INJECTED').toBe(true);

    const runA = workerA({ id: '5', type: 'RUN', years: 15 });
    expect(runA.ok && runA.type === 'COMPLETED' ? runA.payload.year : -1).toBe(15);

    const snap10 = workerA({ id: '6', type: 'GET_SNAPSHOT', year: 10 });
    expect(snap10.ok && snap10.type === 'SNAPSHOT' && snap10.snapshots.length > 0).toBe(true);

    const timeline = workerA({ id: '7', type: 'GET_PERSON_TIMELINE', personId: 1 });
    expect(timeline.ok && timeline.type === 'PERSON_TIMELINE').toBe(true);
    if (timeline.ok && timeline.type === 'PERSON_TIMELINE') {
      expect(timeline.meta?.id).toBe(1);
      expect(timeline.snapshots.length).toBeGreaterThan(0);
    }

    const lineages = workerA({ id: '8', type: 'GET_LINEAGES' });
    expect(lineages.ok && lineages.type === 'LINEAGES').toBe(true);
    if (lineages.ok && lineages.type === 'LINEAGES') {
      expect(lineages.report.entries).toHaveLength(100);
    }

    const forked = workerA({
      id: '9',
      type: 'FORK',
      forkYear: 10,
      scenarioOverrides: { namePt: 'Fork Teste' },
    });
    expect(forked.ok && forked.type === 'FORKED' ? forked.payload.year : -1).toBe(10);

    const mc = workerA({
      id: '10',
      type: 'RUN_MONTE_CARLO',
      scenario: BASELINE_SCENARIO,
      runs: 4,
      years: 20,
    });
    expect(mc.ok && mc.type === 'MONTE_CARLO_COMPLETED').toBe(true);
    if (mc.ok && mc.type === 'MONTE_CARLO_COMPLETED') {
      expect(mc.result.series.population).toHaveLength(21);
    }
  });

  it('extends and clamps simulation durationYears live via SET_DURATION without resetting', () => {
    const worker = createWorkerHandler(cohortData);
    worker({
      id: 'init',
      type: 'INIT',
      scenario: { ...BASELINE_SCENARIO, durationYears: 10 },
    });

    const firstRun = worker({ id: 'run1', type: 'RUN' });
    expect(firstRun.ok && firstRun.type === 'COMPLETED' ? firstRun.payload.year : -1).toBe(10);

    // Extending duration live lets simulation continue past year 10
    const ext = worker({ id: 'dur1', type: 'SET_DURATION', durationYears: 25 });
    expect(ext.ok && ext.type === 'DURATION_UPDATED' ? ext.durationYears : -1).toBe(25);

    const contStep = worker({ id: 'step1', type: 'STEP', years: 10 });
    expect(contStep.ok && contStep.type === 'STEP_DELTA' ? contStep.payload.year : -1).toBe(20);

    // Setting below current year clamps to current year (20)
    const clampLow = worker({ id: 'dur2', type: 'SET_DURATION', durationYears: 5 });
    expect(clampLow.ok && clampLow.type === 'DURATION_UPDATED' ? clampLow.durationYears : -1).toBe(20);

    // Setting above max cap (2000) clamps to 2000
    const clampHigh = worker({ id: 'dur3', type: 'SET_DURATION', durationYears: 5000 });
    expect(clampHigh.ok && clampHigh.type === 'DURATION_UPDATED' ? clampHigh.durationYears : -1).toBe(2000);
  });

  it('executes Monte Carlo seeds in a bounded worker pool with progress reporting and abort termination', async () => {
    const createdWorkers: Array<{ terminated: boolean }> = [];
    const progressEvents: MonteCarloProgress[] = [];

    const makeMockWorker = () => {
      const handler = createWorkerHandler(cohortData);
      const record = { terminated: false };
      createdWorkers.push(record);
      const mock = {
        onmessage: null as ((ev: MessageEvent<WorkerResponse>) => void) | null,
        onerror: null as ((ev: ErrorEvent) => void) | null,
        postMessage(req: WorkerRequest) {
          setTimeout(() => {
            if (record.terminated) return;
            const res = handler(req);
            mock.onmessage?.({ data: res } as MessageEvent<WorkerResponse>);
          }, 0);
        },
        terminate() {
          record.terminated = true;
        },
      };
      return mock as unknown as Worker;
    };

    const poolResult = await runMonteCarloPool(BASELINE_SCENARIO, 6, 15, {
      workerFactory: makeMockWorker,
      onProgress: (p) => progressEvents.push(p),
    });

    const seqResult = runMonteCarlo(cohortData, BASELINE_SCENARIO, 6, 15);
    expect(poolResult).toEqual(seqResult);
    expect(createdWorkers.length).toBeGreaterThanOrEqual(2);
    expect(createdWorkers.length).toBeLessThanOrEqual(4);
    expect(createdWorkers.every((w) => w.terminated)).toBe(true);
    expect(progressEvents[0]?.completedRuns).toBe(0);
    expect(progressEvents[progressEvents.length - 1]?.completedRuns).toBe(6);
    expect(progressEvents[progressEvents.length - 1]?.totalRuns).toBe(6);

    // Immediate cancellation terminates every worker in the pool without orphans
    const abortWorkers: Array<{ terminated: boolean }> = [];
    const controller = new AbortController();
    const pendingPromise = runMonteCarloPool(BASELINE_SCENARIO, 8, 20, {
      signal: controller.signal,
      workerFactory: () => {
        const record = { terminated: false };
        abortWorkers.push(record);
        const mock = {
          onmessage: null as ((ev: MessageEvent<WorkerResponse>) => void) | null,
          onerror: null as ((ev: ErrorEvent) => void) | null,
          postMessage(_req: WorkerRequest) {
            setTimeout(() => {
              if (!record.terminated) {
                controller.abort();
              }
            }, 0);
          },
          terminate() {
            record.terminated = true;
          },
        };
        return mock as unknown as Worker;
      },
    });

    await expect(pendingPromise).rejects.toMatchObject({ name: 'AbortError' });
    expect(abortWorkers.length).toBeGreaterThanOrEqual(2);
    expect(abortWorkers.every((w) => w.terminated)).toBe(true);
  });
});
