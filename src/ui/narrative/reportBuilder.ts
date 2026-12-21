import { getChallengePrivatePrepLabels } from '../../engine/challenges';
import { computeLivingCostIndex } from '../../engine/config';
import { CITY_ENVIRONMENTS } from '../../engine/environments';
import {
  computeScenarioScore,
  computeSmoothedInfantMortalityRate,
  computeSnapshotScore,
  SINGLE_SEED_NOTE_PT,
} from '../../engine/scoring';
import type {
  ActiveChallengeState,
  CityState,
  LineageReport,
  OpinionLeaderSummary,
  PersonStaticMeta,
  PersonYearSnapshot,
  Religion,
  ResidentialDistrictId,
  ScenarioConfig,
  ScenarioScoreResult,
  SimulationEvent,
  ValuesAxes,
  YearMetrics,
} from '../../engine/types';
import { DISTRICT_LABELS, formatNum, formatSigned, formatUsdShort, formatUsdText } from '../utils/format';
import type { SeedScoreSummary } from '../../engine/seedScores';
import {
  humanCost,
  humanCostMarkdown,
  winnersMarkdown,
  type HumanCost,
  type WinnersLosers,
} from './reportPeople';
import { questionFor } from '../copy/presetQuestions';
import { decreeEffectMarkdown, type DecreeEffectReport } from './decreeEffect';
import { reportSummaryLines } from './reportFormat';
import {
  bandCaveats,
  buildVerdict,
  politicsMarkdown,
  politicsSummary,
  risksAhead,
  risksMarkdown,
  sensitivityMarkdown,
  type ControlEffect,
  type PoliticsSummary,
  type RisksAhead,
  verdictConfidence,
  type Verdict,
  scoreWaterfall,
  seedPlacement,
  turningPoints,
  turningPointsMarkdown,
  yearlyScores,
  type TurningPoint,
  type YearScorePoint,
} from './reportInsights';
import { formatDeduction, scoreDecomposition } from '../reading/scoreDecomposition';
import { TOY_MODEL_NOTE_PT } from '../copy/toyModel';

export function pluralPt(count: number, singular: string, plural: string): string {
  return Math.abs(count) === 1 ? singular : plural;
}

export interface ReportMetricRow {
  label: string;
  startValue: string;
  endValue: string;
  deltaText: string;
  deltaTone: 'positive' | 'negative' | 'neutral';
}

export interface ReligionShareRow {
  religion: Religion;
  label: string;
  startPct: number;
  endPct: number;
  startCount: number;
  endCount: number;
}

export interface ValueAxisRow {
  axis: keyof ValuesAxes;
  label: string;
  startVal: number;
  endVal: number;
}

export interface DistrictSummaryRow {
  id: ResidentialDistrictId;
  label: string;
  residents: number;
  households: number;
  capacity: number;
  avgHappiness: number | null;
}

export interface ScenarioFullReport {
  scenarioNamePt: string;
  environmentNamePt: string;
  seed: number;
  startYear: number;
  endYear: number;
  durationYears: number;
  civilizationEnded: boolean;
  endCause?: string | null;
  governmentStartPt: string;
  governmentEndPt: string;
  economyStartPt: string;
  economyEndPt: string;
  religiousPolicyPt: string;
  governmentAlignmentPt: string;
  /** P2-12: plataforma de quem governa (última eleição ou estilo do governante), separada do regime. */
  governingPlatformPt: string | null;
  polarizationPct: number;
  finalRulerLabelPt: string;
  score: ScenarioScoreResult;
  popStart: number;
  popEnd: number;
  popPeak: number;
  popPeakYear: number;
  popMin: number;
  popMinYear: number;
  totalBirths: number;
  totalDeaths: number;
  totalInfantDeaths: number;
  electionsCount: number;
  regimeChangesCount: number;
  decreesCount: number;
  globalEventsCount: number;
  demographyRows: ReportMetricRow[];
  economyRows: ReportMetricRow[];
  societyRows: ReportMetricRow[];
  incomeBracketsEnd: Array<{ label: string; count: number; pct: number }>;
  religions: ReligionShareRow[];
  values: ValueAxisRow[];
  districts: DistrictSummaryRow[];
  survivingLineagesCount: number | null;
  extinctLineagesCount: number | null;
  topLineages: Array<{
    founderName: string;
    country: string;
    descendants: number;
    wealth: number;
  }>;
  opinionLeaders: OpinionLeaderSummary[];
  challengesSummary: ActiveChallengeState[];
  trajectoryCheckpoints: Array<{
    year: number;
    pop: number;
    gdpPerCapita: string;
    gini: string;
    happiness: string;
    envHealth: string;
    annualScore: string;
  }>;
  timelineMilestones: Array<{ year: number; categoryPt: string; descriptionPt: string }>;
  /** Nota do ano e pilares em cada ano (R4, R10). */
  yearScores: YearScorePoint[];
  /** R1: resposta à pergunta do cenário e três evidências (a confiança depende da faixa). */
  verdict: Verdict | null;
  /** R7: alternância, margem, duração dos governos, polarização e decretos. */
  politics: PoliticsSummary | null;
  /** R8: tendência do ambiente e do solo, fecundidade e dependência. */
  risks: RisksAhead | null;
  /** R6: mortes por causa, mortes prematuras e anos de vida perdidos. */
  humanCost: HumanCost | null;
  /** R4: maiores subidas e quedas da nota do ano. */
  turningPoints: { rises: TurningPoint[]; falls: TurningPoint[] };
}

function computeAdaptiveReportInfantMortalityRate(metrics: YearMetrics[]): number {
  if (metrics.length === 0) return 0;
  const lastIdx = metrics.length - 1;
  if (metrics.length < 5) return metrics[lastIdx]!.infantMortalityRate;

  const countBirthsInWindow = (windowYears: number) => {
    const start = Math.max(1, metrics.length - windowYears);
    let b = 0;
    let d = 0;
    for (let i = start; i <= lastIdx; i++) {
      b += metrics[i]!.births;
      d += metrics[i]!.infantDeaths;
    }
    return { births: b, deaths: d };
  };

  const w10 = countBirthsInWindow(10);
  if (w10.births >= 80) {
    return computeSmoothedInfantMortalityRate(metrics, lastIdx, 10);
  }
  const w25 = countBirthsInWindow(25);
  if (w25.births >= 40 || metrics.length <= 25) {
    return computeSmoothedInfantMortalityRate(metrics, lastIdx, 25);
  }
  const wFull = countBirthsInWindow(metrics.length);
  return wFull.births > 0
    ? Number(((wFull.deaths / wFull.births) * 1000).toFixed(2))
    : metrics[lastIdx]!.infantMortalityRate;
}

const RELIGION_LABELS: Record<Religion, string> = {
  cristianismo: 'Cristianismo',
  islamismo: 'Islamismo',
  'hinduísmo': 'Hinduísmo',
  budismo: 'Budismo',
  'sem religião': 'Sem religião',
  outras: 'Outras',
};

const AXIS_LABELS: Array<{ key: keyof ValuesAxes; label: string }> = [
  { key: 'authority', label: 'Autoridade (pró-Estado / hierarquia)' },
  { key: 'tradition', label: 'Tradição (conservadorismo moral)' },
  { key: 'collectivism', label: 'Coletivismo (redistribuição / solidariedade)' },
  { key: 'nationalism', label: 'Nacionalismo (identidade local)' },
  { key: 'pragmatism', label: 'Pragmatismo (foco prático)' },
];

function makeRow(
  label: string,
  startNum: number,
  endNum: number,
  formatter: (v: number) => string,
  opts: { higherIsBetter?: 'positive' | 'negative' | 'neutral'; decimalsForDelta?: number; suffix?: string } = {}
): ReportMetricRow {
  const diff = endNum - startNum;
  const eps = 0.005;
  const suffix = opts.suffix ?? '';
  const dec = opts.decimalsForDelta ?? 1;
  let deltaText = '0';
  if (Math.abs(diff) >= eps) {
    const sign = diff > 0 ? '+' : '−';
    deltaText = `${sign}${formatNum(Math.abs(diff), dec)}${suffix}`;
  }

  let deltaTone: ReportMetricRow['deltaTone'] = 'neutral';
  if (Math.abs(diff) >= eps && opts.higherIsBetter && opts.higherIsBetter !== 'neutral') {
    if (opts.higherIsBetter === 'positive') {
      deltaTone = diff > 0 ? 'positive' : 'negative';
    } else {
      deltaTone = diff < 0 ? 'positive' : 'negative';
    }
  }

  return {
    label,
    startValue: formatter(startNum),
    endValue: formatter(endNum),
    deltaText,
    deltaTone,
  };
}

function makeUsdRow(
  label: string,
  startNum: number,
  endNum: number,
  higherIsBetter: 'positive' | 'negative' | 'neutral' = 'positive'
): ReportMetricRow {
  const diff = Math.round(endNum) - Math.round(startNum);
  const sign = diff > 0 ? '+' : diff < 0 ? '−' : '';
  const deltaText = diff === 0 ? 'US$ 0' : `${sign}US$ ${formatUsdShort(Math.abs(diff))}`;
  let deltaTone: ReportMetricRow['deltaTone'] = 'neutral';
  if (diff !== 0 && higherIsBetter !== 'neutral') {
    deltaTone =
      (higherIsBetter === 'positive' && diff > 0) || (higherIsBetter === 'negative' && diff < 0)
        ? 'positive'
        : 'negative';
  }

  return {
    label,
    startValue: formatUsdText(startNum),
    endValue: formatUsdText(endNum),
    deltaText,
    deltaTone,
  };
}

/**
 * P2-12: a plataforma de quem governa no fim. Vem do mandato da última eleição; sem eleição, do estilo
 * e da posição do governante. O regime (as regras do jogo) aparece à parte.
 */
export function governingPlatform(events: SimulationEvent[], last: YearMetrics): string | null {
  let lastElection: SimulationEvent | undefined;
  for (const e of events) {
    if (e.type === 'election' && e.year <= last.year) lastElection = e;
  }
  const ruler = last.activeRuler;
  const mandate = lastElection?.metadata?.mandate;
  if (typeof mandate === 'string' && (!ruler || ruler.tookOfficeYear <= lastElection!.year)) {
    return mandate.charAt(0).toUpperCase() + mandate.slice(1);
  }
  if (ruler) return `${ruler.styleLabelPt} (${ruler.alignmentLabelPt})`;
  return null;
}

/** Linhagens listadas no relatório, no máximo. */
export const TOP_LINEAGES = 3;

/**
 * P2-13: as linhagens com mais descendentes vivos, sem repetir números empatados. Em população fechada,
 * fundadores diferentes chegam aos mesmos descendentes; os empatados viram uma linha só, com os nomes juntos.
 */
export function distinctTopLineages(
  lineageReport: LineageReport,
  limit = TOP_LINEAGES
): ScenarioFullReport['topLineages'] {
  const groups = new Map<
    string,
    { names: string[]; countries: Set<string>; descendants: number; wealth: number }
  >();
  const sorted = [...lineageReport.entries]
    .filter((e) => e.livingDescendantsCount > 0)
    .sort((a, b) => b.livingDescendantsCount - a.livingDescendantsCount || b.totalLivingWealth - a.totalLivingWealth);
  for (const e of sorted) {
    const key = `${e.livingDescendantsCount}|${Math.round(e.totalLivingWealth)}`;
    const existing = groups.get(key);
    if (existing) {
      existing.names.push(e.founderName);
      existing.countries.add(e.founderCountry);
      continue;
    }
    if (groups.size >= limit) continue;
    groups.set(key, {
      names: [e.founderName],
      countries: new Set([e.founderCountry]),
      descendants: e.livingDescendantsCount,
      wealth: e.totalLivingWealth,
    });
  }
  const joinNames = (names: string[]) =>
    names.length === 1
      ? names[0]!
      : names.length <= 3
        ? `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`
        : `${names.slice(0, 2).join(', ')} e mais ${names.length - 2}`;
  return [...groups.values()].map((g) => ({
    founderName: joinNames(g.names),
    country: [...g.countries].slice(0, 3).join(', '),
    descendants: g.descendants,
    wealth: g.wealth,
  }));
}

export function buildScenarioFullReport(params: {
  scenario: ScenarioConfig;
  activeGovernmentNamePt: string;
  activeEconomyNamePt: string;
  metrics: YearMetrics[];
  events: SimulationEvent[];
  civilizationEnded: boolean;
  endCause?: string | null;
  lineageReport: LineageReport | null;
  decreesAppliedCount: number;
  city?: CityState | null;
  currentSnapshots?: PersonYearSnapshot[];
  personsMetaMap?: Map<number, PersonStaticMeta>;
}): ScenarioFullReport | null {
  const {
    scenario,
    activeGovernmentNamePt,
    activeEconomyNamePt,
    metrics,
    events,
    civilizationEnded,
    endCause = null,
    lineageReport,
    decreesAppliedCount,
    city,
  } = params;

  if (metrics.length === 0) return null;
  const first = metrics[0]!;
  const last = metrics[metrics.length - 1]!;

  let popPeak = first.population;
  let popPeakYear = first.year;
  let popMin = first.population;
  let popMinYear = first.year;
  let totalBirths = 0;
  let totalDeaths = 0;
  let totalInfantDeaths = 0;

  for (const m of metrics) {
    if (m.population > popPeak) {
      popPeak = m.population;
      popPeakYear = m.year;
    }
    if (m.population < popMin) {
      popMin = m.population;
      popMinYear = m.year;
    }
    if (m.year > 0) {
      totalBirths += m.births;
      totalDeaths += m.deaths;
      totalInfantDeaths += m.infantDeaths;
    }
  }

  const electionsCount = events.filter((e) => e.type === 'election' && e.year <= last.year).length;
  const regimeChangesCount = events.filter(
    (e) => e.type === 'regime_change' && e.year <= last.year
  ).length;
  const globalEventsCount = events.filter(
    (e) => e.type === 'global_event' && e.year <= last.year
  ).length;

  const demographyRows: ReportMetricRow[] = [
    makeRow('População total', first.population, last.population, (v) => `${Math.round(v)} hab`, {
      decimalsForDelta: 0,
      suffix: ' hab',
      higherIsBetter: 'neutral',
    }),
    makeRow('Domicílios', first.householdsCount, last.householdsCount, (v) => `${Math.round(v)}`, {
      decimalsForDelta: 0,
      higherIsBetter: 'neutral',
    }),
    makeRow(
      'Expectativa de vida (e0)',
      first.lifeExpectancy,
      last.lifeExpectancy,
      (v) => `${formatNum(v, 1)} anos`,
      { decimalsForDelta: 1, suffix: 'a', higherIsBetter: 'positive' }
    ),
    makeRow(
      'Idade média ao morrer (10a)',
      first.meanAgeAtDeath ?? first.lifeExpectancy,
      last.meanAgeAtDeath ?? last.lifeExpectancy,
      (v) => `${formatNum(v, 1)} anos`,
      { decimalsForDelta: 1, suffix: 'a', higherIsBetter: 'positive' }
    ),
    makeRow(
      'Fertilidade total (TFR)',
      first.totalFertilityRate,
      last.totalFertilityRate,
      (v) => `${formatNum(v, 2)}`,
      { decimalsForDelta: 2, higherIsBetter: 'neutral' }
    ),
    makeRow(
      'Mortalidade infantil',
      first.infantMortalityRate,
      computeAdaptiveReportInfantMortalityRate(metrics),
      (v) => `${formatNum(v, 1)}‰`,
      { decimalsForDelta: 1, suffix: '‰', higherIsBetter: 'negative' }
    ),
  ];

  const economyRows: ReportMetricRow[] = [
    makeUsdRow('PIB total anual', first.gdp, last.gdp, 'positive'),
    makeUsdRow('PIB per capita', first.gdpPerCapita, last.gdpPerCapita, 'positive'),
    makeRow('Índice de Gini (Renda)', first.incomeGini, last.incomeGini, (v) => formatNum(v, 2), {
      decimalsForDelta: 2,
      higherIsBetter: 'negative',
    }),
    makeRow(
      'Índice de Gini (Patrimônio)',
      first.wealthGini,
      last.wealthGini,
      (v) => formatNum(v, 2),
      { decimalsForDelta: 2, higherIsBetter: 'negative' }
    ),
    makeRow(
      'Desemprego',
      first.unemploymentRate * 100,
      last.unemploymentRate * 100,
      (v) => `${formatNum(v, 1)}%`,
      { decimalsForDelta: 1, suffix: ' pp', higherIsBetter: 'negative' }
    ),
    makeRow(
      'Setor informal',
      first.informalShare * 100,
      last.informalShare * 100,
      (v) => `${formatNum(v, 1)}%`,
      { decimalsForDelta: 1, suffix: ' pp', higherIsBetter: 'neutral' }
    ),
    makeRow('Índice de escassez', first.priceIndex, last.priceIndex, (v) => formatNum(v, 2), {
      decimalsForDelta: 2,
      higherIsBetter: 'neutral',
    }),
    makeRow('Tecnologia', first.technology, last.technology, (v) => `${formatNum(v, 2)}×`, {
      decimalsForDelta: 2,
      suffix: '×',
      higherIsBetter: 'positive',
    }),
    makeRow(
      'Saúde ambiental',
      first.environmentHealth,
      last.environmentHealth,
      (v) => `${formatNum(v, 1)}%`,
      { decimalsForDelta: 1, suffix: ' pp', higherIsBetter: 'positive' }
    ),
    makeRow(
      'Fertilidade do solo',
      first.soilFertility * 100,
      last.soilFertility * 100,
      (v) => `${formatNum(v, 1)}%`,
      { decimalsForDelta: 1, suffix: ' pp', higherIsBetter: 'positive' }
    ),
  ];

  const societyRows: ReportMetricRow[] = [
    makeRow('Felicidade média', first.avgHappiness, last.avgHappiness, (v) => `${formatNum(v, 1)} pts`, {
      decimalsForDelta: 1,
      suffix: ' pts',
      higherIsBetter: 'positive',
    }),
    makeRow('Saúde média', first.avgHealth, last.avgHealth, (v) => `${formatNum(v, 1)} pts`, {
      decimalsForDelta: 1,
      suffix: ' pts',
      higherIsBetter: 'positive',
    }),
    makeRow(
      'Escolaridade média (0–5)',
      first.avgEducation,
      last.avgEducation,
      (v) => formatNum(v, 2),
      { decimalsForDelta: 2, higherIsBetter: 'positive' }
    ),
    makeRow('Estresse médio', first.avgStress, last.avgStress, (v) => `${formatNum(v, 1)} pts`, {
      decimalsForDelta: 1,
      suffix: ' pts',
      higherIsBetter: 'negative',
    }),
    makeRow(
      'Fome média',
      first.avgHunger * 100,
      last.avgHunger * 100,
      (v) => `${formatNum(v, 1)}%`,
      { decimalsForDelta: 1, suffix: ' pp', higherIsBetter: 'negative' }
    ),
    makeRow('Sem-teto', first.homelessCount, last.homelessCount, (v) => `${Math.round(v)}`, {
      decimalsForDelta: 0,
      higherIsBetter: 'negative',
    }),
    makeRow(
      'Legitimidade política',
      first.legitimacy * 100,
      last.legitimacy * 100,
      (v) => `${formatNum(v, 1)}%`,
      { decimalsForDelta: 1, suffix: ' pp', higherIsBetter: 'positive' }
    ),
    makeRow(
      'Religiosidade média',
      first.meanReligiosity * 100,
      last.meanReligiosity * 100,
      (v) => `${formatNum(v, 1)}%`,
      { decimalsForDelta: 1, suffix: ' pp', higherIsBetter: 'neutral' }
    ),
  ];

  const bracketTotal = Math.max(
    1,
    last.povertyCounts.extreme +
      last.povertyCounts.moderate +
      last.povertyCounts.middle +
      last.povertyCounts.high
  );
  const endCostIdx = computeLivingCostIndex(last.technology, last.priceIndex, last.economyId);
  const extMax = formatUsdText(785 * endCostIdx);
  const modMax = formatUsdText(2500 * endCostIdx);
  const midMax = formatUsdText(25000 * endCostIdx);
  const incomeBracketsEnd = [
    {
      label: `Pobreza extrema (< máx. ${extMax} / 25% mediana ou privação)`,
      count: last.povertyCounts.extreme,
      pct: Number(((last.povertyCounts.extreme / bracketTotal) * 100).toFixed(1)),
    },
    {
      label: `Pobreza moderada (até máx. ${modMax} / 50% mediana)`,
      count: last.povertyCounts.moderate,
      pct: Number(((last.povertyCounts.moderate / bracketTotal) * 100).toFixed(1)),
    },
    {
      label: `Renda média (até máx. ${midMax} / 180% mediana)`,
      count: last.povertyCounts.middle,
      pct: Number(((last.povertyCounts.middle / bracketTotal) * 100).toFixed(1)),
    },
    {
      label: `Renda alta (> limiar de renda média)`,
      count: last.povertyCounts.high,
      pct: Number(((last.povertyCounts.high / bracketTotal) * 100).toFixed(1)),
    },
  ];

  const pop0 = Math.max(1, first.population);
  const popN = Math.max(1, last.population);
  const religions: ReligionShareRow[] = (Object.keys(RELIGION_LABELS) as Religion[])
    .map((rel) => {
      const c0 = first.religionCounts[rel] ?? 0;
      const cN = last.religionCounts[rel] ?? 0;
      return {
        religion: rel,
        label: RELIGION_LABELS[rel],
        startCount: c0,
        endCount: cN,
        startPct: Number(((c0 / pop0) * 100).toFixed(1)),
        endPct: Number(((cN / popN) * 100).toFixed(1)),
      };
    })
    .sort((a, b) => b.endPct - a.endPct);

  const values: ValueAxisRow[] = AXIS_LABELS.map((ax) => ({
    axis: ax.key,
    label: ax.label,
    startVal: Number(first.meanValues[ax.key].toFixed(2)),
    endVal: Number(last.meanValues[ax.key].toFixed(2)),
  }));

  const residentialIds: ResidentialDistrictId[] = [
    'upscale',
    'center',
    'popular',
    'industrial',
    'agricultural',
  ];
  const districts: DistrictSummaryRow[] = residentialIds.map((d) => {
    const dState = city?.districts[d];
    const hap = last.groupHappiness.byDistrict[d];
    return {
      id: d,
      label: DISTRICT_LABELS[d],
      residents: dState?.residentsCount ?? 0,
      households: dState?.householdsCount ?? 0,
      capacity: dState?.housingCapacity ?? 0,
      avgHappiness: hap > 0 ? Number(hap.toFixed(1)) : null,
    };
  });

  const topLineages = lineageReport ? distinctTopLineages(lineageReport) : [];

  const timelineMilestones = events
    .filter(
      (e) =>
        e.year <= last.year &&
        (e.type === 'global_event' ||
          e.type === 'regime_change' ||
          e.type === 'decree' ||
          e.type === 'civilization_end')
    )
    .map((e) => {
      const isSuccession =
        e.type === 'decree' &&
        (e.metadata?.subtype === 'succession' ||
          e.metadata?.fromRulerId !== undefined ||
          e.descriptionPt.startsWith('Sucessão'));
      const isChallengeMilestone =
        e.type === 'global_event' &&
        (e.metadata?.subtype === 'challenge_warning' ||
          e.metadata?.subtype === 'challenge_impact' ||
          e.metadata?.subtype === 'challenge_resolved');
      return {
        year: e.year,
        categoryPt:
          e.type === 'regime_change'
            ? 'Regime'
            : e.type === 'decree'
              ? isSuccession
                ? 'Sucessão'
                : 'Decreto'
              : e.type === 'civilization_end'
                ? 'Colapso'
                : isChallengeMilestone
                  ? 'Desafio'
                  : 'Evento Global',
        descriptionPt: e.descriptionPt,
      };
    });

  const lastIdx = metrics.length - 1;
  const checkpointIndices = Array.from(
    new Set([
      0,
      Math.round(lastIdx * 0.25),
      Math.round(lastIdx * 0.5),
      Math.round(lastIdx * 0.75),
      lastIdx,
    ])
  ).sort((a, b) => a - b);
  const trajectoryCheckpoints = checkpointIndices.map((idx) => {
    const m = metrics[idx]!;
    return {
      year: m.year,
      pop: m.population,
      gdpPerCapita: formatUsdText(m.gdpPerCapita),
      gini: formatNum(m.incomeGini, 2),
      happiness: formatNum(m.avgHappiness, 1),
      envHealth: `${formatNum(m.environmentHealth, 1)}%`,
      annualScore: formatNum(computeSnapshotScore(m, undefined, { reference: metrics[0] }).overall, 2),
    };
  });

  const yearScores = yearlyScores(metrics);
  const score = computeScenarioScore(metrics, events);

  return {
    scenarioNamePt: scenario.namePt,
    environmentNamePt: CITY_ENVIRONMENTS[scenario.environmentId ?? 'balanced'].namePt,
    seed: scenario.seed,
    startYear: first.year,
    endYear: last.year,
    durationYears: scenario.durationYears,
    civilizationEnded,
    endCause,
    governmentStartPt: scenario.government.namePt,
    governmentEndPt: activeGovernmentNamePt,
    economyStartPt: scenario.economy.namePt,
    economyEndPt: activeEconomyNamePt,
    religiousPolicyPt: scenario.religiousPolicy.namePt,
    governmentAlignmentPt: last.politicalSpectrum.governmentAlignmentPt,
    governingPlatformPt: civilizationEnded ? null : governingPlatform(events, last),
    polarizationPct: Math.round(last.politicalSpectrum.polarizationIndex * 100),
    finalRulerLabelPt: civilizationEnded
      ? 'Nenhum (população extinta)'
      : last.activeRuler
        ? `${last.activeRuler.titlePt} ${last.activeRuler.name} (${last.activeRuler.styleLabelPt})`
        : 'Autogestão sem chefe central',
    score,
    popStart: first.population,
    popEnd: last.population,
    popPeak,
    popPeakYear,
    popMin,
    popMinYear,
    totalBirths,
    totalDeaths,
    totalInfantDeaths,
    electionsCount,
    regimeChangesCount,
    decreesCount: decreesAppliedCount,
    globalEventsCount,
    demographyRows,
    economyRows,
    societyRows,
    incomeBracketsEnd,
    religions,
    values,
    districts,
    survivingLineagesCount: lineageReport ? lineageReport.survivingLineagesCount : null,
    extinctLineagesCount: lineageReport ? lineageReport.extinctLineagesCount : null,
    topLineages,
    opinionLeaders: last.opinionLeaders,
    challengesSummary: (last.activeChallenges ?? []).map((c) => ({
      ...c,
      stanceCounts: { ...c.stanceCounts },
    })),
    trajectoryCheckpoints,
    timelineMilestones,
    yearScores,
    verdict: buildVerdict({
      questionPt: questionFor(scenario),
      score,
      metrics,
      regimeChanges: regimeChangesCount,
      extinct: civilizationEnded || last.population <= 0,
    }),
    turningPoints: turningPoints(yearScores, events),
    humanCost: humanCost(metrics, events),
    politics: politicsSummary(metrics, events),
    risks: risksAhead(metrics),
  };
}

/** Dados do relatório que chegam depois, por botão (faixa de sementes, sensibilidade, retratos). */
export interface ReportExtras {
  /** R1, R2: faixa da nota em 20 sementes, quando calculada. */
  band?: { summary: SeedScoreSummary; years: number } | null;
  /** R5: renda por grupo entre o Ano 0 e o ano final (retratos carregados do motor). */
  winners?: WinnersLosers | null;
  /** R9: efeito estimado dos controles na nota (rodada rápida, por botão). */
  sensitivity?: { effects: ControlEffect[]; years: number } | null;
  /** R14: link que reproduz a história e a nota do que ele não guarda. */
  link?: { url: string | null; notePt: string } | null;
  /** U1: efeito medido de cada decreto, quando o usuário pediu. */
  decreeEffects?: DecreeEffectReport[] | null;
}

export function formatReportAsMarkdown(
  report: ScenarioFullReport,
  narrativeText: string,
  extras: ReportExtras = {}
): string {
  const lines: string[] = [];
  lines.push(`# Relatório da Simulação — ${report.scenarioNamePt}`);
  lines.push(
    `- **Período:** Ano ${report.startYear} → Ano ${report.endYear} (horizonte configurado: ${report.durationYears} anos) · **Semente:** ${report.seed} · **Ambiente:** ${report.environmentNamePt}`
  );
  if (report.civilizationEnded) {
    lines.push(
      `- **Status:** Civilização extinta no Ano ${report.endYear}${report.endCause ? ` · **Causa:** ${report.endCause}` : ''}`
    );
  }
  lines.push(
    `- **Instituições:** Regime ${report.governmentEndPt}${report.governingPlatformPt ? ` · Governo: ${report.governingPlatformPt}` : ''} · Polarização ${report.polarizationPct}% · Economia ${report.economyEndPt} · Política religiosa ${report.religiousPolicyPt}`
  );
  lines.push(`- **Governante Final:** ${report.finalRulerLabelPt}`);
  const parts = scoreDecomposition(report.score);
  lines.push(
    `- **Nota do cenário (0–10):** **${formatNum(report.score.overall, 2)} / 10,00** — ${report.score.gradeLabelPt} (Pilares: ${formatNum(parts.pillars, 2)} · Descontos: ${formatDeduction(parts.deductions)} · Nota: ${formatNum(parts.overall, 2)})`
  );
  if (extras.link) {
    lines.push(`- **Reproduzir:** ${extras.link.url ?? 'sem link'} — ${extras.link.notePt}`);
  }
  lines.push(`> ${TOY_MODEL_NOTE_PT} Esta nota vem de uma semente (${SINGLE_SEED_NOTE_PT}).`);
  lines.push('');
  lines.push('## Sumário');
  for (const l of reportSummaryLines(report, extras)) lines.push(`- ${l}`);
  lines.push('');
  if (report.verdict) {
    lines.push(`## Veredito: ${report.verdict.questionPt}`);
    lines.push(`**${report.verdict.answer}.** ${report.verdict.evidencesPt.join(' ')}`);
    const confidence = extras.band ? verdictConfidence(report.verdict.answer, extras.band.summary) : null;
    lines.push(confidence ? confidence.sentencePt : 'Confiança não medida: a faixa de 20 sementes não foi calculada.');
    lines.push('');
  }
  lines.push('## Onde esta semente cai');
  const placement = extras.band ? seedPlacement(report.score.overall, extras.band.summary) : null;
  if (placement && extras.band) {
    lines.push(
      `${placement.sentencePt} Faixa de ${placement.n} sementes em ${extras.band.years} anos: p10 ${formatNum(placement.p10, 2)}, mediana ${formatNum(placement.median, 2)}, p90 ${formatNum(placement.p90, 2)}.`
    );
    for (const c of bandCaveats({
      runYears: report.endYear - report.startYear,
      bandYears: extras.band.years,
      decreesCount: report.decreesCount,
    })) {
      lines.push(`> ${c}`);
    }
  } else {
    lines.push('Faixa de sementes não calculada: confiança não medida.');
  }
  lines.push('');
  lines.push('## Síntese Narrativa');
  lines.push(narrativeText);
  lines.push('');
  lines.push('## Cascata da Nota do cenário');
  lines.push(
    '> Cada pilar mistura o estado final (média dos últimos 20 anos, 60%) e a trajetória (todos os anos, 40%). Os pontos de cada pilar somam a média geométrica ponderada; os descontos levam até a nota.'
  );
  lines.push('| Parte | Peso | Nota do pilar | Pontos na nota |');
  lines.push('|---|---:|---:|---:|');
  const waterfall = scoreWaterfall(report.score);
  for (const step of waterfall) {
    const pillar = report.score.pillars.find((p) => p.key === step.key);
    const pts = step.kind === 'total' ? formatNum(step.value, 2) : formatSigned(step.value, 2);
    lines.push(
      step.kind === 'total'
        ? `| **${step.labelPt}** | | | **${pts}** |`
        : `| ${step.labelPt} | ${pillar ? `${Math.round(pillar.weight * 100)}%` : ''} | ${pillar ? formatNum(pillar.score, 2) : ''} | ${pts} |`
    );
  }
  lines.push('');

  lines.push(...turningPointsMarkdown(report.turningPoints));

  const appendTable = (title: string, rows: ReportMetricRow[]) => {
    lines.push(`## ${title}`);
    lines.push(`| Indicador | Ano ${report.startYear} | Ano ${report.endYear} | Variação |`);
    lines.push('|---|---:|---:|---:|');
    for (const r of rows) {
      lines.push(`| ${r.label} | ${r.startValue} | ${r.endValue} | ${r.deltaText} |`);
    }
    lines.push('');
  };

  appendTable('Demografia', report.demographyRows);
  const periodImrText =
    report.totalBirths > 0
      ? ` — taxa acumulada ${formatNum((report.totalInfantDeaths / report.totalBirths) * 1000, 1)}‰`
      : '';
  lines.push(
    `Acumulado no período: ${report.totalBirths} nascimentos, ${report.totalDeaths} óbitos (${report.totalInfantDeaths} infantis${periodImrText}). Pico populacional: ${report.popPeak} habitantes no Ano ${report.popPeakYear}.`
  );
  lines.push('');
  appendTable('Economia & Meio Ambiente', report.economyRows);
  appendTable('Sociedade, Cultura & Política', report.societyRows);

  if (report.trajectoryCheckpoints.length > 0) {
    lines.push('## Marcos Temporais da Trajetória');
    lines.push('| Ano | População | PIB/hab | Gini | Felicidade | Saúde Ambiental | Nota do ano |');
    lines.push('|---:|---:|---:|---:|---:|---:|---:|');
    for (const cp of report.trajectoryCheckpoints) {
      lines.push(
        `| ${cp.year} | ${cp.pop} | ${cp.gdpPerCapita} | ${cp.gini} | ${cp.happiness} | ${cp.envHealth} | ${cp.annualScore} |`
      );
    }
    lines.push('');
  }

  lines.push(`## Composição Religiosa (Ano ${report.startYear} → Ano ${report.endYear})`);
  for (const r of report.religions) {
    lines.push(
      `- **${r.label}:** ${formatNum(r.startPct, 1)}% (${r.startCount}) → ${formatNum(r.endPct, 1)}% (${r.endCount})`
    );
  }
  lines.push('');

  lines.push('## 5 Eixos de Valores Médios (−1 a +1)');
  for (const v of report.values) {
    lines.push(`- **${v.label}:** ${formatNum(v.startVal, 2)} → ${formatNum(v.endVal, 2)}`);
  }
  lines.push('');

  lines.push(...winnersMarkdown(extras.winners ?? null));
  lines.push(...humanCostMarkdown(report.humanCost));
  lines.push(...politicsMarkdown(report.politics));
  lines.push(...decreeEffectMarkdown(extras.decreeEffects));
  lines.push(...risksMarkdown(report.risks));
  lines.push(...sensitivityMarkdown(extras.sensitivity?.effects, extras.sensitivity?.years));

  if (report.topLineages.length > 0 && report.survivingLineagesCount !== null) {
    lines.push(
      `## Linhagens (${report.survivingLineagesCount} vivas / ${report.extinctLineagesCount ?? 0} extintas)`
    );
    lines.push(
      '> Nota metodológica: devido ao colapso de pedigree em população fechada ao longo das gerações, descendentes vivos e patrimônios por linhagem fundadora se sobrepõem e não são aditivos.'
    );
    for (const l of report.topLineages) {
      lines.push(
        `- **${l.founderName}** (${l.country}): ${l.descendants} ${pluralPt(l.descendants, 'descendente vivo', 'descendentes vivos')} · patrimônio ${formatUsdText(l.wealth)}`
      );
    }
    lines.push('');
  }

  if (report.challengesSummary.length > 0) {
    lines.push(`## Desafios da Sociedade (${report.challengesSummary.length})`);
    for (const c of report.challengesSummary) {
      const totalSt = Object.values(c.stanceCounts).reduce((a, b) => a + b, 0);
      const mobPct = totalSt > 0 ? Math.round((c.stanceCounts.mobilize / totalSt) * 100) : 0;
      const hoardPct = totalSt > 0 ? Math.round((c.stanceCounts.hoard / totalSt) * 100) : 0;
      const protPct = totalSt > 0 ? Math.round((c.stanceCounts.protest / totalSt) * 100) : 0;
      const prepLabels = getChallengePrivatePrepLabels(c.type);
      const preImpact = c.preImpactProgress ?? c.collectiveProgress;
      lines.push(
        `- **${c.namePt}** (Aviso Ano ${c.announceYear} · Alvo Ano ${c.targetYear}): preparo prévio **${formatNum(preImpact, 1)}%**, resposta total **${formatNum(c.collectiveProgress, 1)}%**, ${c.privatePreparedCount} ${prepLabels.countLabelPt} · reação: ${mobPct}% mobilizados, ${hoardPct}% ${prepLabels.stanceLabelPt.toLowerCase()}, ${protPct}% protesto · estratégia: ${c.regimeStrategyPt}${c.outcomeSummaryPt ? ` · **Desfecho:** ${c.outcomeSummaryPt}` : ''}`
      );
    }
    lines.push('');
  }

  if (report.timelineMilestones.length > 0) {
    lines.push('## Marcos Históricos');
    for (const m of report.timelineMilestones) {
      lines.push(`- **Ano ${m.year} (${m.categoryPt}):** ${m.descriptionPt}`);
    }
  }

  return lines.join('\n');
}
