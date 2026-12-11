import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import { loadInitialCohort } from '../src/data/loader';
import type { RawHumanityData } from '../src/data/rawTypes';
import { DISTRICT_LAYOUT } from '../src/engine/cityLayout';
import { runInheritanceStep } from '../src/engine/demography';
import { GOVERNMENT_PRESETS, ECONOMY_PRESETS } from '../src/engine/institutions';
import { SeededPRNG } from '../src/engine/prng';
import { createSimulation, runSimulation } from '../src/engine/simulation';
import { BASELINE_SCENARIO } from '../src/scenarios/presets';

const cohortData = rawData as RawHumanityData;

describe('Households, Spatial Topology & Family Bug Fixes', () => {
  it('repairs Grace Kamau (79) and Njeri Kamau (70) mother-daughter link and places them in the same household', () => {
    const world = loadInitialCohort(cohortData, new SeededPRNG(42));
    const byId = new Map(world.persons.map((p) => [p.id, p]));
    const njeri = byId.get(70)!;
    const grace = byId.get(79)!;

    expect(njeri.parentIds).toContain(79);
    expect(grace.childrenIds).toContain(70);
    expect(njeri.householdId).toBe(grace.householdId);
    expect(njeri.district).toBe(grace.district);
  });

  it('keeps all household members in the same district and within valid 48x32 district bounds', () => {
    const state = runSimulation(cohortData, BASELINE_SCENARIO, 30);
    const byId = new Map(state.persons.map((p) => [p.id, p]));

    for (const hh of state.households) {
      const b = DISTRICT_LAYOUT[hh.district];
      expect(hh.tileX).toBeGreaterThanOrEqual(b.xMin);
      expect(hh.tileX).toBeLessThanOrEqual(b.xMax);
      expect(hh.tileY).toBeGreaterThanOrEqual(b.yMin);
      expect(hh.tileY).toBeLessThanOrEqual(b.yMax);

      for (const mid of hh.memberIds) {
        const m = byId.get(mid);
        if (m && m.alive) {
          expect(m.householdId).toBe(hh.id);
          expect(m.district).toBe(hh.district);
        }
      }
    }
  });

  it('prevents marriages between siblings or close blood relatives over 80 years', () => {
    const state = runSimulation(cohortData, BASELINE_SCENARIO, 80);
    const byId = new Map(state.persons.map((p) => [p.id, p]));

    for (const ev of state.events) {
      if (ev.type === 'marriage' && ev.personId && ev.relatedPersonId) {
        const a = byId.get(ev.personId)!;
        const b = byId.get(ev.relatedPersonId)!;
        expect(a.parentIds.includes(b.id)).toBe(false);
        expect(b.parentIds.includes(a.id)).toBe(false);
        const sharedParents = a.parentIds.filter((pid) => b.parentIds.includes(pid));
        expect(sharedParents).toHaveLength(0);
      }
    }
  });

  it('does not pay inheritance to a divorced ex-spouse', () => {
    const state = createSimulation(cohortData, BASELINE_SCENARIO);
    const budi = state.persons.find((p) => p.id === 44)!;
    const siti = state.persons.find((p) => p.id === 45)!;

    // Simulate prior divorce between Budi & Siti
    budi.maritalStatus = 'divorced';
    siti.maritalStatus = 'divorced';
    budi.partnerId = null;
    siti.partnerId = null;
    budi.wealth = 50000;
    const sitiInitialWealth = siti.wealth;
    const treasuryBefore = state.city.treasury;

    // Budi dies while divorced (no partnerIdAtDeath, no children in JSON)
    budi.alive = false;
    runInheritanceStep(
      [{ person: budi, partnerIdAtDeath: null }],
      state.persons,
      state.city,
      GOVERNMENT_PRESETS.liberal_democracy,
      ECONOMY_PRESETS.mixed_economy
    );

    expect(siti.wealth).toBe(sitiInitialWealth);
    expect(state.city.treasury).toBeGreaterThan(treasuryBefore);
  });
});
