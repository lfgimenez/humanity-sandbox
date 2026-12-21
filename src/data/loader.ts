import { SIMULATION_CONFIG } from '../engine/config';
import { areCloseBloodRelatives } from '../engine/demography';
import { buildInitialHouseholds } from '../engine/households';
import type { SeededPRNG } from '../engine/prng';
import type {
  CityState,
  DistrictId,
  DistrictState,
  Household,
  IncomeBracket,
  MaritalStatus,
  Person,
  Religion,
  ResidentialDistrictId,
  Sector,
  SocialTie,
  TieCategory,
} from '../engine/types';
import type { RawHumanityData, RawPerson } from './rawTypes';
import { parseValuesText } from './valueParser';

function normalizeStr(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function parseIncomeBracket(rawRenda: string): IncomeBracket {
  const n = normalizeStr(rawRenda);
  if (n.includes('extrema')) return 'extreme';
  if (n.includes('moderada')) return 'moderate';
  if (n.includes('media')) return 'middle';
  if (n.includes('alta')) return 'high';
  return 'moderate';
}

export function parseReligion(rawReligiao: string): Religion {
  const n = normalizeStr(rawReligiao);
  if (n.includes('cristianismo')) return 'cristianismo';
  if (n.includes('islamismo')) return 'islamismo';
  if (n.includes('hinduismo')) return 'hinduísmo';
  if (n.includes('budismo')) return 'budismo';
  if (n.includes('sem religiao')) return 'sem religião';
  return 'outras';
}

export function parseEducation(rawEscolaridade: string, age: number): number {
  const n = normalizeStr(rawEscolaridade);
  let level = 0;
  if (n.includes('pos-graduacao') || n.includes('doutorado') || n.includes('mestrado')) {
    level = 5;
  } else if (n.includes('superior')) {
    level = 4;
  } else if (n.includes('medio')) {
    level = n.includes('em curso') ? 2 : 3;
  } else if (n.includes('fundamental')) {
    level = n.includes('em curso') ? 1 : 2;
  } else if (n.includes('primario')) {
    level = n.includes('em curso') || n.includes('irregular') ? 0 : 1;
  } else {
    level = 0;
  }

  // Enforce age compatibility for children (Section 1)
  if (age <= 5) return 0;
  if (age <= 10) return Math.min(level, 1);
  if (age <= 14) return Math.min(level, 2);
  if (age <= 17) return Math.min(level, 3);
  return level;
}

function classifyTieRelation(relacao: string): {
  category: TieCategory;
  familyRole: 'parent' | 'child' | 'spouse' | 'sibling' | 'grandparent' | 'grandchild' | 'other';
  inverseRelation: string;
} {
  const r = normalizeStr(relacao);
  if (r === 'mae' || r === 'pai') {
    return { category: 'family', familyRole: 'parent', inverseRelation: 'filho(a)' };
  }
  if (r === 'filha' || r === 'filho') {
    return { category: 'family', familyRole: 'child', inverseRelation: 'pai/mãe' };
  }
  if (r === 'marido' || r === 'esposa') {
    return { category: 'family', familyRole: 'spouse', inverseRelation: r === 'marido' ? 'esposa' : 'marido' };
  }
  if (r === 'irmao' || r === 'irma') {
    return { category: 'family', familyRole: 'sibling', inverseRelation: 'irmão/irmã' };
  }
  if (r === 'avo') {
    return { category: 'family', familyRole: 'grandparent', inverseRelation: 'neto(a)' };
  }
  if (r === 'neta' || r === 'neto') {
    return { category: 'family', familyRole: 'grandchild', inverseRelation: 'avô/avó' };
  }
  if (
    r.includes('empreg') ||
    r.includes('chefe') ||
    r.includes('subordinado') ||
    r.includes('funcionario') ||
    r.includes('diarista')
  ) {
    return { category: 'work', familyRole: 'other', inverseRelation: 'colega/trabalho' };
  }
  return { category: 'commercial', familyRole: 'other', inverseRelation: 'contato comercial' };
}

function inferInitialSector(raw: RawPerson): Sector {
  if (raw.idade < 18) return 'none';
  const occ = normalizeStr(raw.ocupacao);
  const bio = normalizeStr(raw.bio);

  if (
    occ.includes('aposentad') ||
    occ.includes('refugiad') ||
    occ.includes('deslocad') ||
    occ.includes('crianca') ||
    occ === 'estudante' ||
    occ.includes('dona de casa') ||
    occ.includes('cuida da neta')
  ) {
    // Note: "dona de casa e feirante" works informally
    if (occ.includes('feirante')) return 'informal';
    return 'none';
  }

  if (
    occ.includes('agricultor') ||
    occ.includes('agricola') ||
    occ.includes('produtor') ||
    occ.includes('borracha') ||
    occ.includes('pescador') ||
    occ.includes('trabalhadora rural')
  ) {
    return 'agriculture';
  }

  if (
    occ.includes('fabrica') ||
    occ.includes('industria') ||
    occ.includes('qualidade') ||
    occ.includes('semicondutor') ||
    occ.includes('confeccao') ||
    occ.includes('telecom') ||
    occ.includes('construcao') ||
    occ.includes('energia') ||
    (occ === 'engenheiro' && bio.includes('estatal'))
  ) {
    return 'industry';
  }

  if (
    occ.includes('diarista') ||
    occ.includes('vendedora de rua') ||
    occ.includes('costureira') ||
    occ.includes('motoboy') ||
    occ.includes('aplicativo') ||
    occ.includes('alfaiate') ||
    occ.includes('sazonal')
  ) {
    return 'informal';
  }

  return 'services';
}

function assignInitialDistrict(
  raw: RawPerson,
  bracket: IncomeBracket,
  sector: Sector
): ResidentialDistrictId {
  // Section 2 table:
  // Agrícola -> rurais
  if (raw.area === 'rural') {
    return 'agricultural';
  }
  // Bairro Alto -> renda alta
  if (bracket === 'high') {
    return 'upscale';
  }
  // Industrial -> operários e técnicos
  const occ = normalizeStr(raw.ocupacao);
  if (
    sector === 'industry' ||
    occ.includes('operari') ||
    occ.includes('tecnico') ||
    occ.includes('fabrica') ||
    occ.includes('confeccao')
  ) {
    return 'industrial';
  }
  // Bairro Popular -> urbanos de renda baixa
  if (bracket === 'extreme' || bracket === 'moderate') {
    return 'popular';
  }
  // Centro -> urbanos de renda média/alta e comerciantes
  return 'center';
}

function computeReligiosity(raw: RawPerson, religion: Religion, prng: SeededPRNG): number {
  if (religion === 'sem religião') {
    return SIMULATION_CONFIG.initialCohort.religiosityNoReligion;
  }
  const valNorm = normalizeStr(raw.valores);
  const { min, max } = SIMULATION_CONFIG.initialCohort.religiosityRange;
  let r = prng.range(min, max);
  if (valNorm.includes('tradicionalista') || valNorm.includes('conservador')) {
    r = Math.min(0.95, r + SIMULATION_CONFIG.initialCohort.traditionalistReligiosityBonus);
  } else if (valNorm.includes('secular') || valNorm.includes('progressista')) {
    r = Math.max(0.35, r - 0.12);
  }
  return clamp(r, 0, 1);
}

function generateTraits(raw: RawPerson, prng: SeededPRNG): {
  conscientiousness: number;
  riskPropensity: number;
  healthFragility: number;
} {
  const bio = normalizeStr(raw.bio + ' ' + raw.ocupacao + ' ' + raw.valores);

  let conscientiousness = prng.range(0.3, 0.85);
  let riskPropensity = prng.range(0.15, 0.75);
  let healthFragility = prng.range(0.1, 0.65);

  if (bio.includes('estud') || bio.includes('engenheir') || bio.includes('professor') || bio.includes('medic') || bio.includes('contador')) {
    conscientiousness += 0.12;
  }
  if (bio.includes('empreendedor') || bio.includes('startup') || bio.includes('migr') || bio.includes('motoboy')) {
    riskPropensity += 0.18;
  }
  if (bio.includes('tradicionalista') || bio.includes('conservador')) {
    riskPropensity -= 0.12;
  }
  if (raw.renda.includes('extrema') || bio.includes('conflito') || bio.includes('refugiad') || bio.includes('deslocad')) {
    healthFragility += 0.15;
  }
  // Pacote K, item 7: `bio` passa por normalizeStr, que tira os acentos. A frase precisa vir sem acento.
  if (raw.renda.includes('alta') || bio.includes('saude de primeira')) {
    healthFragility -= 0.12;
  }

  return {
    conscientiousness: clamp(conscientiousness, 0.05, 0.98),
    riskPropensity: clamp(riskPropensity, 0.05, 0.98),
    healthFragility: clamp(healthFragility, 0.05, 0.95),
  };
}

function addUniqueTie(person: Person, tie: SocialTie): void {
  const existing = person.ties.find((t) => t.targetId === tie.targetId && t.category === tie.category);
  if (!existing) {
    person.ties.push(tie);
  } else if (tie.strength > existing.strength) {
    existing.strength = tie.strength;
  }
}

function addUniqueId(arr: number[], id: number): void {
  if (!arr.includes(id)) arr.push(id);
}

function pairInitialAdults(
  persons: Person[],
  cfg: typeof SIMULATION_CONFIG.initialCohort,
  prng: SeededPRNG
): void {
  const adults20to50 = persons.filter((p) => {
    const age = -p.birthYear;
    return age >= 20 && age <= 50;
  });
  if (adults20to50.length < 2) return;

  const targetShare = 0.6;
  let partneredCount = adults20to50.filter((p) => p.partnerId !== null).length;
  const singles = adults20to50.filter(
    (p) => p.partnerId === null && p.maritalStatus === 'single'
  );
  const jitterById = new Map<number, number>();
  for (const p of singles) {
    jitterById.set(p.id, prng.next() * 2.5);
  }

  const totalByRegion = new Map<string, number>();
  const partneredByRegion = new Map<string, number>();
  for (const p of adults20to50) {
    totalByRegion.set(p.region, (totalByRegion.get(p.region) ?? 0) + 1);
    if (p.partnerId !== null) {
      partneredByRegion.set(p.region, (partneredByRegion.get(p.region) ?? 0) + 1);
    }
  }

  const isEligiblePair = (a: Person, b: Person, maxAgeGap: number): boolean => {
    if (a.id === b.id || a.sex === b.sex) return false;
    if (areCloseBloodRelatives(a, b)) return false;
    if (a.ties.some((t) => t.targetId === b.id && t.category === 'family')) return false;
    return Math.abs(-a.birthYear - -b.birthYear) <= maxAgeGap;
  };

  while (
    Math.abs(partneredCount + 2 - adults20to50.length * targetShare) <=
    Math.abs(partneredCount - adults20to50.length * targetShare)
  ) {
    let bestPair: [number, number] | null = null;
    let bestScore = -Infinity;

    for (const maxAgeGap of [12, 16]) {
      for (let i = 0; i < singles.length; i++) {
        const a = singles[i]!;
        if (a.partnerId !== null) continue;
        for (let j = i + 1; j < singles.length; j++) {
          const b = singles[j]!;
          if (b.partnerId !== null) continue;
          if (!isEligiblePair(a, b, maxAgeGap)) continue;

          const sameRegion = a.region === b.region ? 100 : 0;
          const sameReligion = a.religion === b.religion ? 12 : 0;
          const sameDistrict = a.district === b.district ? 8 : 0;
          const ageDiff = Math.abs(-a.birthYear - -b.birthYear);
          const eduDiff = Math.abs(a.education - b.education);
          const regShareA =
            (partneredByRegion.get(a.region) ?? 0) / Math.max(1, totalByRegion.get(a.region) ?? 1);
          const regShareB =
            (partneredByRegion.get(b.region) ?? 0) / Math.max(1, totalByRegion.get(b.region) ?? 1);
          const regionBalanceBonus =
            (regShareA < targetShare ? 6 : 0) + (regShareB < targetShare ? 6 : 0);

          const score =
            sameRegion +
            sameReligion +
            sameDistrict +
            regionBalanceBonus -
            ageDiff * 0.75 -
            eduDiff * 2 +
            (jitterById.get(a.id) ?? 0) +
            (jitterById.get(b.id) ?? 0);

          if (score > bestScore) {
            bestScore = score;
            bestPair = [i, j];
          }
        }
      }
      if (bestPair !== null) break;
    }

    if (bestPair === null) break;
    const a = singles[bestPair[0]]!;
    const b = singles[bestPair[1]]!;
    a.maritalStatus = 'married';
    b.maritalStatus = 'married';
    a.partnerId = b.id;
    b.partnerId = a.id;
    addUniqueTie(a, {
      targetId: b.id,
      relation: b.sex === 'F' ? 'esposa' : 'marido',
      category: 'family',
      strength: cfg.tieStrengthByCategory.family,
    });
    addUniqueTie(b, {
      targetId: a.id,
      relation: a.sex === 'F' ? 'esposa' : 'marido',
      category: 'family',
      strength: cfg.tieStrengthByCategory.family,
    });
    partneredByRegion.set(a.region, (partneredByRegion.get(a.region) ?? 0) + 1);
    partneredByRegion.set(b.region, (partneredByRegion.get(b.region) ?? 0) + 1);
    partneredCount += 2;
  }
}

export interface LoadedInitialWorld {
  persons: Person[];
  households: Household[];
  city: CityState;
  nextPersonId: number;
  nextHouseholdId: number;
}

export function loadInitialCohort(rawData: RawHumanityData, prng: SeededPRNG): LoadedInitialWorld {
  const cfg = SIMULATION_CONFIG.initialCohort;
  const rawPersons = rawData.personagens;
  const persons: Person[] = [];
  let maxId = 0;
  let topOnePercentIndex = -1;

  for (let i = 0; i < rawPersons.length; i++) {
    const raw = rawPersons[i]!;
    if (raw.id > maxId) maxId = raw.id;
    if (raw.patrimonio && raw.patrimonio.toLowerCase().includes('top 1%')) {
      topOnePercentIndex = i;
    }

    const isMinor = raw.idade < 18;
    const bracket = parseIncomeBracket(raw.renda);
    const baseIncome = cfg.baseIncomeByBracket[bracket];
    const noiseFactor = 1 + prng.range(-cfg.incomeNoiseRange, cfg.incomeNoiseRange);
    const annualIncome = isMinor ? 0 : Math.max(100, Math.round(baseIncome * noiseFactor));

    const wealthMult = cfg.wealthMultiplierByBracket[bracket];
    const wealth = isMinor ? 0 : Math.round(annualIncome * wealthMult);

    const religion = parseReligion(raw.religiao);
    const religiosity = computeReligiosity(raw, religion, prng);
    const education = parseEducation(raw.escolaridade, raw.idade);
    const { values, engagement } = parseValuesText(raw.valores);
    const traits = generateTraits(raw, prng);
    const sector = inferInitialSector(raw);
    const employed = sector !== 'none';
    const district = assignInitialDistrict(raw, bracket, sector);

    let initialHealth: number = cfg.initialHealthBase;
    if (bracket === 'high') initialHealth += cfg.initialHealthHighIncomeBonus;
    if (bracket === 'extreme') initialHealth -= cfg.initialHealthExtremePovertyPenalty;
    if (raw.idade > 40) initialHealth -= (raw.idade - 40) * cfg.initialHealthAgePenaltyPerYearOver40;
    initialHealth += prng.range(-6, 6);
    initialHealth = clamp(initialHealth, 35, 96);

    const occBioNorm = normalizeStr(`${raw.ocupacao} ${raw.bio}`);
    let maritalStatus: MaritalStatus = 'single';
    if (occBioNorm.includes('viuva') || occBioNorm.includes('viuvo')) {
      maritalStatus = 'widowed';
    }

    let initialStress = 24;
    if (bracket === 'extreme') initialStress += 22;
    else if (bracket === 'moderate') initialStress += 12;
    if (occBioNorm.includes('conflito') || occBioNorm.includes('refugiad') || occBioNorm.includes('deslocad') || occBioNorm.includes('divida')) {
      initialStress += 14;
    }
    initialStress = clamp(initialStress + prng.range(-5, 5), 5, 85);

    const initialHappiness = clamp(
      cfg.initialHappinessBase +
        (bracket === 'high' ? 12 : bracket === 'extreme' ? -15 : bracket === 'moderate' ? -5 : 4) +
        (initialHealth - 70) * 0.25 -
        initialStress * 0.15 +
        prng.range(-5, 5),
      20,
      92
    );

    persons.push({
      id: raw.id,
      name: raw.nome,
      firstName: raw.primeiro_nome ?? raw.nome.split(' ')[0] ?? raw.nome,
      sex: raw.sexo,
      birthYear: -raw.idade,
      alive: true,
      deathYear: null,
      deathCause: null,
      country: raw.pais,
      region: raw.regiao,
      district,
      householdId: 0,
      ethnicity: raw.etnia,
      religion,
      religiosity,
      education,
      educationProgress: 0,
      health: initialHealth,
      happiness: initialHappiness,
      annualIncome,
      wealth,
      roleTier: 1.0,
      sector,
      employed,
      homeless: false,
      hunger: 0,
      maritalStatus,
      partnerId: null,
      parentIds: [],
      childrenIds: [],
      lastBirthYear: null,
      ancestorFounderIds: [raw.id],
      values,
      engagement,
      conscientiousness: traits.conscientiousness,
      riskPropensity: traits.riskPropensity,
      healthFragility: traits.healthFragility,
      stress: initialStress,
      ties: [],
      originalBio: raw.bio,
      originalOccupation: raw.ocupacao,
    });
  }

  // Adjust Top 1% person's wealth so they alone hold ~40% of total city wealth (Section 1)
  if (topOnePercentIndex >= 0) {
    let othersWealth = 0;
    for (let i = 0; i < persons.length; i++) {
      if (i !== topOnePercentIndex) {
        othersWealth += persons[i]!.wealth;
      }
    }
    const share = cfg.topOnePercentWealthShare;
    const topWealth = Math.round(othersWealth * (share / (1 - share)));
    persons[topOnePercentIndex]!.wealth = topWealth;
  }

  // Build social ties, parentIds, childrenIds, and spouse links
  const byId = new Map<number, Person>();
  for (const p of persons) {
    byId.set(p.id, p);
  }

  for (let i = 0; i < rawPersons.length; i++) {
    const raw = rawPersons[i]!;
    const personA = byId.get(raw.id);
    if (!personA) continue;

    for (const rawTie of raw.lacos) {
      const personB = byId.get(rawTie.com);
      if (!personB) continue;

      const info = classifyTieRelation(rawTie.relacao);
      const strength = cfg.tieStrengthByCategory[info.category];

      addUniqueTie(personA, {
        targetId: personB.id,
        relation: rawTie.relacao,
        category: info.category,
        strength,
      });

      addUniqueTie(personB, {
        targetId: personA.id,
        relation: info.inverseRelation,
        category: info.category,
        strength,
      });

      if (info.familyRole === 'parent') {
        // A is parent of B
        addUniqueId(personA.childrenIds, personB.id);
        addUniqueId(personB.parentIds, personA.id);
        if (personA.sex === 'F') {
          personA.lastBirthYear = Math.max(personA.lastBirthYear ?? -999, personB.birthYear);
        }
      } else if (info.familyRole === 'child') {
        // A is child of B
        addUniqueId(personA.parentIds, personB.id);
        addUniqueId(personB.childrenIds, personA.id);
        if (personB.sex === 'F') {
          personB.lastBirthYear = Math.max(personB.lastBirthYear ?? -999, personA.birthYear);
        }
      } else if (info.familyRole === 'spouse') {
        personA.maritalStatus = 'married';
        personA.partnerId = personB.id;
        personB.maritalStatus = 'married';
        personB.partnerId = personA.id;
      }
    }
  }

  // Repair explicit bio-documented mother-daughter bond between Grace Kamau (79) and Njeri Kamau (70)
  const njeri = byId.get(70);
  const grace = byId.get(79);
  if (
    njeri &&
    grace &&
    njeri.name.includes('Njeri') &&
    grace.name.includes('Grace') &&
    !njeri.parentIds.includes(grace.id)
  ) {
    addUniqueId(njeri.parentIds, grace.id);
    addUniqueId(grace.childrenIds, njeri.id);
    addUniqueTie(grace, {
      targetId: njeri.id,
      relation: 'mãe',
      category: 'family',
      strength: cfg.tieStrengthByCategory.family,
    });
    addUniqueTie(njeri, {
      targetId: grace.id,
      relation: 'filha',
      category: 'family',
      strength: cfg.tieStrengthByCategory.family,
    });
  }

  // Pair compatible single adults aged 20-50 up to ~60% union before forming households (M-07)
  pairInitialAdults(persons, cfg, prng);

  // Build coherent households and align member districts
  const { households, nextHouseholdId } = buildInitialHouseholds(persons, prng);

  // Initialize CityState districts with ~22% household housing slack above initial households
  const countsByDistrict: Record<ResidentialDistrictId, number> = {
    center: 0,
    industrial: 0,
    popular: 0,
    upscale: 0,
    agricultural: 0,
  };
  const householdsByDistrict: Record<ResidentialDistrictId, number> = {
    center: 0,
    industrial: 0,
    popular: 0,
    upscale: 0,
    agricultural: 0,
  };
  const jobCounts = { agriculture: 0, industry: 0, services: 0 };

  for (const p of persons) {
    countsByDistrict[p.district]++;
    if (p.sector === 'agriculture' || p.sector === 'industry' || p.sector === 'services') {
      jobCounts[p.sector]++;
    }
  }
  for (const hh of households) {
    householdsByDistrict[hh.district]++;
  }

  const slack = SIMULATION_CONFIG.city.initialHousingSlackRatio;
  const makeDistrict = (
    id: DistrictId,
    namePt: string,
    residential: boolean,
    residents: number,
    hhCount: number
  ): DistrictState => ({
    id,
    namePt,
    residential,
    housingCapacity: residential ? Math.max(5, Math.ceil(hhCount * (1 + slack))) : 0,
    residentsCount: residents,
    householdsCount: hhCount,
  });

  const districts: Record<DistrictId, DistrictState> = {
    center: makeDistrict('center', 'Centro', true, countsByDistrict.center, householdsByDistrict.center),
    industrial: makeDistrict(
      'industrial',
      'Distrito Industrial',
      true,
      countsByDistrict.industrial,
      householdsByDistrict.industrial
    ),
    popular: makeDistrict('popular', 'Bairro Popular', true, countsByDistrict.popular, householdsByDistrict.popular),
    upscale: makeDistrict('upscale', 'Bairro Alto', true, countsByDistrict.upscale, householdsByDistrict.upscale),
    agricultural: makeDistrict(
      'agricultural',
      'Zona Agrícola',
      true,
      countsByDistrict.agricultural,
      householdsByDistrict.agricultural
    ),
    institutional: makeDistrict('institutional', 'Setor Institucional', false, 0, 0),
  };

  const totalWealth = persons.reduce((sum, p) => sum + Math.max(0, p.wealth), 0);
  const initialPublicCapital = Math.max(150000, Math.round(totalWealth * 0.35));
  const initialCapital = Math.max(500000, Math.round(totalWealth + initialPublicCapital));
  const schoolAgeCount = persons.filter((p) => (p.birthYear * -1) >= 6 && (p.birthYear * -1) <= 17).length;
  const jobSlack = SIMULATION_CONFIG.city.initialJobSlackRatio;

  const city: CityState = {
    width: SIMULATION_CONFIG.city.width,
    height: SIMULATION_CONFIG.city.height,
    districts,
    food: 0,
    foodDemand: 0,
    jobs: {
      agriculture: Math.max(5, Math.ceil(jobCounts.agriculture * (1 + jobSlack))),
      industry: Math.max(5, Math.ceil(jobCounts.industry * (1 + jobSlack))),
      services: Math.max(8, Math.ceil(jobCounts.services * (1 + jobSlack))),
    },
    healthBeds: Math.max(10, Math.ceil(persons.length * SIMULATION_CONFIG.city.initialHealthBedsPerPerson)),
    schoolSeats: Math.max(
      12,
      Math.ceil(schoolAgeCount * (1 + SIMULATION_CONFIG.city.initialSchoolSeatsSlack))
    ),
    expansionReserves: {
      housing: 0,
      jobs: 0,
      beds: 0,
      seats: 0,
      bedDecay: 0,
      seatDecay: 0,
    },
    security: 0.7,
    capital: initialCapital,
    publicCapital: initialPublicCapital,
    initialCapital,
    referenceCapitalPerCapita: persons.length > 0 ? initialCapital / persons.length : 10000,
    technology: 1.0,
    priceIndex: 1.0,
    treasury: 0,
    medicalMortalityMultiplier: 1.0,
    recentInfantSurvival10y: 0.985,
    recentInfantHistory10y: [],
    environmentHealth: SIMULATION_CONFIG.environment.initialHealth,
    soilFertility: 1.0,
    sectorProductivityA: {
      agriculture: 1,
      industry: 1,
      services: 1,
      informal: 0.4,
    },
    foodPerFarmerBase: 1,
    environmentId: 'balanced',
  };

  return {
    persons,
    households,
    city,
    nextPersonId: maxId + 1,
    nextHouseholdId,
  };
}
