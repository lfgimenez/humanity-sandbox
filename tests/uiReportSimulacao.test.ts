// Relatório da simulação: blocos novos (seção 4 de VALIDACAO-CHROME.md) e limpezas do P2-12.
import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import { runSimulation } from '../src/engine/simulation';
import type { SimulationEvent, YearMetrics } from '../src/engine/types';
import { SCENARIO_PRESETS, createScenario } from '../src/scenarios/presets';
import {
  buildScenarioFullReport,
  formatReportAsMarkdown,
  governingPlatform,
} from '../src/ui/narrative/reportBuilder';
import {
  scoreWaterfall,
  turningPoints,
  waterfallSumCents,
  yearlyScores,
  type YearScorePoint,
} from '../src/ui/narrative/reportInsights';
import { computeScenarioScore } from '../src/engine/scoring';
import type { ScenarioScoreResult } from '../src/engine/types';

const cohort = rawData as RawHumanityData;
const scenario = createScenario({ ...SCENARIO_PRESETS.baseline!, durationYears: 60, seed: 42 });
const sim = runSimulation(cohort, scenario, 60);

function fullReport() {
  return buildScenarioFullReport({
    scenario,
    activeGovernmentNamePt: sim.activeGovernment.namePt,
    activeEconomyNamePt: sim.activeEconomy.namePt,
    metrics: sim.metrics,
    events: sim.events,
    civilizationEnded: sim.civilizationEnded,
    lineageReport: null,
    decreesAppliedCount: 0,
  })!;
}

describe('Relatório da simulação: P2-12', () => {
  it('a exportação usa os nomes da aba Nota e o dinheiro curto', () => {
    const md = formatReportAsMarkdown(fullReport(), 'Síntese.');
    expect(md).toContain('Pilares:');
    expect(md).toContain('Descontos:');
    expect(md).not.toContain('Média trajetória');
    expect(md).not.toContain('Final: ');
    expect(md).toMatch(/US\$ [\d,]+ mil/);
  });

  it('o regime e a plataforma do governo aparecem separados', () => {
    const md = formatReportAsMarkdown(fullReport(), 'Síntese.');
    expect(md).toContain('Regime ');
    expect(md).not.toMatch(/Governo [^·]*\((Esquerda|Direita|Centro)[^)]*, polarização/);
  });

  it('a plataforma vem do mandato da última eleição', () => {
    const last = { year: 30, activeRuler: null } as unknown as YearMetrics;
    const events: SimulationEvent[] = [
      { year: 10, type: 'election', descriptionPt: '', metadata: { mandate: 'plataforma liberal de mercado (Centro-direita / Direita)' } },
      { year: 20, type: 'election', descriptionPt: '', metadata: { mandate: 'plataforma social-distributiva (Centro-esquerda / Esquerda)' } },
    ];
    expect(governingPlatform(events, last)).toBe('Plataforma social-distributiva (Centro-esquerda / Esquerda)');
    expect(governingPlatform([], last)).toBeNull();
  });
});

describe('Relatório da simulação: R3 cascata da nota', () => {
  it('os pilares somam o agregado e a cascata fecha na nota, em centésimos exatos', () => {
    const score = computeScenarioScore(sim.metrics, sim.events);
    const steps = scoreWaterfall(score);
    const pillarCents = steps.filter((s) => s.kind === 'pillar').reduce((a, s) => a + Math.round(s.value * 100), 0);
    expect(pillarCents).toBe(Math.round(score.pillarAggregate! * 100));
    expect(waterfallSumCents(steps)).toBe(Math.round(score.overall * 100));
    expect(steps[steps.length - 1]!.value).toBe(score.overall);
    expect(steps.filter((s) => s.kind === 'pillar')).toHaveLength(6);
  });

  it('fecha também com descontos de regime, contração e teto da extinção', () => {
    const base = computeScenarioScore(sim.metrics, sim.events);
    const cases: ScenarioScoreResult[] = [
      { ...base, pillarAggregate: 6.37, regimePenalty: 0.5, contractionPenalty: 0.3, overall: 5.57 },
      { ...base, pillarAggregate: 4.2, regimePenalty: 0.25, contractionPenalty: 0, overall: 1.5 },
      { ...base, pillarAggregate: 0.9, regimePenalty: 0.8, contractionPenalty: 1.5, overall: 0 },
    ];
    for (const score of cases) {
      const steps = scoreWaterfall(score);
      expect(waterfallSumCents(steps)).toBe(Math.round(score.overall * 100));
      for (const s of steps.filter((x) => x.kind === 'deduction')) expect(s.value).toBeLessThanOrEqual(0);
    }
  });

  it('a exportação traz a cascata', () => {
    expect(formatReportAsMarkdown(fullReport(), 'Síntese.')).toContain('## Cascata da Nota do cenário');
  });
});

describe('Relatório da simulação: R4 pontos de virada', () => {
  const pillars = (v: number) => ({ wellbeing: v, prosperity: 5, equity: 5, institutions: 5, environment: 5, demography: 5 });
  const series: YearScorePoint[] = [0, 5, 5, 5, 5, 5, 5, 4, 3, 3, 3, 3, 3, 4, 5, 6, 6, 6, 6, 6, 6].map((v, year) => ({
    year,
    overall: v,
    pillars: pillars(v),
  }));

  it('acha a queda e a subida, sem janelas sobrepostas, com o pilar que mexeu e os eventos', () => {
    const events: SimulationEvent[] = [
      { year: 7, type: 'global_event', descriptionPt: 'Seca', metadata: { eventType: 'drought' } },
      { year: 8, type: 'election', descriptionPt: 'Eleição' },
    ];
    const tp = turningPoints(series, events, 5, 3);
    expect(tp.falls[0]!.delta).toBeCloseTo(-2, 5);
    expect(tp.falls[0]!.pillarKey).toBe('wellbeing');
    expect(tp.falls[0]!.eventsPt).toEqual(['Seca no Ano 7']);
    expect(tp.rises.some((r) => r.delta >= 2.9)).toBe(true);
    for (const list of [tp.rises, tp.falls]) {
      for (let i = 1; i < list.length; i++) expect(list[i]!.toYear - list[i - 1]!.toYear).toBeGreaterThanOrEqual(5);
    }
  });

  it('série curta não tem ponto de virada', () => {
    expect(turningPoints(series.slice(0, 4), [])).toEqual({ rises: [], falls: [] });
  });

  it('a nota do ano sai para cada ano e a exportação traz o bloco', () => {
    expect(yearlyScores(sim.metrics)).toHaveLength(sim.metrics.length);
    const report = fullReport();
    if (report.turningPoints.rises.length + report.turningPoints.falls.length > 0) {
      expect(formatReportAsMarkdown(report, 'Síntese.')).toContain('## Pontos de virada');
    }
  });
});
