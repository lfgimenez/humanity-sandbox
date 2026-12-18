import { describe, expect, it } from 'vitest';
import rawCohort from '../humanidade_100.json';
import { loadInitialCohort } from '../src/data/loader';
import { areCloseBloodRelatives } from '../src/engine/demography';
import { GOVERNMENT_PRESETS } from '../src/engine/institutions';
import { computeTotalFertilityRate } from '../src/engine/metrics';
import { SeededPRNG } from '../src/engine/prng';
import { createSimulation } from '../src/engine/simulation';
import type { RawHumanityData } from '../src/data/rawTypes';
import { SCENARIO_PRESETS, createScenario } from '../src/scenarios/presets';

const cohortData = rawCohort as RawHumanityData;

describe('Pacote C — Demografia sem termostato', () => {
  describe('M-07: estrutura familiar coerente na coorte inicial e TFR invariante no Ano 0', () => {
    it('aloca todo menor de 18 anos em domicílio com adulto e evita domicílios chefiados por menores', () => {
      const world = loadInitialCohort(cohortData, new SeededPRNG(42));
      const personById = new Map(world.persons.map((p) => [p.id, p]));
      const householdById = new Map(world.households.map((h) => [h.id, h]));

      expect(world.households.length).toBeGreaterThan(0);

      for (const hh of world.households) {
        const head = personById.get(hh.headId);
        expect(head).toBeDefined();
        expect(-head!.birthYear).toBeGreaterThanOrEqual(18);
        const hasAdult = hh.memberIds.some((mid) => {
          const m = personById.get(mid);
          return m !== undefined && -m.birthYear >= 18;
        });
        expect(hasAdult).toBe(true);
      }

      const minors = world.persons.filter((p) => -p.birthYear < 18);
      expect(minors.length).toBe(26);
      for (const minor of minors) {
        const hh = householdById.get(minor.householdId);
        expect(hh).toBeDefined();
        expect(hh!.memberIds).toContain(minor.id);
        const adultsInHh = hh!.memberIds
          .map((id) => personById.get(id)!)
          .filter((m) => -m.birthYear >= 18);
        expect(adultsInHh.length).toBeGreaterThanOrEqual(1);
      }

      // Oceania tem apenas Kila Kaupa (menor) na coorte inicial e precisa do fallback adulto
      const kila = personById.get(100)!;
      const kilaHh = householdById.get(kila.householdId)!;
      const kilaHead = personById.get(kilaHh.headId)!;
      expect(-kilaHead.birthYear).toBeGreaterThanOrEqual(18);
    });

    it('emparelha adultos de 20 a 50 anos até ~60% em união sem unir parentes próximos ou viúvas', () => {
      const world = loadInitialCohort(cohortData, new SeededPRNG(42));
      const byId = new Map(world.persons.map((p) => [p.id, p]));
      const adults20to50 = world.persons.filter((p) => -p.birthYear >= 20 && -p.birthYear <= 50);
      const partnered = adults20to50.filter((p) => p.partnerId !== null && p.maritalStatus === 'married');
      const unionRate = partnered.length / adults20to50.length;

      expect(unionRate).toBeGreaterThanOrEqual(0.54);
      expect(unionRate).toBeLessThanOrEqual(0.66);

      for (const p of world.persons) {
        if (p.partnerId !== null) {
          const partner = byId.get(p.partnerId);
          expect(partner).toBeDefined();
          expect(partner!.partnerId).toBe(p.id);
          expect(p.householdId).toBe(partner!.householdId);
          expect(areCloseBloodRelatives(p, partner!)).toBe(false);
        }
      }

      // Preserva viúvos explícitos na coorte original
      for (const wid of [5, 24, 38, 89]) {
        const w = byId.get(wid)!;
        if (w.maritalStatus === 'widowed') {
          expect(w.partnerId).toBeNull();
        }
      }
    });

    it('faz menores de 18 anos começarem com renda zero e patrimônio zero', () => {
      const world = loadInitialCohort(cohortData, new SeededPRNG(42));
      const minorsInCohort = world.persons.filter((p) => -p.birthYear < 18);
      for (const m of minorsInCohort) {
        expect(m.annualIncome).toBe(0);
        expect(m.wealth).toBe(0);
        expect(m.employed).toBe(false);
      }

      const sim = createSimulation(cohortData, createScenario({ ...SCENARIO_PRESETS.baseline!, seed: 42 }));
      const minorsAtYear0 = sim.persons.filter((p) => 0 - p.birthYear < 18);
      for (const m of minorsAtYear0) {
        expect(m.annualIncome).toBe(0);
        expect(m.wealth).toBe(0);
      }
    });

    it('remove interpolação da prevalência de união entre anos 0 e 5 e torna TFR do Ano 0 idêntica entre regimes', () => {
      const world = loadInitialCohort(cohortData, new SeededPRNG(42));
      // Desfaz uniões artificialmente para testar ausência de interpolação entre Ano 5 e Ano 6
      const unpartneredPersons = world.persons.map((p) => ({
        ...p,
        partnerId: null,
        maritalStatus: 'single' as const,
      }));
      const tfrYear1Unpartnered = computeTotalFertilityRate(
        1,
        unpartneredPersons,
        world.households,
        world.city,
        GOVERNMENT_PRESETS.liberal_democracy
      );
      const tfrYear6Unpartnered = computeTotalFertilityRate(
        6,
        unpartneredPersons,
        world.households,
        world.city,
        GOVERNMENT_PRESETS.liberal_democracy
      );
      // Como todas têm exatamente 1 ano mais velhas em t=1 vs t=6? Não: passamos birthYear deslocado ou comparamos ano 5 vs ano 6 com as mesmas idades!
      const shiftedForY5 = unpartneredPersons.map((p) => ({ ...p, birthYear: p.birthYear + 5 }));
      const shiftedForY6 = unpartneredPersons.map((p) => ({ ...p, birthYear: p.birthYear + 6 }));
      const tfrY5SameAges = computeTotalFertilityRate(
        5,
        shiftedForY5,
        world.households,
        world.city,
        GOVERNMENT_PRESETS.liberal_democracy
      );
      const tfrY6SameAges = computeTotalFertilityRate(
        6,
        shiftedForY6,
        world.households,
        world.city,
        GOVERNMENT_PRESETS.liberal_democracy
      );
      expect(tfrY5SameAges).toBeCloseTo(tfrY6SameAges, 6);
      void tfrYear1Unpartnered;
      void tfrYear6Unpartnered;

      const presetsToCompare = [
        'baseline',
        'social_democracy',
        'technocracy',
        'theocracy',
        'anarchy',
        'totalitarian_dictatorship',
        'utopian_communism',
      ];
      const y0Tfrs = presetsToCompare.map((id) => {
        const sim = createSimulation(cohortData, createScenario({ ...SCENARIO_PRESETS[id]!, seed: 42 }));
        return { id, tfr: sim.metrics[0]!.totalFertilityRate };
      });
      const expectedY0Tfr = y0Tfrs[0]!.tfr;
      for (const entry of y0Tfrs) {
        expect(entry.tfr, `${entry.id} Ano 0 TFR divergente`).toBe(expectedY0Tfr);
      }
    });
  });
});
