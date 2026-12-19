import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import { computeScenarioScore, computeSnapshotScore } from '../src/engine/scoring';
import { runSimulation } from '../src/engine/simulation';
import { createScenario, SCENARIO_PRESETS } from '../src/scenarios/presets';
import type { YearMetrics } from '../src/engine/types';

const cohortData = rawData as RawHumanityData;

function baselineRun(years = 40, seed = 42) {
  return runSimulation(cohortData, createScenario({ ...SCENARIO_PRESETS.baseline!, seed, durationYears: years }), years, {
    lightMode: true,
  });
}

function withFreedom(m: YearMetrics, freedomContrib: number): YearMetrics {
  return {
    ...m,
    causalBreakdown: {
      ...m.causalBreakdown,
      legitimacy: { ...m.causalBreakdown.legitimacy, freedomContrib },
    },
  };
}

describe('Pacote F — S-01: uma variável, um pilar', () => {
  it('a liberdade percebida muda só o pilar de instituições', () => {
    const last = baselineRun().metrics.at(-1)!;
    const free = computeSnapshotScore(withFreedom(last, 0.2));
    const unfree = computeSnapshotScore(withFreedom(last, 0));
    for (const p of free.pillars) {
      const q = unfree.pillars.find((x) => x.key === p.key)!;
      if (p.key === 'institutions') expect(q.score).toBeLessThan(p.score);
      else expect(q.score).toBe(p.score);
    }
  });

  it('fome, expectativa de vida e desemprego mexem em um pilar cada', () => {
    const last = baselineRun().metrics.at(-1)!;
    const base = computeSnapshotScore(last);
    const variants: Array<[Partial<YearMetrics>, string]> = [
      [{ avgHunger: 0.3 }, 'wellbeing'],
      [{ lifeExpectancy: 50 }, 'demography'],
      [{ unemploymentRate: 0.3 }, 'prosperity'],
    ];
    for (const [patch, pillar] of variants) {
      const changed = computeSnapshotScore({ ...last, ...patch }).pillars.filter(
        (p) => p.score !== base.pillars.find((b) => b.key === p.key)!.score
      );
      expect(changed.map((p) => p.key)).toEqual([pillar]);
    }
  });

  it('sem liberdade não há teto geral, salvo com a penalidade normativa ligada', () => {
    const st = baselineRun();
    const metrics = st.metrics.map((m) => withFreedom(m, 0));
    const plain = computeScenarioScore(metrics, st.events);
    const normative = computeScenarioScore(metrics, st.events, { normativeFreedomPenalty: true });
    expect(normative.overall).toBeLessThanOrEqual(6.2);
    expect(plain.overall).toBeGreaterThanOrEqual(normative.overall);
  });
});

describe('Pacote F — S-02: estado final como média de 20 anos', () => {
  it('uma seca no último ano quase não move a nota do cenário', () => {
    const st = baselineRun(80);
    const base = computeScenarioScore(st.metrics, st.events).overall;
    const shocked = st.metrics.map((m, i) =>
      i === st.metrics.length - 1 ? { ...m, avgHunger: 0.35, avgHappiness: m.avgHappiness * 0.7, gdpPerCapita: m.gdpPerCapita * 0.6 } : m
    );
    const after = computeScenarioScore(shocked, st.events).overall;
    expect(Math.abs(base - after)).toBeLessThan(0.15);
  });
});
