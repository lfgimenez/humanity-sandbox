// S-09: modo livre de pesos na tela Comparar. Os pesos livres viram pesos normalizados do motor.
import { describe, expect, it } from 'vitest';
import { SCORE_WEIGHT_PROFILES, type ScoreWeights } from '../src/engine/scoring';
import {
  WEIGHT_PILLAR_KEYS,
  initialFreeWeights,
  normalizeFreeWeights,
  resolveWeightChoice,
  weightsPercent,
} from '../src/ui/screens/compare/rankingModel';

const sum = (w: ScoreWeights) => WEIGHT_PILLAR_KEYS.reduce((s, k) => s + w[k], 0);

describe('Interface: pesos livres (S-09)', () => {
  it('começa no perfil equilibrado, em pontos de 0 a 100', () => {
    expect(weightsPercent(normalizeFreeWeights(initialFreeWeights()))).toEqual([25, 20, 18, 15, 12, 10]);
  });

  it('normaliza qualquer combinação para somar 1', () => {
    const w = normalizeFreeWeights({ wellbeing: 50, prosperity: 0, equity: 25, institutions: 25, environment: 0, demography: 0 });
    expect(sum(w)).toBeCloseTo(1, 9);
    expect(w.wellbeing).toBeCloseTo(0.5, 9);
    expect(w.prosperity).toBe(0);
  });

  it('com todos os pesos em zero volta ao equilibrado em vez de dividir por zero', () => {
    const zero = Object.fromEntries(WEIGHT_PILLAR_KEYS.map((k) => [k, 0])) as ScoreWeights;
    expect(normalizeFreeWeights(zero)).toEqual(SCORE_WEIGHT_PROFILES.balanced.weights);
  });

  it('ignora valores negativos e inválidos', () => {
    const raw = { wellbeing: -10, prosperity: Number.NaN, equity: 10, institutions: 10, environment: 0, demography: 0 } as ScoreWeights;
    const w = normalizeFreeWeights(raw);
    expect(w.wellbeing).toBe(0);
    expect(w.prosperity).toBe(0);
    expect(sum(w)).toBeCloseTo(1, 9);
  });

  it('o rótulo do modo livre carrega os pesos, para a tabela dizer qual nota foi usada', () => {
    const free = resolveWeightChoice('free', { ...initialFreeWeights(), wellbeing: 100 });
    expect(free.label.startsWith('Livre (')).toBe(true);
    expect(free.label).toContain('/');
    expect(resolveWeightChoice('freedom', initialFreeWeights()).label).toBe('Liberdade');
  });
});
