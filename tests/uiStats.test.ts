import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import { toPersonStaticMeta } from '../src/engine/metrics';
import { runSimulation } from '../src/engine/simulation';
import { BASELINE_SCENARIO } from '../src/scenarios/presets';
import {
  buildAgePyramidData,
  countGroupSamples,
  extractChartMilestones,
  extractGroupKeys,
  getGroupValueFromMetrics,
  normalizeSharesTo100,
} from '../src/ui/utils/statsHelpers';

const cohortData = rawData as RawHumanityData;

describe('Phase 3 Statistics & Group Helpers', () => {
  it('builds a valid age pyramid matching living population and safe dependency ratio', () => {
    const sim = runSimulation(cohortData, BASELINE_SCENARIO, 10);
    const metaMap = new Map(sim.persons.map((p) => [p.id, toPersonStaticMeta(p)]));
    const snaps = sim.snapshotsByYear[10]!;
    const livingCount = snaps.filter((s) => s.alive).length;

    const pyramid = buildAgePyramidData(snaps, metaMap);
    expect(pyramid.livingCount).toBe(livingCount);
    const sumBands = pyramid.bands.reduce((acc, b) => acc + b.male + b.female, 0);
    expect(sumBands).toBe(livingCount);
    expect(pyramid.bands[0]!.band).toBe('80+');
    expect(pyramid.bands[pyramid.bands.length - 1]!.band).toBe('0–4');
    expect(Number.isFinite(pyramid.dependencyRatio)).toBe(true);

    // Empty population must produce zero without NaN
    const empty = buildAgePyramidData([], metaMap);
    expect(empty.livingCount).toBe(0);
    expect(empty.dependencyRatio).toBe(0);
  });

  it('tracks groupHappiness.byEthnicity and extracts group keys across all 5 dimensions', () => {
    const sim = runSimulation(cohortData, BASELINE_SCENARIO, 15);
    const y15 = sim.metrics[15]!;
    expect(Object.keys(y15.groupHappiness.byEthnicity).length).toBeGreaterThan(3);

    for (const dim of ['religion', 'ethnicity', 'sex', 'incomeBracket', 'district'] as const) {
      const keys = extractGroupKeys(sim.metrics, dim);
      expect(keys.length).toBeGreaterThanOrEqual(2);
      const val = getGroupValueFromMetrics(y15, dim, keys[0]!.key);
      expect(val === null || (val > 0 && val <= 100)).toBe(true);
    }

    const milestones = extractChartMilestones(sim.events);
    expect(milestones.length).toBeGreaterThan(0);
    expect(extractChartMilestones(sim.events, 'none')).toEqual([]);
    const majorOnly = extractChartMilestones(sim.events, 'major');
    expect(majorOnly.every((m) => m.label === 'Regime' || m.label === 'Evento')).toBe(true);

    // Sample counts & 100% share normalization (no floating-point overflow)
    const metaMap = new Map(sim.persons.map((p) => [p.id, toPersonStaticMeta(p)]));
    const snaps15 = sim.snapshotsByYear[15]!;
    const relCounts = countGroupSamples(snaps15, metaMap, 'religion');
    const totalLiving = snaps15.filter((s) => s.alive).length;
    const sumRelCounts = Object.values(relCounts).reduce((a, b) => a + b, 0);
    expect(sumRelCounts).toBe(totalLiving);

    const shares = normalizeSharesTo100([31, 30, 20, 12, 5, 2]);
    const sharesSum = shares.reduce((a, b) => a + b, 0);
    expect(sharesSum).toBeLessThanOrEqual(100);
    expect(Math.abs(sharesSum - 100)).toBeLessThan(0.2);
  });
});
