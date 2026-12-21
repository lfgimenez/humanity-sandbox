import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MIN_SEEDS_FOR_RANKING, type SeedScoreSummary } from '../../engine/seedScores';
import type { ScenarioConfig } from '../../engine/types';
import { runScoreAcrossSeedsPool } from '../../engine/workerClient';
import { rankingSeeds } from '../screens/compare/useRanking';

export type SeedBandStatus = 'idle' | 'running' | 'done' | 'cancelled' | 'error';

/** Horizonte da faixa: o do cenário, entre 50 e 300 anos, para a conta terminar em segundos. */
export function seedBandYears(scenario: ScenarioConfig): number {
  return Math.max(50, Math.min(300, scenario.durationYears || 100));
}

/**
 * Chave da faixa: o cenário sem a semente (a faixa usa as sementes do ranking) e o horizonte.
 * A aba Nota e o relatório da simulação leem a mesma faixa por esta chave.
 */
export function seedBandKey(scenario: ScenarioConfig, years: number): string {
  return `${years}|${JSON.stringify({ ...scenario, seed: 0, durationYears: years })}`;
}

/** Faixas já calculadas nesta sessão, compartilhadas entre a aba Nota e o relatório. */
const bandCache = new Map<string, SeedScoreSummary>();
const bandListeners = new Set<(key: string, summary: SeedScoreSummary) => void>();
const BAND_CACHE_LIMIT = 12;

function storeBand(key: string, summary: SeedScoreSummary): void {
  bandCache.delete(key);
  bandCache.set(key, summary);
  while (bandCache.size > BAND_CACHE_LIMIT) {
    const oldest = bandCache.keys().next().value;
    if (oldest === undefined) break;
    bandCache.delete(oldest);
  }
  for (const listener of bandListeners) listener(key, summary);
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
  const years = seedBandYears(scenario);
  const key = useMemo(() => seedBandKey(scenario, years), [scenario, years]);
  const [status, setStatus] = useState<SeedBandStatus>(() => (bandCache.has(key) ? 'done' : 'idle'));
  const [summary, setSummary] = useState<SeedScoreSummary | null>(() => bandCache.get(key) ?? null);
  const [completed, setCompleted] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Outro cenário, outra faixa (ou a que já foi calculada para ele).
  useEffect(() => {
    abortRef.current?.abort();
    const cached = bandCache.get(key) ?? null;
    setStatus(cached ? 'done' : 'idle');
    setSummary(cached);
    setError(null);
  }, [key]);

  // A faixa calculada em outra tela chega aqui também.
  useEffect(() => {
    const listener = (k: string, s: SeedScoreSummary) => {
      if (k !== key) return;
      setSummary(s);
      setStatus('done');
    };
    bandListeners.add(listener);
    return () => {
      bandListeners.delete(listener);
    };
  }, [key]);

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
        storeBand(key, s);
      })
      .catch((err: unknown) => {
        if (abortRef.current !== controller) return;
        if (err instanceof Error && err.name === 'AbortError') setStatus('cancelled');
        else {
          setError(err instanceof Error ? err.message : String(err));
          setStatus('error');
        }
      });
  }, [scenario, years, runScore, key]);

  return { status, summary, years, completed, total: MIN_SEEDS_FOR_RANKING, error, run, cancel };
}
