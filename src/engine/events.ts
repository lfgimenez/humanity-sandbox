import { SIMULATION_CONFIG } from './config';
import { computeHumanCapitalTechFactor, computeTechFrontierDamping } from './economy';
import { getCityEnvironment } from './environments';
import type { SeededPRNG } from './prng';
import type {
  ActiveGlobalEvent,
  CityState,
  EventProbabilities,
  GlobalEventType,
  GovernmentModule,
  Person,
  ReligiousPolicyModule,
  ResidentialDistrictId,
  ScheduledEvent,
  SimulationEvent,
} from './types';

const RESIDENTIAL_DISTRICTS: readonly ResidentialDistrictId[] = [
  'center',
  'industrial',
  'popular',
  'upscale',
  'agricultural',
];

const EVENT_NAMES_PT: Record<GlobalEventType, string> = {
  drought: 'Seca / Safra ruim',
  pandemic: 'Pandemia',
  economic_crisis: 'Crise econômica',
  tech_boom: 'Boom tecnológico',
  medical_advance: 'Avanço médico',
  natural_disaster: 'Desastre natural',
  internal_conflict: 'Conflito interno',
};

export interface EventAggregatedEffects {
  foodMultiplier: number;
  mortalityMultiplier: number;
  productionMultiplier: number;
  unemploymentShock: number;
  stressAdd: number;
  /** M-20: annual chance of direct death from an impact (sheltered people face 30% of it). */
  directDeathRisk?: number;
}

function triggerSingleEvent(
  year: number,
  type: GlobalEventType,
  city: CityState,
  persons: Person[],
  activeEvents: ActiveGlobalEvent[],
  logs: SimulationEvent[],
  prng: SeededPRNG,
  forcedDistrict?: ResidentialDistrictId
): void {
  const cfg = SIMULATION_CONFIG.events;

  switch (type) {
    case 'drought': {
      const duration = prng.int(1, 2);
      activeEvents.push({
        type,
        namePt: EVENT_NAMES_PT[type],
        startYear: year,
        remainingYears: duration,
        foodMultiplier: cfg.droughtFoodMultiplier,
      });
      logs.push({
        year,
        type: 'global_event',
        descriptionPt: `${EVENT_NAMES_PT[type]} atingiu a cidade (−30% de alimentos por ${duration} ano${duration > 1 ? 's' : ''}).`,
        metadata: { eventType: type, duration },
      });
      break;
    }

    case 'pandemic': {
      const duration = prng.int(1, 2);
      const mult = prng.range(cfg.pandemicMortalityRange.min, cfg.pandemicMortalityRange.max);
      activeEvents.push({
        type,
        namePt: EVENT_NAMES_PT[type],
        startYear: year,
        remainingYears: duration,
        mortalityMultiplier: mult,
      });
      logs.push({
        year,
        type: 'global_event',
        descriptionPt: `${EVENT_NAMES_PT[type]} eclodiu (mortalidade ×${mult.toFixed(2).replace('.', ',')} por ${duration} ano${duration > 1 ? 's' : ''}).`,
        metadata: { eventType: type, duration, mortalityMultiplier: Number(mult.toFixed(2)) },
      });
      break;
    }

    case 'economic_crisis': {
      const drop = prng.range(cfg.economicCrisisProdDropRange.min, cfg.economicCrisisProdDropRange.max);
      activeEvents.push({
        type,
        namePt: EVENT_NAMES_PT[type],
        startYear: year,
        remainingYears: 1,
        productionMultiplier: 1 - drop,
        unemploymentShock: 0.12,
      });
      logs.push({
        year,
        type: 'global_event',
        descriptionPt: `${EVENT_NAMES_PT[type]} reduziu a produção em ${(drop * 100).toFixed(0)}% e elevou o desemprego.`,
        metadata: { eventType: type, productionDrop: Number(drop.toFixed(2)) },
      });
      break;
    }

    case 'tech_boom': {
      const living = persons.filter((p) => p.alive);
      const livingCount = living.length;
      const popMassFactor = Math.max(0.05, Math.min(1, livingCount / 60));
      const avgEdu =
        livingCount > 0 ? living.reduce((s, p) => s + p.education, 0) / livingCount : 0;
      const humanCapitalFactor = computeHumanCapitalTechFactor(avgEdu);
      const effectiveGain =
        cfg.techBoomGain *
        computeTechFrontierDamping(city.technology) *
        popMassFactor *
        humanCapitalFactor;
      city.technology = Number((city.technology * (1 + effectiveGain)).toFixed(4));
      logs.push({
        year,
        type: 'global_event',
        descriptionPt: `${EVENT_NAMES_PT[type]} elevou o índice tecnológico em +${(effectiveGain * 100).toFixed(1).replace('.', ',')}% (agora ${city.technology.toFixed(2).replace('.', ',')}).`,
        metadata: { eventType: type, technology: city.technology },
      });
      break;
    }

    case 'medical_advance': {
      city.medicalMortalityMultiplier = Math.max(
        0.3,
        city.medicalMortalityMultiplier * (1 - cfg.medicalAdvanceMortalityReduction)
      );
      logs.push({
        year,
        type: 'global_event',
        descriptionPt: `${EVENT_NAMES_PT[type]} reduziu em 5% a mortalidade sensível à medicina (ponderada por idade e acesso).`,
        metadata: {
          eventType: type,
          medicalMortalityMultiplier: Number(city.medicalMortalityMultiplier.toFixed(3)),
        },
      });
      break;
    }

    case 'natural_disaster': {
      const targetDistrict = forcedDistrict ?? prng.pick(RESIDENTIAL_DISTRICTS);
      const d = city.districts[targetDistrict];
      const housingLoss = Math.max(1, Math.floor(d.housingCapacity * cfg.naturalDisasterHousingLossRatio));
      d.housingCapacity = Math.max(2, d.housingCapacity - housingLoss);
      city.capital = Math.max(0, city.capital * (1 - cfg.naturalDisasterCapitalLoss));
      logs.push({
        year,
        type: 'global_event',
        district: targetDistrict,
        descriptionPt: `${EVENT_NAMES_PT[type]} atingiu ${d.namePt}: perda de ${housingLoss} ${housingLoss === 1 ? 'moradia' : 'moradias'} e ${(cfg.naturalDisasterCapitalLoss * 100).toFixed(0)}% do capital.`,
        metadata: { eventType: type, targetDistrict, housingLoss },
      });
      break;
    }

    case 'internal_conflict': {
      activeEvents.push({
        type,
        namePt: EVENT_NAMES_PT[type],
        startYear: year,
        remainingYears: 1,
        mortalityMultiplier: cfg.internalConflictMortalityMultiplier,
        productionMultiplier: 0.85,
      });
      for (const p of persons) {
        if (!p.alive) continue;
        p.stress = Math.min(100, p.stress + cfg.internalConflictStressAdd);
      }
      logs.push({
        year,
        type: 'global_event',
        descriptionPt: `${EVENT_NAMES_PT[type]} gerou mortes e elevou o estresse coletivo na cidade.`,
        metadata: { eventType: type },
      });
      break;
    }
  }
}

export function computeMedicalAdvanceProbability(
  baseProb: number,
  city: CityState,
  persons: Person[],
  gov: GovernmentModule
): number {
  if (baseProb <= 0 || city.healthBeds <= 0 || gov.healthSpending <= 0) return 0;
  const living = persons.filter((p) => p.alive);
  const livingCount = living.length;
  if (livingCount < 25) return 0;

  const avgEdu = living.reduce((s, p) => s + p.education, 0) / livingCount;
  if (avgEdu <= 0) return 0;

  const popCriticalMass = Math.max(0.05, Math.min(1, livingCount / 60));
  const hospitalCoverage = Math.min(1.2, city.healthBeds / Math.max(1, livingCount * 0.14));
  const techFactor = Math.max(0, Math.min(2.2, city.technology));
  const eduFactor = Math.max(0, Math.min(1.4, avgEdu / 2.2));
  const healthSpendingFactor = Math.max(0, Math.min(1.6, gov.healthSpending / 0.5));
  return (
    baseProb *
    popCriticalMass *
    hospitalCoverage *
    techFactor *
    eduFactor *
    healthSpendingFactor
  );
}

/**
 * Step 1 of Annual Cycle: expires finished multi-year events, runs scheduled manual events,
 * and rolls stochastic global events (with environmental feedback increasing drought risk).
 */
export function processGlobalEvents(
  year: number,
  probabilities: EventProbabilities,
  scheduledEvents: ScheduledEvent[],
  activeEvents: ActiveGlobalEvent[],
  city: CityState,
  persons: Person[],
  gov: GovernmentModule,
  lastLegitimacy: number,
  logs: SimulationEvent[],
  prng: SeededPRNG,
  relPolicy?: ReligiousPolicyModule
): ActiveGlobalEvent[] {
  const stillActive: ActiveGlobalEvent[] = [];
  for (const ev of activeEvents) {
    if (ev.remainingYears > 1) {
      stillActive.push({ ...ev, remainingYears: ev.remainingYears - 1 });
    }
  }

  scheduledEvents.forEach((sched, idx) => {
    if (sched.year === year) {
      triggerSingleEvent(
        year,
        sched.type,
        city,
        persons,
        stillActive,
        logs,
        prng.fork(`evento-agendado:${sched.type}`, year * 64 + (idx % 64)),
        sched.targetDistrict
      );
    }
  });

  if (year >= 1) {
    const envCfg = SIMULATION_CONFIG.environment;
    const envPreset = getCityEnvironment(city.environmentId);
    const envDroughtExtra =
      city.environmentHealth < envCfg.droughtThreshold
        ? ((envCfg.droughtThreshold - city.environmentHealth) / envCfg.droughtThreshold) *
          envCfg.maxDroughtPenalty
        : 0;

    const living = persons.filter((p) => p.alive);
    const livingCount = living.length;
    const popTechCriticalMass = livingCount < 25 ? 0 : Math.max(0.05, Math.min(1, livingCount / 60));
    const avgEdu =
      livingCount > 0 ? living.reduce((s, p) => s + p.education, 0) / livingCount : 0;
    const humanCapitalTechFactor = computeHumanCapitalTechFactor(avgEdu);

    const stochasticTypes: Array<keyof EventProbabilities> = [
      'drought',
      'pandemic',
      'economic_crisis',
      'tech_boom',
      'medical_advance',
      'natural_disaster',
    ];
    for (const evType of stochasticTypes) {
      const envMult = envPreset.eventProbMultipliers[evType] ?? 1;
      let p = (probabilities[evType] ?? 0) * envMult;
      if (evType === 'tech_boom') {
        p *= popTechCriticalMass * humanCapitalTechFactor;
      }
      if (evType === 'medical_advance') {
        p = computeMedicalAdvanceProbability(p, city, persons, gov);
      }
      if (evType === 'drought' && p > 0) {
        p = Math.min(0.4, p + envDroughtExtra);
      }
      // M-22: one substream per exogenous event type, always one uniform draw per year, so the
      // same seed yields the same droughts, pandemics and crises regardless of the regime.
      const typeStream = prng.fork(`evento:${evType}`, year);
      const roll = typeStream.next();
      if (p > 0 && roll < p) {
        triggerSingleEvent(year, evType, city, persons, stillActive, logs, typeStream);
      }
    }

    if (lastLegitimacy < 0.4 && gov.repression >= 0.4) {
      const conflictProb = Math.min(0.28, (0.4 - lastLegitimacy) * 0.4 + gov.repression * 0.12);
      const conflictStream = prng.fork('evento:internal_conflict', year);
      if (conflictStream.chance(conflictProb)) {
        triggerSingleEvent(year, 'internal_conflict', city, persons, stillActive, logs, conflictStream);
      }
    }

    // M-19: persecuted religious minorities raise the risk of internal conflict.
    const persecution = religiousPersecutionPressure(persons, relPolicy);
    if (persecution > 0 && !stillActive.some((e) => e.type === 'internal_conflict')) {
      const sectarianStream = prng.fork('evento:conflito_religioso', year);
      if (sectarianStream.chance(persecution)) {
        triggerSingleEvent(year, 'internal_conflict', city, persons, stillActive, logs, sectarianStream);
      }
    }
  }

  return stillActive;
}

/** M-19: annual chance of sectarian conflict from a persecuted minority (0 when tolerant). */
export function religiousPersecutionPressure(persons: Person[], relPolicy?: ReligiousPolicyModule): number {
  if (!relPolicy || !relPolicy.officialReligion || relPolicy.tolerance >= 0.4) return 0;
  let living = 0;
  let minority = 0;
  for (const p of persons) {
    if (!p.alive) continue;
    living += 1;
    if (p.religion !== relPolicy.officialReligion || (p.privateReligion && p.privateReligion !== p.religion)) {
      minority += 1;
    }
  }
  if (living === 0) return 0;
  return Math.min(0.15, (minority / living) * (0.4 - relPolicy.tolerance) * 0.5);
}

export function aggregateEventEffects(activeEvents: ActiveGlobalEvent[]): EventAggregatedEffects {
  let foodMultiplier = 1;
  let mortalityMultiplier = 1;
  let productionMultiplier = 1;
  let unemploymentShock = 0;
  let stressAdd = 0;

  for (const ev of activeEvents) {
    if (ev.foodMultiplier !== undefined) foodMultiplier *= ev.foodMultiplier;
    if (ev.mortalityMultiplier !== undefined) mortalityMultiplier *= ev.mortalityMultiplier;
    if (ev.productionMultiplier !== undefined) productionMultiplier *= ev.productionMultiplier;
    if (ev.unemploymentShock !== undefined) unemploymentShock += ev.unemploymentShock;
    if (ev.type === 'internal_conflict') stressAdd += 10;
    if (ev.type === 'pandemic') stressAdd += 6;
    if (ev.type === 'economic_crisis') stressAdd += 5;
  }

  return {
    foodMultiplier: Math.max(0.25, foodMultiplier),
    mortalityMultiplier: Math.max(0.5, Math.min(5, mortalityMultiplier)),
    productionMultiplier: Math.max(0.4, productionMultiplier),
    unemploymentShock: Math.min(0.5, unemploymentShock),
    stressAdd,
  };
}
