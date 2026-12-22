import { computeEffectiveEconomyTech, computeLivingCostIndex, SIMULATION_CONFIG } from './config';
import { getCityEnvironment } from './environments';
import type { EventAggregatedEffects } from './events';
import { computeInstitutionalEfficiency, ECONOMY_PRESETS, GOVERNMENT_PRESETS } from './institutions';
import { computeGini } from './metrics';
import type { SeededPRNG } from './prng';
import type {
  CityState,
  EconomicSystemModule,
  FormalSector,
  GovernmentModule,
  Household,
  Person,
  ReligiousPolicyModule,
  ProductiveSector,
  SimulationEvent,
} from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * P2-19: incentive cost of very high taxation. Returns 1 up to the threshold and falls with the
 * square of the excess rate, weighted by the market share of the economy and by the room to evade
 * (civil liberty minus repression). Moderate taxes keep
 * their full benefit (public capital, schooling, health); confiscatory taxes shrink output.
 */
export function computeTaxDistortionMult(gov: GovernmentModule, econ: EconomicSystemModule): number {
  const { taxDistortionThreshold, taxDistortionStrength } = SIMULATION_CONFIG.economy;
  const excess = Math.max(0, gov.taxRate - taxDistortionThreshold);
  if (excess <= 0) return 1;
  // Workers respond to the tax wedge by cutting effort or moving off the books. Both need a
  // market to exit into and room to evade (civil liberty net of repression). Where labor is
  // compelled, that cost already sits in the repression drag of institutional efficiency.
  const exitWeight =
    clamp(econ.market ?? 0, 0, 1) * clamp((gov.civilLiberty ?? 0) - (gov.repression ?? 0), 0, 1);
  return clamp(1 - taxDistortionStrength * exitWeight * excess * excess, 0.5, 1);
}

/**
 * Diminishing technological returns near the frontier, preventing unbounded exponential runaway
 * over multi-century horizons while keeping century-scale dynamics intact.
 */
export function computeTechFrontierDamping(technology: number): number {
  const excess = Math.max(0, technology - 1);
  const ultraFrontier = Math.pow(Math.max(0, technology - 4) * 0.32, 2.0);
  return 1 / (1 + excess * SIMULATION_CONFIG.economy.techFrontierDamping + ultraFrontier);
}

/**
 * Scales technological innovation and adoption capacity by average adult/population schooling.
 */
export function computeHumanCapitalTechFactor(avgEducation: number): number {
  return clamp(0.12 + 0.88 * clamp(avgEducation / 3.6, 0, 1), 0.12, 1.0);
}

function workerProductivityFactor(p: Person): number {
  return (1 + 0.5 * (p.education / 5)) * (0.5 + 0.5 * (p.health / 100));
}

function computeTargetSectorJobs(
  city: CityState,
  gov: GovernmentModule,
  econ: EconomicSystemModule,
  maxFormalJobs: number,
  pop: number,
  statelessMarket: boolean
): { minAgri: number; targetAgri: number; targetInd: number; targetSvc: number } {
  const foodPerFarmerEst = Math.max(
    1,
    city.foodPerFarmerBase * city.technology * computeSoilYieldFactor(city.soilFertility) * econ.productiveEfficiency
  );
  const foodAgriFloor = statelessMarket
    ? 0
    : Math.ceil((city.foodDemand * 1.15) / foodPerFarmerEst);
  const minAgri = Math.max(6, foodAgriFloor, Math.ceil(pop * 0.12));
  const institutionalModernization = clamp(gov.stateCapacity * 1.45, 0.08, 1);
  const modernShare = clamp((city.technology - 1) / 8, 0, 1) * institutionalModernization;
  const desiredAgriShare =
    gov.stateless && !statelessMarket ? 0.65 : 0.42 - 0.22 * modernShare;
  const targetAgri = Math.max(
    minAgri,
    Math.round(maxFormalJobs * desiredAgriShare)
  );
  const nonAgri = Math.max(0, maxFormalJobs - targetAgri);
  const targetInd = Math.max(3, Math.round(nonAgri * 0.48));
  const targetSvc = Math.max(3, nonAgri - targetInd);
  return { minAgri, targetAgri, targetInd, targetSvc };
}

/**
 * Computes soil fertility from environmental health and biome ceiling using the canonical annual formula (M-11).
 */
export function computeSoilFertilityFromEnvironment(
  environmentHealth: number,
  maxSoilFertility: number
): number {
  const biomeSoilScale = maxSoilFertility / 1.05;
  return clamp(
    Number(((0.58 + 0.47 * (environmentHealth / 100)) * biomeSoilScale).toFixed(3)),
    0.05,
    maxSoilFertility
  );
}

/** M-19: share of a minority worker's labor income withheld under religious intolerance. */
export function religiousWageDiscrimination(person: Person, relPolicy?: ReligiousPolicyModule): number {
  if (!relPolicy || !relPolicy.officialReligion || relPolicy.tolerance >= 0.4) return 0;
  if (person.religion === relPolicy.officialReligion) return 0;
  return (0.4 - relPolicy.tolerance) * 0.5;
}

function applyReligiousWageDiscrimination(
  workerOutputs: Array<{ person: Person; output: number }>,
  relPolicy?: ReligiousPolicyModule
): void {
  if (!relPolicy || !relPolicy.officialReligion || relPolicy.tolerance >= 0.4) return;
  let majorityIncome = 0;
  for (const { person } of workerOutputs) {
    if (religiousWageDiscrimination(person, relPolicy) === 0) majorityIncome += person.annualIncome;
  }
  if (majorityIncome <= 0) return;
  let withheld = 0;
  for (const { person } of workerOutputs) {
    const cut = religiousWageDiscrimination(person, relPolicy);
    if (cut > 0) {
      withheld += person.annualIncome * cut;
      person.annualIncome *= 1 - cut;
    }
  }
  if (withheld <= 0) return;
  for (const { person } of workerOutputs) {
    if (religiousWageDiscrimination(person, relPolicy) === 0) {
      person.annualIncome += withheld * (person.annualIncome / majorityIncome);
    }
  }
}

/** M-29: GDP per capita of reference for environmental pressure (the founding economy). */
export const REFERENCE_GDP_PER_CAPITA = 11000;

/** M-29: founding population of the city (100 in the standard cohort). */
export function referencePopulation(city: CityState): number {
  return city.initialPopulation ?? 100;
}

/**
 * M-18: harvest factor of the soil. Proportional above the knee; below it the harvest falls with
 * the square of the fertility, so exhausted land fails hard.
 */
export function computeSoilYieldFactor(soilFertility: number): number {
  const knee = SIMULATION_CONFIG.environment.soilYieldKnee;
  if (soilFertility >= knee) return soilFertility;
  return knee * Math.pow(Math.max(0, soilFertility) / knee, 2);
}

/**
 * M-18: the environment is a stock. Pressure pushes it toward the pressure equilibrium quickly;
 * recovery is logistic (slow near 0 and 100) and impaired below the hysteresis threshold.
 */
export function stepEnvironmentStock(environmentHealth: number, targetEnv: number): number {
  const cfg = SIMULATION_CONFIG.environment;
  const gap = targetEnv - environmentHealth;
  let rate: number;
  if (gap <= 0) {
    rate = cfg.pressureResponseRate;
  } else {
    const e = clamp(environmentHealth / 100, 0, 1);
    const logistic = clamp(4 * e * (1 - e), 0.2, 1);
    const hysteresis = environmentHealth < cfg.hysteresisThreshold ? cfg.hysteresisRegenFactor : 1;
    rate = cfg.regenerationRate * logistic * hysteresis;
  }
  return clamp(Number((environmentHealth + gap * rate).toFixed(2)), 0, 100);
}

/** M-18: persistent soil damage from erosion under a degraded environment. */
export function stepSoilDamage(soilDamage: number, environmentHealth: number): number {
  const cfg = SIMULATION_CONFIG.environment;
  let next = soilDamage;
  if (environmentHealth < cfg.erosionThreshold) {
    next += cfg.erosionRate * ((cfg.erosionThreshold - environmentHealth) / 20);
  } else if (environmentHealth > cfg.soilRecoveryThreshold) {
    next -= cfg.soilRecoveryRate;
  }
  return clamp(Number(next.toFixed(4)), 0, cfg.maxSoilDamage);
}

/**
 * Initiates a 10-year smooth institutional productivity transition when regime or economic system changes (M-11).
 */
export function beginRegimeTransition(city: CityState, durationYears = 10): void {
  city.regimeTransition = {
    fromProdMult: city.lastAppliedProdMult ?? 1,
    fromCapScale: city.lastAppliedCapScale ?? 0,
    fromCapContributionShare: city.lastAppliedCapContributionShare ?? 1,
    fromNaturalInequality: city.lastAppliedNaturalInequality ?? 0.5,
    fromPrivateProperty: city.lastAppliedPrivateProperty ?? 0.7,
    fromWageCompression: city.lastAppliedWageCompression ?? 0,
    yearsElapsed: 0,
    durationYears: Math.max(1, durationYears),
  };
}

function computeWageCompressionProdMult(wageCompression = 0): number {
  const wc = clamp(wageCompression, 0, 0.85);
  return 1 - 0.18 * Math.pow(wc, 1.25);
}

/**
 * Reference institutional productivity multiplier at Year 0 (liberal_democracy + mixed_economy) (M-11).
 */
function computeReferenceMacroProdMult(): number {
  const refGov = GOVERNMENT_PRESETS.liberal_democracy;
  const refEcon = ECONOMY_PRESETS.mixed_economy;
  return Math.max(0.25, computeInstitutionalEfficiency(refGov, refEcon) * refEcon.productiveEfficiency);
}

/**
 * Step 2 helper (Year 0 auto-calibration):
 * Calibrates A_sector, roleTier, and foodPerFarmerBase ONCE against the reference baseline
 * (liberal_democracy + mixed_economy + balanced), accounting for M-14 labor/capital split.
 */
export function calibrateEconomyBaseline(
  persons: Person[],
  city: CityState,
  _gov?: GovernmentModule,
  _econ?: EconomicSystemModule
): void {
  const sectors: ProductiveSector[] = ['agriculture', 'industry', 'services', 'informal'];
  const factorSum: Record<ProductiveSector, number> = {
    agriculture: 0,
    industry: 0,
    services: 0,
    informal: 0,
  };
  const incomeSum: Record<ProductiveSector, number> = {
    agriculture: 0,
    industry: 0,
    services: 0,
    informal: 0,
  };

  let totalFactorSum = 0;
  let totalEmployedIncome = 0;
  let totalWealth = 0;
  let livingInitCount = 0;
  let foodDemand = 0;

  for (const p of persons) {
    if (!p.alive) continue;
    livingInitCount += 1;
    totalWealth += Math.max(0, p.wealth);
    const age = -p.birthYear;
    foodDemand +=
      age < 18
        ? SIMULATION_CONFIG.economy.childFoodUnitRequirement
        : SIMULATION_CONFIG.economy.adultFoodUnitRequirement;

    if (p.employed && p.sector !== 'none') {
      const f = workerProductivityFactor(p);
      factorSum[p.sector] += f;
      incomeSum[p.sector] += p.annualIncome;
      totalFactorSum += f;
      totalEmployedIncome += p.annualIncome;
    }
  }

  const globalMeanA = totalFactorSum > 0 ? totalEmployedIncome / totalFactorSum : 10000;

  for (const s of sectors) {
    if (s === 'informal') {
      city.sectorProductivityA.informal =
        globalMeanA * SIMULATION_CONFIG.economy.informalProductivityRatio;
    } else if (factorSum[s] > 0) {
      city.sectorProductivityA[s] = incomeSum[s] / factorSum[s];
    } else {
      city.sectorProductivityA[s] = globalMeanA;
    }
  }

  // Reference regime + balanced environment calibration (performed once, invariant across scenarios)
  const refEcon = ECONOMY_PRESETS.mixed_economy;
  const refEnv = getCityEnvironment('balanced');
  const { roleTierMin, roleTierMax, capitalShareAlpha } = SIMULATION_CONFIG.economy;
  const refNaturalInequality = refEcon.naturalInequality;
  const refTierExponent = 0.35 + 1.85 * refNaturalInequality;
  const refProdTech = computeEffectiveEconomyTech(refEnv.initialTechnology, refEcon.id);
  const refEnvProdDrag =
    refEnv.initialEnvironmentHealth < 35
      ? 1 - ((35 - refEnv.initialEnvironmentHealth) / 35) * 0.22
      : 1;
  const refMacroProdMult =
    computeReferenceMacroProdMult() *
    refProdTech *
    refEnvProdDrag *
    computeWageCompressionProdMult(refEcon.wageCompression);

  // M-29: the founding population is stored once instead of assuming 100 people everywhere.
  if (city.initialPopulation === undefined) city.initialPopulation = Math.max(1, livingInitCount);
  const refCapital = Math.max(
    1000,
    (city.referenceCapitalPerCapita || city.initialCapital / referencePopulation(city)) *
      Math.max(1, livingInitCount)
  );
  const refPubCapital = Math.max(0, refCapital - totalWealth);
  const refPrivCapitalShare = refCapital > 0 ? totalWealth / refCapital : 0.8;
  const refPrivCapFrac =
    totalWealth > 0 ? clamp(refEcon.privateProperty * refPrivCapitalShare, 0, 1) : 0;
  const refTotalCapIncome = totalEmployedIncome * capitalShareAlpha;
  const refPrivCapPool = refTotalCapIncome * refPrivCapFrac;
  const refPubCapPool = refTotalCapIncome - refPrivCapPool;
  const laborShare = 1 - capitalShareAlpha;

  // Estimate residual labor income net of expected Year-0 capital returns so bottom workers keep their baseline wage
  const residualLaborById = new Map<number, number>();
  let residualLaborTotal = 0;
  for (const p of persons) {
    if (!p.alive || !p.employed || p.sector === 'none') continue;
    const estCapReturn =
      (totalWealth > 0 && p.wealth > 0 ? (p.wealth / totalWealth) * refPrivCapPool : 0) +
      (totalEmployedIncome > 0 ? (p.annualIncome / totalEmployedIncome) * refPubCapPool : 0);
    const residual = Math.max(p.annualIncome * 0.08, p.annualIncome - estCapReturn);
    residualLaborById.set(p.id, residual);
    residualLaborTotal += residual;
  }
  const laborScaleNorm =
    residualLaborTotal > 0 ? (totalEmployedIncome * laborShare) / residualLaborTotal : 1;
  void refPubCapital;

  const targetTotalOutputBySector: Record<ProductiveSector, number> = {
    agriculture: 0,
    industry: 0,
    services: 0,
    informal: 0,
  };

  const weightedFactorSum: Record<ProductiveSector, number> = {
    agriculture: 0,
    industry: 0,
    services: 0,
    informal: 0,
  };

  const initWorkers: Array<{
    person: Person;
    f: number;
    skillPremium: number;
    rawEffTier: number;
    linearTier: number;
  }> = [];
  let sumInitRawEffTier = 0;
  let sumInitLinearTier = 0;

  for (const p of persons) {
    if (!p.alive) continue;
    if (p.employed && p.sector !== 'none') {
      const f = workerProductivityFactor(p);
      const skillPremium = clamp(1 + (p.education - 2.3) * 0.18 * refNaturalInequality, 0.45, 2.2);
      const impliedTotalOutput =
        ((residualLaborById.get(p.id) ?? p.annualIncome * laborShare) * laborScaleNorm) / laborShare;
      targetTotalOutputBySector[p.sector] += impliedTotalOutput;
      const baseExpected = Math.max(1, city.sectorProductivityA[p.sector] * f * skillPremium);
      const rawRatio = Math.max(0.05, impliedTotalOutput / baseExpected);
      p.roleTier = clamp(
        Math.pow(rawRatio, 1 / Math.max(0.25, refTierExponent)),
        roleTierMin,
        roleTierMax
      );
      const linearTier = Math.max(roleTierMin, p.roleTier);
      const rawEffTier = Math.pow(linearTier, refTierExponent);
      sumInitRawEffTier += rawEffTier;
      sumInitLinearTier += linearTier;
      initWorkers.push({ person: p, f, skillPremium, rawEffTier, linearTier });
    } else {
      p.roleTier = clamp(0.65 + 0.14 * p.education, roleTierMin, 1.6);
    }
  }

  const initJensenNorm = sumInitRawEffTier > 0 ? sumInitLinearTier / sumInitRawEffTier : 1;
  let refLaborTotal = 0;
  for (const w of initWorkers) {
    const normalizedTier = w.rawEffTier * initJensenNorm;
    refLaborTotal += w.f * normalizedTier * w.skillPremium;
  }
  const refKOverLFactor =
    refLaborTotal > 0 ? Math.pow(refCapital / refLaborTotal, capitalShareAlpha) : 1;
  const totalRefScale = Math.max(0.25, refMacroProdMult * refKOverLFactor);

  for (const w of initWorkers) {
    const normalizedTier = w.rawEffTier * initJensenNorm;
    weightedFactorSum[w.person.sector as ProductiveSector] +=
      w.f * normalizedTier * w.skillPremium * totalRefScale;
  }

  let formalWeightedSumTotal = 0;
  let formalIncomeSumTotal = 0;
  for (const s of sectors) {
    if (s !== 'informal' && weightedFactorSum[s] > 0) {
      city.sectorProductivityA[s] = targetTotalOutputBySector[s] / weightedFactorSum[s];
      formalWeightedSumTotal += weightedFactorSum[s];
      formalIncomeSumTotal += targetTotalOutputBySector[s];
    }
  }
  const normalizedFormalMeanA =
    formalWeightedSumTotal > 0 ? formalIncomeSumTotal / formalWeightedSumTotal : globalMeanA / totalRefScale;
  city.sectorProductivityA.informal =
    normalizedFormalMeanA * SIMULATION_CONFIG.economy.informalProductivityRatio;

  const agriFactor = Math.max(1, factorSum.agriculture);
  const initFarmEffort = agriFactor <= 35 ? agriFactor : 35 * Math.pow(agriFactor / 35, 0.72);
  const refSoil = computeSoilFertilityFromEnvironment(
    refEnv.initialEnvironmentHealth,
    refEnv.maxSoilFertility
  );
  const refFoodProdMult = Math.max(
    0.35,
    refSoil *
      Math.pow(refProdTech, 0.45) *
      refEcon.productiveEfficiency *
      refEnv.foodMultiplier
  );
  city.foodPerFarmerBase = (foodDemand * 1.6) / (Math.max(1, initFarmEffort) * refFoodProdMult);
  city.foodDemand = foodDemand;
  city.food = Math.max(1, initFarmEffort) * city.foodPerFarmerBase * refFoodProdMult;
}

/**
 * Market, state-capitalist, or extractivist economies suffer acute contract/enforcement drag
 * when operating without rule of law (anarchy or collapsed state capacity with weak security).
 */
function isStatelessMarketBreakdown(
  gov: GovernmentModule,
  econ: EconomicSystemModule,
  city: CityState
): boolean {
  const statelessOrCollapsed =
    Boolean(gov.stateless) || (gov.stateCapacity < 0.2 && city.security < 0.55);
  const marketOrExtractive = Boolean(econ.marketExchange);
  return statelessOrCollapsed && marketOrExtractive;
}

export interface ProductionOutput {
  gdp: number;
  employedOutputByPersonId: Map<number, number>;
  laborIncomeGross: number;
  capitalIncomeGross: number;
}

/**
 * Step 2: Production & Environmental Feedback (Section 4.2)
 */
export function runProductionStep(
  persons: Person[],
  city: CityState,
  gov: GovernmentModule,
  econ: EconomicSystemModule,
  eventEffects: EventAggregatedEffects,
  options?: { skipEnvironmentUpdate?: boolean; isYear0Init?: boolean; religiousPolicy?: ReligiousPolicyModule }
): ProductionOutput {
  const envPreset = getCityEnvironment(city.environmentId);
  const instEff = computeInstitutionalEfficiency(gov, econ);
  const statelessMarket = isStatelessMarketBreakdown(gov, econ, city);
  const ruleOfLawProdMult = statelessMarket ? clamp(0.46 + 0.22 * city.security, 0.48, 0.65) : 1;
  const envProdDrag =
    city.environmentHealth < 35
      ? 1 - ((35 - city.environmentHealth) / 35) * 0.22
      : 1;

  let utopianSolidarityFactor = 1;
  if (gov.solidarityProduction || econ.solidarityProduction) {
    let sumColl = 0;
    let countColl = 0;
    for (const p of persons) {
      if (p.alive) {
        sumColl += p.values.collectivism;
        countColl += 1;
      }
    }
    const meanColl = countColl > 0 ? sumColl / countColl : 0;
    utopianSolidarityFactor = clamp(0.8 + 0.4 * ((meanColl + 1) / 2), 0.78, 1.22);
  }

  const targetWageCompression = clamp(econ.wageCompression ?? 0, 0, 0.85);
  const targetRegimeProdMult = Math.max(
    0.1,
    instEff *
      ruleOfLawProdMult *
      econ.productiveEfficiency *
      utopianSolidarityFactor *
      // P2-19: the incentive cost of taxation builds up with the regime multiplier (rate-limited),
      // because effort and investment adjust over years, not overnight.
      computeTaxDistortionMult(gov, econ)
  );
  const targetCapScale =
    econ.privateProperty > 0.15
      ? econ.privateProperty * econ.naturalInequality * (statelessMarket ? 0.55 : 1)
      : 0;
  const targetCapContributionShare = econ.capitalContributionShare ?? 1;

  const targetNaturalInequality = econ.naturalInequality;
  const targetPrivateProperty = econ.privateProperty;

  let effectiveRegimeProdMult = targetRegimeProdMult;
  let effectiveCapScale = targetCapScale;
  let effectiveCapContributionShare = targetCapContributionShare;
  let effectiveNaturalInequality = targetNaturalInequality;
  let effectivePrivateProperty = targetPrivateProperty;
  let effectiveWageCompression = targetWageCompression;

  if (options?.isYear0Init) {
    const refProd = computeReferenceMacroProdMult();
    const refNatIneq = ECONOMY_PRESETS.mixed_economy.naturalInequality;
    const refPrivProp = ECONOMY_PRESETS.mixed_economy.privateProperty;
    const refWageComp = ECONOMY_PRESETS.mixed_economy.wageCompression ?? 0;
    effectiveRegimeProdMult =
      refProd * Math.pow(Math.max(0.05, targetRegimeProdMult) / Math.max(0.05, refProd), 0.4);
    effectiveNaturalInequality = refNatIneq + (targetNaturalInequality - refNatIneq) * 0.4;
    effectivePrivateProperty = refPrivProp + (targetPrivateProperty - refPrivProp) * 0.4;
    effectiveWageCompression = refWageComp + (targetWageCompression - refWageComp) * 0.4;
  } else {
    const prevProd = city.lastAppliedProdMult ?? targetRegimeProdMult;
    const prevCapScale = city.lastAppliedCapScale ?? targetCapScale;
    const prevCapShare = city.lastAppliedCapContributionShare ?? targetCapContributionShare;
    const prevNatIneq = city.lastAppliedNaturalInequality ?? targetNaturalInequality;
    const prevPrivProp = city.lastAppliedPrivateProperty ?? targetPrivateProperty;
    const prevWageComp = city.lastAppliedWageCompression ?? targetWageCompression;

    if (city.regimeTransition) {
      city.regimeTransition.yearsElapsed += 1;
      const alpha = clamp(
        city.regimeTransition.yearsElapsed / city.regimeTransition.durationYears,
        0,
        1
      );
      const rawProd =
        city.regimeTransition.fromProdMult *
        Math.pow(
          targetRegimeProdMult / Math.max(0.05, city.regimeTransition.fromProdMult),
          alpha
        );
      effectiveRegimeProdMult = clamp(rawProd, prevProd * 0.976, prevProd * 1.024);
      const linearCapScale =
        city.regimeTransition.fromCapScale +
        (targetCapScale - city.regimeTransition.fromCapScale) * alpha;
      effectiveCapScale = clamp(linearCapScale, prevCapScale - 0.025, prevCapScale + 0.025);
      effectiveCapContributionShare =
        city.regimeTransition.fromCapContributionShare +
        (targetCapContributionShare - city.regimeTransition.fromCapContributionShare) * alpha;
      effectiveNaturalInequality =
        city.regimeTransition.fromNaturalInequality +
        (targetNaturalInequality - city.regimeTransition.fromNaturalInequality) * alpha;
      effectivePrivateProperty =
        city.regimeTransition.fromPrivateProperty +
        (targetPrivateProperty - city.regimeTransition.fromPrivateProperty) * alpha;
      const fromWC = city.regimeTransition.fromWageCompression ?? prevWageComp;
      effectiveWageCompression = fromWC + (targetWageCompression - fromWC) * alpha;
      if (alpha >= 1 && Math.abs(effectiveRegimeProdMult - targetRegimeProdMult) < 1e-4) {
        city.regimeTransition = undefined;
      }
    } else {
      effectiveRegimeProdMult = clamp(targetRegimeProdMult, prevProd * 0.976, prevProd * 1.024);
      effectiveCapScale = clamp(targetCapScale, prevCapScale - 0.04, prevCapScale + 0.04);
      effectiveCapContributionShare = clamp(
        targetCapContributionShare,
        prevCapShare - 0.1,
        prevCapShare + 0.1
      );
      effectiveNaturalInequality = clamp(
        targetNaturalInequality,
        prevNatIneq - 0.08,
        prevNatIneq + 0.08
      );
      effectivePrivateProperty = clamp(
        targetPrivateProperty,
        prevPrivProp - 0.08,
        prevPrivProp + 0.08
      );
      effectiveWageCompression = clamp(
        targetWageCompression,
        prevWageComp - 0.08,
        prevWageComp + 0.08
      );
    }
  }

  city.lastAppliedProdMult = effectiveRegimeProdMult;
  city.lastAppliedCapScale = effectiveCapScale;
  city.lastAppliedCapContributionShare = effectiveCapContributionShare;
  city.lastAppliedNaturalInequality = effectiveNaturalInequality;
  city.lastAppliedPrivateProperty = effectivePrivateProperty;
  city.lastAppliedWageCompression = effectiveWageCompression;
  const wageCompressionProdMult = computeWageCompressionProdMult(effectiveWageCompression);
  const wageCompression = effectiveWageCompression;

  const employedOutputByPersonId = new Map<number, number>();
  const effectiveProdTech = computeEffectiveEconomyTech(city.technology, econ.id);
  let gdp = 0;
  let laborIncomeGross = 0;
  let capitalIncomeGross = 0;
  let agriEffectiveEffort = 0;
  let industryWorkerCount = 0;
  let livingCount = 0;

  const { roleTierMin, capitalShareAlpha } = SIMULATION_CONFIG.economy;
  const tierExponent = 0.35 + 1.85 * effectiveNaturalInequality;
  const activeWorkers: Array<{
    person: Person;
    prodFactor: number;
    rawEffectiveTier: number;
    skillPremium: number;
  }> = [];
  let sumRawEffectiveTier = 0;
  let sumLinearTier = 0;

  for (const p of persons) {
    if (!p.alive) continue;
    livingCount += 1;

    if (!p.employed || p.sector === 'none') {
      p.annualIncome = 0;
      continue;
    }

    const prodFactor = workerProductivityFactor(p);
    const linearTier = Math.max(roleTierMin, p.roleTier);
    const rawEffectiveTier = Math.pow(linearTier, tierExponent);
    const skillPremium = clamp(1 + (p.education - 2.3) * 0.18 * effectiveNaturalInequality, 0.45, 2.2);
    sumRawEffectiveTier += rawEffectiveTier;
    sumLinearTier += linearTier;
    activeWorkers.push({ person: p, prodFactor, rawEffectiveTier, skillPremium });
  }

  // Neutralize Jensen's inequality (E[tier^p] > E[tier]^p) so naturalInequality scales dispersion only, not aggregate GDP
  const tierMeanNorm = sumRawEffectiveTier > 0 ? sumLinearTier / sumRawEffectiveTier : 1;
  let totalEffectiveLabor = 0;
  const workerEffLabor = new Map<number, number>();
  for (const w of activeWorkers) {
    const effectiveTier = w.rawEffectiveTier * tierMeanNorm;
    const effLabor = w.prodFactor * effectiveTier * w.skillPremium;
    workerEffLabor.set(w.person.id, effLabor);
    totalEffectiveLabor += effLabor;
  }

  // Single capital stock Cobb-Douglas intensity: (K / L_eff)^alpha (Y = A * T * K^alpha * L_eff^(1-alpha))
  const totalCapitalStock = Math.max(1000, city.capital);
  const klFactor =
    totalEffectiveLabor > 0 ? Math.pow(totalCapitalStock / totalEffectiveLabor, capitalShareAlpha) : 1;
  const tfpMult =
    effectiveProdTech *
    effectiveRegimeProdMult *
    wageCompressionProdMult *
    envProdDrag *
    eventEffects.productionMultiplier;

  const workerOutputs: Array<{ person: Person; output: number }> = [];
  for (const { person: p, prodFactor } of activeWorkers) {
    const baseA = city.sectorProductivityA[p.sector as ProductiveSector];
    const effLabor = workerEffLabor.get(p.id) ?? 0;

    const foodPriceBonus =
      p.sector === 'agriculture' && city.priceIndex > 1.05
        ? 1 + Math.min(0.6, (city.priceIndex - 1) * 0.45)
        : 1;

    const output = Math.max(0, baseA * effLabor * klFactor * tfpMult * foodPriceBonus);

    employedOutputByPersonId.set(p.id, output);
    workerOutputs.push({ person: p, output });
    gdp += output;

    if (p.sector === 'agriculture') {
      agriEffectiveEffort += prodFactor;
    } else if (p.sector === 'industry') {
      industryWorkerCount += 1;
    }
  }

  const rentShare = 1 - effectiveCapContributionShare;
  const cronyRentRate = rentShare > 0 ? clamp(0.08 * rentShare, 0, 0.08) : 0;
  const effectiveCapitalShare = capitalShareAlpha + cronyRentRate;
  const effectiveLaborShare = 1 - effectiveCapitalShare;

  laborIncomeGross = gdp * effectiveLaborShare;
  capitalIncomeGross = gdp * effectiveCapitalShare;

  for (const { person: p, output } of workerOutputs) {
    p.annualIncome = output * effectiveLaborShare;
  }
  // M-19: under an intolerant confessional (or atheist) state, religious minorities earn less;
  // the withheld income goes to the majority workers, so labor income is unchanged in total.
  applyReligiousWageDiscrimination(workerOutputs, options?.religiousPolicy);

  // Apply explicit administrative wage compression parameter multiplicatively across active workers (M-17),
  // preserving total labor compensation without paying a flat UBI floor to near-zero productivity.
  if (wageCompression > 0 && workerOutputs.length > 0 && laborIncomeGross > 0) {
    const compressionExp = clamp(1 - 0.52 * wageCompression, 0.35, 1);
    const compressedWeights = workerOutputs.map(({ output }) =>
      output > 0 ? Math.pow(output, compressionExp) : 0
    );
    const weightSumComp = compressedWeights.reduce((s, w) => s + w, 0);
    if (weightSumComp > 0) {
      for (let i = 0; i < workerOutputs.length; i++) {
        workerOutputs[i]!.person.annualIncome =
          (laborIncomeGross * compressedWeights[i]!) / weightSumComp;
      }
    }
  }

  // Capital income 0.30*Y (+ any crony extraction within 40% ceiling) distributed over single capital ownership
  if (capitalIncomeGross > 0) {
    const totalWealth = persons.reduce((s, p) => (p.alive ? s + Math.max(0, p.wealth) : s), 0);
    const privCapitalStockShare =
      totalWealth > 0 ? totalWealth / Math.max(1, totalWealth + city.publicCapital) : 0;
    const privCapFrac =
      totalWealth > 0
        ? effectivePrivateProperty <= 0.05
          ? 0
          : clamp(effectivePrivateProperty * privCapitalStockShare, 0, 1)
        : 0;
    const privCapPool = capitalIncomeGross * privCapFrac;
    const pubCapPool = capitalIncomeGross - privCapPool;

    if (privCapPool > 0 && totalWealth > 0) {
      const wealthRate = privCapPool / totalWealth;
      for (const p of persons) {
        if (!p.alive || p.wealth <= 0) continue;
        p.annualIncome += p.wealth * wealthRate;
      }
    }

    if (pubCapPool > 0) {
      const isCommonEgalitarian = effectivePrivateProperty < 0.25 && econ.planning < 0.5;
      const citizenDividendFrac = isCommonEgalitarian ? 1 - clamp(econ.planning, 0, 1) : 0;
      const citizenDividendPool = pubCapPool * citizenDividendFrac;
      const workerBonusPool = pubCapPool - citizenDividendPool;

      if (workerBonusPool > 0 && gdp > 0) {
        for (const { person: p, output } of workerOutputs) {
          p.annualIncome += workerBonusPool * (output / gdp);
        }
      } else if (workerBonusPool > 0) {
        const recipients = persons.filter((p) => p.alive);
        const perPerson = recipients.length > 0 ? workerBonusPool / recipients.length : 0;
        for (const p of recipients) p.annualIncome += perPerson;
      }

      if (citizenDividendPool > 0) {
        const adults = persons.filter((p) => p.alive && p.birthYear < 0);
        const poolTargets = adults.length > 0 ? adults : persons.filter((p) => p.alive);
        if (poolTargets.length > 0) {
          const dividend = citizenDividendPool / poolTargets.length;
          for (const p of poolTargets) p.annualIncome += dividend;
        }
      }
    }
  }

  // Environmental health & soil fertility continuous equilibrium feedback
  if (!options?.skipEnvironmentUpdate) {
    const envCfg = SIMULATION_CONFIG.environment;
    const industryShare = livingCount > 0 ? industryWorkerCount / livingCount : 0;
    const rawEcoPolicyMult =
      (econ.envPressureMultiplier ?? 1) *
      (gov.envPressureMultiplier ?? 1) *
      envPreset.envDegradationMultiplier;
    const minEcoPolicyMult = envPreset.minEcoPolicyMultiplier ?? 0.44;
    const ecoPolicyMult = Math.min(1.65, Math.max(minEcoPolicyMult, rawEcoPolicyMult));
    const gdpRatio = gdp / (referencePopulation(city) * REFERENCE_GDP_PER_CAPITA);
    const techDecoupling = 1 / (1 + Math.max(0, city.technology - 2.5) * 0.08);
    const techAbove = Math.max(0, city.technology - envCfg.cleanTechThreshold);
    const cleanTechShare = techAbove > 0 ? techAbove / (techAbove + 2.5) : 0;
    const infraMitigation = gov.infraSpending * gov.stateCapacity;

    const envBase = 72 + (envPreset.initialEnvironmentHealth - 82) * 0.55;
    const circularGreenPopFactor = econ.circularEconomy ? 1 - cleanTechShare * 0.48 : 1;
    const popStress =
      Math.log1p(Math.max(0, livingCount / referencePopulation(city) - 0.4)) *
      7.5 *
      Math.pow(envPreset.envDegradationMultiplier, 0.7) *
      circularGreenPopFactor;
    const industrialStress =
      industryShare * 42 * (1 - gov.stateCapacity * 0.2) * ecoPolicyMult;
    const gdpStress =
      Math.log1p(Math.max(0, gdpRatio - 0.3)) * 7.0 * ecoPolicyMult * techDecoupling;
    const cleanTechRecovery =
      cleanTechShare *
      14 *
      (econ.cleanTechAdoption ?? (econ.planning > 0.7 ? 0.6 : 1));
    const infraRecovery = infraMitigation * 14;
    const positiveGreenBonus = Math.min(
      20,
      (econ.envRecoveryBonus ?? 0) + (gov.envRecoveryBonus ?? 0)
    );
    const negativePolicyEnv =
      (econ.envNeglectPenalty ?? 0) + (gov.envNeglectPenalty ?? 0);
    const rawPositiveMitigation = positiveGreenBonus + infraRecovery + cleanTechRecovery;
    const effectivePositiveMitigation =
      rawPositiveMitigation <= 24
        ? rawPositiveMitigation
        : 24 + (rawPositiveMitigation - 24) * 0.52;

    const targetEnv = clamp(
      envBase +
        effectivePositiveMitigation -
        negativePolicyEnv -
        popStress -
        industrialStress -
        gdpStress,
      0,
      100
    );

    city.environmentHealth = stepEnvironmentStock(city.environmentHealth, targetEnv);
    city.soilDamage = stepSoilDamage(city.soilDamage ?? 0, city.environmentHealth);
    // M-20: transient soil shocks and bonuses persist as a stock and fade 10% a year.
    city.soilBonus = Number(((city.soilBonus ?? 0) * 0.9).toFixed(4));
    city.soilFertility = clamp(
      Number(
        (
          computeSoilFertilityFromEnvironment(city.environmentHealth, envPreset.maxSoilFertility) -
          city.soilDamage +
          city.soilBonus
        ).toFixed(3)
      ),
      0.05,
      envPreset.maxSoilFertility
    );
  }

  // Food supply (diminishing agricultural returns from frontier technology & finite arable land)
  const effectiveFarmEffort =
    agriEffectiveEffort <= 28
      ? agriEffectiveEffort
      : 28 + 27 * (1 - Math.exp(-(agriEffectiveEffort - 28) / 40));
  city.food =
    effectiveFarmEffort *
    city.foodPerFarmerBase *
    Math.pow(effectiveProdTech, 0.45) *
    computeSoilYieldFactor(city.soilFertility) *
    econ.productiveEfficiency *
    envPreset.foodMultiplier *
    eventEffects.foodMultiplier;

  // M-20: exogenous transfers (money rain) are paid on top of market income while they last.
  for (const p of persons) {
    if (p.alive && (p.transferIncome ?? 0) > 0) p.annualIncome += p.transferIncome!;
  }

  return { gdp, employedOutputByPersonId, laborIncomeGross, capitalIncomeGross };
}

export interface TaxationAndBudgetResult {
  healthBudgetPerCapita: number;
  educationBudgetPerStudent: number;
  avgEducation: number;
  incomeTaxes: number;
  communalProductShare: number;
  treasuryDraw: number;
  divertedCorruption: number;
  corruptionDeadweightLoss: number;
  adminLoss: number;
  unallocatedFiscalToTreasury: number;
  healthBudget: number;
  educationBudget: number;
  securityBudget: number;
  infraBudget: number;
  transferBudget: number;
  pensionContributions: number;
  pensionBenefitsPaid: number;
  pensionRefunds: number;
  transfersPaid: number;
  /** E1: family policy benefits paid this year, carved out of the effective budget and counted in `transferBudget`. */
  familyPolicyBudget: number;
  /** E2: temple funding paid this year, carved out of the effective budget and counted in `transferBudget`. */
  templeBudget: number;
}

/**
 * E1: yearly cost of the family policy. Proportional to the fertility boost asked for (multiplier − 1),
 * to the number of women aged 15 to 49 and to GDP per capita.
 */
export function computeFamilyPolicyCost(boost: number, fertileWomen: number, gdpPerCapita: number): number {
  const perWoman = SIMULATION_CONFIG.fertility.familyPolicyCostPerWoman;
  return Math.max(0, boost) * Math.max(0, fertileWomen) * Math.max(0, gdpPerCapita) * Math.max(0, perWoman);
}

/**
 * E3b: floor on effective equalization. When the adults' incomes are flatter than `floorGini`, each income
 * moves toward a share of the total proportional to the adult's persistent productivity (`roleTier`), just
 * enough to reach the floor. The total income does not change. Returns the blend used (0 = untouched).
 */
export function applyIncomeDispersionFloor(adults: Person[], floorGini: number): number {
  const n = adults.length;
  if (n < 2 || floorGini <= 0) return 0;
  const incomes = adults.map((p) => Math.max(0, p.annualIncome));
  const total = incomes.reduce((s, v) => s + v, 0);
  if (total <= 0 || computeGini(incomes) >= floorGini) return 0;
  const tierSum = adults.reduce((s, p) => s + Math.max(0, p.roleTier), 0);
  if (tierSum <= 0) return 0;
  const targets = adults.map((p) => (total * Math.max(0, p.roleTier)) / tierSum);
  const blend = (lambda: number) => incomes.map((v, i) => (1 - lambda) * v + lambda * targets[i]!);
  let lambda = 1;
  if (computeGini(blend(1)) > floorGini) {
    let lo = 0;
    let hi = 1;
    for (let iter = 0; iter < 30; iter++) {
      const mid = (lo + hi) / 2;
      if (computeGini(blend(mid)) < floorGini) lo = mid;
      else hi = mid;
    }
    lambda = hi;
  }
  const next = blend(lambda);
  for (let i = 0; i < n; i++) adults[i]!.annualIncome = next[i]!;
  return lambda;
}

export interface ConsumptionStepResult {
  householdConsumption: number;
  privateHouseholdSavings: number;
  householdDissaving: number;
  communalSavingsToTreasury: number;
  communalSocializedToTreasury: number;
}

export interface CapitalInvestmentResult {
  privateInvestment: number;
  capitalInvestmentAllocated: number;
  urbanExpansionAllocated: number;
  capitalDepreciation: number;
}

/**
 * Step 4: Taxation, Corruption, Redistribution & Public Budget Allocation (M-12 accounting)
 */
export function runTaxationAndBudgetStep(
  year: number,
  persons: Person[],
  city: CityState,
  gov: GovernmentModule,
  econ: EconomicSystemModule,
  gdp: number,
  eventEffects: EventAggregatedEffects,
  relPolicy?: Pick<ReligiousPolicyModule, 'templeFunding' | 'stateAtheism'>
): TaxationAndBudgetResult {
  const living = persons.filter((p) => p.alive);
  const pop = living.length;
  const empty: TaxationAndBudgetResult = {
    healthBudgetPerCapita: 0,
    educationBudgetPerStudent: 0,
    avgEducation: 0,
    incomeTaxes: 0,
    communalProductShare: 0,
    treasuryDraw: 0,
    divertedCorruption: 0,
    corruptionDeadweightLoss: 0,
    adminLoss: 0,
    unallocatedFiscalToTreasury: 0,
    healthBudget: 0,
    educationBudget: 0,
    securityBudget: 0,
    infraBudget: 0,
    transferBudget: 0,
    pensionContributions: 0,
    pensionBenefitsPaid: 0,
    pensionRefunds: 0,
    transfersPaid: 0,
    familyPolicyBudget: 0,
    templeBudget: 0,
  };
  if (pop === 0) return empty;

  // Collect progressive income taxes modulated by gov.redistribution while keeping aggregate revenue consistent
  const progressivity = clamp((gov.redistribution - 0.15) / 0.75, 0, 1);
  let earnersCount = 0;
  let earnersIncomeSum = 0;
  let targetTaxTotal = 0;
  for (const p of living) {
    if (p.annualIncome > 0) {
      earnersCount += 1;
      earnersIncomeSum += p.annualIncome;
      targetTaxTotal += p.annualIncome * gov.taxRate;
    }
  }
  const avgEarnerIncome = earnersCount > 0 ? earnersIncomeSum / earnersCount : Math.max(1000, gdp / pop);
  const rawTaxes = living.map((p) => {
    if (p.annualIncome <= 0 || gov.taxRate <= 0) return 0;
    if (progressivity <= 0) return p.annualIncome * gov.taxRate;
    const ratio = p.annualIncome / Math.max(500, avgEarnerIncome);
    const bracketMult =
      ratio < 1
        ? 1 - progressivity * 0.68 * (1 - ratio)
        : 1 + progressivity * Math.min(0.95, (ratio - 1) * 0.42);
    const effRate = clamp(gov.taxRate * bracketMult, gov.taxRate * 0.2, 0.85);
    return p.annualIncome * effRate;
  });
  const rawTaxSum = rawTaxes.reduce((s, t) => s + t, 0);
  const taxNormScale = rawTaxSum > 0 ? targetTaxTotal / rawTaxSum : 1;

  let totalTaxes = 0;
  for (let i = 0; i < living.length; i++) {
    const p = living[i]!;
    const tax = Math.min(p.annualIncome * 0.82, Math.max(0, rawTaxes[i]! * taxNormScale));
    p.annualIncome = Math.max(0, p.annualIncome - tax);
    totalTaxes += tax;
  }

  const isCommunalCommon = econ.privateProperty <= 0.05 && econ.market <= 0.05;
  const redistrWeight = isCommunalCommon ? 0 : gov.redistribution;
  const weightSum =
    gov.healthSpending +
    gov.educationSpending +
    gov.securitySpending +
    gov.infraSpending +
    redistrWeight;

  // M-13: No budget is ever created at 0% tax; communal systems rely strictly on saved treasury draws.
  const communalProductShare = 0;

  const treasuryDrawRate =
    gov.taxRate <= 0.01 && isCommunalCommon ? 0.58 : 0.04;
  const treasuryDrawGdpCap =
    gov.taxRate <= 0.01 && isCommunalCommon ? 0.3 : 0.03;
  const treasuryDraw =
    weightSum > 0 && city.treasury > 0
      ? Math.min(city.treasury * treasuryDrawRate, gdp * treasuryDrawGdpCap)
      : 0;
  if (treasuryDraw > 0) {
    city.treasury = Math.max(0, city.treasury - treasuryDraw);
  }
  const grossFiscalInflow = totalTaxes + communalProductShare + treasuryDraw;

  // Corruption wastes ~48% as explicit deadweight fiscal loss and diverts ~52% to well-connected elites
  const corruptionLoss = grossFiscalInflow * gov.corruption * 0.45;
  const divertedCorruption = corruptionLoss * 0.52;
  const corruptionDeadweightLoss = corruptionLoss - divertedCorruption;
  const postCorruptionBudget = Math.max(0, grossFiscalInflow - corruptionLoss);

  let effectiveBudget = 0;
  let adminLoss = 0;
  let unallocatedFiscalToTreasury = 0;
  if (weightSum <= 0) {
    unallocatedFiscalToTreasury = postCorruptionBudget;
    city.treasury += unallocatedFiscalToTreasury;
  } else {
    const adminEfficiency = 0.4 + 0.6 * gov.stateCapacity;
    effectiveBudget = postCorruptionBudget * adminEfficiency;
    adminLoss = postCorruptionBudget - effectiveBudget;
  }

  if (divertedCorruption > 0) {
    const powerScores = living.map((p) => ({
      person: p,
      score: Math.log1p(Math.max(0, p.wealth)) + p.education * 1.5 + (p.employed ? 2 : 0),
    }));
    powerScores.sort((a, b) => b.score - a.score);
    const eliteCount = Math.max(1, Math.ceil(pop * 0.1));
    const share = divertedCorruption / eliteCount;
    for (let i = 0; i < eliteCount; i++) {
      powerScores[i]!.person.annualIncome += share;
    }
  }

  // Gift economy, utopian common, and worker cooperatives share collective surplus
  if (econ.communalPoolBase !== undefined) {
    const giftCohesion = clamp((city.security - 0.15) / 0.55, 0, 1);
    const poolShare = econ.communalPoolBase + (econ.communalPoolCohesion ?? 0) * giftCohesion;
    const totalPostTax = living.reduce((s, p) => s + p.annualIncome, 0);
    const pool = totalPostTax * poolShare;
    const equalShare = pool / pop;
    for (const p of living) {
      p.annualIncome = p.annualIncome * (1 - poolShare) + equalShare;
    }
  }

  // Contributory public pension system in redistributive welfare states
  let pensionContributions = 0;
  let pensionBenefitsPaid = 0;
  let pensionRefunds = 0;
  if (!isCommunalCommon && gov.redistribution >= 0.45 && gov.stateCapacity >= 0.35) {
    const pensionContribRate = clamp(
      (gov.redistribution - 0.38) * 0.22 * gov.stateCapacity,
      0,
      0.095
    );
    const retirees = living.filter((p) => year - p.birthYear >= 65);
    const contributors = living.filter(
      (p) => year - p.birthYear < 65 && p.annualIncome > 0
    );
    if (retirees.length > 0 && contributors.length > 0 && pensionContribRate > 0) {
      let pensionPool = 0;
      const contribPaid = new Array<number>(contributors.length).fill(0);
      for (let i = 0; i < contributors.length; i++) {
        const c = contributors[i]!;
        const levy = c.annualIncome * pensionContribRate;
        c.annualIncome -= levy;
        pensionPool += levy;
        contribPaid[i] = levy;
      }
      pensionContributions = pensionPool;
      const postWorkerMean =
        contributors.reduce((s, c) => s + c.annualIncome, 0) / contributors.length;
      const maxTotalPension = retirees.length * postWorkerMean * 0.72;
      if (pensionPool > maxTotalPension) {
        const excessRatio = (pensionPool - maxTotalPension) / pensionPool;
        for (let i = 0; i < contributors.length; i++) {
          const refund = contribPaid[i]! * excessRatio;
          contributors[i]!.annualIncome += refund;
          pensionRefunds += refund;
        }
        pensionPool = maxTotalPension;
      }
      const tierSum = retirees.reduce((s, r) => s + 0.65 + 0.35 * clamp(r.roleTier, 0.3, 1.8), 0);
      for (const r of retirees) {
        const weight = 0.65 + 0.35 * clamp(r.roleTier, 0.3, 1.8);
        const benefit = (pensionPool * weight) / Math.max(0.01, tierSum);
        r.annualIncome += benefit;
        pensionBenefitsPaid += benefit;
      }
    }
  }

  // E1: the family policy asked for last year is paid first, up to a share of the budget. What it takes
  // crowds out every other line in proportion; when the cap binds, the boost shrinks (funded share < 1).
  const familyBoost = Math.max(0, (city.familyPolicyDesiredMultiplier ?? 1) - 1);
  let familyPolicyBudget = 0;
  let familyPolicyFundedShare = 1;
  if (familyBoost > 0) {
    const fertileWomen = living.filter((p) => {
      const age = year - p.birthYear;
      return p.sex === 'F' && age >= 15 && age <= 49;
    });
    const cost = computeFamilyPolicyCost(familyBoost, fertileWomen.length, gdp / pop);
    if (cost > 0) {
      const cap = effectiveBudget * SIMULATION_CONFIG.fertility.familyPolicyMaxBudgetShare;
      familyPolicyBudget = Math.min(cost, Math.max(0, cap));
      familyPolicyFundedShare = familyPolicyBudget / cost;
      const benefit = familyPolicyBudget / fertileWomen.length;
      for (const w of fertileWomen) w.annualIncome += benefit;
    }
  }
  city.familyPolicyFundedShare = familyPolicyFundedShare;

  // E2: temple funding pays clergy and congregations, in proportion to the believers' religiosity.
  let templeBudget = 0;
  const templeFunding = relPolicy && !relPolicy.stateAtheism ? clamp(relPolicy.templeFunding, 0, 1) : 0;
  if (templeFunding > 0) {
    const believers = living.filter((p) => p.religion !== 'sem religião' && p.religiosity > 0);
    const religiositySum = believers.reduce((sum, p) => sum + p.religiosity, 0);
    if (religiositySum > 0) {
      templeBudget = Math.max(
        0,
        (effectiveBudget - familyPolicyBudget) * templeFunding * SIMULATION_CONFIG.culture.templeFundingBudgetShare
      );
      for (const b of believers) b.annualIncome += (templeBudget * b.religiosity) / religiositySum;
    }
  }
  const allocatableBudget = effectiveBudget - familyPolicyBudget - templeBudget;

  // Budget allocation across health, education, security, infra, redistribution
  const healthBudget = weightSum > 0 ? allocatableBudget * (gov.healthSpending / weightSum) : 0;
  const educationBudget = weightSum > 0 ? allocatableBudget * (gov.educationSpending / weightSum) : 0;
  const securityBudget = weightSum > 0 ? allocatableBudget * (gov.securitySpending / weightSum) : 0;
  const infraBudget = weightSum > 0 ? allocatableBudget * (gov.infraSpending / weightSum) : 0;
  const needTransferBudget = weightSum > 0 ? allocatableBudget * (redistrWeight / weightSum) : 0;
  const transferBudget = needTransferBudget + familyPolicyBudget + templeBudget;

  // Income-tested social transfers prioritize unemployed adults, low-income earners, needy retirees, and children
  let transfersPaid = familyPolicyBudget + templeBudget;
  if (needTransferBudget > 0) {
    const needWeights: number[] = [];
    let totalNeed = 0;
    const avgInc = Math.max(500, gdp / pop);
    const redistStrength = clamp((gov.redistribution - 0.35) / 0.35, 0, 1);
    const lowCap = avgInc * 0.82;
    for (const p of living) {
      const age = year - p.birthYear;
      const lowIncomeRatio = clamp(1 - p.annualIncome / Math.max(1, lowCap), 0, 1);
      let w = age >= 18 ? lowIncomeRatio * (1.1 + 0.9 * redistStrength) : 0;
      if (!p.employed && age >= 18 && age < 65) {
        w += 0.65 + 1.15 * redistStrength + (0.45 + 0.65 * redistStrength) * lowIncomeRatio;
      }
      if (age >= 65) w += 0.4 + 1.4 * lowIncomeRatio;
      if (age < 18) w += 0.45;
      needWeights.push(w);
      totalNeed += w;
    }
    if (totalNeed > 0) {
      for (let i = 0; i < living.length; i++) {
        const payout = (needTransferBudget * needWeights[i]!) / totalNeed;
        living[i]!.annualIncome += payout;
        transfersPaid += payout;
      }
    } else {
      const equal = needTransferBudget / pop;
      for (const p of living) {
        p.annualIncome += equal;
        transfersPaid += equal;
      }
    }
  }

  // E3b: no redistribution erases the income differences that come from persistent productivity.
  applyIncomeDispersionFloor(
    living.filter((p) => year - p.birthYear >= 18),
    SIMULATION_CONFIG.economy.minEffectiveIncomeGini
  );

  // Public security index (0..1) driven by funded per-capita security budget & state execution capacity
  const costIdx = computeLivingCostIndex(city.technology, city.priceIndex, econ.id);
  const secFundingNorm = clamp(securityBudget / Math.max(1, pop * 520 * costIdx), 0, 1);
  const unemployedShare =
    living.filter((p) => {
      const age = year - p.birthYear;
      return age >= 18 && age < 65 && !p.employed;
    }).length / Math.max(1, pop);
  const isHorizontalCommunal =
    Boolean(gov.horizontalAssemblies);
  const communalCohesionBonus = isHorizontalCommunal
    ? clamp(
        0.14 +
          0.12 *
            (living.reduce((s, p) => s + (p.values.collectivism + 1) / 2, 0) / Math.max(1, pop)) *
            (1 - unemployedShare),
        0.1,
        0.28
      )
    : 0;
  city.security = clamp(
    0.34 +
      0.46 * secFundingNorm * (0.42 + 0.58 * gov.stateCapacity) +
      communalCohesionBonus -
      0.35 * unemployedShare -
      // M-20: security falls with the size of the shock (full 0.12 from a stress of 5, the
      // smallest global event), not with any stress at all.
      0.12 * clamp(eventEffects.stressAdd / 5, 0, 1),
    0.1,
    0.98
  );

  const avgEducation = living.reduce((s, p) => s + p.education, 0) / pop;
  const schoolAgeCount = Math.max(
    1,
    living.filter((p) => {
      const age = year - p.birthYear;
      return age >= 6 && age <= 17;
    }).length
  );

  return {
    healthBudgetPerCapita: healthBudget / pop,
    educationBudgetPerStudent: educationBudget / schoolAgeCount,
    avgEducation,
    incomeTaxes: totalTaxes,
    communalProductShare,
    treasuryDraw,
    divertedCorruption,
    corruptionDeadweightLoss,
    adminLoss,
    unallocatedFiscalToTreasury,
    healthBudget,
    educationBudget,
    securityBudget,
    infraBudget,
    transferBudget,
    pensionContributions,
    pensionBenefitsPaid,
    pensionRefunds,
    transfersPaid,
    familyPolicyBudget,
    templeBudget,
  };
}

/**
 * Step 5b: Capital Formation (from real infrastructure budget & household savings),
 * Urban Capacity Expansion & Technology Growth (M-12)
 */
export function runCapitalAndInfrastructureStep(
  year: number,
  persons: Person[],
  city: CityState,
  gov: GovernmentModule,
  econ: EconomicSystemModule,
  gdp: number,
  fiscal: TaxationAndBudgetResult,
  consumptionRes: ConsumptionStepResult,
  eventEffects: EventAggregatedEffects
): CapitalInvestmentResult {
  const living = persons.filter((p) => p.alive);
  const pop = living.length;
  if (pop === 0) {
    return {
      privateInvestment: 0,
      capitalInvestmentAllocated: 0,
      urbanExpansionAllocated: 0,
      capitalDepreciation: 0,
    };
  }

  const statelessMarket = isStatelessMarketBreakdown(gov, econ, city);
  const delta = SIMULATION_CONFIG.economy.capitalDepreciationRate;
  const grossReturn =
    (SIMULATION_CONFIG.economy.capitalShareAlpha * Math.max(0, gdp)) / Math.max(1, city.capital);
  const netReturnRate = grossReturn - delta;
  const netPrivateSavings = Math.max(
    0,
    consumptionRes.privateHouseholdSavings - consumptionRes.householdDissaving
  );
  // Private investment equals effective net savings scaled by property rights and endogenous return r = αY/K - δ
  const returnIncentive = clamp(0.84 + netReturnRate * 2.5, 0.45, 1.0);
  const propertySecurity = clamp(0.35 + 0.65 * econ.privateProperty, 0.25, 1.0);
  const investmentShareOfSavings =
    propertySecurity *
    returnIncentive *
    (1 - 0.1 * gov.taxRate) *
    computeTaxDistortionMult(gov, econ) *
    (statelessMarket ? 0.35 : 1) *
    Math.min(1, eventEffects.productionMultiplier);
  const privateInvestment = clamp(
    netPrivateSavings * clamp(investmentShareOfSavings, 0, 1),
    0,
    netPrivateSavings
  );
  const totalInvestment = Math.max(0, fiscal.infraBudget + privateInvestment);
  const capitalInvestmentAllocated =
    totalInvestment * SIMULATION_CONFIG.economy.investmentToCapitalShare;
  const urbanExpansionAllocated = totalInvestment - capitalInvestmentAllocated;

  const publicCapInvestment =
    fiscal.infraBudget * SIMULATION_CONFIG.economy.investmentToCapitalShare;
  const publicCapDepreciation = city.publicCapital * delta;
  city.publicCapital = Math.max(
    0,
    city.publicCapital - publicCapDepreciation + publicCapInvestment
  );

  const capitalDepreciation = city.capital * delta;
  city.capital = Math.max(0, city.capital - capitalDepreciation + capitalInvestmentAllocated);

  // Physical maintenance/depreciation on durable household capital holdings prevents wealth/GDP divergence
  const personalBuffer =
    1000 * computeLivingCostIndex(city.technology, city.priceIndex, econ.id);
  const wealthWearRate = delta * clamp(0.25 + 0.75 * econ.privateProperty, 0.25, 1.0);
  for (const p of living) {
    if (p.wealth > personalBuffer) {
      p.wealth -= (p.wealth - personalBuffer) * wealthWearRate;
    }
  }

  // Urban capacity expansion (housing units, jobs, health beds, school seats) — emergent K (M-05)
  const expansionBudget = urbanExpansionAllocated;
  const activeHouseholds = Math.max(
    1,
    city.districts.center.householdsCount +
      city.districts.industrial.householdsCount +
      city.districts.popular.householdsCount +
      city.districts.upscale.householdsCount +
      city.districts.agricultural.householdsCount
  );
  const currentTotalHousing =
    city.districts.center.housingCapacity +
    city.districts.industrial.housingCapacity +
    city.districts.popular.housingCapacity +
    city.districts.upscale.housingCapacity +
    city.districts.agricultural.housingCapacity;
  const verticalizationScale =
    1 + Math.min(1.5, Math.log1p(Math.max(0, city.technology - 1)) * 0.45);
  const desiredHousing = Math.max(Math.ceil(activeHouseholds * 1.15), Math.ceil(pop * 0.46));

  let workforceCount = 0;
  for (const p of living) {
    const age = year - p.birthYear;
    if (age >= 18 && age < 65) workforceCount += 1;
  }
  const instEff = computeInstitutionalEfficiency(gov, econ);
  const excessCorruption = Math.max(0, gov.corruption - 0.2);
  const lowCapDrag = Math.max(0, 0.72 - instEff) * 0.35;
  const targetJobRatio = statelessMarket
    ? clamp(0.48 + 0.14 * city.security, 0.46, 0.62)
    : econ.guaranteedJobRatio !== undefined
      ? econ.guaranteedJobRatio
      : econ.planning > 0.7
        ? clamp(0.9 - excessCorruption * 0.25, 0.76, 0.92)
        : clamp(
            1.05 -
              excessCorruption * 0.42 -
              lowCapDrag -
              (econ.jobRationing ?? 0),
            0.8,
            1.05
          );
  const maxFormalJobs = Math.max(12, Math.round(workforceCount * targetJobRatio));

  const reserves = (city.expansionReserves ??= {
    housing: 0,
    jobs: 0,
    beds: 0,
    seats: 0,
    bedDecay: 0,
    seatDecay: 0,
  });
  const effectiveCostTech = computeEffectiveEconomyTech(city.technology, econ.id);
  const costScale = Math.pow(
    Math.max(1, effectiveCostTech),
    SIMULATION_CONFIG.economy.urbanCostTechElasticity
  );
  const bedUnitCost = SIMULATION_CONFIG.economy.bedExpansionCostPerSlot * costScale;
  const seatUnitCost = SIMULATION_CONFIG.economy.schoolSeatExpansionCostPerSlot * costScale;
  const densityCostMult =
    1 + Math.pow(Math.max(0, currentTotalHousing - 180) / (90 * verticalizationScale), 2.4);
  const housingUnitCost =
    SIMULATION_CONFIG.economy.housingExpansionCostPerUnit * costScale * densityCostMult;
  const housingCapped = currentTotalHousing >= desiredHousing;
  const totalFormalJobs = city.jobs.agriculture + city.jobs.industry + city.jobs.services;
  const maxBeds = Math.max(20, Math.ceil(pop * 0.35));
  const maxSeats = Math.max(30, Math.ceil(pop * 0.55));

  let housingFunds = 0;
  let bedFunds = 0;
  let schoolFunds = 0;

  if (expansionBudget > 0) {
    if (!housingCapped) {
      housingFunds = expansionBudget * 0.42;
      const totalHousingFunds = reserves.housing + housingFunds;
      const newHouses = Math.floor(totalHousingFunds / housingUnitCost);
      reserves.housing = Math.max(0, totalHousingFunds - newHouses * housingUnitCost);
      if (newHouses > 0) {
        const resDistricts = [
          city.districts.center,
          city.districts.industrial,
          city.districts.popular,
          city.districts.upscale,
          city.districts.agricultural,
        ];
        resDistricts.sort(
          (a, b) =>
            b.householdsCount / Math.max(1, b.housingCapacity) -
            a.householdsCount / Math.max(1, a.housingCapacity)
        );
        for (let i = 0; i < newHouses; i++) {
          const target = resDistricts[i % resDistricts.length]!;
          target.housingCapacity += 1;
        }
      }
    } else {
      reserves.housing = 0;
    }

    const { targetAgri, targetInd, targetSvc } = computeTargetSectorJobs(
      city,
      gov,
      econ,
      maxFormalJobs,
      pop,
      statelessMarket
    );

    const jobUnitCost = SIMULATION_CONFIG.economy.jobExpansionCostPerSlot * costScale;
    const jobFunds = expansionBudget * (housingCapped ? 0.55 : 0.35) * (statelessMarket ? 0.45 : 1);
    if (totalFormalJobs < maxFormalJobs) {
      const totalJobFunds = reserves.jobs + jobFunds;
      const rawJobs = Math.floor(totalJobFunds / jobUnitCost);
      const newJobs = Math.min(rawJobs, Math.max(0, maxFormalJobs - totalFormalJobs));
      reserves.jobs = Math.max(0, totalJobFunds - newJobs * jobUnitCost);
      for (let i = 0; i < newJobs; i++) {
        const agriDef = targetAgri - city.jobs.agriculture;
        const indDef = targetInd - city.jobs.industry;
        const svcDef = targetSvc - city.jobs.services;
        if (agriDef >= indDef && agriDef >= svcDef && agriDef > 0) {
          city.jobs.agriculture += 1;
        } else if (indDef >= svcDef && indDef > 0) {
          city.jobs.industry += 1;
        } else if (svcDef > 0) {
          city.jobs.services += 1;
        } else if (i % 5 === 0) {
          city.jobs.agriculture += 1;
        } else if (i % 5 === 1 || i % 5 === 2) {
          city.jobs.industry += 1;
        } else {
          city.jobs.services += 1;
        }
      }
    } else {
      reserves.jobs = 0;
    }

    bedFunds = expansionBudget * (housingCapped ? 0.28 : 0.13);
    if (city.healthBeds < maxBeds) {
      const totalBedFunds = reserves.beds + bedFunds;
      const rawBeds = Math.floor(totalBedFunds / bedUnitCost);
      const addedBeds = Math.min(rawBeds, maxBeds - city.healthBeds);
      reserves.beds = Math.max(0, totalBedFunds - addedBeds * bedUnitCost);
      city.healthBeds += addedBeds;
    } else {
      reserves.beds = 0;
    }

    schoolFunds = expansionBudget * (housingCapped ? 0.25 : 0.1);
    if (city.schoolSeats < maxSeats) {
      const totalSeatFunds = reserves.seats + schoolFunds;
      const rawSeats = Math.floor(totalSeatFunds / seatUnitCost);
      const addedSeats = Math.min(rawSeats, maxSeats - city.schoolSeats);
      reserves.seats = Math.max(0, totalSeatFunds - addedSeats * seatUnitCost);
      city.schoolSeats += addedSeats;
    } else {
      reserves.seats = 0;
    }
  }

  // Depreciate unfunded housing units down to minimal community shelter floor
  const minCommunityHousing = Math.max(8, Math.round(pop * 0.18));
  const housingMaintenanceBudget = housingCapped ? expansionBudget * 0.42 : housingFunds;
  const housingMaintenanceNeed = currentTotalHousing * housingUnitCost * 0.02;
  if (
    currentTotalHousing > minCommunityHousing &&
    housingMaintenanceBudget < housingMaintenanceNeed
  ) {
    const deficit = clamp(
      1 - housingMaintenanceBudget / Math.max(1, housingMaintenanceNeed),
      0,
      1
    );
    reserves.housingDecay =
      (reserves.housingDecay ?? 0) + currentTotalHousing * 0.015 * deficit;
    const lostHouses = Math.floor(reserves.housingDecay);
    if (lostHouses > 0) {
      reserves.housingDecay -= lostHouses;
      const resDistricts = [
        city.districts.center,
        city.districts.industrial,
        city.districts.popular,
        city.districts.upscale,
        city.districts.agricultural,
      ];
      let remainingLoss = Math.min(
        lostHouses,
        Math.max(0, currentTotalHousing - minCommunityHousing)
      );
      while (remainingLoss > 0) {
        resDistricts.sort(
          (a, b) => b.housingCapacity - b.householdsCount - (a.housingCapacity - a.householdsCount)
        );
        const target = resDistricts[0]!;
        if (target.housingCapacity <= 1) break;
        target.housingCapacity -= 1;
        remainingLoss -= 1;
      }
    }
  } else {
    reserves.housingDecay = 0;
  }

  // Depreciate unfunded hospital beds and school seats down to minimal community floors
  const bedMaintenanceBudget = fiscal.healthBudget + bedFunds;
  const bedMaintenanceNeed = city.healthBeds * bedUnitCost * 0.08;
  const minCommunityBeds = Math.max(1, Math.round(pop * 0.018));
  if (city.healthBeds > minCommunityBeds && bedMaintenanceBudget < bedMaintenanceNeed) {
    const deficit = clamp(1 - bedMaintenanceBudget / Math.max(1, bedMaintenanceNeed), 0, 1);
    reserves.bedDecay = (reserves.bedDecay ?? 0) + city.healthBeds * 0.02 * deficit;
    const lostBeds = Math.floor(reserves.bedDecay);
    if (lostBeds > 0) {
      reserves.bedDecay -= lostBeds;
      city.healthBeds = Math.max(minCommunityBeds, city.healthBeds - lostBeds);
    }
  } else {
    reserves.bedDecay = 0;
  }

  const seatMaintenanceBudget = fiscal.educationBudget + schoolFunds;
  const seatMaintenanceNeed = city.schoolSeats * seatUnitCost * 0.08;
  const minCommunitySeats = Math.max(2, Math.round(pop * 0.028));
  if (city.schoolSeats > minCommunitySeats && seatMaintenanceBudget < seatMaintenanceNeed) {
    const deficit = clamp(1 - seatMaintenanceBudget / Math.max(1, seatMaintenanceNeed), 0, 1);
    reserves.seatDecay = (reserves.seatDecay ?? 0) + city.schoolSeats * 0.02 * deficit;
    const lostSeats = Math.floor(reserves.seatDecay);
    if (lostSeats > 0) {
      reserves.seatDecay -= lostSeats;
      city.schoolSeats = Math.max(minCommunitySeats, city.schoolSeats - lostSeats);
    }
  } else {
    reserves.seatDecay = 0;
  }

  // Balanced attrition when formal jobs exceed workforce-adjusted ceiling
  const currentFormalJobs = city.jobs.agriculture + city.jobs.industry + city.jobs.services;
  if (currentFormalJobs > maxFormalJobs) {
    const excessJobs = currentFormalJobs - maxFormalJobs;
    let toRemove = Math.min(excessJobs, Math.ceil(excessJobs * (statelessMarket ? 0.45 : 0.15)));
    const {
      minAgri,
      targetAgri: trimTargetAgri,
      targetInd: trimTargetInd,
      targetSvc: trimTargetSvc,
    } = computeTargetSectorJobs(city, gov, econ, maxFormalJobs, pop, statelessMarket);

    while (toRemove > 0) {
      const agriSurplus =
        city.jobs.agriculture > minAgri ? city.jobs.agriculture - trimTargetAgri : -Infinity;
      const indSurplus =
        city.jobs.industry > 3 ? city.jobs.industry - trimTargetInd : -Infinity;
      const svcSurplus =
        city.jobs.services > 3 ? city.jobs.services - trimTargetSvc : -Infinity;
      if (agriSurplus === -Infinity && indSurplus === -Infinity && svcSurplus === -Infinity) {
        break;
      }
      if (agriSurplus >= indSurplus && agriSurplus >= svcSurplus) {
        city.jobs.agriculture -= 1;
      } else if (indSurplus >= svcSurplus) {
        city.jobs.industry -= 1;
      } else {
        city.jobs.services -= 1;
      }
      toRemove -= 1;
    }
  }

  // Technology growth: 0.5% to 3% base with diminishing frontier returns & human-capital scaling.
  // M-15 (documented elasticity): the driver weighs schooling 35%, innovation incentive 45% and
  // capital intensity 20%. With the rest equal, innovation 0.90 against 0.25 yields about 1.5x the
  // technology at Year 200. The 0.5% floor is scaled by schooling (x0.12 without schools), by the
  // population's critical mass, by corruption and by repression, so it is not a free floor.
  const avgEducation = fiscal.avgEducation;
  const capitalIntensityRatio = clamp((city.capital / Math.max(1, gdp)) / 4.2, 0.25, 1.0);
  const techDriver = clamp(
    0.35 * (avgEducation / 5) +
      0.45 * econ.innovationIncentive +
      0.2 * capitalIntensityRatio,
    0,
    1
  );
  const frontierDamping = computeTechFrontierDamping(city.technology);
  const popMassFactor = clamp(pop / 60, 0.05, 1);
  const humanCapitalTechFactor = computeHumanCapitalTechFactor(avgEducation);
  const corruptionTechDrag = 1 - Math.max(0, gov.corruption - 0.15) * 0.65;
  const researchInfra = clamp(
    0.48 + 0.58 * gov.stateCapacity + 0.14 * econ.innovationIncentive,
    0.48,
    1.05
  );
  const libertyTechFactor = (0.78 + 0.28 * gov.civilLiberty) * researchInfra;
  const repressionTechDrag =
    1 -
    0.30 * Math.max(0, gov.repression - 0.35) -
    0.22 * Math.max(0, gov.religiousInfluence - 0.45);
  const techGrowth =
    (SIMULATION_CONFIG.economy.minTechGrowthRate +
      techDriver * (SIMULATION_CONFIG.economy.maxTechGrowthRate - SIMULATION_CONFIG.economy.minTechGrowthRate)) *
    frontierDamping *
    popMassFactor *
    humanCapitalTechFactor *
    corruptionTechDrag *
    libertyTechFactor *
    repressionTechDrag *
    (statelessMarket ? 0.4 : 1);
  city.technology = Number((city.technology * (1 + techGrowth)).toFixed(5));

  return {
    privateInvestment,
    capitalInvestmentAllocated,
    urbanExpansionAllocated,
    capitalDepreciation,
  };
}

/**
 * Step 5: Prices & Consumption per Household (Section 4.4)
 */
export function runPricesAndConsumptionStep(
  year: number,
  persons: Person[],
  households: Household[],
  city: CityState,
  econ: EconomicSystemModule
): ConsumptionStepResult {
  const result: ConsumptionStepResult = {
    householdConsumption: 0,
    privateHouseholdSavings: 0,
    householdDissaving: 0,
    communalSavingsToTreasury: 0,
    communalSocializedToTreasury: 0,
  };
  const living = persons.filter((p) => p.alive);
  if (living.length === 0) return result;

  let foodDemand = 0;
  let workforceCount = 0;
  let employedCount = 0;
  const byId = new Map<number, Person>();
  for (const p of living) {
    byId.set(p.id, p);
    const age = year - p.birthYear;
    foodDemand +=
      age < 18
        ? SIMULATION_CONFIG.economy.childFoodUnitRequirement
        : SIMULATION_CONFIG.economy.adultFoodUnitRequirement;
    if (age >= 18 && age < 65) {
      workforceCount += 1;
      if (p.employed) employedCount += 1;
    }
  }
  city.foodDemand = Math.max(1, foodDemand);

  const employmentRate = workforceCount > 0 ? employedCount / workforceCount : 0.9;
  const foodRatio = city.food / city.foodDemand;
  const scarcityPressure =
    foodRatio < 1
      ? (1 - foodRatio) * SIMULATION_CONFIG.economy.foodScarcityPriceSensitivity
      : -Math.min(0.14, Math.log1p(foodRatio - 1) * 0.08);
  const demandPressure = clamp((employmentRate - 0.85) * 0.35, -0.08, 0.06);
  const isPlanned = econ.planning > 0.7;
  const minPrice = isPlanned ? 0.98 : SIMULATION_CONFIG.economy.minPriceIndex;
  const regimeInflation = econ.planning * 0.1;
  const targetPrice = clamp(
    1.0 + scarcityPressure + demandPressure + regimeInflation,
    minPrice,
    SIMULATION_CONFIG.economy.maxPriceIndex
  );
  city.priceIndex = Math.max(
    minPrice,
    Number((0.6 * city.priceIndex + 0.4 * targetPrice).toFixed(4))
  );

  const isCommunalNoPrivateProp = econ.privateProperty <= 0.05;
  const costIdx = computeLivingCostIndex(city.technology, city.priceIndex, econ.id);
  const visitedIds = new Set<number>();

  for (const hh of households) {
    const members = hh.memberIds
      .map((id) => byId.get(id))
      .filter((m): m is Person => Boolean(m));
    if (members.length === 0) continue;

    let totalIncome = 0;
    let totalWealth = 0;
    let totalSubsistenceCost = 0;

    for (const m of members) {
      visitedIds.add(m.id);
      const age = year - m.birthYear;
      const baseCost =
        age < 18
          ? SIMULATION_CONFIG.economy.subsistenceCostChild
          : SIMULATION_CONFIG.economy.subsistenceCostAdult;
      totalSubsistenceCost += baseCost * costIdx;
      totalIncome += m.annualIncome;
      totalWealth += Math.max(0, m.wealth);
    }

    const availableToSpend = totalIncome + totalWealth * 0.2;
    let incomeHunger = 0;
    if (availableToSpend < totalSubsistenceCost) {
      incomeHunger = clamp(
        (totalSubsistenceCost - availableToSpend) / Math.max(1, totalSubsistenceCost),
        0,
        1
      );
    }

    if (isPlanned) {
      const rationHunger = foodRatio < 1 ? clamp((1 - foodRatio) * 1.15, 0, 1) : 0;
      const plannedHunger = clamp(Math.max(incomeHunger, rationHunger), 0, 1);
      for (const m of members) {
        m.hunger = plannedHunger;
        const surplus = Math.max(0, m.annualIncome - totalSubsistenceCost / members.length);
        const sav = surplus * SIMULATION_CONFIG.economy.savingsRate * 0.5;
        result.householdConsumption += m.annualIncome - sav;
        if (isCommunalNoPrivateProp) {
          city.treasury += sav;
          result.communalSavingsToTreasury += sav;
          const personalBuffer = (totalSubsistenceCost / members.length) * 0.5;
          const excess = Math.max(0, m.wealth - personalBuffer);
          if (excess > 0) {
            const socialized = excess * 0.12;
            m.wealth -= socialized;
            city.treasury += socialized;
            result.communalSocializedToTreasury += socialized;
          }
        } else {
          m.wealth = Math.max(0, m.wealth + sav);
          result.privateHouseholdSavings += sav;
        }
      }
      continue;
    }

    let physicalHunger = 0;
    if (foodRatio < 0.98) {
      const avgIncomePerMember = totalIncome / members.length;
      const affordabilityFactor = clamp(avgIncomePerMember / (2000 * costIdx), 0.3, 1.5);
      physicalHunger = clamp((1 - foodRatio) / affordabilityFactor, 0, 1);
    }

    const householdHunger = clamp(Math.max(incomeHunger, physicalHunger * 0.85), 0, 1);
    const surplus = totalIncome - totalSubsistenceCost;

    if (surplus > 0) {
      let hhSavingsTotal = 0;
      for (const m of members) {
        m.hunger = householdHunger;
        const share = m.annualIncome > 0 ? m.annualIncome / Math.max(1, totalIncome) : 1 / members.length;
        const savingsAmount = surplus * share * SIMULATION_CONFIG.economy.savingsRate;
        hhSavingsTotal += savingsAmount;
        if (isCommunalNoPrivateProp) {
          city.treasury += savingsAmount;
          result.communalSavingsToTreasury += savingsAmount;
          const personalBuffer = (totalSubsistenceCost / members.length) * 0.5;
          const excess = Math.max(0, m.wealth - personalBuffer);
          if (excess > 0) {
            const socialized = excess * 0.12;
            m.wealth -= socialized;
            city.treasury += socialized;
            result.communalSocializedToTreasury += socialized;
          }
        } else {
          m.wealth = Math.max(0, m.wealth + savingsAmount);
          result.privateHouseholdSavings += savingsAmount;
        }
      }
      result.householdConsumption += totalIncome - hhSavingsTotal;
    } else {
      let hhDrawTotal = 0;
      for (const m of members) {
        m.hunger = householdHunger;
        if (m.wealth > 0) {
          const draw = Math.min(m.wealth, Math.abs(surplus) / members.length);
          m.wealth = Math.max(0, m.wealth - draw);
          hhDrawTotal += draw;
        }
      }
      result.householdDissaving += hhDrawTotal;
      result.householdConsumption += totalIncome + hhDrawTotal;
    }
  }

  // Defensive accounting if any living person is temporarily detached from households
  for (const p of living) {
    if (!visitedIds.has(p.id)) {
      result.householdConsumption += p.annualIncome;
    }
  }

  return result;
}

/**
 * Step 5: Labor Market & Role Tier Mobility (Section 4.5)
 */
export function runLaborMarketStep(
  year: number,
  persons: Person[],
  city: CityState,
  econ: EconomicSystemModule,
  eventEffects: EventAggregatedEffects,
  logs: SimulationEvent[],
  prng: SeededPRNG,
  gov?: GovernmentModule
): void {
  const living = persons.filter((p) => p.alive);
  const byId = new Map<number, Person>();
  for (const p of living) byId.set(p.id, p);

  const jobSeekers: Array<{ person: Person; score: number }> = [];

  for (const p of living) {
    const age = year - p.birthYear;
    if (age < 18 || age >= 65) {
      p.employed = false;
      p.sector = 'none';
      continue;
    }

    let tieBonus = 0;
    for (const t of p.ties) {
      const target = byId.get(t.targetId);
      if (target && target.employed) {
        tieBonus += t.strength * 0.25;
      }
    }

    const score =
      (p.education + 1) *
      (0.4 + 0.6 * (p.health / 100)) *
      (1 + Math.min(1.5, tieBonus)) *
      (0.85 + 0.3 * p.conscientiousness);

    jobSeekers.push({ person: p, score });
  }

  jobSeekers.sort((a, b) => (b.score !== a.score ? b.score - a.score : a.person.id - b.person.id));

  const formalCapacityMult = gov && isStatelessMarketBreakdown(gov, econ, city) ? 0.85 : 1;
  const shockMult = Math.max(0.4, 1 - eventEffects.unemploymentShock) * formalCapacityMult;
  // P2-19: a heavy tax wedge moves urban hiring off the books, so fewer formal slots in industry
  // and services are filled. Farm jobs are left out: food supply does not depend on payroll tax.
  const taxWedgeMult = gov ? computeTaxDistortionMult(gov, econ) : 1;
  const available: Record<FormalSector, number> = {
    agriculture: Math.max(1, Math.floor(city.jobs.agriculture * shockMult)),
    industry: Math.max(1, Math.floor(city.jobs.industry * shockMult * taxWedgeMult)),
    services: Math.max(1, Math.floor(city.jobs.services * shockMult * taxWedgeMult)),
  };

  const { roleTierMin, roleTierMax } = SIMULATION_CONFIG.economy;
  const perFarmerOutput = Math.max(
    1,
    city.foodPerFarmerBase *
      city.technology *
      computeSoilYieldFactor(city.soilFertility) *
      econ.productiveEfficiency *
      1.1
  );
  const neededFarmers = Math.max(3, Math.ceil((city.foodDemand * 1.15) / perFarmerOutput));
  const foodDeficit = city.food < city.foodDemand * 1.12;
  let assignedFarmers = 0;

  for (const { person } of jobSeekers) {
    const prevEmployed = person.employed;
    const prevSector = person.sector;

    const needsAgriUrgent = foodDeficit && available.agriculture > 0 && assignedFarmers < neededFarmers;
    const preferences: FormalSector[] =
      person.district === 'agricultural' ||
      (needsAgriUrgent && (prevSector === 'none' || prevSector === 'informal'))
        ? ['agriculture', 'industry', 'services']
        : person.district === 'industrial'
          ? ['industry', 'services', 'agriculture']
          : ['services', 'industry', 'agriculture'];

    const frictionalProb =
      econ.planning <= 0.7
        ? SIMULATION_CONFIG.economy.frictionalUnemploymentRate * (0.4 + 0.6 * econ.market)
        : 0;
    const inFriction = year > 0 && frictionalProb > 0 && prng.chance(frictionalProb);

    let assigned: FormalSector | null = null;
    if (!inFriction) {
      if (
        needsAgriUrgent &&
        prevSector !== 'agriculture' &&
        assignedFarmers < Math.ceil(neededFarmers * 0.7)
      ) {
        assigned = 'agriculture';
      } else if (
        (prevSector === 'agriculture' || prevSector === 'industry' || prevSector === 'services') &&
        available[prevSector] > 0
      ) {
        assigned = prevSector;
      } else {
        for (const s of preferences) {
          if (available[s] > 0) {
            assigned = s;
            break;
          }
        }
      }
    }

    if (assigned !== null) {
      available[assigned] -= 1;
      person.sector = assigned;
      person.employed = true;
      if (assigned === 'agriculture') assignedFarmers += 1;
    } else if (!inFriction && econ.planning > 0.7) {
      // M-17: planned workers beyond formal job capacity enter hidden underemployment (informal productivity)
      person.sector = 'informal';
      person.employed = true;
    } else if (inFriction) {
      // Natural job turnover/search friction (brief unemployment or fallback to informal)
      const enterInformal = econ.market > 0.35 && prng.chance(0.45 * econ.market);
      if (enterInformal) {
        person.sector = 'informal';
        person.employed = true;
      } else {
        person.sector = 'none';
        person.employed = false;
      }
    } else {
      const canEnterInformal = prng.chance(0.75 * (0.5 + 0.5 * econ.market));
      if (canEnterInformal) {
        person.sector = 'informal';
        person.employed = true;
      } else {
        person.sector = 'none';
        person.employed = false;
      }
    }

    // Organic upward/downward career mobility of roleTier (preserves Year 1-10 stratification & prevents Y1000 ceiling crowding)
    if (year > 0) {
      const age = year - person.birthYear;
      if (person.employed && person.sector !== 'informal') {
        const tierSpan = Math.max(0.1, roleTierMax - roleTierMin);
        const ceilingRoom = clamp((roleTierMax - person.roleTier) / tierSpan, 0.04, 1);
        const meritScore = clamp(
          0.35 + 0.45 * (person.education / 5) + 0.35 * person.conscientiousness,
          0.25,
          1.15
        );
        const promoChance = clamp(
          (0.032 + 0.036 * meritScore) * Math.pow(ceilingRoom, 1.15),
          0.008,
          0.14
        );
        if (prng.chance(promoChance)) {
          person.roleTier = clamp(person.roleTier * prng.range(1.03, 1.1), roleTierMin, roleTierMax);
        } else if (year > 15) {
          // Mild age-60+ career step-down and skill/inequality sorting keeps distribution wide across centuries
          if (age >= 60 && person.roleTier > 1.3 && prng.chance(0.08)) {
            person.roleTier = clamp(person.roleTier * 0.93, roleTierMin, roleTierMax);
          } else if (person.education <= 2 && person.roleTier > 0.75 && econ.naturalInequality > 0.45 && prng.chance(0.035 * econ.naturalInequality)) {
            person.roleTier = clamp(person.roleTier * 0.96, roleTierMin, roleTierMax);
          }
        }
      } else if (!person.employed) {
        person.roleTier = clamp(person.roleTier * 0.96, roleTierMin, roleTierMax);
      }
    }

    if (prevEmployed && !person.employed && year > 0) {
      logs.push({
        year,
        type: 'job_change',
        personId: person.id,
        district: person.district,
        descriptionPt: `${person.name} perdeu o emprego.`,
      });
    } else if (!prevEmployed && person.employed && person.sector !== 'informal' && year > 0) {
      logs.push({
        year,
        type: 'job_change',
        personId: person.id,
        district: person.district,
        descriptionPt: `${person.name} conseguiu emprego formal no setor de ${person.sector === 'agriculture' ? 'agricultura' : person.sector === 'industry' ? 'indústria' : 'serviços'}.`,
      });
    }
  }
}
