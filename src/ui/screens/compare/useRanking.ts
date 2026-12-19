import { useCallback, useEffect, useRef, useState } from 'react';
import type { ScoreWeights } from '../../../engine/scoring';
import type { SeedScoreSummary } from '../../../engine/seedScores';
import type { MonteCarloProgress, ScenarioConfig } from '../../../engine/types';
import { runScoreAcrossSeedsPool } from '../../../engine/workerClient';
import type { RankEntry } from './rankingModel';

/** F-01: a nota de um cenário em várias sementes (mediana, p10, p90), calculada num pool de workers. */
export type RunScoreAcrossSeeds = (
  scenario: ScenarioConfig,
  seeds: readonly number[],
  years: number,
  options?: {
    signal?: AbortSignal;
    onProgress?: (progress: MonteCarloProgress) => void;
    weights?: ScoreWeights;
  }
) => Promise<SeedScoreSummary>;

export interface RankingJob {
  scenarios: Array<{ key: string; scenario: ScenarioConfig }>;
  runs: number;
  years: number;
  /** Pesos dos pilares (perfil de `SCORE_WEIGHT_PROFILES` ou modo livre). Sem valor, vale o equilibrado. */
  weights?: ScoreWeights;
  /** Rótulo do perfil de pesos usado, para o rodapé da tabela. */
  profileLabel?: string;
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

/** Sementes 1 a N. */
export function rankingSeeds(runs: number): number[] {
  return Array.from({ length: runs }, (_, i) => RANKING_BASE_SEED + i);
}

export interface RankingController {
  entries: RankEntry[];
  status: RankingStatus;
  progress: RankingProgress | null;
  error: string | null;
  /** Parâmetros do último lote, para o rodapé da tabela. */
  lastJob: { runs: number; years: number; scenarioCount: number; profileLabel: string } | null;
  run: (job: RankingJob) => Promise<void>;
  cancel: () => void;
}

/**
 * Roda o lote cenário a cenário (as mesmas sementes para todos) e chama `onEntry` a cada cenário pronto.
 * Rejeita com AbortError quando o sinal cancela.
 */
export async function runRankingJob(
  job: RankingJob,
  runScore: RunScoreAcrossSeeds,
  signal: AbortSignal,
  hooks: {
    onProgress?: (p: RankingProgress) => void;
    onEntry?: (entry: RankEntry) => void;
  } = {}
): Promise<RankEntry[]> {
  const startedAt = performance.now();
  const done: RankEntry[] = [];
  for (let i = 0; i < job.scenarios.length; i += 1) {
    const { key, scenario } = job.scenarios[i]!;
    const progressAt = (completedRuns: number): RankingProgress => ({
      scenarioIndex: i,
      scenarioCount: job.scenarios.length,
      scenarioName: scenario.namePt,
      completedRuns,
      totalRuns: job.runs,
      elapsedMs: performance.now() - startedAt,
    });
    hooks.onProgress?.(progressAt(0));
    const target: ScenarioConfig = { ...scenario, seed: RANKING_BASE_SEED, durationYears: job.years };
    const summary = await runScore(target, rankingSeeds(job.runs), job.years, {
      signal,
      weights: job.weights,
      onProgress: (p) => hooks.onProgress?.(progressAt(p.completedRuns)),
    });
    const entry: RankEntry = { key, namePt: scenario.namePt, scenario: target, summary };
    done.push(entry);
    hooks.onEntry?.(entry);
  }
  return done;
}

/** Roda um lote de sementes por cenário, um cenário de cada vez, e mostra os resultados à medida que chegam. */
export function useRanking(runScore: RunScoreAcrossSeeds = runScoreAcrossSeedsPool): RankingController {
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

      setEntries([]);
      setError(null);
      setStatus('running');
      setLastJob({
        runs: job.runs,
        years: job.years,
        scenarioCount: job.scenarios.length,
        profileLabel: job.profileLabel ?? 'Equilibrado',
      });
      try {
        await runRankingJob(job, runScore, controller.signal, {
          onProgress: setProgress,
          onEntry: (entry) => setEntries((prev) => [...prev, entry]),
        });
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
    [runScore]
  );

  return { entries, status, progress, error, lastJob, run, cancel };
}
