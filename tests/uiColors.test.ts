import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import { computeLineageReport } from '../src/engine/metrics';
import { runSimulation } from '../src/engine/simulation';
import type { PersonYearSnapshot, SimulationEvent } from '../src/engine/types';
import { BASELINE_SCENARIO, createScenario, SCENARIO_PRESETS } from '../src/scenarios/presets';
import {
  buildComparatorReport,
  generateTemplateComparatorSummary,
} from '../src/ui/narrative/advancedReports';
import {
  getHeatmapRgba,
  getLegendItems,
  getPersonColor,
  MAP_COLOR_MODE_LABELS,
  type MapColorMode,
} from '../src/ui/utils/colors';
import {
  EVENT_TYPE_LABELS_PT,
  formatNum,
  formatPct,
  formatUsd,
} from '../src/ui/utils/format';

const SAMPLE_SNAP: PersonYearSnapshot = {
  personId: 1,
  year: 10,
  age: 34,
  alive: true,
  district: 'center',
  householdId: 1,
  tileX: 35,
  tileY: 5,
  religion: 'hinduísmo',
  religiosity: 0.75,
  education: 3,
  health: 78,
  happiness: 72,
  annualIncome: 12000,
  wealth: 45000,
  roleTier: 1.1,
  sector: 'services',
  employed: true,
  homeless: false,
  hunger: 0,
  maritalStatus: 'married',
  partnerId: 2,
  stress: 20,
  values: {
    authority: 0.1,
    tradition: 0.4,
    collectivism: 0.2,
    nationalism: 0,
    pragmatism: 0.5,
  },
};

describe('UI Colors & Formatting Utilities', () => {
  it('returns valid hex colors and legends for all 7 color modes in standard and colorblind palettes', () => {
    const modes = Object.keys(MAP_COLOR_MODE_LABELS) as MapColorMode[];
    expect(modes).toHaveLength(7);

    for (const mode of modes) {
      for (const cb of [false, true]) {
        const col = getPersonColor(SAMPLE_SNAP, mode, cb);
        expect(col).toMatch(/^#[0-9a-fA-F]{6}$/);
        const legend = getLegendItems(mode, cb);
        expect(legend.length).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('produces valid rgba heatmap strings in standard and colorblind modes', () => {
    expect(getHeatmapRgba(0.5, false)).toMatch(/^rgba\(\d+, \d+, \d+, 0\.\d+\)$/);
    expect(getHeatmapRgba(0.8, true)).toMatch(/^rgba\(\d+, \d+, \d+, 0\.\d+\)$/);
  });

  it('formats USD (including negative values cleanly), percentages, decimals, and translates all event types', () => {
    expect(formatUsd(12500)).toContain('US$');
    expect(formatUsd(-5077)).toBe('-US$ 5.077');
    expect(formatPct(0.456, 1)).toBe('45,6%');
    expect(formatNum(71.96, 1)).toBe('72,0');

    const allEventTypes: SimulationEvent['type'][] = [
      'birth',
      'death',
      'marriage',
      'divorce',
      'job_change',
      'migration',
      'conversion',
      'global_event',
      'regime_change',
      'election',
      'decree',
      'civilization_end',
    ];
    for (const t of allEventTypes) {
      expect(EVENT_TYPE_LABELS_PT[t]).toBeTruthy();
    }
  });

  it('uses OECD relative income context in getPersonColor instead of saturating green at high income', () => {
    const lowEarner: PersonYearSnapshot = { ...SAMPLE_SNAP, annualIncome: 40_000 };
    const highEarner: PersonYearSnapshot = { ...SAMPLE_SNAP, annualIncome: 450_000 };
    const ctx = { costIndex: 1, adultMedianIncome: 200_000 };

    expect(getPersonColor(lowEarner, 'income', false, undefined, ctx)).toBe('#ef4444');
    expect(getPersonColor(highEarner, 'income', false, undefined, ctx)).toBe('#10b981');
  });

  it('computes non-degenerate genetic pool shares across founder lineages after 250 years', () => {
    const sim = runSimulation(
      rawData as RawHumanityData,
      createScenario({ ...BASELINE_SCENARIO, durationYears: 250, seed: 42 }),
      250
    );
    const report = computeLineageReport(sim.persons, 250);
    const aliveEntries = report.entries.filter((e) => !e.extinct);
    expect(aliveEntries.length).toBeGreaterThan(5);

    const shares = aliveEntries.map((e) => e.geneticSharePct ?? 0);
    const totalShare = shares.reduce((s, v) => s + v, 0);
    expect(totalShare).toBeGreaterThan(95);
    expect(totalShare).toBeLessThanOrEqual(101);
    // Shares must vary across lineages rather than all holding the same constant
    expect(new Set(shares.map((s) => s.toFixed(2))).size).toBeGreaterThan(3);
  });

  it('preserves capitalized winner phrases in comparator narrative summary', () => {
    const raw = rawData as RawHumanityData;
    const simA = runSimulation(raw, createScenario({ ...SCENARIO_PRESETS.social_democracy!, durationYears: 20, seed: 42 }), 20);
    const simB = runSimulation(raw, createScenario({ ...SCENARIO_PRESETS.totalitarian_dictatorship!, durationYears: 20, seed: 42 }), 20);
    const report = buildComparatorReport({
      labelA: simA.scenario.namePt,
      labelB: simB.scenario.namePt,
      scenarioA: simA.scenario,
      scenarioB: simB.scenario,
      metricsA: simA.metrics,
      metricsB: simB.metrics,
      eventsA: simA.events,
      eventsB: simB.events,
      syncYear: 20,
      sharedSeed: 42,
    })!;
    const text = generateTemplateComparatorSummary(report);
    expect(text).not.toContain('em cenário a');
    expect(text).not.toContain('em cenário b');
  });
});
