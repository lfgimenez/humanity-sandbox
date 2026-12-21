import { generateCulturalName, type ParentNameInfo } from '../data/nameGenerator';
import { assignHouseholdTile } from './cityLayout';
import { computeLivingCostIndex, SIMULATION_CONFIG } from './config';
import { getCityEnvironment } from './environments';
import type { EventAggregatedEffects } from './events';
import {
  addNewbornToHousehold,
  handleMemberDeathInHousehold,
  mergeHouseholdsOnMarriage,
  splitHouseholdOnDivorce,
  syncDistrictHousingCountsAndHomeless,
} from './households';
import type { SeededPRNG } from './prng';
import type {
  CityState,
  EconomicPresetId,
  EconomicSystemModule,
  GovernmentModule,
  Household,
  Person,
  Religion,
  ReligiousPolicyModule,
  ResidentialDistrictId,
  SimulationEvent,
} from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function ageBaseCeiling(age: number): number {
  const hCfg = SIMULATION_CONFIG.health;
  if (age <= 25) return hCfg.youngAdultBaseCeiling;
  const at50 = hCfg.youngAdultBaseCeiling - 25 * hCfg.midLifeSlopePerYear;
  if (age <= 50) return hCfg.youngAdultBaseCeiling - (age - 25) * hCfg.midLifeSlopePerYear;
  const at75 = at50 - 25 * hCfg.lateMidSlopePerYear;
  if (age <= 75) return at50 - (age - 50) * hCfg.lateMidSlopePerYear;
  return Math.max(hCfg.ageCeilingFloor, at75 - (age - 75) * hCfg.elderSlopePerYear);
}

/**
 * Age weight for medical & technological mortality reduction (M-09):
 * 1.0 up to age 5, linear decay to 0.7 at age 15..60, linear decay to 0.2 at age 90+.
 */
export function computeMedicalAgeWeight(age: number): number {
  if (age <= 5) return 1.0;
  if (age < 15) return 1.0 - ((age - 5) / 10) * 0.3;
  if (age <= 60) return 0.7;
  if (age < 90) return 0.7 - ((age - 60) / 30) * 0.5;
  return 0.2;
}

/**
 * Computes public health care coverage & funding index in [0, 1.3] (shared by health & reproduction).
 */
export function computePublicHealthAccess(
  livingCount: number,
  city: CityState,
  gov: GovernmentModule,
  healthBudgetPerCapita: number,
  costIdx: number
): number {
  if (livingCount <= 0) return 0;
  const bedCoverage = clamp(city.healthBeds / (livingCount * 0.14), 0.25, 1.3);
  const refHealthCost = 1400 * costIdx;
  const healthRatio = Math.max(0, healthBudgetPerCapita) / Math.max(1, refHealthCost);
  const healthFundingAccess = clamp(
    (healthRatio / (0.55 + healthRatio)) * 1.15 * (0.4 + 0.6 * gov.stateCapacity),
    0,
    1
  );
  return healthFundingAccess * bedCoverage;
}

/**
 * Computes an individual's effective healthcare access level in [0, 1.45].
 */
export function computeIndividualCareAccess(
  person: Pick<Person, 'annualIncome' | 'wealth'>,
  publicHealthAccess: number,
  econMarket: number,
  costIdx: number
): number {
  const privateAccess =
    econMarket *
    clamp((person.annualIncome + person.wealth * 0.05) / (18000 * costIdx), 0, 1) *
    0.65;
  return clamp(publicHealthAccess + privateAccess, 0, 1.45);
}

/**
 * M-10 infant mortality q0 (age < 1):
 * q0 = q0_ref * exp(a * hunger + b * (1 - careAccess) + c * homeless) * medicalFactor,
 * bounded strictly to [3‰, 150‰].
 */
export function computeInfantDeathProbability(
  hunger: number,
  careAccess: number,
  homeless: boolean | number,
  city: CityState,
  eventEffects?: EventAggregatedEffects
): number {
  const m = SIMULATION_CONFIG.mortality;
  const h = clamp(hunger, 0, 1);
  const access = clamp(careAccess, 0.15, 1.0);
  const homelessFactor =
    typeof homeless === 'boolean' ? (homeless ? 1 : 0) : clamp(homeless, 0, 1);
  const techExcess = Math.max(0, city.technology - 1);
  const techMortalityFactor = clamp(
    1 / (1 + techExcess * m.techMortalityReductionCoeff),
    m.minTechMortalityFactor,
    1.0
  );
  const rawMedReduction = Math.max(0, 1 - city.medicalMortalityMultiplier * techMortalityFactor);
  // Age weight at age < 1 is strictly 1.0; congenital/perinatal floor keeps modern frontier ~4.25‰ within [3‰, 150‰]
  const medicalFactor = Math.max(0.25, 1 - rawMedReduction * access * computeMedicalAgeWeight(0));
  const eventMult = eventEffects ? Math.max(0.5, eventEffects.mortalityMultiplier) : 1.0;
  const raw =
    m.infantBaseRate *
    Math.exp(
      m.infantHungerCoeff * h +
        m.infantCareLackCoeff * (1 - access) +
        m.infantHomelessCoeff * homelessFactor
    ) *
    medicalFactor *
    eventMult;
  return clamp(raw, m.infantMinRate, m.infantMaxRate);
}

export function baseMortalityRate(age: number): number {
  const m = SIMULATION_CONFIG.mortality;
  if (age < 1) return m.infantBaseRate;
  if (age <= 4) return m.toddlerBaseRate;
  if (age <= 14) return m.childBaseRate;
  return m.adultGompertzCoeff * Math.exp(m.adultGompertzExp * age);
}

export function computeAnnualDeathProbability(
  age: number,
  health: number,
  hunger: number,
  city: CityState,
  eventEffects: EventAggregatedEffects,
  healthFragility: number,
  careAccessRatio = 1.0,
  homeless = false
): number {
  if (age < 1) {
    return computeInfantDeathProbability(hunger, careAccessRatio, homeless, city, eventEffects);
  }
  const m = SIMULATION_CONFIG.mortality;
  const base = baseMortalityRate(age);
  // Health enters as deviation from expected baseline at this age (single age channel, M-09)
  const expectedHealth = ageBaseCeiling(age);
  const healthDeviation = expectedHealth - health;
  const healthFactor = clamp(1 + healthDeviation / 54, m.healthFactorMin, m.healthFactorMax);

  let eventMult = eventEffects.mortalityMultiplier;
  if (eventMult > 1.2 && (age >= 60 || healthFragility > 0.6)) {
    eventMult *= 1.25;
  }

  const techExcess = Math.max(0, city.technology - 1);
  const techMortalityFactor = clamp(
    1 / (1 + techExcess * m.techMortalityReductionCoeff),
    m.minTechMortalityFactor,
    1.0
  );

  // Effective medical/tech reduction requires hospital access and decays with biological age
  const effectiveAccess = clamp(careAccessRatio, 0.15, 1.0);
  const rawCombinedMedTech = city.medicalMortalityMultiplier * techMortalityFactor;
  const rawMedReduction = Math.max(0, 1 - rawCombinedMedTech);
  const effectiveMedTechFactor =
    1 - rawMedReduction * effectiveAccess * computeMedicalAgeWeight(age);

  // Environment enters solely via p.health (runHealthStep); hunger enters solely via hungerExcess (M-09)
  const baselineDeath = base * healthFactor * eventMult * effectiveMedTechFactor;

  // Starvation / acute malnutrition excess mortality is not discounted by medicine/technology
  const hungerExcess =
    hunger > 0.05
      ? base * m.hungerMortalityMultiplier * hunger +
        Math.pow(Math.max(0, hunger - 0.15), 1.6) * 0.22
      : 0;

  return clamp(baselineDeath + hungerExcess, 0, m.maxAnnualMortalityProb);
}

/**
 * Step 6: Education (Section 4.6)
 */
export function runEducationStep(
  year: number,
  persons: Person[],
  city: CityState,
  gov: GovernmentModule,
  econ: EconomicSystemModule,
  educationBudgetPerStudent: number,
  prng: SeededPRNG
): void {
  const living = persons.filter((p) => p.alive);
  let remainingSeats = city.schoolSeats;
  const costIdx = computeLivingCostIndex(city.technology, city.priceIndex, econ.id);
  const refEduCostPerStudent = 3800 * costIdx;
  const eduRatio = Math.max(0, educationBudgetPerStudent) / Math.max(1, refEduCostPerStudent);
  const eduFundingAccess = clamp(
    (eduRatio / (0.55 + eduRatio)) * 1.15 * (0.45 + 0.55 * gov.stateCapacity),
    0,
    1
  );
  const avgWealth = Math.max(
    1000,
    living.reduce((s, p) => s + Math.max(0, p.wealth), 0) / Math.max(1, living.length)
  );

  const children = living.filter((p) => {
    const age = year - p.birthYear;
    return age >= 6 && age <= 17 && p.education < 3;
  });

  children.sort((a, b) => {
    const egalitarian = (gov.redistribution + gov.educationSpending + econ.planning) / 3;
    const scoreA =
      egalitarian * (1 - clamp(a.wealth / (avgWealth * 2), 0, 1.5)) +
      (1 - egalitarian) * Math.log1p(Math.max(0, a.wealth) / Math.max(100, avgWealth * 0.05)) * 0.15;
    const scoreB =
      egalitarian * (1 - clamp(b.wealth / (avgWealth * 2), 0, 1.5)) +
      (1 - egalitarian) * Math.log1p(Math.max(0, b.wealth) / Math.max(100, avgWealth * 0.05)) * 0.15;
    return scoreB !== scoreA ? scoreB - scoreA : a.id - b.id;
  });

  for (const child of children) {
    if (remainingSeats <= 0) break;
    remainingSeats -= 1;
    const age = year - child.birthYear;
    const targetLevel = age <= 10 ? 1 : age <= 14 ? 2 : 3;
    if (child.education < targetLevel) {
      child.educationProgress += 0.03 + 0.48 * eduFundingAccess + 0.06 * econ.market;
      if (child.educationProgress >= 1) {
        child.education = Math.min(3, child.education + 1);
        child.educationProgress = 0;
      }
    }
  }

  if (remainingSeats > 0) {
    const adults = living.filter((p) => {
      const age = year - p.birthYear;
      return age >= 18 && age <= 32 && p.education >= 2 && p.education < 5;
    });
    for (const adult of adults) {
      if (remainingSeats <= 0) break;
      const canAffordPrivateTuition = adult.annualIncome > 12000 * costIdx;
      const prob = clamp(
        0.015 +
          0.24 * eduFundingAccess +
          (canAffordPrivateTuition ? 0.07 * econ.market : 0),
        0,
        0.36
      );
      if (prng.chance(prob)) {
        remainingSeats -= 1;
        adult.educationProgress +=
          0.12 + 0.48 * eduFundingAccess + (canAffordPrivateTuition ? 0.08 * econ.market : 0);
        if (adult.educationProgress >= 1) {
          adult.education = Math.min(5, adult.education + 1);
          adult.educationProgress = 0;
        }
      }
    }
  }
}

/**
 * Updates homeless status based on household housing capacity per district.
 */
export function updateHousingAndHomelessStatus(
  households: Household[],
  persons: Person[],
  city: CityState
): void {
  syncDistrictHousingCountsAndHomeless(households, persons, city);
}

export interface OpenPopulationInput {
  population: number;
  /** Highest population of the last `peakWindowYears` years. */
  recentPeakPopulation: number;
  unemploymentRate: number;
  avgHunger: number;
  /** Median adult income over adult subsistence cost (1 = subsistence). */
  incomeToSubsistence: number;
  security: number;
  civilLiberty: number;
  /** Internal conflict or a challenge in its impact phase. */
  threatened: boolean;
}

/**
 * F-05 (Pacote K): expected settlers per year under an open population. Zero when there is hunger above
 * the cutoff or a threat; otherwise attractiveness (jobs, income, security, liberty) times a flow made of
 * chain migration (a share of the population, zero by default) and room left by people lost against the
 * recent peak (capped per year).
 */
export function computeOpenPopulationInflow(input: OpenPopulationInput): number {
  const cfg = SIMULATION_CONFIG.migration.openPopulation;
  if (input.population <= 0 || input.threatened || input.avgHunger >= cfg.hungerCutoff) return 0;
  const attractiveness = clamp(
    0.35 * (1 - clamp(input.unemploymentRate / 0.25, 0, 1)) +
      0.25 * clamp((input.incomeToSubsistence - 1) / 2, 0, 1) +
      0.2 * clamp(input.security, 0, 1) +
      0.2 * clamp(input.civilLiberty, 0, 1),
    0,
    1
  );
  const hungerDamping = 1 - input.avgHunger / cfg.hungerCutoff;
  // Room is the share of people lost against the recent peak: empty homes, fields and jobs of a town that
  // shrank. A growing city has no room term, so the open population does not change its trajectory.
  const loss = clamp(1 - input.population / Math.max(1, input.recentPeakPopulation), 0, 1);
  const room = cfg.roomCapPerYear * clamp(loss / cfg.fullRoomLoss, 0, 1);
  return attractiveness * hungerDamping * (cfg.baseRate * input.population + room);
}

/**
 * Optional deterministic annual immigration (M-05): disabled by default (immigrationPerYear = 0).
 */
export function applyAnnualImmigration(
  year: number,
  persons: Person[],
  households: Household[],
  city: CityState,
  immigrationPerYear: number,
  nextPersonIdRef: { value: number },
  nextHouseholdIdRef: { value: number },
  logs: SimulationEvent[],
  prng: SeededPRNG
): number {
  const rate = Math.max(0, immigrationPerYear);
  if (rate <= 0) return 0;

  const whole = Math.floor(rate);
  const frac = rate - whole;
  const count = whole + (frac > 0 && prng.chance(frac) ? 1 : 0);
  if (count <= 0) return 0;

  const living = persons.filter((p) => p.alive);
  if (living.length === 0) return 0;

  const resDistricts: ResidentialDistrictId[] = [
    'popular',
    'industrial',
    'center',
    'agricultural',
    'upscale',
  ];
  const avgEdu = living.reduce((s, p) => s + p.education, 0) / living.length;
  const avgIncome = living.reduce((s, p) => s + p.annualIncome, 0) / living.length;

  for (let i = 0; i < count; i++) {
    const template = prng.pick(living);
    const sex = prng.chance(0.5) ? 'F' : 'M';
    const age = prng.int(20, 35);
    const { fullName, firstName } = generateCulturalName(
      prng,
      sex,
      template.country,
      template.region,
      template.religion,
      []
    );

    const openDistrict =
      resDistricts.find(
        (d) => city.districts[d].householdsCount < city.districts[d].housingCapacity
      ) ?? 'popular';
    const distState = city.districts[openDistrict];
    const hid = nextHouseholdIdRef.value++;
    const tile = assignHouseholdTile(openDistrict, hid, prng);
    const pid = nextPersonIdRef.value++;
    const isHomeless = distState.householdsCount >= distState.housingCapacity;

    const immigrant: Person = {
      id: pid,
      name: fullName,
      firstName,
      sex,
      birthYear: year - age,
      alive: true,
      deathYear: null,
      deathCause: null,
      country: template.country,
      region: template.region,
      district: openDistrict,
      householdId: hid,
      ethnicity: template.ethnicity,
      religion: template.religion,
      religiosity: clamp(prng.range(0.15, 0.85), 0.05, 0.95),
      education: clamp(Math.round(avgEdu + prng.range(-0.6, 0.6)), 0, 5),
      educationProgress: 0,
      health: prng.range(72, 88),
      happiness: 60,
      annualIncome: 0,
      wealth: Math.round(Math.max(200, avgIncome * 0.25)),
      roleTier: 1.0,
      sector: 'none',
      employed: false,
      homeless: isHomeless,
      hunger: 0,
      maritalStatus: 'single',
      partnerId: null,
      parentIds: [],
      childrenIds: [],
      ancestorFounderIds: [],
      values: {
        tradition: clamp(template.values.tradition + prng.range(-0.35, 0.35), -1, 1),
        collectivism: clamp(template.values.collectivism + prng.range(-0.35, 0.35), -1, 1),
        authority: clamp(template.values.authority + prng.range(-0.35, 0.35), -1, 1),
        nationalism: clamp(template.values.nationalism + prng.range(-0.35, 0.35), -1, 1),
        pragmatism: clamp(template.values.pragmatism + prng.range(-0.35, 0.35), -1, 1),
      },
      engagement: prng.range(0.25, 0.7),
      conscientiousness: prng.range(0.35, 0.8),
      riskPropensity: prng.range(0.35, 0.8),
      healthFragility: prng.range(0.08, 0.35),
      stress: 18,
      ties: [],
      originalBio: 'Imigrante recém-chegado à cidade.',
      originalOccupation: 'imigrante',
    };

    persons.push(immigrant);
    households.push({
      id: hid,
      district: openDistrict,
      memberIds: [pid],
      headId: pid,
      homeless: isHomeless,
      tileX: tile.tileX,
      tileY: tile.tileY,
    });
    distState.householdsCount += 1;
  }

  logs.push({
    year,
    type: 'migration',
    district: 'popular',
    descriptionPt: `Imigração anual trouxe ${count} novo${count === 1 ? '' : 's'} habitante${count === 1 ? '' : 's'} à cidade.`,
  });

  return count;
}

/**
 * Step 7: Health & Stress (Section 4.7)
 */
export function runHealthStep(
  year: number,
  persons: Person[],
  city: CityState,
  gov: GovernmentModule,
  econ: EconomicSystemModule,
  healthBudgetPerCapita: number,
  eventEffects: EventAggregatedEffects
): void {
  const hCfg = SIMULATION_CONFIG.health;
  const living = persons.filter((p) => p.alive);
  if (living.length === 0) return;

  const costIdx = computeLivingCostIndex(city.technology, city.priceIndex, econ.id);
  const publicHealthAccess = computePublicHealthAccess(
    living.length,
    city,
    gov,
    healthBudgetPerCapita,
    costIdx
  );

  const envBaseLinear =
    city.environmentHealth < 55 ? ((55 - city.environmentHealth) / 55) * 2.2 : 0;
  const envCollapseExtra =
    city.environmentHealth < 25
      ? Math.pow((25 - city.environmentHealth) / 25, 1.5) * 5.5
      : 0;
  const envPenaltyBase = envBaseLinear + envCollapseExtra;
  const greenStressDividend =
    econ.circularEconomy
      ? clamp(Math.log1p(Math.max(0, city.technology - 1)) * 3.8, 0, 10)
      : 0;

  for (const p of living) {
    const age = year - p.birthYear;

    const targetStress = clamp(
      14 +
        p.hunger * 45 +
        (p.homeless ? 22 : 0) +
        (!p.employed && age >= 18 && age < 65 ? 18 : 0) +
        (1 - city.security) * 25 +
        gov.repression * 14 +
        eventEffects.stressAdd -
        greenStressDividend,
      0,
      100
    );
    p.stress = clamp(0.6 * p.stress + 0.4 * targetStress, 0, 100);

    const careLevel = computeIndividualCareAccess(p, publicHealthAccess, econ.market, costIdx);
    const careBonus = (careLevel - hCfg.careAccessCenter) * hCfg.careAccessScale;
    const districtEnvPenalty = p.district === 'industrial' ? envPenaltyBase * 1.6 : envPenaltyBase;

    // Single-channel causality (M-09): technology/medicine and hunger act strictly through mortality channels
    const targetHealth = clamp(
      ageBaseCeiling(age) +
        careBonus -
        p.healthFragility * hCfg.fragilityTargetPenalty -
        p.stress * hCfg.stressTargetWeight -
        districtEnvPenalty * hCfg.envTargetPenaltyMultiplier -
        (p.homeless ? hCfg.homelessTargetPenalty : 0),
      hCfg.targetMin,
      hCfg.targetMax
    );

    const rate = targetHealth < p.health ? hCfg.declineRate : hCfg.recoveryRate;
    const acuteShock =
      (p.homeless ? 3.5 : 0) +
      (eventEffects.mortalityMultiplier > 1.2 ? (eventEffects.mortalityMultiplier - 1) * 5 : 0);

    p.health = clamp(p.health + (targetHealth - p.health) * rate - acuteShock, 0, 100);
  }
}

export interface DeceasedRecord {
  person: Person;
  partnerIdAtDeath: number | null;
}

/**
 * Step 8: Mortality (Section 4.8)
 */
export function runMortalityStep(
  year: number,
  persons: Person[],
  households: Household[],
  city: CityState,
  eventEffects: EventAggregatedEffects,
  logs: SimulationEvent[],
  prng: SeededPRNG,
  careContext?: {
    gov: GovernmentModule;
    econMarket: number;
    econId: EconomicPresetId;
    healthBudgetPerCapita: number;
  }
): { deaths: number; infantDeaths: number; newlyDeceased: DeceasedRecord[] } {
  const byId = new Map<number, Person>();
  for (const p of persons) {
    if (p.alive) byId.set(p.id, p);
  }
  const hhById = new Map<number, Household>(households.map((h) => [h.id, h]));

  let deaths = 0;
  let infantDeaths = 0;
  const newlyDeceased: DeceasedRecord[] = [];
  const careAccessRatio = clamp(city.healthBeds / Math.max(1, byId.size * 0.14), 0.15, 1.0);
  const costIdx = careContext
    ? computeLivingCostIndex(city.technology, city.priceIndex, careContext.econId)
    : 1.0;
  const publicHealthAccess = careContext
    ? computePublicHealthAccess(
        byId.size,
        city,
        careContext.gov,
        careContext.healthBudgetPerCapita,
        costIdx
      )
    : careAccessRatio;

  for (const p of persons) {
    if (!p.alive) continue;
    const age = year - p.birthYear;
    const personCareAccess = careContext
      ? clamp(
          computeIndividualCareAccess(p, publicHealthAccess, careContext.econMarket, costIdx),
          0.15,
          1.0
        )
      : careAccessRatio;
    const prob = computeAnnualDeathProbability(
      age,
      p.health,
      p.hunger,
      city,
      eventEffects,
      p.healthFragility,
      personCareAccess,
      p.homeless
    );

    // M-20: direct deaths from an impact; a private shelter cuts the risk to 30%.
    const directRisk = (eventEffects.directDeathRisk ?? 0) * (p.hasPrivateShelter ? 0.3 : 1);
    const totalProb = directRisk > 0 ? 1 - (1 - prob) * (1 - directRisk) : prob;
    if (prng.chance(totalProb)) {
      const partnerIdAtDeath = p.partnerId;
      p.alive = false;
      p.deathYear = year;
      p.deathCause =
        directRisk > prob
          ? 'catástrofe'
          : p.hunger > 0.5
          ? 'desnutrição'
          : eventEffects.mortalityMultiplier > 1.3
            ? 'crise/epidemia'
            : age >= 70
              ? 'causas naturais'
              : 'doença';
      p.employed = false;
      p.sector = 'none';
      byId.delete(p.id);

      if (partnerIdAtDeath !== null) {
        const partner = byId.get(partnerIdAtDeath);
        if (partner && partner.alive) {
          partner.partnerId = null;
          partner.maritalStatus = 'widowed';
        }
        p.partnerId = null;
      }

      handleMemberDeathInHousehold(year, p, households, persons, prng, byId, hhById);

      deaths += 1;
      if (age < 1) infantDeaths += 1;
      newlyDeceased.push({ person: p, partnerIdAtDeath });

      logs.push({
        year,
        type: 'death',
        personId: p.id,
        district: p.district,
        descriptionPt: `${p.name} faleceu aos ${age} anos (${p.deathCause}).`,
        metadata: { age, cause: p.deathCause },
      });
    }
  }

  return { deaths, infantDeaths, newlyDeceased };
}

function valuesDistance(a: Person['values'], b: Person['values']): number {
  const d =
    Math.abs(a.authority - b.authority) +
    Math.abs(a.tradition - b.tradition) +
    Math.abs(a.collectivism - b.collectivism) +
    Math.abs(a.nationalism - b.nationalism);
  return d / 8;
}

const BLOCKED_FAMILY_WORDS = [
  'irmão',
  'irmã',
  'avó',
  'avô',
  'neta',
  'neto',
  'filho',
  'filha',
  'mãe',
  'pai',
] as const;

export function areCloseBloodRelatives(a: Person, b: Person): boolean {
  if (a.parentIds.includes(b.id) || a.childrenIds.includes(b.id)) return true;
  if (b.parentIds.includes(a.id) || b.childrenIds.includes(a.id)) return true;
  // Share any parent -> siblings / half-siblings
  for (const pid of a.parentIds) {
    if (b.parentIds.includes(pid)) return true;
  }
  // Explicit family tie (siblings, grandparents/grandchildren)
  for (const t of a.ties) {
    if (t.targetId === b.id && t.category === 'family') {
      const rel = t.relation.toLowerCase();
      if (BLOCKED_FAMILY_WORDS.some((w) => rel.includes(w))) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Step 9: Marriages & Divorces (Section 4.9)
 */
export function runFamiliesStep(
  year: number,
  persons: Person[],
  households: Household[],
  gov: GovernmentModule,
  relPolicy: ReligiousPolicyModule,
  nextHouseholdIdRef: { value: number },
  logs: SimulationEvent[],
  prng: SeededPRNG,
  city?: CityState
): void {
  const fCfg = SIMULATION_CONFIG.family;
  const byId = new Map<number, Person>();
  for (const p of persons) {
    if (p.alive) byId.set(p.id, p);
  }
  const hhById = new Map<number, Household>(households.map((h) => [h.id, h]));

  // Divorces first
  const processedPairs = new Set<string>();
  for (const p of persons) {
    if (!p.alive || p.maritalStatus !== 'married' || p.partnerId === null) continue;
    const partner = byId.get(p.partnerId);
    if (!partner) continue;
    const key = p.id < partner.id ? `${p.id}-${partner.id}` : `${partner.id}-${p.id}`;
    if (processedPairs.has(key)) continue;
    processedPairs.add(key);

    const avgStress = (p.stress + partner.stress) / 200;
    const unempPenalty = (!p.employed ? 0.5 : 0) + (!partner.employed ? 0.5 : 0);
    const valDiff = valuesDistance(p.values, partner.values);
    const avgReligiosity = (p.religiosity + partner.religiosity) / 2;
    const normRestraint = (gov.religiousInfluence + (1 - relPolicy.tolerance)) * 0.35;

    const divorceProb = clamp(
      fCfg.baseDivorceProbability *
        (1 + 1.4 * avgStress + 0.8 * unempPenalty + 1.2 * Math.max(0, valDiff - 0.25)) *
        clamp(1 - 0.5 * avgReligiosity - normRestraint, 0.2, 1.2),
      0.002,
      0.18
    );

    if (prng.chance(divorceProb)) {
      p.maritalStatus = 'divorced';
      partner.maritalStatus = 'divorced';
      p.partnerId = null;
      partner.partnerId = null;

      // Remove spousal tie to avoid polluting social/inheritance records
      p.ties = p.ties.filter(
        (t) => !(t.targetId === partner.id && (t.relation === 'marido' || t.relation === 'esposa'))
      );
      partner.ties = partner.ties.filter(
        (t) => !(t.targetId === p.id && (t.relation === 'marido' || t.relation === 'esposa'))
      );

      splitHouseholdOnDivorce(partner, households, nextHouseholdIdRef, prng, hhById);

      logs.push({
        year,
        type: 'divorce',
        personId: p.id,
        relatedPersonId: partner.id,
        district: p.district,
        descriptionPt: `${p.name} e ${partner.name} se divorciaram.`,
      });
    }
  }

  // Marriages / unions (18 to 50 years old)
  const eligibleMen: Person[] = [];
  const eligibleWomen: Person[] = [];

  for (const p of persons) {
    if (!p.alive) continue;
    const age = year - p.birthYear;
    if (age < fCfg.marriageMinAge || age > fCfg.marriageMaxAge) continue;
    if (p.maritalStatus === 'married' || p.partnerId !== null) continue;
    if (p.sex === 'M') eligibleMen.push(p);
    else eligibleWomen.push(p);
  }

  prng.shuffle(eligibleWomen);
  const takenIds = new Set<number>();

  let marriageHousingMult = 1.0;
  if (city) {
    const activeHouseholds = households.filter((h) => h.memberIds.length > 0).length;
    const totalHousingCap =
      city.districts.center.housingCapacity +
      city.districts.industrial.housingCapacity +
      city.districts.popular.housingCapacity +
      city.districts.upscale.housingCapacity +
      city.districts.agricultural.housingCapacity;
    const housingOccupancy = activeHouseholds / Math.max(1, totalHousingCap);
    if (housingOccupancy > 0.92) {
      marriageHousingMult = clamp(1 - (housingOccupancy - 0.92) * 2.5, 0.2, 1.0);
    }
  }

  for (const woman of eligibleWomen) {
    if (takenIds.has(woman.id)) continue;
    if (!prng.chance(fCfg.baseMarriageProbability * marriageHousingMult)) continue;

    const womanAge = year - woman.birthYear;
    const womanTies = new Set(woman.ties.map((t) => t.targetId));

    let bestPartner: Person | null = null;
    let bestScore = -1;

    const totalMen = eligibleMen.length;
    const scanLimit = Math.min(totalMen, 48);
    const startIdx = totalMen > 48 ? prng.int(0, totalMen - 1) : 0;

    for (let idx = 0; idx < scanLimit; idx++) {
      const man = eligibleMen[(startIdx + idx) % totalMen]!;
      if (takenIds.has(man.id)) continue;
      if (areCloseBloodRelatives(woman, man)) continue;

      const sameDistrict = man.district === woman.district;
      const hasTie = womanTies.has(man.id);
      const sameSector = man.sector !== 'none' && man.sector === woman.sector;

      if (
        man.religion !== woman.religion &&
        relPolicy.tolerance < 0.35 &&
        gov.religiousInfluence > 0.5
      ) {
        if (prng.chance(0.75)) continue;
      }

      const manAge = year - man.birthYear;
      const ageDiff = Math.abs(womanAge - manAge);
      const maxAgeDiff = 16;
      if (ageDiff > maxAgeDiff) continue;

      const avgCoupleReligiosity = (woman.religiosity + man.religiosity) / 2;
      const relWeight = 0.12 + 0.18 * Math.max(avgCoupleReligiosity, gov.religiousInfluence * 0.6);

      let compat = 0.32;
      if (sameDistrict) compat += 0.16;
      else if (!hasTie && !sameSector) compat -= 0.05; // inter-district encounters are rarer
      if (hasTie) compat += 0.16;
      if (sameSector) compat += 0.08;
      if (man.religion === woman.religion) compat += relWeight;
      if (man.ethnicity === woman.ethnicity) compat += 0.12;
      compat += (1 - ageDiff / maxAgeDiff) * 0.2;
      compat += (1 - valuesDistance(man.values, woman.values)) * 0.19;
      compat += (1 - Math.abs(man.education - woman.education) / 5) * 0.14;
      compat += prng.range(-0.08, 0.08);

      if (compat > bestScore) {
        bestScore = compat;
        bestPartner = man;
      }
    }

    const minMatchScore = 0.48;
    if (bestPartner && bestScore >= minMatchScore) {
      takenIds.add(woman.id);
      takenIds.add(bestPartner.id);
      woman.maritalStatus = 'married';
      bestPartner.maritalStatus = 'married';
      woman.partnerId = bestPartner.id;
      bestPartner.partnerId = woman.id;

      woman.ties.push({
        targetId: bestPartner.id,
        relation: 'esposa',
        category: 'family',
        strength: 0.9,
      });
      bestPartner.ties.push({
        targetId: woman.id,
        relation: 'marido',
        category: 'family',
        strength: 0.9,
      });

      mergeHouseholdsOnMarriage(woman, bestPartner, households, byId, nextHouseholdIdRef, prng, hhById);

      logs.push({
        year,
        type: 'marriage',
        personId: woman.id,
        relatedPersonId: bestPartner.id,
        district: woman.district,
        descriptionPt: `${woman.name} e ${bestPartner.name} formaram união.`,
      });
    }
  }
}

export function baseFertilityRateForAge(age: number): number {
  for (const b of SIMULATION_CONFIG.fertility.baseRatesByAgeBracket) {
    if (age >= b.minAge && age <= b.maxAge) return b.rate;
  }
  return 0;
}

export function computeCarryingCapacity(
  year: number,
  city: CityState,
  households: Household[],
  living: Person[]
): {
  foodCapacity: number;
  housingCapacityPeople: number;
  carryingCapacityK: number;
  avgHouseholdSize: number;
} {
  const ecoCfg = SIMULATION_CONFIG.economy;
  const pop = living.length;
  const totalFoodNeed = living.reduce(
    (s, p) =>
      s + (year - p.birthYear < 18 ? ecoCfg.childFoodUnitRequirement : ecoCfg.adultFoodUnitRequirement),
    0
  );
  const avgNeedPerCapita = pop > 0 ? totalFoodNeed / pop : ecoCfg.adultFoodUnitRequirement;
  const foodCapacity = avgNeedPerCapita > 0 ? city.food / avgNeedPerCapita : 0;

  const totalHousing =
    city.districts.center.housingCapacity +
    city.districts.industrial.housingCapacity +
    city.districts.popular.housingCapacity +
    city.districts.upscale.housingCapacity +
    city.districts.agricultural.housingCapacity;
  const activeHouseholds = households.filter((h) => h.memberIds.length > 0).length;
  const avgHouseholdSize =
    activeHouseholds > 0 && pop > 0 ? Math.max(1.5, pop / activeHouseholds) : 2.5;
  const housingCapacityPeople = totalHousing * avgHouseholdSize;

  return {
    foodCapacity,
    housingCapacityPeople,
    carryingCapacityK: Math.min(foodCapacity, housingCapacityPeople),
    avgHouseholdSize,
  };
}

export interface FamilyPolicyInput {
  population: number;
  /** Reference population: the peak, decayed by `familyPolicyReferenceDecayPerYear` per year (E3a). */
  recentPeakPopulation: number;
  gov: Pick<GovernmentModule, 'redistribution' | 'stateCapacity' | 'corruption' | 'stateless'>;
}

/**
 * P2-18b: fertility multiplier from the family policy response to population decline. A growing city or a
 * stateless society gets 1. A shrinking city gets up to 1 + `familyPolicyMaxBoost`, scaled by the state's
 * welfare commitment (redistribution × state capacity × (1 − corruption)) and by the loss against the
 * recent peak.
 */
export function computeFamilyPolicyFertilityMultiplier(input: FamilyPolicyInput): number {
  const fCfg = SIMULATION_CONFIG.fertility;
  if (input.population <= 0 || input.gov.stateless) return 1;
  const w = fCfg.familyPolicyRedistributionWeight;
  const commitment = clamp(
    input.gov.stateCapacity * (1 - input.gov.corruption) * (1 - w + w * input.gov.redistribution),
    0,
    1
  );
  const loss = clamp(1 - input.population / Math.max(1, input.recentPeakPopulation), 0, 1);
  const response = clamp(loss / fCfg.familyPolicyFullLoss, 0, 1);
  return 1 + fCfg.familyPolicyMaxBoost * commitment * response;
}

export interface FertilityContextOptions {
  costIndex?: number;
  infantSurvival10y?: number;
}

export function computeFertilityFactor(
  woman: Person,
  avgIncome: number,
  _housingRatio: number,
  gov: GovernmentModule,
  options?: FertilityContextOptions
): number {
  const fCfg = SIMULATION_CONFIG.fertility;

  // 1) Female schooling (1.0 at edu=0 down to 0.35 at edu=5; early transition + secondary stability + tertiary floor)
  const eduNorm = clamp(woman.education / 5, 0, 1);
  const eduRaw =
    0.98 / (1 + Math.exp(-10.2 * (eduNorm - 0.178))) + 0.02 * Math.pow(eduNorm, 6);
  const eduMin = 0.98 / (1 + Math.exp(10.2 * 0.178)); // eduNorm = 0
  const eduMax = 0.98 / (1 + Math.exp(-10.2 * 0.822)) + 0.02; // eduNorm = 1
  const eduProgress = clamp((eduRaw - eduMin) / (eduMax - eduMin), 0, 1);
  const eduEffect = clamp(1 - 0.65 * eduProgress, 0.35, 1.0);

  // 2) Real income per capita (logistic demographic transition curve on deflated USD)
  const costIdx = Math.max(0.5, options?.costIndex ?? 1.0);
  const realAvgIncome = Math.max(300, avgIncome / costIdx);
  const logRealInc = Math.log10(realAvgIncome);
  const incomeEffect = 0.93 + 0.21 / (1 + Math.exp(4.2 * (logRealInc - 3.0)));

  // 3) 10-year infant survival rate (higher child mortality raises insurance fertility)
  const infantSurvival10y = clamp(options?.infantSurvival10y ?? 0.985, 0.5, 1.0);
  const infantSurvivalEffect = clamp(1 + 3.0 * Math.max(0, 0.985 - infantSurvival10y), 1.0, 1.55);

  // 4) Religiosity & confessional norm effect (bounded to prevent runaway divergence)
  const religionEffect =
    (0.99 + 0.04 * woman.religiosity) * (1 + gov.religiousInfluence * 0.015);

  // 5) Non-thermostat physiological/deprivation constraints
  const foodEffect = Math.max(
    0,
    1 - 1.1 * woman.hunger - Math.max(0, woman.hunger - 0.25) * 0.8
  );
  const healthEffect = woman.health < 45 ? clamp(woman.health / 45, 0, 1) : 1.0;
  const stressEffect = 1 - 0.22 * (woman.stress / 100);
  const homelessEffect = woman.homeless ? 0.45 : 1.0;

  const raw =
    eduEffect *
    incomeEffect *
    infantSurvivalEffect *
    religionEffect *
    foodEffect *
    healthEffect *
    stressEffect *
    homelessEffect *
    fCfg.fertilityCalibrationMultiplier;

  return clamp(raw, fCfg.minFertilityFactor, fCfg.maxFertilityFactor);
}

/**
 * Step 10: Reproduction (Section 4.10)
 */
export function runReproductionStep(
  year: number,
  persons: Person[],
  households: Household[],
  city: CityState,
  gov: GovernmentModule,
  nextPersonIdRef: { value: number },
  logs: SimulationEvent[],
  prng: SeededPRNG,
  econOrId: EconomicPresetId | EconomicSystemModule = 'mixed_economy',
  healthBudgetPerCapita = 0
): {
  births: number;
  infantDeaths: number;
  maternalDeaths: number;
  maternalDeceased: DeceasedRecord[];
} {
  const fCfg = SIMULATION_CONFIG.fertility;
  const living = persons.filter((p) => p.alive);
  const careAccessRatio = clamp(city.healthBeds / Math.max(1, living.length * 0.14), 0.15, 1.0);
  const econMarket = typeof econOrId === 'string' ? 0.5 : econOrId.market;
  const hasPublicContext = typeof econOrId !== 'string';
  const costIndex = computeLivingCostIndex(city.technology, city.priceIndex, econOrId);
  const publicHealthAccess = hasPublicContext
    ? computePublicHealthAccess(living.length, city, gov, healthBudgetPerCapita, costIndex)
    : careAccessRatio;
  const byId = new Map<number, Person>();
  for (const p of living) byId.set(p.id, p);
  const hhById = new Map<number, Household>(households.map((h) => [h.id, h]));

  const avgIncome =
    living.length > 0 ? living.reduce((s, p) => s + p.annualIncome, 0) / living.length : 5000;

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

  let births = 0;
  let infantDeaths = 0;
  let maternalDeaths = 0;
  const maternalDeceased: DeceasedRecord[] = [];

  const envFertilityMult =
    getCityEnvironment(city.environmentId).fertilityMultiplier *
    (city.familyPolicyFertilityMultiplier ?? 1);
  const effectiveUnpartneredMult = fCfg.unpartneredMultiplier;
  const infantSurvival10y = city.recentInfantSurvival10y ?? 0.985;

  for (const woman of living) {
    if (woman.sex !== 'F') continue;
    // Biological postpartum birth spacing via lastBirthYear (M-10)
    if (
      woman.lastBirthYear !== null &&
      woman.lastBirthYear !== undefined &&
      year - woman.lastBirthYear < 2
    ) {
      continue;
    }
    const age = year - woman.birthYear;
    const baseRate = baseFertilityRateForAge(age);
    if (baseRate <= 0) continue;

    const factor = computeFertilityFactor(woman, avgIncome, housingRatio, gov, {
      costIndex,
      infantSurvival10y,
    });
    const partnerMult = woman.partnerId !== null ? 1.0 : effectiveUnpartneredMult;
    const pBirth = clamp(baseRate * factor * partnerMult * envFertilityMult, 0, 1);

    if (!prng.chance(pBirth)) continue;

    woman.lastBirthYear = year;
    const motherCareAccess = hasPublicContext
      ? clamp(
          computeIndividualCareAccess(woman, publicHealthAccess, econMarket, costIndex),
          0.15,
          1.0
        )
      : careAccessRatio;

    const father = woman.partnerId !== null ? byId.get(woman.partnerId) ?? null : null;
    const numBabies = prng.chance(fCfg.twinsProbability) ? 2 : 1;

    for (let b = 0; b < numBabies; b++) {
      const sex = prng.chance(0.5) ? 'M' : 'F';
      const parentInfos: ParentNameInfo[] = father
        ? [
            { fullName: woman.name, country: woman.country, region: woman.region, religion: woman.religion },
            { fullName: father.name, country: father.country, region: father.region, religion: father.religion },
          ]
        : [{ fullName: woman.name, country: woman.country, region: woman.region, religion: woman.religion }];
      const { fullName, firstName } = generateCulturalName(
        prng,
        sex,
        woman.country,
        woman.region,
        woman.religion,
        parentInfos
      );

      let ethnicity = woman.ethnicity;
      if (father && father.ethnicity !== woman.ethnicity) {
        ethnicity = 'mista';
      }

      const avgParentReligiosity = father
        ? (woman.religiosity + father.religiosity) / 2
        : woman.religiosity;
      // M-19: inheritance follows the parents' religiosity and schooling and the regime's
      // religious influence; there is no fixed minimum loss per generation.
      const avgParentEducation = father ? (woman.education + father.education) / 2 : woman.education;
      const inheritProb = clamp(
        0.72 + 0.45 * avgParentReligiosity - 0.025 * avgParentEducation + 0.2 * gov.religiousInfluence,
        0.3,
        0.98
      );

      let religion: Religion = 'sem religião';
      if (prng.chance(inheritProb)) {
        // M-19: a clandestine faith is passed on at home.
        religion =
          father && prng.chance(0.45)
            ? (father.privateReligion ?? father.religion)
            : (woman.privateReligion ?? woman.religion);
      }

      const cCfg = SIMULATION_CONFIG.culture;
      const avgVal = (a: number, bv: number) =>
        clamp(0.88 * ((a + bv) / 2) + prng.normalApprox(0, cCfg.inheritanceValueNoiseStd), -1, 1);
      const singleVal = (a: number) =>
        clamp(0.88 * a + prng.normalApprox(0, cCfg.inheritanceSingleParentNoiseStd), -1, 1);
      const childValues = father
        ? {
            authority: avgVal(woman.values.authority, father.values.authority),
            tradition: avgVal(woman.values.tradition, father.values.tradition),
            collectivism: avgVal(woman.values.collectivism, father.values.collectivism),
            nationalism: avgVal(woman.values.nationalism, father.values.nationalism),
            pragmatism: clamp(
              0.84 * ((woman.values.pragmatism + father.values.pragmatism) / 2) +
                0.16 * 0.5 +
                prng.normalApprox(0, 0.18),
              0,
              1
            ),
          }
        : {
            authority: singleVal(woman.values.authority),
            tradition: singleVal(woman.values.tradition),
            collectivism: singleVal(woman.values.collectivism),
            nationalism: singleVal(woman.values.nationalism),
            pragmatism: clamp(
              0.84 * woman.values.pragmatism + 0.16 * 0.5 + prng.normalApprox(0, 0.18),
              0,
              1
            ),
          };

      const fragilityBase = father
        ? (woman.healthFragility + father.healthFragility) / 2
        : woman.healthFragility;

      const founderSet = new Set<number>(woman.ancestorFounderIds);
      if (father) {
        for (const fid of father.ancestorFounderIds) founderSet.add(fid);
      }

      const newbornId = nextPersonIdRef.value++;
      const initialBabyHealth = clamp(
        82 - woman.hunger * 15 - (woman.homeless ? 10 : 0) + prng.range(-5, 5),
        45,
        98
      );
      const parentTierMean = father ? (woman.roleTier + father.roleTier) / 2 : woman.roleTier;
      // M-22: the entry-tier noise is a seeded draw (it used to be a hash of the id, identical in every seed).
      const tierSeedFrac = prng.next();
      const entryRoleTier = clamp(
        (0.45 * parentTierMean + 0.55 * 1.0) * Math.exp((tierSeedFrac - 0.5) * 1.25),
        SIMULATION_CONFIG.economy.roleTierMin,
        2.9
      );

      const newborn: Person = {
        id: newbornId,
        name: fullName,
        firstName,
        sex,
        birthYear: year,
        alive: true,
        deathYear: null,
        deathCause: null,
        country: woman.country,
        region: woman.region,
        district: woman.district,
        householdId: woman.householdId,
        ethnicity,
        religion,
        religiosity:
          religion === 'sem religião'
            ? 0.05
            : clamp((woman.religiosity + (father?.religiosity ?? woman.religiosity)) / 2, 0.1, 0.95),
        education: 0,
        educationProgress: 0,
        health: initialBabyHealth,
        happiness: 75,
        annualIncome: 0,
        wealth: 0,
        roleTier: Number(entryRoleTier.toFixed(3)),
        sector: 'none',
        employed: false,
        homeless: woman.homeless,
        hunger: woman.hunger * 0.5,
        maritalStatus: 'single',
        partnerId: null,
        parentIds: father ? [woman.id, father.id] : [woman.id],
        childrenIds: [],
        lastBirthYear: null,
        ancestorFounderIds: [...founderSet],
        values: childValues,
        // M-04: engagement inherited from the parents, with noise
        engagement: clamp(
          (woman.engagement + (father?.engagement ?? woman.engagement)) / 2 +
            prng.fork('engajamento', newbornId).normalApprox(0, 0.1),
          0.02,
          0.98
        ),
        conscientiousness: clamp(
          (woman.conscientiousness + (father?.conscientiousness ?? 0.5)) / 2 + prng.range(-0.1, 0.1),
          0.05,
          0.98
        ),
        riskPropensity: clamp(prng.range(0.15, 0.85), 0.05, 0.98),
        healthFragility: clamp(fragilityBase + prng.normalApprox(0, 0.1), 0.05, 0.95),
        stress: 10,
        ties: [
          { targetId: woman.id, relation: 'filho(a)', category: 'family', strength: 0.9 },
          ...(father
            ? [{ targetId: father.id, relation: 'filho(a)', category: 'family' as const, strength: 0.9 }]
            : []),
        ],
        originalBio: `Nascido(a) no ano ${year} em ${city.districts[woman.district].namePt}.`,
        originalOccupation: 'criança',
      };

      woman.childrenIds.push(newbornId);
      woman.ties.push({
        targetId: newbornId,
        relation: 'mãe',
        category: 'family',
        strength: 0.9,
      });
      if (father) {
        father.childrenIds.push(newbornId);
        father.ties.push({
          targetId: newbornId,
          relation: 'pai',
          category: 'family',
          strength: 0.9,
        });
      }

      addNewbornToHousehold(woman, newborn, households, hhById);

      const neonatalDeathProb = computeInfantDeathProbability(
        newborn.hunger,
        motherCareAccess,
        woman.homeless,
        city
      );
      if (prng.chance(neonatalDeathProb)) {
        newborn.alive = false;
        newborn.deathYear = year;
        newborn.deathCause = 'mortalidade infantil';
        infantDeaths += 1;
        handleMemberDeathInHousehold(year, newborn, households, persons, prng, byId, hhById);
      } else {
        byId.set(newbornId, newborn);
      }

      persons.push(newborn);
      births += 1;

      logs.push({
        year,
        type: 'birth',
        personId: newbornId,
        relatedPersonId: woman.id,
        district: woman.district,
        descriptionPt: `Nasceu ${newborn.name}, filho(a) de ${woman.name}${father ? ` e ${father.name}` : ''}.`,
      });
    }

    // Draw maternal mortality AFTER birth registration so maternal death never cancels childbirth (M-10)
    const maternalHealthFactor = clamp(1 + (ageBaseCeiling(age) - woman.health) / 54, 0.3, 3.5);
    const maternalMedFactor =
      1 - Math.max(0, 1 - city.medicalMortalityMultiplier) * clamp(motherCareAccess, 0.15, 1.0);
    const maternalRisk =
      SIMULATION_CONFIG.mortality.maternalBaseRisk *
      maternalHealthFactor *
      (1 + woman.hunger) *
      maternalMedFactor;
    if (prng.chance(maternalRisk)) {
      const partnerIdAtDeath = woman.partnerId;
      woman.alive = false;
      woman.deathYear = year;
      woman.deathCause = 'complicações no parto';
      woman.employed = false;
      woman.sector = 'none';
      byId.delete(woman.id);
      if (partnerIdAtDeath !== null) {
        const partner = byId.get(partnerIdAtDeath);
        if (partner) {
          partner.partnerId = null;
          partner.maritalStatus = 'widowed';
        }
        woman.partnerId = null;
      }
      handleMemberDeathInHousehold(year, woman, households, persons, prng, byId, hhById);
      maternalDeaths += 1;
      maternalDeceased.push({ person: woman, partnerIdAtDeath });
      logs.push({
        year,
        type: 'death',
        personId: woman.id,
        district: woman.district,
        descriptionPt: `${woman.name} faleceu no parto aos ${age} anos.`,
      });
    }
  }

  return { births, infantDeaths, maternalDeaths, maternalDeceased };
}

export interface InheritanceStepResult {
  deathsWealthTotal: number;
  deathsDebtWrittenOff: number;
  inheritanceTax: number;
  inheritanceToHeirs: number;
  heirlessEstateToTreasury: number;
}

/**
 * Step 11: Inheritance (Section 4.11) — uses exact partnerIdAtDeath to avoid ex-spouse payout bug,
 * tracks debts explicitly, and routes heirless estates to the treasury rather than creating capital (M-12).
 */
export function runInheritanceStep(
  newlyDeceased: DeceasedRecord[],
  persons: Person[],
  city: CityState,
  gov: GovernmentModule,
  econ: EconomicSystemModule
): InheritanceStepResult {
  const result: InheritanceStepResult = {
    deathsWealthTotal: 0,
    deathsDebtWrittenOff: 0,
    inheritanceTax: 0,
    inheritanceToHeirs: 0,
    heirlessEstateToTreasury: 0,
  };
  if (newlyDeceased.length === 0) return result;

  const byId = new Map<number, Person>();
  for (const p of persons) {
    if (p.alive) byId.set(p.id, p);
  }

  const inheritanceTaxRate =
    econ.privateProperty <= 0.05
      ? 1.0
      : econ.privateProperty > 0.2
        ? clamp(SIMULATION_CONFIG.economy.inheritanceTaxBaseRate * (0.4 + 1.2 * gov.taxRate), 0, 0.7)
        : gov.stateCapacity <= 0.05 && gov.taxRate === 0
          ? 0
          : 0.85;

  for (const { person: deceased, partnerIdAtDeath } of newlyDeceased) {
    if (deceased.wealth < 0) {
      result.deathsDebtWrittenOff += -deceased.wealth;
      deceased.wealth = 0;
      continue;
    }
    const estate = deceased.wealth;
    if (estate <= 0) continue;
    deceased.wealth = 0;
    result.deathsWealthTotal += estate;

    const tax = estate * inheritanceTaxRate;
    const netEstate = estate - tax;
    city.treasury += tax;
    result.inheritanceTax += tax;

    if (netEstate <= 0) continue;

    const livingSpouse = partnerIdAtDeath !== null ? byId.get(partnerIdAtDeath) : undefined;
    const livingChildren = deceased.childrenIds
      .map((cid) => byId.get(cid))
      .filter((c): c is Person => Boolean(c));

    if (livingSpouse && livingChildren.length > 0) {
      livingSpouse.wealth += netEstate * 0.5;
      const childShare = (netEstate * 0.5) / livingChildren.length;
      for (const c of livingChildren) c.wealth += childShare;
      result.inheritanceToHeirs += netEstate;
    } else if (livingSpouse) {
      livingSpouse.wealth += netEstate;
      result.inheritanceToHeirs += netEstate;
    } else if (livingChildren.length > 0) {
      const childShare = netEstate / livingChildren.length;
      for (const c of livingChildren) c.wealth += childShare;
      result.inheritanceToHeirs += netEstate;
    } else if (econ.privateProperty > 0.3) {
      const familyIds = new Set<number>();
      for (const pid of deceased.parentIds) {
        if (byId.has(pid)) familyIds.add(pid);
      }
      for (const tie of deceased.ties) {
        if (tie.category === 'family' && byId.has(tie.targetId)) {
          const rel = tie.relation.toLowerCase();
          if (
            rel === 'marido' ||
            rel === 'esposa' ||
            rel === 'cônjuge' ||
            rel === 'conjuge' ||
            rel === 'spouse'
          ) {
            continue;
          }
          familyIds.add(tie.targetId);
        }
      }
      if (familyIds.size > 0) {
        const share = netEstate / familyIds.size;
        for (const fid of [...familyIds].sort((a, b) => a - b)) {
          byId.get(fid)!.wealth += share;
        }
        result.inheritanceToHeirs += netEstate;
      } else {
        city.treasury += netEstate;
        result.heirlessEstateToTreasury += netEstate;
      }
    } else {
      city.treasury += netEstate;
      result.heirlessEstateToTreasury += netEstate;
    }
  }

  return result;
}
