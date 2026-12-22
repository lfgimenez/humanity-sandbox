import { describe, expect, it } from 'vitest';
import rawCohort from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import { runSimulation } from '../src/engine/simulation';
import { SCENARIO_PRESETS } from '../src/scenarios/presets';

const cohortData = rawCohort as RawHumanityData;

function theocracyWith(religiousEducation: number, years: number) {
  const base = SCENARIO_PRESETS.theocracy!;
  return runSimulation(
    cohortData,
    { ...base, religiousPolicy: { ...base.religiousPolicy, religiousEducation }, seed: 7, durationYears: years },
    years,
    { lightMode: true }
  );
}

describe('E2b: o ensino religioso ocupa parte da escola', () => {
  it('com mais ensino religioso, a escolaridade sobe menos no mesmo ano, com o mesmo orçamento', () => {
    const religious = theocracyWith(0.85, 1);
    const secular = theocracyWith(0, 1);
    // Same taxes and the same education budget in year 1: only the secular share of school time changes.
    expect(religious.ledgers[0]!.educationBudget).toBeCloseTo(secular.ledgers[0]!.educationBudget, 6);
    const schooling = (st: typeof religious) =>
      st.persons
        .filter((p) => p.alive && st.year - p.birthYear < 30)
        .reduce((s, p) => s + p.education + p.educationProgress, 0);
    expect(schooling(religious)).toBeLessThan(schooling(secular));
  });
});
