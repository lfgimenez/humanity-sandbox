import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import { computeSnapshotScore } from '../src/engine/scoring';
import { runSimulation } from '../src/engine/simulation';
import type { YearMetrics } from '../src/engine/types';
import { createScenario, SCENARIO_PRESETS } from '../src/scenarios/presets';

const cohortData = rawData as RawHumanityData;

/** The same year, with a larger income-equality share of legitimacy (and legitimacy raised by it). */
function withEqualityShare(m: YearMetrics, equalityContrib: number): YearMetrics {
  const delta = equalityContrib - m.causalBreakdown.legitimacy.equalityContrib;
  return {
    ...m,
    legitimacy: m.legitimacy + delta,
    causalBreakdown: {
      ...m.causalBreakdown,
      legitimacy: { ...m.causalBreakdown.legitimacy, equalityContrib },
    },
  };
}

describe('E3b: a igualdade de renda conta uma vez só na nota', () => {
  it('a parcela de igualdade da legitimidade não mexe no pilar de instituições', () => {
    const st = runSimulation(
      cohortData,
      createScenario({ ...SCENARIO_PRESETS.baseline!, seed: 42, durationYears: 40 }),
      40,
      { lightMode: true }
    );
    const last = st.metrics.at(-1)!;
    expect(last.causalBreakdown.legitimacy.equalityContrib).toBeGreaterThan(0.05);
    const flat = computeSnapshotScore(withEqualityShare(last, last.causalBreakdown.legitimacy.equalityContrib + 0.05));
    const base = computeSnapshotScore(last);
    const inst = (r: ReturnType<typeof computeSnapshotScore>) => r.pillars.find((p) => p.key === 'institutions')!.score;
    expect(inst(flat)).toBe(inst(base));
  });
});
