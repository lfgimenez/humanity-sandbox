import { computeLivingCostIndex, SIMULATION_CONFIG } from './config';
import { emancipateYoungAdults, moveHouseholdToDistrict } from './households';
import { computePerceivedFreedom } from './institutions';
import type { SeededPRNG } from './prng';
import type {
  CityState,
  EconomicPresetId,
  EconomicSystemModule,
  GovernmentModule,
  HappinessBreakdown,
  Household,
  Person,
  Religion,
  ReligiousPolicyModule,
  ResidentialDistrictId,
  SimulationEvent,
  TieCategory,
  ValuesAxes,
} from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

const ALL_RELIGIONS: readonly Religion[] = [
  'cristianismo',
  'islamismo',
  'hinduísmo',
  'budismo',
  'sem religião',
  'outras',
];

function evolveSocialTies(
  year: number,
  living: Person[],
  byId: Map<number, Person>,
  prng: SeededPRNG
): void {
  if (year < 1 || living.length < 2) return;
  const sCfg = SIMULATION_CONFIG.socialNetwork;

  // 1. Decay/prune non-family ties and remove dead non-family targets
  for (const p of living) {
    const kept = [];
    for (const t of p.ties) {
      if (t.category === 'family') {
        kept.push(t);
        continue;
      }
      if (!byId.has(t.targetId)) continue;
      const other = byId.get(t.targetId)!;
      const stillSameContext =
        other.district === p.district || (p.sector !== 'none' && other.sector === p.sector);
      const decay = stillSameContext
        ? sCfg.nonFamilyTieDecayPerYear * 0.35
        : sCfg.nonFamilyTieDecayPerYear;
      const nextStrength = t.strength - decay;
      if (nextStrength >= sCfg.minTieStrengthBeforePrune) {
        kept.push({ ...t, strength: Number(nextStrength.toFixed(3)) });
      }
    }
    p.ties = kept;
  }

  // 2. Form new organic neighborhood, workplace, or community ties
  const byDistrict = new Map<ResidentialDistrictId, Person[]>();
  const bySector = new Map<string, Person[]>();
  for (const p of living) {
    const dArr = byDistrict.get(p.district);
    if (dArr) dArr.push(p);
    else byDistrict.set(p.district, [p]);

    if (p.sector !== 'none') {
      const sArr = bySector.get(p.sector);
      if (sArr) sArr.push(p);
      else bySector.set(p.sector, [p]);
    }
  }

  for (const p of living) {
    const age = year - p.birthYear;
    if (age < 12) continue;

    const nonFamilyCount = p.ties.filter((t) => t.category !== 'family').length;
    if (nonFamilyCount >= sCfg.maxNonFamilyTies) continue;
    if (!prng.chance(sCfg.newTieAnnualProb)) continue;

    const existingTargets = new Set(p.ties.map((t) => t.targetId));
    let candidate: Person | null = null;
    let category: TieCategory = 'community';
    let relation = 'vizinho(a)';

    if (p.sector !== 'none' && prng.chance(0.55)) {
      const pool = bySector.get(p.sector) ?? [];
      if (pool.length > 1) {
        candidate = prng.pick(pool);
        category = 'work';
        relation = 'colega de trabalho';
      }
    }

    if (!candidate) {
      const pool = byDistrict.get(p.district) ?? [];
      if (pool.length > 1) {
        candidate = prng.pick(pool);
        category = 'community';
        relation =
          candidate.religion === p.religion && p.religion !== 'sem religião'
            ? 'comunidade/templo'
            : 'vizinho(a)';
      }
    }

    if (!candidate || candidate.id === p.id || existingTargets.has(candidate.id)) continue;
    const candNonFamilyCount = candidate.ties.filter((t) => t.category !== 'family').length;
    if (candNonFamilyCount >= sCfg.maxNonFamilyTies) continue;

    const strength = category === 'work' ? 0.5 : 0.45;
    p.ties.push({ targetId: candidate.id, relation, category, strength });
    candidate.ties.push({ targetId: p.id, relation, category, strength });
  }
}

/**
 * Step 12: Cultural & Religious Drift, Organic Social Network, Polarization, and Conversion (Section 4.12)
 */
export function runCultureAndBeliefsStep(
  year: number,
  persons: Person[],
  city: CityState,
  gov: GovernmentModule,
  relPolicy: ReligiousPolicyModule,
  logs: SimulationEvent[],
  prng: SeededPRNG,
  extraPolarization = 0
): void {
  const cCfg = SIMULATION_CONFIG.culture;
  const living = persons.filter((p) => p.alive);
  if (living.length === 0) return;

  const byId = new Map<number, Person>();
  const religionCounts: Record<Religion, number> = {
    cristianismo: 0,
    islamismo: 0,
    hinduísmo: 0,
    budismo: 0,
    'sem religião': 0,
    outras: 0,
  };

  let sumAuth = 0;
  let sumTrad = 0;
  let sumColl = 0;
  let sumRelig = 0;
  for (const p of living) {
    byId.set(p.id, p);
    religionCounts[p.religion] += 1;
    sumAuth += p.values.authority;
    sumTrad += p.values.tradition;
    sumColl += p.values.collectivism;
    sumRelig += p.religiosity;
  }
  const meanAuth = sumAuth / living.length;
  const meanTrad = sumTrad / living.length;
  const meanColl = sumColl / living.length;
  const meanRelig = sumRelig / living.length;

  // Evolve living social network organically
  evolveSocialTies(year, living, byId, prng);

  const faithReligions = ALL_RELIGIONS.filter((r) => r !== 'sem religião');
  let dominantFaithReligion: Religion = relPolicy.officialReligion ?? 'cristianismo';
  let maxFaithCount = 0;
  for (const r of faithReligions) {
    if (religionCounts[r] > maxFaithCount) {
      maxFaithCount = religionCounts[r];
      dominantFaithReligion = r;
    }
  }

  const instAuthority = clamp((gov.repression - gov.civilLiberty) * 0.85, -1, 1);
  const instTradition = clamp(
    gov.religiousInfluence * 0.7 + relPolicy.religiousEducation * 0.4 - relPolicy.laicity * 0.35,
    -1,
    1
  );
  const instCollectivism = clamp(gov.redistribution * 0.9 - 0.35, -1, 1);

  const nextValuesMap = new Map<number, ValuesAxes>();
  const nextReligiosityMap = new Map<number, number>();

  for (const p of living) {
    let weightSum = 0;
    let tieAuth = 0;
    let tieTrad = 0;
    let tieColl = 0;
    let tieNat = 0;
    let tieRelig = 0;

    for (const t of p.ties) {
      const other = byId.get(t.targetId);
      if (!other) continue;
      weightSum += t.strength;
      tieAuth += other.values.authority * t.strength;
      tieTrad += other.values.tradition * t.strength;
      tieColl += other.values.collectivism * t.strength;
      tieNat += other.values.nationalism * t.strength;
      tieRelig += other.religiosity * t.strength;
    }

    let auth = p.values.authority;
    let trad = p.values.tradition;
    let coll = p.values.collectivism;
    let nat = p.values.nationalism;
    let relig = p.religiosity;

    if (weightSum > 0) {
      auth = lerp(auth, tieAuth / weightSum, cCfg.tieDriftRate);
      trad = lerp(trad, tieTrad / weightSum, cCfg.tieDriftRate);
      coll = lerp(coll, tieColl / weightSum, cCfg.tieDriftRate);
      nat = lerp(nat, tieNat / weightSum, cCfg.tieDriftRate);
      relig = lerp(relig, tieRelig / weightSum, cCfg.tieDriftRate * 0.8);
    }

    const instWeight = cCfg.institutionalDriftRate * (0.4 + 0.6 * gov.stateCapacity);
    auth = lerp(auth, instAuthority * 0.65, instWeight);
    trad = lerp(trad, instTradition, instWeight);
    coll = lerp(coll, instCollectivism, instWeight);

    const baseInstReligTarget =
      relPolicy.id === 'state_atheism'
        ? 0.08
        : clamp(0.25 + 0.45 * relPolicy.templeFunding + 0.3 * relPolicy.religiousEducation, 0.1, 0.95);
    const effectiveInstReligTarget =
      p.religion === 'sem religião' &&
      relPolicy.officialReligion === null
        ? Math.min(0.06, baseInstReligTarget * 0.2)
        : relPolicy.id === 'state_atheism' && p.religion !== 'sem religião'
          ? Math.max(0.28, baseInstReligTarget)
          : baseInstReligTarget;
    relig = lerp(relig, effectiveInstReligTarget, instWeight * 0.7);

    if (p.education >= 3) {
      const eduScale = (p.education - 2) / 3;
      trad -= cCfg.educationTraditionDecay * eduScale;
      relig -= cCfg.educationReligiosityDecay * eduScale;
    }

    if (
      p.stress > cCfg.crisisStressThreshold ||
      city.security < 0.38 ||
      (city.security < 0.46 && p.stress > 42) ||
      p.hunger > 0.25
    ) {
      relig += cCfg.crisisReligiosityBoost;
      auth += cCfg.crisisAuthoritarianBoost;
    }

    if (city.security < 0.42 || gov.repression > 0.5) {
      const push = cCfg.polarizationRate;
      auth += auth >= 0 ? push : -push;
      trad += trad >= 0 ? push : -push;
    }

    if (extraPolarization > 0) {
      const pushAway = (val: number, mean: number, fallbackSign: number) => {
        const diff = val - mean;
        const dir = Math.abs(diff) < 0.02 ? fallbackSign : diff > 0 ? 1 : -1;
        const room = clamp(1 - Math.abs(val), 0.15, 1);
        return val + dir * extraPolarization * (0.65 + 0.55 * room);
      };
      const tieSign = p.id % 2 === 0 ? 1 : -1;
      auth = pushAway(auth, meanAuth, tieSign);
      trad = pushAway(trad, meanTrad, -tieSign);
      coll = pushAway(coll, meanColl, tieSign);
    } else if (gov.politicalParticipation >= 0.6 && gov.civilLiberty >= 0.65) {
      // Free pluralist democracies sustain healthy civic debate (~10–18% vs ~25–45% under populism)
      const nudgePluralist = (val: number, mean: number, fallbackSign: number) => {
        const diff = val - mean;
        if (Math.abs(diff) >= 0.28) return val;
        const dir = Math.abs(diff) < 0.015 ? fallbackSign : diff > 0 ? 1 : -1;
        return val + dir * 0.0068;
      };
      const tieSign = p.id % 2 === 0 ? 1 : -1;
      const altSign = Math.floor(p.id / 2) % 2 === 0 ? 1 : -1;
      auth = nudgePluralist(auth, meanAuth, tieSign);
      trad = nudgePluralist(trad, meanTrad, -tieSign);
      coll = nudgePluralist(coll, meanColl, altSign);
    }

    const nextReligiosity = clamp(relig, 0.02, 0.98);
    if (nextReligiosity > 0.7) {
      // Devout populations resist extreme anti-traditional polarity even under stateless collapse
      const minTraditionForDevout = -0.35 + ((nextReligiosity - 0.7) / 0.28) * 0.45;
      trad = Math.max(trad, minTraditionForDevout);
    }

    nextValuesMap.set(p.id, {
      authority: clamp(auth, -1, 1),
      tradition: clamp(trad, -1, 1),
      collectivism: clamp(coll, -1, 1),
      nationalism: clamp(nat, -1, 1),
      pragmatism: p.values.pragmatism,
    });
    nextReligiosityMap.set(p.id, nextReligiosity);

    const partner = p.partnerId !== null ? byId.get(p.partnerId) ?? null : null;
    const secularShare = religionCounts['sem religião'] / Math.max(1, living.length);
    const totalBelievers = living.length - religionCounts['sem religião'];
    const minBelieverFloor =
      relPolicy.id === 'state_atheism' ? Math.max(4, Math.ceil(living.length * 0.07)) : 0;
    const minMinorityGroupSize = Math.max(3, Math.floor(living.length * 0.04));
    const pluralismCap = 0.64;
    const canDisaffiliateToSecular =
      p.religion !== 'sem religião' &&
      relPolicy.laicity > 0.6 &&
      secularShare < pluralismCap &&
      religionCounts[p.religion] > minMinorityGroupSize &&
      totalBelievers > minBelieverFloor;
    const disaffRoom = canDisaffiliateToSecular
      ? clamp((pluralismCap - secularShare) / 0.35, 0.15, 1)
      : 0;

    const regimePressure =
      relPolicy.officialReligion && p.religion !== relPolicy.officialReligion
        ? (1 - relPolicy.tolerance) * 0.012
        : 0;
    const mixedMarriagePush = partner && partner.religion !== p.religion ? 0.008 : 0;
    const inSpiritualCrisis = p.stress > 60 || p.happiness < 45 || city.security < 0.48;
    const policyRevivalMult = 0.6 + 0.8 * relPolicy.tolerance;
    const revivalCapBoost = secularShare > 0.54 ? 1 + (secularShare - 0.54) * 3.0 : 1;
    const belowStateAtheismFloor =
      relPolicy.id === 'state_atheism' && totalBelievers < minBelieverFloor;
    const secularRevivalBoost =
      p.religion === 'sem religião' &&
      (relPolicy.id !== 'state_atheism' || belowStateAtheismFloor)
        ? (belowStateAtheismFloor ? 0.015 : inSpiritualCrisis ? 0.012 : 0.0025) *
          policyRevivalMult *
          revivalCapBoost
        : 0;
    const lowReligiosityDisaffBoost =
      canDisaffiliateToSecular && p.religiosity < 0.12 ? 0.015 * disaffRoom : 0;
    const convProb = clamp(
      cCfg.minConversionProb +
        regimePressure +
        mixedMarriagePush +
        secularRevivalBoost +
        lowReligiosityDisaffBoost,
      cCfg.minConversionProb,
      cCfg.maxConversionProb
    );

    if (year >= 1 && prng.chance(convProb)) {
      let targetReligion: Religion = dominantFaithReligion;
      const isLowReligSecularCity = relPolicy.laicity > 0.6 && meanRelig < 0.25;
      if (relPolicy.officialReligion && prng.chance(0.65)) {
        if (
          relPolicy.id === 'state_atheism' &&
          p.religion !== 'sem religião' &&
          totalBelievers <= minBelieverFloor
        ) {
          targetReligion = p.religion;
        } else {
          targetReligion = relPolicy.officialReligion;
        }
      } else if (
        partner &&
        partner.religion !== p.religion &&
        (!isLowReligSecularCity || partner.religiosity >= 0.18 || secularShare > 0.46) &&
        prng.chance(0.65)
      ) {
        targetReligion = partner.religion;
      } else if (p.religion === 'sem religião') {
        if (
          (relPolicy.id !== 'state_atheism' || totalBelievers < minBelieverFloor) &&
          (!isLowReligSecularCity ||
            inSpiritualCrisis ||
            secularShare > 0.46 ||
            p.religiosity >= 0.15 ||
            belowStateAtheismFloor)
        ) {
          const livingFaiths = faithReligions.filter((r) => religionCounts[r] > 0);
          targetReligion =
            livingFaiths.length > 0 ? prng.pick(livingFaiths) : dominantFaithReligion;
        } else {
          targetReligion = 'sem religião';
        }
      } else if (
        canDisaffiliateToSecular &&
        (p.religiosity < 0.12 || (p.education >= 4 && relPolicy.laicity > 0.7)) &&
        prng.chance(0.62 * disaffRoom)
      ) {
        targetReligion = 'sem religião';
      }

      if (
        relPolicy.id === 'state_atheism' &&
        p.religion !== 'sem religião' &&
        targetReligion === 'sem religião' &&
        totalBelievers <= minBelieverFloor
      ) {
        targetReligion = p.religion;
      }

      if (targetReligion !== p.religion) {
        const oldRel = p.religion;
        p.religion = targetReligion;
        religionCounts[oldRel] = Math.max(0, religionCounts[oldRel] - 1);
        religionCounts[targetReligion] += 1;
        if (targetReligion === 'sem religião') {
          nextReligiosityMap.set(p.id, 0.08);
        } else {
          const baseMin = oldRel === 'sem religião' ? 0.28 : 0.45;
          nextReligiosityMap.set(p.id, clamp(Math.max(baseMin, relig), 0.25, 0.9));
        }
        logs.push({
          year,
          type: 'conversion',
          personId: p.id,
          district: p.district,
          descriptionPt: `${p.name} converteu-se de ${oldRel} para ${targetReligion}.`,
          metadata: { from: oldRel, to: targetReligion },
        });
      }
    }
  }

  for (const p of living) {
    const nv = nextValuesMap.get(p.id);
    const nr = nextReligiosityMap.get(p.id);
    if (nv) p.values = nv;
    if (nr !== undefined) p.religiosity = nr;
  }
}

/**
 * Step 13: Happiness & Causal Breakdown (Section 4.13)
 */
export function runHappinessStep(
  year: number,
  persons: Person[],
  city: CityState,
  gov: GovernmentModule,
  econ: EconomicSystemModule,
  relPolicy: ReligiousPolicyModule,
  incomeGini: number
): HappinessBreakdown {
  const hCfg = SIMULATION_CONFIG.happiness;
  const w = hCfg.weights;
  const living = persons.filter((p) => p.alive);
  if (living.length === 0) {
    return {
      healthContrib: 0,
      incomeContrib: 0,
      securityContrib: 0,
      freedomContrib: 0,
      tiesContrib: 0,
      employmentContrib: 0,
      religiousFitContrib: 0,
      fairnessContrib: 0,
      penaltyDrag: 0,
    };
  }

  const districtIncomeSum: Record<ResidentialDistrictId, number> = {
    center: 0,
    industrial: 0,
    popular: 0,
    upscale: 0,
    agricultural: 0,
  };
  const districtCount: Record<ResidentialDistrictId, number> = {
    center: 0,
    industrial: 0,
    popular: 0,
    upscale: 0,
    agricultural: 0,
  };

  for (const p of living) {
    districtIncomeSum[p.district] += p.annualIncome;
    districtCount[p.district] += 1;
  }

  const byId = new Map<number, Person>();
  for (const p of living) byId.set(p.id, p);

  let sumHealthC = 0;
  let sumIncomeC = 0;
  let sumSecurityC = 0;
  let sumFreedomC = 0;
  let sumTiesC = 0;
  let sumEmploymentC = 0;
  let sumRelFitC = 0;
  let sumFairnessC = 0;
  let sumPenalty = 0;

  const costIdx = computeLivingCostIndex(city.technology, city.priceIndex, econ.id);
  for (const p of living) {
    const age = year - p.birthYear;
    const dAvgIncome = Math.max(
      600 * costIdx,
      districtIncomeSum[p.district] / Math.max(1, districtCount[p.district])
    );

    const healthScore = p.health / 100;
    const relIncomeScore = clamp((p.annualIncome / dAvgIncome) * 0.55, 0.15, 1.0);
    const absIncomeScore = clamp(
      Math.log1p(Math.max(0, p.annualIncome / costIdx) / 1000) / Math.log1p(25),
      0.12,
      1.0
    );
    const incomeScore = 0.75 * relIncomeScore + 0.25 * absIncomeScore;
    const securityScore = city.security;
    const freedomScore = computePerceivedFreedom(p, gov, relPolicy);

    const livingTiesCount = p.ties.filter((t) => byId.has(t.targetId)).length;
    const tiesScore = clamp(
      (p.partnerId ? 0.45 : 0.15) + Math.min(0.55, livingTiesCount * 0.14),
      0.1,
      1.0
    );

    const employmentScore =
      age < 18 || age >= 65 ? 0.75 : p.employed ? (p.sector === 'informal' ? 0.65 : 0.92) : 0.25;

    let religiousFit = 0.85;
    if (relPolicy.officialReligion && p.religion !== relPolicy.officialReligion) {
      religiousFit = clamp(0.25 + 0.75 * relPolicy.tolerance, 0.15, 1);
    } else if (relPolicy.id === 'state_atheism' && p.religion !== 'sem religião') {
      religiousFit = clamp(0.2 + 0.7 * relPolicy.tolerance, 0.15, 1);
    }

    const inequalitySensitivity = 0.5 + 0.5 * Math.max(0, p.values.collectivism);
    const corruptionFairnessPenalty = gov.corruption > 0.25 ? (gov.corruption - 0.25) * 0.65 : 0;
    const fairnessScore = clamp(
      1 - incomeGini * inequalitySensitivity * (1 - econ.planning * 0.4) - corruptionFairnessPenalty,
      0.1,
      1
    );

    const healthC = w.health * healthScore * 100;
    const incomeC = w.relativeIncome * incomeScore * 100;
    const securityC = w.security * securityScore * 100;
    const freedomC = w.perceivedFreedom * freedomScore * 100;
    const tiesC = w.socialTies * tiesScore * 100;
    const empC = w.employment * employmentScore * 100;
    const relC = w.religiousFit * religiousFit * 100;
    const fairC = w.fairness * fairnessScore * 100;

    const planningDrag =
      econ.planning > 0.65 ? (econ.planning - 0.65) * hCfg.planningFrictionWeight : 0;
    const repressionDrag =
      gov.repression > 0.35 ? (gov.repression - 0.35) * hCfg.repressionDragWeight : 0;
    const corruptionDrag = gov.corruption > 0.3 ? (gov.corruption - 0.3) * 12 : 0;

    const penalty =
      p.hunger * 32 +
      (p.homeless ? 18 : 0) +
      (p.stress > 65 ? (p.stress - 65) * 0.25 : 0) +
      planningDrag +
      repressionDrag +
      corruptionDrag;

    sumHealthC += healthC;
    sumIncomeC += incomeC;
    sumSecurityC += securityC;
    sumFreedomC += freedomC;
    sumTiesC += tiesC;
    sumEmploymentC += empC;
    sumRelFitC += relC;
    sumFairnessC += fairC;
    sumPenalty += penalty;

    const targetHappiness = clamp(
      healthC + incomeC + securityC + freedomC + tiesC + empC + relC + fairC - penalty,
      2,
      98
    );

    p.happiness = clamp(
      hCfg.inertiaWeight * p.happiness + (1 - hCfg.inertiaWeight) * targetHappiness,
      0,
      100
    );
  }

  const n = living.length;
  return {
    healthContrib: Number((sumHealthC / n).toFixed(2)),
    incomeContrib: Number((sumIncomeC / n).toFixed(2)),
    securityContrib: Number((sumSecurityC / n).toFixed(2)),
    freedomContrib: Number((sumFreedomC / n).toFixed(2)),
    tiesContrib: Number((sumTiesC / n).toFixed(2)),
    employmentContrib: Number((sumEmploymentC / n).toFixed(2)),
    religiousFitContrib: Number((sumRelFitC / n).toFixed(2)),
    fairnessContrib: Number((sumFairnessC / n).toFixed(2)),
    penaltyDrag: Number((sumPenalty / n).toFixed(2)),
  };
}

/**
 * Step 14: Internal Migration by Household & Young Adult Emancipation (Section 4.14)
 */
export function runMigrationStep(
  year: number,
  persons: Person[],
  households: Household[],
  city: CityState,
  nextHouseholdIdRef: { value: number },
  logs: SimulationEvent[],
  prng: SeededPRNG,
  econId?: EconomicPresetId
): void {
  const resDistricts: ResidentialDistrictId[] = [
    'center',
    'industrial',
    'popular',
    'upscale',
    'agricultural',
  ];
  const byId = new Map<number, Person>();
  for (const p of persons) {
    if (p.alive) byId.set(p.id, p);
  }

  // First let eligible employed young adults form independent households if capacity exists
  emancipateYoungAdults(year, households, persons, city, nextHouseholdIdRef, prng);

  for (const hh of households) {
    const members = hh.memberIds
      .map((id) => byId.get(id))
      .filter((m): m is Person => Boolean(m));
    if (members.length === 0) continue;

    if (!hh.homeless && !prng.chance(SIMULATION_CONFIG.migration.annualCheckProbability)) {
      continue;
    }

    const head = byId.get(hh.headId) ?? members[0]!;
    const totalIncome = members.reduce((s, m) => s + m.annualIncome, 0);
    const totalWealth = members.reduce((s, m) => s + m.wealth, 0);
    const costIdx = computeLivingCostIndex(city.technology, city.priceIndex, econId);
    const centerIncomeThreshold = 6500 * costIdx;
    const upscaleIncomeThreshold = 32000 * Math.max(costIdx, city.technology * 0.75);
    const upscaleWealthThreshold = 320000 * Math.max(costIdx, city.technology * 0.75);

    let desired: ResidentialDistrictId = hh.district;
    if (head.sector === 'agriculture') {
      desired = 'agricultural';
    } else if (totalIncome >= upscaleIncomeThreshold || totalWealth >= upscaleWealthThreshold) {
      desired = 'upscale';
    } else if (head.sector === 'industry') {
      desired = 'industrial';
    } else if (totalIncome >= centerIncomeThreshold) {
      desired = 'center';
    } else {
      desired = 'popular';
    }

    if (desired === hh.district && !hh.homeless) continue;

    let target: ResidentialDistrictId | null = null;
    const desiredState = city.districts[desired];
    if (desiredState.householdsCount < desiredState.housingCapacity) {
      target = desired;
    } else if (hh.homeless) {
      const available = resDistricts.filter(
        (d) => city.districts[d].householdsCount < city.districts[d].housingCapacity
      );
      if (available.length > 0) {
        target = prng.pick(available);
      }
    }

    if (target && target !== hh.district) {
      const oldDistrict = hh.district;
      city.districts[oldDistrict].householdsCount = Math.max(
        0,
        city.districts[oldDistrict].householdsCount - 1
      );
      city.districts[oldDistrict].residentsCount = Math.max(
        0,
        city.districts[oldDistrict].residentsCount - members.length
      );
      city.districts[target].householdsCount += 1;
      city.districts[target].residentsCount += members.length;

      moveHouseholdToDistrict(hh, target, byId, prng);
      hh.homeless = false;
      for (const m of members) m.homeless = false;

      if (year > 0) {
        logs.push({
          year,
          type: 'migration',
          personId: head.id,
          district: target,
          descriptionPt: `Família de ${head.name} (${members.length} pessoa${members.length > 1 ? 's' : ''}) mudou-se de ${city.districts[oldDistrict].namePt} para ${city.districts[target].namePt}.`,
        });
      }
    }
  }
}
