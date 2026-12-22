import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import { createSimulation, stepYear } from '../src/engine/simulation';
import type { RulerStyle, SimulationState } from '../src/engine/types';
import { SCENARIO_PRESETS } from '../src/scenarios/presets';

const cohortData = rawData as RawHumanityData;

function damagedState(seed: number): SimulationState {
  const st = createSimulation(cohortData, {
    ...SCENARIO_PRESETS.social_democracy!,
    seed,
    durationYears: 200,
    regimeLocked: true,
  });
  st.activeGovernment.stateCapacity = 0.35;
  st.activeGovernment.corruption = 0.72;
  return st;
}

const isPopulist = (style: RulerStyle | undefined) => style === 'populist_left' || style === 'populist_right';

describe('R1: o desgaste populista do Estado tem volta', () => {
  it('sob governante não populista, capacidade e corrupção voltam aos poucos ao nível do regime', () => {
    for (const seed of [1, 2, 3]) {
      const st = damagedState(seed);
      let recovering = 0;
      for (let y = 0; y < 60; y++) {
        const before = { ...st.activeGovernment };
        // O estilo no início do ano decide o ano; a eleição, no fim, só vale para o seguinte.
        const populist = isPopulist(st.activeRuler?.style);
        const rulerId = st.activeRuler?.personId;
        stepYear(st);
        if (populist || rulerId === undefined || !st.persons.find((p) => p.id === rulerId)?.alive) continue;
        if (before.corruption <= st.policyBaseline!.corruption) continue;
        recovering += 1;
        expect(st.activeGovernment.corruption).toBeLessThan(before.corruption);
        expect(st.activeGovernment.corruption).toBeGreaterThanOrEqual(st.policyBaseline!.corruption);
        expect(st.activeGovernment.stateCapacity).toBeGreaterThan(before.stateCapacity);
        // Destruir é mais rápido que reconstruir.
        expect(before.corruption - st.activeGovernment.corruption).toBeLessThan(0.004);
      }
      expect(recovering).toBeGreaterThan(10);
    }
  });

  it('a recuperação para no nível do regime e não melhora um Estado intacto', () => {
    const st = createSimulation(cohortData, {
      ...SCENARIO_PRESETS.autocracy!,
      seed: 1,
      durationYears: 100,
      regimeLocked: true,
    });
    const { stateCapacity, corruption } = st.policyBaseline!;
    for (let y = 0; y < 40; y++) stepYear(st);
    expect(isPopulist(st.activeRuler?.style)).toBe(false);
    expect(st.activeGovernment.stateCapacity).toBe(stateCapacity);
    expect(st.activeGovernment.corruption).toBe(corruption);
  });

  it('sob populismo contínuo, o desgaste segue sem recuperação', () => {
    const st = createSimulation(cohortData, {
      ...SCENARIO_PRESETS.left_populism!,
      seed: 1,
      durationYears: 100,
      regimeLocked: true,
    });
    const start = { ...st.activeGovernment };
    for (let y = 0; y < 30; y++) stepYear(st);
    expect(st.activeGovernment.corruption).toBeGreaterThan(start.corruption);
    expect(st.activeGovernment.stateCapacity).toBeLessThan(start.stateCapacity);
  });
});
