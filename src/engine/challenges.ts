import type {
  ActiveChallengeState,
  CitizenStance,
  CityState,
  GovernmentModule,
  Person,
  ScheduledChallenge,
  SimulationEvent,
  SocietyChallengeType,
} from './types';

export function getChallengePrivatePrepLabels(type: SocietyChallengeType): {
  stanceLabelPt: string;
  countLabelPt: string;
  countTitlePt: string;
} {
  switch (type) {
    case 'meteor_impact':
    case 'solar_winter':
      return {
        stanceLabelPt: 'Abrigo privado',
        countLabelPt: 'abrigos privados',
        countTitlePt: 'Abrigos privados',
      };
    case 'tech_blackout':
      return {
        stanceLabelPt: 'Reservas / geradores',
        countLabelPt: 'reservas / redes privadas',
        countTitlePt: 'Reservas / redes privadas',
      };
    case 'money_rain':
      return {
        stanceLabelPt: 'Reservas privadas',
        countLabelPt: 'reservas / poupança privada',
        countTitlePt: 'Reservas / poupança privada',
      };
    case 'city_wall':
      return {
        stanceLabelPt: 'Rotas / redes privadas',
        countLabelPt: 'redes / rotas privadas',
        countTitlePt: 'Redes / rotas privadas',
      };
    case 'longevity_boom':
      return {
        stanceLabelPt: 'Cuidados privados',
        countLabelPt: 'reservas / cuidados privados',
        countTitlePt: 'Reservas / cuidados privados',
      };
  }
}

export interface ChallengeCatalogEntry {
  type: SocietyChallengeType;
  namePt: string;
  shortPt: string;
  descriptionPt: string;
  projectNamePt: string;
  defaultAnnounceOffset: number;
  defaultTargetYear: number;
  defaultDuration: number;
  supportsWarning: boolean;
  supportsDuration: boolean;
}

export const CHALLENGE_CATALOG: Record<SocietyChallengeType, ChallengeCatalogEntry> = {
  meteor_impact: {
    type: 'meteor_impact',
    namePt: 'Impacto de Meteoro',
    shortPt: 'Meteoro',
    descriptionPt:
      'Um asteroide entra em rota de colisão. Durante o alerta prévio, cidadãos e governo decidem entre construir a Defesa Orbital, estocar abrigos privados, buscar fé ou protestar.',
    projectNamePt: 'Defesa Orbital & Abrigos',
    defaultAnnounceOffset: 20,
    defaultTargetYear: 70,
    defaultDuration: 1,
    supportsWarning: true,
    supportsDuration: false,
  },
  tech_blackout: {
    type: 'tech_blackout',
    namePt: 'Apagão Tecnológico (Sem Internet)',
    shortPt: 'Apagão Tech',
    descriptionPt:
      'Corte abrupto das redes digitais e automação por vários anos. Pressiona serviços e produtividade enquanto testa a coesão comunitária e adaptação analógica.',
    projectNamePt: 'Redes Comunitárias Analógicas',
    defaultAnnounceOffset: 3,
    defaultTargetYear: 35,
    defaultDuration: 8,
    supportsWarning: true,
    supportsDuration: true,
  },
  money_rain: {
    type: 'money_rain',
    namePt: 'Chuva de Dinheiro',
    shortPt: 'Chuva de US$',
    descriptionPt:
      'Injeção massiva e igualitária de patrimônio para toda a população adulta. Testa mobilidade social, choque de escassez, consumo e mudança nos eixos de valores.',
    projectNamePt: 'Estabilização & Fundo Cívico',
    defaultAnnounceOffset: 2,
    defaultTargetYear: 40,
    defaultDuration: 5,
    supportsWarning: true,
    supportsDuration: true,
  },
  city_wall: {
    type: 'city_wall',
    namePt: 'Muro Dividindo a Cidade',
    shortPt: 'Muro Urbano',
    descriptionPt:
      'Barreira física e institucional isola Bairro Alto e Centro dos demais distritos. Gera protestos, perda de legitimidade e risco de derrubada se a mobilização atingir 100%.',
    projectNamePt: 'Pacto de Reunificação Urbana',
    defaultAnnounceOffset: 2,
    defaultTargetYear: 30,
    defaultDuration: 12,
    supportsWarning: true,
    supportsDuration: true,
  },
  solar_winter: {
    type: 'solar_winter',
    namePt: 'Inverno Solar / Colapso Climático',
    shortPt: 'Inverno Solar',
    descriptionPt:
      'Escurecimento atmosférico reduz severamente safras e fertilidade do solo, exigindo mobilização produtiva e estufas comunitárias para evitar fome em massa.',
    projectNamePt: 'Estufas & Reserva Agrícola',
    defaultAnnounceOffset: 8,
    defaultTargetYear: 50,
    defaultDuration: 10,
    supportsWarning: true,
    supportsDuration: true,
  },
  longevity_boom: {
    type: 'longevity_boom',
    namePt: 'Avanço Radical da Longevidade',
    shortPt: 'Hiperlongevidade',
    descriptionPt:
      'Terapia genética reduz drasticamente a mortalidade por anos seguidos, testando capacidade habitacional, sucessões geracionais e custo de vida urbano.',
    projectNamePt: 'Expansão Habitacional & Cuidados',
    defaultAnnounceOffset: 3,
    defaultTargetYear: 45,
    defaultDuration: 15,
    supportsWarning: true,
    supportsDuration: true,
  },
};

export const CHALLENGE_ORDER: SocietyChallengeType[] = [
  'meteor_impact',
  'tech_blackout',
  'money_rain',
  'city_wall',
  'solar_winter',
  'longevity_boom',
];

export interface ChallengeAggregatedEffects {
  foodMultiplier: number;
  mortalityMultiplier: number;
  productionMultiplier: number;
  unemploymentShock: number;
  stressAdd: number;
  legitimacyDelta: number;
  mobilityBlocked: boolean;
  /** M-20: annual chance of direct death from an impact. */
  directDeathRisk: number;
}

export function createScheduledChallenge(
  type: SocietyChallengeType,
  overrides: Partial<Omit<ScheduledChallenge, 'type'>> = {}
): ScheduledChallenge {
  const meta = CHALLENGE_CATALOG[type];
  const targetYear = Math.max(1, Math.floor(overrides.targetYear ?? meta.defaultTargetYear));
  const announceYear = Math.max(
    1,
    Math.min(
      targetYear,
      Math.floor(overrides.announceYear ?? Math.max(1, targetYear - meta.defaultAnnounceOffset))
    )
  );
  const durationYears = Math.max(
    1,
    Math.floor(overrides.durationYears ?? meta.defaultDuration)
  );
  const severity = Number(
    Math.max(0.4, Math.min(2.0, overrides.severity ?? 1.0)).toFixed(2)
  );
  return {
    id: overrides.id ?? `${type}-${targetYear}-${announceYear}`,
    type,
    announceYear,
    targetYear,
    durationYears,
    severity,
  };
}

function emptyStances(): Record<CitizenStance, number> {
  return {
    mobilize: 0,
    hoard: 0,
    spiritual: 0,
    protest: 0,
    adapt: 0,
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function describeRegimeStrategy(gov: GovernmentModule, mobilizeShare: number): {
  multiplier: number;
  extraStress: number;
  strategyPt: string;
} {
  switch (gov.crisisStrategy ?? 'mixed_consortium') {
    case 'state_engineering':
      return {
        multiplier: 1.25,
        extraStress: 0,
        strategyPt: 'Engenharia pública e mobilização coordenada do Estado',
      };
    case 'compulsory_mobilization':
      return {
        multiplier: 1.2,
        extraStress: 2.0,
        strategyPt: 'Mobilização compulsória e racionamento estatal de recursos',
      };
    case 'elite_protection':
      return {
        multiplier: 0.8,
        extraStress: 1.2,
        strategyPt: 'Prioridade de proteção à elite e distritos centrais',
      };
    case 'community_assemblies':
      return {
        multiplier: 0.65 + mobilizeShare * 1.15,
        extraStress: 0,
        strategyPt: 'Mutirão voluntário e assembleias comunitárias',
      };
    case 'populist_campaign':
      return {
        multiplier: 0.94,
        extraStress: 1.4,
        strategyPt: 'Campanha popular massiva com forte polarização política',
      };
    default:
      return {
        multiplier: 1.0,
        extraStress: 0.3,
        strategyPt: 'Consórcio misto entre setor público e iniciativa privada',
      };
  }
}

export function evaluateCitizenStance(
  person: Person,
  year: number,
  legitimacy: number,
  meanWealth: number,
  challengeType: SocietyChallengeType
): CitizenStance {
  const age = year - person.birthYear;
  if (age < 14) return 'adapt';

  const v = person.values;
  const wealthRel = clamp(person.wealth / Math.max(5000, meanWealth), 0, 3);

  const mobilizeScore =
    0.9 +
    v.collectivism * 1.15 +
    v.pragmatism * 0.9 +
    person.education * 0.14 +
    (legitimacy - 0.5) * 0.7;

  const hoardScore =
    0.75 -
    v.collectivism * 0.95 +
    wealthRel * 0.45 +
    person.riskPropensity * 0.35 +
    (challengeType === 'money_rain' ? 0.35 : 0);

  const spiritualScore =
    0.45 +
    person.religiosity * 1.4 +
    v.tradition * 0.75 +
    (challengeType === 'meteor_impact' || challengeType === 'solar_winter' ? 0.25 : 0);

  const protestScore =
    0.35 +
    Math.max(0, 0.58 - legitimacy) * 2.2 +
    (person.stress / 100) * 0.8 +
    (challengeType === 'city_wall' ? 0.95 : 0) -
    v.authority * 0.45;

  const adaptScore = 0.8 + v.pragmatism * 0.55 + (1 - person.stress / 100) * 0.4;

  const candidates: Array<[CitizenStance, number]> = [
    ['mobilize', mobilizeScore],
    ['hoard', hoardScore],
    ['spiritual', spiritualScore],
    ['protest', protestScore],
    ['adapt', adaptScore],
  ];
  candidates.sort((a, b) => b[1] - a[1]);
  return candidates[0]![0];
}

export function processChallengesStep(params: {
  year: number;
  scheduledChallenges: ScheduledChallenge[];
  previousActive: ActiveChallengeState[];
  city: CityState;
  persons: Person[];
  gov: GovernmentModule;
  legitimacy: number;
  logs: SimulationEvent[];
  /** M-20: last year's GDP, used to price the collective preparation project. */
  lastGdp?: number;
}): {
  activeChallenges: ActiveChallengeState[];
  effects: ChallengeAggregatedEffects;
  personStances: Map<number, CitizenStance>;
} {
  const { year, scheduledChallenges, previousActive, city, persons, gov, legitimacy, logs, lastGdp } = params;
  // M-20: a person takes one stance per year, even with two challenges at once.
  const stanceApplied = new Set<number>();

  const neutralEffects: ChallengeAggregatedEffects = {
    foodMultiplier: 1,
    mortalityMultiplier: 1,
    productionMultiplier: 1,
    unemploymentShock: 0,
    stressAdd: 0,
    legitimacyDelta: 0,
    mobilityBlocked: false,
    directDeathRisk: 0,
  };
  const personStances = new Map<number, CitizenStance>();

  if (scheduledChallenges.length === 0 && previousActive.length === 0) {
    return { activeChallenges: [], effects: neutralEffects, personStances };
  }

  const living = persons.filter((p) => p.alive);
  if (living.length === 0) {
    return { activeChallenges: previousActive.map((c) => ({ ...c })), effects: neutralEffects, personStances };
  }

  const meanWealth = living.reduce((s, p) => s + p.wealth, 0) / Math.max(1, living.length);
  const prevMap = new Map<string, ActiveChallengeState>(previousActive.map((c) => [c.id, c]));
  const nextActiveList: ActiveChallengeState[] = [];

  for (const ch of scheduledChallenges) {
    const meta = CHALLENGE_CATALOG[ch.type];
    const endYear = ch.targetYear + Math.max(1, ch.durationYears) - 1;
    const prev = prevMap.get(ch.id);

    const state: ActiveChallengeState = prev
      ? {
          ...prev,
          preImpactProgress: prev.preImpactProgress ?? prev.collectiveProgress,
          stanceCounts: { ...prev.stanceCounts },
        }
      : {
          id: ch.id,
          type: ch.type,
          namePt: meta.namePt,
          phase: 'scheduled',
          announceYear: ch.announceYear,
          targetYear: ch.targetYear,
          endYear,
          severity: ch.severity,
          preImpactProgress: 0,
          collectiveProgress: 0,
          privatePreparedCount: 0,
          stanceCounts: emptyStances(),
          regimeStrategyPt: 'Aguardando mobilização',
        };

    if (year < ch.announceYear) {
      state.phase = 'scheduled';
      nextActiveList.push(state);
      continue;
    }

    if (state.phase === 'resolved' || year > endYear) {
      if (state.phase !== 'resolved') {
        state.phase = 'resolved';
        if (!state.outcome) {
          state.outcome = 'completed';
          state.outcomeSummaryPt = `${meta.namePt} encerrado após adaptação da sociedade (${Math.round(state.collectiveProgress)}% de resposta coletiva).`;
        }
        logs.push({
          year,
          type: 'global_event',
          descriptionPt: `Desafio encerrado (${meta.namePt}): ${state.outcomeSummaryPt}`,
          metadata: {
            subtype: 'challenge_resolved',
            challengeType: ch.type,
            challengeId: ch.id,
            outcome: state.outcome,
          },
        });
      }
      nextActiveList.push(state);
      continue;
    }

    // Evaluate living citizens' stances during warning or active phase
    const warningSpan = Math.max(1, ch.targetYear - ch.announceYear);
    const activeSpan = Math.max(1, ch.durationYears);
    const driftScale =
      year < ch.targetYear
        ? warningSpan > 20
          ? 20 / warningSpan
          : 1
        : activeSpan > 20
          ? 20 / activeSpan
          : 1;

    const counts = emptyStances();
    const adultsOrYouth = living.filter((p) => year - p.birthYear >= 14);
    for (const p of adultsOrYouth) {
      const stance = evaluateCitizenStance(p, year, legitimacy, meanWealth, ch.type);
      counts[stance] += 1;
      personStances.set(p.id, stance);
      if (stanceApplied.has(p.id)) continue;
      stanceApplied.add(p.id);

      if (stance === 'mobilize') {
        p.values.collectivism = Number(
          clamp(p.values.collectivism + 0.006 * driftScale, -1, 1).toFixed(3)
        );
        p.stress = clamp(p.stress + 1.1, 0, 100);
      } else if (stance === 'hoard') {
        if (!p.hasPrivateShelter && (p.wealth >= 3500 || p.annualIncome >= 5500)) {
          p.hasPrivateShelter = true;
          p.wealth = Math.max(0, p.wealth - Math.min(p.wealth * 0.12, 6000));
          city.priceIndex = Math.min(3.5, city.priceIndex + 0.0025);
        }
      } else if (stance === 'spiritual') {
        p.religiosity = clamp(p.religiosity + 0.022 * driftScale, 0, 1);
        p.stress = clamp(p.stress - 2.0, 0, 100);
      } else if (stance === 'protest') {
        p.stress = clamp(p.stress + 2.8, 0, 100);
      } else {
        p.values.pragmatism = Number(
          clamp(p.values.pragmatism + 0.005 * driftScale, 0, 1).toFixed(3)
        );
      }
    }

    // Oligarchy & Absolute Monarchy prioritize upscale elites with shelters
    if (gov.eliteShelters) {
      for (const p of living) {
        if (p.district === 'upscale' && !p.hasPrivateShelter) {
          p.hasPrivateShelter = true;
        }
      }
    }

    const totalDeciders = Math.max(1, adultsOrYouth.length);
    const mobilizeShare = counts.mobilize / totalDeciders;
    const adaptShare = counts.adapt / totalDeciders;
    const protestShare = counts.protest / totalDeciders;
    const regimeInfo = describeRegimeStrategy(gov, mobilizeShare);

    state.stanceCounts = counts;
    state.regimeStrategyPt = regimeInfo.strategyPt;
    state.privatePreparedCount = living.filter((p) => p.hasPrivateShelter).length;

    if (protestShare > 0.08) {
      neutralEffects.legitimacyDelta -= protestShare * 0.1;
    }
    neutralEffects.stressAdd += regimeInfo.extraStress;

    // Warning phase (countdown before targetYear)
    if (year < ch.targetYear) {
      if (state.phase === 'scheduled') {
        logs.push({
          year,
          type: 'global_event',
          descriptionPt: `Alerta de Desafio (${meta.namePt}): evento previsto para o Ano ${ch.targetYear}. Iniciando "${meta.projectNamePt}".`,
          metadata: {
            subtype: 'challenge_warning',
            challengeType: ch.type,
            challengeId: ch.id,
            targetYear: ch.targetYear,
          },
        });
      }
      state.phase = 'warning';

      let annualGain: number;
      if (ch.type === 'city_wall') {
        const popularWallShare = mobilizeShare + protestShare;
        const popularDrive = mobilizeShare * 11 + protestShare * 9.5;
        const civilDrive = gov.civilLiberty * 2.0;
        const rawGain =
          ((popularDrive * 0.8 + civilDrive * 0.2) * regimeInfo.multiplier) /
          (Math.sqrt(warningSpan / 10) * Math.sqrt(ch.severity));
        annualGain = popularWallShare < 0.08 ? Math.min(0.4, rawGain) : rawGain;
      } else {
        const citizenDrive = mobilizeShare * 11 + adaptShare * 4.5;
        // M-20: the state's share of the project is paid from the treasury (up to 3% of GDP a
        // year, scaled by state capacity); an empty treasury slows the state's part.
        const projectCost = lastGdp && lastGdp > 0 ? 0.03 * lastGdp * gov.stateCapacity : 0;
        const funded = projectCost > 0 ? clamp(city.treasury / projectCost, 0, 1) : 1;
        if (projectCost > 0) city.treasury = Math.max(0, city.treasury - funded * projectCost);
        const stateDrive =
          (gov.stateCapacity * 7.5 + gov.infraSpending * 3.5 + Math.min(2, city.technology * 0.7)) * funded;
        annualGain =
          ((citizenDrive * 0.55 + stateDrive * 0.45) * regimeInfo.multiplier) /
          (Math.sqrt(warningSpan / 10) * Math.sqrt(ch.severity));
      }
      state.collectiveProgress = Number(
        clamp(state.collectiveProgress + annualGain, 0, 100).toFixed(1)
      );
      state.preImpactProgress = state.collectiveProgress;
      nextActiveList.push(state);
      continue;
    }

    // Active / Impact phase (year >= ch.targetYear && year <= endYear)
    const firstActiveYear = state.phase !== 'active';
    state.phase = 'active';
    if (firstActiveYear) {
      logs.push({
        year,
        type: 'global_event',
        descriptionPt: `${meta.namePt} atingiu a cidade no Ano ${year} (Preparação prévia: ${Math.round(state.preImpactProgress)}%).`,
        metadata: {
          subtype: 'challenge_impact',
          challengeType: ch.type,
          challengeId: ch.id,
        },
      });
    }

    // Ongoing collective response during multi-year challenges
    const popularWallPressure = mobilizeShare + protestShare;
    const ongoingGain =
      ch.type === 'city_wall'
        ? popularWallPressure < 0.12
          ? 0
          : ((mobilizeShare * 10 + protestShare * 9) * regimeInfo.multiplier) /
            Math.max(1, ch.durationYears * 0.65)
        : ((mobilizeShare * 8 + adaptShare * 3 + gov.stateCapacity * 5) * regimeInfo.multiplier) /
          Math.max(1, ch.durationYears * 0.55);
    if (ch.type !== 'meteor_impact') {
      state.collectiveProgress = Number(
        clamp(state.collectiveProgress + ongoingGain, 0, 100).toFixed(1)
      );
    }

    switch (ch.type) {
      case 'meteor_impact': {
        if (state.collectiveProgress >= 100) {
          state.outcome = 'averted';
          state.outcomeSummaryPt =
            'Defesa Orbital atingiu 100% e desviou o meteoro sem perdas humanas nem danos estruturais.';
          neutralEffects.legitimacyDelta += 0.1;
          for (const p of living) p.happiness = clamp(p.happiness + 6, 0, 100);
        } else {
          // M-20: damage falls continuously with preparation; no step at 40%.
          const exposure = 1 - state.collectiveProgress / 100;
          state.outcome = state.collectiveProgress >= 40 ? 'partial' : 'catastrophe';
          neutralEffects.directDeathRisk = Math.max(
            neutralEffects.directDeathRisk,
            clamp(ch.severity * 0.25 * exposure, 0, 0.9)
          );
          neutralEffects.mortalityMultiplier *= 1 + 1.55 * ch.severity * exposure;
          neutralEffects.productionMultiplier *= Math.max(0.45, 1 - 0.28 * ch.severity * exposure);
          city.capital = Math.max(50000, city.capital * (1 - 0.22 * ch.severity * exposure));
          city.environmentHealth = clamp(city.environmentHealth - 22 * ch.severity * exposure, 0, 100);
          neutralEffects.stressAdd += 14 * ch.severity * exposure;
          for (const p of living) {
            if (p.hasPrivateShelter) {
              p.health = clamp(p.health + 4, 0, 100);
            } else {
              p.health = clamp(p.health - 12 * ch.severity * exposure, 5, 100);
            }
          }
          state.outcomeSummaryPt =
            state.outcome === 'partial'
              ? `Impacto parcialmente mitigado (${Math.round(state.collectiveProgress)}% de preparo; ${state.privatePreparedCount} moradores com ${getChallengePrivatePrepLabels(ch.type).countLabelPt}).`
              : 'Impacto severo por preparo insuficiente: forte choque demográfico, queda de capital e dano ambiental.';
        }
        break;
      }

      case 'tech_blackout': {
        const resilience = state.collectiveProgress / 160;
        neutralEffects.productionMultiplier *= Math.max(
          0.52,
          1 - 0.26 * ch.severity * (1 - resilience)
        );
        city.technology = Math.max(0.7, Number((city.technology * 0.992).toFixed(4)));
        neutralEffects.stressAdd += 4.5 * ch.severity;
        neutralEffects.unemploymentShock += 0.04 * ch.severity * (1 - resilience);
        if (year === endYear) {
          state.outcome = state.collectiveProgress >= 75 ? 'partial' : 'completed';
          state.outcomeSummaryPt = `Comunidade atravessou ${ch.durationYears} anos de apagão com ${Math.round(state.collectiveProgress)}% de infraestrutura analógica de contingência.`;
        }
        break;
      }

      case 'money_rain': {
        const grant = 22000 * ch.severity;
        if (firstActiveYear) {
          for (const p of living) {
            if (year - p.birthYear >= 18) p.wealth += grant;
          }
          city.capital += 300000 * ch.severity;
        }
        // M-20: the income part is a transfer paid every active year (production rewrites
        // market income, so a one-off addition used to vanish the same year).
        for (const p of living) {
          p.transferIncome = year < endYear && year - p.birthYear >= 18 ? grant * 0.35 : 0;
        }
        const inflationDamp = 1 - state.collectiveProgress / 240;
        city.priceIndex = Math.min(3.5, Number((city.priceIndex * (1 + 0.08 * ch.severity * inflationDamp)).toFixed(4)));
        if (year === endYear) {
          state.outcome = 'completed';
          state.outcomeSummaryPt = `Distribuição igualitária de recursos encerrada com índice de escassez em ${city.priceIndex.toFixed(2).replace('.', ',')}.`;
        }
        break;
      }

      case 'city_wall': {
        if (state.collectiveProgress >= 100 && popularWallPressure >= 0.15) {
          state.outcome = 'averted';
          state.phase = 'resolved';
          state.outcomeSummaryPt =
            'Mobilização popular derrubou o muro antes do prazo previsto e reunificou os distritos.';
          neutralEffects.legitimacyDelta += 0.08;
          logs.push({
            year,
            type: 'global_event',
            descriptionPt: `Reunificação urbana (${meta.namePt}): pressão popular derrubou a barreira no Ano ${year}.`,
            metadata: {
              subtype: 'challenge_resolved',
              challengeType: ch.type,
              challengeId: ch.id,
              outcome: 'averted',
            },
          });
        } else {
          neutralEffects.mobilityBlocked = true;
          neutralEffects.legitimacyDelta -= 0.03 * ch.severity;
          for (const p of living) {
            if (p.district === 'popular' || p.district === 'industrial' || p.district === 'agricultural') {
              p.stress = clamp(p.stress + 3.5 * ch.severity, 0, 100);
              p.happiness = clamp(p.happiness - 2.5 * ch.severity, 0, 100);
            }
          }
          if (year === endYear) {
            state.outcome = 'completed';
            state.outcomeSummaryPt =
              'Período de segregação física concluído com marcas profundas de polarização entre distritos.';
          }
        }
        break;
      }

      case 'solar_winter': {
        // M-20: greenhouses cut at most half of the harvest loss (a volcanic winter cuts harvests
        // by a third to three quarters).
        const greenhouseMitigation = state.collectiveProgress / 200;
        neutralEffects.foodMultiplier *= Math.max(
          0.22,
          1 - 0.45 * ch.severity * (1 - greenhouseMitigation)
        );
        // M-20: the soil loss accumulates in a stock that fades after the winter ends.
        city.soilBonus = Math.max(
          -0.6,
          (city.soilBonus ?? 0) - 0.022 * ch.severity * Math.max(0, 1 - greenhouseMitigation)
        );
        neutralEffects.stressAdd += 5.5 * ch.severity;
        if (year === endYear) {
          state.outcome = state.collectiveProgress >= 80 ? 'partial' : 'completed';
          state.outcomeSummaryPt = `Inverno solar encerrado após ${ch.durationYears} anos; fertilidade do solo em ${(city.soilFertility * 100).toFixed(0)}%.`;
        }
        break;
      }

      case 'longevity_boom': {
        neutralEffects.mortalityMultiplier *= Math.max(0.18, 0.36 / Math.max(0.6, ch.severity));
        city.priceIndex = Math.min(3.5, Number((city.priceIndex * (1 + 0.02 * ch.severity)).toFixed(4)));
        neutralEffects.stressAdd += 1.5;
        if (year === endYear) {
          state.outcome = 'completed';
          state.outcomeSummaryPt =
            'Onda de hiperlongevidade concluída, transformando a pirâmide etária e a demanda por moradia.';
        }
        break;
      }
    }

    nextActiveList.push(state);
  }

  return {
    activeChallenges: nextActiveList,
    effects: neutralEffects,
    personStances,
  };
}
