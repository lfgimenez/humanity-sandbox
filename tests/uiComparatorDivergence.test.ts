import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import { summarizeSeedScores, type SeedScore } from '../src/engine/seedScores';
import { runSimulation } from '../src/engine/simulation';
import { SCENARIO_PRESETS, createScenario } from '../src/scenarios/presets';
import {
  buildComparatorReport,
  comparatorReportCsv,
  formatComparatorReportAsMarkdown,
} from '../src/ui/narrative/advancedReports';
import {
  type ComparatorYearRow,
  comparatorYearSeries,
  findDivergenceYear,
  summarizeRobustness,
} from '../src/ui/narrative/comparatorDivergence';

function rows(gaps: number[]): ComparatorYearRow[] {
  return gaps.map((gap, year) => ({
    year,
    scoreA: 5,
    scoreB: 5 + gap,
    gap,
    wellbeing: gap,
    prosperity: 0,
    equity: 0,
    institutions: 0,
    environment: 0,
    demography: 0,
  }));
}

function summary(values: number[]) {
  const scores: SeedScore[] = values.map((overall, i) => ({ seed: i + 1, overall, extinct: false }));
  return summarizeSeedScores(scores);
}

describe('R13: comparativo com divergência', () => {
  it('acha o primeiro ano em que a diferença passa do limiar e se mantém', () => {
    // Pico isolado no Ano 3 não conta; a separação começa no Ano 8 e fica.
    const gaps = [0, 0.1, 0.2, 0.9, 0.1, 0.2, 0.3, 0.4, 0.6, 0.7, 0.8, 0.8, 0.9, 1, 1, 1, 1.1, 1.2, 1.2, 1.3];
    const d = findDivergenceYear(rows(gaps));
    expect(d).toEqual({ year: 8, leader: 'B', gapAtYear: 0.6 });
  });

  it('não acusa separação quando a diferença troca de sinal', () => {
    const gaps = Array.from({ length: 30 }, (_, i) => (i % 2 === 0 ? 0.8 : -0.8));
    expect(findDivergenceYear(rows(gaps))).toBeNull();
  });

  it('diz se a vantagem é robusta em 20 sementes', () => {
    const a = summary(Array.from({ length: 20 }, (_, i) => 7 + (i % 3) * 0.1));
    const b = summary(Array.from({ length: 20 }, (_, i) => (i < 17 ? 6 : 8)));
    const r = summarizeRobustness(a, b, 'Democracia', 'Autocracia', 100);
    expect(r.aWins).toBe(17);
    expect(r.bWins).toBe(3);
    expect(r.shareAWins).toBeCloseTo(0.85, 2);
    expect(r.medianDiff).toBeGreaterThan(0);
    expect(r.verdict).toBe('robusta');
    expect(r.text).toContain('Democracia vence em 17 (85%)');

    const mixed = summarizeRobustness(
      summary(Array.from({ length: 20 }, (_, i) => (i % 2 ? 6 : 7))),
      summary(Array.from({ length: 20 }, () => 6.5)),
      'A',
      'B',
      100
    );
    expect(mixed.verdict).toBe('depende da semente');
  });

  it('o relatório traz a série por pilar, a separação, o resumo e as exportações', () => {
    const cohort = rawData as RawHumanityData;
    const scenA = createScenario({ ...SCENARIO_PRESETS.social_democracy!, durationYears: 40, seed: 7 });
    const scenB = createScenario({ ...SCENARIO_PRESETS.military_dictatorship!, durationYears: 40, seed: 7 });
    const stA = runSimulation(cohort, scenA, 40);
    const stB = runSimulation(cohort, scenB, 40);
    const report = buildComparatorReport({
      labelA: scenA.namePt,
      labelB: scenB.namePt,
      scenarioA: scenA,
      scenarioB: scenB,
      metricsA: stA.metrics,
      metricsB: stB.metrics,
      eventsA: stA.events,
      eventsB: stB.events,
      syncYear: 40,
      sharedSeed: 7,
    })!;
    expect(report.yearSeries).toHaveLength(comparatorYearSeries(stA.metrics, stB.metrics).length);
    expect(report.yearSeries[0]!.gap).toBeCloseTo(report.yearSeries[0]!.scoreB - report.yearSeries[0]!.scoreA, 1);
    expect(report.divergenceText.length).toBeGreaterThan(20);
    expect(report.summary).toHaveLength(5);
    expect(report.scenarioA.id).toBe('social_democracy');

    const gdp = report.metricComparisons.find((r) => r.label === 'PIB per capita')!;
    expect(gdp.finalA).toMatch(/^US\$ [\d.,]+( mil| mi)?$/);

    const robust = summarizeRobustness(summary([7, 7, 7]), summary([6, 6, 6]), 'A', 'B', 40);
    const md = formatComparatorReportAsMarkdown(report, 'Síntese.', robust);
    expect(md).toContain('## Resumo');
    expect(md).toContain('## Quando as trajetórias se separam');
    expect(md).toContain('## A vantagem resiste a outras sementes?');
    expect(md).toContain(robust.text);
    const csv = comparatorReportCsv(report, robust);
    expect(csv).toContain('Série anual');
    expect(csv).toContain('Teste em 3 sementes');
  });
});

describe('R13: texto da separação', () => {
  it('diz se a diferença se mantém até o fim ou diminui depois', async () => {
    const { divergenceText } = await import('../src/ui/narrative/comparatorDivergence');
    const d = { year: 3, leader: 'A' as const, gapAtYear: -0.8 };
    expect(divergenceText(d, 'A', 'B', 100, -0.9)).toContain('se mantém até o Ano 100');
    expect(divergenceText(d, 'A', 'B', 100, 0.1)).toContain('Depois ela diminui');
  });
});
