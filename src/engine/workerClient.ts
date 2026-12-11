import type {
  ActiveChallengeState,
  DecreeId,
  LineageReport,
  MonteCarloResult,
  PersonRelationsSnapshot,
  PersonStaticMeta,
  PersonYearSnapshot,
  PolicyPatch,
  ScenarioConfig,
  ScheduledChallenge,
  ScheduledEvent,
  SimulationEvent,
  SimulationState,
  SimulationSummary,
  WorkerInitPayload,
  WorkerRequest,
  WorkerResponse,
  WorkerStepDeltaPayload,
} from './types';

type PendingResolver = {
  resolve: (res: WorkerResponse) => void;
  reject: (err: Error) => void;
};

/**
 * Typed Promise-based client wrapper around the simulation Web Worker.
 */
export class SimulationWorkerClient {
  private worker: Worker;
  private pending = new Map<string, PendingResolver>();
  private reqCounter = 0;

  constructor() {
    this.worker = new Worker(new URL('./simulation.worker.ts', import.meta.url), {
      type: 'module',
    });

    this.worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const response = event.data;
      const entry = this.pending.get(response.id);
      if (!entry) return;
      this.pending.delete(response.id);
      if (!response.ok) {
        entry.reject(new Error(response.error));
      } else {
        entry.resolve(response);
      }
    };

    this.worker.onerror = (event: ErrorEvent) => {
      const err = new Error(event.message || 'Erro no Web Worker de simulação');
      for (const entry of this.pending.values()) {
        entry.reject(err);
      }
      this.pending.clear();
    };
  }

  private send(req: Omit<WorkerRequest, 'id'> & Record<string, unknown>): Promise<WorkerResponse> {
    const id = `req-${++this.reqCounter}`;
    const fullReq = { ...req, id } as WorkerRequest;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage(fullReq);
    });
  }

  async init(scenario: ScenarioConfig): Promise<WorkerInitPayload> {
    const res = await this.send({ type: 'INIT', scenario });
    if (res.ok && res.type === 'INITIALIZED') return res.payload;
    throw new Error('Resposta inesperada em INIT');
  }

  async step(years = 1): Promise<WorkerStepDeltaPayload> {
    const res = await this.send({ type: 'STEP', years });
    if (res.ok && res.type === 'STEP_DELTA') return res.payload;
    throw new Error('Resposta inesperada em STEP');
  }

  async run(years?: number): Promise<WorkerInitPayload> {
    const res = await this.send({ type: 'RUN', years });
    if (res.ok && res.type === 'COMPLETED') return res.payload;
    throw new Error('Resposta inesperada em RUN');
  }

  async injectEvent(event: ScheduledEvent): Promise<ScheduledEvent[]> {
    const res = await this.send({ type: 'INJECT_EVENT', event });
    if (res.ok && res.type === 'EVENT_INJECTED') return res.scheduledEvents;
    throw new Error('Resposta inesperada em INJECT_EVENT');
  }

  async applyDecree(decreeId: DecreeId): Promise<Extract<WorkerResponse, { type: 'DECREE_APPLIED' }>> {
    const res = await this.send({ type: 'APPLY_DECREE', decreeId });
    if (res.ok && res.type === 'DECREE_APPLIED') return res;
    throw new Error('Resposta inesperada em APPLY_DECREE');
  }

  async updatePolicies(patch: PolicyPatch): Promise<Extract<WorkerResponse, { type: 'POLICIES_UPDATED' }>> {
    const res = await this.send({ type: 'UPDATE_POLICIES', patch });
    if (res.ok && res.type === 'POLICIES_UPDATED') return res;
    throw new Error('Resposta inesperada em UPDATE_POLICIES');
  }

  async setDuration(durationYears: number): Promise<number> {
    const res = await this.send({ type: 'SET_DURATION', durationYears });
    if (res.ok && res.type === 'DURATION_UPDATED') return res.durationYears;
    throw new Error('Resposta inesperada em SET_DURATION');
  }

  async addChallenge(challenge: ScheduledChallenge): Promise<{
    scheduledChallenges: ScheduledChallenge[];
    activeChallenges: ActiveChallengeState[];
  }> {
    const res = await this.send({ type: 'ADD_CHALLENGE', challenge });
    if (res.ok && res.type === 'CHALLENGES_UPDATED') {
      return {
        scheduledChallenges: res.scheduledChallenges,
        activeChallenges: res.activeChallenges,
      };
    }
    throw new Error('Resposta inesperada em ADD_CHALLENGE');
  }

  async removeChallenge(challengeId: string): Promise<{
    scheduledChallenges: ScheduledChallenge[];
    activeChallenges: ActiveChallengeState[];
  }> {
    const res = await this.send({ type: 'REMOVE_CHALLENGE', challengeId });
    if (res.ok && res.type === 'CHALLENGES_UPDATED') {
      return {
        scheduledChallenges: res.scheduledChallenges,
        activeChallenges: res.activeChallenges,
      };
    }
    throw new Error('Resposta inesperada em REMOVE_CHALLENGE');
  }

  async fork(forkYear: number, scenarioOverrides?: Partial<ScenarioConfig>): Promise<WorkerInitPayload> {
    const res = await this.send({ type: 'FORK', forkYear, scenarioOverrides });
    if (res.ok && res.type === 'FORKED') return res.payload;
    throw new Error('Resposta inesperada em FORK');
  }

  async runMonteCarlo(scenario: ScenarioConfig, runs: number, years?: number): Promise<MonteCarloResult> {
    const res = await this.send({ type: 'RUN_MONTE_CARLO', scenario, runs, years });
    if (res.ok && res.type === 'MONTE_CARLO_COMPLETED') return res.result;
    throw new Error('Resposta inesperada em RUN_MONTE_CARLO');
  }

  async getSnapshot(year: number): Promise<PersonYearSnapshot[]> {
    const res = await this.send({ type: 'GET_SNAPSHOT', year });
    if (res.ok && res.type === 'SNAPSHOT') return res.snapshots;
    throw new Error('Resposta inesperada em GET_SNAPSHOT');
  }

  async getPersonTimeline(personId: number): Promise<{
    meta: PersonStaticMeta | null;
    relations: PersonRelationsSnapshot | null;
    snapshots: PersonYearSnapshot[];
    events: SimulationEvent[];
  }> {
    const res = await this.send({ type: 'GET_PERSON_TIMELINE', personId });
    if (res.ok && res.type === 'PERSON_TIMELINE') {
      return {
        meta: res.meta,
        relations: res.relations,
        snapshots: res.snapshots,
        events: res.events,
      };
    }
    throw new Error('Resposta inesperada em GET_PERSON_TIMELINE');
  }

  async getLineages(): Promise<LineageReport> {
    const res = await this.send({ type: 'GET_LINEAGES' });
    if (res.ok && res.type === 'LINEAGES') return res.report;
    throw new Error('Resposta inesperada em GET_LINEAGES');
  }

  async reset(scenario?: ScenarioConfig): Promise<WorkerInitPayload> {
    const res = await this.send({ type: 'RESET', scenario });
    if (res.ok && res.type === 'INITIALIZED') return res.payload;
    throw new Error('Resposta inesperada em RESET');
  }

  async getState(): Promise<SimulationState> {
    const res = await this.send({ type: 'GET_STATE' });
    if (res.ok && res.type === 'STATE') return res.state;
    throw new Error('Resposta inesperada em GET_STATE');
  }

  async getSummary(): Promise<SimulationSummary> {
    const res = await this.send({ type: 'GET_SUMMARY' });
    if (res.ok && res.type === 'SUMMARY') return res.summary;
    throw new Error('Resposta inesperada em GET_SUMMARY');
  }

  terminate(): void {
    this.worker.terminate();
    this.pending.clear();
  }
}
