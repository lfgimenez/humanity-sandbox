import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import { computeScenarioScore } from '../src/engine/scoring';
import { runSimulation } from '../src/engine/simulation';
import { BASELINE_SCENARIO, SCENARIO_PRESETS } from '../src/scenarios/presets';
import { scoreDecomposition } from '../src/ui/reading/scoreDecomposition';

describe('P1-4: a decomposição da nota fecha', () => {
  for (const scenario of [BASELINE_SCENARIO, SCENARIO_PRESETS.anarchy!]) {
    it(`${scenario.id}: pilares menos descontos dá a nota`, () => {
      const st = runSimulation(rawData as RawHumanityData, { ...scenario, seed: 42, durationYears: 60 }, 60, { lightMode: true });
      const score = computeScenarioScore(st.metrics, st.events);
      const d = scoreDecomposition(score);
      expect(d.pillars - d.deductions).toBeCloseTo(score.overall, 2);
      expect(d.deductions).toBeGreaterThanOrEqual(0);
      expect(d.deductions).toBeCloseTo(score.regimePenalty + (score.contractionPenalty ?? 0), 1);
    });
  }
});
