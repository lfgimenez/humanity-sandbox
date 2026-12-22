import type { YearLedger } from './ledger';

export type Sex = 'M' | 'F';

export type AreaType = 'urban' | 'rural';

export type DistrictId =
  | 'center'
  | 'industrial'
  | 'popular'
  | 'upscale'
  | 'agricultural'
  | 'institutional';

export type ResidentialDistrictId = Exclude<DistrictId, 'institutional'>;

export type Sector = 'agriculture' | 'industry' | 'services' | 'informal' | 'none';

export type ProductiveSector = Exclude<Sector, 'none'>;

export type FormalSector = 'agriculture' | 'industry' | 'services';

export type MaritalStatus = 'single' | 'married' | 'divorced' | 'widowed';

export type IncomeBracket = 'extreme' | 'moderate' | 'middle' | 'high';

export type Religion =
  | 'cristianismo'
  | 'islamismo'
  | 'hinduísmo'
  | 'budismo'
  | 'sem religião'
  | 'outras';

export interface ValuesAxes {
  /** -1 libertarian, +1 authoritarian */
  authority: number;
  /** -1 change/progressive, +1 tradition */
  tradition: number;
  /** -1 individualist, +1 collectivist */
  collectivism: number;
  /** -1 cosmopolitan, +1 nationalist */
  nationalism: number;
  /** 0 ideological, 1 pragmatic */
  pragmatism: number;
}

export type TieCategory = 'family' | 'work' | 'commercial' | 'community';

export interface SocialTie {
  targetId: number;
  relation: string;
  category: TieCategory;
  strength: number;
}

export interface Household {
  id: number;
  district: ResidentialDistrictId;
  memberIds: number[];
  headId: number;
  homeless: boolean;
  tileX: number;
  tileY: number;
}

export interface Person {
  id: number;
  name: string;
  firstName: string;
  sex: Sex;
  birthYear: number;
  alive: boolean;
  deathYear: number | null;
  deathCause: string | null;
  country: string;
  region: string;
  district: ResidentialDistrictId;
  householdId: number;
  ethnicity: string;
  religion: Religion;
  /** M-19: faith kept in private while the public affiliation is the one the state demands. */
  privateReligion?: Religion | null;
  /** M-20: exogenous annual income (e.g. money rain), added after production while it lasts. */
  transferIncome?: number;
  /** 0 to 1 */
  religiosity: number;
  /** 0 to 5 */
  education: number;
  /** Fractional progress toward next education level (0 to 1) */
  educationProgress: number;
  /** 0 to 100 */
  health: number;
  /** 0 to 100 */
  happiness: number;
  /** Annual income in USD */
  annualIncome: number;
  /** Accumulated wealth in USD */
  wealth: number;
  /** Occupational/hierarchical productivity tier (0.3 to 3.5) */
  roleTier: number;
  sector: Sector;
  employed: boolean;
  homeless: boolean;
  /** 0 (no hunger) to 1 (severe hunger) */
  hunger: number;
  maritalStatus: MaritalStatus;
  partnerId: number | null;
  parentIds: number[];
  childrenIds: number[];
  /** Last year this person gave birth (used for postpartum birth spacing, M-10) */
  lastBirthYear?: number | null;
  /** Original cohort founder IDs (1..100) from which this person descends */
  ancestorFounderIds: number[];
  values: ValuesAxes;
  /** 0 to 1 political/social engagement */
  engagement: number;
  /** 0 to 1 */
  conscientiousness: number;
  /** 0 to 1 */
  riskPropensity: number;
  /** 0 to 1 */
  healthFragility: number;
  /** 0 to 100 */
  stress: number;
  hasPrivateShelter?: boolean;
  ties: SocialTie[];
  originalBio: string;
  originalOccupation: string;
}

export interface DistrictState {
  id: DistrictId;
  namePt: string;
  residential: boolean;
  /** Housing units (households capacity) */
  housingCapacity: number;
  residentsCount: number;
  householdsCount: number;
}

export interface CityState {
  width: 48;
  height: 32;
  districts: Record<DistrictId, DistrictState>;
  /** Annual food produced in adult-year units */
  food: number;
  /** Annual food required in adult-year units */
  foodDemand: number;
  jobs: Record<FormalSector, number>;
  healthBeds: number;
  schoolSeats: number;
  /** Carry-over fractional investment reserves so small annual budgets still accumulate infrastructure */
  expansionReserves?: {
    housing: number;
    jobs: number;
    beds: number;
    seats: number;
    bedDecay?: number;
    seatDecay?: number;
    housingDecay?: number;
  };
  /** 0 to 1 effective public security index */
  security: number;
  capital: number;
  /** Public infrastructure and state/communal capital stock part of total capital K (M-14) */
  publicCapital: number;
  initialCapital: number;
  /** M-29: living population at Year 0, used as the scale reference instead of a fixed 100. */
  initialPopulation?: number;
  /** Reference capital per capita from balanced environment before multipliers (M-11) */
  referenceCapitalPerCapita: number;
  /** Smooth transition state for institutional/economic regime changes (M-11) */
  regimeTransition?: {
    fromProdMult: number;
    fromCapScale: number;
    fromCapContributionShare: number;
    fromNaturalInequality: number;
    fromPrivateProperty: number;
    fromWageCompression?: number;
    yearsElapsed: number;
    durationYears: number;
  };
  lastAppliedProdMult?: number;
  lastAppliedCapScale?: number;
  lastAppliedCapContributionShare?: number;
  lastAppliedNaturalInequality?: number;
  lastAppliedPrivateProperty?: number;
  lastAppliedWageCompression?: number;
  /** Starts at 1.0 */
  technology: number;
  /** Starts at 1.0 */
  /** M-16: scarcity index (relative cost of subsistence, reverts to 1.0); not cumulative inflation. */
  priceIndex: number;
  treasury: number;
  /** Cumulative medical mortality reduction factor (starts at 1.0) */
  medicalMortalityMultiplier: number;
  /** 10-year smoothed infant survival rate (1 - IMR/1000) used by demographic transition (M-06) */
  recentInfantSurvival10y?: number;
  /** P2-18b: fertility multiplier from the family policy response to population decline (1 = none). */
  familyPolicyFertilityMultiplier?: number;
  /** E3a: population the family policy measures the loss against (slowly decaying peak). */
  familyPolicyReferencePopulation?: number;
  /** E1: multiplier the family policy asks for, before funding. The next budget pays for it. */
  familyPolicyDesiredMultiplier?: number;
  /** E1: share of the family policy cost the last budget could pay (1 = fully funded). */
  familyPolicyFundedShare?: number;
  /** Trailing 10-year births, infant deaths, and deterministic expected q0 for M-10 IMR */
  recentInfantHistory10y?: Array<{
    year: number;
    births: number;
    infantDeaths: number;
    expectedQ0: number;
  }>;
  /** Trailing 5-year age-bracket health/hunger/fragility snapshot history for life expectancy (M-08) */
  recentBracketStats5y?: Array<{
    year: number;
    brackets: Array<{ health: number; hunger: number; fragility: number }>;
  }>;
  /** Trailing 5-year structural period life expectancies for smoothing (M-08) */
  recentRawLifeExpectancies?: Array<{ year: number; value: number }>;
  /** Trailing 10-year death age sums for meanAgeAtDeath (M-08) */
  recentDeathAgeHistory?: Array<{ year: number; sumAge: number; count: number }>;
  /** 0 to 100 environmental health index */
  environmentHealth: number;
  /** 0.5 to 1.2 soil fertility multiplier */
  soilFertility: number;
  /** M-18: persistent soil damage from erosion and shocks, subtracted from fertility. */
  soilDamage?: number;
  /** M-20: transient soil modifier (negative after a solar winter, positive after agrarian reform); decays 10%/yr. */
  soilBonus?: number;
  /** M-20: cumulative productivity multiplier granted by agrarian reform decrees (max 1.5). */
  agrarianDecreeBoost?: number;
  /** Auto-calibrated base productivity by sector */
  sectorProductivityA: Record<ProductiveSector, number>;
  /** Auto-calibrated base food per farmer */
  foodPerFarmerBase: number;
  /** Active city environment / starting context preset */
  environmentId: CityEnvironmentId;
}

export type CityEnvironmentId =
  | 'balanced'
  | 'arid_climate'
  | 'industrial_boom'
  | 'post_crisis'
  | 'aging_tech'
  | 'agrarian_frontier';

export interface CityEnvironmentPreset {
  id: CityEnvironmentId;
  namePt: string;
  descriptionPt: string;
  initialEnvironmentHealth: number;
  initialSoilFertility: number;
  maxSoilFertility: number;
  initialTechnology: number;
  initialCapitalMultiplier: number;
  initialHousingSlackMultiplier: number;
  initialSecurityDelta: number;
  initialStressDelta: number;
  initialEducationDelta: number;
  initialHealthDelta: number;
  envDegradationMultiplier: number;
  foodMultiplier: number;
  fertilityMultiplier: number;
  eventProbMultipliers: Partial<Record<keyof EventProbabilities, number>>;
  /** M-28: the city starts with the cohort's own conditions (no environment overrides). */
  usesCohortBaseline?: boolean;
  /** M-28: floor of the environmental policy multiplier (default 0.44). */
  minEcoPolicyMultiplier?: number;
}

export type PoliticalAlignment =
  | 'far_left'
  | 'left'
  | 'center_left'
  | 'center'
  | 'center_right'
  | 'right'
  | 'far_right';

export type RulerStyle =
  | 'reformist'
  | 'technocrat'
  | 'populist_left'
  | 'populist_right'
  | 'authoritarian'
  | 'monarch'
  | 'utopian'
  | 'libertarian'
  | 'theocrat';

export interface ActiveRuler {
  personId: number;
  name: string;
  titlePt: string;
  style: RulerStyle;
  styleLabelPt: string;
  alignment: PoliticalAlignment;
  alignmentLabelPt: string;
  economicAxis: number;
  authorityAxis: number;
  tookOfficeYear: number;
  termYears: number;
  populismScore: number;
  dynastyFounderId?: number;
}

export interface PoliticalSpectrumSummary {
  populationEconomicMean: number;
  populationSocialMean: number;
  polarizationIndex: number;
  governmentEconomicAxis: number;
  governmentSocialAxis: number;
  governmentAlignment: PoliticalAlignment;
  governmentAlignmentPt: string;
  shares: {
    left: number;
    centerLeft: number;
    center: number;
    centerRight: number;
    right: number;
  };
}

export type GovernmentPresetId =
  | 'liberal_democracy'
  | 'social_democracy'
  | 'autocracy'
  | 'theocracy'
  | 'central_planning'
  | 'technocracy'
  | 'communitarianism'
  | 'anarchy'
  | 'utopian_communism'
  | 'left_populism'
  | 'right_populism'
  | 'military_dictatorship'
  | 'totalitarian_dictatorship'
  | 'absolute_monarchy'
  | 'constitutional_monarchy'
  | 'minarchy'
  | 'oligarchy'
  | 'eco_democracy';

export interface GovernmentModule {
  id: GovernmentPresetId;
  namePt: string;
  taxRate: number;
  redistribution: number;
  civilLiberty: number;
  repression: number;
  corruption: number;
  stateCapacity: number;
  healthSpending: number;
  educationSpending: number;
  securitySpending: number;
  infraSpending: number;
  religiousInfluence: number;
  politicalParticipation: number;
  /** M-28: no state apparatus (no taxes, no formal rule of law). */
  stateless?: boolean;
  /** M-28: horizontal assemblies govern; communal cohesion raises welfare. */
  horizontalAssemblies?: boolean;
  /** M-28: solidarity scales production with the population's collectivism. */
  solidarityProduction?: boolean;
  /** M-28: elites receive private shelters first in a collective crisis. */
  eliteShelters?: boolean;
  /** M-28: multiplier on environmental pressure from industry and GDP (default 1). */
  envPressureMultiplier?: number;
  /** M-28: environmental recovery from regulation, in points (default 0). */
  envRecoveryBonus?: number;
  /** M-28: environmental damage from neglect, in points (default 0). */
  envNeglectPenalty?: number;
  /** M-28: extra annual polarization pushed by the regime (default 0). */
  regimePolarization?: number;
  /** M-28: how the regime mobilizes against a collective challenge. */
  crisisStrategy?: CrisisStrategy;
}

export type CrisisStrategy =
  | 'state_engineering'
  | 'compulsory_mobilization'
  | 'elite_protection'
  | 'community_assemblies'
  | 'populist_campaign'
  | 'mixed_consortium';

export type EconomicPresetId =
  | 'free_market'
  | 'mixed_economy'
  | 'central_planning'
  | 'cooperativism'
  | 'gift_economy'
  | 'utopian_common'
  | 'state_capitalism'
  | 'green_economy'
  | 'crony_extractivism';

export interface EconomicSystemModule {
  id: EconomicPresetId;
  namePt: string;
  privateProperty: number;
  market: number;
  planning: number;
  productiveEfficiency: number;
  innovationIncentive: number;
  naturalInequality: number;
  /** Administrative wage compression (0..0.85) with efficiency trade-off (M-17) */
  wageCompression?: number;
  /** M-28: monetized market exchange; it breaks down without a state. */
  marketExchange?: boolean;
  /** M-28: solidarity scales production with the population's collectivism. */
  solidarityProduction?: boolean;
  /** M-28: multiplier on environmental pressure from industry and GDP (default 1). */
  envPressureMultiplier?: number;
  /** M-28: environmental recovery from green production, in points (default 0). */
  envRecoveryBonus?: number;
  /** M-28: environmental damage from extraction, in points (default 0). */
  envNeglectPenalty?: number;
  /** M-28: share of clean technology adopted (default 0.6 if planning > 0.7, else 1). */
  cleanTechAdoption?: number;
  /** M-28: circular economy (green dividend, lower population pressure, slower effective tech). */
  circularEconomy?: boolean;
  /** M-28: share of capital income that counts as productive contribution (default 1). */
  capitalContributionShare?: number;
  /** M-28: formal jobs withheld by rent extraction, as a share of the workforce (default 0). */
  jobRationing?: number;
  /** M-28: base share of income pooled and shared equally (communal economies). */
  communalPoolBase?: number;
  /** M-28: extra pooled share that grows with security (gift economy). */
  communalPoolCohesion?: number;
  /** M-28: guaranteed jobs as a share of the workforce (overrides the formal market). */
  guaranteedJobRatio?: number;
}

export type ReligiousPolicyPresetId =
  | 'secular'
  | 'moderate_official'
  | 'theocratic_christian'
  | 'theocratic_islamic'
  | 'theocratic_hindu'
  | 'state_atheism';

export interface ReligiousPolicyModule {
  id: ReligiousPolicyPresetId;
  namePt: string;
  officialReligion: Religion | null;
  tolerance: number;
  laicity: number;
  templeFunding: number;
  religiousEducation: number;
  /** M-28: the state suppresses religion (atheism of state). */
  stateAtheism?: boolean;
}

export type GlobalEventType =
  | 'drought'
  | 'pandemic'
  | 'economic_crisis'
  | 'tech_boom'
  | 'medical_advance'
  | 'natural_disaster'
  | 'internal_conflict';

export type EventProbabilities = Record<Exclude<GlobalEventType, 'internal_conflict'>, number>;

export interface ScheduledEvent {
  year: number;
  type: GlobalEventType;
  targetDistrict?: ResidentialDistrictId;
}

export interface ActiveGlobalEvent {
  type: GlobalEventType;
  namePt: string;
  startYear: number;
  remainingYears: number;
  foodMultiplier?: number;
  mortalityMultiplier?: number;
  productionMultiplier?: number;
  unemploymentShock?: number;
  targetDistrict?: ResidentialDistrictId;
}

export type SocietyChallengeType =
  | 'meteor_impact'
  | 'tech_blackout'
  | 'money_rain'
  | 'city_wall'
  | 'solar_winter'
  | 'longevity_boom';

export type CitizenStance = 'mobilize' | 'hoard' | 'spiritual' | 'protest' | 'adapt';

export interface ScheduledChallenge {
  id: string;
  type: SocietyChallengeType;
  announceYear: number;
  targetYear: number;
  durationYears: number;
  severity: number;
}

export interface ActiveChallengeState {
  id: string;
  type: SocietyChallengeType;
  namePt: string;
  phase: 'scheduled' | 'warning' | 'active' | 'resolved';
  announceYear: number;
  targetYear: number;
  endYear: number;
  severity: number;
  preImpactProgress: number;
  collectiveProgress: number;
  privatePreparedCount: number;
  stanceCounts: Record<CitizenStance, number>;
  regimeStrategyPt: string;
  outcome?: 'averted' | 'partial' | 'catastrophe' | 'completed';
  outcomeSummaryPt?: string;
}

export type DecreeId =
  | 'universal_basic_income'
  | 'agrarian_reform'
  | 'emergency_health_investment'
  | 'education_expansion'
  | 'green_transition'
  | 'religious_freedom_act'
  | 'austerity_deregulation'
  | 'wealth_tax_reform';

export interface DecreeDefinition {
  id: DecreeId;
  namePt: string;
  descriptionPt: string;
}

export interface PolicyPatch {
  government?: Partial<Omit<GovernmentModule, 'id' | 'namePt'>>;
  economy?: Partial<Omit<EconomicSystemModule, 'id' | 'namePt'>>;
  religiousPolicy?: Partial<Omit<ReligiousPolicyModule, 'id' | 'namePt'>>;
}

export interface ScenarioConfig {
  id: string;
  namePt: string;
  descriptionPt: string;
  categoryPt?: string;
  environmentId?: CityEnvironmentId;
  seed: number;
  durationYears: number;
  immigrationPerYear?: number;
  /**
   * F-05 (Pacote K): optional open population. When true, settlers arrive while the city is attractive
   * and below its recent peak (see computeOpenPopulationInflow). Default false: the closed 100-person
   * experiment, where extinction stays possible (M-05).
   */
  openPopulation?: boolean;
  /**
   * M-01: controlled experiment. When true, the starting regime never falls or forms a state
   * (elections, rulers and decrees still run). Default false: politics is live.
   */
  regimeLocked?: boolean;
  government: GovernmentModule;
  economy: EconomicSystemModule;
  religiousPolicy: ReligiousPolicyModule;
  eventProbabilities: EventProbabilities;
  scheduledEvents: ScheduledEvent[];
  challenges?: ScheduledChallenge[];
}

export type SimulationEventType =
  | 'birth'
  | 'death'
  | 'marriage'
  | 'divorce'
  | 'job_change'
  | 'conversion'
  | 'migration'
  | 'global_event'
  | 'regime_change'
  | 'election'
  | 'decree'
  | 'civilization_end';

export interface SimulationEvent {
  year: number;
  type: SimulationEventType;
  personId?: number;
  relatedPersonId?: number;
  district?: DistrictId;
  descriptionPt: string;
  metadata?: Record<string, string | number | boolean>;
}

export interface PersonYearSnapshot {
  personId: number;
  year: number;
  age: number;
  alive: boolean;
  district: ResidentialDistrictId;
  householdId: number;
  tileX: number;
  tileY: number;
  religion: Religion;
  religiosity: number;
  education: number;
  health: number;
  happiness: number;
  annualIncome: number;
  wealth: number;
  roleTier: number;
  sector: Sector;
  employed: boolean;
  homeless: boolean;
  hunger: number;
  maritalStatus: MaritalStatus;
  partnerId: number | null;
  stress: number;
  values: ValuesAxes;
  challengeStance?: CitizenStance;
  hasPrivateShelter?: boolean;
}

export interface PersonRelationsSnapshot {
  alive: boolean;
  deathYear: number | null;
  deathCause: string | null;
  maritalStatus: MaritalStatus;
  partnerId: number | null;
  parentIds: number[];
  childrenIds: number[];
  /** Last year this person gave birth (used for postpartum birth spacing, M-10) */
  lastBirthYear?: number | null;
  ties: SocialTie[];
}

export interface PersonStaticMeta {
  id: number;
  name: string;
  firstName: string;
  sex: Sex;
  birthYear: number;
  country: string;
  region: string;
  ethnicity: string;
  parentIds: number[];
  ancestorFounderIds: number[];
  originalBio: string;
  originalOccupation: string;
}

export interface GroupHappinessSummary {
  byReligion: Record<string, number>;
  byEthnicity: Record<string, number>;
  bySex: Record<Sex, number>;
  byIncomeBracket: Record<IncomeBracket, number>;
  byDistrict: Record<ResidentialDistrictId, number>;
}

export interface OpinionLeaderSummary {
  personId: number;
  name: string;
  district: ResidentialDistrictId;
  influenceScore: number;
  dominantIdeologyPt: string;
  religion: Religion;
}

export interface HappinessBreakdown {
  healthContrib: number;
  incomeContrib: number;
  securityContrib: number;
  freedomContrib: number;
  tiesContrib: number;
  employmentContrib: number;
  religiousFitContrib: number;
  fairnessContrib: number;
  penaltyDrag: number;
}

export interface LegitimacyBreakdown {
  happinessContrib: number;
  equalityContrib: number;
  securityContrib: number;
  freedomContrib: number;
}

export interface YearCausalBreakdown {
  legitimacy: LegitimacyBreakdown;
  happiness: HappinessBreakdown;
}

export interface YearHighlightEntry {
  personId: number;
  name: string;
  deltaIncome: number;
  summaryPt: string;
}

export interface YearHighlights {
  topRiser: YearHighlightEntry | null;
  topFaller: YearHighlightEntry | null;
  leadFigure: OpinionLeaderSummary | null;
}

export interface YearMetrics {
  year: number;
  population: number;
  householdsCount: number;
  births: number;
  immigrants?: number;
  deaths: number;
  infantDeaths: number;
  infantMortalityRate: number;
  lifeExpectancy: number;
  /** 10-year trailing mean age at death in years, or null when no deaths occurred in window (M-08) */
  meanAgeAtDeath?: number | null;
  /** S-03: deaths this year from age 1 to 64, any cause (infant deaths are counted apart). */
  prematureDeaths?: number;
  /** S-03: (people under 15 + people 65 and over) / people aged 15 to 64. */
  dependencyRatio?: number;
  /** S-04: median annual income of adults (18+). */
  medianAdultIncome?: number;
  /** S-04: annual subsistence cost of one adult at this year's living-cost index. */
  subsistenceCostAdult?: number;
  totalFertilityRate: number;
  gdp: number;
  gdpPerCapita: number;
  incomeGini: number;
  wealthGini: number;
  povertyCounts: Record<IncomeBracket, number>;
  unemploymentRate: number;
  informalShare: number;
  /** Hidden underemployment (surplus workers absorbed below formal productivity, M-17) */
  underemploymentRate?: number;
  homelessCount: number;
  /** M-16: scarcity index (relative cost of subsistence, reverts to 1.0); not cumulative inflation. */
  priceIndex: number;
  avgHunger: number;
  avgHealth: number;
  avgHappiness: number;
  avgEducation: number;
  avgStress: number;
  technology: number;
  capital: number;
  foodSupply: number;
  foodDemand: number;
  environmentHealth: number;
  soilFertility: number;
  legitimacy: number;
  governmentId: GovernmentPresetId;
  economyId: EconomicPresetId;
  religionCounts: Record<Religion, number>;
  meanValues: ValuesAxes;
  meanReligiosity: number;
  groupHappiness: GroupHappinessSummary;
  activeEventTypes: GlobalEventType[];
  opinionLeaders: OpinionLeaderSummary[];
  causalBreakdown: YearCausalBreakdown;
  highlights: YearHighlights;
  activeRuler: ActiveRuler | null;
  politicalSpectrum: PoliticalSpectrumSummary;
  activeChallenges: ActiveChallengeState[];
}

export interface LineageEntry {
  founderId: number;
  founderName: string;
  founderCountry: string;
  founderIncomeBracket: IncomeBracket;
  livingDescendantsCount: number;
  totalDescendantsEver: number;
  extinct: boolean;
  totalLivingWealth: number;
  meanHappiness: number;
  /** Exact share (%) of living population genetic ancestry pool traced to this founder (sums to ~100%). */
  geneticSharePct?: number;
  /** Fractional sum of living ancestry weight (equivalent living descendants). */
  equivalentLivingDescendants?: number;
  /** Living wealth weighted by genetic ancestry fraction from this founder. */
  weightedLivingWealth?: number;
}

export interface LineageReport {
  year: number;
  survivingLineagesCount: number;
  extinctLineagesCount: number;
  entries: LineageEntry[];
}

export type ScorePillarKey =
  | 'wellbeing'
  | 'prosperity'
  | 'equity'
  | 'institutions'
  | 'environment'
  | 'demography';

export interface ScorePillarBreakdown {
  key: ScorePillarKey;
  labelPt: string;
  weight: number;
  score: number;
  descriptionPt: string;
}

export interface ScenarioScoreResult {
  overall: number;
  finalSnapshotScore: number;
  trajectoryAverageScore: number;
  regimePenalty: number;
  gradeLabelPt: string;
  pillars: ScorePillarBreakdown[];
  /** P1-4: média geométrica ponderada dos pilares, antes dos descontos. */
  pillarAggregate?: number;
  /** P1-4: desconto por contração severa da população. */
  contractionPenalty?: number;
}

export interface SimulationRunOptions {
  lightMode?: boolean;
}

export interface MonteCarloMetricSummary {
  min: number;
  p10: number;
  p50: number;
  mean: number;
  p90: number;
  max: number;
  stdDev: number;
}

export interface MonteCarloRegimeCount {
  governmentId: GovernmentPresetId;
  namePt: string;
  count: number;
  sharePct: number;
}

export interface MonteCarloProgress {
  completedRuns: number;
  totalRuns: number;
  elapsedMs: number;
}

export interface MonteCarloSeedRunResult {
  seedIndex: number;
  seed: number;
  metrics: YearMetrics[];
  events: SimulationEvent[];
  finalGovernmentId: GovernmentPresetId;
  finalGovernmentNamePt: string;
}

export interface MonteCarloExtendedSummary {
  overallScore: MonteCarloMetricSummary;
  gradeLabelPt: string;
  pillars: Record<
    ScorePillarKey,
    { labelPt: string; weight: number; mean: number; p10: number; p90: number }
  >;
  survivalRate: number;
  extinctRuns: number;
  minExtinctionYear: number | null;
  medianExtinctionYear: number | null;
  regimeStabilityRate: number;
  avgRegimeChanges: number;
  avgElections: number;
  avgGlobalEvents: number;
  finalRegimes: MonteCarloRegimeCount[];
  finalStats: {
    population: MonteCarloMetricSummary;
    gdpPerCapita: MonteCarloMetricSummary;
    incomeGini: MonteCarloMetricSummary;
    wealthGini: MonteCarloMetricSummary;
    avgHappiness: MonteCarloMetricSummary;
    avgHealth: MonteCarloMetricSummary;
    lifeExpectancy: MonteCarloMetricSummary;
    totalFertilityRate: MonteCarloMetricSummary;
    legitimacy: MonteCarloMetricSummary;
    environmentHealth: MonteCarloMetricSummary;
    polarization: MonteCarloMetricSummary;
    overallScore: MonteCarloMetricSummary;
  };
}

export interface MonteCarloBandPoint {
  year: number;
  p10: number;
  p50: number;
  mean: number;
  p90: number;
}

export interface MonteCarloResult {
  scenarioId: string;
  scenarioNamePt: string;
  environmentNamePt: string;
  runs: number;
  years: number;
  seeds: number[];
  series: {
    population: MonteCarloBandPoint[];
    gdpPerCapita: MonteCarloBandPoint[];
    incomeGini: MonteCarloBandPoint[];
    avgHappiness: MonteCarloBandPoint[];
    lifeExpectancy: MonteCarloBandPoint[];
    totalFertilityRate: MonteCarloBandPoint[];
    legitimacy: MonteCarloBandPoint[];
    environmentHealth: MonteCarloBandPoint[];
    overallScore: MonteCarloBandPoint[];
  };
  summary: MonteCarloExtendedSummary;
}

export interface SimulationState {
  year: number;
  persons: Person[];
  households: Household[];
  city: CityState;
  scenario: ScenarioConfig;
  activeGovernment: GovernmentModule;
  activeEconomy: EconomicSystemModule;
  activeReligionPolicy: ReligiousPolicyModule;
  activeRuler: ActiveRuler | null;
  activeEvents: ActiveGlobalEvent[];
  scheduledEvents: ScheduledEvent[];
  scheduledChallenges: ScheduledChallenge[];
  activeChallenges: ActiveChallengeState[];
  appliedDecrees: Array<{ year: number; decreeId: DecreeId }>;
  appliedPolicyPatches: Array<{ year: number; patch: PolicyPatch }>;
  lowLegitimacyYears: number;
  /** M-01: year the current regime took power (optional for older saved states). */
  regimeSinceYear?: number;
  /** M-04: policy baseline (regime preset plus decrees) that elections move around. */
  policyBaseline?: GovernmentModule;
  /** M-04: consecutive years with a populist ruler; reelection does not reset it. */
  populistYearsInPower?: number;
  /** M-21: capital share destroyed at the start of next year by a violent transition. */
  pendingTransitionCapitalLoss?: number;
  lastElectionYear: number;
  nextPersonId: number;
  nextHouseholdId: number;
  civilizationEnded: boolean;
  endYear: number | null;
  endCause: string | null;
  snapshotsByYear: Record<number, PersonYearSnapshot[]>;
  events: SimulationEvent[];
  metrics: YearMetrics[];
  prngState: number;
  /** Annual double-entry economic & fiscal ledgers (M-12) */
  ledgers: YearLedger[];
  lastLedger: YearLedger | null;
}

export interface SimulationSummary {
  year: number;
  civilizationEnded: boolean;
  endYear: number | null;
  endCause: string | null;
  latestMetrics: YearMetrics | null;
  metricsCount: number;
  eventsCount: number;
}

export interface WorkerInitPayload {
  year: number;
  civilizationEnded: boolean;
  endYear: number | null;
  endCause: string | null;
  city: CityState;
  households: Household[];
  activeGovernment: GovernmentModule;
  activeEconomy: EconomicSystemModule;
  activeReligionPolicy: ReligiousPolicyModule;
  activeRuler: ActiveRuler | null;
  metrics: YearMetrics[];
  latestSnapshot: PersonYearSnapshot[];
  events: SimulationEvent[];
  personsMeta: PersonStaticMeta[];
  scheduledEvents: ScheduledEvent[];
  scheduledChallenges: ScheduledChallenge[];
  activeChallenges: ActiveChallengeState[];
  appliedDecrees: Array<{ year: number; decreeId: DecreeId }>;
}

export interface WorkerStepDeltaPayload {
  year: number;
  civilizationEnded: boolean;
  endYear: number | null;
  endCause: string | null;
  city: CityState;
  households: Household[];
  activeGovernment: GovernmentModule;
  activeEconomy: EconomicSystemModule;
  activeReligionPolicy: ReligiousPolicyModule;
  activeRuler: ActiveRuler | null;
  activeChallenges: ActiveChallengeState[];
  newMetrics: YearMetrics[];
  latestSnapshot: PersonYearSnapshot[];
  newEvents: SimulationEvent[];
  newPersonsMeta: PersonStaticMeta[];
}

export type WorkerRequest =
  | { id: string; type: 'INIT'; scenario: ScenarioConfig }
  | { id: string; type: 'STEP'; years?: number }
  | { id: string; type: 'RUN'; years?: number }
  | { id: string; type: 'INJECT_EVENT'; event: ScheduledEvent }
  | { id: string; type: 'ADD_CHALLENGE'; challenge: ScheduledChallenge }
  | { id: string; type: 'REMOVE_CHALLENGE'; challengeId: string }
  | { id: string; type: 'APPLY_DECREE'; decreeId: DecreeId }
  | { id: string; type: 'UPDATE_POLICIES'; patch: PolicyPatch }
  | { id: string; type: 'SET_DURATION'; durationYears: number }
  | { id: string; type: 'FORK'; forkYear: number; scenarioOverrides?: Partial<ScenarioConfig> }
  | { id: string; type: 'RUN_MONTE_CARLO'; scenario: ScenarioConfig; runs: number; years?: number }
  | {
      id: string;
      type: 'RUN_MONTE_CARLO_SEED';
      scenario: ScenarioConfig;
      seed: number;
      seedIndex: number;
      years?: number;
    }
  | {
      id: string;
      /** S-07: runs one seed and returns only its scenario score. */
      type: 'RUN_SCORE_SEED';
      scenario: ScenarioConfig;
      seed: number;
      seedIndex: number;
      years: number;
      weights?: Record<ScorePillarKey, number>;
    }
  | { id: string; type: 'RESET'; scenario?: ScenarioConfig }
  | { id: string; type: 'GET_SNAPSHOT'; year: number }
  | { id: string; type: 'GET_PERSON_TIMELINE'; personId: number }
  | { id: string; type: 'GET_LINEAGES' }
  | { id: string; type: 'GET_STATE' }
  | { id: string; type: 'GET_SUMMARY' };

export type WorkerResponse =
  | { id: string; ok: true; type: 'INITIALIZED'; payload: WorkerInitPayload }
  | { id: string; ok: true; type: 'STEP_DELTA'; payload: WorkerStepDeltaPayload }
  | { id: string; ok: true; type: 'COMPLETED'; payload: WorkerInitPayload }
  | { id: string; ok: true; type: 'EVENT_INJECTED'; scheduledEvents: ScheduledEvent[] }
  | {
      id: string;
      ok: true;
      type: 'CHALLENGES_UPDATED';
      scheduledChallenges: ScheduledChallenge[];
      activeChallenges: ActiveChallengeState[];
    }
  | {
      id: string;
      ok: true;
      type: 'DECREE_APPLIED';
      decreeId: DecreeId;
      event: SimulationEvent;
      activeGovernment: GovernmentModule;
      activeEconomy: EconomicSystemModule;
      activeReligionPolicy: ReligiousPolicyModule;
      city: CityState;
    }
  | {
      id: string;
      ok: true;
      type: 'POLICIES_UPDATED';
      event: SimulationEvent;
      activeGovernment: GovernmentModule;
      activeEconomy: EconomicSystemModule;
      activeReligionPolicy: ReligiousPolicyModule;
    }
  | { id: string; ok: true; type: 'DURATION_UPDATED'; durationYears: number }
  | { id: string; ok: true; type: 'FORKED'; payload: WorkerInitPayload }
  | { id: string; ok: true; type: 'MONTE_CARLO_COMPLETED'; result: MonteCarloResult }
  | { id: string; ok: true; type: 'MONTE_CARLO_SEED_COMPLETED'; result: MonteCarloSeedRunResult }
  | {
      id: string;
      ok: true;
      type: 'SCORE_SEED_COMPLETED';
      seedIndex: number;
      result: { seed: number; overall: number; extinct: boolean };
    }
  | { id: string; ok: true; type: 'SNAPSHOT'; year: number; snapshots: PersonYearSnapshot[] }
  | {
      id: string;
      ok: true;
      type: 'PERSON_TIMELINE';
      personId: number;
      meta: PersonStaticMeta | null;
      relations: PersonRelationsSnapshot | null;
      snapshots: PersonYearSnapshot[];
      events: SimulationEvent[];
    }
  | { id: string; ok: true; type: 'LINEAGES'; report: LineageReport }
  | { id: string; ok: true; type: 'STATE'; state: SimulationState }
  | { id: string; ok: true; type: 'SUMMARY'; summary: SimulationSummary }
  | { id: string; ok: false; error: string };
