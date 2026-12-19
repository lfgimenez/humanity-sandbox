import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import {
  exportMetricsCSV,
  exportSimulationJSON,
  runSimulation,
} from '../src/engine/simulation';
import { BASELINE_SCENARIO } from '../src/scenarios/presets';
import {
  MAX_IMPORT_JSON_BYTES,
  parseImportedScenarioJson,
} from '../src/ui/utils/scenarioIO';

const cohortData = rawData as RawHumanityData;

function cloneBaseline(): typeof BASELINE_SCENARIO {
  return JSON.parse(JSON.stringify(BASELINE_SCENARIO)) as typeof BASELINE_SCENARIO;
}

describe('Scenario Export & Import Utilities (Phase 4 & M-36)', () => {
  it('round-trips full exported simulation JSON back into a valid ScenarioConfig', () => {
    const state = runSimulation(cohortData, BASELINE_SCENARIO, 10);
    const json = exportSimulationJSON(state);
    const parsed = parseImportedScenarioJson(json);

    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.scenario.id).toBe(BASELINE_SCENARIO.id);
      expect(parsed.scenario.seed).toBe(BASELINE_SCENARIO.seed);
      expect(parsed.scenario.government.id).toBe('liberal_democracy');
      expect(parsed.scenario.economy.id).toBe('mixed_economy');
      expect(parsed.scenario.religiousPolicy.id).toBe('secular');
    }
  });

  it('parses standalone ScenarioConfig JSON and rejects malformed JSON safely', () => {
    const direct = parseImportedScenarioJson(JSON.stringify(BASELINE_SCENARIO));
    expect(direct.ok).toBe(true);

    const shortCustom = parseImportedScenarioJson(
      JSON.stringify({ ...BASELINE_SCENARIO, durationYears: 5 })
    );
    expect(shortCustom.ok && shortCustom.scenario.durationYears).toBe(5);

    const longCustom = parseImportedScenarioJson(
      JSON.stringify({ ...BASELINE_SCENARIO, durationYears: 500 })
    );
    expect(longCustom.ok && longCustom.scenario.durationYears).toBe(500);

    const badSyntax = parseImportedScenarioJson('{ invalid json');
    expect(badSyntax.ok).toBe(false);

    const missingModules = parseImportedScenarioJson(JSON.stringify({ seed: 10 }));
    expect(missingModules.ok).toBe(false);
  });

  it('rejects files larger than 2 MB (M-36)', () => {
    const oversized = ' '.repeat(MAX_IMPORT_JSON_BYTES + 1);
    const res = parseImportedScenarioJson(oversized);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error).toContain('2 MB');
    }
  });

  it('validates types and ranges field by field with explicit field errors (M-36)', () => {
    const badSeed = { ...cloneBaseline(), seed: 0 };
    const rSeed = parseImportedScenarioJson(JSON.stringify(badSeed));
    expect(rSeed.ok).toBe(false);
    if (!rSeed.ok) expect(rSeed.error).toContain('seed');

    const badDur = { ...cloneBaseline(), durationYears: 2001 };
    const rDur = parseImportedScenarioJson(JSON.stringify(badDur));
    expect(rDur.ok).toBe(false);
    if (!rDur.ok) expect(rDur.error).toContain('durationYears');

    const badEnv = { ...cloneBaseline(), environmentId: 'mars_colony' };
    const rEnv = parseImportedScenarioJson(JSON.stringify(badEnv));
    expect(rEnv.ok).toBe(false);
    if (!rEnv.ok) expect(rEnv.error).toContain('environmentId');

    const badGovId = cloneBaseline();
    (badGovId.government as { id: string }).id = 'galactic_empire';
    const rGovId = parseImportedScenarioJson(JSON.stringify(badGovId));
    expect(rGovId.ok).toBe(false);
    if (!rGovId.ok) expect(rGovId.error).toContain('government.id');

    const badGovTax = cloneBaseline();
    badGovTax.government.taxRate = 0.95;
    const rGovTax = parseImportedScenarioJson(JSON.stringify(badGovTax));
    expect(rGovTax.ok).toBe(false);
    if (!rGovTax.ok) expect(rGovTax.error).toContain('government.taxRate');

    const badGovType = cloneBaseline();
    (badGovType.government as unknown as Record<string, unknown>).repression = 'alta';
    const rGovType = parseImportedScenarioJson(JSON.stringify(badGovType));
    expect(rGovType.ok).toBe(false);
    if (!rGovType.ok) expect(rGovType.error).toContain('government.repression');

    const badEconEff = cloneBaseline();
    badEconEff.economy.productiveEfficiency = 2.5;
    const rEconEff = parseImportedScenarioJson(JSON.stringify(badEconEff));
    expect(rEconEff.ok).toBe(false);
    if (!rEconEff.ok) expect(rEconEff.error).toContain('economy.productiveEfficiency');

    const badReligion = cloneBaseline();
    (badReligion.religiousPolicy as unknown as Record<string, unknown>).officialReligion = 'jedi';
    const rRel = parseImportedScenarioJson(JSON.stringify(badReligion));
    expect(rRel.ok).toBe(false);
    if (!rRel.ok) expect(rRel.error).toContain('religiousPolicy.officialReligion');

    const badRelTol = cloneBaseline();
    badRelTol.religiousPolicy.tolerance = -0.1;
    const rRelTol = parseImportedScenarioJson(JSON.stringify(badRelTol));
    expect(rRelTol.ok).toBe(false);
    if (!rRelTol.ok) expect(rRelTol.error).toContain('religiousPolicy.tolerance');

    const badProb = cloneBaseline();
    badProb.eventProbabilities.pandemic = 1.4;
    const rProb = parseImportedScenarioJson(JSON.stringify(badProb));
    expect(rProb.ok).toBe(false);
    if (!rProb.ok) expect(rProb.error).toContain('eventProbabilities.pandemic');

    const badEvent = cloneBaseline();
    badEvent.scheduledEvents = [{ year: 0, type: 'pandemic' }];
    const rEvent = parseImportedScenarioJson(JSON.stringify(badEvent));
    expect(rEvent.ok).toBe(false);
    if (!rEvent.ok) expect(rEvent.error).toContain('scheduledEvents[0].year');

    const badChallenge = cloneBaseline();
    badChallenge.challenges = [
      {
        id: 'c1',
        type: 'meteor_impact',
        announceYear: 20,
        targetYear: 10,
        durationYears: 1,
        severity: 1.0,
      },
    ];
    const rChal = parseImportedScenarioJson(JSON.stringify(badChallenge));
    expect(rChal.ok).toBe(false);
    if (!rChal.ok) expect(rChal.error).toContain('challenges[0].targetYear');
  });

  it('exports CSV with header row and one row per simulated year including year 0', () => {
    const state = runSimulation(cohortData, BASELINE_SCENARIO, 12);
    const csv = exportMetricsCSV(state.metrics);
    const lines = csv.trim().split('\n');
    expect(lines).toHaveLength(14); // 1 header + 13 rows (years 0..12)
    expect(lines[0]).toContain('year,population,householdsCount');
    expect(lines[0]).toContain('environmentHealth,legitimacy');
  });
});
