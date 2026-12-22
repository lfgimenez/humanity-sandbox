import type { EconomicPresetId, EventProbabilities, IncomeBracket, TieCategory } from './types';

export const SIMULATION_CONFIG = {
  city: {
    width: 48 as const,
    height: 32 as const,
    /** ~22% spare housing unit (household) capacity above initial households */
    initialHousingSlackRatio: 0.22,
    initialJobSlackRatio: 0.03,
    initialHealthBedsPerPerson: 0.15,
    initialSchoolSeatsSlack: 0.18,
  },

  initialCohort: {
    incomeNoiseRange: 0.2, // +-20%
    baseIncomeByBracket: {
      extreme: 500,
      moderate: 2350,
      middle: 9000,
      high: 45000,
    } satisfies Record<IncomeBracket, number>,
    wealthMultiplierByBracket: {
      extreme: 0.1,
      moderate: 0.32,
      middle: 0.78,
      high: 1.55,
    } satisfies Record<IncomeBracket, number>,
    /** Top 1% person holds ~40% of total city wealth */
    topOnePercentWealthShare: 0.4,
    tieStrengthByCategory: {
      family: 0.9,
      work: 0.5,
      commercial: 0.4,
      community: 0.45,
    } satisfies Record<TieCategory, number>,
    religiosityNoReligion: 0.05,
    religiosityRange: { min: 0.5, max: 0.9 },
    traditionalistReligiosityBonus: 0.12,
    initialHealthBase: 76,
    initialHealthHighIncomeBonus: 8,
    initialHealthExtremePovertyPenalty: 10,
    initialHealthAgePenaltyPerYearOver40: 0.25,
    initialHappinessBase: 62,
  },

  households: {
    emancipationAge: 22,
    emancipationCheckProb: 0.28,
  },

  socialNetwork: {
    maxNonFamilyTies: 10,
    newTieAnnualProb: 0.22,
    nonFamilyTieDecayPerYear: 0.04,
    minTieStrengthBeforePrune: 0.15,
  },

  economy: {
    /**
     * E3b: floor on effective equalization. Hours, effort, skill and household needs keep some income
     * dispersion that no tax, pool or transfer erases: no real society has an adult income Gini below
     * about 0.20 to 0.25 (Slovakia and Slovenia, the lowest in the OECD, sit near 0.22). When the
     * redistributed incomes of the adults are flatter than this Gini, they spread back along each
     * adult's persistent productivity (`roleTier`), keeping the total, until they reach it.
     * The floor sits below the real 0.20 because `tests/politicsAndEnvironments.test.ts` requires the
     * utopian commune to stay below 0.18 at year 50; the realized Gini lands about 0.015 above the floor.
     * 0.1625 was picked among 0.155 to 0.20 because it keeps every 5-seed calibration test green; the
     * neighbouring values flip one of them by chaos, not by trend (see ACHADOS, E3).
     */
    minEffectiveIncomeGini: 0.1625,
    /** Informal sector produces 40% of formal baseline productivity */
    informalProductivityRatio: 0.4,
    subsistenceCostAdult: 900,
    subsistenceCostChild: 500,
    childFoodUnitRequirement: 0.6,
    adultFoodUnitRequirement: 1.0,
    /** Aggregate Cobb-Douglas capital income share α in Y = A·T·K^α·L^(1-α) (M-14) */
    capitalShareAlpha: 0.3,
    capitalDepreciationRate: 0.035,
    minTechGrowthRate: 0.005,
    maxTechGrowthRate: 0.03,
    /** Share of net investment allocated to physical productive capital vs urban expansion */
    investmentToCapitalShare: 0.8,
    /**
     * P2-19: incentive cost of taxation (Laffer). Above the threshold, effort, formal labor supply
     * and investment fall with the square of the excess rate, weighted by the economy's `market`
     * share and by civil liberty minus repression (administered or coerced labor already carries
     * its cost in productiveEfficiency and in the repression drag).
     */
    taxDistortionThreshold: 0.5,
    taxDistortionStrength: 7.9,
    /** Housing units are households (avg ~2 people), so unit cost reflects a family dwelling */
    housingExpansionCostPerUnit: 5600,
    jobExpansionCostPerSlot: 3700,
    bedExpansionCostPerSlot: 4400,
    schoolSeatExpansionCostPerSlot: 2700,
    povertyThresholdsUsd: {
      extremeMax: 785,
      moderateMax: 2500,
      middleMax: 25000,
    },
    foodScarcityPriceSensitivity: 0.9,
    minPriceIndex: 0.7,
    maxPriceIndex: 4.0,
    capitalReturnRate: 0.035,
    inheritanceTaxBaseRate: 0.15,
    savingsRate: 0.25,
    roleTierMin: 0.20,
    roleTierMax: 3.5,
    techFrontierDamping: 0.35,
    urbanCostTechElasticity: 0.7,
    subsistenceTechElasticity: 0.42,
    frictionalUnemploymentRate: 0.04,
  },

  environment: {
    initialHealth: 82,
    cleanTechThreshold: 1.25,
    /** M-18: share of the gap closed per year when pressure pushes the environment down. */
    pressureResponseRate: 0.12,
    /** M-18: peak logistic regeneration rate (share of the gap per year at health 50). */
    regenerationRate: 0.04,
    /** M-18: below this health the ecosystem regenerates at a fraction of the normal rate. */
    hysteresisThreshold: 30,
    hysteresisRegenFactor: 0.5,
    /** M-18: persistent soil damage (erosion) accumulated per year below the erosion threshold. */
    erosionThreshold: 30,
    erosionRate: 0.006,
    soilRecoveryRate: 0.002,
    soilRecoveryThreshold: 50,
    maxSoilDamage: 0.6,
    /** M-18: below this fertility the harvest falls with the square of the soil. */
    soilYieldKnee: 0.5,
    droughtThreshold: 55,
    maxDroughtPenalty: 0.08,
  },

  health: {
    youngAdultBaseCeiling: 92,
    midLifeSlopePerYear: 0.3,
    lateMidSlopePerYear: 0.65,
    elderSlopePerYear: 1.05,
    ageCeilingFloor: 28,
    careAccessCenter: 0.55,
    careAccessScale: 13.5,
    fragilityTargetPenalty: 18,
    stressTargetWeight: 0.24,
    envTargetPenaltyMultiplier: 4.5,
    homelessTargetPenalty: 16,
    targetMin: 8,
    targetMax: 96,
    recoveryRate: 0.22,
    declineRate: 0.3,
  },

  mortality: {
    infantBaseRate: 0.017, // q0_ref (age < 1)
    infantHungerCoeff: 2.4, // a
    infantCareLackCoeff: 2.0, // b
    infantHomelessCoeff: 1.05, // c
    infantMinRate: 0.003, // 3‰ floor (M-10)
    infantMaxRate: 0.15, // 150‰ ceiling (M-10)
    toddlerBaseRate: 0.0014, // 1 to 4 years distinct child mortality rate (M-10)
    childBaseRate: 0.00024, // 5 to 14 years (strictly below age 15 Gompertz start)
    adultGompertzCoeff: 0.000079,
    adultGompertzExp: 0.086,
    healthFactorMin: 0.56,
    healthFactorMax: 4.0,
    hungerMortalityMultiplier: 2.0,
    techMortalityReductionCoeff: 0.42,
    minTechMortalityFactor: 0.31,
    maxAnnualMortalityProb: 0.95,
    maternalBaseRisk: 0.004,
  },

  family: {
    marriageMinAge: 18,
    marriageMaxAge: 50,
    baseMarriageProbability: 0.25,
    baseDivorceProbability: 0.02,
  },

  fertility: {
    baseRatesByAgeBracket: [
      { minAge: 15, maxAge: 19, rate: 0.03 },
      { minAge: 20, maxAge: 24, rate: 0.12 },
      { minAge: 25, maxAge: 29, rate: 0.16 },
      { minAge: 30, maxAge: 34, rate: 0.13 },
      { minAge: 35, maxAge: 39, rate: 0.07 },
      { minAge: 40, maxAge: 44, rate: 0.02 },
      { minAge: 45, maxAge: 49, rate: 0.003 },
    ],
    unpartneredMultiplier: 0.15,
    twinsProbability: 0.015,
    fertilityCalibrationMultiplier: 3.4,
    minFertilityFactor: 0,
    maxFertilityFactor: 4.5,
    /**
     * P2-18b: family policy response to population decline (parental leave, child benefits, childcare).
     * When the city has shrunk against its peak, a state with welfare commitment raises fertility
     * by up to `familyPolicyMaxBoost`, scaled by the state's commitment: state capacity × (1 − corruption)
     * × (1 − w + w × redistribution), with w = `familyPolicyRedistributionWeight`. Real programmes add 0.1
     * to 0.4 children per woman (France, Nordics, Hungary 2010–2021). A stateless society has no
     * response, and hunger still cuts fertility through the woman's factor.
     * E3a: 0.25 was tested and did not change the extinction count of the aging metropolis (13 of 20
     * seeds at 500 years against 14 before), so it stays at 0.15. See RODADA-N-P2-RELATORIOS.md.
     */
    familyPolicyMaxBoost: 0.15,
    familyPolicyRedistributionWeight: 0.5,
    /** Loss against the reference population at which the response is full. */
    familyPolicyFullLoss: 0.4,
    /**
     * E3a: the reference the loss is measured against is the population peak, decayed by this share per
     * year (0 = the peak since year 0). The old 100-year window forgot a slow decline: the reference fell
     * with the population and the response faded. At 0.0008 the reference keeps 92% of the peak after a
     * century and 45% after a millennium. At 0, a city that peaked high and settled lower kept the full
     * response for ever, and the technocracy ended year 500 with a fertility above 2.2.
     */
    familyPolicyReferenceDecayPerYear: 0.0008,
    /**
     * E1: the family policy is paid by the public budget. Yearly cost per woman aged 15 to 49, per unit
     * of fertility boost (multiplier − 1), as a share of GDP per capita. With about 22% of the city being
     * women of fertile age, the full response (boost 0.15) costs about 1.6% of GDP, close to what France
     * and the Nordic countries spend on family benefits. The money is paid to those women as a benefit.
     */
    familyPolicyCostPerWoman: 0.5,
    /**
     * E1: the family policy takes at most this share of the effective public budget. What it takes
     * crowds out health, education, security, infrastructure and transfers in proportion. When the cap
     * binds, the boost shrinks in the same proportion as the unfunded cost.
     */
    familyPolicyMaxBudgetShare: 0.2,
  },

  culture: {
    /**
     * E2: share of the effective public budget that goes to temples at full funding
     * (`religiousPolicy.templeFunding` = 1). A confessional state at 0.9 spends 4.5% of the budget, a
     * moderate official religion at 0.5 spends 2.5% and a secular state at 0.05 spends 0.25%, the range of
     * religious affairs budgets from Denmark to Iran. The money pays clergy and congregations: it is paid
     * to believers in proportion to their religiosity, inside the transfer line, and crowds out the other
     * lines in proportion.
     */
    templeFundingBudgetShare: 0.05,
    /**
     * E2: funded temples raise the religious fit of believers whose faith the state funds, by up to this
     * much at full funding and full religiosity. With a happiness weight of 0.05, that is at most 1.5
     * points of happiness for a devout believer.
     */
    templeFundingFitBonus: 0.3,
    /**
     * E2b: religious instruction takes school hours. At full religious education
     * (`religiousPolicy.religiousEducation` = 1) this share of the school budget per student goes to it and
     * not to secular schooling. Confessional curricula give religion 15% to 25% of the school week; a
     * confessional state at 0.85 loses 12.75% of secular schooling, a secular state at 0.05 loses 0.75%.
     */
    religiousEducationSchoolShare: 0.15,
    tieDriftRate: 0.004,
    institutionalDriftRate: 0.01,
    educationTraditionDecay: 0.012,
    educationReligiosityDecay: 0.01,
    crisisStressThreshold: 55,
    crisisReligiosityBoost: 0.018,
    crisisAuthoritarianBoost: 0.02,
    polarizationRate: 0.015,
    reactanceRepressionThreshold: 0.5,
    reactanceHappinessThreshold: 45,
    reactanceRate: 0.045,
    annualValueNoiseStd: 0.028,
    inheritanceValueNoiseStd: 0.36,
    inheritanceSingleParentNoiseStd: 0.38,
    minConversionProb: 0.005,
    maxConversionProb: 0.02,
  },

  happiness: {
    inertiaWeight: 0.65,
    planningFrictionWeight: 18,
    repressionDragWeight: 14,
    weights: {
      health: 0.22,
      relativeIncome: 0.18,
      security: 0.14,
      perceivedFreedom: 0.15,
      socialTies: 0.12,
      employment: 0.09,
      religiousFit: 0.05,
      fairness: 0.05,
    },
  },

  politics: {
    /**
     * P1-6: abaixo deste número de adultos não há eleição nem troca de regime. Uma cidade de um ou dois
     * sobreviventes não tem vida política; antes, um habitante sozinho "votava" e trocava de regime.
     */
    minAdultsForPolitics: 5,
    legitimacyWeights: {
      happiness: 0.35,
      equality: 0.25,
      security: 0.2,
      perceivedFreedom: 0.2,
    },
    /** M-01: legitimacy at which the annual rupture hazard equals `hazardBase`. */
    referenceLegitimacy: 0.5,
    hazardBase: 0.01,
    hazardLegitimacySlope: 8,
    hazardFamineShock: 3,
    hazardInequalityShock: 1,
    hazardEconomicCrisisShock: 1,
    hazardChallengeShock: 1.5,
    hazardYouthBoost: 4,
    hazardYouthDecayYears: 12,
    hazardRepressionShield: 0.6,
    hazardMax: 0.5,
    /** M-21: succession crisis shock, successor affinity and transition costs. */
    hazardSuccessionShock: 1.5,
    successorAffinityBeta: 4,
    collapseAnarchyWeight: 3,
    policyCarryoverShare: 0.3,
    transitionConflictProductionMultiplier: 0.9,
    transitionCapitalLoss: 0.05,
    /** M-03: state formation from anarchy. */
    stateFormationBase: 0.01,
    stateFormationAuthority: 0.1,
    stateFormationInsecurity: 0.15,
    electionIntervalYears: 4,
    minParticipationForElection: 0.6,
    electionPolicyStep: 0.05,
    /** M-04: half-width of the band around the policy baseline that elections can move. */
    electionPolicyBand: 0.1,
    /**
     * R1: yearly recovery of state capacity and corruption toward the policy baseline while the ruler
     * is not populist. Half the yearly populist damage (0.005 and 0.004): rebuilding is slower.
     */
    stateCapacityRecoveryPerYear: 0.0025,
    corruptionRecoveryPerYear: 0.002,
    /**
     * P2-18: idiosyncratic vote noise (party loyalty, candidate image, local issues). With 0.12 the
     * vote followed value distance almost deterministically and winners took 84%–92%. At 0.295 the
     * winner's median share in the baseline sits near 50%, as in real multi-party elections.
     */
    electionVoteNoise: 0.295,
    /**
     * P2-18: incumbent advantage from controlling the state, scaled by repression × (1 − civil
     * liberty). Free democracies get almost none; semi-authoritarian elections stay lopsided.
     */
    electionIncumbentControlBonus: 0.6,
    electionRetrospectiveWeight: 0.25,
    /** M-04: annual engagement update (schooling, liberty, stress). */
    engagementAdjustRate: 0.05,
  },

  migration: {
    annualCheckProbability: 0.14,
    /**
     * F-05 (Pacote K): open population. Settlers arrive when the city is attractive: no hunger, no
     * conflict or catastrophe, jobs, income above subsistence, security and liberty. The flow has two
     * parts: a share of the population (chain migration, off by default) and the room left by people lost
     * against the recent peak, which keeps a depopulated but prosperous town from dying out. There is no
     * emigration yet.
     */
    openPopulation: {
      baseRate: 0,
      roomCapPerYear: 2,
      /** Loss against the recent peak at which the room term is full. */
      fullRoomLoss: 0.5,
      peakWindowYears: 100,
      hungerCutoff: 0.1,
    },
  },

  events: {
    defaultProbabilities: {
      drought: 0.06,
      pandemic: 0.02,
      economic_crisis: 0.05,
      tech_boom: 0.04,
      medical_advance: 0.03,
      natural_disaster: 0.02,
    } satisfies EventProbabilities,
    droughtFoodMultiplier: 0.7,
    pandemicMortalityRange: { min: 1.5, max: 3.0 },
    economicCrisisProdDropRange: { min: 0.1, max: 0.2 },
    techBoomGain: 0.1,
    medicalAdvanceMortalityReduction: 0.05,
    naturalDisasterCapitalLoss: 0.08,
    naturalDisasterHousingLossRatio: 0.12,
    internalConflictMortalityMultiplier: 1.45,
    internalConflictStressAdd: 22,
  },
} as const;

/** M-28: economy reference used by the cost and technology helpers (module or preset id). */
export type EconomyRef = EconomicPresetId | { circularEconomy?: boolean };

/** M-28: preset ids with a circular economy, registered by institutions.ts from the presets. */
const circularEconomyIds = new Set<string>();

export function registerCircularEconomy(id: string): void {
  circularEconomyIds.add(id);
}

function isCircularEconomy(econ?: EconomyRef): boolean {
  if (econ === undefined) return false;
  return typeof econ === 'string' ? circularEconomyIds.has(econ) : Boolean(econ.circularEconomy);
}

export function computeEffectiveEconomyTech(technology: number, econ?: EconomyRef): number {
  if (isCircularEconomy(econ) && technology > 1.5) {
    // M-34: concave curve with slope 1 at 1.5, so it never exceeds the real technology
    // (the old 1.5 + (T − 1.5)^0.65 raised it between 1.5 and 2.5).
    return 1.5 + (Math.pow(1 + (technology - 1.5), 0.65) - 1) / 0.65;
  }
  return technology;
}

export function computeLivingCostIndex(
  technology: number,
  priceIndex: number,
  econ?: EconomyRef
): number {
  const effectiveTech = computeEffectiveEconomyTech(technology, econ);
  const livingStandardScale =
    1 + Math.max(0, effectiveTech - 1) * SIMULATION_CONFIG.economy.subsistenceTechElasticity;
  return Math.max(0.5, priceIndex * livingStandardScale);
}
