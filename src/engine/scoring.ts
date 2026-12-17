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
    descriptionPt: 'Felicidade média, saúde individual, expectativa de vida (e0), ausência de fome e estresse.',
  },
  prosperity: {
    labelPt: 'Prosperidade Econômica',
    weight: 0.2,
    descriptionPt: 'PIB per capita (escala log), emprego formal, estabilidade de preços e escolaridade média.',
  },
  equity: {
    labelPt: 'Equidade & Inclusão',
    weight: 0.18,
    descriptionPt: 'Baixa desigualdade de renda/patrimônio (Gini), erradicação da pobreza extrema e moradia.',
  },
  institutions: {
    labelPt: 'Instituições & Liberdade',
    weight: 0.15,
    descriptionPt: 'Legitimidade cívica do regime, liberdade percebida e moderação da polarização política.',
  },
  environment: {
    labelPt: 'Sustentabilidade Ambiental',
    weight: 0.12,
    descriptionPt: 'Saúde ambiental da cidade e preservação da fertilidade do solo ao longo das décadas.',
  },
  demography: {
    labelPt: 'Vitalidade Demográfica',
    weight: 0.1,
    descriptionPt: 'Sustentabilidade populacional, convergência à reposição (TFR ≈ 2,1) e baixa mortalidade infantil.',
  },
};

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
  smoothedInfantMortalityRate?: number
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
        weight: meta.weight,
        score: key === 'environment' ? round2(envRaw) : 0,
        descriptionPt: meta.descriptionPt,
      };
    });
    return {
      overall: 0,
      pillars: zeroPillars,
    };
  }

  // 1. Wellbeing & Health (25%)
  const lifeScore = clamp((m.lifeExpectancy - 45) / 45, 0, 1) * 10;
  const hardshipPenalty = clamp(m.avgHunger * 20 + Math.max(0, m.avgStress - 20) * 0.08, 0, 10);
  const wellbeingRaw =
    0.45 * clamp(m.avgHappiness / 10, 0, 10) +
    0.25 * clamp(m.avgHealth / 10, 0, 10) +
    0.2 * lifeScore +
    0.1 * (10 - hardshipPenalty);

  // 2. Economic Prosperity (20%) — real GDP per capita across wider multi-century range
  const realGdpPerCapita = m.gdpPerCapita / Math.max(0.5, m.priceIndex);
  const gdpLogNorm = clamp(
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
  const equityRaw =
    0.45 * clamp((0.68 - m.incomeGini) / 0.5, 0, 1) * 10 +
    0.2 * clamp((0.92 - m.wealthGini) / 0.6, 0, 1) * 10 +
    0.25 * clamp(1 - extremeShare * 2.5, 0, 1) * 10 +
    0.1 * clamp(1 - homelessShare * 5, 0, 1) * 10;

  // 4. Institutions & Freedom (15%)
  const meanFreedom = clamp(m.causalBreakdown.legitimacy.freedomContrib / 0.2, 0, 1);
  const polarizationMod = clamp(1 - m.politicalSpectrum.polarizationIndex * 0.9, 0, 1);
  const effectivePolarizationMod = polarizationMod * (0.25 + 0.75 * meanFreedom);
  const rawInstitutions =
    0.55 * clamp(m.legitimacy, 0, 1) * 10 +
    0.25 * meanFreedom * 10 +
    0.2 * effectivePolarizationMod * 10;
  const freedomCap = meanFreedom < 0.25 ? 2.0 + (meanFreedom / 0.25) * 3.5 : 10;
  const institutionsRaw = Math.min(rawInstitutions, freedomCap);

  // 5. Environmental Sustainability (12%) -> envRaw above

  // 6. Demographic Vitality (10%)
  const pop = m.population;
  const popScore =
    pop < 25
      ? (pop / 25) * 1.5
      : pop < 60
        ? 1.5 + ((pop - 25) / 35) * 3.0
        : pop < 90
          ? 4.5 + ((pop - 60) / 30) * 3.5
          : pop <= 450
            ? 8.0 + Math.min(2.0, ((pop - 90) / 80) * 2.0)
            : Math.max(5, 10 - (pop - 450) / 200);
  const tfrScore =
    m.totalFertilityRate < 2.1
      ? clamp(1 - (2.1 - m.totalFertilityRate) / 1.15, 0, 1) * 10
      : clamp(1 - (m.totalFertilityRate - 2.1) / 2.0, 0, 1) * 10;
  const effectiveImr = smoothedInfantMortalityRate ?? m.infantMortalityRate;
  const highImrPenalty = effectiveImr > 20 ? clamp((effectiveImr - 20) * 0.16, 0, 3.5) : 0;
  const infantScore = clamp((1 - effectiveImr / 60) * 10 - highImrPenalty, 0, 10);
  const lifeVitalityFactor =
    m.lifeExpectancy < 62 ? clamp((m.lifeExpectancy - 30) / 32, 0.25, 1.0) : 1.0;
  const demographyRaw = (0.5 * popScore + 0.35 * tfrScore + 0.15 * infantScore) * lifeVitalityFactor;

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
      weight: meta.weight,
      score: rawByKey[key],
      descriptionPt: meta.descriptionPt,
    };
  });

  const repressionScoreDrag =
    meanFreedom < 0.3 ? clamp((0.3 - meanFreedom) * 6.5, 0, 1.8) : 0;
  const crisisDrag = computeHumanitarianCrisisDrag(m, extremeShare);
  let overall =
    pillars.reduce((sum, p) => sum + p.score * p.weight, 0) - repressionScoreDrag - crisisDrag;
  if (meanFreedom < 0.18) {
    overall = Math.min(overall, 6.2);
  }
  return {
    overall: round2(overall),
    pillars,
  };
}

function computeSnapshotExtremeShare(m: YearMetrics): number {
  const adults =
    m.povertyCounts.extreme +
    m.povertyCounts.moderate +
    m.povertyCounts.middle +
    m.povertyCounts.high;
  return adults > 0 ? m.povertyCounts.extreme / adults : 0;
}

function computeHumanitarianCrisisDrag(m: YearMetrics, extremeShare = computeSnapshotExtremeShare(m)): number {
  if (m.population <= 0) return 0;
  const hungerDrag = m.avgHunger > 0.12 ? clamp((m.avgHunger - 0.12) * 5.0, 0, 1.15) : 0;
  const lifeDrag = m.lifeExpectancy < 62 ? clamp((62 - m.lifeExpectancy) / 15, 0, 1.0) : 0;
  const povertyDrag = extremeShare > 0.35 ? clamp((extremeShare - 0.35) * 1.8, 0, 0.7) : 0;
  const jobCollapseDrag =
    m.unemploymentRate > 0.22 ? clamp((m.unemploymentRate - 0.22) * 3.5, 0, 0.95) : 0;
  return clamp(hungerDrag + lifeDrag + povertyDrag + jobCollapseDrag, 0, 2.35);
}

/**
 * Computes the comprehensive 0.00–10.00 scenario score blending final outcome (60%),
 * historical trajectory mean (40%), and institutional stability penalties.
 */
export function computeScenarioScore(
  metrics: YearMetrics[],
  events: SimulationEvent[] = []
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
  const finalSnap = computeSnapshotScore(last);
  const smoothedLastImr = computeSmoothedInfantMortalityRate(metrics, metrics.length - 1, 10);
  const finalSnapBlended = computeSnapshotScore(last, smoothedLastImr);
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
  let trajCrisisDragSum = 0;

  for (let i = startIdx; i < metrics.length; i++) {
    const m = metrics[i]!;
    const smoothedImr = computeSmoothedInfantMortalityRate(metrics, i, 10);
    const snap = computeSnapshotScore(m, smoothedImr);
    trajOverallSum += snap.overall;
    trajFreedomSum += clamp(m.causalBreakdown.legitimacy.freedomContrib / 0.2, 0, 1);
    trajCrisisDragSum += computeHumanitarianCrisisDrag(m);
    for (const p of snap.pillars) {
      pillarSums[p.key] += p.score;
    }
  }

  const n = Math.max(1, metrics.length - startIdx);
  const trajectoryAverageScore = round2(trajOverallSum / n);
  const finalFreedom = clamp(last.causalBreakdown.legitimacy.freedomContrib / 0.2, 0, 1);
  const blendedFreedom = 0.6 * finalFreedom + 0.4 * (trajFreedomSum / n);
  const repressionGlobalDrag =
    last.population > 0 && blendedFreedom < 0.3
      ? Number(clamp((0.3 - blendedFreedom) * 6.5, 0, 1.8).toFixed(2))
      : 0;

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

  const blendedPillars: ScorePillarBreakdown[] = finalSnapBlended.pillars.map((fp) => {
    const avgPillar = pillarSums[fp.key] / n;
    const rawBlended =
      0.6 * fp.score + 0.4 * avgPillar - (fp.key === 'demography' ? contractionPenalty : 0);
    return {
      ...fp,
      score: round2(rawBlended),
    };
  });

  const regimeChangesCount = events.filter(
    (e) => e.type === 'regime_change' && e.year <= last.year
  ).length;
  const regimePenalty = Number(Math.min(0.8, regimeChangesCount * 0.25).toFixed(2));

  const humanitarianGlobalDrag =
    last.population > 0
      ? Number((0.65 * computeHumanitarianCrisisDrag(last) + 0.35 * (trajCrisisDragSum / n)).toFixed(2))
      : 0;

  let overall =
    blendedPillars.reduce((sum, p) => sum + p.score * p.weight, 0) -
    regimePenalty -
    severeContractionGlobalPenalty -
    repressionGlobalDrag -
    humanitarianGlobalDrag;
  if (last.population > 0 && blendedFreedom < 0.18) {
    overall = Math.min(overall, 6.2);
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
  };
}
