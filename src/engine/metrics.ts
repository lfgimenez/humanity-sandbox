import { computeLivingCostIndex, SIMULATION_CONFIG } from './config';
import {
  baseFertilityRateForAge,
  computeAnnualDeathProbability,
  computeFertilityFactor,
  computeIndividualCareAccess,
  computeInfantDeathProbability,
  computePublicHealthAccess,
} from './demography';
import { getCityEnvironment } from './environments';
import { ECONOMY_PRESETS, GOVERNMENT_PRESETS } from './institutions';
import type { EventAggregatedEffects } from './events';
import type {
  ActiveChallengeState,
  ActiveRuler,
  CitizenStance,
  CityState,
  GlobalEventType,
  GovernmentModule,
  GroupHappinessSummary,
  HappinessBreakdown,
  Household,
  IncomeBracket,
  LegitimacyBreakdown,
  LineageEntry,
  LineageReport,
  OpinionLeaderSummary,
  Person,
  PersonStaticMeta,
  PersonYearSnapshot,
  PoliticalSpectrumSummary,
  Religion,
  ResidentialDistrictId,
  YearHighlights,
  YearMetrics,
} from './types';

/**
 * S-03: deaths from age 1 up to this age count as premature in the human-cost measure. Infant deaths stay
 * out because the infant mortality rate already counts them (S-01).
 */
export const PREMATURE_DEATH_AGE = 65;

export function computeGini(values: readonly number[]): number {
  const n = values.length;
  if (n <= 1) return 0;
  const sorted = [...values].map((v) => Math.max(0, v)).sort((a, b) => a - b);
  let sum = 0;
  for (let i = 0; i < n; i++) sum += sorted[i]!;
  if (sum <= 0) return 0;

  let weightedSum = 0;
  for (let i = 0; i < n; i++) {
    weightedSum += (2 * (i + 1) - n - 1) * sorted[i]!;
  }
  return Math.max(0, Math.min(1, weightedSum / (n * sum)));
}

export function classifyIncomeBracket(
  annualIncome: number,
  costIndex = 1,
  adultMedianIncome = 0,
  deprivation?: { homeless?: boolean; hunger?: number }
): IncomeBracket {
  if (deprivation?.homeless || (deprivation?.hunger ?? 0) >= 0.25) {
    return 'extreme';
  }
  const t = SIMULATION_CONFIG.economy.povertyThresholdsUsd;
  const scale = Math.max(0.5, costIndex);
  const extremeCap = Math.max(t.extremeMax * scale, adultMedianIncome * 0.25);
  const moderateCap = Math.max(t.moderateMax * scale, adultMedianIncome * 0.5);
  const middleCap = Math.max(t.middleMax * scale, adultMedianIncome * 1.8);
  if (annualIncome < extremeCap) return 'extreme';
  if (annualIncome <= moderateCap) return 'moderate';
  if (annualIncome <= middleCap) return 'middle';
  return 'high';
}

export function toPersonStaticMeta(p: Person): PersonStaticMeta {
  return {
    id: p.id,
    name: p.name,
    firstName: p.firstName,
    sex: p.sex,
    birthYear: p.birthYear,
    country: p.country,
    region: p.region,
    ethnicity: p.ethnicity,
    parentIds: [...p.parentIds],
    ancestorFounderIds: [...p.ancestorFounderIds],
    originalBio: p.originalBio,
    originalOccupation: p.originalOccupation,
  };
}

interface AgeBracketStats {
  health: number;
  hunger: number;
  fragility: number;
}

const LIFE_TABLE_BRACKETS = 23; // 0-4 .. 110+

function computeAgeBracketStats(livingPersons: Person[], year: number): AgeBracketStats[] {
  const counts = new Array<number>(LIFE_TABLE_BRACKETS).fill(0);
  const sumH = new Array<number>(LIFE_TABLE_BRACKETS).fill(0);
  const sumHung = new Array<number>(LIFE_TABLE_BRACKETS).fill(0);
  const sumFrag = new Array<number>(LIFE_TABLE_BRACKETS).fill(0);

  let totalH = 0;
  let totalHung = 0;
  let totalFrag = 0;
  for (const p of livingPersons) {
    const age = Math.max(0, year - p.birthYear);
    const b = Math.min(LIFE_TABLE_BRACKETS - 1, Math.floor(age / 5));
    counts[b]! += 1;
    sumH[b]! += p.health;
    sumHung[b]! += p.hunger;
    sumFrag[b]! += p.healthFragility;
    totalH += p.health;
    totalHung += p.hunger;
    totalFrag += p.healthFragility;
  }

  const pop = Math.max(1, livingPersons.length);
  const fallback: AgeBracketStats = {
    health: totalH / pop,
    hunger: totalHung / pop,
    fragility: totalFrag / pop,
  };

  const rawByBracket: Array<AgeBracketStats | null> = new Array(LIFE_TABLE_BRACKETS).fill(null);
  for (let b = 0; b < LIFE_TABLE_BRACKETS; b++) {
    const c = counts[b]!;
    if (c > 0) {
      rawByBracket[b] = {
        health: sumH[b]! / c,
        hunger: sumHung[b]! / c,
        fragility: sumFrag[b]! / c,
      };
    }
  }

  const result: AgeBracketStats[] = new Array(LIFE_TABLE_BRACKETS);
  for (let b = 0; b < LIFE_TABLE_BRACKETS; b++) {
    let lo = b - 1;
    while (lo >= 0 && !rawByBracket[lo]) lo--;
    let hi = b + 1;
    while (hi < LIFE_TABLE_BRACKETS && !rawByBracket[hi]) hi++;

    let prior: AgeBracketStats;
    const loStat = lo >= 0 ? rawByBracket[lo] : null;
    const hiStat = hi < LIFE_TABLE_BRACKETS ? rawByBracket[hi] : null;

    if (loStat && hiStat) {
      const t = (b - lo) / (hi - lo);
      prior = {
        health: loStat.health + (hiStat.health - loStat.health) * t,
        hunger: loStat.hunger + (hiStat.hunger - loStat.hunger) * t,
        fragility: loStat.fragility + (hiStat.fragility - loStat.fragility) * t,
      };
    } else if (loStat) {
      prior = {
        health: Math.max(20, loStat.health - (b - lo) * 2.5),
        hunger: loStat.hunger,
        fragility: loStat.fragility,
      };
    } else if (hiStat) {
      prior = { ...hiStat };
    } else {
      prior = { ...fallback };
    }

    const exact = rawByBracket[b];
    const c = counts[b]!;
    if (!exact) {
      result[b] = prior;
    } else if (c === 1) {
      // Gentle single-person stabilization against sparse bracket noise
      result[b] = {
        health: 0.72 * exact.health + 0.28 * prior.health,
        hunger: 0.72 * exact.hunger + 0.28 * prior.hunger,
        fragility: 0.72 * exact.fragility + 0.28 * prior.fragility,
      };
    } else {
      result[b] = exact;
    }
  }
  return result;
}

export function computeLifeExpectancy(
  livingPersons: Person[],
  city: CityState,
  eventEffects: EventAggregatedEffects,
  options?: {
    year?: number;
    activeEventTypes?: GlobalEventType[];
    updateCityHistory?: boolean;
    careAccessOverride?: number;
  }
): number {
  if (livingPersons.length === 0) return 0;

  const year = options?.year ?? 0;
  const isPandemic = options?.activeEventTypes?.includes('pandemic') ?? false;
  const currentBrackets = computeAgeBracketStats(livingPersons, year);

  let effectiveBrackets = currentBrackets;
  if (options?.updateCityHistory) {
    const prevList = (city.recentBracketStats5y ?? []).filter(
      (entry) => entry.year !== year && entry.year > year - 5 && entry.year <= year
    );
    const prevLatest = prevList.length > 0 ? prevList[prevList.length - 1]!.brackets : null;
    const smoothedCurrent = prevLatest
      ? currentBrackets.map((b, idx) => ({
          health: b.health,
          // Smooth acute year-to-year hunger spikes so period e0 tracks structural nutrition across 5+ years (M-08)
          hunger: prevLatest[idx]!.hunger + 0.07 * (b.hunger - prevLatest[idx]!.hunger),
          fragility: b.fragility,
        }))
      : currentBrackets;
    const nextList = [...prevList, { year, brackets: smoothedCurrent }];
    city.recentBracketStats5y = nextList;

    const n = nextList.length;
    effectiveBrackets = Array.from({ length: LIFE_TABLE_BRACKETS }, (_, b) => {
      let sh = 0;
      let shung = 0;
      let sfrag = 0;
      for (const item of nextList) {
        sh += item.brackets[b]!.health;
        shung += item.brackets[b]!.hunger;
        sfrag += item.brackets[b]!.fragility;
      }
      return {
        health: sh / n,
        hunger: shung / n,
        fragility: sfrag / n,
      };
    });
  }

  // Exclude annual non-pandemic event shock spikes from period life expectancy (M-08)
  const effectiveEventEffects: EventAggregatedEffects = isPandemic
    ? {
        ...eventEffects,
        mortalityMultiplier: 1 + Math.max(0, eventEffects.mortalityMultiplier - 1) * 0.45,
      }
    : {
        ...eventEffects,
        mortalityMultiplier: 1,
      };

  const careAccessRatio =
    options?.careAccessOverride ??
    Math.max(0.15, Math.min(1, city.healthBeds / Math.max(1, livingPersons.length * 0.14)));

  let surv = 1.0;
  let rawE0 = 0;
  for (let age = 0; age <= 110; age++) {
    const b = Math.min(LIFE_TABLE_BRACKETS - 1, Math.floor(age / 5));
    const stats = effectiveBrackets[b]!;
    const q = computeAnnualDeathProbability(
      age,
      stats.health,
      stats.hunger,
      city,
      effectiveEventEffects,
      stats.fragility,
      careAccessRatio
    );
    rawE0 += surv * (1 - 0.5 * q);
    surv *= 1 - q;
  }

  if (options?.updateCityHistory) {
    const prevList = (city.recentRawLifeExpectancies ?? []).filter(
      (entry) => entry.year !== year && entry.year > year - 5 && entry.year <= year
    );
    const lastSmoothed = prevList.length > 0 ? prevList[prevList.length - 1]!.value : rawE0;
    const smoothWeight = year === 0 ? 1 : 0.2;
    const smoothedE0 = lastSmoothed + (rawE0 - lastSmoothed) * smoothWeight;
    city.recentRawLifeExpectancies = [...prevList, { year, value: smoothedE0 }];
    return Number(smoothedE0.toFixed(2));
  }

  return Number(rawE0.toFixed(2));
}

export function computeTotalFertilityRate(
  year: number,
  livingPersons: Person[],
  households: Household[],
  city: CityState,
  gov: GovernmentModule,
  econId: YearMetrics['economyId'] = 'mixed_economy'
): number {
  const women15_49 = livingPersons.filter((p) => {
    const age = year - p.birthYear;
    return p.sex === 'F' && age >= 15 && age <= 49;
  });
  if (women15_49.length === 0) return 0;

  const avgIncome =
    livingPersons.reduce((s, p) => s + p.annualIncome, 0) / Math.max(1, livingPersons.length);
  const totalHousingCap = Math.max(
    1,
    city.districts.center.housingCapacity +
      city.districts.industrial.housingCapacity +
      city.districts.popular.housingCapacity +
      city.districts.upscale.housingCapacity +
      city.districts.agricultural.housingCapacity
  );
  const activeHouseholds = Math.max(1, households.filter((h) => h.memberIds.length > 0).length);
  const housingRatio = activeHouseholds / totalHousingCap;

  const effectiveGov = year === 0 ? GOVERNMENT_PRESETS.liberal_democracy : gov;
  const effectiveEconId = year === 0 ? 'mixed_economy' : econId;
  const costIndex = computeLivingCostIndex(city.technology, city.priceIndex, effectiveEconId);
  const infantSurvival10y = city.recentInfantSurvival10y ?? 0.985;
  const avgFactor =
    women15_49.reduce(
      (s, w) =>
        s +
        computeFertilityFactor(w, avgIncome, housingRatio, effectiveGov, {
          costIndex,
          infantSurvival10y,
        }),
      0
    ) / women15_49.length;

  const partneredCount = women15_49.filter((w) => w.partnerId !== null).length;
  const actualUnionShare = partneredCount / women15_49.length;
  const effectiveUnionShare = actualUnionShare;

  const effectiveUnpartneredMult = SIMULATION_CONFIG.fertility.unpartneredMultiplier;
  const unionMultiplier = effectiveUnionShare * 1.0 + (1 - effectiveUnionShare) * effectiveUnpartneredMult;

  let tfr = 0;
  for (const b of SIMULATION_CONFIG.fertility.baseRatesByAgeBracket) {
    const width = b.maxAge - b.minAge + 1;
    // Steady-state annual realization with 2-year postpartum birth spacing (lastBirthYear, M-10)
    const annualP = Math.max(0, Math.min(1, b.rate * avgFactor * unionMultiplier));
    const spacedRate = annualP / (1 + annualP);
    tfr += spacedRate * width;
  }
  tfr *= 1 + SIMULATION_CONFIG.fertility.twinsProbability;
  tfr *= getCityEnvironment(city.environmentId).fertilityMultiplier;
  tfr *= city.familyPolicyFertilityMultiplier ?? 1;

  return Number(tfr.toFixed(2));
}

export function captureYearSnapshots(
  year: number,
  persons: Person[],
  households: Household[],
  personStances?: Map<number, CitizenStance>
): PersonYearSnapshot[] {
  const hhMap = new Map<number, Household>(households.map((h) => [h.id, h]));

  return persons
    .filter((p) => p.alive || p.deathYear === year)
    .map((p) => {
      const hh = hhMap.get(p.householdId);
      const stance = personStances?.get(p.id);
      return {
        personId: p.id,
        year,
        age: year - p.birthYear,
        alive: p.alive,
        district: p.district,
        householdId: p.householdId,
        tileX: hh?.tileX ?? 24,
        tileY: hh?.tileY ?? 16,
        religion: p.religion,
        religiosity: Number(p.religiosity.toFixed(3)),
        education: p.education,
        health: Number(p.health.toFixed(2)),
        happiness: Number(p.happiness.toFixed(2)),
        annualIncome: Number(p.annualIncome.toFixed(2)),
        wealth: Number(p.wealth.toFixed(2)),
        roleTier: Number(p.roleTier.toFixed(3)),
        sector: p.sector,
        employed: p.employed,
        homeless: p.homeless,
        hunger: Number(p.hunger.toFixed(3)),
        maritalStatus: p.maritalStatus,
        partnerId: p.partnerId,
        stress: Number(p.stress.toFixed(2)),
        values: { ...p.values },
        ...(stance ? { challengeStance: stance } : {}),
        ...(p.hasPrivateShelter ? { hasPrivateShelter: true } : {}),
      };
    });
}

function computeHighlights(
  living: Person[],
  prevSnapshots: PersonYearSnapshot[] | undefined,
  leaders: OpinionLeaderSummary[]
): YearHighlights {
  const leadFigure = leaders[0] ?? null;
  if (!prevSnapshots || prevSnapshots.length === 0 || living.length === 0) {
    return { topRiser: null, topFaller: null, leadFigure };
  }

  const prevIncomeMap = new Map<number, number>();
  for (const s of prevSnapshots) {
    if (s.alive) prevIncomeMap.set(s.personId, s.annualIncome);
  }

  let bestRise: YearHighlights['topRiser'] = null;
  let worstDrop: YearHighlights['topFaller'] = null;
  const avgIncome =
    living.reduce((s, p) => s + p.annualIncome, 0) / Math.max(1, living.length);
  const deltaThreshold = Math.max(500, avgIncome * 0.08);

  for (const p of living) {
    const prevInc = prevIncomeMap.get(p.id);
    if (prevInc === undefined) continue;
    const delta = p.annualIncome - prevInc;
    if (delta > deltaThreshold && (!bestRise || delta > bestRise.deltaIncome)) {
      bestRise = {
        personId: p.id,
        name: p.name,
        deltaIncome: Number(delta.toFixed(2)),
        summaryPt: `${p.name} teve a maior ascensão de renda (+US$ ${Math.round(delta).toLocaleString('pt-BR')}).`,
      };
    }
    if (delta < -deltaThreshold && (!worstDrop || delta < worstDrop.deltaIncome)) {
      worstDrop = {
        personId: p.id,
        name: p.name,
        deltaIncome: Number(delta.toFixed(2)),
        summaryPt: `${p.name} sofreu a maior queda de renda (−US$ ${Math.round(Math.abs(delta)).toLocaleString('pt-BR')}).`,
      };
    }
  }

  return { topRiser: bestRise, topFaller: worstDrop, leadFigure };
}

export function computeYearMetrics(params: {
  fixedTotalFertilityRate?: number;
  year: number;
  persons: Person[];
  households: Household[];
  city: CityState;
  gov: GovernmentModule;
  econId: YearMetrics['economyId'];
  healthBudgetPerCapita?: number;
  gdp: number;
  births: number;
  immigrants?: number;
  deaths: number;
  infantDeaths: number;
  legitimacy: number;
  legitimacyBreakdown: LegitimacyBreakdown;
  happinessBreakdown: HappinessBreakdown;
  incomeGini: number;
  eventEffects: EventAggregatedEffects;
  activeEventTypes: YearMetrics['activeEventTypes'];
  opinionLeaders: OpinionLeaderSummary[];
  activeRuler: ActiveRuler | null;
  politicalSpectrum: PoliticalSpectrumSummary;
  activeChallenges?: ActiveChallengeState[];
  prevSnapshots?: PersonYearSnapshot[];
}): YearMetrics {
  const {
    year,
    persons,
    households,
    city,
    gov,
    econId,
    healthBudgetPerCapita,
    gdp,
    births,
    immigrants = 0,
    deaths,
    infantDeaths,
    legitimacy,
    legitimacyBreakdown,
    happinessBreakdown,
    incomeGini,
    eventEffects,
    activeEventTypes,
    opinionLeaders,
    activeRuler,
    politicalSpectrum,
    activeChallenges = [],
    prevSnapshots,
  } = params;

  const living = persons.filter((p) => p.alive);
  const pop = living.length;
  const activeHouseholdsCount = households.filter((h) => h.memberIds.length > 0).length;

  const povertyCounts: Record<IncomeBracket, number> = {
    extreme: 0,
    moderate: 0,
    middle: 0,
    high: 0,
  };
  const religionCounts: Record<Religion, number> = {
    cristianismo: 0,
    islamismo: 0,
    hinduísmo: 0,
    budismo: 0,
    'sem religião': 0,
    outras: 0,
  };

  let sumHealth = 0;
  let sumHappiness = 0;
  let sumEducation = 0;
  let sumStress = 0;
  let sumHunger = 0;
  let sumReligiosity = 0;
  let homelessCount = 0;
  let workforceCount = 0;
  let unemployedCount = 0;
  let informalCount = 0;

  let valAuth = 0;
  let valTrad = 0;
  let valColl = 0;
  let valNat = 0;
  let valPrag = 0;

  const hapByRel = new Map<string, { sum: number; count: number }>();
  const hapByEth = new Map<string, { sum: number; count: number }>();
  const hapBySex: Record<'M' | 'F', { sum: number; count: number }> = {
    M: { sum: 0, count: 0 },
    F: { sum: 0, count: 0 },
  };
  const hapByBracket: Record<IncomeBracket, { sum: number; count: number }> = {
    extreme: { sum: 0, count: 0 },
    moderate: { sum: 0, count: 0 },
    middle: { sum: 0, count: 0 },
    high: { sum: 0, count: 0 },
  };
  const hapByDistrict: Record<ResidentialDistrictId, { sum: number; count: number }> = {
    center: { sum: 0, count: 0 },
    industrial: { sum: 0, count: 0 },
    popular: { sum: 0, count: 0 },
    upscale: { sum: 0, count: 0 },
    agricultural: { sum: 0, count: 0 },
  };

  const wealths: number[] = [];
  const livingCostIndex = computeLivingCostIndex(city.technology, city.priceIndex, econId);
  const adultIncomes: number[] = [];
  for (const p of living) {
    if (year - p.birthYear >= 18) adultIncomes.push(Math.max(0, p.annualIncome));
  }
  adultIncomes.sort((a, b) => a - b);
  const adultMedianIncome =
    adultIncomes.length === 0
      ? 0
      : adultIncomes.length % 2 === 1
        ? adultIncomes[Math.floor(adultIncomes.length / 2)]!
        : (adultIncomes[adultIncomes.length / 2 - 1]! + adultIncomes[adultIncomes.length / 2]!) / 2;

  for (const p of living) {
    const age = year - p.birthYear;
    wealths.push(p.wealth);
    sumHealth += p.health;
    sumHappiness += p.happiness;
    sumEducation += p.education;
    sumStress += p.stress;
    sumHunger += p.hunger;
    sumReligiosity += p.religiosity;
    if (p.homeless) homelessCount += 1;

    religionCounts[p.religion] += 1;

    valAuth += p.values.authority;
    valTrad += p.values.tradition;
    valColl += p.values.collectivism;
    valNat += p.values.nationalism;
    valPrag += p.values.pragmatism;

    const bracket = classifyIncomeBracket(p.annualIncome, livingCostIndex, adultMedianIncome, {
      homeless: p.homeless,
      hunger: p.hunger,
    });
    if (age >= 18) {
      povertyCounts[bracket] += 1;
      hapByBracket[bracket].sum += p.happiness;
      hapByBracket[bracket].count += 1;
    }

    if (age >= 18 && age < 65) {
      workforceCount += 1;
      if (!p.employed) unemployedCount += 1;
      if (p.sector === 'informal') informalCount += 1;
    }

    const rEntry = hapByRel.get(p.religion) ?? { sum: 0, count: 0 };
    rEntry.sum += p.happiness;
    rEntry.count += 1;
    hapByRel.set(p.religion, rEntry);

    const eEntry = hapByEth.get(p.ethnicity) ?? { sum: 0, count: 0 };
    eEntry.sum += p.happiness;
    eEntry.count += 1;
    hapByEth.set(p.ethnicity, eEntry);

    hapBySex[p.sex].sum += p.happiness;
    hapBySex[p.sex].count += 1;

    hapByDistrict[p.district].sum += p.happiness;
    hapByDistrict[p.district].count += 1;
  }

  const avgOf = (x: { sum: number; count: number }) =>
    x.count > 0 ? Number((x.sum / x.count).toFixed(2)) : 0;

  const byReligionHappiness: Record<string, number> = {};
  for (const [k, v] of hapByRel.entries()) {
    byReligionHappiness[k] = avgOf(v);
  }

  const byEthnicityHappiness: Record<string, number> = {};
  for (const [k, v] of hapByEth.entries()) {
    byEthnicityHappiness[k] = avgOf(v);
  }

  const groupHappiness: GroupHappinessSummary = {
    byReligion: byReligionHappiness,
    byEthnicity: byEthnicityHappiness,
    bySex: {
      M: avgOf(hapBySex.M),
      F: avgOf(hapBySex.F),
    },
    byIncomeBracket: {
      extreme: avgOf(hapByBracket.extreme),
      moderate: avgOf(hapByBracket.moderate),
      middle: avgOf(hapByBracket.middle),
      high: avgOf(hapByBracket.high),
    },
    byDistrict: {
      center: avgOf(hapByDistrict.center),
      industrial: avgOf(hapByDistrict.industrial),
      popular: avgOf(hapByDistrict.popular),
      upscale: avgOf(hapByDistrict.upscale),
      agricultural: avgOf(hapByDistrict.agricultural),
    },
  };

  let careAccessForLifeTable = Math.max(0.15, Math.min(1, city.healthBeds / Math.max(1, pop * 0.14)));
  if (pop > 0 && healthBudgetPerCapita !== undefined) {
    const econModule = ECONOMY_PRESETS[econId];
    const costIdx = computeLivingCostIndex(city.technology, city.priceIndex, econId);
    const publicAccess = computePublicHealthAccess(pop, city, gov, healthBudgetPerCapita, costIdx);
    careAccessForLifeTable =
      living.reduce(
        (s, p) =>
          s +
          Math.max(
            0.15,
            Math.min(1, computeIndividualCareAccess(p, publicAccess, econModule.market, costIdx))
          ),
        0
      ) / pop;
  }

  const wealthGini = computeGini(wealths);
  const lifeExpectancy = computeLifeExpectancy(living, city, eventEffects, {
    year,
    activeEventTypes,
    updateCityHistory: true,
    careAccessOverride: careAccessForLifeTable,
  });

  // Track 10-year rolling mean age at death (captured before any lightMode dead-person pruning, M-08)
  let yearDeathAgeSum = 0;
  let yearDeathCount = 0;
  let prematureDeaths = 0;
  for (const p of persons) {
    if (!p.alive && p.deathYear === year) {
      const ageAtDeath = Math.max(0, year - p.birthYear);
      yearDeathAgeSum += ageAtDeath;
      yearDeathCount += 1;
      if (ageAtDeath >= 1 && ageAtDeath < PREMATURE_DEATH_AGE) prematureDeaths += 1;
    }
  }
  let dependents = 0;
  let workingAge = 0;
  for (const p of living) {
    const age = year - p.birthYear;
    if (age < 15 || age >= 65) dependents += 1;
    else workingAge += 1;
  }
  const dependencyRatio = workingAge > 0 ? Number((dependents / workingAge).toFixed(4)) : 0;
  const prevDeathHistory = (city.recentDeathAgeHistory ?? []).filter(
    (entry) => entry.year !== year && entry.year > year - 10 && entry.year <= year
  );
  const nextDeathHistory =
    year > 0 || yearDeathCount > 0
      ? [...prevDeathHistory, { year, sumAge: yearDeathAgeSum, count: yearDeathCount }]
      : prevDeathHistory;
  city.recentDeathAgeHistory = nextDeathHistory;
  const totalDeathAgeSum = nextDeathHistory.reduce((s, d) => s + d.sumAge, 0);
  const totalDeathAgeCount = nextDeathHistory.reduce((s, d) => s + d.count, 0);
  const meanAgeAtDeath =
    totalDeathAgeCount > 0 ? Number((totalDeathAgeSum / totalDeathAgeCount).toFixed(1)) : null;

  const totalFertilityRate =
    params.fixedTotalFertilityRate ??
    computeTotalFertilityRate(year, living, households, city, gov, econId);
  const highlights = computeHighlights(living, prevSnapshots, opinionLeaders);

  const safeDiv = (num: number, den: number) => (den > 0 ? num / den : 0);
  const effectiveGdp = pop > 0 ? gdp : 0;

  // Deterministic annual expected infant death risk q0 across living fertile women (or living population)
  let expectedQ0 = 0;
  if (pop > 0) {
    const women15_49 = living.filter((p) => {
      const age = year - p.birthYear;
      return p.sex === 'F' && age >= 15 && age <= 49;
    });
    const sample = women15_49.length > 0 ? women15_49 : living;
    const avgSampleHunger = sample.reduce((s, p) => s + p.hunger, 0) / sample.length;
    const homelessShare = sample.filter((p) => p.homeless).length / sample.length;
    let avgCareAccess = Math.max(0.15, Math.min(1, city.healthBeds / Math.max(1, pop * 0.14)));
    if (healthBudgetPerCapita !== undefined) {
      const econModule = ECONOMY_PRESETS[econId];
      const costIdx = computeLivingCostIndex(city.technology, city.priceIndex, econId);
      const publicAccess = computePublicHealthAccess(
        pop,
        city,
        gov,
        healthBudgetPerCapita,
        costIdx
      );
      avgCareAccess =
        sample.reduce(
          (s, p) =>
            s +
            Math.max(
              0.15,
              Math.min(1, computeIndividualCareAccess(p, publicAccess, econModule.market, costIdx))
            ),
          0
        ) / sample.length;
    }
    expectedQ0 = computeInfantDeathProbability(
      avgSampleHunger,
      avgCareAccess,
      homelessShare,
      city,
      eventEffects
    );
  }

  // Empirical-Bayes / credibility-smoothed 10-year moving average IMR (k = 200 births, M-10)
  const IMR_CREDIBILITY_K = 200;
  const prevInfantHistory = (city.recentInfantHistory10y ?? []).filter(
    (entry) => entry.year !== year && entry.year > year - 10 && entry.year <= year
  );
  const nextInfantHistory =
    year > 0 && pop > 0
      ? [...prevInfantHistory, { year, births, infantDeaths, expectedQ0 }]
      : prevInfantHistory;
  city.recentInfantHistory10y = nextInfantHistory;
  const totalBirths10y = nextInfantHistory.reduce((s, d) => s + d.births, 0);
  const totalInfantDeaths10y = nextInfantHistory.reduce((s, d) => s + d.infantDeaths, 0);
  const meanExpectedQ0_10y =
    nextInfantHistory.length > 0
      ? nextInfantHistory.reduce((s, d) => s + d.expectedQ0, 0) / nextInfantHistory.length
      : expectedQ0;
  const infantMortalityRate10y =
    pop === 0
      ? 0
      : totalBirths10y > 0
        ? Number(
            (
              ((totalInfantDeaths10y + IMR_CREDIBILITY_K * meanExpectedQ0_10y) /
                (totalBirths10y + IMR_CREDIBILITY_K)) *
              1000
            ).toFixed(2)
          )
        : Number((meanExpectedQ0_10y * 1000).toFixed(2));
  if (pop > 0) {
    city.recentInfantSurvival10y = Math.max(
      0.5,
      Math.min(1.0, 1 - infantMortalityRate10y / 1000)
    );
  }

  return {
    year,
    population: pop,
    householdsCount: activeHouseholdsCount,
    births,
    immigrants,
    deaths,
    infantDeaths,
    infantMortalityRate: infantMortalityRate10y,
    lifeExpectancy,
    meanAgeAtDeath,
    prematureDeaths,
    dependencyRatio,
    medianAdultIncome: Number(adultMedianIncome.toFixed(2)),
    subsistenceCostAdult: Number(
      (SIMULATION_CONFIG.economy.subsistenceCostAdult * livingCostIndex).toFixed(2)
    ),
    totalFertilityRate,
    gdp: Number(effectiveGdp.toFixed(2)),
    gdpPerCapita: Number(safeDiv(effectiveGdp, pop).toFixed(2)),
    incomeGini: Number(incomeGini.toFixed(4)),
    wealthGini: Number(wealthGini.toFixed(4)),
    povertyCounts,
    unemploymentRate: Number(safeDiv(unemployedCount, workforceCount).toFixed(4)),
    informalShare: Number(safeDiv(informalCount, workforceCount).toFixed(4)),
    underemploymentRate: Number(safeDiv(informalCount, workforceCount).toFixed(4)),
    homelessCount,
    priceIndex: Number(city.priceIndex.toFixed(4)),
    avgHunger: Number(safeDiv(sumHunger, pop).toFixed(4)),
    avgHealth: Number(safeDiv(sumHealth, pop).toFixed(2)),
    avgHappiness: Number(safeDiv(sumHappiness, pop).toFixed(2)),
    avgEducation: Number(safeDiv(sumEducation, pop).toFixed(3)),
    avgStress: Number(safeDiv(sumStress, pop).toFixed(2)),
    technology: Number(city.technology.toFixed(4)),
    capital: Number(city.capital.toFixed(2)),
    foodSupply: Number(city.food.toFixed(2)),
    foodDemand: Number(city.foodDemand.toFixed(2)),
    environmentHealth: Number(city.environmentHealth.toFixed(2)),
    soilFertility: Number(city.soilFertility.toFixed(3)),
    legitimacy: Number(legitimacy.toFixed(4)),
    governmentId: gov.id,
    economyId: econId,
    religionCounts,
    meanValues: {
      authority: Number(safeDiv(valAuth, pop).toFixed(4)),
      tradition: Number(safeDiv(valTrad, pop).toFixed(4)),
      collectivism: Number(safeDiv(valColl, pop).toFixed(4)),
      nationalism: Number(safeDiv(valNat, pop).toFixed(4)),
      pragmatism: Number(safeDiv(valPrag, pop).toFixed(4)),
    },
    meanReligiosity: Number(safeDiv(sumReligiosity, pop).toFixed(4)),
    groupHappiness,
    activeEventTypes,
    opinionLeaders,
    causalBreakdown: {
      legitimacy: legitimacyBreakdown,
      happiness: happinessBreakdown,
    },
    highlights,
    activeRuler,
    politicalSpectrum,
    activeChallenges: activeChallenges.map((c) => ({
      ...c,
      stanceCounts: { ...c.stanceCounts },
    })),
  };
}

/**
 * Computes survival, descendant count, and wealth evolution of the 100 original founder lineages.
 */
export function computeLineageReport(persons: Person[], year: number): LineageReport {
  const founders = persons
    .filter((p) => p.birthYear <= 0 && p.id <= 100)
    .sort((a, b) => a.id - b.id);
  const fCount = founders.length;
  const founderIndexById = new Map<number, number>();
  const byFounder = new Map<
    number,
    { livingCount: number; totalEver: number; totalWealth: number; sumHappiness: number }
  >();

  founders.forEach((f, idx) => {
    founderIndexById.set(f.id, idx);
    byFounder.set(f.id, { livingCount: 0, totalEver: 0, totalWealth: 0, sumHappiness: 0 });
  });

  const ancestryByPersonId = new Map<number, Float32Array>();
  const geneticSum = new Float64Array(fCount);
  const weightedWealth = new Float64Array(fCount);
  let totalGeneticMass = 0;

  const sortedPersons = [...persons].sort((a, b) => a.id - b.id);

  for (const p of sortedPersons) {
    for (const fid of p.ancestorFounderIds) {
      const entry = byFounder.get(fid);
      if (!entry) continue;
      entry.totalEver += 1;
      if (p.alive) {
        entry.livingCount += 1;
        entry.totalWealth += p.wealth;
        entry.sumHappiness += p.happiness;
      }
    }

    if (fCount === 0) continue;
    const vec = new Float32Array(fCount);
    const fIdx = founderIndexById.get(p.id);
    if (fIdx !== undefined) {
      vec[fIdx] = 1;
    } else {
      const parents = p.parentIds
        .map((pid) => ancestryByPersonId.get(pid))
        .filter((v): v is Float32Array => Boolean(v));
      if (parents.length >= 2) {
        const va = parents[0]!;
        const vb = parents[1]!;
        for (let k = 0; k < fCount; k++) {
          vec[k] = 0.5 * va[k]! + 0.5 * vb[k]!;
        }
      } else if (parents.length === 1) {
        vec.set(parents[0]!);
      } else if (p.ancestorFounderIds.length > 0) {
        const share = 1 / p.ancestorFounderIds.length;
        for (const fid of p.ancestorFounderIds) {
          const k = founderIndexById.get(fid);
          if (k !== undefined) vec[k] = share;
        }
      }
    }
    ancestryByPersonId.set(p.id, vec);

    if (p.alive) {
      let personSum = 0;
      for (let k = 0; k < fCount; k++) {
        const w = vec[k]!;
        if (w > 0) {
          geneticSum[k] += w;
          weightedWealth[k] += w * p.wealth;
          personSum += w;
        }
      }
      totalGeneticMass += personSum;
    }
  }

  const entries: LineageEntry[] = founders.map((f, idx) => {
    const stat = byFounder.get(f.id)!;
    const gSum = geneticSum[idx] ?? 0;
    const gShare = totalGeneticMass > 0 ? Number(((gSum / totalGeneticMass) * 100).toFixed(2)) : 0;
    const wWealth = weightedWealth[idx] ?? 0;
    return {
      founderId: f.id,
      founderName: f.name,
      founderCountry: f.country,
      founderIncomeBracket: classifyIncomeBracket(f.annualIncome),
      livingDescendantsCount: stat.livingCount,
      totalDescendantsEver: stat.totalEver,
      extinct: stat.livingCount === 0,
      totalLivingWealth: Number(stat.totalWealth.toFixed(2)),
      meanHappiness:
        stat.livingCount > 0 ? Number((stat.sumHappiness / stat.livingCount).toFixed(2)) : 0,
      geneticSharePct: gShare,
      equivalentLivingDescendants: Number(gSum.toFixed(1)),
      weightedLivingWealth: Number(wWealth.toFixed(2)),
    };
  });

  const survivingLineagesCount = entries.filter((e) => !e.extinct).length;
  return {
    year,
    survivingLineagesCount,
    extinctLineagesCount: entries.length - survivingLineagesCount,
    entries,
  };
}

export { baseFertilityRateForAge };
