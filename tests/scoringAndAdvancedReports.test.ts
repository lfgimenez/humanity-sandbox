import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import {
  SCORE_PILLAR_META,
  computeScenarioScore,
  computeSnapshotScore,
  gradeLabelForScore,
} from '../src/engine/scoring';
import { runMonteCarlo, runSimulation } from '../src/engine/simulation';
import type { SimulationEvent, YearMetrics } from '../src/engine/types';
import { SCENARIO_PRESETS, createScenario } from '../src/scenarios/presets';
import {
  buildComparatorReport,
  buildMonteCarloReport,
  formatComparatorReportAsMarkdown,
  formatMonteCarloReportAsMarkdown,
  generateTemplateComparatorSummary,
  generateTemplateMonteCarloSummary,
} from '../src/ui/narrative/advancedReports';
import { extractScenarioSummaryFacts } from '../src/ui/narrative/factExtractor';
import {
  generateComparatorNarrative,
  generateMonteCarloNarrative,
} from '../src/ui/narrative/geminiNarrator';
import { buildScenarioFullReport } from '../src/ui/narrative/reportBuilder';
import { generateTemplateScenarioSummary } from '../src/ui/narrative/templateNarrator';

const cohortData = rawData as RawHumanityData;

describe('Composite Overall Score (0-10) & Advanced Comparator/Monte Carlo Reports', () => {
  it('has 6 pillar weights summing strictly to 1.00 and bounded 0.00-10.00 snapshot/scenario scores', () => {
    const totalWeight = Object.values(SCORE_PILLAR_META).reduce((acc, m) => acc + m.weight, 0);
    expect(totalWeight).toBeCloseTo(1.0, 6);

    const sim = runSimulation(
      cohortData,
      createScenario({ ...SCENARIO_PRESETS.baseline!, durationYears: 30, seed: 42 }),
      30
    );
    // S-05: a nota do ano usa o Ano 0 como referência de crescimento, como a nota do cenário.
    const snapScore = computeSnapshotScore(sim.metrics[sim.metrics.length - 1]!, undefined, {
      reference: sim.metrics[0]!,
    });
    expect(snapScore.pillars).toHaveLength(6);
    expect(snapScore.overall).toBeGreaterThanOrEqual(0);
    expect(snapScore.overall).toBeLessThanOrEqual(10);

    const scenScore = computeScenarioScore(sim.metrics, sim.events);
    expect(scenScore.overall).toBeGreaterThanOrEqual(0);
    expect(scenScore.overall).toBeLessThanOrEqual(10);
    expect(scenScore.finalSnapshotScore).toBe(snapScore.overall);
    expect(scenScore.gradeLabelPt).toBe(gradeLabelForScore(scenScore.overall));
    expect(scenScore.pillars).toHaveLength(6);
  });

  it('caps extinct civilizations cleanly and penalizes institutional regime ruptures', () => {
    const sim = runSimulation(
      cohortData,
      createScenario({ ...SCENARIO_PRESETS.baseline!, durationYears: 20, seed: 42 }),
      20
    );
    const noRupture = computeScenarioScore(sim.metrics, []);

    const fakeRuptures: SimulationEvent[] = [
      { year: 5, type: 'regime_change', descriptionPt: 'Ruptura simulada 1' },
      { year: 12, type: 'regime_change', descriptionPt: 'Ruptura simulada 2' },
    ];
    const withRuptures = computeScenarioScore(sim.metrics, fakeRuptures);
    expect(withRuptures.regimePenalty).toBeGreaterThan(0);
    expect(withRuptures.overall).toBeLessThan(noRupture.overall);

    const last = sim.metrics[sim.metrics.length - 1]!;
    const extinctMetrics: YearMetrics[] = [
      ...sim.metrics.slice(0, -1),
      { ...last, population: 0 },
    ];
    expect(computeSnapshotScore(extinctMetrics[extinctMetrics.length - 1]!).overall).toBe(0);
    const extinctScore = computeScenarioScore(extinctMetrics, []);
    expect(extinctScore.overall).toBeLessThanOrEqual(1.5);
  });

  it('ranks social democracy above totalitarian dictatorship on composite score', () => {
    const dem = runSimulation(
      cohortData,
      createScenario({ ...SCENARIO_PRESETS.social_democracy!, durationYears: 35, seed: 42 }),
      35
    );
    const tot = runSimulation(
      cohortData,
      createScenario({
        ...SCENARIO_PRESETS.totalitarian_dictatorship!,
        durationYears: 35,
        seed: 42,
      }),
      35
    );

    const demScore = computeScenarioScore(dem.metrics, dem.events);
    const totScore = computeScenarioScore(tot.metrics, tot.events);
    expect(demScore.overall).toBeGreaterThan(totScore.overall);
  });

  it('builds complete comparator report, template narrative, Markdown export, and Gemini fallback', async () => {
    const scenA = createScenario({ ...SCENARIO_PRESETS.baseline!, durationYears: 25, seed: 42 });
    const scenB = createScenario({
      ...SCENARIO_PRESETS.central_planning_socialism!,
      durationYears: 25,
      seed: 42,
    });
    const stateA = runSimulation(cohortData, scenA, 25);
    const stateB = runSimulation(cohortData, scenB, 25);

    const report = buildComparatorReport({
      labelA: scenA.namePt,
      labelB: scenB.namePt,
      scenarioA: scenA,
      scenarioB: scenB,
      metricsA: stateA.metrics,
      metricsB: stateB.metrics,
      eventsA: stateA.events,
      eventsB: stateB.events,
      syncYear: 25,
      sharedSeed: 42,
    });

    expect(report).not.toBeNull();
    expect(report!.pillarComparisons).toHaveLength(6);
    expect(report!.metricComparisons.length).toBeGreaterThanOrEqual(8);
    expect(report!.metricComparisons.some((r) => r.label === 'Nota do ano (0–10)')).toBe(true);
    const gdpPerCapRow = report!.metricComparisons.find((r) => r.label === 'PIB per capita');
    expect(gdpPerCapRow).toBeDefined();
    expect(gdpPerCapRow!.deltaText).toMatch(/^([+−-]?US\$)/);

    const templateText = generateTemplateComparatorSummary(report!);
    expect(templateText).toContain('/10');
    expect(templateText).toContain(scenA.namePt);
    expect(templateText).toContain(scenB.namePt);

    const md = formatComparatorReportAsMarkdown(report!, templateText);
    expect(md).toContain('# Relatório Comparativo —');
    expect(md).toContain('## Síntese Analítica');
    expect(md).toContain('## Nota do cenário por pilar (0–10)');
    expect(md).toContain('## Estatísticas Comparativas');

    const mockResult = await generateComparatorNarrative(report!, {
      apiKey: 'fake-key',
      caller: async () => 'Síntese Gemini comparativa verificada.',
    });
    expect(mockResult.source).toBe('gemini');
    expect(mockResult.text).toBe('Síntese Gemini comparativa verificada.');

    const fallbackResult = await generateComparatorNarrative(report!, {
      apiKey: 'fake-key',
      caller: async () => {
        throw new Error('HTTP 429 quota');
      },
    });
    expect(fallbackResult.source).toBe('template');
    expect(fallbackResult.fallbackReason).toContain('HTTP 429 quota');
    expect(fallbackResult.text).toBe(templateText);
  });

  it('computes extended Monte Carlo score/percentile stats, report, Markdown, and Gemini fallback', async () => {
    const scenario = createScenario({
      ...SCENARIO_PRESETS.baseline!,
      durationYears: 20,
      seed: 100,
    });
    const mc = runMonteCarlo(cohortData, scenario, 10, 20);

    expect(mc.runs).toBe(10);
    expect(mc.years).toBe(20);
    expect(mc.series.overallScore).toHaveLength(21);

    const s = mc.summary.overallScore;
    expect(s.min).toBeGreaterThanOrEqual(0);
    expect(s.max).toBeLessThanOrEqual(10);
    expect(s.min).toBeLessThanOrEqual(s.p10 + 1e-6);
    expect(s.p10).toBeLessThanOrEqual(s.p50 + 1e-6);
    expect(s.p50).toBeLessThanOrEqual(s.p90 + 1e-6);
    expect(s.p90).toBeLessThanOrEqual(s.max + 1e-6);
    expect(s.stdDev).toBeGreaterThanOrEqual(0);
    expect(mc.summary.survivalRate).toBeGreaterThanOrEqual(0);
    expect(mc.summary.survivalRate).toBeLessThanOrEqual(1);
    expect(mc.summary.regimeStabilityRate).toBeGreaterThanOrEqual(0);
    expect(mc.summary.regimeStabilityRate).toBeLessThanOrEqual(1);
    expect(Object.keys(mc.summary.pillars)).toHaveLength(6);
    expect(mc.summary.finalRegimes.length).toBeGreaterThanOrEqual(1);
    expect(mc.summary.finalRegimes.reduce((s, r) => s + r.count, 0)).toBe(10);

    const mcReport = buildMonteCarloReport(mc, scenario);
    expect(mcReport.pillars).toHaveLength(6);
    expect(mcReport.distributionRows.length).toBeGreaterThanOrEqual(8);
    expect(mcReport.finalRegimes).toEqual(mc.summary.finalRegimes);

    const scoreDistRow = mcReport.distributionRows.find((r) => r.label.includes('Nota do cenário'));
    expect(scoreDistRow).toBeDefined();

    const gdpDistRow = mcReport.distributionRows.find((r) => r.label === 'PIB per capita');
    expect(gdpDistRow?.stdDev).toMatch(/^US\$ /);

    const templateText = generateTemplateMonteCarloSummary(mcReport);
    expect(templateText).toContain('Monte Carlo');
    expect(templateText).toContain('/10');
    expect(templateText).toContain(mcReport.finalRegimes[0]!.namePt);

    const md = formatMonteCarloReportAsMarkdown(mcReport, templateText);
    expect(md).toContain('# Relatório Estatístico Monte Carlo');
    expect(md).toContain('## Nota do cenário por pilar');
    expect(md).toContain('## Distribuição no Ano 20');
    expect(md).toContain('## Distribuição de Regimes Finais (Ano 20)');
    expect(md).toContain('Nota do cenário (0–10)');
    expect(md).toContain('Nota do ano (p50)');

    const mockResult = await generateMonteCarloNarrative(mcReport, {
      apiKey: 'fake-key',
      caller: async () => 'Síntese Gemini Monte Carlo verificada.',
    });
    expect(mockResult.source).toBe('gemini');
    expect(mockResult.text).toBe('Síntese Gemini Monte Carlo verificada.');

    const fallbackResult = await generateMonteCarloNarrative(mcReport, {
      apiKey: 'fake-key',
      caller: async () => {
        throw new Error('rede indisponível');
      },
    });
    expect(fallbackResult.source).toBe('template');
    expect(fallbackResult.fallbackReason).toContain('rede indisponível');
    expect(fallbackResult.text).toBe(templateText);
  });

  it('penalizes severe demographic contraction (< 4.5 demography pillar) relative to healthy growth', () => {
    const baseSim = runSimulation(
      cohortData,
      createScenario({ ...SCENARIO_PRESETS.baseline!, durationYears: 30, seed: 42 }),
      30
    );
    // Pacote K: nascimentos e mortes da série sintética acompanham a população sintética. Antes vinham da execução
    // real da semente 42, e qualquer mudança no motor mexia no componente de estabilidade do pilar sem relação com
    // a contração que o teste descreve.
    const synthetic = (popAt: (i: number) => number, tfr: (i: number) => number): YearMetrics[] =>
      baseSim.metrics.map((m, i) => {
        const population = popAt(i);
        const change = i === 0 ? 0 : population - popAt(i - 1);
        const births = Math.round(population * 0.012);
        return {
          ...m,
          population,
          totalFertilityRate: tfr(i),
          births,
          deaths: births - change,
          immigrants: 0,
        };
      });
    const healthySeries = synthetic((i) => Math.round(100 + (i / 30) * 50), () => 2.1);
    const shrinkingSeries = synthetic((i) => Math.round(100 - (i / 30) * 58), (i) => (i === 0 ? 1.55 : 1.26));

    const healthyScore = computeScenarioScore(healthySeries, []);
    const shrinkingScore = computeScenarioScore(shrinkingSeries, []);
    const shrinkingDemo = shrinkingScore.pillars.find((p) => p.key === 'demography')!;
    const healthyDemo = healthyScore.pillars.find((p) => p.key === 'demography')!;

    expect(shrinkingDemo.score).toBeLessThan(4.5);
    expect(shrinkingDemo.score).toBeLessThan(healthyDemo.score);
    expect(shrinkingScore.overall).toBeLessThan(healthyScore.overall);
  });

  it('labels ruler successions as Sucessão while keeping genuine decrees as Decreto in milestones', () => {
    const scenario = createScenario({
      ...SCENARIO_PRESETS.state_capitalism_tech!,
      durationYears: 25,
      seed: 42,
    });
    const sim = runSimulation(cohortData, scenario, 25);
    const successionEvent: SimulationEvent = {
      year: 10,
      type: 'decree',
      personId: 2,
      relatedPersonId: 1,
      descriptionPt: 'Sucessão no poder (Ano 10): Diretor Tecnocrático B assumiu a liderança após o falecimento de A.',
      metadata: { subtype: 'succession', fromRulerId: 1, toRulerId: 2 },
    };
    const userDecreeEvent: SimulationEvent = {
      year: 15,
      type: 'decree',
      descriptionPt: 'Decreto aplicado: Reduzir impostos em 5 pp.',
      metadata: { decreeId: 'cut_taxes' },
    };

    const report = buildScenarioFullReport({
      scenario,
      activeGovernmentNamePt: scenario.government.namePt,
      activeEconomyNamePt: scenario.economy.namePt,
      metrics: sim.metrics,
      events: [...sim.events, successionEvent, userDecreeEvent],
      civilizationEnded: sim.civilizationEnded,
      lineageReport: null,
      decreesAppliedCount: 1,
    });

    expect(report).not.toBeNull();
    const succMilestone = report!.timelineMilestones.find((m) =>
      m.descriptionPt.includes('Diretor Tecnocrático B')
    );
    const decreeMilestone = report!.timelineMilestones.find((m) =>
      m.descriptionPt.includes('Reduzir impostos')
    );
    expect(succMilestone?.categoryPt).toBe('Sucessão');
    expect(decreeMilestone?.categoryPt).toBe('Decreto');
  });

  it('penalizes humanitarian collapse to Crítico (E) (< 3.5) and pluralizes extreme poverty count cleanly', () => {
    const baseSim = runSimulation(
      cohortData,
      createScenario({ ...SCENARIO_PRESETS.baseline!, durationYears: 20, seed: 42 }),
      20
    );
    const healthyLast = baseSim.metrics[baseSim.metrics.length - 1]!;
    const healthySnap = computeSnapshotScore(healthyLast);
    expect(healthySnap.overall).toBeGreaterThan(5.0);

    const collapsedSnapshot: YearMetrics = {
      ...healthyLast,
      population: 220,
      lifeExpectancy: 43.4,
      avgHunger: 0.308,
      avgHealth: 44,
      avgHappiness: 44,
      infantMortalityRate: 28.6,
      totalFertilityRate: 2.7,
      gdpPerCapita: 7500,
      unemploymentRate: 0.38,
      informalShare: 0.28,
      povertyCounts: { extreme: 108, moderate: 30, middle: 22, high: 0 },
    };
    const collapsedSnap = computeSnapshotScore(collapsedSnapshot, 28.6);
    const collapsedDemo = collapsedSnap.pillars.find((p) => p.key === 'demography')!;
    expect(collapsedDemo.score).toBeLessThan(4.5);
    // S-01 (Pacote F): a crise humanitária pesa nos pilares onde as variáveis estão (bem-estar,
    // prosperidade, equidade, demografia), sem arrasto global que as contava de novo. O colapso fica
    // abaixo de 3,5 nesses pilares e a nota cai pelo menos 2 pontos em relação ao cenário saudável.
    // Antes: nota geral < 3,5 por causa do arrasto duplicado (ver DECISOES.md, D-16).
    const collapsedWellbeing = collapsedSnap.pillars.find((p) => p.key === 'wellbeing')!;
    expect(collapsedWellbeing.score).toBeLessThan(3.5);
    expect(healthySnap.overall - collapsedSnap.overall).toBeGreaterThan(2);
    expect(gradeLabelForScore(collapsedSnap.overall)).not.toMatch(/Bom|Excelente|Regular/);

    const facts = extractScenarioSummaryFacts({
      scenario: baseSim.scenario,
      activeGovernmentNamePt: baseSim.activeGovernment.namePt,
      activeEconomyNamePt: baseSim.activeEconomy.namePt,
      metrics: baseSim.metrics,
      events: baseSim.events,
      civilizationEnded: baseSim.civilizationEnded,
      lineageReport: null,
      decreesAppliedCount: 0,
    });
    expect(facts).not.toBeNull();
    expect(generateTemplateScenarioSummary({ ...facts!, extremePovertyEnd: 1 })).toContain(
      '1 pessoa em pobreza extrema'
    );
    expect(generateTemplateScenarioSummary({ ...facts!, extremePovertyEnd: 2 })).toContain(
      '2 pessoas em pobreza extrema'
    );
  });
});
