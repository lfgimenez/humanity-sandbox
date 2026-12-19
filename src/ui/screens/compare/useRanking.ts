import { useCallback, useEffect, useRef, useState } from 'react';
import type { MonteCarloProgress, MonteCarloResult, ScenarioConfig } from '../../../engine/types';
import type { RankEntry } from './rankingModel';

/**
 * TODO(motor): `scoreAcrossSeeds(scenarios, seeds, profile)` no motor. Hoje o ranking roda `runMonteCarloSim`
 * cenário a cenário e lê `summary.overallScore`.
 */
export type RunMonteCarlo = (
  scenario: ScenarioConfig,
  runs: number,
  years: number,
  options?: { signal?: AbortSignal; onProgress?: (progress: MonteCarloProgress) => void }
) => Promise<MonteCarloResult>;

export interface RankingJob {
  scenarios: Array<{ key: string; scenario: ScenarioConfig }>;
  runs: number;
  years: number;
}

export interface RankingProgress {
  scenarioIndex: number;
  scenarioCount: number;
  scenarioName: string;
  completedRuns: number;
  totalRuns: number;
  elapsedMs: number;
}

export type RankingStatus = 'idle' | 'running' | 'done' | 'cancelled' | 'error';

/** As mesmas sementes (1 a N) para todos os cenários: a comparação só vale assim. */
export const RANKING_BASE_SEED = 1;

export interface RankingController {
  entries: RankEntry[];
  status: RankingStatus;
  progress: RankingProgress | null;
  error: string | null;
  /** Parâmetros do último lote, para o rodapé da tabela. */
  lastJob: { runs: number; years: number; scenarioCount: number } | null;
  run: (job: RankingJob) => Promise<void>;
  cancel: () => void;
}

/** Roda um lote de sementes por cenário, um cenário de cada vez, e mostra os resultados à medida que chegam. */
export function useRanking(runMonteCarlo: RunMonteCarlo): RankingController {
  const [entries, setEntries] = useState<RankEntry[]>([]);
  const [status, setStatus] = useState<RankingStatus>('idle');
  const [progress, setProgress] = useState<RankingProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lastJob, setLastJob] = useState<RankingController['lastJob']>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const cancel = useCallback(() => abortRef.current?.abort(), []);

  const run = useCallback(
    async (job: RankingJob) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const startedAt = performance.now();

      setEntries([]);
      setError(null);
      setStatus('running');
      setLastJob({ runs: job.runs, years: job.years, scenarioCount: job.scenarios.length });
      try {
        for (let i = 0; i < job.scenarios.length; i += 1) {
          const { key, scenario } = job.scenarios[i]!;
          setProgress({
            scenarioIndex: i,
            scenarioCount: job.scenarios.length,
            scenarioName: scenario.namePt,
            completedRuns: 0,
            totalRuns: job.runs,
            elapsedMs: performance.now() - startedAt,
          });
          const target: ScenarioConfig = { ...scenario, seed: RANKING_BASE_SEED, durationYears: job.years };
          const result = await runMonteCarlo(target, job.runs, job.years, {
            signal: controller.signal,
            onProgress: (p) =>
              setProgress({
                scenarioIndex: i,
                scenarioCount: job.scenarios.length,
                scenarioName: scenario.namePt,
                completedRuns: p.completedRuns,
                totalRuns: p.totalRuns,
                elapsedMs: performance.now() - startedAt,
              }),
          });
          setEntries((prev) => [...prev, { key, namePt: scenario.namePt, scenario: target, result }]);
        }
        setStatus('done');
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') setStatus('cancelled');
        else {
          setError(err instanceof Error ? err.message : String(err));
          setStatus('error');
        }
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
        setProgress(null);
      }
    },
    [runMonteCarlo]
  );

  return { entries, status, progress, error, lastJob, run, cancel };
}
