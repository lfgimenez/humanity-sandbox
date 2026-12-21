import type { DecreeEffectClient } from '../../src/ui/narrative/decreeEffect';
import type {
  DecreeId,
  ScenarioConfig,
  WorkerRequest,
  WorkerResponse,
  WorkerStepDeltaPayload,
} from '../../src/engine/types';
import { makeMockWorker } from './mockWorker';

/** Cliente de decretos sobre o worker falso: o mesmo contrato de `SimulationWorkerClient`. */
export function makeMockClient(): DecreeEffectClient & { terminated: boolean } {
  const worker = makeMockWorker();
  let n = 0;
  const pending = new Map<string, (res: WorkerResponse) => void>();
  worker.onmessage = (ev) => pending.get(ev.data.id)?.(ev.data);
  const send = (req: Omit<WorkerRequest, 'id'>) =>
    new Promise<WorkerResponse>((resolve) => {
      const id = `m${++n}`;
      pending.set(id, resolve);
      worker.postMessage({ ...req, id } as WorkerRequest);
    });
  const client = {
    terminated: false,
    async init(scenario: ScenarioConfig) {
      const res = await send({ type: 'INIT', scenario } as Omit<WorkerRequest, 'id'>);
      if (!res.ok || res.type !== 'INITIALIZED') throw new Error('init');
      return res.payload;
    },
    async step(years: number): Promise<WorkerStepDeltaPayload> {
      const res = await send({ type: 'STEP', years } as Omit<WorkerRequest, 'id'>);
      if (!res.ok || res.type !== 'STEP_DELTA') throw new Error('step');
      return res.payload;
    },
    async applyDecree(decreeId: DecreeId) {
      const res = await send({ type: 'APPLY_DECREE', decreeId } as Omit<WorkerRequest, 'id'>);
      if (!res.ok || res.type !== 'DECREE_APPLIED') throw new Error('decree');
      return { event: res.event };
    },
    terminate() {
      client.terminated = true;
      worker.terminate();
    },
  };
  return client;
}
