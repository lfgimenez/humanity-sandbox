import rawCohortData from '../../humanidade_100.json';
import type { RawHumanityData } from '../data/rawTypes';
import { applyDecreeToState, applyPolicyPatchToState } from './decrees';
import { toPersonStaticMeta } from './metrics';
import { scoreSeed } from './seedScores';
import {
  addScheduledChallenge,
  buildWorkerInitPayload,
  createSimulation,
  forkSimulationAtYear,
  getLineages,
  getSimulationSummary,
  removeScheduledChallenge,
  runMonteCarlo,
  runMonteCarloSeed,
  scheduleEvent,
  stepYear,
} from './simulation';
import type {
  PersonStaticMeta,
  PersonYearSnapshot,
  SimulationState,
  WorkerRequest,
  WorkerResponse,
} from './types';

export type WorkerMessageHandler = (req: WorkerRequest) => WorkerResponse;

/**
 * Pure worker message handler isolated from DOM/UI.
 * Uses incremental delta payloads for STEP to keep 20x UI playback fast.
 */
export function createWorkerHandler(
  rawData: RawHumanityData = rawCohortData as RawHumanityData
): WorkerMessageHandler {
  let currentState: SimulationState | null = null;

  return (req: WorkerRequest): WorkerResponse => {
    try {
      switch (req.type) {
        case 'INIT': {
          currentState = createSimulation(rawData, req.scenario);
          return {
            id: req.id,
            ok: true,
            type: 'INITIALIZED',
            payload: buildWorkerInitPayload(currentState),
          };
        }

        case 'RESET': {
          if (!currentState && !req.scenario) {
            return { id: req.id, ok: false, error: 'Simulação não inicializada para reset.' };
          }
          const scenario = req.scenario ?? currentState!.scenario;
          currentState = createSimulation(rawData, scenario);
          return {
            id: req.id,
            ok: true,
            type: 'INITIALIZED',
            payload: buildWorkerInitPayload(currentState),
          };
        }

        case 'STEP': {
          if (!currentState) {
            return { id: req.id, ok: false, error: 'Simulação não inicializada.' };
          }
          const prevMetricsLen = currentState.metrics.length;
          const prevEventsLen = currentState.events.length;
          const prevPersonsLen = currentState.persons.length;

          const remaining = Math.max(0, currentState.scenario.durationYears - currentState.year);
          const steps = Math.min(Math.max(1, Math.floor(req.years ?? 1)), remaining);
          for (let i = 0; i < steps; i++) {
            if (currentState.civilizationEnded) break;
            stepYear(currentState);
          }

          const newPersonsMeta: PersonStaticMeta[] = currentState.persons
            .slice(prevPersonsLen)
            .map(toPersonStaticMeta);

          return {
            id: req.id,
            ok: true,
            type: 'STEP_DELTA',
            payload: {
              year: currentState.year,
              civilizationEnded: currentState.civilizationEnded,
              endYear: currentState.endYear,
              endCause: currentState.endCause,
              city: currentState.city,
              households: currentState.households,
              activeGovernment: currentState.activeGovernment,
              activeEconomy: currentState.activeEconomy,
              activeReligionPolicy: currentState.activeReligionPolicy,
              activeRuler: currentState.activeRuler,
              activeChallenges: currentState.activeChallenges,
              newMetrics: currentState.metrics.slice(prevMetricsLen),
              latestSnapshot: currentState.snapshotsByYear[currentState.year] ?? [],
              newEvents: currentState.events.slice(prevEventsLen),
              newPersonsMeta,
            },
          };
        }

        case 'RUN': {
          if (!currentState) {
            return { id: req.id, ok: false, error: 'Simulação não inicializada.' };
          }
          const target =
            req.years !== undefined
              ? Math.min(Math.floor(req.years), currentState.scenario.durationYears)
              : currentState.scenario.durationYears;
          while (currentState.year < target && !currentState.civilizationEnded) {
            stepYear(currentState);
          }
          return {
            id: req.id,
            ok: true,
            type: 'COMPLETED',
            payload: buildWorkerInitPayload(currentState),
          };
        }

        case 'INJECT_EVENT': {
          if (!currentState) {
            return { id: req.id, ok: false, error: 'Simulação não inicializada.' };
          }
          scheduleEvent(currentState, req.event);
          return {
            id: req.id,
            ok: true,
            type: 'EVENT_INJECTED',
            scheduledEvents: currentState.scheduledEvents,
          };
        }

        case 'APPLY_DECREE': {
          if (!currentState) {
            return { id: req.id, ok: false, error: 'Simulação não inicializada.' };
          }
          const event = applyDecreeToState(currentState, req.decreeId);
          return {
            id: req.id,
            ok: true,
            type: 'DECREE_APPLIED',
            decreeId: req.decreeId,
            event,
            activeGovernment: currentState.activeGovernment,
            activeEconomy: currentState.activeEconomy,
            activeReligionPolicy: currentState.activeReligionPolicy,
            city: currentState.city,
          };
        }

        case 'UPDATE_POLICIES': {
          if (!currentState) {
            return { id: req.id, ok: false, error: 'Simulação não inicializada.' };
          }
          const event = applyPolicyPatchToState(currentState, req.patch);
          return {
            id: req.id,
            ok: true,
            type: 'POLICIES_UPDATED',
            event,
            activeGovernment: currentState.activeGovernment,
            activeEconomy: currentState.activeEconomy,
            activeReligionPolicy: currentState.activeReligionPolicy,
          };
        }

        case 'SET_DURATION': {
          if (!currentState) {
            return { id: req.id, ok: false, error: 'Simulação não inicializada.' };
          }
          if (typeof req.durationYears !== 'number' || !Number.isFinite(req.durationYears)) {
            return { id: req.id, ok: false, error: 'Horizonte de anos inválido.' };
          }
          const minAllowed = Math.max(1, currentState.year);
          const nextDuration = Math.max(minAllowed, Math.min(2000, Math.floor(req.durationYears)));
          currentState.scenario.durationYears = nextDuration;
          return {
            id: req.id,
            ok: true,
            type: 'DURATION_UPDATED',
            durationYears: nextDuration,
          };
        }

        case 'ADD_CHALLENGE': {
          if (!currentState) {
            return { id: req.id, ok: false, error: 'Simulação não inicializada.' };
          }
          addScheduledChallenge(currentState, req.challenge);
          return {
            id: req.id,
            ok: true,
            type: 'CHALLENGES_UPDATED',
            scheduledChallenges: currentState.scheduledChallenges.map((c) => ({ ...c })),
            activeChallenges: currentState.activeChallenges.map((c) => ({
              ...c,
              stanceCounts: { ...c.stanceCounts },
            })),
          };
        }

        case 'REMOVE_CHALLENGE': {
          if (!currentState) {
            return { id: req.id, ok: false, error: 'Simulação não inicializada.' };
          }
          removeScheduledChallenge(currentState, req.challengeId);
          return {
            id: req.id,
            ok: true,
            type: 'CHALLENGES_UPDATED',
            scheduledChallenges: currentState.scheduledChallenges.map((c) => ({ ...c })),
            activeChallenges: currentState.activeChallenges.map((c) => ({
              ...c,
              stanceCounts: { ...c.stanceCounts },
            })),
          };
        }

        case 'FORK': {
          if (!currentState) {
            return { id: req.id, ok: false, error: 'Simulação não inicializada para bifurcação.' };
          }
          currentState = forkSimulationAtYear(
            rawData,
            currentState,
            req.forkYear,
            req.scenarioOverrides
          );
          return {
            id: req.id,
            ok: true,
            type: 'FORKED',
            payload: buildWorkerInitPayload(currentState),
          };
        }

        case 'RUN_MONTE_CARLO': {
          const result = runMonteCarlo(rawData, req.scenario, req.runs, req.years);
          return {
            id: req.id,
            ok: true,
            type: 'MONTE_CARLO_COMPLETED',
            result,
          };
        }

        case 'RUN_MONTE_CARLO_SEED': {
          const result = runMonteCarloSeed(
            rawData,
            req.scenario,
            req.seed,
            req.seedIndex,
            req.years
          );
          return {
            id: req.id,
            ok: true,
            type: 'MONTE_CARLO_SEED_COMPLETED',
            result,
          };
        }

        case 'RUN_SCORE_SEED': {
          const result = scoreSeed(req.scenario, req.seed, req.years, {
            rawData,
            scoreOptions: req.weights ? { weights: req.weights } : undefined,
          });
          return {
            id: req.id,
            ok: true,
            type: 'SCORE_SEED_COMPLETED',
            seedIndex: req.seedIndex,
            result,
          };
        }

        case 'GET_SNAPSHOT': {
          if (!currentState) {
            return { id: req.id, ok: false, error: 'Simulação não inicializada.' };
          }
          return {
            id: req.id,
            ok: true,
            type: 'SNAPSHOT',
            year: req.year,
            snapshots: currentState.snapshotsByYear[req.year] ?? [],
          };
        }

        case 'GET_PERSON_TIMELINE': {
          if (!currentState) {
            return { id: req.id, ok: false, error: 'Simulação não inicializada.' };
          }
          const person = currentState.persons.find((p) => p.id === req.personId);
          const snapshots: PersonYearSnapshot[] = [];
          for (let y = 0; y <= currentState.year; y++) {
            const yearList = currentState.snapshotsByYear[y];
            const found = yearList?.find((s) => s.personId === req.personId);
            if (found) snapshots.push(found);
          }
          const events = currentState.events.filter(
            (e) => e.personId === req.personId || e.relatedPersonId === req.personId
          );
          return {
            id: req.id,
            ok: true,
            type: 'PERSON_TIMELINE',
            personId: req.personId,
            meta: person ? toPersonStaticMeta(person) : null,
            relations: person
              ? {
                  alive: person.alive,
                  deathYear: person.deathYear,
                  deathCause: person.deathCause,
                  maritalStatus: person.maritalStatus,
                  partnerId: person.partnerId,
                  parentIds: [...person.parentIds],
                  childrenIds: [...person.childrenIds],
                  ties: person.ties.map((t) => ({ ...t })),
                }
              : null,
            snapshots,
            events,
          };
        }

        case 'GET_LINEAGES': {
          if (!currentState) {
            return { id: req.id, ok: false, error: 'Simulação não inicializada.' };
          }
          return {
            id: req.id,
            ok: true,
            type: 'LINEAGES',
            report: getLineages(currentState),
          };
        }

        case 'GET_STATE': {
          if (!currentState) {
            return { id: req.id, ok: false, error: 'Simulação não inicializada.' };
          }
          return { id: req.id, ok: true, type: 'STATE', state: currentState };
        }

        case 'GET_SUMMARY': {
          if (!currentState) {
            return { id: req.id, ok: false, error: 'Simulação não inicializada.' };
          }
          return {
            id: req.id,
            ok: true,
            type: 'SUMMARY',
            summary: getSimulationSummary(currentState),
          };
        }

        default: {
          return { id: (req as { id: string }).id, ok: false, error: 'Comando desconhecido.' };
        }
      }
    } catch (err) {
      return {
        id: req.id,
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  };
}

const workerGlobal =
  typeof self !== 'undefined' ? (self as unknown as DedicatedWorkerGlobalScope) : null;
if (workerGlobal && typeof workerGlobal.postMessage === 'function' && typeof window === 'undefined') {
  const handleMessage = createWorkerHandler();
  workerGlobal.onmessage = (event: MessageEvent<WorkerRequest>) => {
    const response = handleMessage(event.data);
    workerGlobal.postMessage(response);
  };
}
