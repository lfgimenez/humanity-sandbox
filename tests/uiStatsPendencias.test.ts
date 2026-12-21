// S-03: razão de dependência e mortes prematuras aparecem nos gráficos de Demografia, com dados do motor.
import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import { runSimulation } from '../src/engine/simulation';
import { SCENARIO_PRESETS } from '../src/scenarios/presets';
import { DEMOGRAPHY_CHARTS } from '../src/ui/components/stats/statsCharts';

describe('Interface: estatísticas de demografia (S-03)', () => {
  it('têm gráfico de mortes prematuras e de razão de dependência', () => {
    const keys = DEMOGRAPHY_CHARTS.flatMap((c) => c.series.map((s) => s.key));
    expect(keys).toContain('prematureDeaths');
    expect(keys).toContain('dependencyPer100');
    const ids = DEMOGRAPHY_CHARTS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('o motor entrega os dois campos no baseline', () => {
    const st = runSimulation(
      rawData as RawHumanityData,
      { ...SCENARIO_PRESETS.baseline!, seed: 42, durationYears: 20 },
      20,
      { lightMode: true }
    );
    const last = st.metrics[st.metrics.length - 1]!;
    expect(typeof last.prematureDeaths).toBe('number');
    expect(typeof last.dependencyRatio).toBe('number');
    expect(last.dependencyRatio!).toBeGreaterThan(0);
  });
});
