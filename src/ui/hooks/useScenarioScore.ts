import { useMemo } from 'react';
import { computeScenarioScore } from '../../engine/scoring';
import type { ScenarioScoreResult, SimulationEvent, YearMetrics } from '../../engine/types';

/**
 * Nota do cenário até o ano visto. A faixa de indicadores e a aba Nota usam esta mesma conta,
 * então o número é sempre o mesmo nos dois lugares.
 */
export function useScenarioScore(
  metrics: YearMetrics[],
  events: SimulationEvent[],
  viewYear: number
): ScenarioScoreResult | null {
  return useMemo(() => {
    if (metrics.length === 0) return null;
    return computeScenarioScore(metrics.slice(0, viewYear + 1), events);
  }, [metrics, events, viewYear]);
}
