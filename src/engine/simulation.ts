import { SIMULATION_CONFIG } from './config';
import { loadInitialCohort } from '../data/loader';
import type { RawHumanityData } from '../data/rawTypes';
import {
  runCultureAndBeliefsStep,
  runHappinessStep,
  runMigrationStep,
} from './culture';
import { applyDecreeToState, applyPolicyPatchToState } from './decrees';
import {
  applyAnnualImmigration,
  computeFamilyPolicyFertilityMultiplier,
  computeOpenPopulationInflow,
  runEducationStep,
  runFamiliesStep,
  runHealthStep,
  runInheritanceStep,
  runMortalityStep,
  runReproductionStep,
  updateHousingAndHomelessStatus,
} from './demography';
import {
  beginRegimeTransition,
  calibrateEconomyBaseline,
  computeSoilFertilityFromEnvironment,
  runCapitalAndInfrastructureStep,
  runLaborMarketStep,
  runPricesAndConsumptionStep,
  runProductionStep,
  runTaxationAndBudgetStep,
} from './economy';
import { buildYearLedger } from './ledger';
import { getCityEnvironment } from './environments';
import { processChallengesStep } from './challenges';
import { aggregateEventEffects, processGlobalEvents } from './events';
import {
  GOVERNMENT_PRESETS,
  cloneEconomy,
  cloneGovernment,
  cloneReligiousPolicy,
  computeLegitimacyWithBreakdown,
  computePoliticalSpectrum,
  evaluatePoliticalStability,
  identifyOpinionLeaders,
  initializeActiveRuler,
  maintainActiveRuler,
  recoverInstitutions,
  runPeriodicElection,
} from './institutions';
import {
  captureYearSnapshots,
  computeGini,
  computeLineageReport,
  computeTotalFertilityRate,
  computeYearMetrics,
  toPersonStaticMeta,
} from './metrics';
import { SeededPRNG } from './prng';
import {
  SCORE_PILLAR_META,
  computeScenarioScore,
  computeSnapshotScore,
  gradeLabelForScore,
} from './scoring';
import type {
  GovernmentPresetId,
  HappinessBreakdown,
  LineageReport,
  MonteCarloBandPoint,
  MonteCarloExtendedSummary,
  MonteCarloMetricSummary,
  MonteCarloRegimeCount,
  MonteCarloResult,
  MonteCarloSeedRunResult,
  PersonStaticMeta,
  ScenarioConfig,
  ScheduledChallenge,
  ScheduledEvent,
  ScorePillarKey,
  SimulationEvent,
  SimulationEventType,
  SimulationRunOptions,
  SimulationState,
  SimulationSummary,
  WorkerInitPayload,
  YearMetrics,
} from './types';

const LIGHT_MODE_EVENT_TYPES = new Set<SimulationEventType>([
  'regime_change',
  'election',
  'global_event',
  'civilization_end',
]);

function computeAdultIncomeGini(year: number, statePersons: SimulationState['persons']): number {
  const incomes = statePersons
    .filter((p) => p.alive && year - p.birthYear >= 18)
    .map((p) => p.annualIncome);
  if (incomes.length <= 1) {
    return computeGini(statePersons.filter((p) => p.alive).map((p) => p.annualIncome));
  }
  return computeGini(incomes);
}

const INITIAL_HAPPINESS_BREAKDOWN: HappinessBreakdown = {
  healthContrib: 16.5,
  incomeContrib: 10.0,
  securityContrib: 9.8,
  freedomContrib: 12.0,
  tiesContrib: 4.5,
  employmentContrib: 7.0,
  religiousFitContrib: 4.3,
  fairnessContrib: 3.5,
  penaltyDrag: 2.0,
};

/**
 * Creates a fresh deterministic SimulationState at Year 0 from humanidade_100.json + ScenarioConfig.
 */
export function inferExtinctionCausePt(
  state: Pick<SimulationState, 'events' | 'metrics' | 'activeChallenges' | 'activeEvents' | 'city'>,
  endYear: number,
  recentYearLogs: SimulationEvent[]
): string {
  const recentDeaths = [...state.events, ...recentYearLogs].filter(
    (e) => e.type === 'death' && e.year >= Math.max(0, endYear - 12)
  );
  const lastAliveMetric = [...state.metrics].reverse().find((m) => m.population > 0);
  const activeCatastrophe =
    state.activeChallenges.find((c) => c.phase === 'active') ??
    state.activeChallenges[state.activeChallenges.length - 1];
  const recentGlobalCatastrophe = [...state.events, ...recentYearLogs]
    .filter(
      (e) =>
        e.type === 'global_event' &&
        e.year >= Math.max(0, endYear - 15) &&
        (e.descriptionPt.toLowerCase().includes('peste') ||
          e.descriptionPt.toLowerCase().includes('pandem') ||
          e.descriptionPt.toLowerCase().includes('fome') ||
          e.descriptionPt.toLowerCase().includes('seca') ||
          e.descriptionPt.toLowerCase().includes('desastre') ||
          e.descriptionPt.toLowerCase().includes('inverno') ||
          e.descriptionPt.toLowerCase().includes('meteoro'))
    )
    .pop();

  // P1-5: quando a população já vivia abaixo do mínimo viável havia anos, o fim é demográfico. A morte do
  // último habitante (fome, doença) é só o desfecho, não a causa.
  const viable = MIN_VIABLE_POPULATION;
  let tinySince: number | null = null;
  for (let i = state.metrics.length - 1; i >= 0; i--) {
    const m = state.metrics[i]!;
    if (m.population > 0 && m.population < viable) tinySince = m.year;
    else if (m.population >= viable) break;
  }
  if (tinySince !== null && endYear - tinySince >= MIN_VIABLE_YEARS) {
    return `Colapso demográfico: a população ficou abaixo de ${viable} habitantes no ano ${tinySince} e não se recuperou`;
  }

  const lowerDeathTexts = recentDeaths.map((d) => d.descriptionPt.toLowerCase());
  const hungerDeaths = lowerDeathTexts.filter(
    (t) => t.includes('fome') || t.includes('inani') || t.includes('desnutri')
  ).length;
  const epidemicDeaths = lowerDeathTexts.filter(
    (t) => t.includes('epidemia') || t.includes('peste') || t.includes('pandem') || t.includes('infec')
  ).length;
  const violenceDeaths = lowerDeathTexts.filter(
    (t) => t.includes('violência') || t.includes('conflito') || t.includes('homicíd') || t.includes('execução')
  ).length;
  const disasterDeaths = lowerDeathTexts.filter(
    (t) => t.includes('desastre') || t.includes('colapso ecol') || t.includes('catástrof')
  ).length;

  if (activeCatastrophe) {
    const labelMap: Record<string, string> = {
      solar_winter: 'inverno solar',
      meteor_impact: 'impacto meteórico',
      volcanic_eruption: 'erupção vulcânica severa',
      super_pandemic: 'superpandemia',
      mega_drought: 'megasseca prolongada',
      cosmic_radiation: 'tempestade de radiação',
    };
    const label = labelMap[activeCatastrophe.type] ?? 'catástrofe extrema';
    return `Catástrofe (${label}) associada a colapso alimentar e demográfico`;
  }
  // Pacote K, item 5: a seca ou peste recente só explica o fim quando houve fome de fato no último ano com gente.
  // Antes, uma seca 11 anos antes do fim de uma sociedade envelhecida e sem fome virava "catástrofe severa".
  const globalCatastropheBit =
    recentGlobalCatastrophe !== undefined && lastAliveMetric !== undefined && lastAliveMetric.avgHunger > 0.2;
  if (disasterDeaths >= Math.max(2, Math.floor(recentDeaths.length * 0.3)) || globalCatastropheBit) {
    return 'Catástrofe severa e colapso das condições ambientais e alimentares';
  }
  if (
    hungerDeaths >= Math.max(2, Math.floor(recentDeaths.length * 0.35)) ||
    (lastAliveMetric && lastAliveMetric.avgHunger > 0.35)
  ) {
    return 'Fome extrema e escassez prolongada de alimentos';
  }
  if (
    epidemicDeaths >= Math.max(2, Math.floor(recentDeaths.length * 0.35)) ||
    state.activeEvents.some((e) => e.type === 'pandemic')
  ) {
    return 'Epidemia severa e falência da cobertura de saúde';
  }
  if (
    violenceDeaths >= Math.max(2, Math.floor(recentDeaths.length * 0.35)) ||
    state.city.security < 0.2
  ) {
    return 'Violência civil, colapso de segurança e conflitos contínuos';
  }
  if (lastAliveMetric && lastAliveMetric.totalFertilityRate < 1.9) {
    return 'Envelhecimento populacional e fecundidade abaixo da reposição';
  }
  return `Esgotamento demográfico da coorte remanescente no Ano ${endYear}`;
}

/** P1-5: abaixo deste número de habitantes a população não se sustenta. */
export const MIN_VIABLE_POPULATION = 10;
/** P1-5: anos abaixo do mínimo viável para o fim contar como colapso demográfico. */
export const MIN_VIABLE_YEARS = 5;

/**
 * M-04: incumbent performance since the last election, in [-1, 1].
 * Annual GDP per capita growth and the change in mean happiness.
 */
export function computeRetrospectiveVote(metrics: YearMetrics[], lastElectionYear: number): number {
  const now = metrics[metrics.length - 1];
  const then = metrics.find((m) => m.year === lastElectionYear) ?? metrics[0];
  if (!now || !then || now.year <= then.year || then.gdpPerCapita <= 0 || now.gdpPerCapita <= 0) return 0;
  const years = now.year - then.year;
  const growth = Math.pow(now.gdpPerCapita / then.gdpPerCapita, 1 / years) - 1;
  const happinessChange = (now.avgHappiness - then.avgHappiness) / 10;
  return Math.max(-1, Math.min(1, growth * 20 + happinessChange));
}

/** M-01: the scenario's starting regime is treated as consolidated (no new-regime fragility). */
const INITIAL_REGIME_SINCE_YEAR = -100;

export function createSimulation(
  rawData: RawHumanityData,
  scenario: ScenarioConfig,
  options: SimulationRunOptions = {}
): SimulationState {
  const prng = new SeededPRNG(scenario.seed);
  const loaded = loadInitialCohort(rawData, prng);

  const envPreset = getCityEnvironment(scenario.environmentId);
  loaded.city.environmentId = envPreset.id;
  if (!envPreset.usesCohortBaseline) {
    loaded.city.environmentHealth = envPreset.initialEnvironmentHealth;
    loaded.city.technology = envPreset.initialTechnology;
    if (envPreset.initialCapitalMultiplier !== 1) {
      for (const p of loaded.persons) {
        if (p.wealth > 0) {
          p.wealth = Math.round(p.wealth * envPreset.initialCapitalMultiplier);
        }
      }
      loaded.city.publicCapital = Math.round(
        loaded.city.publicCapital * envPreset.initialCapitalMultiplier
      );
      const privCap = loaded.persons.reduce((s, p) => s + Math.max(0, p.wealth), 0);
      loaded.city.capital = Math.max(100000, Math.round(privCap + loaded.city.publicCapital));
    }
    loaded.city.initialCapital = loaded.city.capital;
    loaded.city.security = Math.max(
      0.1,
      Math.min(0.98, Number((loaded.city.security + envPreset.initialSecurityDelta).toFixed(3)))
    );

    for (const d of Object.values(loaded.city.districts)) {
      if (!d.residential) continue;
      const slack = Math.max(0, d.housingCapacity - d.householdsCount);
      d.housingCapacity = Math.max(
        2,
        Math.round(d.householdsCount + slack * envPreset.initialHousingSlackMultiplier)
      );
    }

    for (const p of loaded.persons) {
      if (envPreset.initialStressDelta !== 0) {
        p.stress = Math.max(0, Math.min(100, p.stress + envPreset.initialStressDelta));
      }
      if (envPreset.initialHealthDelta !== 0) {
        p.health = Math.max(15, Math.min(100, p.health + envPreset.initialHealthDelta));
      }
      if (envPreset.initialEducationDelta !== 0 && -p.birthYear >= 18) {
        p.education = Math.max(
          0,
          Math.min(5, Number((p.education + envPreset.initialEducationDelta).toFixed(2)))
        );
      }
    }
  }
  loaded.city.soilFertility = computeSoilFertilityFromEnvironment(
    loaded.city.environmentHealth,
    envPreset.maxSoilFertility
  );

  const gov = cloneGovernment(scenario.government);
  const econ = cloneEconomy(scenario.economy);
  const relPolicy = cloneReligiousPolicy(scenario.religiousPolicy);

  calibrateEconomyBaseline(loaded.persons, loaded.city, gov, econ);
  updateHousingAndHomelessStatus(loaded.households, loaded.persons, loaded.city);

  const neutralEvents = {
    foodMultiplier: 1,
    mortalityMultiplier: 1,
    productionMultiplier: 1,
    unemploymentShock: 0,
    stressAdd: 0,
  };
  const year0BaselineTfr = computeTotalFertilityRate(
    0,
    loaded.persons,
    loaded.households,
    loaded.city,
    GOVERNMENT_PRESETS.liberal_democracy
  );

  const year0Prod = runProductionStep(loaded.persons, loaded.city, gov, econ, neutralEvents, {
    skipEnvironmentUpdate: true,
    isYear0Init: true,
  });
  beginRegimeTransition(loaded.city, 10);
  const initialGdp = year0Prod.gdp;
  // Evaluate disposable Year-0 income/transfers on a shallow copy of city so Year-0 Gini & poverty
  // align consistently with Years 1..N without altering Year-0 treasury or security stocks.
  runTaxationAndBudgetStep(0, loaded.persons, { ...loaded.city }, gov, econ, initialGdp, neutralEvents);

  for (const p of loaded.persons) {
    if (-p.birthYear < 18) {
      p.annualIncome = 0;
      p.wealth = 0;
    }
  }
  const initialIncomeGini = computeAdultIncomeGini(0, loaded.persons);
  const initialLeaders = identifyOpinionLeaders(0, loaded.persons);
  const initialRuler = initializeActiveRuler(0, loaded.persons, initialLeaders, gov, econ);
  const initialSpectrum = computePoliticalSpectrum(loaded.persons, gov, econ);
  const { legitimacy: initialLegitimacy, breakdown: initialLegBreakdown } =
    computeLegitimacyWithBreakdown(
      loaded.persons,
      initialIncomeGini,
      loaded.city.security,
      gov,
      relPolicy
    );

  const initialMetrics = computeYearMetrics({
    fixedTotalFertilityRate: year0BaselineTfr,
    year: 0,
    persons: loaded.persons,
    households: loaded.households,
    city: loaded.city,
    gov,
    econId: econ.id,
    gdp: initialGdp,
    births: 0,
    immigrants: 0,
    deaths: 0,
    infantDeaths: 0,
    legitimacy: initialLegitimacy,
    legitimacyBreakdown: initialLegBreakdown,
    happinessBreakdown: INITIAL_HAPPINESS_BREAKDOWN,
    incomeGini: initialIncomeGini,
    eventEffects: {
      foodMultiplier: 1,
      mortalityMultiplier: 1,
      productionMultiplier: 1,
      unemploymentShock: 0,
      stressAdd: 0,
    },
    activeEventTypes: [],
    opinionLeaders: initialLeaders,
    activeRuler: initialRuler,
    politicalSpectrum: initialSpectrum,
    activeChallenges: [],
  });

  const initialSnapshots = options.lightMode
    ? null
    : captureYearSnapshots(0, loaded.persons, loaded.households);

  const clonedScheduled = scenario.scheduledEvents.map((e) => ({ ...e }));
  const clonedChallenges = (scenario.challenges ?? []).map((c) => ({ ...c }));

  return {
    year: 0,
    persons: loaded.persons,
    households: loaded.households,
    city: loaded.city,
    scenario: {
      ...scenario,
      environmentId: envPreset.id,
      scheduledEvents: clonedScheduled.map((e) => ({ ...e })),
      challenges: clonedChallenges.map((c) => ({ ...c })),
      eventProbabilities: { ...scenario.eventProbabilities },
    },
    activeGovernment: gov,
    activeEconomy: econ,
    activeReligionPolicy: relPolicy,
    activeRuler: initialRuler,
    activeEvents: [],
    scheduledEvents: clonedScheduled,
    scheduledChallenges: clonedChallenges,
    activeChallenges: [],
    appliedDecrees: [],
    appliedPolicyPatches: [],
    lowLegitimacyYears: 0,
    regimeSinceYear: INITIAL_REGIME_SINCE_YEAR,
    policyBaseline: cloneGovernment(gov),
    populistYearsInPower: 0,
    lastElectionYear: 0,
    nextPersonId: loaded.nextPersonId,
    nextHouseholdId: loaded.nextHouseholdId,
    civilizationEnded: loaded.persons.length === 0,
    endYear: loaded.persons.length === 0 ? 0 : null,
    endCause: loaded.persons.length === 0 ? 'Coorte inicial sem habitantes vivos.' : null,
    snapshotsByYear: initialSnapshots ? { 0: initialSnapshots } : {},
    events: [],
    metrics: [initialMetrics],
    prngState: prng.getState(),
    ledgers: [],
    lastLedger: null,
  };
}

/**
 * Advances the simulation by exactly 1 year following the fixed 16-step sequence of Section 4.
 */
export function stepYear(
  state: SimulationState,
  options: SimulationRunOptions = {}
): SimulationState {
  if (state.civilizationEnded) {
    return state;
  }

  const lightMode = Boolean(options.lightMode);

  const nextYear = state.year + 1;
  // M-22: `prngState` is the immutable root of the run. Every module draws from its own substream
  // derived from (root, module, year), so changing the draws of one module (or a decree, or the
  // cosmetic map layout) never shifts the sequence seen by the others.
  const rootPrng = SeededPRNG.fromState(state.prngState);
  const prngEvents = rootPrng.fork('eventos', nextYear);
  const prngEconomy = rootPrng.fork('economia', nextYear);
  const prngDemography = rootPrng.fork('demografia', nextYear);
  const prngCulture = rootPrng.fork('cultura', nextYear);
  const prngMigration = rootPrng.fork('migracao', nextYear);
  const prngPolitics = rootPrng.fork('politica', nextYear);
  const yearLogs: SimulationEvent[] = [];

  const livingBefore = state.persons.filter((p) => p.alive);
  if (livingBefore.length === 0) {
    state.civilizationEnded = true;
    state.endYear = state.year;
    state.endCause = state.endCause ?? inferExtinctionCausePt(state, state.year, []);
    return state;
  }

  const capitalStart = state.city.capital;
  const treasuryStart = state.city.treasury;

  const prevMetrics = state.metrics[state.metrics.length - 1];
  const lastLegitimacy = prevMetrics ? prevMetrics.legitimacy : 0.6;

  // 1. Global events (Section 8) & institution updates
  state.activeEvents = processGlobalEvents(
    nextYear,
    state.scenario.eventProbabilities,
    state.scheduledEvents,
    state.activeEvents,
    state.city,
    state.persons,
    state.activeGovernment,
    lastLegitimacy,
    yearLogs,
    prngEvents,
    state.activeReligionPolicy
  );
  const rawEffects = aggregateEventEffects(state.activeEvents);
  const challengeResult = processChallengesStep({
    year: nextYear,
    scheduledChallenges: state.scheduledChallenges,
    previousActive: state.activeChallenges,
    city: state.city,
    persons: state.persons,
    gov: state.activeGovernment,
    legitimacy: lastLegitimacy,
    logs: yearLogs,
    lastGdp: prevMetrics?.gdp,
  });
  state.activeChallenges = challengeResult.activeChallenges;
  // M-21: a violent transition destroys part of the capital stock (booked as a disaster loss).
  if ((state.pendingTransitionCapitalLoss ?? 0) > 0) {
    state.city.capital *= 1 - (state.pendingTransitionCapitalLoss ?? 0);
    state.pendingTransitionCapitalLoss = 0;
  }
  const capitalDisasterLoss = Math.max(0, capitalStart - state.city.capital);
  if (capitalDisasterLoss > 0 && capitalStart > 0) {
    const capRatioAfterDisaster = Math.max(0, Math.min(1, state.city.capital / capitalStart));
    state.city.publicCapital *= capRatioAfterDisaster;
    for (const p of state.persons) {
      if (p.alive && p.wealth > 0) {
        p.wealth *= capRatioAfterDisaster;
      }
    }
  }
  const eventEffects = {
    foodMultiplier: rawEffects.foodMultiplier * challengeResult.effects.foodMultiplier,
    mortalityMultiplier:
      rawEffects.mortalityMultiplier * challengeResult.effects.mortalityMultiplier,
    productionMultiplier:
      rawEffects.productionMultiplier *
      challengeResult.effects.productionMultiplier,
    unemploymentShock: rawEffects.unemploymentShock + challengeResult.effects.unemploymentShock,
    stressAdd: rawEffects.stressAdd + challengeResult.effects.stressAdd,
    directDeathRisk: challengeResult.effects.directDeathRisk,
  };

  // 2. For Year >= 2, match newly-18 adults & job-seekers before production (Year 1 uses calibrated initial cohort)
  if (nextYear > 1) {
    runLaborMarketStep(
      nextYear,
      state.persons,
      state.city,
      state.activeEconomy,
      eventEffects,
      yearLogs,
      prngEconomy,
      state.activeGovernment
    );
  }

  // 3. Production
  const { gdp, laborIncomeGross, capitalIncomeGross } = runProductionStep(
    state.persons,
    state.city,
    state.activeGovernment,
    state.activeEconomy,
    eventEffects,
    { religiousPolicy: state.activeReligionPolicy }
  );

  // 4. Taxation, redistribution & budget allocation
  const fiscalRes = runTaxationAndBudgetStep(
    nextYear,
    state.persons,
    state.city,
    state.activeGovernment,
    state.activeEconomy,
    gdp,
    eventEffects,
    state.activeReligionPolicy
  );
  const { healthBudgetPerCapita, educationBudgetPerStudent } = fiscalRes;

  // 5. Prices & consumption (by household) and savings-backed capital formation
  const consumptionRes = runPricesAndConsumptionStep(
    nextYear,
    state.persons,
    state.households,
    state.city,
    state.activeEconomy
  );
  const capitalRes = runCapitalAndInfrastructureStep(
    nextYear,
    state.persons,
    state.city,
    state.activeGovernment,
    state.activeEconomy,
    gdp,
    fiscalRes,
    consumptionRes,
    eventEffects
  );

  if (nextYear === 1) {
    runLaborMarketStep(
      nextYear,
      state.persons,
      state.city,
      state.activeEconomy,
      eventEffects,
      yearLogs,
      prngEconomy,
      state.activeGovernment
    );
  }

  // 6. Education
  // E2b: religious instruction takes part of the school budget away from secular schooling.
  const religiousSchoolShare = state.activeReligionPolicy.stateAtheism
    ? 0
    : SIMULATION_CONFIG.culture.religiousEducationSchoolShare *
      Math.max(0, Math.min(1, state.activeReligionPolicy.religiousEducation));
  runEducationStep(
    nextYear,
    state.persons,
    state.city,
    state.activeGovernment,
    state.activeEconomy,
    educationBudgetPerStudent * (1 - religiousSchoolShare),
    prngEconomy
  );

  // 7. Health (sync household housing first)
  updateHousingAndHomelessStatus(state.households, state.persons, state.city);
  runHealthStep(
    nextYear,
    state.persons,
    state.city,
    state.activeGovernment,
    state.activeEconomy,
    healthBudgetPerCapita,
    eventEffects
  );

  // 8. Mortality
  const { deaths, infantDeaths: adultChildInfantDeaths, newlyDeceased } = runMortalityStep(
    nextYear,
    state.persons,
    state.households,
    state.city,
    eventEffects,
    yearLogs,
    prngDemography,
    {
      gov: state.activeGovernment,
      econMarket: state.activeEconomy.market,
      econId: state.activeEconomy.id,
      healthBudgetPerCapita,
    }
  );

  // 9. Families (marriages & divorces)
  const nextHhIdRef = { value: state.nextHouseholdId };
  runFamiliesStep(
    nextYear,
    state.persons,
    state.households,
    state.activeGovernment,
    state.activeReligionPolicy,
    nextHhIdRef,
    yearLogs,
    prngDemography,
    state.city
  );

  // 10. Reproduction (P2-18b: the family policy responds to decline against the population peak;
  // E3a: the peak decays slowly, so a slow decline keeps the response alive)
  {
    const livingNow = state.persons.filter((p) => p.alive).length;
    const decay = SIMULATION_CONFIG.fertility.familyPolicyReferenceDecayPerYear;
    const previousReference =
      state.city.familyPolicyReferencePopulation ??
      state.metrics.reduce((mx, m) => Math.max(mx, m.population), livingNow);
    const lastYearPopulation = state.metrics[state.metrics.length - 1]?.population ?? livingNow;
    const recentPeakPopulation = Math.max(livingNow, lastYearPopulation, previousReference * (1 - decay));
    state.city.familyPolicyReferencePopulation = recentPeakPopulation;
    const desired = computeFamilyPolicyFertilityMultiplier({
      population: livingNow,
      recentPeakPopulation,
      gov: state.activeGovernment,
    });
    // E1: the next budget pays for what is asked now; the boost applied now is what this year's budget funded.
    state.city.familyPolicyDesiredMultiplier = desired;
    state.city.familyPolicyFertilityMultiplier = 1 + (desired - 1) * (state.city.familyPolicyFundedShare ?? 1);
  }
  const nextIdRef = { value: state.nextPersonId };
  const {
    births,
    infantDeaths: neonatalDeaths,
    maternalDeaths,
    maternalDeceased,
  } = runReproductionStep(
    nextYear,
    state.persons,
    state.households,
    state.city,
    state.activeGovernment,
    nextIdRef,
    yearLogs,
    prngDemography,
    state.activeEconomy,
    healthBudgetPerCapita
  );
  state.nextPersonId = nextIdRef.value;

  // 11. Inheritance
  const inheritanceRes = runInheritanceStep(
    [...newlyDeceased, ...maternalDeceased],
    state.persons,
    state.city,
    state.activeGovernment,
    state.activeEconomy
  );

  // 12. Culture, beliefs & living social network
  const extraPolarization =
    state.activeRuler?.style === 'populist_left' || state.activeRuler?.style === 'populist_right'
      ? 0.012
      : (state.activeGovernment.regimePolarization ?? 0);
  runCultureAndBeliefsStep(
    nextYear,
    state.persons,
    state.city,
    state.activeGovernment,
    state.activeReligionPolicy,
    yearLogs,
    prngCulture,
    extraPolarization,
    // M-35: internal conflict or an active challenge in its impact phase is a threat to the city.
    (state.activeEvents.some((e) => e.type === 'internal_conflict') ? 0.6 : 0) +
      (state.activeChallenges.some((c) => c.phase === 'active') ? 0.6 : 0)
  );

  // 13. Happiness & causal breakdown
  const currentIncomeGini = computeAdultIncomeGini(nextYear, state.persons);
  const happinessBreakdown = runHappinessStep(
    nextYear,
    state.persons,
    state.city,
    state.activeGovernment,
    state.activeEconomy,
    state.activeReligionPolicy,
    currentIncomeGini
  );

  // 14. Internal migration (by household) & young adult emancipation
  if (!challengeResult.effects.mobilityBlocked) {
    runMigrationStep(
      nextYear,
      state.persons,
      state.households,
      state.city,
      nextHhIdRef,
      yearLogs,
      prngMigration,
      state.activeEconomy.id
    );
  }
  state.nextHouseholdId = nextHhIdRef.value;
  // Prune empty households cleanly
  state.households = state.households.filter((h) => h.memberIds.length > 0);

  let immigrants = 0;
  // F-05 (Pacote K): optional open population; the fixed rate of the scenario adds to it.
  let openInflow = 0;
  if (state.scenario.openPopulation === true) {
    const prev = state.metrics[state.metrics.length - 1];
    const livingNow = state.persons.filter((p) => p.alive).length;
    if (prev && livingNow > 0) {
      const window = SIMULATION_CONFIG.migration.openPopulation.peakWindowYears;
      const recentPeakPopulation = state.metrics
        .slice(-window)
        .reduce((mx, m) => Math.max(mx, m.population), livingNow);
      openInflow = computeOpenPopulationInflow({
        population: livingNow,
        recentPeakPopulation,
        unemploymentRate: prev.unemploymentRate,
        avgHunger: prev.avgHunger,
        incomeToSubsistence:
          (prev.medianAdultIncome ?? 0) / Math.max(1, prev.subsistenceCostAdult ?? 1),
        security: state.city.security,
        civilLiberty: state.activeGovernment.civilLiberty,
        threatened:
          state.activeEvents.some((e) => e.type === 'internal_conflict') ||
          state.activeChallenges.some((c) => c.phase === 'active'),
      });
    }
  }
  const inflowRate = (state.scenario.immigrationPerYear ?? 0) + openInflow;
  if (inflowRate > 0) {
    const immPersonIdRef = { value: state.nextPersonId };
    const immHhIdRef = { value: state.nextHouseholdId };
    immigrants = applyAnnualImmigration(
      nextYear,
      state.persons,
      state.households,
      state.city,
      inflowRate,
      immPersonIdRef,
      immHhIdRef,
      yearLogs,
      rootPrng.fork('imigracao', nextYear)
    );
    state.nextPersonId = immPersonIdRef.value;
    state.nextHouseholdId = immHhIdRef.value;
  }

  updateHousingAndHomelessStatus(state.households, state.persons, state.city);

  // 15. Institutions, emergent leaders, active ruler, periodic elections & political stability
  const livingAfter = state.persons.filter((p) => p.alive);
  const opinionLeaders = identifyOpinionLeaders(nextYear, livingAfter);

  const rulerUpdate = maintainActiveRuler(
    nextYear,
    state.persons,
    livingAfter,
    opinionLeaders,
    state.activeRuler,
    state.activeGovernment,
    state.activeEconomy,
    state.populistYearsInPower ?? 0
  );
  state.activeRuler = rulerUpdate.ruler;
  const rulerIsPopulist =
    state.activeRuler?.style === 'populist_left' || state.activeRuler?.style === 'populist_right';
  state.populistYearsInPower = rulerIsPopulist ? (state.populistYearsInPower ?? 0) + 1 : 0;
  if (state.activeRuler && !rulerIsPopulist) recoverInstitutions(state.activeGovernment, state.policyBaseline);
  if (rulerUpdate.event) yearLogs.push(rulerUpdate.event);

  // P1-6: sem um mínimo de adultos, a cidade não tem vida política.
  const adultCount = livingAfter.filter((p) => nextYear - p.birthYear >= 18).length;
  const politicsActive = adultCount >= SIMULATION_CONFIG.politics.minAdultsForPolitics;
  const electionResult = !politicsActive
    ? { happened: false as const }
    : runPeriodicElection(
    nextYear,
    livingAfter,
    opinionLeaders,
    state.activeGovernment,
    state.activeEconomy,
    state.activeReligionPolicy,
    state.lastElectionYear,
    currentIncomeGini,
    state.activeRuler,
    prngPolitics.fork('eleicao'),
    {
      baseline: state.policyBaseline,
      retrospective: computeRetrospectiveVote(state.metrics, state.lastElectionYear),
    }
  );
  if (electionResult.happened) {
    state.lastElectionYear = nextYear;
    if (electionResult.electedRuler !== undefined) {
      state.activeRuler = electionResult.electedRuler;
    }
    if (electionResult.event) yearLogs.push(electionResult.event);
  }

  const { legitimacy: rawLegitimacy, breakdown: legBreakdown } = computeLegitimacyWithBreakdown(
    livingAfter,
    currentIncomeGini,
    state.city.security,
    state.activeGovernment,
    state.activeReligionPolicy,
    rulerUpdate.legitimacyBonus
  );
  const legitimacy = Math.max(
    0,
    Math.min(1, Number((rawLegitimacy + challengeResult.effects.legitimacyDelta).toFixed(4)))
  );

  const stabilityResult = evaluatePoliticalStability(
    nextYear,
    legitimacy,
    state.lowLegitimacyYears,
    state.activeGovernment,
    state.activeEconomy,
    state.activeReligionPolicy,
    livingAfter,
    currentIncomeGini,
    opinionLeaders,
    prngPolitics.fork('estabilidade'),
    {
      regimeAgeYears: nextYear - (state.regimeSinceYear ?? INITIAL_REGIME_SINCE_YEAR),
      economicCrisis: state.activeEvents.some((e) => e.type === 'economic_crisis'),
      challengeLost: yearLogs.some((e) => e.metadata?.outcome === 'catastrophe'),
      security: state.city.security,
      successionCrisis: rulerUpdate.contestedSuccession ?? false,
    }
  );
  if (politicsActive) state.lowLegitimacyYears = stabilityResult.newLowLegitimacyYears;
  if (stabilityResult.changed && !state.scenario.regimeLocked && politicsActive) {
    state.regimeSinceYear = nextYear;
    if (stabilityResult.violent) {
      // M-21: coups and revolutions open an internal conflict of 1 to 3 years (active from next year).
      const conflictYears = stabilityResult.conflictYears ?? 1;
      state.activeEvents.push({
        type: 'internal_conflict',
        namePt: 'Conflito interno',
        startYear: nextYear,
        remainingYears: conflictYears + 1,
        productionMultiplier: SIMULATION_CONFIG.politics.transitionConflictProductionMultiplier,
      });
      state.pendingTransitionCapitalLoss = SIMULATION_CONFIG.politics.transitionCapitalLoss;
    }
    state.policyBaseline = cloneGovernment(stabilityResult.newGovernment);
    state.activeGovernment = stabilityResult.newGovernment;
    state.activeEconomy = stabilityResult.newEconomy;
    state.activeReligionPolicy = stabilityResult.newReligiousPolicy;
    state.activeRuler = stabilityResult.newRuler ?? null;
    beginRegimeTransition(state.city, 10);
    if (stabilityResult.event) yearLogs.push(stabilityResult.event);
  }

  const politicalSpectrum = computePoliticalSpectrum(
    livingAfter,
    state.activeGovernment,
    state.activeEconomy
  );

  // 16. Record snapshots, events, and year metrics
  state.year = nextYear;

  const totalInfantDeaths = adultChildInfantDeaths + neonatalDeaths;
  if (livingAfter.length === 0) {
    const endCause = inferExtinctionCausePt(state, nextYear, yearLogs);
    state.civilizationEnded = true;
    state.endYear = nextYear;
    state.endCause = endCause;
    yearLogs.push({
      year: nextYear,
      type: 'civilization_end',
      descriptionPt: `Fim da civilização no ano ${nextYear}: ${endCause}.`,
      metadata: { cause: endCause },
    });
  }

  const metrics = computeYearMetrics({
    year: nextYear,
    persons: state.persons,
    households: state.households,
    city: state.city,
    gov: state.activeGovernment,
    econId: state.activeEconomy.id,
    healthBudgetPerCapita,
    gdp,
    births,
    immigrants,
    deaths: deaths + neonatalDeaths + maternalDeaths,
    infantDeaths: totalInfantDeaths,
    legitimacy,
    legitimacyBreakdown: legBreakdown,
    happinessBreakdown,
    incomeGini: currentIncomeGini,
    eventEffects,
    activeEventTypes: state.activeEvents.map((e) => e.type),
    opinionLeaders,
    activeRuler: state.activeRuler,
    politicalSpectrum,
    activeChallenges: state.activeChallenges,
    prevSnapshots: lightMode ? undefined : state.snapshotsByYear[nextYear - 1],
  });

  const yearLedger = buildYearLedger({
    year: nextYear,
    gdp,
    laborIncomeGross,
    capitalIncomeGross,
    communalProductShare: fiscalRes.communalProductShare,
    incomeTaxes: fiscalRes.incomeTaxes,
    treasuryDraw: fiscalRes.treasuryDraw,
    divertedCorruption: fiscalRes.divertedCorruption,
    corruptionDeadweightLoss: fiscalRes.corruptionDeadweightLoss,
    adminLoss: fiscalRes.adminLoss,
    unallocatedFiscalToTreasury: fiscalRes.unallocatedFiscalToTreasury,
    healthBudget: fiscalRes.healthBudget,
    educationBudget: fiscalRes.educationBudget,
    securityBudget: fiscalRes.securityBudget,
    infraBudget: fiscalRes.infraBudget,
    transferBudget: fiscalRes.transferBudget,
    familyPolicyBudget: fiscalRes.familyPolicyBudget,
    templeBudget: fiscalRes.templeBudget,
    pensionContributions: fiscalRes.pensionContributions,
    pensionBenefitsPaid: fiscalRes.pensionBenefitsPaid,
    pensionRefunds: fiscalRes.pensionRefunds,
    transfersPaid: fiscalRes.transfersPaid,
    householdConsumption: consumptionRes.householdConsumption,
    privateHouseholdSavings: consumptionRes.privateHouseholdSavings,
    householdDissaving: consumptionRes.householdDissaving,
    communalSavingsToTreasury: consumptionRes.communalSavingsToTreasury,
    communalSocializedToTreasury: consumptionRes.communalSocializedToTreasury,
    publicInfraInvestment: fiscalRes.infraBudget,
    privateInvestment: capitalRes.privateInvestment,
    capitalInvestmentAllocated: capitalRes.capitalInvestmentAllocated,
    urbanExpansionAllocated: capitalRes.urbanExpansionAllocated,
    capitalStart,
    capitalDisasterLoss,
    capitalDepreciation: capitalRes.capitalDepreciation,
    capitalEnd: state.city.capital,
    deathsWealthTotal: inheritanceRes.deathsWealthTotal,
    deathsDebtWrittenOff: inheritanceRes.deathsDebtWrittenOff,
    inheritanceTax: inheritanceRes.inheritanceTax,
    inheritanceToHeirs: inheritanceRes.inheritanceToHeirs,
    heirlessEstateToTreasury: inheritanceRes.heirlessEstateToTreasury,
    treasuryStart,
    treasuryEnd: state.city.treasury,
  });
  state.lastLedger = yearLedger;
  state.ledgers.push(yearLedger);

  state.metrics.push(metrics);
  if (lightMode) {
    if (state.snapshotsByYear[nextYear - 1]) {
      delete state.snapshotsByYear[nextYear - 1];
    }
  } else {
    state.snapshotsByYear[nextYear] = captureYearSnapshots(
      nextYear,
      state.persons,
      state.households,
      challengeResult.personStances
    );
  }
  for (const ev of yearLogs) {
    if (!lightMode || LIGHT_MODE_EVENT_TYPES.has(ev.type)) {
      state.events.push(ev);
    }
  }

  if (lightMode) {
    state.persons = state.persons.filter((p) => p.alive);
  }

  return state;
}

export function runSimulation(
  rawData: RawHumanityData,
  scenario: ScenarioConfig,
  years?: number,
  options: SimulationRunOptions = {}
): SimulationState {
  const state = createSimulation(rawData, scenario, options);
  const targetYears = years ?? scenario.durationYears;
  for (let i = 0; i < targetYears; i++) {
    if (state.civilizationEnded) break;
    stepYear(state, options);
  }
  return state;
}

/**
 * Forks history deterministically at `forkYear`, replaying the exact timeline up to `forkYear`
 * (including any decrees/patches applied <= forkYear) and then applying `scenarioOverrides`.
 */
export function forkSimulationAtYear(
  rawData: RawHumanityData,
  sourceState: SimulationState,
  forkYear: number,
  scenarioOverrides: Partial<ScenarioConfig> = {}
): SimulationState {
  const clampedForkYear = Math.max(0, Math.min(Math.floor(forkYear), sourceState.year));
  const sourceEvents = sourceState.scheduledEvents.map((e) => ({ ...e }));
  const historicalEvents = sourceEvents.filter((e) => e.year <= clampedForkYear);
  const replayScenario: ScenarioConfig = {
    ...sourceState.scenario,
    scheduledEvents: historicalEvents.map((e) => ({ ...e })),
    challenges: sourceState.scheduledChallenges.map((c) => ({ ...c })),
    eventProbabilities: { ...sourceState.scenario.eventProbabilities },
  };
  const baseState = createSimulation(rawData, replayScenario);

  // Replay decrees/patches at Year 0 if any
  const replayActionsForYear = (y: number) => {
    for (const d of sourceState.appliedDecrees) {
      if (d.year === y) applyDecreeToState(baseState, d.decreeId);
    }
    for (const p of sourceState.appliedPolicyPatches) {
      if (p.year === y) applyPolicyPatchToState(baseState, p.patch);
    }
  };

  replayActionsForYear(0);
  for (let y = 1; y <= clampedForkYear; y++) {
    if (baseState.civilizationEnded) break;
    stepYear(baseState);
    replayActionsForYear(y);
  }

  // Apply fork overrides from forkYear onward
  if (scenarioOverrides.government) {
    baseState.activeGovernment = cloneGovernment(scenarioOverrides.government);
    baseState.scenario.government = cloneGovernment(scenarioOverrides.government);
  }
  if (scenarioOverrides.economy) {
    baseState.activeEconomy = cloneEconomy(scenarioOverrides.economy);
    baseState.scenario.economy = cloneEconomy(scenarioOverrides.economy);
  }
  if (scenarioOverrides.religiousPolicy) {
    baseState.activeReligionPolicy = cloneReligiousPolicy(scenarioOverrides.religiousPolicy);
    baseState.scenario.religiousPolicy = cloneReligiousPolicy(scenarioOverrides.religiousPolicy);
  }
  if (scenarioOverrides.government) {
    baseState.regimeSinceYear = clampedForkYear;
    baseState.policyBaseline = cloneGovernment(scenarioOverrides.government);
  }
  if (scenarioOverrides.government || scenarioOverrides.economy) {
    beginRegimeTransition(baseState.city, 10);
    const living = baseState.persons.filter((p) => p.alive);
    const leaders = identifyOpinionLeaders(clampedForkYear, living);
    baseState.activeRuler = initializeActiveRuler(
      clampedForkYear,
      living,
      leaders,
      baseState.activeGovernment,
      baseState.activeEconomy
    );
  }
  if (scenarioOverrides.eventProbabilities) {
    baseState.scenario.eventProbabilities = { ...scenarioOverrides.eventProbabilities };
  }
  if (scenarioOverrides.durationYears !== undefined) {
    baseState.scenario.durationYears = Math.max(
      clampedForkYear,
      Math.floor(scenarioOverrides.durationYears)
    );
  }

  const futureEvents =
    scenarioOverrides.scheduledEvents !== undefined
      ? scenarioOverrides.scheduledEvents
          .filter((ev) => ev.year > clampedForkYear)
          .map((ev) => ({ ...ev }))
      : sourceEvents.filter((ev) => ev.year > clampedForkYear).map((ev) => ({ ...ev }));
  const combinedAgenda = [
    ...historicalEvents.map((ev) => ({ ...ev })),
    ...futureEvents,
  ];
  baseState.scheduledEvents = combinedAgenda;
  baseState.scenario.scheduledEvents = combinedAgenda.map((ev) => ({ ...ev }));
  if (scenarioOverrides.challenges !== undefined) {
    const nextChallenges = scenarioOverrides.challenges.map((c) => ({ ...c }));
    baseState.scheduledChallenges = nextChallenges;
    baseState.scenario.challenges = nextChallenges.map((c) => ({ ...c }));
  }

  if (scenarioOverrides.namePt) {
    baseState.scenario.namePt = scenarioOverrides.namePt;
  }
  if (scenarioOverrides.id) {
    baseState.scenario.id = scenarioOverrides.id;
  }

  baseState.events.push({
    year: clampedForkYear,
    type: 'decree',
    descriptionPt: `Linha do tempo bifurcada no ano ${clampedForkYear} (${baseState.activeGovernment.namePt} + ${baseState.activeEconomy.namePt}).`,
    metadata: { forkYear: clampedForkYear },
  });

  return baseState;
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  const frac = pos - lo;
  return Number((sorted[lo]! * (1 - frac) + sorted[hi]! * frac).toFixed(3));
}

function aggregateBand(
  runsMetrics: YearMetrics[][],
  maxLen: number,
  extractor: (m: YearMetrics, run: YearMetrics[]) => number
): MonteCarloBandPoint[] {
  const points: MonteCarloBandPoint[] = [];
  for (let y = 0; y < maxLen; y++) {
    const vals: number[] = [];
    for (const run of runsMetrics) {
      const m = run[y] ?? run[run.length - 1];
      if (m) vals.push(extractor(m, run));
    }
    vals.sort((a, b) => a - b);
    const mean = vals.length > 0 ? vals.reduce((s, v) => s + v, 0) / vals.length : 0;
    points.push({
      year: y,
      p10: quantile(vals, 0.1),
      p50: quantile(vals, 0.5),
      mean: Number(mean.toFixed(3)),
      p90: quantile(vals, 0.9),
    });
  }
  return points;
}

function summarizeNumbers(values: readonly number[], decimals = 3): MonteCarloMetricSummary {
  if (values.length === 0) {
    return { min: 0, p10: 0, p50: 0, mean: 0, p90: 0, max: 0, stdDev: 0 };
  }
  const sorted = [...values].sort((a, b) => a - b);
  const mean = sorted.reduce((s, v) => s + v, 0) / sorted.length;
  const variance = sorted.reduce((s, v) => s + (v - mean) ** 2, 0) / sorted.length;
  const r = (v: number) => Number(v.toFixed(decimals));
  return {
    min: r(sorted[0]!),
    p10: r(quantile(sorted, 0.1)),
    p50: r(quantile(sorted, 0.5)),
    mean: r(mean),
    p90: r(quantile(sorted, 0.9)),
    max: r(sorted[sorted.length - 1]!),
    stdDev: r(Math.sqrt(variance)),
  };
}

/**
 * Executes a single Monte Carlo seed in lightweight mode (no snapshots, pruned dead persons, macro events only).
 */
export function runMonteCarloSeed(
  rawData: RawHumanityData,
  scenario: ScenarioConfig,
  seed: number,
  seedIndex: number,
  years?: number
): MonteCarloSeedRunResult {
  const targetYears = years ?? scenario.durationYears;
  const sim = runSimulation(rawData, { ...scenario, seed }, targetYears, { lightMode: true });
  return {
    seedIndex,
    seed,
    metrics: sim.metrics,
    events: sim.events,
    finalGovernmentId: sim.activeGovernment.id,
    finalGovernmentNamePt: sim.activeGovernment.namePt,
  };
}

/**
 * Aggregates N independent Monte Carlo seed runs into p10 / p50 / mean / p90 confidence bands,
 * final-year distributions, regime distribution, and composite 0-10 overall scores.
 */
export function aggregateMonteCarloRuns(
  scenario: ScenarioConfig,
  targetYears: number,
  seedRuns: readonly MonteCarloSeedRunResult[]
): MonteCarloResult {
  const ordered = [...seedRuns].sort((a, b) => a.seedIndex - b.seedIndex);
  const safeRuns = ordered.length;
  const seeds = ordered.map((r) => r.seed);
  const allMetrics = ordered.map((r) => r.metrics);
  const allEvents = ordered.map((r) => r.events);

  const maxLen = Math.max(...allMetrics.map((m) => m.length));
  const finalMetrics = allMetrics.map((m) => m[m.length - 1]!);
  const runScores = allMetrics.map((m, idx) => computeScenarioScore(m, allEvents[idx]!));

  const overallSummary = summarizeNumbers(
    runScores.map((s) => s.overall),
    2
  );

  const pillarKeys = Object.keys(SCORE_PILLAR_META) as ScorePillarKey[];
  const pillarsSummary = {} as MonteCarloExtendedSummary['pillars'];
  for (const key of pillarKeys) {
    const stats = summarizeNumbers(
      runScores.map((s) => s.pillars.find((p) => p.key === key)?.score ?? 0),
      2
    );
    pillarsSummary[key] = {
      labelPt: SCORE_PILLAR_META[key].labelPt,
      weight: SCORE_PILLAR_META[key].weight,
      mean: stats.mean,
      p10: stats.p10,
      p90: stats.p90,
    };
  }

  let survivingRuns = 0;
  const extinctionYears: number[] = [];
  let stableRegimeRuns = 0;
  let totalRegimeChanges = 0;
  let totalElections = 0;
  let totalGlobalEvents = 0;
  const regimeMap = new Map<GovernmentPresetId, { namePt: string; count: number }>();

  for (let i = 0; i < safeRuns; i++) {
    const run = ordered[i]!;
    const last = finalMetrics[i]!;
    if (last.population > 0) {
      survivingRuns++;
    } else {
      extinctionYears.push(last.year);
    }
    const evs = allEvents[i]!;
    const regChanges = evs.filter((e) => e.type === 'regime_change').length;
    if (regChanges === 0) stableRegimeRuns++;
    totalRegimeChanges += regChanges;
    totalElections += evs.filter((e) => e.type === 'election').length;
    totalGlobalEvents += evs.filter((e) => e.type === 'global_event').length;

    const govId = run.finalGovernmentId ?? last.governmentId;
    const govNamePt =
      run.finalGovernmentNamePt || GOVERNMENT_PRESETS[govId]?.namePt || govId;
    const entry = regimeMap.get(govId);
    if (entry) entry.count += 1;
    else regimeMap.set(govId, { namePt: govNamePt, count: 1 });
  }

  const finalRegimes: MonteCarloRegimeCount[] = [...regimeMap.entries()]
    .map(([governmentId, info]) => ({
      governmentId,
      namePt: info.namePt,
      count: info.count,
      sharePct: Number(((info.count / Math.max(1, safeRuns)) * 100).toFixed(1)),
    }))
    .sort((a, b) =>
      b.count !== a.count ? b.count - a.count : a.namePt.localeCompare(b.namePt, 'pt-BR')
    );

  const envPreset = getCityEnvironment(scenario.environmentId);

  const sortedExtinctionYears = [...extinctionYears].sort((a, b) => a - b);
  const extinctRuns = sortedExtinctionYears.length;
  const minExtinctionYear = extinctRuns > 0 ? sortedExtinctionYears[0]! : null;
  const medianExtinctionYear =
    extinctRuns > 0 ? sortedExtinctionYears[Math.floor(extinctRuns / 2)]! : null;

  return {
    scenarioId: scenario.id,
    scenarioNamePt: scenario.namePt,
    environmentNamePt: envPreset.namePt,
    runs: safeRuns,
    years: targetYears,
    seeds,
    series: {
      population: aggregateBand(allMetrics, maxLen, (m) => m.population),
      gdpPerCapita: aggregateBand(allMetrics, maxLen, (m) => m.gdpPerCapita),
      incomeGini: aggregateBand(allMetrics, maxLen, (m) => m.incomeGini),
      avgHappiness: aggregateBand(allMetrics, maxLen, (m) => m.avgHappiness),
      lifeExpectancy: aggregateBand(allMetrics, maxLen, (m) => m.lifeExpectancy),
      totalFertilityRate: aggregateBand(allMetrics, maxLen, (m) => m.totalFertilityRate),
      legitimacy: aggregateBand(allMetrics, maxLen, (m) => m.legitimacy),
      environmentHealth: aggregateBand(allMetrics, maxLen, (m) => m.environmentHealth),
      overallScore: aggregateBand(
        allMetrics,
        maxLen,
        (m, run) => computeSnapshotScore(m, undefined, { reference: run[0] }).overall
      ),
    },
    summary: {
      overallScore: overallSummary,
      gradeLabelPt: gradeLabelForScore(overallSummary.mean),
      pillars: pillarsSummary,
      survivalRate: Number((survivingRuns / Math.max(1, safeRuns)).toFixed(3)),
      extinctRuns,
      minExtinctionYear,
      medianExtinctionYear,
      regimeStabilityRate: Number((stableRegimeRuns / Math.max(1, safeRuns)).toFixed(3)),
      avgRegimeChanges: Number((totalRegimeChanges / Math.max(1, safeRuns)).toFixed(2)),
      avgElections: Number((totalElections / Math.max(1, safeRuns)).toFixed(2)),
      avgGlobalEvents: Number((totalGlobalEvents / Math.max(1, safeRuns)).toFixed(2)),
      finalRegimes,
      finalStats: {
        population: summarizeNumbers(finalMetrics.map((m) => m.population), 1),
        gdpPerCapita: summarizeNumbers(finalMetrics.map((m) => m.gdpPerCapita), 0),
        incomeGini: summarizeNumbers(finalMetrics.map((m) => m.incomeGini), 3),
        wealthGini: summarizeNumbers(finalMetrics.map((m) => m.wealthGini), 3),
        avgHappiness: summarizeNumbers(finalMetrics.map((m) => m.avgHappiness), 1),
        avgHealth: summarizeNumbers(finalMetrics.map((m) => m.avgHealth), 1),
        lifeExpectancy: summarizeNumbers(finalMetrics.map((m) => m.lifeExpectancy), 1),
        totalFertilityRate: summarizeNumbers(finalMetrics.map((m) => m.totalFertilityRate), 2),
        legitimacy: summarizeNumbers(finalMetrics.map((m) => m.legitimacy * 100), 1),
        environmentHealth: summarizeNumbers(finalMetrics.map((m) => m.environmentHealth), 1),
        polarization: summarizeNumbers(
          finalMetrics.map((m) => m.politicalSpectrum.polarizationIndex * 100),
          1
        ),
        overallScore: overallSummary,
      },
    },
  };
}

/**
 * Runs N independent seeded simulations and computes p10 / p50 / mean / p90 confidence bands
 * alongside full final-year distributions and composite 0-10 overall scores.
 */
export function runMonteCarlo(
  rawData: RawHumanityData,
  scenario: ScenarioConfig,
  runs = 10,
  years?: number
): MonteCarloResult {
  const safeRuns = Math.max(2, Math.min(100, Math.floor(runs)));
  const targetYears = years ?? scenario.durationYears;
  const seedRuns: MonteCarloSeedRunResult[] = [];

  for (let i = 0; i < safeRuns; i++) {
    const seed = (scenario.seed + i * 7919) >>> 0;
    seedRuns.push(runMonteCarloSeed(rawData, scenario, seed, i, targetYears));
  }

  return aggregateMonteCarloRuns(scenario, targetYears, seedRuns);
}

export function buildWorkerInitPayload(state: SimulationState): WorkerInitPayload {
  const personsMeta: PersonStaticMeta[] = state.persons.map(toPersonStaticMeta);
  return {
    year: state.year,
    civilizationEnded: state.civilizationEnded,
    endYear: state.endYear,
    endCause: state.endCause,
    city: state.city,
    households: state.households,
    activeGovernment: state.activeGovernment,
    activeEconomy: state.activeEconomy,
    activeReligionPolicy: state.activeReligionPolicy,
    activeRuler: state.activeRuler,
    metrics: state.metrics,
    latestSnapshot: state.snapshotsByYear[state.year] ?? [],
    events: state.events,
    personsMeta,
    scheduledEvents: state.scheduledEvents.map((e) => ({ ...e })),
    scheduledChallenges: state.scheduledChallenges.map((c) => ({ ...c })),
    activeChallenges: state.activeChallenges.map((c) => ({
      ...c,
      stanceCounts: { ...c.stanceCounts },
    })),
    appliedDecrees: state.appliedDecrees.map((d) => ({ ...d })),
  };
}

export function addScheduledChallenge(
  state: SimulationState,
  challenge: ScheduledChallenge
): void {
  const cleanTarget = Math.max(Math.max(1, state.year + 1), Math.floor(challenge.targetYear));
  const cleanAnnounce = Math.max(
    Math.max(1, state.year + 1),
    Math.min(cleanTarget, Math.floor(challenge.announceYear))
  );
  const cleanDuration = Math.max(1, Math.floor(challenge.durationYears));
  const clean: ScheduledChallenge = {
    ...challenge,
    announceYear: cleanAnnounce,
    targetYear: cleanTarget,
    durationYears: cleanDuration,
    severity: Number(Math.max(0.4, Math.min(2.0, challenge.severity)).toFixed(2)),
  };
  const endYear = clean.targetYear + clean.durationYears - 1;
  if (endYear > state.scenario.durationYears) {
    state.scenario.durationYears = Math.min(2000, endYear);
  }
  state.scheduledChallenges.push(clean);
  state.scenario.challenges = state.scheduledChallenges.map((c) => ({ ...c }));
}

export function removeScheduledChallenge(
  state: SimulationState,
  challengeId: string
): void {
  state.scheduledChallenges = state.scheduledChallenges.filter((c) => c.id !== challengeId);
  state.activeChallenges = state.activeChallenges.filter(
    (c) => c.id !== challengeId || c.phase === 'active' || c.phase === 'resolved'
  );
  state.scenario.challenges = state.scheduledChallenges.map((c) => ({ ...c }));
}

export function getLineages(state: SimulationState): LineageReport {
  return computeLineageReport(state.persons, state.year);
}

export function scheduleEvent(state: SimulationState, event: ScheduledEvent): void {
  if (
    !Number.isInteger(event.year) ||
    event.year <= state.year ||
    event.year > state.scenario.durationYears
  ) {
    throw new Error(
      `Ano do evento (${event.year}) deve estar entre ${state.year + 1} e ${state.scenario.durationYears}.`
    );
  }
  state.scheduledEvents.push({ ...event });
  state.scenario.scheduledEvents.push({ ...event });
}

export function getSimulationSummary(state: SimulationState): SimulationSummary {
  const latestMetrics =
    state.metrics.length > 0 ? state.metrics[state.metrics.length - 1]! : null;
  return {
    year: state.year,
    civilizationEnded: state.civilizationEnded,
    endYear: state.endYear,
    endCause: state.endCause,
    latestMetrics,
    metricsCount: state.metrics.length,
    eventsCount: state.events.length,
  };
}

export function exportSimulationJSON(state: SimulationState): string {
  return JSON.stringify(
    {
      schemaVersion: 2,
      exportedAtYear: state.year,
      scenario: {
        ...state.scenario,
        scheduledEvents: state.scheduledEvents.map((e) => ({ ...e })),
      },
      year: state.year,
      civilizationEnded: state.civilizationEnded,
      endYear: state.endYear,
      endCause: state.endCause,
      metrics: state.metrics,
      events: state.events,
      appliedDecrees: state.appliedDecrees,
      appliedPolicyPatches: state.appliedPolicyPatches,
    },
    null,
    2
  );
}

export function exportMetricsCSV(metrics: YearMetrics[]): string {
  const headers = [
    'year',
    'population',
    'householdsCount',
    'births',
    'deaths',
    'infantMortalityRate',
    'lifeExpectancy',
    'meanAgeAtDeath',
    'totalFertilityRate',
    'gdp',
    'gdpPerCapita',
    'incomeGini',
    'wealthGini',
    'unemploymentRate',
    'priceIndex',
    'avgHunger',
    'avgHealth',
    'avgHappiness',
    'avgEducation',
    'technology',
    'environmentHealth',
    'legitimacy',
    'governmentId',
    'economyId',
  ];
  const rows = metrics.map((m) =>
    [
      m.year,
      m.population,
      m.householdsCount,
      m.births,
      m.deaths,
      m.infantMortalityRate,
      m.lifeExpectancy,
      m.meanAgeAtDeath ?? '',
      m.totalFertilityRate,
      m.gdp,
      m.gdpPerCapita,
      m.incomeGini,
      m.wealthGini,
      m.unemploymentRate,
      m.priceIndex,
      m.avgHunger,
      m.avgHealth,
      m.avgHappiness,
      m.avgEducation,
      m.technology,
      m.environmentHealth,
      m.legitimacy,
      m.governmentId,
      m.economyId,
    ].join(',')
  );
  return [headers.join(','), ...rows].join('\n');
}
