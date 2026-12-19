import { GOVERNMENT_PRESETS } from '../../engine/institutions';
import type {
  GlobalEventType,
  HappinessBreakdown,
  LineageReport,
  MaritalStatus,
  PersonRelationsSnapshot,
  PersonStaticMeta,
  PersonYearSnapshot,
  Religion,
  ResidentialDistrictId,
  ScenarioConfig,
  Sector,
  SimulationEvent,
  YearMetrics,
} from '../../engine/types';
import { DISTRICT_LABELS } from '../utils/format';

export const GLOBAL_EVENT_LABELS_PT: Record<GlobalEventType, string> = {
  drought: 'seca severa',
  pandemic: 'pandemia',
  economic_crisis: 'crise econômica',
  tech_boom: 'boom tecnológico',
  medical_advance: 'avanço médico',
  natural_disaster: 'desastre natural',
  internal_conflict: 'conflito interno',
};

export interface DiaryFacts {
  personId: number;
  name: string;
  firstName: string;
  sex: 'M' | 'F';
  country: string;
  year: number;
  age: number;
  alive: boolean;
  diedThisYear: boolean;
  deathCause: string | null;
  district: ResidentialDistrictId;
  prevDistrict: ResidentialDistrictId | null;
  movedDistrict: boolean;
  sector: Sector;
  prevSector: Sector | null;
  employed: boolean;
  prevEmployed: boolean | null;
  annualIncome: number;
  prevAnnualIncome: number | null;
  wealth: number;
  prevWealth: number | null;
  health: number;
  prevHealth: number | null;
  happiness: number;
  prevHappiness: number | null;
  hunger: number;
  stress: number;
  homeless: boolean;
  education: number;
  prevEducation: number | null;
  religion: Religion;
  prevReligion: Religion | null;
  religiosity: number;
  maritalStatus: MaritalStatus;
  prevMaritalStatus: MaritalStatus | null;
  partnerName: string | null;
  personEventsThisYear: string[];
  personEventsPrevYear: string[];
  cityEventsThisYear: string[];
  governmentNamePt: string;
  economyNamePt: string;
  activeGlobalEvents: GlobalEventType[];
  topHappinessFactorPt: string | null;
  cityLegitimacy: number | null;
}

export interface BiographyFacts {
  personId: number;
  name: string;
  sex: 'M' | 'F';
  country: string;
  ethnicity: string;
  birthYear: number;
  deathYear: number;
  ageAtDeath: number;
  deathCause: string;
  districtsLived: ResidentialDistrictId[];
  peakIncome: number;
  peakIncomeYear: number;
  peakWealth: number;
  peakWealthYear: number;
  finalWealth: number;
  maxEducation: number;
  finalReligion: Religion;
  finalSector: Sector;
  marriagesCount: number;
  divorcesCount: number;
  partnerName: string | null;
  childrenCount: number;
  childrenNames: string[];
  majorEventsPt: string[];
  governmentAtDeathPt: string;
}

export interface ScenarioSummaryFacts {
  scenarioId: string;
  scenarioNamePt: string;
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
  popStart: number;
  popEnd: number;
  popPeak: number;
  popPeakYear: number;
  popMin: number;
  popMinYear: number;
  gdpPerCapitaStart: number;
  gdpPerCapitaEnd: number;
  incomeGiniStart: number;
  incomeGiniEnd: number;
  wealthGiniStart: number;
  wealthGiniEnd: number;
  happinessStart: number;
  happinessEnd: number;
  healthStart: number;
  healthEnd: number;
  lifeExpectancyStart: number;
  lifeExpectancyEnd: number;
  tfrStart: number;
  tfrEnd: number;
  environmentStart: number;
  environmentEnd: number;
  legitimacyStart: number;
  legitimacyEnd: number;
  extremePovertyEnd: number;
  unemploymentEnd: number;
  topReligionsEnd: Array<{ religion: string; pct: number }>;
  globalEventsCount: number;
  globalEventHighlights: string[];
  regimeChangesCount: number;
  electionsCount?: number;
  decreesAppliedCount: number;
  survivingLineagesCount: number | null;
  totalLineagesCount: number | null;
  topLineageName: string | null;
  topLineageDescendants: number | null;
}

function getTopHappinessFactorLabel(breakdown: HappinessBreakdown | undefined): string | null {
  if (!breakdown) return null;
  if (breakdown.penaltyDrag >= 12) {
    return 'pressões de fome, estresse ou falta de moradia';
  }
  const factors: Array<[number, string]> = [
    [breakdown.healthContrib, 'saúde e bem-estar físico'],
    [breakdown.incomeContrib, 'renda e consumo'],
    [breakdown.securityContrib, 'segurança pública'],
    [breakdown.freedomContrib, 'liberdades civis'],
    [breakdown.tiesContrib, 'laços comunitários e familiares'],
    [breakdown.employmentContrib, 'estabilidade de trabalho'],
    [breakdown.religiousFitContrib, 'afinidade religiosa'],
    [breakdown.fairnessContrib, 'senso de equidade'],
  ];
  factors.sort((a, b) => b[0] - a[0]);
  return factors[0]?.[1] ?? null;
}

function isCityWideEvent(e: SimulationEvent): boolean {
  return (
    e.type === 'global_event' ||
    e.type === 'regime_change' ||
    e.type === 'election' ||
    e.type === 'decree' ||
    e.type === 'civilization_end'
  );
}

export function extractDiaryFacts(params: {
  meta: PersonStaticMeta;
  snapshots: PersonYearSnapshot[];
  personEvents: SimulationEvent[];
  allEvents: SimulationEvent[];
  metrics: YearMetrics[];
  relations: PersonRelationsSnapshot | null;
  personsMetaMap: Map<number, PersonStaticMeta>;
  year: number;
  governmentNamePt: string;
  economyNamePt: string;
}): DiaryFacts | null {
  const {
    meta,
    snapshots,
    personEvents,
    allEvents,
    metrics,
    relations,
    personsMetaMap,
    year,
    governmentNamePt,
    economyNamePt,
  } = params;

  const snap =
    snapshots.find((s) => s.year === year) ??
    snapshots.filter((s) => s.year <= year).slice(-1)[0];
  if (!snap) return null;

  const prevSnap = snapshots.find((s) => s.year === snap.year - 1) ?? null;
  const yearMetrics = metrics.find((m) => m.year === snap.year) ?? null;

  const personEventsThisYear = personEvents
    .filter((e) => e.year === snap.year && (e.personId === meta.id || e.relatedPersonId === meta.id))
    .map((e) => e.descriptionPt);

  const personEventsPrevYear =
    snap.year > 0
      ? personEvents
          .filter(
            (e) =>
              e.year === snap.year - 1 && (e.personId === meta.id || e.relatedPersonId === meta.id)
          )
          .map((e) => e.descriptionPt)
      : [];

  const cityEventsThisYear = allEvents
    .filter((e) => e.year === snap.year && isCityWideEvent(e))
    .slice(0, 4)
    .map((e) => e.descriptionPt);

  const partnerId = snap.partnerId ?? relations?.partnerId ?? null;
  const partnerName = partnerId !== null ? (personsMetaMap.get(partnerId)?.name ?? null) : null;
  const diedThisYear =
    relations?.deathYear === snap.year ||
    (!snap.alive && (prevSnap === null || prevSnap.alive));

  return {
    personId: meta.id,
    name: meta.name,
    firstName: meta.firstName,
    sex: meta.sex,
    country: meta.country,
    year: snap.year,
    age: snap.age,
    alive: snap.alive,
    diedThisYear,
    deathCause: diedThisYear ? (relations?.deathCause ?? null) : null,
    district: snap.district,
    prevDistrict: prevSnap ? prevSnap.district : null,
    movedDistrict: prevSnap !== null && prevSnap.district !== snap.district,
    sector: snap.sector,
    prevSector: prevSnap ? prevSnap.sector : null,
    employed: snap.employed,
    prevEmployed: prevSnap ? prevSnap.employed : null,
    annualIncome: Math.round(snap.annualIncome),
    prevAnnualIncome: prevSnap ? Math.round(prevSnap.annualIncome) : null,
    wealth: Math.round(snap.wealth),
    prevWealth: prevSnap ? Math.round(prevSnap.wealth) : null,
    health: Math.round(snap.health),
    prevHealth: prevSnap ? Math.round(prevSnap.health) : null,
    happiness: Math.round(snap.happiness),
    prevHappiness: prevSnap ? Math.round(prevSnap.happiness) : null,
    hunger: Number(snap.hunger.toFixed(2)),
    stress: Math.round(snap.stress),
    homeless: snap.homeless,
    education: Math.round(snap.education),
    prevEducation: prevSnap ? Math.round(prevSnap.education) : null,
    religion: snap.religion,
    prevReligion: prevSnap ? prevSnap.religion : null,
    religiosity: Number(snap.religiosity.toFixed(2)),
    maritalStatus: snap.maritalStatus,
    prevMaritalStatus: prevSnap ? prevSnap.maritalStatus : null,
    partnerName,
    personEventsThisYear,
    personEventsPrevYear,
    cityEventsThisYear,
    governmentNamePt,
    economyNamePt,
    activeGlobalEvents: yearMetrics?.activeEventTypes ?? [],
    topHappinessFactorPt: getTopHappinessFactorLabel(yearMetrics?.causalBreakdown.happiness),
    cityLegitimacy: yearMetrics ? Number(yearMetrics.legitimacy.toFixed(2)) : null,
  };
}

export function extractBiographyFacts(params: {
  meta: PersonStaticMeta;
  snapshots: PersonYearSnapshot[];
  personEvents: SimulationEvent[];
  relations: PersonRelationsSnapshot | null;
  personsMetaMap: Map<number, PersonStaticMeta>;
  metrics: YearMetrics[];
  fallbackGovernmentNamePt: string;
}): BiographyFacts | null {
  const {
    meta,
    snapshots,
    personEvents,
    relations,
    personsMetaMap,
    metrics,
    fallbackGovernmentNamePt,
  } = params;

  const isDead = (relations && !relations.alive) || snapshots.some((s) => !s.alive);
  if (!isDead || snapshots.length === 0) return null;

  const lastSnap = snapshots[snapshots.length - 1];
  const deathYear = relations?.deathYear ?? lastSnap.year;
  const deathCause = relations?.deathCause ?? 'causas naturais';
  const ageAtDeath = Math.max(0, deathYear - meta.birthYear);

  const districtsSet = new Set<ResidentialDistrictId>();
  let peakIncome = 0;
  let peakIncomeYear = snapshots[0].year;
  let peakWealth = snapshots[0].wealth;
  let peakWealthYear = snapshots[0].year;
  let maxEducation = 0;

  for (const s of snapshots) {
    districtsSet.add(s.district);
    if (s.annualIncome > peakIncome) {
      peakIncome = s.annualIncome;
      peakIncomeYear = s.year;
    }
    if (s.wealth > peakWealth) {
      peakWealth = s.wealth;
      peakWealthYear = s.year;
    }
    if (s.education > maxEducation) {
      maxEducation = s.education;
    }
  }

  let marriagesCount = 0;
  let divorcesCount = 0;
  const majorEventsPt: string[] = [];
  for (const ev of personEvents) {
    if (ev.type === 'marriage') marriagesCount += 1;
    if (ev.type === 'divorce') divorcesCount += 1;
    if (ev.type !== 'death' && majorEventsPt.length < 8) {
      majorEventsPt.push(`Ano ${ev.year}: ${ev.descriptionPt}`);
    }
  }

  const childrenIds = relations?.childrenIds ?? [];
  const childrenNames = childrenIds
    .slice(0, 6)
    .map((cid) => personsMetaMap.get(cid)?.name ?? `Pessoa #${cid}`);

  const partnerId = relations?.partnerId ?? lastSnap.partnerId ?? null;
  const partnerName = partnerId !== null ? (personsMetaMap.get(partnerId)?.name ?? null) : null;

  const deathMetrics = metrics.find((m) => m.year === deathYear);
  const govId = deathMetrics?.governmentId;
  const governmentAtDeathPt = govId
    ? GOVERNMENT_PRESETS[govId]?.namePt ?? fallbackGovernmentNamePt
    : fallbackGovernmentNamePt;

  return {
    personId: meta.id,
    name: meta.name,
    sex: meta.sex,
    country: meta.country,
    ethnicity: meta.ethnicity,
    birthYear: meta.birthYear,
    deathYear,
    ageAtDeath,
    deathCause,
    districtsLived: [...districtsSet],
    peakIncome: Math.round(peakIncome),
    peakIncomeYear,
    peakWealth: Math.round(peakWealth),
    peakWealthYear,
    finalWealth: Math.round(lastSnap.wealth),
    maxEducation: Math.round(maxEducation),
    finalReligion: lastSnap.religion,
    finalSector: lastSnap.sector,
    marriagesCount,
    divorcesCount,
    partnerName,
    childrenCount: childrenIds.length,
    childrenNames,
    majorEventsPt,
    governmentAtDeathPt,
  };
}

export function extractScenarioSummaryFacts(params: {
  scenario: ScenarioConfig;
  activeGovernmentNamePt: string;
  activeEconomyNamePt: string;
  metrics: YearMetrics[];
  events: SimulationEvent[];
  civilizationEnded: boolean;
  endCause?: string | null;
  lineageReport: LineageReport | null;
  decreesAppliedCount: number;
}): ScenarioSummaryFacts | null {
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
  } = params;

  if (metrics.length === 0) return null;
  const first = metrics[0];
  const last = metrics[metrics.length - 1];

  let popPeak = first.population;
  let popPeakYear = first.year;
  let popMin = first.population;
  let popMinYear = first.year;

  for (const m of metrics) {
    if (m.population > popPeak) {
      popPeak = m.population;
      popPeakYear = m.year;
    }
    if (m.population < popMin) {
      popMin = m.population;
      popMinYear = m.year;
    }
  }

  const totalRel = Object.values(last.religionCounts).reduce((sum, v) => sum + v, 0);
  const topReligionsEnd = Object.entries(last.religionCounts)
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([religion, count]) => ({
      religion,
      pct: totalRel > 0 ? Math.round((count / totalRel) * 100) : 0,
    }));

  const globalEvents = events.filter((e) => e.type === 'global_event' && e.year <= last.year);
  const regimeChangesCount = events.filter(
    (e) => e.type === 'regime_change' && e.year <= last.year
  ).length;
  const electionsCount = events.filter(
    (e) => e.type === 'election' && e.year <= last.year
  ).length;

  const topLineage =
    lineageReport && lineageReport.entries.length > 0
      ? [...lineageReport.entries].sort(
          (a, b) => b.livingDescendantsCount - a.livingDescendantsCount
        )[0]
      : null;

  return {
    scenarioId: scenario.id,
    scenarioNamePt: scenario.namePt,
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
    popStart: first.population,
    popEnd: last.population,
    popPeak,
    popPeakYear,
    popMin,
    popMinYear,
    gdpPerCapitaStart: Math.round(first.gdpPerCapita),
    gdpPerCapitaEnd: Math.round(last.gdpPerCapita),
    incomeGiniStart: Number(first.incomeGini.toFixed(2)),
    incomeGiniEnd: Number(last.incomeGini.toFixed(2)),
    wealthGiniStart: Number(first.wealthGini.toFixed(2)),
    wealthGiniEnd: Number(last.wealthGini.toFixed(2)),
    happinessStart: Number(first.avgHappiness.toFixed(1)),
    happinessEnd: Number(last.avgHappiness.toFixed(1)),
    healthStart: Number(first.avgHealth.toFixed(1)),
    healthEnd: Number(last.avgHealth.toFixed(1)),
    lifeExpectancyStart: Number(first.lifeExpectancy.toFixed(1)),
    lifeExpectancyEnd: Number(last.lifeExpectancy.toFixed(1)),
    tfrStart: Number(first.totalFertilityRate.toFixed(2)),
    tfrEnd: Number(last.totalFertilityRate.toFixed(2)),
    environmentStart: Math.round(first.environmentHealth),
    environmentEnd: Math.round(last.environmentHealth),
    legitimacyStart: Math.round(first.legitimacy * 100),
    legitimacyEnd: Math.round(last.legitimacy * 100),
    extremePovertyEnd: last.povertyCounts.extreme,
    unemploymentEnd: Math.round(last.unemploymentRate * 100),
    topReligionsEnd,
    globalEventsCount: globalEvents.length,
    globalEventHighlights: globalEvents.slice(0, 4).map((e) => `Ano ${e.year}: ${e.descriptionPt}`),
    regimeChangesCount,
    electionsCount,
    decreesAppliedCount,
    survivingLineagesCount: lineageReport ? lineageReport.survivingLineagesCount : null,
    totalLineagesCount: lineageReport ? lineageReport.entries.length : null,
    topLineageName: topLineage ? topLineage.founderName : null,
    topLineageDescendants: topLineage ? topLineage.livingDescendantsCount : null,
  };
}

export function formatDistrictsListPt(districts: ResidentialDistrictId[]): string {
  return districts.map((d) => DISTRICT_LABELS[d]).join(', ');
}

/**
 * Counts sentences in Portuguese text while ignoring thousands separators (e.g. "US$ 1.200")
 * and decimal dots (e.g. "2.5").
 */
export function countSentencesPt(text: string): number {
  const sanitized = text.trim().replace(/(\d)\.(\d)/g, '$1_$2');
  if (!sanitized) return 0;
  const parts = sanitized
    .split(/[.!?]+(?:\s+|$)/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
  return parts.length;
}
