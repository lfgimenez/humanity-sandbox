import rawData from '../../humanidade_100.json';
import type { RawHumanityData } from '../../src/data/rawTypes';
import { createWorkerHandler } from '../../src/engine/simulation.worker';
import type { WorkerRequest, WorkerResponse } from '../../src/engine/types';

/** Worker falso que roda o mesmo handler do worker real, de forma assíncrona. */
export function makeMockWorker(): Worker {
  const handler = createWorkerHandler(rawData as RawHumanityData);
  let terminated = false;
  const mock = {
    onmessage: null as ((ev: MessageEvent<WorkerResponse>) => void) | null,
    onerror: null as ((ev: ErrorEvent) => void) | null,
    postMessage(req: WorkerRequest) {
      setTimeout(() => {
        if (terminated) return;
        mock.onmessage?.({ data: handler(req) } as MessageEvent<WorkerResponse>);
      }, 0);
    },
    terminate() {
      terminated = true;
    },
  };
  return mock as unknown as Worker;
}
