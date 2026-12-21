import { CITY_ENVIRONMENTS } from '../../engine/environments';
import {
  SCORE_PILLAR_META,
  computeScenarioScore,
  computeSnapshotScore,
} from '../../engine/scoring';
import type {
  MonteCarloMetricSummary,
  MonteCarloRegimeCount,
  MonteCarloResult,
  ScenarioConfig,
  ScenarioScoreResult,
  ScorePillarKey,
  SimulationEvent,
  YearMetrics,
} from '../../engine/types';
import { formatNum, formatUsdText } from '../utils/format';
import { pluralPt } from './reportBuilder';
import { TOY_MODEL_NOTE_PT } from '../copy/toyModel';
import {
  type ComparatorDivergence,
  type ComparatorRobustness,
  type ComparatorYearRow,
  comparatorYearSeries,
  divergenceText,
  findDivergenceYear,
  widestPillarGap,
} from './comparatorDivergence';
import type { MonteCarloInsights } from './monteCarloInsights';
import { type CsvTable, tablesToCsv } from './reportExport';

export interface ComparatorPillarRow {
  key: ScorePillarKey;
  labelPt: string;
  weightPct: number;
  scoreA: number;
  scoreB: number;
  delta: number;
}

export interface ComparatorMetricRow {
  label: string;
  finalA: string;
  finalB: string;
  deltaText: string;
  deltaTone: 'positive' | 'negative' | 'neutral';
  meanA: string;
  meanB: string;
  peakA: string;
  peakB: string;
  minA: string;
  minB: string;
}

export interface ComparatorSideSummary {
  label: string;
  finalYear: number;
  governmentPt: string;
  economyPt: string;
  religionPolicyPt: string;
  environmentPt: string;
  alignmentPt: string;
  polarizationPct: number;
  electionsCount: number;
  regimeChangesCount: number;
  globalEventsCount: number;
  score: ScenarioScoreResult;
}

export interface ComparatorFullReport {
  seed: number;
  syncYear: number;
  sideA: ComparatorSideSummary;
  sideB: ComparatorSideSummary;
  scoreDelta: number;
  winnerLabelPt: string;
  pillarComparisons: ComparatorPillarRow[];
  metricComparisons: ComparatorMetricRow[];
  /** R13: configurações dos dois lados, para o teste em 20 sementes. */
  scenarioA: ScenarioConfig;
  scenarioB: ScenarioConfig;
  /** R13: Nota do ano e diferença por pilar (B − A), ano a ano. */
  yearSeries: ComparatorYearRow[];
  divergence: ComparatorDivergence | null;
  divergenceText: string;
  /** R13: pilar com a maior diferença média depois da separação. */
  widestPillar: { labelPt: string; meanGap: number } | null;
  /** R14: cinco linhas no topo do relatório. */
  summary: string[];
}

function seriesStats(
  metrics: YearMetrics[],
  extractor: (m: YearMetrics) => number
): { final: number; mean: number; peak: number; min: number } {
  if (metrics.length === 0) return { final: 0, mean: 0, peak: 0, min: 0 };
  const vals = metrics.map(extractor);
  const sum = vals.reduce((s, v) => s + v, 0);
  return {
    final: vals[vals.length - 1]!,
    mean: sum / vals.length,
    peak: Math.max(...vals),
    min: Math.min(...vals),
  };
}

function makeCompRow(
  label: string,
  mA: YearMetrics[],
  mB: YearMetrics[],
  extractor: (m: YearMetrics) => number,
  fmt: (v: number) => string,
  opts: {
    higherIsBetter?: 'positive' | 'negative' | 'neutral';
    decimalsForDelta?: number;
    suffix?: string;
    formatDelta?: (roundedDiff: number) => string;
  } = {}
): ComparatorMetricRow {
  const sA = seriesStats(mA, extractor);
  const sB = seriesStats(mB, extractor);
  const diff = sB.final - sA.final;
  const dec = opts.decimalsForDelta ?? 1;
  const roundedDiff = Number(diff.toFixed(dec));
  const sign = roundedDiff > 0 ? '+' : roundedDiff < 0 ? '−' : '';
  const suffix = opts.suffix ?? '';
  const deltaText = opts.formatDelta
    ? opts.formatDelta(roundedDiff)
    : roundedDiff === 0
      ? '0'
      : `${sign}${formatNum(Math.abs(roundedDiff), dec)}${suffix}`;

  let deltaTone: ComparatorMetricRow['deltaTone'] = 'neutral';
  if (roundedDiff !== 0 && opts.higherIsBetter && opts.higherIsBetter !== 'neutral') {
    deltaTone =
      (opts.higherIsBetter === 'positive' && roundedDiff > 0) ||
      (opts.higherIsBetter === 'negative' && roundedDiff < 0)
        ? 'positive'
        : 'negative';
  }

  return {
    label,
    finalA: fmt(sA.final),
    finalB: fmt(sB.final),
    deltaText,
    deltaTone,
    meanA: fmt(sA.mean),
    meanB: fmt(sB.mean),
    peakA: fmt(sA.peak),
    peakB: fmt(sB.peak),
    minA: fmt(sA.min),
    minB: fmt(sB.min),
  };
}

export function buildComparatorReport(params: {
  labelA: string;
  labelB: string;
  scenarioA: ScenarioConfig;
  scenarioB: ScenarioConfig;
  metricsA: YearMetrics[];
  metricsB: YearMetrics[];
  eventsA: SimulationEvent[];
  eventsB: SimulationEvent[];
  syncYear: number;
  sharedSeed: number;
}): ComparatorFullReport | null {
  const {
    labelA,
    labelB,
    scenarioA,
    scenarioB,
    metricsA,
    metricsB,
    eventsA,
    eventsB,
    syncYear,
    sharedSeed,
  } = params;

  if (metricsA.length === 0 || metricsB.length === 0) return null;

  const lastA = metricsA[metricsA.length - 1]!;
  const lastB = metricsB[metricsB.length - 1]!;
  const scoreA = computeScenarioScore(metricsA, eventsA);
  const scoreB = computeScenarioScore(metricsB, eventsB);
  const scoreDelta = Number((scoreB.overall - scoreA.overall).toFixed(2));

  const winnerLabelPt =
    Math.abs(scoreDelta) < 0.05
      ? 'Empate técnico na nota do cenário'
      : scoreDelta > 0
        ? `Cenário B lidera (+${formatNum(scoreDelta, 2)} pts)`
        : `Cenário A lidera (+${formatNum(Math.abs(scoreDelta), 2)} pts)`;

  const pillarComparisons: ComparatorPillarRow[] = (
    Object.keys(SCORE_PILLAR_META) as ScorePillarKey[]
  ).map((key) => {
    const pA = scoreA.pillars.find((p) => p.key === key)!;
    const pB = scoreB.pillars.find((p) => p.key === key)!;
    return {
      key,
      labelPt: pA.labelPt,
      weightPct: Math.round(pA.weight * 100),
      scoreA: pA.score,
      scoreB: pB.score,
      delta: Number((pB.score - pA.score).toFixed(2)),
    };
  });

  // S-05: cada lado pontua o crescimento desde o próprio Ano 0.
  const sideAMetrics = new Set(metricsA);
  const yearScore = (m: YearMetrics) =>
    computeSnapshotScore(m, undefined, { reference: sideAMetrics.has(m) ? metricsA[0] : metricsB[0] }).overall;

  const metricComparisons: ComparatorMetricRow[] = [
    makeCompRow(
      'Nota do ano (0–10)',
      metricsA,
      metricsB,
      yearScore,
      (v) => formatNum(v, 2),
      { higherIsBetter: 'positive', decimalsForDelta: 2 }
    ),
    makeCompRow('População', metricsA, metricsB, (m) => m.population, (v) => `${Math.round(v)}`, {
      higherIsBetter: 'neutral',
      decimalsForDelta: 0,
    }),
    makeCompRow(
      'PIB per capita',
      metricsA,
      metricsB,
      (m) => m.gdpPerCapita,
      (v) => formatUsdText(v),
      {
        higherIsBetter: 'positive',
        decimalsForDelta: 0,
        formatDelta: (d) =>
          d === 0 ? formatUsdText(0) : `${d > 0 ? '+' : '−'}${formatUsdText(Math.abs(d))}`,
      }
    ),
    makeCompRow(
      'Gini de Renda',
      metricsA,
      metricsB,
      (m) => m.incomeGini,
      (v) => formatNum(v, 3),
      { higherIsBetter: 'negative', decimalsForDelta: 3 }
    ),
    makeCompRow(
      'Gini Patrimonial',
      metricsA,
      metricsB,
      (m) => m.wealthGini,
      (v) => formatNum(v, 3),
      { higherIsBetter: 'negative', decimalsForDelta: 3 }
    ),
    makeCompRow(
      'Felicidade Média',
      metricsA,
      metricsB,
      (m) => m.avgHappiness,
      (v) => `${formatNum(v, 1)} pts`,
      { higherIsBetter: 'positive', decimalsForDelta: 1, suffix: ' pts' }
    ),
    makeCompRow(
      'Saúde Média',
      metricsA,
      metricsB,
      (m) => m.avgHealth,
      (v) => `${formatNum(v, 1)} pts`,
      { higherIsBetter: 'positive', decimalsForDelta: 1, suffix: ' pts' }
    ),
    makeCompRow(
      'Expectativa de Vida (e0)',
      metricsA,
      metricsB,
      (m) => m.lifeExpectancy,
      (v) => `${formatNum(v, 1)}a`,
      { higherIsBetter: 'positive', decimalsForDelta: 1, suffix: 'a' }
    ),
    makeCompRow(
      'Fertilidade (TFR)',
      metricsA,
      metricsB,
      (m) => m.totalFertilityRate,
      (v) => formatNum(v, 2),
      { higherIsBetter: 'neutral', decimalsForDelta: 2 }
    ),
    makeCompRow(
      'Legitimidade',
      metricsA,
      metricsB,
      (m) => m.legitimacy * 100,
      (v) => `${formatNum(v, 1)}%`,
      { higherIsBetter: 'positive', decimalsForDelta: 1, suffix: ' pp' }
    ),
    makeCompRow(
      'Saúde Ambiental',
      metricsA,
      metricsB,
      (m) => m.environmentHealth,
      (v) => `${formatNum(v, 1)}%`,
      { higherIsBetter: 'positive', decimalsForDelta: 1, suffix: ' pp' }
    ),
    makeCompRow(
      'Polarização Política',
      metricsA,
      metricsB,
      (m) => m.politicalSpectrum.polarizationIndex * 100,
      (v) => `${formatNum(v, 1)}%`,
      { higherIsBetter: 'negative', decimalsForDelta: 1, suffix: ' pp' }
    ),
  ];

  const summarizeEvents = (evs: SimulationEvent[]) => ({
    electionsCount: evs.filter((e) => e.type === 'election').length,
    regimeChangesCount: evs.filter((e) => e.type === 'regime_change').length,
    globalEventsCount: evs.filter((e) => e.type === 'global_event').length,
  });

  const evA = summarizeEvents(eventsA);
  const evB = summarizeEvents(eventsB);

  const yearSeries = comparatorYearSeries(metricsA, metricsB);
  const divergence = findDivergenceYear(yearSeries);
  const lastYear = yearSeries[yearSeries.length - 1]?.year ?? 0;
  const widest = widestPillarGap(yearSeries, divergence?.year ?? 0);

  const report: ComparatorFullReport = {
    seed: sharedSeed,
    syncYear,
    sideA: {
      label: labelA,
      finalYear: lastA.year,
      governmentPt: scenarioA.government.namePt,
      economyPt: scenarioA.economy.namePt,
      religionPolicyPt: scenarioA.religiousPolicy.namePt,
      environmentPt: CITY_ENVIRONMENTS[scenarioA.environmentId ?? 'balanced'].namePt,
      alignmentPt: lastA.politicalSpectrum.governmentAlignmentPt,
      polarizationPct: Math.round(lastA.politicalSpectrum.polarizationIndex * 100),
      ...evA,
      score: scoreA,
    },
    sideB: {
      label: labelB,
      finalYear: lastB.year,
      governmentPt: scenarioB.government.namePt,
      economyPt: scenarioB.economy.namePt,
      religionPolicyPt: scenarioB.religiousPolicy.namePt,
      environmentPt: CITY_ENVIRONMENTS[scenarioB.environmentId ?? 'balanced'].namePt,
      alignmentPt: lastB.politicalSpectrum.governmentAlignmentPt,
      polarizationPct: Math.round(lastB.politicalSpectrum.polarizationIndex * 100),
      ...evB,
      score: scoreB,
    },
    scoreDelta,
    winnerLabelPt,
    pillarComparisons,
    metricComparisons,
    scenarioA,
    scenarioB,
    yearSeries,
    divergence,
    divergenceText: divergenceText(divergence, labelA, labelB, lastYear, yearSeries[yearSeries.length - 1]?.gap ?? null),
    widestPillar: widest && Math.abs(widest.meanGap) >= 0.05 ? { labelPt: widest.labelPt, meanGap: widest.meanGap } : null,
    summary: [],
  };
  report.summary = comparatorSummaryLines(report);
  return report;
}

/** R14: cinco linhas que resumem o relatório comparativo. */
export function comparatorSummaryLines(report: ComparatorFullReport): string[] {
  const { sideA, sideB } = report;
  const lines: string[] = [];
  lines.push(
    `Nota do cenário: ${sideA.label} ${formatNum(sideA.score.overall, 2)} contra ${sideB.label} ${formatNum(sideB.score.overall, 2)}, na semente ${report.seed}. ${report.winnerLabelPt}.`
  );
  lines.push(
    report.divergence
      ? report.divergence.reconvergedYear !== undefined
        ? `As trajetórias separaram-se no Ano ${report.divergence.year} e voltaram a se aproximar no Ano ${report.divergence.reconvergedYear}.`
        : `As trajetórias se separam no Ano ${report.divergence.year}, com ${report.divergence.leader === 'A' ? sideA.label : sideB.label} à frente.`
      : 'As trajetórias não se separam de forma persistente.'
  );
  lines.push(
    report.widestPillar
      ? `O pilar que mais separa os dois é ${report.widestPillar.labelPt}: B − A de ${signed2(report.widestPillar.meanGap)} em média${report.divergence ? ` depois do Ano ${report.divergence.year}` : ''}.`
      : 'Nenhum pilar separa os dois por mais de 0,05 ponto em média.'
  );
  const gdp = report.metricComparisons.find((r) => r.label === 'PIB per capita');
  if (gdp) lines.push(`PIB por pessoa no fim: ${gdp.finalA} em A e ${gdp.finalB} em B.`);
  lines.push(
    `Trocas de regime: ${sideA.regimeChangesCount} em A e ${sideB.regimeChangesCount} em B. Uma semente só é uma história possível: use o teste em 20 sementes para ver se a vantagem se mantém.`
  );
  return lines;
}

export function generateTemplateComparatorSummary(report: ComparatorFullReport): string {
  const { sideA, sideB, pillarComparisons, metricComparisons } = report;
  const findMetric = (label: string) => metricComparisons.find((r) => r.label === label);
  const gdpRow = findMetric('PIB per capita');
  const giniRow = findMetric('Gini de Renda');
  const hapRow = findMetric('Felicidade Média');
  const legRow = findMetric('Legitimidade');
  const envRow = findMetric('Saúde Ambiental');

  const sortedByGap = [...pillarComparisons].sort(
    (x, y) => Math.abs(y.delta) - Math.abs(x.delta)
  );
  const topGap = sortedByGap[0];

  const winnerPhrase = report.winnerLabelPt.startsWith('Empate')
    ? 'empate técnico na nota do cenário'
    : report.winnerLabelPt;
  const s1 = `Na comparação sob semente ${report.seed}, o Cenário A ("${sideA.label}", até o Ano ${sideA.finalYear}) obteve nota do cenário ${formatNum(sideA.score.overall, 2)}/10 (${sideA.score.gradeLabelPt}), enquanto o Cenário B ("${sideB.label}", até o Ano ${sideB.finalYear}) atingiu ${formatNum(sideB.score.overall, 2)}/10 (${sideB.score.gradeLabelPt}), resultando em ${winnerPhrase}.`;
  const s2 = topGap
    ? `A maior divergência estrutural ocorreu no pilar "${topGap.labelPt}" (peso ${topGap.weightPct}%), no qual A marcou ${formatNum(topGap.scoreA, 2)} contra ${formatNum(topGap.scoreB, 2)} em B (diferença de ${topGap.delta >= 0 ? '+' : '−'}${formatNum(Math.abs(topGap.delta), 2)} ponto${Math.abs(topGap.delta) >= 2 ? 's' : ''}).`
    : '';
  const s3 =
    gdpRow && giniRow
      ? `No plano econômico, o PIB per capita encerrou em ${gdpRow.finalA} (média ${gdpRow.meanA}) no Cenário A versus ${gdpRow.finalB} (média ${gdpRow.meanB}) no B, ao passo que o Gini de renda fechou em ${giniRow.finalA} contra ${giniRow.finalB}.`
      : '';
  const s4 =
    hapRow && envRow
      ? `Em bem-estar social e meio ambiente, a felicidade média finalizou em ${hapRow.finalA} em A versus ${hapRow.finalB} em B, e a saúde ambiental registrou ${envRow.finalA} contra ${envRow.finalB}.`
      : '';
  const s5 =
    legRow
      ? `Politicamente, A terminou com alinhamento ${sideA.alignmentPt.toLowerCase()}, legitimidade de ${legRow.finalA} e ${sideA.regimeChangesCount} ${pluralPt(sideA.regimeChangesCount, 'ruptura institucional', 'rupturas institucionais')}, enquanto B fechou como ${sideB.alignmentPt.toLowerCase()}, legitimidade de ${legRow.finalB} e ${sideB.regimeChangesCount} ${pluralPt(sideB.regimeChangesCount, 'ruptura', 'rupturas')}.`
      : '';

  return [s1, s2, s3, s4, s5].filter(Boolean).join(' ');
}

export function formatComparatorReportAsMarkdown(
  report: ComparatorFullReport,
  narrativeText: string,
  robustness: ComparatorRobustness | null = null
): string {
  const { sideA, sideB } = report;
  const lines: string[] = [];
  lines.push(`# Relatório Comparativo — ${sideA.label} vs ${sideB.label}`);
  lines.push(`- **Semente compartilhada:** ${report.seed} · **Resultado:** ${report.winnerLabelPt}`);
  lines.push(
    `- **Cenário A (Ano ${sideA.finalYear}):** ${sideA.governmentPt} · ${sideA.economyPt} · ${sideA.environmentPt} · Nota do cenário **${formatNum(sideA.score.overall, 2)}/10** (${sideA.score.gradeLabelPt})`
  );
  lines.push(
    `- **Cenário B (Ano ${sideB.finalYear}):** ${sideB.governmentPt} · ${sideB.economyPt} · ${sideB.environmentPt} · Nota do cenário **${formatNum(sideB.score.overall, 2)}/10** (${sideB.score.gradeLabelPt})`
  );
  lines.push(`> ${TOY_MODEL_NOTE_PT}`);
  lines.push('');
  if (report.summary.length > 0) {
    lines.push('## Resumo');
    for (const l of report.summary) lines.push(`- ${l}`);
    lines.push('');
  }
  lines.push('## Síntese Analítica');
  lines.push(narrativeText);
  lines.push('');
  lines.push('## Nota do cenário por pilar (0–10)');
  lines.push('| Pilar | Peso | Cenário A | Cenário B | Δ (B − A) |');
  lines.push('|---|---:|---:|---:|---:|');
  for (const p of report.pillarComparisons) {
    const sign = p.delta > 0 ? '+' : p.delta < 0 ? '−' : '';
    lines.push(
      `| ${p.labelPt} | ${p.weightPct}% | ${formatNum(p.scoreA, 2)} | ${formatNum(p.scoreB, 2)} | ${sign}${formatNum(Math.abs(p.delta), 2)} |`
    );
  }
  lines.push('');
  lines.push('## Quando as trajetórias se separam');
  lines.push(report.divergenceText);
  const marks = divergenceMarks(report);
  if (marks.length > 0) {
    lines.push('');
    lines.push(`| Ano | Nota do ano A | Nota do ano B | B − A | ${PILLAR_LABELS.join(' | ')} |`);
    lines.push(`|---:|---:|---:|---:|${PILLAR_LABELS.map(() => '---:').join('|')}|`);
    for (const r of marks) {
      lines.push(
        `| ${r.year} | ${formatNum(r.scoreA, 2)} | ${formatNum(r.scoreB, 2)} | ${signed2(r.gap)} | ${PILLAR_KEYS.map((k) => signed2(r[k])).join(' | ')} |`
      );
    }
  }
  lines.push('');
  lines.push('## A vantagem resiste a outras sementes?');
  lines.push(robustness ? robustness.text : '_O teste em 20 sementes não foi rodado. Use o botão "Testar em 20 sementes" no relatório._');
  lines.push('');
  lines.push('## Estatísticas Comparativas (Final, Média Histórica, Pico e Mínimo)');
  lines.push('| Indicador | Final A | Final B | Δ Final | Média A | Média B | Pico A | Pico B |');
  lines.push('|---|---:|---:|---:|---:|---:|---:|---:|');
  for (const r of report.metricComparisons) {
    lines.push(
      `| ${r.label} | ${r.finalA} | ${r.finalB} | ${r.deltaText} | ${r.meanA} | ${r.meanB} | ${r.peakA} | ${r.peakB} |`
    );
  }
  lines.push('');
  lines.push('## Governança & Eventos');
  lines.push(
    `- **Cenário A:** ${sideA.electionsCount} ${pluralPt(sideA.electionsCount, 'eleição', 'eleições')} · ${sideA.regimeChangesCount} ${pluralPt(sideA.regimeChangesCount, 'mudança de regime', 'mudanças de regime')} · ${sideA.globalEventsCount} eventos globais · Polarização final ${sideA.polarizationPct}%`
  );
  lines.push(
    `- **Cenário B:** ${sideB.electionsCount} ${pluralPt(sideB.electionsCount, 'eleição', 'eleições')} · ${sideB.regimeChangesCount} ${pluralPt(sideB.regimeChangesCount, 'mudança de regime', 'mudanças de regime')} · ${sideB.globalEventsCount} eventos globais · Polarização final ${sideB.polarizationPct}%`
  );
  return lines.join('\n');
}

const PILLAR_KEYS = Object.keys(SCORE_PILLAR_META) as ScorePillarKey[];
const PILLAR_LABELS = PILLAR_KEYS.map((k) => SCORE_PILLAR_META[k].labelPt);

function signed2(v: number): string {
  const r = Math.round(v * 100) / 100;
  if (r === 0) return formatNum(0, 2);
  return `${r > 0 ? '+' : '−'}${formatNum(Math.abs(r), 2)}`;
}

/** R13: anos de marco da série comparativa (início, quartos, separação e fim). */
export function divergenceMarks(report: ComparatorFullReport): ComparatorYearRow[] {
  const rows = report.yearSeries;
  if (rows.length === 0) return [];
  const last = rows.length - 1;
  const idx = new Set([0, Math.round(last * 0.25), Math.round(last * 0.5), Math.round(last * 0.75), last]);
  if (report.divergence) {
    const d = rows.findIndex((r) => r.year === report.divergence!.year);
    if (d >= 0) idx.add(d);
  }
  return [...idx].sort((a, b) => a - b).map((i) => rows[i]!);
}

/** R14: as tabelas do relatório comparativo, para CSV. A série anual vai inteira. */
export function comparatorReportTables(
  report: ComparatorFullReport,
  robustness: ComparatorRobustness | null = null
): CsvTable[] {
  const tables: CsvTable[] = [
    {
      title: 'Nota do cenário por pilar',
      header: ['Pilar', 'Peso (%)', 'Cenário A', 'Cenário B', 'B − A'],
      rows: report.pillarComparisons.map((p) => [p.labelPt, p.weightPct, formatNum(p.scoreA, 2), formatNum(p.scoreB, 2), signed2(p.delta)]),
    },
    {
      title: 'Estatísticas comparativas',
      header: ['Indicador', 'Final A', 'Final B', 'Diferença final', 'Média A', 'Média B', 'Pico A', 'Pico B', 'Mínimo A', 'Mínimo B'],
      rows: report.metricComparisons.map((r) => [r.label, r.finalA, r.finalB, r.deltaText, r.meanA, r.meanB, r.peakA, r.peakB, r.minA, r.minB]),
    },
    {
      title: 'Série anual: Nota do ano e diferença por pilar (B − A)',
      header: ['Ano', 'Nota do ano A', 'Nota do ano B', 'B − A', ...PILLAR_LABELS],
      rows: report.yearSeries.map((r) => [
        r.year,
        formatNum(r.scoreA, 2),
        formatNum(r.scoreB, 2),
        formatNum(r.gap, 2),
        ...PILLAR_KEYS.map((k) => formatNum(r[k], 2)),
      ]),
    },
  ];
  if (robustness) {
    tables.push({
      title: `Teste em ${robustness.seeds} sementes`,
      header: ['Sementes', 'Anos', 'A vence', 'B vence', 'Empates', 'Mediana A − B', 'Veredito'],
      rows: [[robustness.seeds, robustness.years, robustness.aWins, robustness.bWins, robustness.ties, formatNum(robustness.medianDiff, 2), robustness.verdict]],
    });
  }
  return tables;
}

export function comparatorReportCsv(report: ComparatorFullReport, robustness: ComparatorRobustness | null = null): string {
  return tablesToCsv(comparatorReportTables(report, robustness));
}

export interface MonteCarloDistRow {
  label: string;
  min: string;
  p10: string;
  p50: string;
  mean: string;
  p90: string;
  max: string;
  stdDev: string;
}

export interface MonteCarloPillarRow {
  key: ScorePillarKey;
  labelPt: string;
  weightPct: number;
  mean: number;
  p10: number;
  p90: number;
}

export interface MonteCarloFullReport {
  scenarioNamePt: string;
  environmentNamePt: string;
  governmentPt: string;
  economyPt: string;
  religiousPolicyPt: string;
  runs: number;
  years: number;
  baseSeed: number;
  overallScore: MonteCarloMetricSummary;
  gradeLabelPt: string;
  survivalPct: number;
  regimeStabilityPct: number;
  avgRegimeChanges: number;
  avgElections: number;
  avgGlobalEvents: number;
  finalRegimes: MonteCarloRegimeCount[];
  pillars: MonteCarloPillarRow[];
  distributionRows: MonteCarloDistRow[];
  milestones: Array<{
    year: number;
    popMedian: number;
    gdpMedian: string;
    giniMedian: string;
    hapMedian: string;
    scoreMedian: string;
    scoreBand: string;
  }>;
  /** R12: o que separa as boas das más sementes. Nulo quando as sementes não foram guardadas. */
  insights: MonteCarloInsights | null;
  /** R14: cinco linhas no topo do relatório. */
  summary: string[];
}

function makeDistRow(
  label: string,
  s: MonteCarloMetricSummary,
  fmt: (v: number) => string,
  stdDecimals = 2,
  fmtStd?: (v: number) => string
): MonteCarloDistRow {
  return {
    label,
    min: fmt(s.min),
    p10: fmt(s.p10),
    p50: fmt(s.p50),
    mean: fmt(s.mean),
    p90: fmt(s.p90),
    max: fmt(s.max),
    stdDev: fmtStd ? fmtStd(s.stdDev) : formatNum(s.stdDev, stdDecimals),
  };
}

export function buildMonteCarloReport(
  result: MonteCarloResult,
  scenario: ScenarioConfig,
  insights: MonteCarloInsights | null = null
): MonteCarloFullReport {
  const sum = result.summary;
  const fs = sum.finalStats;

  const pillars: MonteCarloPillarRow[] = (
    Object.keys(SCORE_PILLAR_META) as ScorePillarKey[]
  ).map((key) => {
    const p = sum.pillars[key];
    return {
      key,
      labelPt: p.labelPt,
      weightPct: Math.round(p.weight * 100),
      mean: p.mean,
      p10: p.p10,
      p90: p.p90,
    };
  });

  const distributionRows: MonteCarloDistRow[] = [
    makeDistRow('Nota do cenário (0–10)', fs.overallScore, (v) => formatNum(v, 2), 2),
    makeDistRow('População (hab)', fs.population, (v) => `${Math.round(v)}`, 1),
    makeDistRow('PIB per capita', fs.gdpPerCapita, (v) => formatUsdText(v), 0, (v) => formatUsdText(v)),
    makeDistRow('Gini de Renda', fs.incomeGini, (v) => formatNum(v, 3), 3),
    makeDistRow('Gini Patrimonial', fs.wealthGini, (v) => formatNum(v, 3), 3),
    makeDistRow('Felicidade Média', fs.avgHappiness, (v) => `${formatNum(v, 1)} pts`, 1),
    makeDistRow('Saúde Média', fs.avgHealth, (v) => `${formatNum(v, 1)} pts`, 1),
    makeDistRow('Expectativa de Vida (e0)', fs.lifeExpectancy, (v) => `${formatNum(v, 1)}a`, 1),
    makeDistRow('Fertilidade (TFR)', fs.totalFertilityRate, (v) => formatNum(v, 2), 2),
    makeDistRow('Legitimidade (%)', fs.legitimacy, (v) => `${formatNum(v, 1)}%`, 1),
    makeDistRow('Saúde Ambiental (%)', fs.environmentHealth, (v) => `${formatNum(v, 1)}%`, 1),
    makeDistRow('Polarização (%)', fs.polarization, (v) => `${formatNum(v, 1)}%`, 1),
  ];

  const candidateYears = Array.from(
    new Set([
      0,
      Math.round(result.years * 0.25),
      Math.round(result.years * 0.5),
      Math.round(result.years * 0.75),
      result.years,
    ])
  ).sort((a, b) => a - b);

  const milestones = candidateYears
    .filter((y) => y < result.series.population.length)
    .map((y) => {
      const pop = result.series.population[y]!;
      const gdp = result.series.gdpPerCapita[y]!;
      const gini = result.series.incomeGini[y]!;
      const hap = result.series.avgHappiness[y]!;
      const sc = result.series.overallScore[y]!;
      return {
        year: y,
        popMedian: Math.round(pop.p50),
        gdpMedian: formatUsdText(gdp.p50),
        giniMedian: formatNum(gini.p50, 3),
        hapMedian: `${formatNum(hap.p50, 1)} pts`,
        scoreMedian: formatNum(sc.p50, 2),
        scoreBand: `${formatNum(sc.p10, 2)}–${formatNum(sc.p90, 2)}`,
      };
    });

  const report: MonteCarloFullReport = {
    scenarioNamePt: result.scenarioNamePt || scenario.namePt,
    environmentNamePt:
      result.environmentNamePt || CITY_ENVIRONMENTS[scenario.environmentId ?? 'balanced'].namePt,
    governmentPt: scenario.government.namePt,
    economyPt: scenario.economy.namePt,
    religiousPolicyPt: scenario.religiousPolicy.namePt,
    runs: result.runs,
    years: result.years,
    baseSeed: result.seeds[0] ?? scenario.seed,
    overallScore: sum.overallScore,
    gradeLabelPt: sum.gradeLabelPt,
    survivalPct: Number((sum.survivalRate * 100).toFixed(1)),
    regimeStabilityPct: Number((sum.regimeStabilityRate * 100).toFixed(1)),
    avgRegimeChanges: sum.avgRegimeChanges,
    avgElections: sum.avgElections,
    avgGlobalEvents: sum.avgGlobalEvents,
    finalRegimes: sum.finalRegimes ?? [],
    pillars,
    distributionRows,
    milestones,
    insights,
    summary: [],
  };
  report.summary = monteCarloSummaryLines(report);
  return report;
}

/** R14: cinco linhas que resumem o relatório Monte Carlo. */
export function monteCarloSummaryLines(report: MonteCarloFullReport): string[] {
  const sc = report.overallScore;
  const ins = report.insights;
  const lines: string[] = [];
  lines.push(
    `Nota mediana ${formatNum(sc.p50, 2)} em ${report.runs} sementes de ${report.years} anos, com faixa de ${formatNum(sc.p10, 2)} a ${formatNum(sc.p90, 2)}.`
  );
  lines.push(
    ins && ins.extinctSeeds > 0
      ? ins.extinctionText.split('. ')[0]!.replace(/\.$/, '') + '.'
      : `${formatNum(report.survivalPct, 0)}% das sementes chegam vivas ao Ano ${report.years}.`
  );
  const topRegime = report.finalRegimes[0];
  lines.push(
    `${formatNum(report.regimeStabilityPct, 0)}% das sementes não trocam de regime` +
      (topRegime ? `; o regime final mais comum é ${topRegime.namePt} (${topRegime.count} de ${report.runs}).` : '.')
  );
  if (ins && ins.factors.length > 0) lines.push(`O que mais separa as sementes: ${ins.factors[0]!.text.charAt(0).toLowerCase()}${ins.factors[0]!.text.slice(1)}`);
  else if (ins) lines.push(ins.tercileText);
  else lines.push(`O desvio padrão da nota entre sementes é ${formatNum(sc.stdDev, 2)}.`);
  const sorted = [...report.pillars].sort((a, b) => b.mean - a.mean);
  const best = sorted[0];
  const worst = sorted[sorted.length - 1];
  if (best && worst)
    lines.push(`Pilar mais forte: ${best.labelPt} (${formatNum(best.mean, 2)}); mais fraco: ${worst.labelPt} (${formatNum(worst.mean, 2)}).`);
  return lines;
}

export function generateTemplateMonteCarloSummary(report: MonteCarloFullReport): string {
  const sc = report.overallScore;
  const sortedPillars = [...report.pillars].sort((a, b) => b.mean - a.mean);
  const strongest = sortedPillars[0];
  const weakest = sortedPillars[sortedPillars.length - 1];
  const findRow = (lbl: string) => report.distributionRows.find((r) => r.label === lbl);
  const popRow = findRow('População (hab)');
  const gdpRow = findRow('PIB per capita');
  const giniRow = findRow('Gini de Renda');

  const s1 = `Nas ${report.runs} simulações independentes de Monte Carlo ao longo de ${report.years} anos para "${report.scenarioNamePt}" (${report.environmentNamePt}), a nota do cenário alcançou média de ${formatNum(sc.mean, 2)}/10 (${report.gradeLabelPt}), mediana de ${formatNum(sc.p50, 2)} e faixa p10–p90 entre ${formatNum(sc.p10, 2)} e ${formatNum(sc.p90, 2)} (desvio padrão de ${formatNum(sc.stdDev, 2)}).`;
  const s2 = `A taxa de sobrevivência civilizatória até o Ano ${report.years} foi de ${formatNum(report.survivalPct, 1)}%, enquanto ${formatNum(report.regimeStabilityPct, 1)}% das execuções atravessaram todo o horizonte sem rupturas institucionais (média de ${formatNum(report.avgRegimeChanges, 2)} ${pluralPt(report.avgRegimeChanges, 'mudança de regime', 'mudanças de regime')} e ${formatNum(report.avgGlobalEvents, 1)} eventos globais por semente).`;
  const sRegimes =
    report.finalRegimes.length > 1
      ? `Ao final do Ano ${report.years}, os regimes finais distribuíram-se em: ${report.finalRegimes.map((r) => `${r.namePt} (${r.count}/${report.runs}, ${formatNum(r.sharePct, 1)}%)`).join(', ')}.`
      : report.finalRegimes.length === 1
        ? `Ao final do Ano ${report.years}, todas as ${report.runs} sementes encerraram sob ${report.finalRegimes[0]!.namePt}.`
        : '';
  const s3 =
    strongest && weakest
      ? `Nos 6 pilares avaliados, o melhor desempenho médio veio de "${strongest.labelPt}" (${formatNum(strongest.mean, 2)}/10), enquanto o principal gargalo ficou em "${weakest.labelPt}" (${formatNum(weakest.mean, 2)}/10).`
      : '';
  const s4 =
    popRow && gdpRow && giniRow
      ? `No Ano ${report.years}, a mediana populacional atingiu ${popRow.p50} habitantes (p10–p90: ${popRow.p10} a ${popRow.p90}), o PIB per capita teve mediana de ${gdpRow.p50} (faixa ${gdpRow.p10} a ${gdpRow.p90}; DP ${gdpRow.stdDev}) e o Gini de renda concentrou-se em ${giniRow.p50} (DP ${giniRow.stdDev}).`
      : '';

  return [s1, s2, sRegimes, s3, s4].filter(Boolean).join(' ');
}

export function formatMonteCarloReportAsMarkdown(
  report: MonteCarloFullReport,
  narrativeText: string
): string {
  const lines: string[] = [];
  lines.push(`# Relatório Estatístico Monte Carlo — ${report.scenarioNamePt}`);
  lines.push(
    `- **Amostra:** ${report.runs} sementes independentes (semente base ${report.baseSeed}) · **Horizonte:** ${report.years} anos · **Ambiente:** ${report.environmentNamePt}`
  );
  lines.push(
    `- **Configuração Base:** ${report.governmentPt} · ${report.economyPt} · ${report.religiousPolicyPt}`
  );
  lines.push(
    `- **Nota do cenário (0–10):** Média **${formatNum(report.overallScore.mean, 2)}** (${report.gradeLabelPt}) · Mediana ${formatNum(report.overallScore.p50, 2)} · p10–p90 [${formatNum(report.overallScore.p10, 2)} – ${formatNum(report.overallScore.p90, 2)}] · DP ${formatNum(report.overallScore.stdDev, 2)}`
  );
  lines.push(
    `- **Robustez:** Sobrevivência ${formatNum(report.survivalPct, 1)}% · Estabilidade de Regime ${formatNum(report.regimeStabilityPct, 1)}% · Média de ${formatNum(report.avgGlobalEvents, 1)} eventos globais`
  );
  lines.push(`> ${TOY_MODEL_NOTE_PT}`);
  lines.push('');
  if (report.summary.length > 0) {
    lines.push('## Resumo');
    for (const l of report.summary) lines.push(`- ${l}`);
    lines.push('');
  }
  lines.push('## Síntese Estatística');
  lines.push(narrativeText);
  lines.push('');
  lines.push('## Nota do cenário por pilar (Média e Faixa p10–p90)');
  lines.push('| Pilar | Peso | Média | p10 | p90 |');
  lines.push('|---|---:|---:|---:|---:|');
  for (const p of report.pillars) {
    lines.push(
      `| ${p.labelPt} | ${p.weightPct}% | ${formatNum(p.mean, 2)} | ${formatNum(p.p10, 2)} | ${formatNum(p.p90, 2)} |`
    );
  }
  lines.push('');
  lines.push(`## Distribuição no Ano ${report.years}`);
  lines.push(
    `_Nota: **Nota do cenário (0–10)** considera o estado final, a trajetória média e penalidades por rupturas de regime (\`computeScenarioScore\`); os Marcos Temporais abaixo reportam a **Nota do ano (p50)** (\`computeSnapshotScore\`)._`
  );
  lines.push('| Indicador | Mín | p10 | p50 (Mediana) | Média | p90 | Máx | DP |');
  lines.push('|---|---:|---:|---:|---:|---:|---:|---:|');
  for (const r of report.distributionRows) {
    lines.push(
      `| ${r.label} | ${r.min} | ${r.p10} | ${r.p50} | ${r.mean} | ${r.p90} | ${r.max} | ${r.stdDev} |`
    );
  }
  lines.push('');
  if (report.finalRegimes.length > 0) {
    lines.push(`## Distribuição de Regimes Finais (Ano ${report.years})`);
    lines.push('| Regime Final | Sementes | Participação |');
    lines.push('|---|---:|---:|');
    for (const reg of report.finalRegimes) {
      lines.push(
        `| ${reg.namePt} | ${reg.count}/${report.runs} | ${formatNum(reg.sharePct, 1)}% |`
      );
    }
    lines.push('');
  }
  const ins = report.insights;
  if (ins) {
    lines.push('## O que separa as boas das más sementes');
    lines.push(ins.tercileText);
    if (ins.factors.length > 0) {
      lines.push('');
      lines.push('| Fator | Sementes | Efeito na nota | Terço de cima | Terço de baixo |');
      lines.push('|---|---:|---:|---:|---:|');
      for (const f of ins.factors) {
        lines.push(
          `| ${f.label} | ${f.seedsWith}/${ins.n} | ${f.effect > 0 ? '+' : '−'}${formatNum(Math.abs(f.effect), 2)} | ${f.inTop} | ${f.inBottom} |`
        );
      }
      lines.push('');
      lines.push('_Correlação entre sementes, não causa: o efeito é a nota média com o fator menos a nota média sem ele._');
    }
    lines.push('');
    lines.push('## Rupturas e extinção');
    lines.push(`- ${ins.ruptureText}`);
    lines.push(`- ${ins.extinctionText}`);
    lines.push('');
    if (ins.regimes.length > 0) {
      lines.push('## Regime final e pilares (média das sementes)');
      const keys = report.pillars.map((p) => p.key);
      lines.push(`| Regime final | Sementes | Nota | ${report.pillars.map((p) => p.labelPt).join(' | ')} |`);
      lines.push(`|---|---:|---:|${keys.map(() => '---:').join('|')}|`);
      for (const r of ins.regimes) {
        lines.push(
          `| ${r.namePt} | ${r.count} | ${formatNum(r.meanOverall, 2)} | ${keys.map((k) => formatNum(r.pillars[k], 2)).join(' | ')} |`
        );
      }
      lines.push('');
    }
  }
  if (report.milestones.length > 0) {
    lines.push('## Marcos Temporais — Nota do ano (Mediana p50)');
    lines.push('| Ano | Pop. (p50) | PIB/cap (p50) | Gini (p50) | Felic. (p50) | Nota do ano (p50) | Faixa Anual p10–p90 |');
    lines.push('|---:|---:|---:|---:|---:|---:|---:|');
    for (const m of report.milestones) {
      lines.push(
        `| ${m.year} | ${m.popMedian} | ${m.gdpMedian} | ${m.giniMedian} | ${m.hapMedian} | ${m.scoreMedian} | ${m.scoreBand} |`
      );
    }
  }
  return lines.join('\n');
}

/** R14: as tabelas do relatório Monte Carlo, para CSV. */
export function monteCarloReportTables(report: MonteCarloFullReport): CsvTable[] {
  const ins = report.insights;
  const tables: CsvTable[] = [
    {
      title: 'Nota do cenário por pilar',
      header: ['Pilar', 'Peso (%)', 'Média', 'p10', 'p90'],
      rows: report.pillars.map((p) => [p.labelPt, p.weightPct, formatNum(p.mean, 2), formatNum(p.p10, 2), formatNum(p.p90, 2)]),
    },
    {
      title: `Distribuição no Ano ${report.years}`,
      header: ['Indicador', 'Mín', 'p10', 'p50', 'Média', 'p90', 'Máx', 'DP'],
      rows: report.distributionRows.map((r) => [r.label, r.min, r.p10, r.p50, r.mean, r.p90, r.max, r.stdDev]),
    },
    {
      title: `Regimes finais (Ano ${report.years})`,
      header: ['Regime final', 'Sementes', 'Participação (%)'],
      rows: report.finalRegimes.map((r) => [r.namePt, r.count, formatNum(r.sharePct, 1)]),
    },
    {
      title: 'Marcos temporais',
      header: ['Ano', 'População (p50)', 'PIB por pessoa (p50)', 'Gini (p50)', 'Felicidade (p50)', 'Nota do ano (p50)', 'Faixa p10–p90'],
      rows: report.milestones.map((m) => [m.year, m.popMedian, m.gdpMedian, m.giniMedian, m.hapMedian, m.scoreMedian, m.scoreBand]),
    },
  ];
  if (ins) {
    tables.push({
      title: 'O que separa as boas das más sementes',
      header: ['Fator', 'Sementes com o fator', 'Efeito na nota', 'Terço de cima', 'Terço de baixo'],
      rows: ins.factors.map((f) => [f.label, f.seedsWith, formatNum(f.effect, 2), f.inTop, f.inBottom]),
    });
    tables.push({
      title: 'Causas de ruptura',
      header: ['Causa', 'Rupturas'],
      rows: ins.ruptureCauses.map((c) => [c.cause, c.count]),
    });
    tables.push({
      title: 'Causas de extinção',
      header: ['Causa', 'Sementes'],
      rows: ins.extinctionCauses.map((c) => [c.cause, c.count]),
    });
    tables.push({
      title: 'Regime final e pilares',
      header: ['Regime final', 'Sementes', 'Nota', ...report.pillars.map((p) => p.labelPt)],
      rows: ins.regimes.map((r) => [
        r.namePt,
        r.count,
        formatNum(r.meanOverall, 2),
        ...report.pillars.map((p) => formatNum(r.pillars[p.key], 2)),
      ]),
    });
  }
  return tables;
}

export function monteCarloReportCsv(report: MonteCarloFullReport): string {
  return tablesToCsv(monteCarloReportTables(report));
}
