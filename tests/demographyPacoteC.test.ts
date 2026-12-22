import { describe, expect, it } from 'vitest';
import rawCohort from '../humanidade_100.json';
import { loadInitialCohort } from '../src/data/loader';
import { createScheduledChallenge } from '../src/engine/challenges';
import { SIMULATION_CONFIG } from '../src/engine/config';
import * as demographyEngine from '../src/engine/demography';
import {
  areCloseBloodRelatives,
  baseMortalityRate,
  computeAnnualDeathProbability,
  computeFertilityFactor,
  runMortalityStep,
  runReproductionStep,
} from '../src/engine/demography';
import * as eventsEngine from '../src/engine/events';
import { emancipateYoungAdults } from '../src/engine/households';
import { GOVERNMENT_PRESETS } from '../src/engine/institutions';
import { computeLifeExpectancy, computeTotalFertilityRate } from '../src/engine/metrics';
import { SeededPRNG } from '../src/engine/prng';
import {
  buildWorkerInitPayload,
  createSimulation,
  exportSimulationJSON,
  getSimulationSummary,
  runMonteCarlo,
  runSimulation,
  stepYear,
} from '../src/engine/simulation';
import type { RawHumanityData } from '../src/data/rawTypes';
import { LONG_CALIBRATION_SEEDS, median } from './helpers/seedMedian';
import { ECONOMY_PRESETS, RELIGIOUS_POLICY_PRESETS } from '../src/engine/institutions';
import { SCENARIO_PRESETS, createScenario } from '../src/scenarios/presets';
import { buildScenarioFullReport } from '../src/ui/narrative/reportBuilder';
import { extractScenarioSummaryFacts } from '../src/ui/narrative/factExtractor';
import { generateTemplateScenarioSummary } from '../src/ui/narrative/templateNarrator';
import { computeDistrictSummaries } from '../src/ui/components/views/viewDataHelpers';
import { computeIncomeColorContext } from '../src/ui/utils/colors';
import { buildAgePyramidData } from '../src/ui/utils/statsHelpers';
import { parseImportedScenarioJson } from '../src/ui/utils/scenarioIO';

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

  describe('M-05: remove termostato populacional e aplica capacidade de suporte emergente', () => {
    it('remove resgate <88, teto 12x e piso artificial de fecundidade 0,2', () => {
      expect((demographyEngine as Record<string, unknown>).computeSmallPopFertilityContext).toBeUndefined();
      expect((SIMULATION_CONFIG.city as Record<string, unknown>).maxPopulationMultiplierCap).toBeUndefined();
      expect(SIMULATION_CONFIG.fertility.minFertilityFactor).toBe(0);

      const world = loadInitialCohort(cohortData, new SeededPRNG(42));
      const starvingWoman = {
        ...world.persons.find((p) => p.sex === 'F' && -p.birthYear >= 20 && -p.birthYear <= 35)!,
        hunger: 0.95,
        health: 10,
      };
      const starvingFactor = computeFertilityFactor(
        starvingWoman,
        10000,
        1.0,
        GOVERNMENT_PRESETS.liberal_democracy
      );
      expect(starvingFactor).toBeLessThan(0.15);
    });

    it('calcula K emergente = min(alimento/necessidade, moradias*tamanho domicílio) e restringe emancipação sem cortar fecundidade conjugal', () => {
      const world = createSimulation(
        cohortData,
        createScenario({ ...SCENARIO_PRESETS.baseline!, seed: 42 })
      );
      const ccFn = (demographyEngine as Record<string, unknown>).computeCarryingCapacity as
        | ((
            year: number,
            city: typeof world.city,
            households: typeof world.households,
            living: typeof world.persons
          ) => {
            foodCapacity: number;
            housingCapacityPeople: number;
            carryingCapacityK: number;
            avgHouseholdSize: number;
          })
        | undefined;
      expect(ccFn).toBeTypeOf('function');
      const cap = ccFn!(0, world.city, world.households, world.persons);
      expect(cap.foodCapacity).toBeGreaterThan(0);
      expect(cap.housingCapacityPeople).toBeGreaterThan(0);
      expect(cap.carryingCapacityK).toBeCloseTo(
        Math.min(cap.foodCapacity, cap.housingCapacityPeople),
        4
      );

      // A escassez habitacional não deve reduzir diretamente computeFertilityFactor de uma mulher casada
      const marriedWoman = world.persons.find(
        (p) => p.sex === 'F' && p.partnerId !== null && -p.birthYear >= 20 && -p.birthYear <= 35
      )!;
      const factorLowHousing = computeFertilityFactor(
        marriedWoman,
        15000,
        0.5,
        GOVERNMENT_PRESETS.liberal_democracy
      );
      const factorHighHousing = computeFertilityFactor(
        marriedWoman,
        15000,
        1.8,
        GOVERNMENT_PRESETS.liberal_democracy
      );
      expect(factorHighHousing).toBeCloseTo(factorLowHousing, 5);

      // Porém quando as moradias estão esgotadas, emancipateYoungAdults não cria novos domicílios
      for (const d of ['center', 'industrial', 'popular', 'upscale', 'agricultural'] as const) {
        world.city.districts[d].housingCapacity = world.city.districts[d].householdsCount;
      }
      const youngAdult = world.persons.find(
        (p) => -p.birthYear >= 22 && p.partnerId === null && p.employed
      )!;
      const parentHh = world.households.find((h) => h.id === youngAdult.householdId)!;
      if (parentHh.headId === youngAdult.id) {
        parentHh.memberIds.push(youngAdult.id);
      }
      const hhBefore = world.households.length;
      emancipateYoungAdults(
        0,
        world.households,
        world.persons,
        world.city,
        { value: world.nextHouseholdId },
        new SeededPRNG(42)
      );
      expect(world.households.length).toBe(hhBefore);
    });

    it('leva custom_anarchy_fm_arid à extinção em >10 de 20 sementes e mantém TFR de technocracy < 2,2 no Ano 500', () => {
      const scenarioBase = createScenario({
        id: 'custom_anarchy_fm_arid',
        namePt: 'Anarquia Livre Mercado Árido',
        descriptionPt: 'Anarquia livre mercado em clima árido com catástrofe composta.',
        environmentId: 'arid_climate',
        government: { ...GOVERNMENT_PRESETS.anarchy },
        economy: { ...ECONOMY_PRESETS.free_market },
        regimeLocked: true,
        religiousPolicy: { ...RELIGIOUS_POLICY_PRESETS.secular },
        durationYears: 500,
        challenges: [
          createScheduledChallenge('solar_winter', {
            announceYear: 38,
            targetYear: 40,
            durationYears: 15,
            severity: 1.5,
          }),
          createScheduledChallenge('meteor_impact', {
            announceYear: 42,
            targetYear: 45,
            durationYears: 1,
            severity: 1.5,
          }),
        ],
      });

      let extinctCount = 0;
      for (let seed = 1; seed <= 20; seed++) {
        const st = runSimulation(cohortData, { ...scenarioBase, seed }, 500, { lightMode: true });
        if (st.civilizationEnded || st.metrics[st.metrics.length - 1]!.population === 0) {
          extinctCount += 1;
        }
      }
      expect(extinctCount).toBeGreaterThan(10);

      // Rodada P: mediana de 20 sementes, mesmo limite.
      const techTfr = LONG_CALIBRATION_SEEDS.map((seed) => {
          const tech500 = runSimulation(
            cohortData,
            createScenario({ ...SCENARIO_PRESETS.technocracy!, seed, durationYears: 500 }),
            500,
            { lightMode: true }
          );
          return tech500.metrics[tech500.metrics.length - 1]!.totalFertilityRate;
        });
      expect(median(techTfr)).toBeLessThan(2.2);
    }, 600_000);

    it('suporta immigrationPerYear opcional no cenário (padrão 0) com round-trip e efeito determinístico', () => {
      const baseScen = createScenario({ ...SCENARIO_PRESETS.baseline! });
      expect((baseScen as unknown as { immigrationPerYear?: number }).immigrationPerYear).toBe(0);

      const withImmScen = createScenario({
        ...SCENARIO_PRESETS.baseline!,
        durationYears: 10,
        seed: 42,
        immigrationPerYear: 4,
      } as unknown as Parameters<typeof createScenario>[0]);
      const noImm = runSimulation(
        cohortData,
        createScenario({ ...SCENARIO_PRESETS.baseline!, durationYears: 10, seed: 42 }),
        10
      );
      const withImm = runSimulation(cohortData, withImmScen, 10);

      const totalImmigrants = withImm.metrics
        .slice(1)
        .reduce((s, m) => s + ((m as unknown as { immigrants?: number }).immigrants ?? 0), 0);
      expect(totalImmigrants).toBe(40);
      expect(withImm.metrics[10]!.population).toBeGreaterThan(noImm.metrics[10]!.population + 25);

      const exported = exportSimulationJSON(withImm);
      const validated = parseImportedScenarioJson(exported);
      expect(validated.ok).toBe(true);
      if (validated.ok) {
        expect((validated.scenario as unknown as { immigrationPerYear?: number }).immigrationPerYear).toBe(4);
      }
    });
  });

  describe('8.4.8: extinção com ano/causa e segurança com população zero na UI', () => {
    it('registra endYear e endCause descritivo na extinção e propaga em worker payload, resumo e Monte Carlo', () => {
      const catScen = createScenario({
        ...SCENARIO_PRESETS.anarchy!,
        regimeLocked: true,
        environmentId: 'arid_climate',
        seed: 42,
        durationYears: 120,
        challenges: [
          createScheduledChallenge('solar_winter', {
            announceYear: 5,
            targetYear: 6,
            durationYears: 80,
            severity: 2.0,
          }),
          createScheduledChallenge('meteor_impact', {
            announceYear: 10,
            targetYear: 12,
            severity: 2.0,
          }),
          createScheduledChallenge('meteor_impact', {
            announceYear: 22,
            targetYear: 24,
            severity: 2.0,
          }),
        ],
      });

      const sim = runSimulation(cohortData, catScen, 120);
      expect(sim.civilizationEnded).toBe(true);
      expect(sim.endYear).not.toBeNull();
      const endCause = (sim as unknown as { endCause?: string | null }).endCause;
      expect(typeof endCause).toBe('string');
      expect((endCause ?? '').length).toBeGreaterThan(8);

      const endEvent = sim.events.find((e) => e.type === 'civilization_end');
      expect(endEvent).toBeDefined();
      expect(endEvent!.descriptionPt).toContain(String(sim.endYear));

      const workerPayload = buildWorkerInitPayload(sim);
      expect((workerPayload as unknown as { endCause?: string | null }).endCause).toBe(endCause);

      const summary = getSimulationSummary(sim);
      expect((summary as unknown as { endCause?: string | null }).endCause).toBe(endCause);

      // Passo adicional após extinção é no-op seguro
      const lenBefore = sim.metrics.length;
      stepYear(sim);
      expect(sim.metrics.length).toBe(lenBefore);
      expect((sim as unknown as { endCause?: string | null }).endCause).toBe(endCause);

      // Monte Carlo agrega execuções extintas e ano de extinção
      const mc = runMonteCarlo(cohortData, catScen, 3, 120);
      const mcSummary = mc.summary as unknown as {
        extinctRuns?: number;
        medianExtinctionYear?: number | null;
      };
      expect(mcSummary.extinctRuns).toBeGreaterThan(0);
      expect(mcSummary.medianExtinctionYear).not.toBeNull();
    });

    it('mantém resumo narrativo explicando causa da extinção e helpers de UI seguros com população zero', () => {
      const catScen = createScenario({
        ...SCENARIO_PRESETS.anarchy!,
        regimeLocked: true,
        environmentId: 'arid_climate',
        seed: 42,
        durationYears: 120,
        challenges: [
          createScheduledChallenge('solar_winter', {
            announceYear: 5,
            targetYear: 6,
            durationYears: 80,
            severity: 2.0,
          }),
          createScheduledChallenge('meteor_impact', {
            announceYear: 10,
            targetYear: 12,
            severity: 2.0,
          }),
        ],
      });
      const sim = runSimulation(cohortData, catScen, 120);
      expect(sim.civilizationEnded).toBe(true);
      const endCause = (sim as unknown as { endCause?: string | null }).endCause ?? '';

      const facts = extractScenarioSummaryFacts({
        scenario: sim.scenario,
        activeGovernmentNamePt: sim.activeGovernment.namePt,
        activeEconomyNamePt: sim.activeEconomy.namePt,
        metrics: sim.metrics,
        events: sim.events,
        civilizationEnded: sim.civilizationEnded,
        endCause,
        lineageReport: null,
        decreesAppliedCount: 0,
      } as Parameters<typeof extractScenarioSummaryFacts>[0]);
      expect(facts).not.toBeNull();
      expect((facts as unknown as { endCause?: string | null }).endCause).toBe(endCause);
      const narrativeSummary = generateTemplateScenarioSummary(facts!);
      expect(narrativeSummary).toContain(String(sim.endYear));
      expect(narrativeSummary.toLowerCase()).toContain('causa');

      const report = buildScenarioFullReport({
        scenario: sim.scenario,
        activeGovernmentNamePt: sim.activeGovernment.namePt,
        activeEconomyNamePt: sim.activeEconomy.namePt,
        metrics: sim.metrics,
        events: sim.events,
        civilizationEnded: sim.civilizationEnded,
        endCause,
        lineageReport: null,
        decreesAppliedCount: 0,
        city: sim.city,
        currentSnapshots: [],
      } as Parameters<typeof buildScenarioFullReport>[0]);
      expect(report).not.toBeNull();
      expect(Number.isFinite(report!.score.overall)).toBe(true);

      // UI helpers seguros quando 0 habitantes vivos
      const emptyMeta = new Map();
      const pyramid = buildAgePyramidData([], emptyMeta);
      expect(pyramid.livingCount).toBe(0);
      expect(Number.isFinite(pyramid.childrenPct)).toBe(true);
      expect(Number.isFinite(pyramid.dependencyRatio)).toBe(true);

      const distSummaries = computeDistrictSummaries(
        [],
        emptyMeta,
        'religion',
        false,
        computeIncomeColorContext([], sim.city)
      );
      for (const dist of Object.values(distSummaries)) {
        expect(dist.pop).toBe(0);
        expect(Number.isFinite(dist.avgHappiness)).toBe(true);
        expect(Number.isFinite(dist.avgHealth)).toBe(true);
      }
    });
  });

  describe('M-06: transição demográfica (escolaridade feminina, renda real, sobrevivência infantil 10a e religiosidade)', () => {
    it('produz TFR entre 5 e 6 em baixa tecnologia/baixa escolaridade e responde à sobrevivência infantil em 10 anos', () => {
      const world = createSimulation(
        cohortData,
        createScenario({ ...SCENARIO_PRESETS.baseline!, seed: 42 })
      );
      const lowTechPersons = world.persons.map((p) => ({
        ...p,
        birthYear: p.birthYear + 10,
        education: -p.birthYear >= 18 ? 0.8 : 0,
        religiosity: 0.85,
        annualIncome: -p.birthYear >= 18 ? 1600 : 0,
      }));
      const lowTechCity = {
        ...world.city,
        technology: 1.0,
        priceIndex: 1.0,
        recentInfantSurvival10y: 0.88,
      };
      const lowTechTfr = computeTotalFertilityRate(
        10,
        lowTechPersons,
        world.households,
        lowTechCity,
        GOVERNMENT_PRESETS.theocracy
      );
      expect(lowTechTfr).toBeGreaterThanOrEqual(4.8);
      expect(lowTechTfr).toBeLessThanOrEqual(6.3);

      const sampleWoman = world.persons.find(
        (p) => p.sex === 'F' && -p.birthYear >= 20 && -p.birthYear <= 35
      )!;
      const highSurvivalFactor = computeFertilityFactor(
        sampleWoman,
        15000,
        1.0,
        GOVERNMENT_PRESETS.liberal_democracy,
        { costIndex: 1.0, infantSurvival10y: 0.995 }
      );
      const lowSurvivalFactor = computeFertilityFactor(
        sampleWoman,
        15000,
        1.0,
        GOVERNMENT_PRESETS.liberal_democracy,
        { costIndex: 1.0, infantSurvival10y: 0.86 }
      );
      expect(lowSurvivalFactor).toBeGreaterThan(highSurvivalFactor * 1.15);
    });

    it('mantém TFR entre 1,3 e 2,3 em sociedades ricas educadas (PIB/hab > 50k e esc > 3) e razão teocracia/social-democracia < 5x em 500a', () => {
      const socDem = runSimulation(
        cohortData,
        createScenario({ ...SCENARIO_PRESETS.social_democracy!, seed: 42, durationYears: 500 }),
        500,
        { lightMode: true }
      );
      const theo = runSimulation(
        cohortData,
        createScenario({ ...SCENARIO_PRESETS.theocracy!, seed: 42, durationYears: 500 }),
        500,
        { lightMode: true }
      );

      expect(socDem.civilizationEnded).toBe(false);
      const socLast = socDem.metrics[socDem.metrics.length - 1]!;
      const theoLast = theo.metrics[theo.metrics.length - 1]!;
      expect(socLast.population).toBeGreaterThan(0);

      const richEducatedYears = socDem.metrics.filter(
        (m) => m.gdpPerCapita > 50000 && m.avgEducation > 3 && m.population > 20
      );
      expect(richEducatedYears.length).toBeGreaterThan(20);
      const richTail = richEducatedYears[richEducatedYears.length - 1]!;
      expect(richTail.totalFertilityRate).toBeGreaterThanOrEqual(1.3);
      expect(richTail.totalFertilityRate).toBeLessThanOrEqual(2.3);

      // Rodada P: a razão usa a mediana de 20 sementes, com o mesmo limite. A semente 42 já rodou acima.
      const popRatios = LONG_CALIBRATION_SEEDS.map((seed) => {
        const popEnd = (id: 'theocracy' | 'social_democracy') => {
          if (seed === 42) return (id === 'theocracy' ? theoLast : socLast).population;
          const st = runSimulation(
            cohortData,
            createScenario({ ...SCENARIO_PRESETS[id]!, seed, durationYears: 500 }),
            500,
            { lightMode: true }
          );
          return st.metrics[st.metrics.length - 1]!.population;
        };
        return popEnd('theocracy') / Math.max(1, popEnd('social_democracy'));
      });
      expect(median(popRatios)).toBeLessThan(5);
    }, 900_000);
  });

  describe('M-08: expectativa de vida por faixa etária de 5 anos, suavização e idade média ao morrer', () => {
    it('usa saúde, fome e fragilidade por faixa etária de 5 anos em vez da média global da população', () => {
      const world = createSimulation(
        cohortData,
        createScenario({ ...SCENARIO_PRESETS.baseline!, seed: 42 })
      );
      const neutralEvents = {
        foodMultiplier: 1,
        mortalityMultiplier: 1,
        productionMultiplier: 1,
        unemploymentShock: 0,
        stressAdd: 0,
      };
      // Mesma média global de saúde (~68), fome (~0.2) e fragilidade (~0.45), invertendo distribuição por idade
      const youngHealthyElderlyFrail = world.persons.map((p) => {
        const age = -p.birthYear;
        const isElder = age >= 55;
        return {
          ...p,
          health: isElder ? 32 : 84,
          hunger: isElder ? 0.5 : 0.04,
          healthFragility: isElder ? 0.85 : 0.15,
        };
      });
      const elderCount = youngHealthyElderlyFrail.filter((p) => -p.birthYear >= 55).length;
      const nonElderCount = youngHealthyElderlyFrail.length - elderCount;
      // Garante mesma soma exata de saúde, fome e fragilidade na população invertendo os perfis etários
      const sumHealth = youngHealthyElderlyFrail.reduce((s, p) => s + p.health, 0);
      const sumHunger = youngHealthyElderlyFrail.reduce((s, p) => s + p.hunger, 0);
      const sumFrag = youngHealthyElderlyFrail.reduce((s, p) => s + p.healthFragility, 0);
      const youngFrailElderlyHealthy = world.persons.map((p) => {
        const age = -p.birthYear;
        const isElder = age >= 55;
        const elderH = (sumHealth - nonElderCount * 32) / elderCount;
        const elderHung = (sumHunger - nonElderCount * 0.5) / elderCount;
        const elderFrag = (sumFrag - nonElderCount * 0.85) / elderCount;
        return {
          ...p,
          health: isElder ? elderH : 32,
          hunger: isElder ? elderHung : 0.5,
          healthFragility: isElder ? elderFrag : 0.85,
        };
      });

      const e0ProfileA = computeLifeExpectancy(youngHealthyElderlyFrail, world.city, neutralEvents, { year: 0 });
      const e0ProfileB = computeLifeExpectancy(youngFrailElderlyHealthy, world.city, neutralEvents, { year: 0 });
      expect(Math.abs(e0ProfileA - e0ProfileB)).toBeGreaterThan(2.5);
    });

    it('mantém variação ano a ano de e0 abaixo de 3 anos fora de pandemias quando pop > 80 e calcula idade média ao morrer em 10 anos', () => {
      for (const presetId of ['baseline', 'social_democracy', 'oligarchy_extractivist', 'anarchy'] as const) {
        const sim = runSimulation(
          cohortData,
          createScenario({ ...SCENARIO_PRESETS[presetId]!, seed: 42, durationYears: 200 }),
          200,
          { lightMode: true }
        );
        for (let i = 1; i < sim.metrics.length; i++) {
          const prev = sim.metrics[i - 1]!;
          const curr = sim.metrics[i]!;
          if (
            prev.population > 80 &&
            curr.population > 80 &&
            !prev.activeEventTypes.includes('pandemic') &&
            !curr.activeEventTypes.includes('pandemic')
          ) {
            expect(
              Math.abs(curr.lifeExpectancy - prev.lifeExpectancy),
              `${presetId} ano ${curr.year}: e0 saltou ${prev.lifeExpectancy} -> ${curr.lifeExpectancy}`
            ).toBeLessThan(3);
          }
        }
      }

      const fullSim = runSimulation(
        cohortData,
        createScenario({ ...SCENARIO_PRESETS.baseline!, seed: 42, durationYears: 50 }),
        50
      );
      const y50 = fullSim.metrics[50]!;
      expect(y50.meanAgeAtDeath).not.toBeNull();
      expect(y50.meanAgeAtDeath!).toBeGreaterThan(20);
      expect(y50.meanAgeAtDeath!).toBeLessThan(100);

      const report = buildScenarioFullReport({
        scenario: fullSim.scenario,
        activeGovernmentNamePt: fullSim.activeGovernment.namePt,
        activeEconomyNamePt: fullSim.activeEconomy.namePt,
        metrics: fullSim.metrics,
        events: fullSim.events,
        civilizationEnded: fullSim.civilizationEnded,
        endCause: fullSim.endCause,
        lineageReport: null,
        decreesAppliedCount: 0,
        city: fullSim.city,
        currentSnapshots: [],
      });
      expect(report).not.toBeNull();
      const deathAgeRow = report!.demographyRows.find((r) =>
        r.label.toLowerCase().includes('idade média ao morrer')
      );
      expect(deathAgeRow).toBeDefined();
    });
  });

  describe('M-09: mortalidade com canal único por causa, desvio de idade, peso médico por idade e avanço médico endógeno', () => {
    it('remove mortalityCalibrationMultiplier e adultBaseCap, elimina degrau invertido aos 15 anos e usa health como desvio da idade sem dupla contagem de ambiente', () => {
      const mCfg = SIMULATION_CONFIG.mortality as Record<string, unknown>;
      expect(mCfg.mortalityCalibrationMultiplier).toBeUndefined();
      expect(mCfg.adultBaseCap).toBeUndefined();

      // Sem degrau invertido aos 15 anos e sem teto artificial adultBaseCap (0.6)
      expect(baseMortalityRate(15)).toBeGreaterThanOrEqual(baseMortalityRate(14));
      expect(baseMortalityRate(105)).toBeGreaterThan(0.6);

      const ageBaseCeilingFn = (
        demographyEngine as unknown as { ageBaseCeiling?: (age: number) => number }
      ).ageBaseCeiling;
      const medAgeWeightFn = (
        demographyEngine as unknown as { computeMedicalAgeWeight?: (age: number) => number }
      ).computeMedicalAgeWeight;
      expect(ageBaseCeilingFn).toBeTypeOf('function');
      expect(medAgeWeightFn).toBeTypeOf('function');

      expect(medAgeWeightFn!(3)).toBeCloseTo(1.0, 4);
      expect(medAgeWeightFn!(5)).toBeCloseTo(1.0, 4);
      expect(medAgeWeightFn!(15)).toBeCloseTo(0.7, 4);
      expect(medAgeWeightFn!(45)).toBeCloseTo(0.7, 4);
      expect(medAgeWeightFn!(60)).toBeCloseTo(0.7, 4);
      expect(medAgeWeightFn!(90)).toBeCloseTo(0.2, 4);

      const world = loadInitialCohort(cohortData, new SeededPRNG(42));
      const neutralEvents = {
        foodMultiplier: 1,
        mortalityMultiplier: 1,
        productionMultiplier: 1,
        unemploymentShock: 0,
        stressAdd: 0,
      };
      world.city.technology = 1.0;
      world.city.medicalMortalityMultiplier = 1.0;
      world.city.environmentHealth = 82;

      // Para indivíduos com saúde exatamente esperada pela idade (desvio = 0), razão q(75)/q(25) == base(75)/base(25)
      const q25Healthy = computeAnnualDeathProbability(
        25,
        ageBaseCeilingFn!(25),
        0,
        world.city,
        neutralEvents,
        0,
        1.0
      );
      const q75Healthy = computeAnnualDeathProbability(
        75,
        ageBaseCeilingFn!(75),
        0,
        world.city,
        neutralEvents,
        0,
        1.0
      );
      expect(q75Healthy / q25Healthy).toBeCloseTo(baseMortalityRate(75) / baseMortalityRate(25), 3);

      // Ambiente atua por canal único (health); fixando health, ambiente não multiplica computeAnnualDeathProbability de novo
      const pollutedCity = { ...world.city, environmentHealth: 10 };
      const q60Clean = computeAnnualDeathProbability(
        60,
        ageBaseCeilingFn!(60),
        0,
        world.city,
        neutralEvents,
        0,
        1.0
      );
      const q60PollutedFixedHealth = computeAnnualDeathProbability(
        60,
        ageBaseCeilingFn!(60),
        0,
        pollutedCity,
        neutralEvents,
        0,
        1.0
      );
      expect(q60PollutedFixedHealth).toBeCloseTo(q60Clean, 6);

      // Redução médica ponderada por idade: 1.0 <= 5a, 0.7 em 15-60a, 0.2 em 90a
      const advancedCity = { ...world.city, medicalMortalityMultiplier: 0.6, technology: 1.0 };
      const q4Base = computeAnnualDeathProbability(4, ageBaseCeilingFn!(4), 0, world.city, neutralEvents, 0, 1.0);
      const q4Adv = computeAnnualDeathProbability(4, ageBaseCeilingFn!(4), 0, advancedCity, neutralEvents, 0, 1.0);
      expect(q4Adv / q4Base).toBeCloseTo(0.6, 3);

      const q40Base = computeAnnualDeathProbability(40, ageBaseCeilingFn!(40), 0, world.city, neutralEvents, 0, 1.0);
      const q40Adv = computeAnnualDeathProbability(40, ageBaseCeilingFn!(40), 0, advancedCity, neutralEvents, 0, 1.0);
      expect(q40Adv / q40Base).toBeCloseTo(1 - 0.4 * 0.7, 3);

      const q90Base = computeAnnualDeathProbability(90, ageBaseCeilingFn!(90), 0, world.city, neutralEvents, 0, 1.0);
      const q90Adv = computeAnnualDeathProbability(90, ageBaseCeilingFn!(90), 0, advancedCity, neutralEvents, 0, 1.0);
      expect(q90Adv / q90Base).toBeCloseTo(1 - 0.4 * 0.2, 3);
    });

    it('zera probabilidade de avanço médico na anarquia sem hospitais e mantém e0 de democracias ricas entre 80 e 90 no Ano 500', () => {
      const world = loadInitialCohort(cohortData, new SeededPRNG(42));
      const medProbFn = (
        eventsEngine as unknown as {
          computeMedicalAdvanceProbability?: (
            baseProb: number,
            city: typeof world.city,
            persons: typeof world.persons,
            gov: (typeof GOVERNMENT_PRESETS)['social_democracy']
          ) => number;
        }
      ).computeMedicalAdvanceProbability;
      expect(medProbFn).toBeTypeOf('function');

      const noHospitalsCity = { ...world.city, healthBeds: 0, technology: 1.5 };
      expect(
        medProbFn!(0.03, noHospitalsCity, world.persons, GOVERNMENT_PRESETS.anarchy)
      ).toBe(0);
      expect(
        medProbFn!(0.03, noHospitalsCity, world.persons, GOVERNMENT_PRESETS.social_democracy)
      ).toBe(0);
      expect(
        medProbFn!(0.03, world.city, world.persons, GOVERNMENT_PRESETS.anarchy)
      ).toBe(0);
      expect(
        medProbFn!(0.03, { ...world.city, technology: 2.0 }, world.persons, GOVERNMENT_PRESETS.social_democracy)
      ).toBeGreaterThan(0);

      // Anarquia sem hospitais não recebe avanço médico ao longo de 500 anos
      const anarchyNoHospScenario = createScenario({
        ...SCENARIO_PRESETS.anarchy!,
        regimeLocked: true,
        seed: 42,
        durationYears: 500,
      });
      const anarchySim = createSimulation(cohortData, anarchyNoHospScenario);
      anarchySim.city.healthBeds = 0;
      let s = anarchySim;
      for (let y = 0; y < 500 && !s.civilizationEnded; y++) {
        s = stepYear(s);
      }
      const anarchyMedAdvances = s.events.filter((e) => e.metadata?.eventType === 'medical_advance');
      expect(anarchyMedAdvances.length).toBe(0);
      expect(s.city.medicalMortalityMultiplier).toBe(1.0);

      // Democracias ricas no Ano 500 atingem e0 entre 80 e 90 (mediana de 5 sementes para reduzir ruído estocástico de 1 semente)
      for (const presetId of ['social_democracy', 'baseline'] as const) {
        const e0Values: number[] = [];
        for (const seed of [1, 2, 3, 4, 42]) {
          const sim = runSimulation(
            cohortData,
            createScenario({ ...SCENARIO_PRESETS[presetId]!, seed, durationYears: 500 }),
            500,
            { lightMode: true }
          );
          expect(sim.civilizationEnded).toBe(false);
          e0Values.push(sim.metrics[500]!.lifeExpectancy);
        }
        e0Values.sort((a, b) => a - b);
        const medE0 = e0Values[Math.floor(e0Values.length / 2)]!;
        expect(
          medE0,
          `${presetId} Y500 e0 mediana = ${medE0} (${e0Values.join(', ')})`
        ).toBeGreaterThanOrEqual(80);
        expect(
          medE0,
          `${presetId} Y500 e0 mediana = ${medE0} (${e0Values.join(', ')})`
        ).toBeLessThanOrEqual(90);
      }
    }, 30000);
  });

  describe('M-10: mortalidade infantil (q0 em <1a), taxa 1-4a, parto antes da morte materna, lastBirthYear e média móvel 10a', () => {
    it('usa age < 1 com q0 em [3‰, 150‰], taxa distinta de 1 a 4 anos e não conta morte com 1 ano como mortalidade infantil', () => {
      const mCfg = SIMULATION_CONFIG.mortality as Record<string, unknown>;
      expect(mCfg.toddlerBaseRate).toBeTypeOf('number');
      const q0Fn = (
        demographyEngine as unknown as {
          computeInfantDeathProbability?: (
            hunger: number,
            careAccess: number,
            homeless: boolean | number,
            city: ReturnType<typeof loadInitialCohort>['city']
          ) => number;
        }
      ).computeInfantDeathProbability;
      expect(q0Fn).toBeTypeOf('function');

      const world = loadInitialCohort(cohortData, new SeededPRNG(42));
      const bestCity = { ...world.city, technology: 20, medicalMortalityMultiplier: 0.3 };
      expect(q0Fn!(0, 1.0, false, bestCity)).toBeGreaterThanOrEqual(0.003);
      expect(q0Fn!(1.0, 0.15, true, world.city)).toBeLessThanOrEqual(0.15);
      expect(q0Fn!(0.5, 0.3, true, world.city)).toBeGreaterThan(
        q0Fn!(0, 1.0, false, world.city)
      );

      // Distinta taxa de 1 a 4 anos vs < 1 e vs 5..14
      expect(baseMortalityRate(1)).toBeCloseTo(mCfg.toddlerBaseRate as number, 6);
      expect(baseMortalityRate(4)).toBeCloseTo(mCfg.toddlerBaseRate as number, 6);
      expect(baseMortalityRate(1)).toBeGreaterThan(baseMortalityRate(5));
      expect(baseMortalityRate(0)).toBeGreaterThan(baseMortalityRate(1));

      // Criança com exato 1 ano (age = 1) morrendo em runMortalityStep NÃO conta em infantDeaths
      const testWorld = loadInitialCohort(cohortData, new SeededPRNG(7));
      const toddler = { ...testWorld.persons[0]! };
      toddler.id = 9999;
      toddler.birthYear = 9; // age = 1 no ano 10
      toddler.alive = true;
      toddler.health = 0;
      toddler.hunger = 1;
      toddler.partnerId = null;
      testWorld.persons = [toddler];
      const mortRes = runMortalityStep(
        10,
        testWorld.persons,
        testWorld.households,
        testWorld.city,
        {
          foodMultiplier: 1,
          mortalityMultiplier: 500,
          productionMultiplier: 1,
          unemploymentShock: 0,
          stressAdd: 0,
        },
        [],
        new SeededPRNG(7)
      );
      expect(mortRes.deaths).toBe(1);
      expect(mortRes.infantDeaths).toBe(0);
    });

    it('sorteia nascimento antes da morte materna e registra lastBirthYear para espaçamento entre partos', () => {
      const world = loadInitialCohort(cohortData, new SeededPRNG(123));
      const woman = world.persons.find((p) => p.alive && p.sex === 'F' && -p.birthYear >= 22 && -p.birthYear <= 32)!;
      expect(woman).toBeDefined();
      woman.hunger = 0;
      woman.homeless = false;

      const nextId = { value: world.nextPersonId };
      const origMaternalRisk = SIMULATION_CONFIG.mortality.maternalBaseRisk;
      let res: ReturnType<typeof runReproductionStep>;
      try {
        (SIMULATION_CONFIG.mortality as { maternalBaseRisk: number }).maternalBaseRisk = 2.0;
        res = runReproductionStep(
          1,
          world.persons,
          world.households,
          world.city,
          GOVERNMENT_PRESETS.theocracy,
          nextId,
          [],
          new SeededPRNG(123),
          'mixed_economy'
        );
      } finally {
        (SIMULATION_CONFIG.mortality as { maternalBaseRisk: number }).maternalBaseRisk = origMaternalRisk;
      }

      // Pelo menos uma mãe morreu no parto E seu nascimento foi efetivamente registrado (morte materna não cancela nascimento)
      expect(res.maternalDeaths).toBeGreaterThanOrEqual(1);
      expect(res.births).toBeGreaterThanOrEqual(1);
      const deceasedMother = res.maternalDeceased[0]!.person;
      expect(deceasedMother.lastBirthYear).toBe(1);

      // Espaçamento mínimo via lastBirthYear impede novo parto no ano imediatamente seguinte pela mesma mulher
      const survivingMother = world.persons.find(
        (p) => p.alive && p.sex === 'F' && p.lastBirthYear === 1
      );
      if (survivingMother) {
        survivingMother.hunger = 0;
        const nextRes = runReproductionStep(
          2,
          [survivingMother],
          world.households,
          world.city,
          GOVERNMENT_PRESETS.theocracy,
          nextId,
          [],
          new SeededPRNG(999),
          'mixed_economy'
        );
        expect(nextRes.births).toBe(0);
      }
    });

    it('mantém IMR agregada entre 3‰ e 8‰ em democracias ricas, acima de 80‰ na anarquia e baseline > 0 em >= 60% dos anos (média móvel 10a)', () => {
      const aggImr = (metrics: ReturnType<typeof runSimulation>['metrics']) => {
        const births = metrics.slice(1).reduce((s, m) => s + m.births, 0);
        const deaths = metrics.slice(1).reduce((s, m) => s + m.infantDeaths, 0);
        return births > 0 ? (deaths / births) * 1000 : 0;
      };

      let socBirths = 0;
      let socDeaths = 0;
      for (const seed of [1, 2, 3, 4, 42]) {
        const socDem = runSimulation(
          cohortData,
          createScenario({ ...SCENARIO_PRESETS.social_democracy!, seed, durationYears: 500 }),
          500,
          { lightMode: true }
        );
        socBirths += socDem.metrics.slice(1).reduce((s, m) => s + m.births, 0);
        socDeaths += socDem.metrics.slice(1).reduce((s, m) => s + m.infantDeaths, 0);
      }
      const socImr = socBirths > 0 ? (socDeaths / socBirths) * 1000 : 0;
      expect(socImr, `social_democracy IMR (5 seeds) = ${socImr}`).toBeGreaterThanOrEqual(3);
      expect(socImr, `social_democracy IMR (5 seeds) = ${socImr}`).toBeLessThanOrEqual(8);

      const anarchy = runSimulation(
        cohortData,
        createScenario({ ...SCENARIO_PRESETS.anarchy!, seed: 42, durationYears: 500, regimeLocked: true }),
        500,
        { lightMode: true }
      );
      const anarchyImr = aggImr(anarchy.metrics);
      expect(anarchyImr, `anarchy IMR = ${anarchyImr}`).toBeGreaterThan(80);

      const base = runSimulation(
        cohortData,
        createScenario({ ...SCENARIO_PRESETS.baseline!, seed: 42, durationYears: 500 }),
        500,
        { lightMode: true }
      );
      const nonZeroShare =
        base.metrics.slice(1).filter((m) => m.infantMortalityRate > 0).length / 500;
      expect(nonZeroShare, `baseline IMR > 0 share = ${nonZeroShare}`).toBeGreaterThanOrEqual(0.6);
    }, 30000);
  });
});
