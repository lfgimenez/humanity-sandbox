import { aggregateMonteCarloRuns } from '../../engine/simulation';
import type {
  MonteCarloProgress,
  MonteCarloResult,
  MonteCarloSeedRunResult,
  ScenarioConfig,
  WorkerResponse,
} from '../../engine/types';
import { digestSeedRun, type SeedDigest } from '../narrative/monteCarloInsights';

export interface DetailedMonteCarlo {
  result: MonteCarloResult;
  /** R12: o resumo de cada semente, para explicar o que separa as boas das más. */
  digests: SeedDigest[];
}

function abortError(): Error {
  const err = new Error('Simulação Monte Carlo cancelada pelo usuário.');
  err.name = 'AbortError';
  return err;
}

/**
 * R12: roda as sementes num pool de workers, como `runMonteCarloPool`, mas guarda o resumo de cada
 * semente (eventos, rupturas, extinção, pilares) antes de agregar. O pool do motor descarta isso.
 */
export function runMonteCarloDetailed(
  scenario: ScenarioConfig,
  seeds: readonly number[],
  years: number,
  options: {
    signal?: AbortSignal;
    onProgress?: (p: MonteCarloProgress) => void;
    workerFactory?: () => Worker;
  } = {}
): Promise<DetailedMonteCarlo> {
  const { signal, onProgress, workerFactory } = options;
  if (signal?.aborted) return Promise.reject(abortError());
  const list = seeds.slice(0, 100).map((s) => s >>> 0);
  if (list.length === 0) return Promise.reject(new Error('Nenhuma semente para rodar.'));
  const hw = typeof navigator !== 'undefined' && typeof navigator.hardwareConcurrency === 'number' ? navigator.hardwareConcurrency : 2;
  const poolSize = Math.min(list.length, Math.min(4, Math.max(1, hw || 2)));
  const createWorker =
    workerFactory ?? (() => new Worker(new URL('../../engine/simulation.worker.ts', import.meta.url), { type: 'module' }));

  return new Promise<DetailedMonteCarlo>((resolve, reject) => {
    const start = performance.now();
    const workers: Worker[] = [];
    const runs: MonteCarloSeedRunResult[] = [];
    let next = 0;
    let done = 0;
    let settled = false;

    const cleanup = () => {
      signal?.removeEventListener('abort', onAbort);
      for (const w of workers) {
        w.onmessage = null;
        w.onerror = null;
        w.terminate();
      }
      workers.length = 0;
    };
    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };
    const onAbort = () => fail(abortError());
    signal?.addEventListener('abort', onAbort, { once: true });

    const dispatch = (w: Worker) => {
      if (settled || next >= list.length) return;
      const seedIndex = next++;
      w.postMessage({
        id: `detail-${seedIndex}`,
        type: 'RUN_MONTE_CARLO_SEED',
        scenario,
        seed: list[seedIndex]!,
        seedIndex,
        years,
      });
    };

    onProgress?.({ completedRuns: 0, totalRuns: list.length, elapsedMs: 0 });
    try {
      for (let i = 0; i < poolSize; i++) {
        const w = createWorker();
        workers.push(w);
        w.onmessage = (ev: MessageEvent<WorkerResponse>) => {
          if (settled) return;
          const res = ev.data;
          if (!res.ok) return fail(new Error(res.error));
          if (res.type !== 'MONTE_CARLO_SEED_COMPLETED') return fail(new Error('Resposta inesperada em RUN_MONTE_CARLO_SEED'));
          runs.push(res.result);
          done += 1;
          onProgress?.({ completedRuns: done, totalRuns: list.length, elapsedMs: performance.now() - start });
          if (done >= list.length) {
            settled = true;
            cleanup();
            const ordered = [...runs].sort((a, b) => a.seedIndex - b.seedIndex);
            resolve({
              result: aggregateMonteCarloRuns(scenario, years, ordered),
              digests: ordered.map(digestSeedRun),
            });
          } else dispatch(w);
        };
        w.onerror = (ev: ErrorEvent) => fail(new Error(ev.message || 'Erro no Web Worker de Monte Carlo'));
        dispatch(w);
      }
    } catch (err) {
      fail(err instanceof Error ? err : new Error(String(err)));
    }
  });
}
