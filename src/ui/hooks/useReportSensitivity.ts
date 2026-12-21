import { useCallback, useEffect, useRef, useState } from 'react';
import type { ScenarioConfig } from '../../engine/types';
import { runScoreAcrossSeedsPool } from '../../engine/workerClient';
import {
  SENSITIVITY_SEEDS,
  sensitivityRange,
  type ControlEffect,
} from '../narrative/reportInsights';
import { sweepScenario } from '../screens/compare/sensitivityModel';
import { MAIN_PARAMS, getParam, type ParamSpec } from '../screens/setup/scenarioDraft';
import { seedBandYears } from './useSeedBand';

/** R9: os três controles da rodada rápida. */
export const REPORT_SENSITIVITY_KEYS = ['taxRate', 'redistribution', 'civilLiberty'] as const;

export interface ReportSensitivityController {
  status: 'idle' | 'running' | 'done' | 'error' | 'cancelled';
  effects: ControlEffect[] | null;
  years: number;
  completed: number;
  total: number;
  error: string | null;
  run: () => void;
  cancel: () => void;
}

/** R9: roda, só quando pedida, a sensibilidade rápida (3 controles × 2 pontas × 5 sementes) no pool de workers. */
export function useReportSensitivity(
  scenario: ScenarioConfig,
  runScore: typeof runScoreAcrossSeedsPool = runScoreAcrossSeedsPool
): ReportSensitivityController {
  const years = seedBandYears(scenario);
  const specs: ParamSpec[] = REPORT_SENSITIVITY_KEYS.map((k) => MAIN_PARAMS.find((p) => p.key === k)!).filter(Boolean);
  const total = specs.length * 2 * SENSITIVITY_SEEDS;
  const [status, setStatus] = useState<ReportSensitivityController['status']>('idle');
  const [effects, setEffects] = useState<ControlEffect[] | null>(null);
  const [completed, setCompleted] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    abortRef.current?.abort();
    setStatus('idle');
    setEffects(null);
    setError(null);
  }, [scenario]);
  useEffect(() => () => abortRef.current?.abort(), []);

  const cancel = useCallback(() => abortRef.current?.abort(), []);

  const run = useCallback(() => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setStatus('running');
    setEffects(null);
    setError(null);
    setCompleted(0);
    const seeds = Array.from({ length: SENSITIVITY_SEEDS }, (_, i) => i + 1);
    const base = { ...scenario, durationYears: years };
    void (async () => {
      const out: ControlEffect[] = [];
      let done = 0;
      try {
        for (const spec of specs) {
          const { low, high } = sensitivityRange(getParam(base, spec), spec.min ?? 0, spec.max ?? 1);
          const scores: number[] = [];
          for (const value of [low, high]) {
            const summary = await runScore(sweepScenario(base, spec, value), seeds, years, {
              signal: controller.signal,
              onProgress: (p) => {
                if (abortRef.current === controller) setCompleted(done + p.completedRuns);
              },
            });
            done += seeds.length;
            scores.push(summary.median);
          }
          out.push({
            labelPt: spec.label,
            low,
            high,
            lowScore: scores[0]!,
            highScore: scores[1]!,
            effect: Math.round((scores[1]! - scores[0]!) * 100) / 100,
          });
        }
        if (abortRef.current !== controller) return;
        setEffects(out);
        setStatus('done');
      } catch (err) {
        if (abortRef.current !== controller) return;
        if (err instanceof Error && err.name === 'AbortError') setStatus('cancelled');
        else {
          setError(err instanceof Error ? err.message : String(err));
          setStatus('error');
        }
      }
    })();
    // specs deriva de constantes; o cenário e o horizonte bastam.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scenario, years, runScore]);

  return { status, effects, years, completed, total, error, run, cancel };
}
