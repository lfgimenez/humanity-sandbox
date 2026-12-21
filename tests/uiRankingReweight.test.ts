import { describe, expect, it } from 'vitest';
import { SCORE_WEIGHT_PROFILES } from '../src/engine/scoring';
import { rescoreSeed, scoreSeed } from '../src/engine/seedScores';
import { BASELINE_SCENARIO, SCENARIO_PRESETS } from '../src/scenarios/presets';

describe('P1-10: repondera a nota sem rodar a simulação de novo', () => {
  const cases = [
    { scenario: BASELINE_SCENARIO, seed: 3 },
    { scenario: SCENARIO_PRESETS.theocracy!, seed: 5 },
  ];
  for (const { scenario, seed } of cases) {
    for (const id of ['wellbeing', 'freedom', 'sustainability'] as const) {
      it(`${scenario.id}, semente ${seed}, perfil ${id}`, () => {
        const weights = SCORE_WEIGHT_PROFILES[id].weights;
        const balanced = scoreSeed(scenario, seed, 40);
        const direct = scoreSeed(scenario, seed, 40, { scoreOptions: { weights } });
        expect(rescoreSeed(balanced, weights).overall).toBeCloseTo(direct.overall, 2);
      });
    }
  }
});
