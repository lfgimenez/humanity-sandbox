import { useCallback, useEffect, useRef, useState } from 'react';
import { MIN_SEEDS_FOR_RANKING, type SeedScoreSummary } from '../../engine/seedScores';
import type { ScenarioConfig } from '../../engine/types';
import { runScoreAcrossSeedsPool } from '../../engine/workerClient';
import { rankingSeeds } from '../screens/compare/useRanking';

export type SeedBandStatus = 'idle' | 'running' | 'done' | 'cancelled' | 'error';

/** Horizonte da faixa: o do cenário, entre 50 e 300 anos, para a conta terminar em segundos. */
export function seedBandYears(scenario: ScenarioConfig): number {
  return Math.max(50, Math.min(300, scenario.durationYears || 100));
}

export interface SeedBandController {
  status: SeedBandStatus;
  summary: SeedScoreSummary | null;
  years: number;
  completed: number;
  total: number;
  error: string | null;
  run: () => void;
  cancel: () => void;
}

/** F-01: a faixa da nota do cenário atual em 20 sementes, com a mesma fonte do ranking (`runScoreAcrossSeedsPool`). */
export function useSeedBand(
  scenario: ScenarioConfig,
  runScore: typeof runScoreAcrossSeedsPool = runScoreAcrossSeedsPool
): SeedBandController {
  const [status, setStatus] = useState<SeedBandStatus>('idle');
  const [summary, setSummary] = useState<SeedScoreSummary | null>(null);
  const [completed, setCompleted] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const years = seedBandYears(scenario);

  // Outro cenário, outra faixa.
  useEffect(() => {
    abortRef.current?.abort();
    setStatus('idle');
    setSummary(null);
    setError(null);
  }, [scenario.id, scenario.seed, scenario.durationYears]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const cancel = useCallback(() => abortRef.current?.abort(), []);

  const run = useCallback(() => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setStatus('running');
    setSummary(null);
    setError(null);
    setCompleted(0);
    runScore({ ...scenario, durationYears: years }, rankingSeeds(MIN_SEEDS_FOR_RANKING), years, {
      signal: controller.signal,
      onProgress: (p) => setCompleted(p.completedRuns),
    })
      .then((s) => {
        if (abortRef.current !== controller) return;
        setSummary(s);
        setStatus('done');
      })
      .catch((err: unknown) => {
        if (abortRef.current !== controller) return;
        if (err instanceof Error && err.name === 'AbortError') setStatus('cancelled');
        else {
          setError(err instanceof Error ? err.message : String(err));
          setStatus('error');
        }
      });
  }, [scenario, years, runScore]);

  return { status, summary, years, completed, total: MIN_SEEDS_FOR_RANKING, error, run, cancel };
}
