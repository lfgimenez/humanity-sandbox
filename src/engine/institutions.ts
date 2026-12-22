import { registerCircularEconomy, SIMULATION_CONFIG } from './config';
import type { SeededPRNG } from './prng';
import type {
  ActiveRuler,
  EconomicPresetId,
  EconomicSystemModule,
  GovernmentModule,
  GovernmentPresetId,
  LegitimacyBreakdown,
  OpinionLeaderSummary,
  Person,
  Religion,
  PoliticalAlignment,
  PoliticalSpectrumSummary,
  ReligiousPolicyModule,
  ReligiousPolicyPresetId,
  RulerStyle,
  SimulationEvent,
  ValuesAxes,
} from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export const GOVERNMENT_PRESETS: Record<GovernmentPresetId, GovernmentModule> = {
  liberal_democracy: {
    id: 'liberal_democracy',
    namePt: 'Democracia liberal',
    taxRate: 0.25,
    redistribution: 0.3,
    civilLiberty: 0.9,
    repression: 0.1,
    corruption: 0.15,
    stateCapacity: 0.7,
    healthSpending: 0.5,
    educationSpending: 0.5,
    securitySpending: 0.5,
    infraSpending: 0.5,
    religiousInfluence: 0.15,
    politicalParticipation: 0.85,
    crisisStrategy: 'mixed_consortium',
  },
  social_democracy: {
    id: 'social_democracy',
    namePt: 'Democracia social',
    taxRate: 0.4,
    redistribution: 0.7,
    civilLiberty: 0.85,
    repression: 0.1,
    corruption: 0.1,
    stateCapacity: 0.8,
    healthSpending: 0.8,
    educationSpending: 0.8,
    securitySpending: 0.55,
    infraSpending: 0.65,
    religiousInfluence: 0.1,
    politicalParticipation: 0.9,
    crisisStrategy: 'state_engineering',
  },
  autocracy: {
    id: 'autocracy',
    namePt: 'Autocracia',
    taxRate: 0.3,
    redistribution: 0.2,
    civilLiberty: 0.2,
    repression: 0.7,
    corruption: 0.5,
    stateCapacity: 0.6,
    healthSpending: 0.3,
    educationSpending: 0.3,
    securitySpending: 0.8,
    infraSpending: 0.45,
    religiousInfluence: 0.25,
    politicalParticipation: 0.15,
    crisisStrategy: 'mixed_consortium',
  },
  theocracy: {
    id: 'theocracy',
    namePt: 'Teocracia',
    taxRate: 0.3,
    redistribution: 0.3,
    civilLiberty: 0.2,
    repression: 0.6,
    corruption: 0.3,
    stateCapacity: 0.5,
    healthSpending: 0.4,
    educationSpending: 0.4,
    securitySpending: 0.65,
    infraSpending: 0.35,
    religiousInfluence: 0.9,
    politicalParticipation: 0.2,
    crisisStrategy: 'mixed_consortium',
  },
  central_planning: {
    id: 'central_planning',
    namePt: 'Socialismo de planejamento central',
    taxRate: 0.6,
    redistribution: 0.72,
    civilLiberty: 0.2,
    repression: 0.6,
    corruption: 0.3,
    stateCapacity: 0.7,
    healthSpending: 0.8,
    educationSpending: 0.8,
    securitySpending: 0.7,
    infraSpending: 0.7,
    religiousInfluence: 0.05,
    politicalParticipation: 0.25,
    envNeglectPenalty: 10,
    crisisStrategy: 'compulsory_mobilization',
  },
  technocracy: {
    id: 'technocracy',
    namePt: 'Tecnocracia meritocrática',
    taxRate: 0.3,
    redistribution: 0.4,
    civilLiberty: 0.5,
    repression: 0.3,
    corruption: 0.1,
    stateCapacity: 0.9,
    healthSpending: 0.7,
    educationSpending: 0.75,
    securitySpending: 0.65,
    infraSpending: 0.8,
    religiousInfluence: 0.05,
    politicalParticipation: 0.4,
    crisisStrategy: 'state_engineering',
  },
  communitarianism: {
    id: 'communitarianism',
    namePt: 'Comunitarismo local (assembleias)',
    taxRate: 0.2,
    redistribution: 0.8,
    civilLiberty: 0.7,
    repression: 0.1,
    corruption: 0.1,
    stateCapacity: 0.4,
    healthSpending: 0.5,
    educationSpending: 0.5,
    securitySpending: 0.4,
    infraSpending: 0.45,
    religiousInfluence: 0.25,
    politicalParticipation: 0.95,
    horizontalAssemblies: true,
    crisisStrategy: 'community_assemblies',
  },
  anarchy: {
    id: 'anarchy',
    namePt: 'Anarquia (sem Estado)',
    taxRate: 0,
    redistribution: 0,
    civilLiberty: 1.0,
    repression: 0,
    corruption: 0,
    stateCapacity: 0,
    healthSpending: 0,
    educationSpending: 0,
    securitySpending: 0,
    infraSpending: 0,
    religiousInfluence: 0,
    politicalParticipation: 0.5,
    stateless: true,
    crisisStrategy: 'community_assemblies',
  },
  utopian_communism: {
    id: 'utopian_communism',
    namePt: 'Comunismo clássico utópico',
    taxRate: 0,
    redistribution: 1.0,
    civilLiberty: 0.9,
    repression: 0,
    corruption: 0.02,
    stateCapacity: 0.55,
    healthSpending: 0.85,
    educationSpending: 0.85,
    securitySpending: 0.3,
    infraSpending: 0.6,
    religiousInfluence: 0,
    politicalParticipation: 1.0,
    horizontalAssemblies: true,
    solidarityProduction: true,
    crisisStrategy: 'community_assemblies',
  },
  left_populism: {
    id: 'left_populism',
    namePt: 'Populismo de esquerda',
    taxRate: 0.45,
    redistribution: 0.82,
    civilLiberty: 0.55,
    repression: 0.32,
    corruption: 0.42,
    stateCapacity: 0.52,
    healthSpending: 0.78,
    educationSpending: 0.68,
    securitySpending: 0.48,
    infraSpending: 0.45,
    religiousInfluence: 0.15,
    politicalParticipation: 0.72,
    crisisStrategy: 'populist_campaign',
  },
  right_populism: {
    id: 'right_populism',
    namePt: 'Populismo de direita',
    taxRate: 0.22,
    redistribution: 0.22,
    civilLiberty: 0.52,
    repression: 0.42,
    corruption: 0.4,
    stateCapacity: 0.55,
    healthSpending: 0.35,
    educationSpending: 0.38,
    securitySpending: 0.82,
    infraSpending: 0.5,
    religiousInfluence: 0.55,
    politicalParticipation: 0.7,
    crisisStrategy: 'populist_campaign',
  },
  military_dictatorship: {
    id: 'military_dictatorship',
    namePt: 'Ditadura militar',
    taxRate: 0.28,
    redistribution: 0.15,
    civilLiberty: 0.12,
    repression: 0.85,
    corruption: 0.38,
    stateCapacity: 0.68,
    healthSpending: 0.3,
    educationSpending: 0.35,
    securitySpending: 0.92,
    infraSpending: 0.65,
    religiousInfluence: 0.4,
    politicalParticipation: 0.05,
    regimePolarization: 0.005,
    crisisStrategy: 'compulsory_mobilization',
  },
  totalitarian_dictatorship: {
    id: 'totalitarian_dictatorship',
    namePt: 'Ditadura totalitária',
    taxRate: 0.65,
    redistribution: 0.75,
    civilLiberty: 0.05,
    repression: 0.95,
    corruption: 0.38,
    stateCapacity: 0.82,
    healthSpending: 0.65,
    educationSpending: 0.75,
    securitySpending: 0.95,
    infraSpending: 0.72,
    religiousInfluence: 0,
    politicalParticipation: 0.05,
    envNeglectPenalty: 10,
    regimePolarization: 0.005,
    crisisStrategy: 'compulsory_mobilization',
  },
  absolute_monarchy: {
    id: 'absolute_monarchy',
    namePt: 'Monarquia absolutista',
    taxRate: 0.35,
    redistribution: 0.18,
    civilLiberty: 0.22,
    repression: 0.62,
    corruption: 0.35,
    stateCapacity: 0.65,
    healthSpending: 0.32,
    educationSpending: 0.32,
    securitySpending: 0.75,
    infraSpending: 0.55,
    religiousInfluence: 0.7,
    politicalParticipation: 0.08,
    eliteShelters: true,
    crisisStrategy: 'elite_protection',
  },
  constitutional_monarchy: {
    id: 'constitutional_monarchy',
    namePt: 'Monarquia constitucional',
    taxRate: 0.32,
    redistribution: 0.5,
    civilLiberty: 0.85,
    repression: 0.12,
    corruption: 0.12,
    stateCapacity: 0.8,
    healthSpending: 0.68,
    educationSpending: 0.68,
    securitySpending: 0.58,
    infraSpending: 0.65,
    religiousInfluence: 0.3,
    politicalParticipation: 0.82,
    crisisStrategy: 'mixed_consortium',
  },
  minarchy: {
    id: 'minarchy',
    namePt: 'Minarquia (Estado mínimo)',
    taxRate: 0.1,
    redistribution: 0.05,
    civilLiberty: 0.95,
    repression: 0.08,
    corruption: 0.08,
    stateCapacity: 0.65,
    healthSpending: 0.08,
    educationSpending: 0.12,
    securitySpending: 0.75,
    infraSpending: 0.25,
    religiousInfluence: 0.05,
    politicalParticipation: 0.8,
    crisisStrategy: 'mixed_consortium',
  },
  oligarchy: {
    id: 'oligarchy',
    namePt: 'Oligarquia / Plutocracia',
    taxRate: 0.18,
    redistribution: 0.08,
    civilLiberty: 0.42,
    repression: 0.45,
    corruption: 0.72,
    stateCapacity: 0.5,
    healthSpending: 0.25,
    educationSpending: 0.28,
    securitySpending: 0.7,
    infraSpending: 0.45,
    religiousInfluence: 0.2,
    politicalParticipation: 0.22,
    eliteShelters: true,
    crisisStrategy: 'elite_protection',
  },
  eco_democracy: {
    id: 'eco_democracy',
    namePt: 'Eco-democracia (Estado verde)',
    taxRate: 0.38,
    redistribution: 0.65,
    civilLiberty: 0.88,
    repression: 0.08,
    corruption: 0.1,
    stateCapacity: 0.78,
    healthSpending: 0.78,
    educationSpending: 0.78,
    securitySpending: 0.5,
    infraSpending: 0.8,
    religiousInfluence: 0.05,
    politicalParticipation: 0.92,
    envPressureMultiplier: 0.8,
    envRecoveryBonus: 10,
    crisisStrategy: 'state_engineering',
  },
};

export const ECONOMY_PRESETS: Record<EconomicPresetId, EconomicSystemModule> = {
  free_market: {
    id: 'free_market',
    namePt: 'Capitalismo de livre mercado',
    privateProperty: 0.95,
    market: 0.95,
    planning: 0.05,
    productiveEfficiency: 1.15,
    innovationIncentive: 0.9,
    naturalInequality: 0.85,
    wageCompression: 0,
    marketExchange: true,
  },
  mixed_economy: {
    id: 'mixed_economy',
    namePt: 'Economia mista',
    privateProperty: 0.7,
    market: 0.65,
    planning: 0.35,
    productiveEfficiency: 1.05,
    innovationIncentive: 0.65,
    naturalInequality: 0.5,
    wageCompression: 0.06,
    marketExchange: true,
  },
  central_planning: {
    id: 'central_planning',
    namePt: 'Planejamento central',
    privateProperty: 0.1,
    market: 0.1,
    planning: 0.95,
    productiveEfficiency: 0.85,
    innovationIncentive: 0.25,
    naturalInequality: 0.28,
    wageCompression: 0.24,
  },
  cooperativism: {
    id: 'cooperativism',
    namePt: 'Cooperativismo',
    privateProperty: 0.45,
    market: 0.55,
    planning: 0.35,
    productiveEfficiency: 0.95,
    innovationIncentive: 0.5,
    naturalInequality: 0.25,
    wageCompression: 0.38,
    communalPoolBase: 0.34,
    communalPoolCohesion: 0,
  },
  gift_economy: {
    id: 'gift_economy',
    namePt: 'Economia de dádiva / comum',
    privateProperty: 0.1,
    market: 0.1,
    planning: 0.25,
    productiveEfficiency: 0.8,
    innovationIncentive: 0.3,
    naturalInequality: 0.1,
    wageCompression: 0.5,
    communalPoolBase: 0.25,
    communalPoolCohesion: 0.4,
  },
  utopian_common: {
    id: 'utopian_common',
    namePt: 'Comunismo de abundância (comum)',
    privateProperty: 0,
    market: 0,
    planning: 0.35,
    productiveEfficiency: 0.95,
    innovationIncentive: 0.45,
    naturalInequality: 0.05,
    wageCompression: 0.6,
    solidarityProduction: true,
    communalPoolBase: 0.85,
    communalPoolCohesion: 0,
    guaranteedJobRatio: 1.05,
  },
  state_capitalism: {
    id: 'state_capitalism',
    namePt: 'Capitalismo de Estado',
    privateProperty: 0.6,
    market: 0.72,
    planning: 0.55,
    productiveEfficiency: 1.12,
    innovationIncentive: 0.78,
    naturalInequality: 0.6,
    wageCompression: 0.08,
    marketExchange: true,
  },
  green_economy: {
    id: 'green_economy',
    namePt: 'Economia verde / estacionária',
    privateProperty: 0.55,
    market: 0.55,
    planning: 0.45,
    productiveEfficiency: 0.96,
    innovationIncentive: 0.68,
    naturalInequality: 0.32,
    wageCompression: 0.22,
    marketExchange: true,
    envPressureMultiplier: 0.55,
    envRecoveryBonus: 16,
    circularEconomy: true,
  },
  crony_extractivism: {
    id: 'crony_extractivism',
    namePt: 'Capitalismo extrativista / compadrio',
    privateProperty: 0.88,
    market: 0.7,
    planning: 0.15,
    productiveEfficiency: 0.98,
    innovationIncentive: 0.4,
    naturalInequality: 0.95,
    wageCompression: 0,
    marketExchange: true,
    envPressureMultiplier: 1.3,
    envNeglectPenalty: 10,
    cleanTechAdoption: 0.35,
    capitalContributionShare: 0,
    jobRationing: 0.1,
  },
};

for (const econ of Object.values(ECONOMY_PRESETS)) {
  if (econ.circularEconomy) registerCircularEconomy(econ.id);
}

export const RELIGIOUS_POLICY_PRESETS: Record<ReligiousPolicyPresetId, ReligiousPolicyModule> = {
  secular: {
    id: 'secular',
    namePt: 'Estado laico pluralista',
    officialReligion: null,
    tolerance: 0.9,
    laicity: 0.9,
    templeFunding: 0.05,
    religiousEducation: 0.05,
  },
  moderate_official: {
    id: 'moderate_official',
    namePt: 'Religião oficial moderada',
    officialReligion: 'cristianismo',
    tolerance: 0.65,
    laicity: 0.4,
    templeFunding: 0.5,
    religiousEducation: 0.45,
  },
  theocratic_christian: {
    id: 'theocratic_christian',
    namePt: 'Estado confessional cristão',
    officialReligion: 'cristianismo',
    tolerance: 0.2,
    laicity: 0.05,
    templeFunding: 0.9,
    religiousEducation: 0.85,
  },
  theocratic_islamic: {
    id: 'theocratic_islamic',
    namePt: 'Estado confessional islâmico',
    officialReligion: 'islamismo',
    tolerance: 0.2,
    laicity: 0.05,
    templeFunding: 0.9,
    religiousEducation: 0.85,
  },
  theocratic_hindu: {
    id: 'theocratic_hindu',
    namePt: 'Estado confessional hindu',
    officialReligion: 'hinduísmo',
    tolerance: 0.25,
    laicity: 0.1,
    templeFunding: 0.85,
    religiousEducation: 0.8,
  },
  state_atheism: {
    id: 'state_atheism',
    namePt: 'Ateísmo estatal / antirreligioso',
    officialReligion: 'sem religião',
    tolerance: 0.25,
    laicity: 1.0,
    templeFunding: 0,
    religiousEducation: 0,
    stateAtheism: true,
  },
};

/**
 * M-28: behavioral traits live in module fields. A module saved before M-28 has none of them;
 * cloning fills each missing trait from the preset it was built from, so old scenarios keep
 * their behavior. A trait set explicitly (even to 0 or false) is kept.
 */
const GOVERNMENT_TRAIT_KEYS = [
  'stateless',
  'horizontalAssemblies',
  'solidarityProduction',
  'eliteShelters',
  'envPressureMultiplier',
  'envRecoveryBonus',
  'envNeglectPenalty',
  'regimePolarization',
  'crisisStrategy',
] as const;
const ECONOMY_TRAIT_KEYS = [
  'marketExchange',
  'solidarityProduction',
  'envPressureMultiplier',
  'envRecoveryBonus',
  'envNeglectPenalty',
  'cleanTechAdoption',
  'circularEconomy',
  'capitalContributionShare',
  'jobRationing',
  'communalPoolBase',
  'communalPoolCohesion',
  'guaranteedJobRatio',
] as const;
const RELIGIOUS_TRAIT_KEYS = ['stateAtheism'] as const;

function fillMissingTraits<T extends object>(module: T, preset: T | undefined, keys: readonly string[]): T {
  const out = { ...module } as Record<string, unknown>;
  if (!preset) return out as T;
  const source = preset as Record<string, unknown>;
  for (const key of keys) {
    if (!(key in out) && source[key] !== undefined) out[key] = source[key];
  }
  return out as T;
}

export function cloneGovernment(g: GovernmentModule): GovernmentModule {
  return fillMissingTraits(g, GOVERNMENT_PRESETS[g.id], GOVERNMENT_TRAIT_KEYS);
}

export function cloneEconomy(e: EconomicSystemModule): EconomicSystemModule {
  return fillMissingTraits(e, ECONOMY_PRESETS[e.id], ECONOMY_TRAIT_KEYS);
}

export function cloneReligiousPolicy(r: ReligiousPolicyModule): ReligiousPolicyModule {
  return fillMissingTraits(r, RELIGIOUS_POLICY_PRESETS[r.id], RELIGIOUS_TRAIT_KEYS);
}

export function computeInstitutionalEfficiency(
  gov: GovernmentModule,
  econ: EconomicSystemModule
): number {
  if (gov.id === 'utopian_communism') return 0.96;
  if (gov.id === 'anarchy') {
    if (econ.id === 'cooperativism') return 0.72;
    if (econ.id === 'gift_economy' || econ.id === 'utopian_common') return 0.50;
    return 0.46;
  }
  const capacityFactor = 0.68 + 0.44 * gov.stateCapacity;
  const corruptionDrag = 1 - 0.56 * gov.corruption;
  const repressionDrag =
    1 - 0.28 * gov.repression - 0.24 * Math.max(0, 0.5 - gov.civilLiberty);
  return Math.max(0.38, Math.min(1.25, capacityFactor * corruptionDrag * repressionDrag));
}

export function computePerceivedFreedom(
  person: Person,
  gov: GovernmentModule,
  relPolicy: ReligiousPolicyModule
): number {
  const regimeAuthority = (gov.repression - gov.civilLiberty) * 0.9;
  const authDist = Math.abs(person.values.authority - regimeAuthority) / 2;

  let religiousPenalty = 0;
  if (relPolicy.officialReligion && person.religion !== relPolicy.officialReligion) {
    religiousPenalty = (1 - relPolicy.tolerance) * (0.2 + 0.5 * person.religiosity);
  } else if (relPolicy.stateAtheism && person.religion !== 'sem religião') {
    religiousPenalty = (1 - relPolicy.tolerance) * 0.6 * person.religiosity;
  }

  const baseFreedom = gov.civilLiberty * (1 - 0.35 * gov.repression);
  const conformityBonus = (1 - authDist) * 0.2 * (1 - gov.repression * 0.75);
  const raw = baseFreedom * (1 - 0.35 * authDist) + conformityBonus - religiousPenalty;
  return Math.max(0, Math.min(1, raw));
}

export function computeLegitimacyWithBreakdown(
  livingPersons: Person[],
  incomeGini: number,
  security: number,
  gov: GovernmentModule,
  relPolicy: ReligiousPolicyModule,
  rulerBonus = 0
): { legitimacy: number; breakdown: LegitimacyBreakdown } {
  if (livingPersons.length === 0) {
    return {
      legitimacy: 0,
      breakdown: { happinessContrib: 0, equalityContrib: 0, securityContrib: 0, freedomContrib: 0 },
    };
  }

  let sumHappiness = 0;
  let sumFreedom = 0;
  for (const p of livingPersons) {
    sumHappiness += p.happiness / 100;
    sumFreedom += computePerceivedFreedom(p, gov, relPolicy);
  }
  const meanHappiness = sumHappiness / livingPersons.length;
  const meanFreedom = sumFreedom / livingPersons.length;

  const w = SIMULATION_CONFIG.politics.legitimacyWeights;
  const happinessContrib = w.happiness * meanHappiness;
  const equalityContrib = w.equality * (1 - clamp(incomeGini, 0, 1));
  const policeStateSecFactor =
    gov.repression > 0.85 ? clamp(1 - (gov.repression - 0.85) * 5.5, 0.35, 1) : 1;
  const securityContrib = w.security * clamp(security, 0, 1) * policeStateSecFactor;
  const freedomContrib = w.perceivedFreedom * meanFreedom;
  const corruptionDrag = gov.corruption > 0.25 ? (gov.corruption - 0.25) * 0.36 : 0;

  const legitimacy = clamp(
    happinessContrib + equalityContrib + securityContrib + freedomContrib + rulerBonus - corruptionDrag,
    0,
    1
  );

  return {
    legitimacy,
    breakdown: {
      happinessContrib: Number(happinessContrib.toFixed(4)),
      equalityContrib: Number(equalityContrib.toFixed(4)),
      securityContrib: Number(securityContrib.toFixed(4)),
      freedomContrib: Number(freedomContrib.toFixed(4)),
    },
  };
}

export function classifyAlignment(economicAxis: number): {
  alignment: PoliticalAlignment;
  labelPt: string;
} {
  if (economicAxis <= -0.55) return { alignment: 'far_left', labelPt: 'Extrema-esquerda' };
  if (economicAxis <= -0.25) return { alignment: 'left', labelPt: 'Esquerda' };
  if (economicAxis <= -0.08) return { alignment: 'center_left', labelPt: 'Centro-esquerda' };
  if (economicAxis < 0.08) return { alignment: 'center', labelPt: 'Centro' };
  if (economicAxis < 0.25) return { alignment: 'center_right', labelPt: 'Centro-direita' };
  if (economicAxis < 0.55) return { alignment: 'right', labelPt: 'Direita' };
  return { alignment: 'far_right', labelPt: 'Extrema-direita' };
}

export function computeGovernmentAxes(
  gov: GovernmentModule,
  econ: EconomicSystemModule
): { economicAxis: number; socialAxis: number } {
  const marketTilt = econ.market - 0.5;
  const propTilt = econ.privateProperty - 0.5;
  const redistTilt = gov.redistribution - 0.5;
  const taxTilt = gov.taxRate - 0.35;
  const economicAxis = clamp(
    marketTilt * 0.55 + propTilt * 0.45 - redistTilt * 0.65 - taxTilt * 0.3,
    -1,
    1
  );
  const socialAxis = clamp(
    (gov.repression - gov.civilLiberty) * 0.65 +
      (gov.religiousInfluence - 0.25) * 0.3 +
      (gov.securitySpending - 0.5) * 0.25,
    -1,
    1
  );
  return {
    economicAxis: Number(economicAxis.toFixed(3)),
    socialAxis: Number(socialAxis.toFixed(3)),
  };
}

export function computePoliticalSpectrum(
  livingPersons: Person[],
  gov: GovernmentModule,
  econ: EconomicSystemModule
): PoliticalSpectrumSummary {
  const { economicAxis: govEcon, socialAxis: govSocial } = computeGovernmentAxes(gov, econ);
  const govAlign = classifyAlignment(govEcon);

  if (livingPersons.length === 0) {
    return {
      populationEconomicMean: 0,
      populationSocialMean: 0,
      polarizationIndex: 0,
      governmentEconomicAxis: govEcon,
      governmentSocialAxis: govSocial,
      governmentAlignment: govAlign.alignment,
      governmentAlignmentPt: govAlign.labelPt,
      shares: { left: 20, centerLeft: 20, center: 20, centerRight: 20, right: 20 },
    };
  }

  let econList: number[] = [];
  let socialList: number[] = [];
  for (const p of livingPersons) {
    // Only adults weigh heavily if available, otherwise fallback to all living
    econList.push(clamp(-p.values.collectivism, -1, 1));
    socialList.push(
      clamp(
        0.5 * p.values.authority + 0.35 * p.values.tradition + 0.15 * p.values.nationalism,
        -1,
        1
      )
    );
  }

  const n = econList.length;
  const meanEcon = econList.reduce((s, v) => s + v, 0) / n;
  const meanSocial = socialList.reduce((s, v) => s + v, 0) / n;
  const varEcon = econList.reduce((s, v) => s + (v - meanEcon) ** 2, 0) / n;
  const varSocial = socialList.reduce((s, v) => s + (v - meanSocial) ** 2, 0) / n;
  const polarizationIndex = clamp((Math.sqrt(varEcon) + Math.sqrt(varSocial)) / 1.35, 0, 1);

  let cLeft = 0;
  let cCenterLeft = 0;
  let cCenter = 0;
  let cCenterRight = 0;
  let cRight = 0;
  for (const e of econList) {
    if (e <= -0.25) cLeft++;
    else if (e <= -0.08) cCenterLeft++;
    else if (e < 0.08) cCenter++;
    else if (e < 0.25) cCenterRight++;
    else cRight++;
  }
  const toPct = (c: number) => Number(((c / n) * 100).toFixed(1));

  return {
    populationEconomicMean: Number(meanEcon.toFixed(3)),
    populationSocialMean: Number(meanSocial.toFixed(3)),
    polarizationIndex: Number(polarizationIndex.toFixed(3)),
    governmentEconomicAxis: govEcon,
    governmentSocialAxis: govSocial,
    governmentAlignment: govAlign.alignment,
    governmentAlignmentPt: govAlign.labelPt,
    shares: {
      left: toPct(cLeft),
      centerLeft: toPct(cCenterLeft),
      center: toPct(cCenter),
      centerRight: toPct(cCenterRight),
      right: toPct(cRight),
    },
  };
}

function classifyIdeologyPt(v: ValuesAxes): string {
  if (v.authority < -0.35 && v.collectivism < -0.2) return 'Libertário';
  if (v.tradition > 0.35 && v.authority > 0.15) return 'Conservador tradicionalista';
  if (v.collectivism > 0.35 && v.tradition < 0) return 'Social-reformista';
  if (v.collectivism > 0.35) return 'Comunitarista';
  if (v.tradition < -0.35) return 'Progressista';
  if (v.nationalism > 0.4) return 'Nacionalista';
  if (v.pragmatism > 0.65) return 'Pragmático';
  return 'Moderado';
}

/**
 * Identifies top 5 emergent opinion leaders by social network centrality, engagement, education & wealth.
 */
export function identifyOpinionLeaders(year: number, livingPersons: Person[]): OpinionLeaderSummary[] {
  const livingIds = new Set(livingPersons.map((p) => p.id));
  const candidates: OpinionLeaderSummary[] = [];

  for (const p of livingPersons) {
    if (year - p.birthYear < 18) continue;
    let tieCentrality = 0;
    for (const t of p.ties) {
      if (livingIds.has(t.targetId)) tieCentrality += t.strength;
    }
    const influenceScore =
      tieCentrality * 1.4 +
      p.engagement * 3.5 +
      p.education * 0.45 +
      Math.log1p(Math.max(0, p.wealth)) * 0.22;

    candidates.push({
      personId: p.id,
      name: p.name,
      district: p.district,
      influenceScore: Number(influenceScore.toFixed(2)),
      dominantIdeologyPt: classifyIdeologyPt(p.values),
      religion: p.religion,
    });
  }

  candidates.sort((a, b) =>
    b.influenceScore !== a.influenceScore
      ? b.influenceScore - a.influenceScore
      : a.personId - b.personId
  );

  return candidates.slice(0, 5);
}

const RULER_STYLE_LABELS: Record<RulerStyle, string> = {
  reformist: 'Reformista',
  technocrat: 'Tecnocrata',
  populist_left: 'Populista de Esquerda',
  populist_right: 'Populista de Direita',
  authoritarian: 'Autoritário',
  monarch: 'Monarca',
  utopian: 'Utópico',
  libertarian: 'Libertário',
  theocrat: 'Teocrático',
};

function isStatelessRegime(govId: GovernmentPresetId): boolean {
  return govId === 'anarchy' || govId === 'utopian_communism';
}

function isMonarchyRegime(govId: GovernmentPresetId): boolean {
  return govId === 'absolute_monarchy' || govId === 'constitutional_monarchy';
}

function rulerTitleFor(govId: GovernmentPresetId, sex: 'M' | 'F'): string {
  switch (govId) {
    case 'absolute_monarchy':
    case 'constitutional_monarchy':
      return sex === 'F' ? 'Rainha' : 'Rei';
    case 'military_dictatorship':
      return sex === 'F' ? 'Comandante-Presidente' : 'General-Presidente';
    case 'totalitarian_dictatorship':
      return sex === 'F' ? 'Líder Suprema' : 'Líder Supremo';
    case 'central_planning':
      return sex === 'F' ? 'Secretária-Geral' : 'Secretário-Geral';
    case 'theocracy':
      return sex === 'F' ? 'Sacerdotisa Suprema' : 'Líder Supremo Religioso';
    case 'technocracy':
      return sex === 'F' ? 'Diretora Tecnocrática' : 'Diretor Tecnocrático';
    case 'left_populism':
    case 'right_populism':
      return 'Líder Populista';
    case 'minarchy':
      return sex === 'F' ? 'Chanceler' : 'Chanceler';
    case 'oligarchy':
      return sex === 'F' ? 'Regente da Oligarquia' : 'Regente da Oligarquia';
    case 'communitarianism':
      return sex === 'F' ? 'Coordenadora Cívica' : 'Coordenador Cívico';
    default:
      return sex === 'F' ? 'Presidenta' : 'Presidente';
  }
}

function inferRulerStyle(govId: GovernmentPresetId, p: Person): RulerStyle {
  if (isMonarchyRegime(govId)) return 'monarch';
  if (govId === 'left_populism') return 'populist_left';
  if (govId === 'right_populism') return 'populist_right';
  if (govId === 'military_dictatorship' || govId === 'totalitarian_dictatorship' || govId === 'autocracy' || govId === 'central_planning' || govId === 'oligarchy') {
    return 'authoritarian';
  }
  if (govId === 'theocracy') return 'theocrat';
  if (govId === 'technocracy') return 'technocrat';
  if (govId === 'minarchy') return 'libertarian';
  if (p.values.collectivism > 0.25 && p.engagement > 0.65 && p.values.authority > 0.1) {
    return 'populist_left';
  }
  if (p.values.tradition > 0.28 && p.values.nationalism > 0.25) {
    return 'populist_right';
  }
  return 'reformist';
}

function buildActiveRulerFromPerson(
  year: number,
  person: Person,
  gov: GovernmentModule,
  econ: EconomicSystemModule,
  styleOverride?: RulerStyle,
  dynastyFounderId?: number
): ActiveRuler {
  const style = styleOverride ?? inferRulerStyle(gov.id, person);
  const { economicAxis } = computeGovernmentAxes(gov, econ);
  const personEcon = clamp(-person.values.collectivism, -1, 1);
  const blendedEcon = Number(((economicAxis * 0.6 + personEcon * 0.4)).toFixed(3));
  const align = classifyAlignment(blendedEcon);
  const populismScore =
    style === 'populist_left' || style === 'populist_right'
      ? Number(clamp(0.65 + person.engagement * 0.35, 0.5, 1).toFixed(2))
      : 0.15;

  return {
    personId: person.id,
    name: person.name,
    titlePt: rulerTitleFor(gov.id, person.sex),
    style,
    styleLabelPt: RULER_STYLE_LABELS[style],
    alignment: align.alignment,
    alignmentLabelPt: align.labelPt,
    economicAxis: blendedEcon,
    authorityAxis: Number(person.values.authority.toFixed(3)),
    tookOfficeYear: year,
    termYears: 0,
    populismScore,
    ...(dynastyFounderId !== undefined ? { dynastyFounderId } : {}),
  };
}

function pickBestRulerCandidate(
  year: number,
  livingPersons: Person[],
  leaders: OpinionLeaderSummary[],
  gov: GovernmentModule
): Person | null {
  const adults = livingPersons.filter((p) => year - p.birthYear >= 18);
  const pool = adults.length > 0 ? adults : livingPersons;
  if (pool.length === 0) return null;

  const leaderRank = new Map<number, number>();
  leaders.forEach((l, i) => leaderRank.set(l.personId, 5 - i));

  let best: Person = pool[0]!;
  let bestScore = -Infinity;
  for (const p of pool) {
    let score = (leaderRank.get(p.id) ?? 0) * 1.6 + p.engagement * 1.4 + p.education * 0.3;
    if (isMonarchyRegime(gov.id) || gov.id === 'oligarchy') {
      score += Math.log1p(Math.max(0, p.wealth)) * 0.65 + p.values.tradition * 0.8;
    } else if (gov.id === 'military_dictatorship' || gov.id === 'totalitarian_dictatorship' || gov.id === 'autocracy') {
      score += p.values.authority * 1.5 + p.values.nationalism * 0.8;
    } else if (gov.id === 'left_populism') {
      score += p.values.collectivism * 1.5 + p.engagement * 1.2;
    } else if (gov.id === 'right_populism') {
      score += p.values.nationalism * 1.3 + p.values.tradition * 1.0 + p.engagement * 1.0;
    } else if (gov.id === 'theocracy') {
      score += p.religiosity * 1.8 + p.values.tradition * 1.2;
    } else if (gov.id === 'technocracy') {
      score += p.values.pragmatism * 1.5 + p.education * 0.7;
    }
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best;
}

export function initializeActiveRuler(
  year: number,
  livingPersons: Person[],
  leaders: OpinionLeaderSummary[],
  gov: GovernmentModule,
  econ: EconomicSystemModule
): ActiveRuler | null {
  if (isStatelessRegime(gov.id)) return null;
  const candidate = pickBestRulerCandidate(year, livingPersons, leaders, gov);
  if (!candidate) return null;
  const dynastyId = isMonarchyRegime(gov.id) ? candidate.id : undefined;
  return buildActiveRulerFromPerson(year, candidate, gov, econ, undefined, dynastyId);
}

export function maintainActiveRuler(
  year: number,
  allPersons: Person[],
  livingPersons: Person[],
  leaders: OpinionLeaderSummary[],
  currentRuler: ActiveRuler | null,
  gov: GovernmentModule,
  econ: EconomicSystemModule,
  populistYearsInPower?: number
): {
  ruler: ActiveRuler | null;
  event?: SimulationEvent;
  legitimacyBonus: number;
  contestedSuccession?: boolean;
} {
  if (isStatelessRegime(gov.id)) {
    return { ruler: null, legitimacyBonus: 0 };
  }

  if (!currentRuler) {
    const fresh = initializeActiveRuler(year, livingPersons, leaders, gov, econ);
    return { ruler: fresh, legitimacyBonus: 0 };
  }

  let active = { ...currentRuler, termYears: Math.max(0, year - currentRuler.tookOfficeYear) };
  let event: SimulationEvent | undefined;
  let contestedSuccession = false;
  const currentPerson = livingPersons.find((p) => p.id === active.personId);

  if (!currentPerson) {
    const deceased = allPersons.find((p) => p.id === active.personId);
    const livingById = new Map(livingPersons.map((p) => [p.id, p]));
    let successor: Person | null = null;

    if (isMonarchyRegime(gov.id) && deceased) {
      // M-21: 1. closest living descendant of the deceased, walking childrenIds generation by generation
      const allById = new Map(allPersons.map((p) => [p.id, p]));
      successor = findClosestLivingDescendant(deceased, allById, livingById);
      // 2. otherwise the closest living descendant of the dynasty founder (collateral line)
      if (!successor && active.dynastyFounderId !== undefined) {
        const founder = allById.get(active.dynastyFounderId);
        if (founder) successor = findClosestLivingDescendant(founder, allById, livingById);
      }
    }
    // M-21: a hereditary or personalist regime whose ruler dies without a recognised heir
    // faces a contested succession.
    contestedSuccession = !successor && gov.repression >= 0.5;

    if (!successor) {
      successor = pickBestRulerCandidate(year, livingPersons, leaders, gov);
    }

    if (successor) {
      const nextDynastyId = isMonarchyRegime(gov.id)
        ? active.dynastyFounderId ?? successor.id
        : undefined;
      active = buildActiveRulerFromPerson(year, successor, gov, econ, undefined, nextDynastyId);
      const causeLabel = contestedSuccession
        ? 'Sucessão contestada'
        : isMonarchyRegime(gov.id)
          ? 'Sucessão dinástica'
          : 'Sucessão no poder';
      const actionLabel = isMonarchyRegime(gov.id) ? 'assumiu o trono' : 'assumiu a liderança';
      event = {
        year,
        type: 'decree',
        personId: successor.id,
        relatedPersonId: currentRuler.personId,
        descriptionPt: `${causeLabel} (Ano ${year}): ${active.titlePt} ${active.name} ${actionLabel} após o falecimento de ${currentRuler.name}.`,
        metadata: {
          subtype: 'succession',
          fromRulerId: currentRuler.personId,
          toRulerId: successor.id,
          contested: contestedSuccession,
        },
      };
    } else {
      return { ruler: null, legitimacyBonus: 0 };
    }
  }

  let legitimacyBonus = 0;

  if (active.style === 'populist_left' || active.style === 'populist_right') {
    // M-04: the honeymoon uses years of populism in power, which reelection does not reset.
    const yearsInPower = populistYearsInPower ?? active.termYears;
    legitimacyBonus = yearsInPower <= 4 ? 0.04 : yearsInPower >= 7 ? -0.025 : 0;
    gov.stateCapacity = Number(clamp(gov.stateCapacity - 0.005, 0.35, 1).toFixed(3));
    gov.corruption = Number(clamp(gov.corruption + 0.004, 0, 0.72).toFixed(3));
    gov.civilLiberty = Number(clamp(gov.civilLiberty - 0.004, 0.2, 1).toFixed(3));
  } else if (gov.id === 'military_dictatorship' || gov.id === 'totalitarian_dictatorship') {
  }

  return { ruler: active, event, legitimacyBonus, contestedSuccession };
}

/**
 * R1: under a non-populist ruler, state capacity and corruption return slowly to the policy baseline
 * (regime preset plus decrees). It only repairs damage: a level better than the baseline is kept.
 */
export function recoverInstitutions(gov: GovernmentModule, baseline: GovernmentModule | undefined): void {
  if (!baseline) return;
  const cfg = SIMULATION_CONFIG.politics;
  if (gov.stateCapacity < baseline.stateCapacity) {
    gov.stateCapacity = Number(
      Math.min(baseline.stateCapacity, gov.stateCapacity + cfg.stateCapacityRecoveryPerYear).toFixed(4)
    );
  }
  if (gov.corruption > baseline.corruption) {
    gov.corruption = Number(Math.max(baseline.corruption, gov.corruption - cfg.corruptionRecoveryPerYear).toFixed(4));
  }
}

/**
 * M-21: breadth-first search over childrenIds; within a generation the eldest living adult wins,
 * then the eldest living minor.
 */
export function findClosestLivingDescendant(
  root: Person,
  allById: Map<number, Person>,
  livingById: Map<number, Person>
): Person | null {
  let generation = root.childrenIds.slice();
  const seen = new Set<number>([root.id]);
  for (let depth = 0; depth < 6 && generation.length > 0; depth++) {
    const living = generation
      .map((id) => livingById.get(id))
      .filter((p): p is Person => Boolean(p))
      .sort((a, b) => a.birthYear - b.birthYear || a.id - b.id);
    if (living.length > 0) return living[0]!;
    const next: number[] = [];
    for (const id of generation) {
      if (seen.has(id)) continue;
      seen.add(id);
      const p = allById.get(id);
      if (p) next.push(...p.childrenIds);
    }
    generation = next;
  }
  return null;
}

export interface ElectionOptions {
  /** M-04: policy baseline (preset plus decrees). Elections move policy inside a band around it. */
  baseline?: GovernmentModule;
  /** M-04: incumbent performance in the term, in [-1, 1] (income growth and happiness change). */
  retrospective?: number;
}

export type ElectionOrientation = 'esquerda' | 'centro' | 'direita';

interface ElectionCandidate {
  person: Person;
  incumbent: boolean;
}

function platformDistance(a: ValuesAxes, b: ValuesAxes): number {
  return (
    Math.abs(a.collectivism - b.collectivism) * 0.45 +
    Math.abs(a.tradition - b.tradition) * 0.3 +
    Math.abs(a.authority - b.authority) * 0.25
  );
}

export function classifyPlatformOrientation(v: ValuesAxes): ElectionOrientation {
  if (v.collectivism > 0.06) return 'esquerda';
  if (v.collectivism < -0.06) return 'direita';
  return 'centro';
}

/**
 * M-04: two or three candidates come from the opinion leaders (the incumbent runs if alive),
 * each with a platform taken from their own values. Platforms must differ.
 */
function pickElectionCandidates(
  year: number,
  livingPersons: Person[],
  leaders: OpinionLeaderSummary[],
  currentRuler: ActiveRuler | null
): ElectionCandidate[] {
  const byId = new Map(livingPersons.map((p) => [p.id, p]));
  const isAdult = (p: Person) => year - p.birthYear >= 18;
  const out: ElectionCandidate[] = [];
  const incumbent = currentRuler ? byId.get(currentRuler.personId) : undefined;
  if (incumbent && isAdult(incumbent)) out.push({ person: incumbent, incumbent: true });
  const pool = leaders
    .map((l) => byId.get(l.personId))
    .filter((p): p is Person => Boolean(p) && isAdult(p!) && p!.id !== incumbent?.id);
  for (const p of pool) {
    if (out.length >= 3) break;
    if (out.every((c) => platformDistance(c.person.values, p.values) >= 0.12)) {
      out.push({ person: p, incumbent: false });
    }
  }
  for (const p of pool) {
    if (out.length >= 2) break;
    if (!out.some((c) => c.person.id === p.id)) out.push({ person: p, incumbent: false });
  }
  return out;
}

/**
 * Periodic elections every 4 years in participatory regimes (M-04).
 * Adults vote by value proximity to each candidate's platform, plus a retrospective vote on the
 * incumbent. Policy moves toward the winning platform inside a band around the policy baseline
 * (preset plus decrees), so elections no longer undo decrees nor pull every regime to one value.
 */
export function runPeriodicElection(
  year: number,
  livingPersons: Person[],
  leaders: OpinionLeaderSummary[],
  gov: GovernmentModule,
  econ: EconomicSystemModule,
  relPolicy: ReligiousPolicyModule,
  lastElectionYear: number,
  incomeGini: number,
  currentRuler: ActiveRuler | null,
  prng: SeededPRNG,
  options: ElectionOptions = {}
): {
  happened: boolean;
  event?: SimulationEvent;
  electedRuler?: ActiveRuler | null;
  orientation?: ElectionOrientation;
  incumbentLost?: boolean;
} {
  const pCfg = SIMULATION_CONFIG.politics;
  if (year < pCfg.electionIntervalYears) return { happened: false };
  if (gov.politicalParticipation < pCfg.minParticipationForElection) return { happened: false };
  if (year - lastElectionYear < pCfg.electionIntervalYears) return { happened: false };

  const voters = livingPersons.filter((p) => year - p.birthYear >= 18);
  if (voters.length === 0) return { happened: false };

  const candidates = pickElectionCandidates(year, livingPersons, leaders, currentRuler);
  if (candidates.length === 0) return { happened: false };

  const retro = clamp(options.retrospective ?? 0, -1, 1);
  // P2-18: control of media, courts and the count gives the incumbent an edge that grows with
  // repression and shrinks with civil liberty. In a free democracy it is close to zero.
  const incumbentControl =
    pCfg.electionIncumbentControlBonus * clamp(gov.repression, 0, 1) * (1 - clamp(gov.civilLiberty, 0, 1));
  const tallies = candidates.map(() => 0);
  let totalWeight = 0;
  let wHappiness = 0;
  for (const v of voters) {
    const turnoutProb = 0.4 + 0.55 * v.engagement;
    if (!prng.chance(turnoutProb)) continue;
    const weight = 0.6 + v.engagement;
    let best = 0;
    let bestU = -Infinity;
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i]!;
      let u = -platformDistance(v.values, c.person.values) + prng.normalApprox(0, pCfg.electionVoteNoise);
      if (c.incumbent) u += pCfg.electionRetrospectiveWeight * retro + incumbentControl;
      if (u > bestU) {
        bestU = u;
        best = i;
      }
    }
    tallies[best] = tallies[best]! + weight;
    totalWeight += weight;
    wHappiness += (v.happiness / 100) * weight;
  }
  if (totalWeight <= 0) return { happened: false };

  let winnerIdx = 0;
  for (let i = 1; i < candidates.length; i++) {
    if (tallies[i]! > tallies[winnerIdx]!) winnerIdx = i;
  }
  const winner = candidates[winnerIdx]!;
  const platform = winner.person.values;
  const meanHap = wHappiness / totalWeight;
  const step = pCfg.electionPolicyStep;
  const band = pCfg.electionPolicyBand;
  const baseline = options.baseline ?? GOVERNMENT_PRESETS[gov.id];

  // Platform pulls each policy toward one side of the baseline band.
  const redistPull = clamp(platform.collectivism * 1.4 + (meanHap < 0.55 ? 0.15 : 0), -1, 1);
  const servicesPull = clamp(platform.collectivism * 1.1 - platform.tradition * 0.3, -1, 1);
  const libertyPull = clamp(-platform.authority * 1.3, -1, 1);
  const towards = (current: number, base: number, pull: number, width: number, min: number, max: number) => {
    const target = clamp(base + width * pull, Math.max(min, base - width), Math.min(max, base + width));
    return Number((current + clamp(target - current, -step, step)).toFixed(3));
  };

  if (gov.taxRate > 0 || baseline.taxRate > 0) {
    gov.redistribution = towards(gov.redistribution, baseline.redistribution, redistPull, band * 1.2, 0, 0.9);
    gov.taxRate = towards(gov.taxRate, baseline.taxRate, redistPull, band, 0, 0.65);
  }
  gov.healthSpending = towards(gov.healthSpending, baseline.healthSpending, servicesPull, band * 0.8, 0, 0.95);
  gov.educationSpending = towards(gov.educationSpending, baseline.educationSpending, servicesPull, band * 0.8, 0, 0.95);
  gov.civilLiberty = towards(gov.civilLiberty, baseline.civilLiberty, libertyPull, band, 0.2, 0.98);

  if (relPolicy.id === 'secular' || relPolicy.id === 'moderate_official') {
    const targetLaicity = clamp(0.7 - platform.tradition * 0.35, 0.2, 0.95);
    relPolicy.laicity = Number((relPolicy.laicity + clamp(targetLaicity - relPolicy.laicity, -step, step)).toFixed(3));
  }

  const orientation = classifyPlatformOrientation(platform);
  let mandateLabel = 'plataforma liberal-reformista (Centro)';
  let electedStyle: RulerStyle = gov.id === 'minarchy' ? 'libertarian' : 'reformist';
  if (gov.id === 'left_populism' || (platform.collectivism > 0.16 && (incomeGini > 0.44 || meanHap < 0.54))) {
    mandateLabel = 'plataforma populista de esquerda (Esquerda)';
    electedStyle = 'populist_left';
  } else if (gov.id === 'right_populism' || (platform.tradition > 0.22 && (platform.authority > 0.14 || meanHap < 0.54))) {
    mandateLabel = 'plataforma nacional-populista (Direita)';
    electedStyle = 'populist_right';
  } else if (orientation === 'esquerda') {
    mandateLabel = 'plataforma social-distributiva (Centro-esquerda / Esquerda)';
    electedStyle = 'reformist';
  } else if (orientation === 'direita' && platform.tradition > 0.12) {
    mandateLabel = 'plataforma conservadora de mercado (Direita)';
    electedStyle = 'reformist';
  } else if (orientation === 'direita') {
    mandateLabel = 'plataforma liberal de mercado (Centro-direita / Direita)';
    electedStyle = 'libertarian';
  }

  let electedRuler: ActiveRuler | null = currentRuler;
  if (!isMonarchyRegime(gov.id) && !isStatelessRegime(gov.id)) {
    if (winner.incumbent && currentRuler && currentRuler.personId === winner.person.id) {
      electedRuler = { ...currentRuler, style: electedStyle, styleLabelPt: RULER_STYLE_LABELS[electedStyle] };
    } else {
      electedRuler = buildActiveRulerFromPerson(year, winner.person, gov, econ, electedStyle);
    }
  }

  const incumbentLost = candidates.some((c) => c.incumbent) && !winner.incumbent;
  const share = Math.round((tallies[winnerIdx]! / totalWeight) * 100);
  const rivals = candidates
    .filter((_, i) => i !== winnerIdx)
    .map((c) => c.person.name)
    .join(' e ');
  const coalitionSuffix =
    isMonarchyRegime(gov.id) ? ' (parlamento)' : '';
  const outcomePt = winner.incumbent
    ? 'reeleição'
    : incumbentLost
      ? 'derrota do governo'
      : 'nova liderança';

  return {
    happened: true,
    electedRuler,
    orientation,
    incumbentLost,
    event: {
      year,
      type: 'election',
      personId: winner.person.id,
      descriptionPt: `Eleições gerais (Ano ${year}): coalizão liderada por ${winner.person.name}${coalitionSuffix} venceu com ${mandateLabel}, ${share}% dos votos${rivals ? ` contra ${rivals}` : ''} (${outcomePt}).`,
      metadata: {
        leaderId: winner.person.id,
        mandate: mandateLabel,
        orientation,
        voteShare: share,
        candidates: candidates.length,
        incumbentLost,
      },
    },
  };
}

const REGIME_SUCCESSORS: Record<
  GovernmentPresetId,
  Array<{ next: GovernmentPresetId; transitionType: string }>
> = {
  liberal_democracy: [
    { next: 'social_democracy', transitionType: 'reforma pacífica' },
    { next: 'left_populism', transitionType: 'onda populista' },
    { next: 'right_populism', transitionType: 'onda nacional-populista' },
    { next: 'military_dictatorship', transitionType: 'golpe militar' },
  ],
  social_democracy: [
    { next: 'liberal_democracy', transitionType: 'alternância eleitoral' },
    { next: 'left_populism', transitionType: 'guinada populista' },
    { next: 'eco_democracy', transitionType: 'pacto ecológico' },
    { next: 'central_planning', transitionType: 'guinada estatizante' },
  ],
  autocracy: [
    { next: 'liberal_democracy', transitionType: 'revolução democrática' },
    { next: 'military_dictatorship', transitionType: 'junta militar' },
    { next: 'theocracy', transitionType: 'revolução religiosa' },
  ],
  theocracy: [
    { next: 'constitutional_monarchy', transitionType: 'pacto tradicionalista' },
    { next: 'liberal_democracy', transitionType: 'revolução secular' },
    { next: 'military_dictatorship', transitionType: 'golpe militar' },
  ],
  central_planning: [
    { next: 'social_democracy', transitionType: 'reforma pacífica' },
    { next: 'totalitarian_dictatorship', transitionType: 'endurecimento do partido' },
    { next: 'liberal_democracy', transitionType: 'revolução política' },
  ],
  technocracy: [
    { next: 'liberal_democracy', transitionType: 'abertura política' },
    { next: 'autocracy', transitionType: 'endurecimento autoritário' },
    { next: 'eco_democracy', transitionType: 'reforma sustentável' },
  ],
  communitarianism: [
    { next: 'utopian_communism', transitionType: 'transição horizontal plena' },
    { next: 'social_democracy', transitionType: 'institucionalização' },
    { next: 'anarchy', transitionType: 'dissolução estatal' },
  ],
  anarchy: [
    { next: 'communitarianism', transitionType: 'pacto comunitário' },
    { next: 'military_dictatorship', transitionType: 'tomada por facção armada' },
    { next: 'minarchy', transitionType: 'pacto de Estado mínimo' },
  ],
  utopian_communism: [
    { next: 'communitarianism', transitionType: 'institucionalização assembleária' },
    { next: 'central_planning', transitionType: 'recentralização burocrática' },
    { next: 'social_democracy', transitionType: 'pacto social-democrata' },
  ],
  left_populism: [
    { next: 'social_democracy', transitionType: 'reforma institucional' },
    { next: 'totalitarian_dictatorship', transitionType: 'fechamento do regime' },
    { next: 'right_populism', transitionType: 'guinada reativa à direita' },
  ],
  right_populism: [
    { next: 'liberal_democracy', transitionType: 'alternância constitucional' },
    { next: 'military_dictatorship', transitionType: 'golpe autoritário' },
    { next: 'left_populism', transitionType: 'guinada reativa à esquerda' },
  ],
  military_dictatorship: [
    { next: 'liberal_democracy', transitionType: 'transição democrática' },
    { next: 'constitutional_monarchy', transitionType: 'restauração parlamentar' },
    { next: 'oligarchy', transitionType: 'pacto plutocrático' },
  ],
  totalitarian_dictatorship: [
    { next: 'central_planning', transitionType: 'distensão partidária' },
    { next: 'liberal_democracy', transitionType: 'revolução cívica' },
    { next: 'anarchy', transitionType: 'colapso estatal' },
  ],
  absolute_monarchy: [
    { next: 'constitutional_monarchy', transitionType: 'carta constitucional' },
    { next: 'liberal_democracy', transitionType: 'revolução republicana' },
    { next: 'military_dictatorship', transitionType: 'golpe palaciano' },
  ],
  constitutional_monarchy: [
    { next: 'liberal_democracy', transitionType: 'proclamação da república' },
    { next: 'social_democracy', transitionType: 'reforma social' },
    { next: 'absolute_monarchy', transitionType: 'restauração absolutista' },
  ],
  minarchy: [
    { next: 'liberal_democracy', transitionType: 'expansão regulatória' },
    { next: 'oligarchy', transitionType: 'captura plutocrática' },
    { next: 'anarchy', transitionType: 'dissolução completa' },
  ],
  oligarchy: [
    { next: 'left_populism', transitionType: 'revolta popular redistributiva' },
    { next: 'liberal_democracy', transitionType: 'reforma antimonopólio' },
    { next: 'military_dictatorship', transitionType: 'intervenção armada' },
  ],
  eco_democracy: [
    { next: 'social_democracy', transitionType: 'reforma econômica' },
    { next: 'communitarianism', transitionType: 'descentralização ecológica' },
    { next: 'technocracy', transitionType: 'governo técnico de crise' },
  ],
};

const VIOLENT_TRANSITION_MARKERS = ['golpe', 'revolu', 'junta', 'intervenção armada', 'tomada', 'colapso', 'fechamento', 'endurecimento', 'revolta'];

/** M-21: coups, revolutions and armed takeovers are violent; reforms and pacts are not. */
export function isViolentTransition(transitionType: string): boolean {
  const t = transitionType.toLowerCase();
  return VIOLENT_TRANSITION_MARKERS.some((m) => t.includes(m));
}

/**
 * M-21: values a regime embodies, derived from its parameters (no regime id).
 */
export function regimeValueProfile(gov: GovernmentModule): { authority: number; collectivism: number; tradition: number } {
  return {
    authority: clamp((gov.repression - gov.civilLiberty) * 1.1, -1, 1),
    collectivism: clamp((gov.redistribution - 0.35) * 2, -1, 1),
    tradition: clamp((gov.religiousInfluence - 0.3) * 2, -1, 1),
  };
}

/**
 * M-21: affinity (0..1) between what the population demands and what a candidate regime embodies.
 * Inequality raises the demand for redistribution; religiosity raises the demand for tradition.
 */
export function computeSuccessorAffinity(
  candidate: GovernmentModule,
  meanValues: ValuesAxes,
  meanReligiosity: number,
  incomeGini: number
): number {
  const demand = {
    authority: clamp(meanValues.authority, -1, 1),
    collectivism: clamp(meanValues.collectivism + Math.max(0, incomeGini - 0.45) * 2, -1, 1),
    tradition: clamp(meanValues.tradition + (meanReligiosity - 0.5) * 0.6, -1, 1),
  };
  const prof = regimeValueProfile(candidate);
  const dist =
    Math.abs(demand.authority - prof.authority) * 0.4 +
    Math.abs(demand.collectivism - prof.collectivism) * 0.35 +
    Math.abs(demand.tradition - prof.tradition) * 0.25;
  return clamp(1 - dist / 2, 0, 1);
}

/** M-21: share of the previous fiscal policy that survives a regime change. */
const POLICY_CARRYOVER_KEYS = [
  'taxRate',
  'redistribution',
  'healthSpending',
  'educationSpending',
  'securitySpending',
  'infraSpending',
] as const;

export function inheritPolicies(next: GovernmentModule, previous: GovernmentModule, share: number): GovernmentModule {
  const out = cloneGovernment(next);
  for (const key of POLICY_CARRYOVER_KEYS) {
    out[key] = Number((next[key] * (1 - share) + previous[key] * share).toFixed(3));
  }
  return out;
}

export interface RegimeHazardContext {
  /** Years since the current regime took power (initial regimes count as consolidated). */
  regimeAgeYears?: number;
  /** An economic crisis event is active this year. */
  economicCrisis?: boolean;
  /** A collective challenge ended badly this year. */
  challengeLost?: boolean;
  /** City security index (0..1), used by M-03 state formation. */
  security?: number;
  /** M-21: the ruler died this year without a recognised heir. */
  successionCrisis?: boolean;
}

/**
 * M-03: annual probability that a stateless society forms a state.
 * p = 0,01 + 0,10 · max(0, authority) + 0,15 · max(0, 0,5 − security).
 */
export function computeStateFormationProbability(meanAuthority: number, security: number): number {
  const cfg = SIMULATION_CONFIG.politics;
  return clamp(
    cfg.stateFormationBase +
      cfg.stateFormationAuthority * Math.max(0, meanAuthority) +
      cfg.stateFormationInsecurity * Math.max(0, 0.5 - clamp(security, 0, 1)),
    0,
    1
  );
}

export interface RegimeHazardInput {
  legitimacy: number;
  meanHunger: number;
  incomeGini: number;
  gov: GovernmentModule;
  regimeAgeYears: number;
  economicCrisis: boolean;
  challengeLost: boolean;
  successionCrisis?: boolean;
}

/**
 * M-01: annual probability of regime rupture.
 * h = h0 · exp(k · (L_ref − L)) · (1 + shock) · youth · (1 − 0.6 · repression · capacity).
 * Shocks come from famine, inequality, economic crisis and lost challenges. New regimes are fragile
 * during their first years. Repression lowers the risk but never removes it.
 */
export function computeRegimeHazard(input: RegimeHazardInput): {
  probability: number;
  shock: number;
  causesPt: string[];
} {
  const cfg = SIMULATION_CONFIG.politics;
  const { legitimacy, meanHunger, incomeGini, gov } = input;
  const famine = clamp((meanHunger - 0.05) / 0.25, 0, 1);
  const inequality = clamp((incomeGini - 0.45) / 0.2, 0, 1);
  const shock =
    cfg.hazardFamineShock * famine +
    cfg.hazardInequalityShock * inequality +
    (input.economicCrisis ? cfg.hazardEconomicCrisisShock : 0) +
    (input.challengeLost ? cfg.hazardChallengeShock : 0) +
    (input.successionCrisis ? cfg.hazardSuccessionShock : 0);
  const youth = 1 + cfg.hazardYouthBoost * Math.exp(-Math.max(0, input.regimeAgeYears) / cfg.hazardYouthDecayYears);
  const repressionShield = 1 - cfg.hazardRepressionShield * clamp(gov.repression, 0, 1) * clamp(gov.stateCapacity, 0, 1);
  const raw =
    cfg.hazardBase *
    Math.exp(cfg.hazardLegitimacySlope * (cfg.referenceLegitimacy - legitimacy)) *
    (1 + shock) *
    youth *
    repressionShield;
  const probability = clamp(raw, 0, cfg.hazardMax);

  const causesPt: string[] = [`legitimidade ${(legitimacy * 100).toFixed(0)}%`];
  if (famine > 0.15) causesPt.push(`fome em ${(meanHunger * 100).toFixed(0)}% da população`);
  if (inequality > 0.15) causesPt.push(`desigualdade alta (Gini ${incomeGini.toFixed(2)})`);
  if (input.economicCrisis) causesPt.push('crise econômica');
  if (input.challengeLost) causesPt.push('desafio coletivo fracassado');
  if (input.successionCrisis) causesPt.push('sucessão contestada');
  if (youth > 1.5) causesPt.push('regime recém-instalado');
  if (causesPt.length === 1 && legitimacy >= cfg.referenceLegitimacy) causesPt.push('choque político imprevisto');
  return { probability, shock, causesPt };
}

export interface RegimeTransitionResult {
  changed: boolean;
  newLowLegitimacyYears: number;
  /** M-01: annual rupture probability evaluated this year. */
  hazard?: number;
  /** M-21: coup, revolution or armed takeover. */
  violent?: boolean;
  /** M-21: years of internal conflict after a violent transition (production x0,85). */
  conflictYears?: number;
  newGovernment: GovernmentModule;
  newEconomy: EconomicSystemModule;
  newReligiousPolicy: ReligiousPolicyModule;
  newRuler?: ActiveRuler | null;
  event?: SimulationEvent;
}

/**
 * Aligns the economic system when a political rupture installs a successor regime with an incompatible economic model.
 */
export function alignEconomyForGovernment(
  newGovId: GovernmentPresetId,
  currentEcon: EconomicSystemModule
): EconomicSystemModule {
  if (newGovId === 'central_planning' || newGovId === 'totalitarian_dictatorship') {
    return cloneEconomy(ECONOMY_PRESETS.central_planning);
  }
  if (newGovId === 'utopian_communism') {
    return cloneEconomy(ECONOMY_PRESETS.utopian_common);
  }
  if (newGovId === 'eco_democracy') {
    return cloneEconomy(ECONOMY_PRESETS.green_economy);
  }
  if (newGovId === 'oligarchy') {
    return cloneEconomy(ECONOMY_PRESETS.crony_extractivism);
  }
  if (
    newGovId === 'anarchy' &&
    (currentEcon.id === 'central_planning' ||
      currentEcon.id === 'utopian_common' ||
      currentEcon.id === 'crony_extractivism' ||
      currentEcon.id === 'state_capitalism')
  ) {
    return cloneEconomy(ECONOMY_PRESETS.gift_economy);
  }
  if (
    (newGovId === 'left_populism' || newGovId === 'social_democracy') &&
    (currentEcon.id === 'free_market' || currentEcon.id === 'crony_extractivism')
  ) {
    return cloneEconomy(ECONOMY_PRESETS.mixed_economy);
  }
  if (
    (newGovId === 'right_populism' || newGovId === 'minarchy') &&
    (currentEcon.id === 'central_planning' ||
      currentEcon.id === 'utopian_common' ||
      currentEcon.id === 'gift_economy')
  ) {
    return cloneEconomy(ECONOMY_PRESETS.free_market);
  }
  if (
    newGovId === 'technocracy' &&
    (currentEcon.id === 'central_planning' ||
      currentEcon.id === 'utopian_common' ||
      currentEcon.id === 'gift_economy' ||
      currentEcon.id === 'crony_extractivism')
  ) {
    return cloneEconomy(ECONOMY_PRESETS.state_capitalism);
  }
  if (
    newGovId === 'communitarianism' &&
    (currentEcon.id === 'free_market' || currentEcon.id === 'crony_extractivism')
  ) {
    return cloneEconomy(ECONOMY_PRESETS.cooperativism);
  }
  if (
    (newGovId === 'military_dictatorship' || newGovId === 'autocracy') &&
    (currentEcon.id === 'utopian_common' || currentEcon.id === 'gift_economy')
  ) {
    return cloneEconomy(ECONOMY_PRESETS.state_capitalism);
  }
  if (
    (newGovId === 'liberal_democracy' || newGovId === 'constitutional_monarchy') &&
    (currentEcon.id === 'central_planning' ||
      currentEcon.id === 'utopian_common' ||
      currentEcon.id === 'crony_extractivism')
  ) {
    return cloneEconomy(ECONOMY_PRESETS.mixed_economy);
  }
  return currentEcon;
}

/**
 * Evaluates political stability; selects successor regime weighted by population values and cites emergent leader.
 */
export function evaluatePoliticalStability(
  year: number,
  legitimacy: number,
  lowLegitimacyYears: number,
  currentGov: GovernmentModule,
  currentEcon: EconomicSystemModule,
  currentRelPolicy: ReligiousPolicyModule,
  livingPersons: Person[],
  incomeGini: number,
  leaders: OpinionLeaderSummary[],
  prng: SeededPRNG,
  context: RegimeHazardContext = {}
): RegimeTransitionResult {
  const cfg = SIMULATION_CONFIG.politics;
  const pop = Math.max(1, livingPersons.length);
  const meanValues: ValuesAxes = {
    authority: livingPersons.reduce((s, p) => s + p.values.authority, 0) / pop,
    tradition: livingPersons.reduce((s, p) => s + p.values.tradition, 0) / pop,
    collectivism: livingPersons.reduce((s, p) => s + p.values.collectivism, 0) / pop,
    nationalism: livingPersons.reduce((s, p) => s + p.values.nationalism, 0) / pop,
    pragmatism: livingPersons.reduce((s, p) => s + p.values.pragmatism, 0) / pop,
  };
  const meanReligiosity = livingPersons.reduce((s, p) => s + p.religiosity, 0) / pop;

  const meanHunger = livingPersons.reduce((s, p) => s + p.hunger, 0) / pop;

  // M-01: continuous annual hazard instead of a fixed legitimacy threshold.
  const hazard = computeRegimeHazard({
    legitimacy,
    meanHunger,
    incomeGini,
    gov: currentGov,
    regimeAgeYears: context.regimeAgeYears ?? 1000,
    economicCrisis: context.economicCrisis ?? false,
    challengeLost: context.challengeLost ?? false,
    successionCrisis: context.successionCrisis ?? false,
  });
  const nextLowYears =
    legitimacy < cfg.referenceLegitimacy ? lowLegitimacyYears + 1 : Math.max(0, lowLegitimacyYears - 1);

  // M-03: a stateless society forms a state through its own annual risk, driven by the
  // population's demand for order and by insecurity.
  // Utopian communism is a stateless commune with high legitimacy: it follows the regular hazard.
  const stateless = currentGov.id === 'anarchy';
  const stateFormation = stateless
    ? computeStateFormationProbability(meanValues.authority, context.security ?? 0.5)
    : 0;
  const ruptureProbability = stateless ? stateFormation : hazard.probability;
  if (!prng.chance(ruptureProbability)) {
    return {
      changed: false,
      newLowLegitimacyYears: nextLowYears,
      newGovernment: currentGov,
      newEconomy: currentEcon,
      newReligiousPolicy: currentRelPolicy,
      hazard: ruptureProbability,
    };
  }
  const causesPt = stateless
    ? [
        `autoridade média ${meanValues.authority.toFixed(2).replace('.', ',')}`,
        `segurança ${((context.security ?? 0.5) * 100).toFixed(0)}%`,
      ]
    : hazard.causesPt;

  const severeCollapse =
    legitimacy < 0.14 && (currentGov.corruption >= 0.65 || currentGov.stateCapacity <= 0.35 || meanHunger > 0.18);
  const totalCollapse = severeCollapse || (legitimacy < cfg.referenceLegitimacy && meanHunger >= 0.22);
  // M-21: the deeper the famine under a failing state, the likelier the state dissolves.
  const anarchyBoost =
    severeCollapse || (legitimacy < 0.3 && meanHunger >= 0.25) ? cfg.collapseAnarchyWeight : 1;
  // M-21: anarchy is a universal candidate in a total collapse.
  const candidates = [...REGIME_SUCCESSORS[currentGov.id]];
  if (totalCollapse && currentGov.id !== 'anarchy' && !candidates.some((c) => c.next === 'anarchy')) {
    candidates.push({ next: 'anarchy', transitionType: 'colapso do Estado' });
  }
  // M-21: successor weight exp(β · affinity) with the population's values.
  const beta = cfg.successorAffinityBeta;
  const weights = candidates.map((c) => {
    const affinity = computeSuccessorAffinity(GOVERNMENT_PRESETS[c.next], meanValues, meanReligiosity, incomeGini);
    const collapseBoost = totalCollapse && c.next === 'anarchy' ? anarchyBoost : 1;
    return Math.exp(beta * affinity) * collapseBoost;
  });
  const totalW = weights.reduce((s, w) => s + w, 0);
  let r = prng.range(0, totalW);
  let chosen = candidates[candidates.length - 1]!;
  for (let i = 0; i < candidates.length; i++) {
    r -= weights[i]!;
    if (r <= 0) {
      chosen = candidates[i]!;
      break;
    }
  }

  // M-21: the new regime keeps part of the previous fiscal policy.
  const newGov = inheritPolicies(GOVERNMENT_PRESETS[chosen.next], currentGov, cfg.policyCarryoverShare);
  const violent = isViolentTransition(chosen.transitionType);
  const conflictYears = violent ? prng.int(1, 3) : 0;

  const newEcon = alignEconomyForGovernment(newGov.id, currentEcon);

  const newRel = alignReligionForGovernment(newGov, currentRelPolicy, livingPersons);

  const newRuler = initializeActiveRuler(year, livingPersons, leaders, newGov, newEcon);
  const leaderSuffix = leaders[0] ? ` sob liderança de ${leaders[0].name}` : '';
  const event: SimulationEvent = {
    year,
    type: 'regime_change',
    personId: leaders[0]?.personId ?? newRuler?.personId,
    descriptionPt: stateless
      ? `Formação de Estado (${causesPt.join(', ')}): ${chosen.transitionType}${leaderSuffix} substituiu ${currentGov.namePt} por ${newGov.namePt}.`
      : `Crise política (${causesPt.join(', ')}): ${chosen.transitionType}${leaderSuffix} substituiu ${currentGov.namePt} por ${newGov.namePt}.`,
    metadata: {
      from: currentGov.id,
      to: newGov.id,
      transitionType: chosen.transitionType,
      violent,
      conflictYears,
      hazard: Number(ruptureProbability.toFixed(4)),
      causes: causesPt.join('; '),
    },
  };

  return {
    changed: true,
    newLowLegitimacyYears: 0,
    hazard: ruptureProbability,
    violent,
    conflictYears,
    newGovernment: newGov,
    newEconomy: newEcon,
    newReligiousPolicy: newRel,
    newRuler,
    event,
  };
}

/**
 * M-19: religious policy that a new regime brings, by the regime's parameters.
 * - High religious influence (>= 0.8) installs a confessional state of the dominant faith, unless
 *   one is already in place (state atheism is not a faith: 'sem religião' does not count).
 * - A stateless order dissolves any official religion.
 * - A free regime (civil liberty >= 0.75) ends persecution and state atheism.
 */
export function alignReligionForGovernment(
  newGov: GovernmentModule,
  currentRel: ReligiousPolicyModule,
  livingPersons: Person[]
): ReligiousPolicyModule {
  const hasFaithOfficial =
    currentRel.officialReligion !== null && currentRel.officialReligion !== 'sem religião';
  if (newGov.religiousInfluence >= 0.8 && !hasFaithOfficial) {
    const counts = new Map<Religion, number>();
    for (const p of livingPersons) {
      if (p.religion !== 'sem religião') counts.set(p.religion, (counts.get(p.religion) ?? 0) + 1);
    }
    let dominant: Religion = 'cristianismo';
    let best = -1;
    for (const [rel, c] of counts.entries()) {
      if (c > best) {
        best = c;
        dominant = rel;
      }
    }
    const confessional = Object.values(RELIGIOUS_POLICY_PRESETS).find(
      (r) => r.officialReligion === dominant && r.tolerance < 0.4
    );
    return cloneReligiousPolicy(confessional ?? RELIGIOUS_POLICY_PRESETS.theocratic_christian);
  }
  if (newGov.stateless) {
    if (currentRel.officialReligion !== null || currentRel.laicity < 0.8) {
      return cloneReligiousPolicy(RELIGIOUS_POLICY_PRESETS.secular);
    }
    return currentRel;
  }
  if (newGov.civilLiberty >= 0.75 && (currentRel.tolerance < 0.4 || currentRel.stateAtheism)) {
    return cloneReligiousPolicy(RELIGIOUS_POLICY_PRESETS.secular);
  }
  return currentRel;
}

export { isMonarchyRegime };
