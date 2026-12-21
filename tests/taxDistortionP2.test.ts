// P2-19: carga tributária muito alta tem custo de incentivo (curva de Laffer), e a nota deixa de
// crescer sem limite com o imposto.
import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import { computeTaxDistortionMult } from '../src/engine/economy';
import { ECONOMY_PRESETS, GOVERNMENT_PRESETS, cloneGovernment } from '../src/engine/institutions';
import { runMonteCarlo } from '../src/engine/simulation';
import { SCENARIO_PRESETS } from '../src/scenarios/presets';

const data = rawData as RawHumanityData;

function withTax(taxRate: number) {
  const sc = structuredClone(SCENARIO_PRESETS.baseline!);
  sc.government.taxRate = taxRate;
  sc.id = `p2-19-imposto-${taxRate}`;
  return sc;
}

describe('P2-19: custo de incentivo da carga tributária', () => {
  it('não distorce até o limiar e pune de forma convexa acima dele', () => {
    const econ = ECONOMY_PRESETS.mixed_economy;
    const at = (t: number) => computeTaxDistortionMult({ ...cloneGovernment(GOVERNMENT_PRESETS.liberal_democracy), taxRate: t }, econ);
    expect(at(0)).toBe(1);
    expect(at(0.25)).toBe(1);
    const d64 = 1 - at(0.64);
    const d85 = 1 - at(0.85);
    expect(d64).toBeGreaterThan(0);
    // Convexo: a perda de 64% para 85% é maior que a de 40% para 64%.
    expect(d85 - d64).toBeGreaterThan(d64);
    expect(at(0.85)).toBeGreaterThanOrEqual(0.5);
  });

  it('no baseline, imposto de 85% dá renda por pessoa e nota menores que imposto de 40%', () => {
    const moderate = runMonteCarlo(data, withTax(0.4), 10, 100);
    const extreme = runMonteCarlo(data, withTax(0.85), 10, 100);
    expect(extreme.summary.finalStats.gdpPerCapita.p50).toBeLessThan(moderate.summary.finalStats.gdpPerCapita.p50);
    expect(extreme.summary.overallScore.p50).toBeLessThan(moderate.summary.overallScore.p50);
  }, 300_000);
});
