import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import {
  exportMetricsCSV,
  exportSimulationJSON,
  runSimulation,
} from '../src/engine/simulation';
import { BASELINE_SCENARIO } from '../src/scenarios/presets';
import { parseImportedScenarioJson } from '../src/ui/utils/scenarioIO';

const cohortData = rawData as RawHumanityData;

describe('Scenario Export & Import Utilities (Phase 4)', () => {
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

  it('exports CSV with header row and one row per simulated year including year 0', () => {
    const state = runSimulation(cohortData, BASELINE_SCENARIO, 12);
    const csv = exportMetricsCSV(state.metrics);
    const lines = csv.trim().split('\n');
    expect(lines).toHaveLength(14); // 1 header + 13 rows (years 0..12)
    expect(lines[0]).toContain('year,population,householdsCount');
    expect(lines[0]).toContain('environmentHealth,legitimacy');
  });
});
