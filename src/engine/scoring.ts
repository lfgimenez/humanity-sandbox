import { SIMULATION_CONFIG } from './config';
import type {
  ScorePillarBreakdown,
  ScorePillarKey,
  ScenarioScoreResult,
  SimulationEvent,
  YearMetrics,
} from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round2(v: number): number {
  return Number(clamp(v, 0, 10).toFixed(2));
}

export const SCORE_PILLAR_META: Record<
  ScorePillarKey,
  { labelPt: string; weight: number; descriptionPt: string }
> = {
  wellbeing: {
    labelPt: 'Bem-Estar & Saúde',
    weight: 0.25,
    descriptionPt: 'Felicidade média, saúde individual, ausência de fome e estresse; na Nota do cenário, também as mortes prematuras acumuladas.',
  },
  prosperity: {
    labelPt: 'Prosperidade Econômica',
    weight: 0.2,
    descriptionPt: 'Crescimento real do PIB per capita desde o Ano 0, emprego formal, escassez estável e escolaridade média.',
  },
  equity: {
    labelPt: 'Equidade & Inclusão',
    weight: 0.18,
    descriptionPt: 'Baixa desigualdade de renda/patrimônio (Gini), erradicação da pobreza extrema e moradia, multiplicadas pela suficiência da renda mediana.',
  },
  institutions: {
    labelPt: 'Instituições & Liberdade',
    weight: 0.15,
    descriptionPt: 'Legitimidade cívica do regime (sem as parcelas da liberdade e da igualdade de renda), liberdade percebida e moderação da polarização política.',
  },
  environment: {
    labelPt: 'Sustentabilidade Ambiental',
    weight: 0.12,
    descriptionPt: 'Saúde ambiental da cidade e preservação da fertilidade do solo ao longo das décadas.',
  },
  demography: {
    labelPt: 'Vitalidade Demográfica',
    weight: 0.1,
    descriptionPt: 'Expectativa de vida (e0), convergência à reposição (TFR ≈ 2,1), baixa mortalidade infantil, estabilidade da população e razão de dependência.',
  },
};

/** S-08: the two names of the score, used everywhere in the app. */
export const SCORE_NAMES_PT = {
  /** Snapshot of one year. */
  year: 'Nota do ano',
  /** Whole trajectory of a scenario. */
  scenario: 'Nota do cenário',
} as const;

/**
 * Pacote K, item 6: version of the score model. Version 2 is the Pacote F model (one variable per pillar,
 * weighted geometric mean, growth since Year 0, human cost, regime penalty per century). Scores computed
 * before Pacote F (version 1) are not comparable with version 2. Bump it whenever a change in this file
 * moves the score of a stored history.
 */
export const SCORE_MODEL_VERSION = 2;

/** S-07: label shown next to a score computed from a single seed. */
export const SINGLE_SEED_NOTE_PT = 'uma história possível';

export function gradeLabelForScore(score: number): string {
  if (score >= 8.5) return 'Excelente (A+)';
  if (score >= 7.5) return 'Muito Bom (A)';
  if (score >= 6.5) return 'Bom (B)';
  if (score >= 5.0) return 'Regular (C)';
  if (score >= 3.5) return 'Frágil (D)';
  return 'Crítico (E)';
}

export function computeSmoothedInfantMortalityRate(
  metrics: YearMetrics[],
  endIndex: number,
  windowYears = 10
): number {
  if (metrics.length === 0 || endIndex < 0 || endIndex >= metrics.length) return 0;
  const startIndex = Math.max(0, endIndex - windowYears + 1);
  let totalBirths = 0;
  let totalInfantDeaths = 0;
  for (let i = startIndex; i <= endIndex; i++) {
    totalBirths += metrics[i]!.births;
    totalInfantDeaths += metrics[i]!.infantDeaths;
  }
  if (totalBirths > 0) {
    return Number(((totalInfantDeaths / totalBirths) * 1000).toFixed(2));
  }
  return metrics[endIndex]!.infantMortalityRate;
}

/**
 * Computes the composite 0.00–10.00 score for a single YearMetrics snapshot across 6 weighted pillars.
 */
export function computeSnapshotScore(
  m: YearMetrics,
  smoothedInfantMortalityRate?: number,
  options?: ScoreOptions
): {
  overall: number;
  pillars: ScorePillarBreakdown[];
} {
  const envRaw =
    0.7 * clamp(m.environmentHealth / 10, 0, 10) +
    0.3 * clamp((m.soilFertility - 0.55) / 0.55, 0, 1) * 10;

  if (m.population <= 0) {
    const zeroPillars: ScorePillarBreakdown[] = (
      Object.keys(SCORE_PILLAR_META) as ScorePillarKey[]
    ).map((key) => {
      const meta = SCORE_PILLAR_META[key];
      return {
        key,
        labelPt: meta.labelPt,
        weight: resolveWeight(key, options?.weights),
        score: key === 'environment' ? round2(envRaw) : 0,
        descriptionPt: meta.descriptionPt,
      };
    });
    return {
      overall: 0,
      pillars: zeroPillars,
    };
  }

  // S-01: each variable counts in one pillar only. Hunger and stress live in wellbeing, life
  // expectancy in demography, unemployment in prosperity, extreme poverty in equity and
  // perceived freedom in institutions. There is no global drag or cap outside the pillars.

  // 1. Wellbeing (25%): happiness, health, hunger and stress
  const hardship = clamp(m.avgHunger * 32 + Math.max(0, m.avgStress - 20) * 0.08, 0, 10);
  const wellbeingRaw =
    0.4 * clamp(m.avgHappiness / 10, 0, 10) +
    0.25 * clamp(m.avgHealth / 10, 0, 10) +
    0.35 * (10 - hardship);

  // 2. Economic Prosperity (20%) — real GDP per capita across wider multi-century range
  // S-05: with a Year 0 reference, GDP scores by its annualised real growth since Year 0 (it does not
  // saturate); without one (a lone snapshot), it falls back to the log level between US$ 1k and 250k.
  const realGdpPerCapita = m.gdpPerCapita / Math.max(0.5, m.priceIndex);
  const gdpLogNorm = options?.reference
    ? computeGrowthNorm(realGdpPerCapita, options.reference, m.year)
    : clamp(
        (Math.log(Math.max(500, realGdpPerCapita)) - Math.log(1000)) /
          (Math.log(250000) - Math.log(1000)),
        0,
        1
      );
  const employmentNorm = clamp(1 - m.unemploymentRate * 3.5 - m.informalShare * 0.35, 0, 1);
  const priceNorm = clamp(1 - Math.abs(m.priceIndex - 1.0) * 0.7, 0, 1);
  const educNorm = clamp(m.avgEducation / 5, 0, 1);
  const prosperityRaw =
    0.55 * gdpLogNorm * 10 +
    0.25 * employmentNorm * 10 +
    0.1 * priceNorm * 10 +
    0.1 * educNorm * 10;

  // 3. Equity & Inclusion (18%)
  const adultsCount =
    m.povertyCounts.extreme +
    m.povertyCounts.moderate +
    m.povertyCounts.middle +
    m.povertyCounts.high;
  const extremeShare = adultsCount > 0 ? m.povertyCounts.extreme / adultsCount : 0;
  const homelessShare = m.homelessCount / Math.max(1, m.population);
  const distributionScore =
    0.45 * clamp((0.68 - m.incomeGini) / 0.5, 0, 1) * 10 +
    0.2 * clamp((0.92 - m.wealthGini) / 0.6, 0, 1) * 10 +
    0.25 * clamp(1 - extremeShare * 2.5, 0, 1) * 10 +
    0.1 * clamp(1 - homelessShare * 5, 0, 1) * 10;
  // S-04: universal misery is not equity. Equity is scaled by sufficiency: the median adult income
  // over the adult subsistence cost, capped at 1.
  const equityRaw = distributionScore * computeIncomeSufficiency(m);

  // 4. Institutions & Freedom (15%): legitimacy net of its freedom share, so freedom counts once.
  // E3b: also net of its income-equality share. The income Gini already scores in equity (S-01); counting
  // it again here doubled the reward for a flat income distribution.
  const freedomContrib = m.causalBreakdown.legitimacy.freedomContrib;
  const equalityContrib = m.causalBreakdown.legitimacy.equalityContrib ?? 0;
  const meanFreedom = clamp(freedomContrib / 0.2, 0, 1);
  const legitimacyWeights = SIMULATION_CONFIG.politics.legitimacyWeights;
  const legitimacyNetMax = Math.max(0.1, 1 - legitimacyWeights.perceivedFreedom - legitimacyWeights.equality);
  const legitimacyNetOfFreedom = clamp(
    m.legitimacy - Math.max(0, freedomContrib) - Math.max(0, equalityContrib),
    0,
    1
  );
  const polarizationMod = clamp(1 - m.politicalSpectrum.polarizationIndex * 0.9, 0, 1);
  const effectivePolarizationMod = polarizationMod * (0.25 + 0.75 * meanFreedom);
  const institutionsRaw =
    0.45 * clamp(legitimacyNetOfFreedom / legitimacyNetMax, 0, 1) * 10 +
    0.35 * meanFreedom * 10 +
    0.2 * effectivePolarizationMod * 10;

  // 5. Environmental Sustainability (12%) -> envRaw above

  // 6. Demographic Vitality (10%): life expectancy enters here only. S-03: the population level
  // no longer scores (a catastrophe that cuts the population cannot move it into an "ideal" band);
  // the pillar scores stability (net natural change and immigration of the year) and the dependency
  // ratio instead.
  const lifeScore = clamp((m.lifeExpectancy - 45) / 40, 0, 1) * 10;
  const tfrScore =
    m.totalFertilityRate < 2.1
      ? clamp(1 - (2.1 - m.totalFertilityRate) / 1.15, 0, 1) * 10
      : clamp(1 - (m.totalFertilityRate - 2.1) / 2.0, 0, 1) * 10;
  const effectiveImr = smoothedInfantMortalityRate ?? m.infantMortalityRate;
  const highImrPenalty = effectiveImr > 20 ? clamp((effectiveImr - 20) * 0.16, 0, 3.5) : 0;
  const infantScore = clamp((1 - effectiveImr / 60) * 10 - highImrPenalty, 0, 10);
  const netChangeRate = (m.births + (m.immigrants ?? 0) - m.deaths) / Math.max(1, m.population);
  const stabilityScore = clamp(1 - Math.abs(netChangeRate) / 0.05, 0, 1) * 10;
  const dependencyScore =
    m.dependencyRatio === undefined
      ? null
      : clamp(1 - Math.max(0, m.dependencyRatio - 0.5) / 0.7, 0, 1) * 10;
  const demographyBase =
    dependencyScore === null
      ? (0.35 * lifeScore + 0.2 * tfrScore + 0.15 * infantScore + 0.15 * stabilityScore) / 0.85
      : 0.35 * lifeScore +
        0.2 * tfrScore +
        0.15 * infantScore +
        0.15 * stabilityScore +
        0.15 * dependencyScore;
  // A short life expectancy scales the whole pillar down (same pillar, so it is not a second count).
  const lifeVitalityFactor =
    m.lifeExpectancy < 62 ? clamp((m.lifeExpectancy - 30) / 32, 0.25, 1.0) : 1.0;
  const demographyRaw = demographyBase * lifeVitalityFactor;

  const rawByKey: Record<ScorePillarKey, number> = {
    wellbeing: round2(wellbeingRaw),
    prosperity: round2(prosperityRaw),
    equity: round2(equityRaw),
    institutions: round2(institutionsRaw),
    environment: round2(envRaw),
    demography: round2(demographyRaw),
  };

  const pillars: ScorePillarBreakdown[] = (
    Object.keys(SCORE_PILLAR_META) as ScorePillarKey[]
  ).map((key) => {
    const meta = SCORE_PILLAR_META[key];
    return {
      key,
      labelPt: meta.labelPt,
      weight: resolveWeight(key, options?.weights),
      score: rawByKey[key],
      descriptionPt: meta.descriptionPt,
    };
  });

  let overall = aggregatePillars(pillars);
  // S-01: the freedom ceiling is a value judgement, so it is an explicit option ("penalidade
  // normativa"), off by default.
  if (options?.normativeFreedomPenalty && meanFreedom < NORMATIVE_FREEDOM_THRESHOLD) {
    overall = Math.min(overall, NORMATIVE_FREEDOM_CAP);
  }
  return {
    overall: round2(overall),
    pillars,
  };
}

/**
 * S-04: min(1, median adult income / adult subsistence cost). Returns 1 when the metrics carry no
 * income data (snapshots built before S-04).
 */
export function computeIncomeSufficiency(m: YearMetrics): number {
  if (m.medianAdultIncome === undefined || !m.subsistenceCostAdult) return 1;
  return clamp(m.medianAdultIncome / m.subsistenceCostAdult, 0, 1);
}

/** S-01: freedom below this share of its maximum triggers the optional normative penalty. */
export const NORMATIVE_FREEDOM_THRESHOLD = 0.18;
/** S-01: overall cap applied by the optional normative penalty. */
export const NORMATIVE_FREEDOM_CAP = 6.2;

function resolveWeight(key: ScorePillarKey, weights?: ScoreWeights): number {
  if (!weights) return SCORE_PILLAR_META[key].weight;
  const total = (Object.keys(SCORE_PILLAR_META) as ScorePillarKey[]).reduce(
    (sum, k) => sum + Math.max(0, weights[k] ?? 0),
    0
  );
  return total > 0 ? Math.max(0, weights[key] ?? 0) / total : SCORE_PILLAR_META[key].weight;
}

/**
 * S-01: pillars are combined by a weighted geometric mean (as the HDI does since 2010): a very
 * low pillar pulls the overall down without counting its variables a second time.
 */
export function aggregatePillars(pillars: ScorePillarBreakdown[]): number {
  const totalWeight = pillars.reduce((s, p) => s + p.weight, 0);
  if (totalWeight <= 0) return 0;
  let logSum = 0;
  for (const p of pillars) logSum += (p.weight / totalWeight) * Math.log(Math.max(0.1, p.score));
  return Math.exp(logSum);
}

/** S-03: premature deaths per 1,000 person-years that cost nothing in the wellbeing pillar. */
export const HUMAN_COST_REFERENCE_RATE = 2;
/** S-03: share of the scenario wellbeing pillar given to the accumulated human cost. */
export const HUMAN_COST_WEIGHT = 0.2;

/**
 * S-03: premature deaths (age 1 to 64) per 1,000 person-years over the whole run, Year 0 excluded.
 * Returns 0 when the metrics carry no premature-death count.
 */
export function computePrematureDeathRate(metrics: YearMetrics[]): number {
  let deaths = 0;
  let personYears = 0;
  for (let i = 1; i < metrics.length; i++) {
    const m = metrics[i]!;
    deaths += m.prematureDeaths ?? 0;
    personYears += m.population;
  }
  return personYears > 0 ? (deaths / personYears) * 1000 : 0;
}

/** S-06: overall points lost per regime change per century, and the cap of that penalty. */
export const REGIME_PENALTY_PER_CHANGE_PER_CENTURY = 0.25;
export const REGIME_PENALTY_CAP = 0.8;

/** S-02: years averaged to form the "final state" of a scenario. */
export const FINAL_WINDOW_YEARS = 20;

/** S-05: annual real growth that scores zero and the span up to a full score. */
export const GROWTH_SCORE_FLOOR = -0.005;
export const GROWTH_SCORE_SPAN = 0.025;
/** S-05: the growth rate is annualised over at least this many years, to damp early noise. */
export const GROWTH_MIN_YEARS = 20;

function computeGrowthNorm(realGdpPerCapita: number, reference: YearMetrics, year: number): number {
  const realRef = reference.gdpPerCapita / Math.max(0.5, reference.priceIndex);
  if (realRef <= 0 || realGdpPerCapita <= 0) return 0;
  const years = Math.max(GROWTH_MIN_YEARS, year - reference.year);
  const rate = Math.log(realGdpPerCapita / realRef) / years;
  return clamp((rate - GROWTH_SCORE_FLOOR) / GROWTH_SCORE_SPAN, 0, 1);
}

export type ScoreWeights = Record<ScorePillarKey, number>;
export type ScoreWeightProfileId = 'balanced' | 'wellbeing' | 'freedom' | 'sustainability';

/**
 * S-09: ready-made weight profiles. The weights are a value judgement; the profiles make it explicit.
 * Each profile sums to 1. "balanced" is the historical 25/20/18/15/12/10 split.
 */
export const SCORE_WEIGHT_PROFILES: Record<
  ScoreWeightProfileId,
  { labelPt: string; descriptionPt: string; weights: ScoreWeights }
> = {
  balanced: {
    labelPt: 'Equilibrado',
    descriptionPt: 'Pesos de referência do modelo, com o bem-estar à frente.',
    weights: { wellbeing: 0.25, prosperity: 0.2, equity: 0.18, institutions: 0.15, environment: 0.12, demography: 0.1 },
  },
  wellbeing: {
    labelPt: 'Bem-estar',
    descriptionPt: 'Prioriza saúde, felicidade e ausência de fome.',
    weights: { wellbeing: 0.4, prosperity: 0.15, equity: 0.15, institutions: 0.1, environment: 0.1, demography: 0.1 },
  },
  freedom: {
    labelPt: 'Liberdade',
    descriptionPt: 'Prioriza instituições legítimas e liberdade percebida.',
    weights: { wellbeing: 0.2, prosperity: 0.15, equity: 0.1, institutions: 0.4, environment: 0.08, demography: 0.07 },
  },
  sustainability: {
    labelPt: 'Sustentabilidade',
    descriptionPt: 'Prioriza ambiente e solo preservados ao longo dos séculos.',
    weights: { wellbeing: 0.2, prosperity: 0.1, equity: 0.15, institutions: 0.1, environment: 0.35, demography: 0.1 },
  },
};

export interface ScoreOptions {
  /** S-09: pillar weights (free mode or a profile from SCORE_WEIGHT_PROFILES); normalised to sum 1. */
  weights?: ScoreWeights;
  /** S-05: Year 0 metrics; prosperity then scores growth since Year 0 instead of the GDP level. */
  reference?: YearMetrics;
  /** S-01: apply the overall cap when perceived freedom is very low (off by default). */
  normativeFreedomPenalty?: boolean;
}

/**
 * Computes the comprehensive 0.00–10.00 scenario score blending final outcome (60%),
 * historical trajectory mean (40%), and institutional stability penalties.
 */
export function computeScenarioScore(
  metrics: YearMetrics[],
  events: SimulationEvent[] = [],
  options?: ScoreOptions
): ScenarioScoreResult {
  if (metrics.length === 0) {
    const emptyPillars: ScorePillarBreakdown[] = (
      Object.keys(SCORE_PILLAR_META) as ScorePillarKey[]
    ).map((key) => ({
      key,
      ...SCORE_PILLAR_META[key],
      score: 0,
    }));
    return {
      overall: 0,
      finalSnapshotScore: 0,
      trajectoryAverageScore: 0,
      regimePenalty: 0,
      gradeLabelPt: gradeLabelForScore(0),
      pillars: emptyPillars,
    };
  }

  const last = metrics[metrics.length - 1]!;
  const snapOptions: ScoreOptions = { ...options, reference: options?.reference ?? metrics[0]! };
  const finalSnap = computeSnapshotScore(last, undefined, snapOptions);
  const smoothedLastImr = computeSmoothedInfantMortalityRate(metrics, metrics.length - 1, 10);
  const finalSnapBlended = computeSnapshotScore(last, smoothedLastImr, snapOptions);
  const startIdx = metrics.length > 1 ? 1 : 0;

  const pillarSums: Record<ScorePillarKey, number> = {
    wellbeing: 0,
    prosperity: 0,
    equity: 0,
    institutions: 0,
    environment: 0,
    demography: 0,
  };
  let trajOverallSum = 0;
  let trajFreedomSum = 0;
  // S-02: the final state is the mean of the last FINAL_WINDOW_YEARS years, not one year.
  const finalWindowStart = Math.max(startIdx, metrics.length - FINAL_WINDOW_YEARS);
  const finalPillarSums: Record<ScorePillarKey, number> = {
    wellbeing: 0,
    prosperity: 0,
    equity: 0,
    institutions: 0,
    environment: 0,
    demography: 0,
  };
  let finalFreedomSum = 0;

  for (let i = startIdx; i < metrics.length; i++) {
    const m = metrics[i]!;
    const smoothedImr = computeSmoothedInfantMortalityRate(metrics, i, 10);
    const snap = computeSnapshotScore(m, smoothedImr, snapOptions);
    trajOverallSum += snap.overall;
    trajFreedomSum += clamp(m.causalBreakdown.legitimacy.freedomContrib / 0.2, 0, 1);
    for (const p of snap.pillars) {
      pillarSums[p.key] += p.score;
      if (i >= finalWindowStart) finalPillarSums[p.key] += p.score;
    }
    if (i >= finalWindowStart) finalFreedomSum += clamp(m.causalBreakdown.legitimacy.freedomContrib / 0.2, 0, 1);
  }
  const finalWindowLength = Math.max(1, metrics.length - finalWindowStart);

  const n = Math.max(1, metrics.length - startIdx);
  const trajectoryAverageScore = round2(trajOverallSum / n);
  const finalFreedom = finalFreedomSum / finalWindowLength;
  const blendedFreedom = 0.6 * finalFreedom + 0.4 * (trajFreedomSum / n);

  const initialPop = metrics[0]!.population;
  const popRatio = initialPop > 0 ? last.population / initialPop : 1;
  const contractionPenalty =
    metrics.length >= 20 &&
    initialPop > 0 &&
    last.population > 0 &&
    popRatio < 0.75
      ? Number(clamp((0.75 - popRatio) * 3.5, 0, 2.0).toFixed(2))
      : 0;
  const severeContractionGlobalPenalty =
    metrics.length >= 20 && initialPop > 0 && last.population > 0 && popRatio < 0.5
      ? Number(clamp((0.5 - popRatio) * 3.0, 0, 1.5).toFixed(2))
      : 0;

  const humanCostRate = computePrematureDeathRate(metrics);
  const humanCostScore = clamp(1 - (humanCostRate - HUMAN_COST_REFERENCE_RATE) / 15, 0, 1) * 10;

  const blendedPillars: ScorePillarBreakdown[] = finalSnapBlended.pillars.map((fp) => {
    const avgPillar = pillarSums[fp.key] / n;
    const finalPillar =
      metrics.length > startIdx ? finalPillarSums[fp.key] / finalWindowLength : fp.score;
    const timeBlended = 0.6 * finalPillar + 0.4 * avgPillar;
    // S-03: the accumulated human cost (premature deaths per 1,000 person-years) is part of wellbeing.
    const rawBlended =
      fp.key === 'wellbeing'
        ? (1 - HUMAN_COST_WEIGHT) * timeBlended + HUMAN_COST_WEIGHT * humanCostScore
        : timeBlended - (fp.key === 'demography' ? contractionPenalty : 0);
    return {
      ...fp,
      score: round2(rawBlended),
    };
  });

  // S-06: regime instability costs per century, so three changes in 100 years weigh more than three in
  // 500. Runs shorter than a century count as one century. The human cost of a transition (deaths and
  // capital lost in the conflict years) already enters wellbeing and prosperity (S-01, S-03).
  const regimeChangesCount = events.filter(
    (e) => e.type === 'regime_change' && e.year <= last.year
  ).length;
  const centuries = Math.max(1, (last.year - metrics[0]!.year) / 100);
  const regimePenalty = Number(
    Math.min(REGIME_PENALTY_CAP, (regimeChangesCount / centuries) * REGIME_PENALTY_PER_CHANGE_PER_CENTURY).toFixed(2)
  );

  const pillarAggregate = aggregatePillars(blendedPillars);
  let overall = pillarAggregate - regimePenalty - severeContractionGlobalPenalty;
  if (options?.normativeFreedomPenalty && last.population > 0 && blendedFreedom < NORMATIVE_FREEDOM_THRESHOLD) {
    overall = Math.min(overall, NORMATIVE_FREEDOM_CAP);
  }
  if (last.population <= 0) {
    overall = Math.min(overall, 1.5);
  }
  const finalOverall = round2(overall);

  return {
    overall: finalOverall,
    finalSnapshotScore: finalSnap.overall,
    trajectoryAverageScore,
    regimePenalty,
    gradeLabelPt: gradeLabelForScore(finalOverall),
    pillars: blendedPillars,
    pillarAggregate: round2(pillarAggregate),
    contractionPenalty: severeContractionGlobalPenalty,
  };
}

/**
 * P1-10: a nota de novo com outros pesos, a partir dos pilares já calculados. Os pesos só entram na
 * média geométrica dos pilares; os descontos e o teto da extinção não dependem deles. Dá o mesmo
 * resultado que rodar `computeScenarioScore` com os novos pesos (sem o teto normativo de liberdade).
 */
export function reweightScore(
  pillarScores: Record<ScorePillarKey, number>,
  deductions: number,
  extinct: boolean,
  weights?: ScoreWeights
): number {
  const pillars = (Object.keys(SCORE_PILLAR_META) as ScorePillarKey[]).map((key) => ({
    key,
    ...SCORE_PILLAR_META[key],
    weight: resolveWeight(key, weights),
    score: pillarScores[key] ?? 0,
  }));
  let overall = aggregatePillars(pillars) - deductions;
  if (extinct) overall = Math.min(overall, 1.5);
  return round2(overall);
}
