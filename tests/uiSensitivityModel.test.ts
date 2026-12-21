// F-04: a análise de sensibilidade varre cinco valores de um controle e lê a curva da nota.
import { describe, expect, it } from 'vitest';
import { SCENARIO_PRESETS } from '../src/scenarios/presets';
import { ALL_PARAMS, MAIN_PARAMS, getParam } from '../src/ui/screens/setup/scenarioDraft';
import {
  SWEEP_POINTS,
  judgeSweep,
  sweepScenario,
  sweepValues,
  type SensitivityPoint,
} from '../src/ui/screens/compare/sensitivityModel';

function point(value: number, p10: number, p50: number, p90: number): SensitivityPoint {
  const b = { p10, p50, p90 };
  return {
    value,
    score: b,
    indicators: { gdpPerCapita: b, avgHappiness: b, lifeExpectancy: b, incomeGini: b, legitimacy: b, population: b },
    extinctRuns: 0,
    runs: 10,
  };
}

describe('Interface: análise de sensibilidade (F-04)', () => {
  it('varre cinco valores entre o mínimo e o máximo do controle', () => {
    const tax = MAIN_PARAMS.find((p) => p.key === 'taxRate')!;
    const values = sweepValues(tax);
    expect(values).toHaveLength(SWEEP_POINTS);
    expect(values[0]).toBe(0);
    expect(values[values.length - 1]).toBe(0.85);
    expect([...values].sort((a, b) => a - b)).toEqual(values);
  });

  it('inclui o valor do cenário base entre os pontos testados e mantém os extremos', () => {
    const tax = MAIN_PARAMS.find((p) => p.key === 'taxRate')!;
    const base = getParam(SCENARIO_PRESETS.baseline!, tax);
    expect(base).toBe(0.25);
    const values = sweepValues(tax, SWEEP_POINTS, base);
    expect(values).toEqual([0, 0.25, 0.43, 0.64, 0.85]);
    // Valor que já é um dos pontos não muda a varredura.
    expect(sweepValues(tax, SWEEP_POINTS, 0.43)).toEqual(sweepValues(tax));
    // Valor perto de um extremo troca o ponto interno, não o extremo.
    const nearMin = sweepValues(tax, SWEEP_POINTS, 0.05);
    expect(nearMin[0]).toBe(0);
    expect(nearMin[nearMin.length - 1]).toBe(0.85);
    expect(nearMin).toContain(0.05);
    expect(nearMin).toHaveLength(SWEEP_POINTS);
    expect([...nearMin].sort((a, b) => a - b)).toEqual(nearMin);
  });

  it('respeita a faixa própria do multiplicador de eficiência', () => {
    const eff = ALL_PARAMS.find((p) => p.key === 'productiveEfficiency')!;
    expect(sweepValues(eff)).toEqual([0.5, 0.75, 1, 1.25, 1.5]);
  });

  it('troca só o controle escolhido e dá um id próprio ao cenário', () => {
    const base = SCENARIO_PRESETS.baseline!;
    const spec = MAIN_PARAMS.find((p) => p.key === 'redistribution')!;
    const variant = sweepScenario(base, spec, 0.8);
    expect(getParam(variant, spec)).toBe(0.8);
    expect(variant.government.taxRate).toBe(base.government.taxRate);
    expect(variant.id).not.toBe(base.id);
    expect(getParam(base, spec)).not.toBe(0.8);
  });

  it('classifica o peso do controle pela distância entre melhor e pior nota', () => {
    const strong = judgeSweep([point(0, 6, 6.2, 6.4), point(0.5, 7, 7.2, 7.4), point(1, 7.9, 8.2, 8.4)])!;
    expect(strong.strength).toBe('forte');
    expect(strong.delta).toBeCloseTo(2, 6);
    const weak = judgeSweep([point(0, 6, 6.5, 7), point(1, 6.1, 6.6, 7.1)])!;
    expect(weak.strength).toBe('fraco');
    expect(weak.noisy).toBe(true);
  });

  it('não julga com menos de dois pontos', () => {
    expect(judgeSweep([point(0, 1, 2, 3)])).toBeNull();
  });
});
