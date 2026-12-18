import { assignHouseholdTile } from './cityLayout';
import { SIMULATION_CONFIG } from './config';
import type { SeededPRNG } from './prng';
import type {
  CityState,
  Household,
  Person,
  ResidentialDistrictId,
} from './types';

function pickHighestPriorityAdult(members: Person[]): Person {
  const sorted = [...members].sort((a, b) => {
    const scoreA = a.annualIncome + a.wealth * 0.1 - a.birthYear * 10;
    const scoreB = b.annualIncome + b.wealth * 0.1 - b.birthYear * 10;
    return scoreB !== scoreA ? scoreB - scoreA : a.id - b.id;
  });
  return sorted[0]!;
}

/**
 * Builds initial coherent households from the cohort's family links:
 * - Married spouses share one household
 * - Minors (< 18) join their living parent's (or grandparent's) household
 * - Aligns every member's district with their household's district
 */
export function buildInitialHouseholds(
  persons: Person[],
  prng: SeededPRNG
): { households: Household[]; nextHouseholdId: number } {
  const byId = new Map<number, Person>(persons.map((p) => [p.id, p]));
  const parentGroup = new Map<number, number>();

  const find = (id: number): number => {
    let cur = id;
    while (parentGroup.has(cur) && parentGroup.get(cur) !== cur) {
      cur = parentGroup.get(cur)!;
    }
    return cur;
  };
  const union = (a: number, b: number): void => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parentGroup.set(Math.max(ra, rb), Math.min(ra, rb));
  };

  for (const p of persons) {
    parentGroup.set(p.id, p.id);
  }

  // Group married partners
  for (const p of persons) {
    if (p.partnerId !== null && byId.has(p.partnerId)) {
      union(p.id, p.partnerId);
    }
  }

  // Group minors (<18) with parents or grandparent caregivers
  for (const p of persons) {
    const age = -p.birthYear;
    if (age < 18) {
      if (p.parentIds.length > 0) {
        const parent = p.parentIds.map((pid) => byId.get(pid)).find(Boolean);
        if (parent) {
          union(p.id, parent.id);
          continue;
        }
      }
      // Check grandparent or family tie caregiver (e.g. Geeta & Lakshmi, Wu Lan & Xiaoyu)
      const caregiverTie = p.ties.find(
        (t) => t.category === 'family' && byId.has(t.targetId) && -byId.get(t.targetId)!.birthYear >= 18
      );
      if (caregiverTie) {
        union(p.id, caregiverTie.targetId);
      }
    }
  }

  const groups = new Map<number, Person[]>();
  for (const p of persons) {
    const root = find(p.id);
    const arr = groups.get(root);
    if (arr) arr.push(p);
    else groups.set(root, [p]);
  }

  // Ensure every minor (<18) in the initial cohort belongs to an adult-headed household
  // (preferring same region, fewer existing minors, same district/religion, with global fallback)
  const sortedInitialRoots = [...groups.keys()].sort((a, b) => a - b);
  const adultGroupRoots: number[] = [];
  const minorOnlyGroupRoots: number[] = [];
  for (const r of sortedInitialRoots) {
    const members = groups.get(r)!;
    if (members.some((m) => -m.birthYear >= 18)) {
      adultGroupRoots.push(r);
    } else {
      minorOnlyGroupRoots.push(r);
    }
  }

  if (adultGroupRoots.length > 0 && minorOnlyGroupRoots.length > 0) {
    for (const minorRoot of minorOnlyGroupRoots) {
      const minorGroup = groups.get(minorRoot);
      if (!minorGroup || minorGroup.length === 0) continue;
      const leadMinor = minorGroup[0]!;
      const minorIsRural = leadMinor.district === 'agricultural';

      let bestAdultRoot = adultGroupRoots[0]!;
      let bestScore = -Infinity;

      for (const candidateRoot of adultGroupRoots) {
        const resolvedRoot = find(candidateRoot);
        const adultMembers = groups.get(resolvedRoot);
        if (!adultMembers || adultMembers.length === 0) continue;

        const sameRegion = adultMembers.some((m) => m.region === leadMinor.region) ? 1000 : 0;
        const existingMinors = adultMembers.filter((m) => -m.birthYear < 18).length;
        const hasCouple = adultMembers.some((m) => m.partnerId !== null) ? 25 : 0;
        const hasPrimeAdult = adultMembers.some(
          (m) => -m.birthYear >= 22 && -m.birthYear <= 55
        )
          ? 15
          : 0;
        const sameDistrict = adultMembers.some((m) => m.district === leadMinor.district)
          ? 18
          : adultMembers.some((m) => (m.district === 'agricultural') === minorIsRural)
            ? 6
            : 0;
        const sameReligion = adultMembers.some((m) => m.religion === leadMinor.religion) ? 12 : 0;

        const score =
          sameRegion -
          existingMinors * 40 +
          hasCouple +
          hasPrimeAdult +
          sameDistrict +
          sameReligion +
          prng.next() * 0.5;

        if (score > bestScore) {
          bestScore = score;
          bestAdultRoot = resolvedRoot;
        }
      }

      union(minorRoot, bestAdultRoot);
      const mergedRoot = find(bestAdultRoot);
      const existing = groups.get(bestAdultRoot) ?? [];
      groups.delete(minorRoot);
      groups.delete(bestAdultRoot);
      groups.set(mergedRoot, [...existing, ...minorGroup]);
    }
  }

  const households: Household[] = [];
  let nextHouseholdId = 1;

  // Sort roots deterministically
  const sortedRoots = [...groups.keys()].sort((a, b) => a - b);
  for (const root of sortedRoots) {
    const members = groups.get(root)!;
    const adults = members.filter((m) => -m.birthYear >= 18);
    const head = adults.length > 0 ? pickHighestPriorityAdult(adults) : members[0]!;
    const district = head.district;
    const hid = nextHouseholdId++;
    const tile = assignHouseholdTile(district, hid, prng);

    const household: Household = {
      id: hid,
      district,
      memberIds: members.map((m) => m.id),
      headId: head.id,
      homeless: false,
      tileX: tile.tileX,
      tileY: tile.tileY,
    };
    households.push(household);

    for (const m of members) {
      m.householdId = hid;
      m.district = district;
    }
  }

  return { households, nextHouseholdId };
}

/**
 * Syncs district resident/household counts and marks excess households (lowest income+wealth) as homeless.
 */
export function syncDistrictHousingCountsAndHomeless(
  households: Household[],
  persons: Person[],
  city: CityState
): void {
  const byId = new Map<number, Person>();
  for (const p of persons) {
    if (p.alive) byId.set(p.id, p);
  }

  for (const d of Object.values(city.districts)) {
    d.residentsCount = 0;
    d.householdsCount = 0;
  }

  const byDistrict = new Map<ResidentialDistrictId, Household[]>();
  const resIds: ResidentialDistrictId[] = [
    'center',
    'industrial',
    'popular',
    'upscale',
    'agricultural',
  ];
  for (const id of resIds) byDistrict.set(id, []);

  // Prune empty households and count living members
  for (const hh of households) {
    hh.memberIds = hh.memberIds.filter((mid) => byId.has(mid));
    if (hh.memberIds.length === 0) {
      hh.homeless = false;
      continue;
    }
    if (!byId.has(hh.headId)) {
      const members = hh.memberIds.map((id) => byId.get(id)!);
      hh.headId = pickHighestPriorityAdult(members).id;
    }
    city.districts[hh.district].householdsCount += 1;
    city.districts[hh.district].residentsCount += hh.memberIds.length;
    byDistrict.get(hh.district)?.push(hh);
  }

  for (const dId of resIds) {
    const list = byDistrict.get(dId)!;
    const cap = city.districts[dId].housingCapacity;
    if (list.length <= cap) {
      for (const hh of list) {
        hh.homeless = false;
        for (const mid of hh.memberIds) {
          const m = byId.get(mid);
          if (m) {
            m.homeless = false;
            m.district = dId;
          }
        }
      }
    } else {
      // Highest-resource households keep housing first
      list.sort((a, b) => {
        const resA = a.memberIds.reduce((s, id) => {
          const m = byId.get(id)!;
          return s + m.annualIncome + m.wealth * 0.15;
        }, 0);
        const resB = b.memberIds.reduce((s, id) => {
          const m = byId.get(id)!;
          return s + m.annualIncome + m.wealth * 0.15;
        }, 0);
        return resB !== resA ? resB - resA : a.id - b.id;
      });
      for (let i = 0; i < list.length; i++) {
        const isHomeless = i >= cap;
        const hh = list[i]!;
        hh.homeless = isHomeless;
        for (const mid of hh.memberIds) {
          const m = byId.get(mid);
          if (m) {
            m.homeless = isHomeless;
            m.district = dId;
          }
        }
      }
    }
  }
}

export function moveHouseholdToDistrict(
  hh: Household,
  targetDistrict: ResidentialDistrictId,
  personsById: Map<number, Person>,
  prng: SeededPRNG
): void {
  hh.district = targetDistrict;
  const tile = assignHouseholdTile(targetDistrict, hh.id, prng);
  hh.tileX = tile.tileX;
  hh.tileY = tile.tileY;
  for (const mid of hh.memberIds) {
    const m = personsById.get(mid);
    if (m && m.alive) {
      m.district = targetDistrict;
    }
  }
}

export function mergeHouseholdsOnMarriage(
  woman: Person,
  man: Person,
  households: Household[],
  personsById: Map<number, Person>,
  nextHouseholdIdRef: { value: number },
  prng: SeededPRNG,
  hhById?: Map<number, Household>
): void {
  const hhWoman = hhById ? hhById.get(woman.householdId) : households.find((h) => h.id === woman.householdId);
  const hhMan = hhById ? hhById.get(man.householdId) : households.find((h) => h.id === man.householdId);

  // Pick host household (higher income/wealth partner, preferring one with non-adult dependents or larger income)
  const womanScore = woman.annualIncome + woman.wealth * 0.1;
  const manScore = man.annualIncome + man.wealth * 0.1;
  const primary = manScore >= womanScore ? man : woman;
  const secondary = primary.id === man.id ? woman : man;
  const primaryHh = primary.id === man.id ? hhMan : hhWoman;
  const secondaryHh = primary.id === man.id ? hhWoman : hhMan;

  if (primaryHh && secondaryHh && primaryHh.id === secondaryHh.id) return;

  // Check if secondary has minor children who should move together
  const movingMemberIds: number[] = [secondary.id];
  if (secondaryHh) {
    for (const mid of secondaryHh.memberIds) {
      const m = personsById.get(mid);
      if (m && m.alive && m.id !== secondary.id && secondary.childrenIds.includes(m.id)) {
        movingMemberIds.push(m.id);
      }
    }
  }

  if (primaryHh) {
    // Only form brand-new couple household if primary was living as a dependent with parents
    const head = personsById.get(primaryHh.headId);
    const primaryIsAdultChild =
      head && primary.parentIds.includes(head.id) && primaryHh.memberIds.length > 1;

    if (!primaryIsAdultChild) {
      if (secondaryHh) {
        secondaryHh.memberIds = secondaryHh.memberIds.filter((id) => !movingMemberIds.includes(id));
      }
      for (const mid of movingMemberIds) {
        if (!primaryHh.memberIds.includes(mid)) primaryHh.memberIds.push(mid);
        const m = personsById.get(mid);
        if (m) {
          m.householdId = primaryHh.id;
          m.district = primaryHh.district;
        }
      }
      return;
    }
  }

  // Create new nuclear household in primary's district
  const newHid = nextHouseholdIdRef.value++;
  const district = primary.district;
  const tile = assignHouseholdTile(district, newHid, prng);
  if (primaryHh) {
    primaryHh.memberIds = primaryHh.memberIds.filter((id) => id !== primary.id);
  }
  if (secondaryHh) {
    secondaryHh.memberIds = secondaryHh.memberIds.filter((id) => !movingMemberIds.includes(id));
  }
  const newMembers = [primary.id, ...movingMemberIds];
  const newHh: Household = {
    id: newHid,
    district,
    memberIds: newMembers,
    headId: primary.id,
    homeless: false,
    tileX: tile.tileX,
    tileY: tile.tileY,
  };
  households.push(newHh);
  hhById?.set(newHid, newHh);
  for (const mid of newMembers) {
    const m = personsById.get(mid);
    if (m) {
      m.householdId = newHid;
      m.district = district;
    }
  }
}

export function splitHouseholdOnDivorce(
  leavingPartner: Person,
  households: Household[],
  nextHouseholdIdRef: { value: number },
  prng: SeededPRNG,
  hhById?: Map<number, Household>
): void {
  const currentHh = hhById
    ? hhById.get(leavingPartner.householdId)
    : households.find((h) => h.id === leavingPartner.householdId);
  if (currentHh) {
    currentHh.memberIds = currentHh.memberIds.filter((id) => id !== leavingPartner.id);
    if (currentHh.headId === leavingPartner.id && currentHh.memberIds.length > 0) {
      currentHh.headId = currentHh.memberIds[0]!;
    }
  }

  const newHid = nextHouseholdIdRef.value++;
  const tile = assignHouseholdTile(leavingPartner.district, newHid, prng);
  const newHh: Household = {
    id: newHid,
    district: leavingPartner.district,
    memberIds: [leavingPartner.id],
    headId: leavingPartner.id,
    homeless: false,
    tileX: tile.tileX,
    tileY: tile.tileY,
  };
  households.push(newHh);
  hhById?.set(newHid, newHh);
  leavingPartner.householdId = newHid;
}

export function addNewbornToHousehold(
  mother: Person,
  newborn: Person,
  households: Household[],
  hhById?: Map<number, Household>
): void {
  const hh = hhById
    ? hhById.get(mother.householdId)
    : households.find((h) => h.id === mother.householdId);
  if (hh) {
    hh.memberIds.push(newborn.id);
    newborn.householdId = hh.id;
    newborn.district = hh.district;
    newborn.homeless = hh.homeless;
  }
}

/**
 * Handles member death in household: removes member, promotes new head,
 * and transfers orphaned minors (< 18) to a living adult relative or foster household.
 */
export function handleMemberDeathInHousehold(
  year: number,
  deceased: Person,
  households: Household[],
  persons: Person[],
  prng: SeededPRNG,
  livingById?: Map<number, Person>,
  hhById?: Map<number, Household>
): void {
  const hh = hhById
    ? hhById.get(deceased.householdId)
    : households.find((h) => h.id === deceased.householdId);
  if (!hh) return;

  hh.memberIds = hh.memberIds.filter((id) => id !== deceased.id);
  if (hh.memberIds.length === 0) return;

  const byId =
    livingById ?? new Map<number, Person>(persons.filter((p) => p.alive).map((p) => [p.id, p]));
  byId.delete(deceased.id);
  const remaining = hh.memberIds.map((id) => byId.get(id)).filter((p): p is Person => Boolean(p));
  if (remaining.length === 0) {
    hh.memberIds = [];
    return;
  }

  const adultsRemaining = remaining.filter((p) => year - p.birthYear >= 18);
  if (adultsRemaining.length > 0) {
    hh.headId = pickHighestPriorityAdult(adultsRemaining).id;
    return;
  }

  // Only minors remain -> relocate each orphan to a living adult relative or community foster household
  const livingAdults: Person[] = [];
  for (const candidate of byId.values()) {
    if (candidate.alive && year - candidate.birthYear >= 18) {
      livingAdults.push(candidate);
    }
  }
  for (const orphan of remaining) {
    let guardian: Person | undefined;
    // Check parents first, then family ties, then any adult in same district
    for (const pid of orphan.parentIds) {
      const candidate = byId.get(pid);
      if (candidate && year - candidate.birthYear >= 18) {
        guardian = candidate;
        break;
      }
    }
    if (!guardian) {
      const famTie = orphan.ties.find(
        (t) => t.category === 'family' && byId.has(t.targetId) && year - byId.get(t.targetId)!.birthYear >= 18
      );
      if (famTie) guardian = byId.get(famTie.targetId);
    }
    if (!guardian && livingAdults.length > 0) {
      const sameDistAdults = livingAdults.filter((a) => a.district === orphan.district);
      guardian = sameDistAdults.length > 0 ? prng.pick(sameDistAdults) : prng.pick(livingAdults);
    }

    if (guardian) {
      const targetHh = hhById
        ? hhById.get(guardian.householdId)
        : households.find((h) => h.id === guardian.householdId);
      if (targetHh) {
        targetHh.memberIds.push(orphan.id);
        orphan.householdId = targetHh.id;
        orphan.district = targetHh.district;
        orphan.homeless = targetHh.homeless;
        hh.memberIds = hh.memberIds.filter((id) => id !== orphan.id);
      }
    }
  }
}

/**
 * Emancipates employed young adults (>= 22) still living in their parents' household
 * when housing capacity allows.
 */
export function emancipateYoungAdults(
  year: number,
  households: Household[],
  persons: Person[],
  city: CityState,
  nextHouseholdIdRef: { value: number },
  prng: SeededPRNG
): void {
  const byId = new Map<number, Person>(persons.filter((p) => p.alive).map((p) => [p.id, p]));
  const cfg = SIMULATION_CONFIG.households;

  const activeHouseholdsCount = households.filter((h) => h.memberIds.length > 0).length;
  const totalHousingCap =
    city.districts.center.housingCapacity +
    city.districts.industrial.housingCapacity +
    city.districts.popular.housingCapacity +
    city.districts.upscale.housingCapacity +
    city.districts.agricultural.housingCapacity;
  const housingOccupancy = activeHouseholdsCount / Math.max(1, totalHousingCap);
  if (housingOccupancy >= 1.0) return;
  const occupancyMult =
    housingOccupancy > 0.85
      ? Math.max(0.05, Math.min(1, (1.0 - housingOccupancy) / 0.15))
      : 1;

  for (const hh of [...households]) {
    if (hh.memberIds.length <= 1) continue;
    for (const mid of [...hh.memberIds]) {
      if (mid === hh.headId) continue;
      const p = byId.get(mid);
      if (!p || p.partnerId !== null) continue;
      const age = year - p.birthYear;
      if (age < cfg.emancipationAge || !p.employed) continue;

      const distState = city.districts[p.district];
      if (distState.householdsCount >= distState.housingCapacity) continue;
      if (!prng.chance(cfg.emancipationCheckProb * occupancyMult)) continue;

      hh.memberIds = hh.memberIds.filter((id) => id !== p.id);
      const newHid = nextHouseholdIdRef.value++;
      const tile = assignHouseholdTile(p.district, newHid, prng);
      households.push({
        id: newHid,
        district: p.district,
        memberIds: [p.id],
        headId: p.id,
        homeless: false,
        tileX: tile.tileX,
        tileY: tile.tileY,
      });
      p.householdId = newHid;
      distState.householdsCount += 1;
    }
  }
}
