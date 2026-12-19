import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import { ECONOMY_PRESETS, GOVERNMENT_PRESETS } from '../src/engine/institutions';
import { runPricesAndConsumptionStep, runProductionStep, runLaborMarketStep } from '../src/engine/economy';
import { SeededPRNG } from '../src/engine/prng';
import { createSimulation, forkSimulationAtYear, runSimulation, stepYear } from '../src/engine/simulation';
import { BASELINE_SCENARIO, SCENARIO_PRESETS, createScenario } from '../src/scenarios/presets';

const cohortData = rawData as RawHumanityData;

describe('Pacote B — M-11: calibração única no Ano 0 e transição suave na troca de regime', () => {
  it('M-11: PIB per capita e oferta de alimentos no Ano 0 variam conforme sistema econômico e ambiente', () => {
    const base = createSimulation(cohortData, { ...BASELINE_SCENARIO, seed: 42 });
    const freeMkt = createSimulation(cohortData, { ...SCENARIO_PRESETS.free_market_minarchist!, seed: 42 });
    const central = createSimulation(cohortData, { ...SCENARIO_PRESETS.central_planning_socialism!, seed: 42 });
    const techCity = createSimulation(cohortData, { ...SCENARIO_PRESETS.state_capitalism_tech!, seed: 42 });
    const aridBase = createSimulation(
      cohortData,
      createScenario({ ...BASELINE_SCENARIO, id: 'base_arid', environmentId: 'arid_climate', seed: 42 })
    );
    const indBoom = createSimulation(
      cohortData,
      createScenario({ ...BASELINE_SCENARIO, id: 'base_ind', environmentId: 'industrial_boom', seed: 42 })
    );
    const gift = createSimulation(
      cohortData,
      createScenario({
        ...BASELINE_SCENARIO,
        id: 'base_gift',
        economy: { ...ECONOMY_PRESETS.gift_economy },
        seed: 42,
      })
    );

    const gBase = base.metrics[0]!.gdpPerCapita;
    const gFree = freeMkt.metrics[0]!.gdpPerCapita;
    const gCent = central.metrics[0]!.gdpPerCapita;
    const gTech = techCity.metrics[0]!.gdpPerCapita;
    const gInd = indBoom.metrics[0]!.gdpPerCapita;

    // Antes da correção, todos tinham exatamente US$ 7.877,81
    expect(Math.abs(gFree - gCent) / gFree).toBeGreaterThan(0.1);
    expect(gTech).toBeGreaterThan(gBase * 1.1);
    expect(gInd).toBeGreaterThan(gBase * 1.05);
    expect(aridBase.city.food).toBeLessThan(base.city.food * 0.92);

    // No Ano 10, livre mercado supera economia de dádiva em pelo menos 25%
    const free10 = runSimulation(cohortData, { ...SCENARIO_PRESETS.free_market_minarchist!, seed: 42 }, 10);
    const gift10 = runSimulation(
      cohortData,
      createScenario({
        ...BASELINE_SCENARIO,
        id: 'base_gift_10',
        economy: { ...ECONOMY_PRESETS.gift_economy },
        seed: 42,
      }),
      10
    );
    expect(free10.metrics[10]!.gdpPerCapita).toBeGreaterThan(gift10.metrics[10]!.gdpPerCapita * 1.25);
    expect(gift.metrics[0]!.gdpPerCapita).toBeLessThan(gFree);
  });

  it('M-11: troca de regime (espontânea ou por bifurcação) não gera salto de PIB acima de 10% no ano', () => {
    // 1. Ruptura em oligarchy_extractivist (historicamente saltava > +50% na troca)
    const olig = runSimulation(
      cohortData,
      createScenario({
        ...SCENARIO_PRESETS.oligarchy_extractivist!,
        seed: 42,
        durationYears: 20,
        eventProbabilities: {
          drought: 0,
          pandemic: 0,
          economic_crisis: 0,
          tech_boom: 0,
          medical_advance: 0,
          natural_disaster: 0,
        },
      }),
      20
    );
    const rc = olig.events.find((e) => e.type === 'regime_change');
    expect(rc).toBeDefined();
    if (rc) {
      const y = rc.year;
      let refIdx = y;
      while (refIdx > 0 && olig.metrics[refIdx]!.activeEventTypes.includes('internal_conflict')) {
        refIdx -= 1;
      }
      const before = olig.metrics[refIdx]!.gdp;
      const after = olig.metrics[y + 1]!.gdp;
      const yearsSpan = Math.max(1, y + 1 - refIdx);
      expect(Math.abs(after - before) / before / yearsSpan).toBeLessThanOrEqual(0.1);
    }

    // 2. Bifurcação abrupta de baseline -> planejamento central ou anarquia (sem eventos estocásticos)
    const base = runSimulation(
      cohortData,
      createScenario({
        ...BASELINE_SCENARIO,
        seed: 42,
        durationYears: 25,
        eventProbabilities: {
          drought: 0,
          pandemic: 0,
          economic_crisis: 0,
          tech_boom: 0,
          medical_advance: 0,
          natural_disaster: 0,
        },
      }),
      20
    );

    const forkCP = forkSimulationAtYear(cohortData, base, 20, {
      government: GOVERNMENT_PRESETS.central_planning,
      economy: ECONOMY_PRESETS.central_planning,
    });
    stepYear(forkCP);
    const g20 = forkCP.metrics[20]!.gdpPerCapita;
    const g21 = forkCP.metrics[21]!.gdpPerCapita;
    expect(Math.abs(g21 - g20) / g20).toBeLessThanOrEqual(0.1);

    const forkAn = forkSimulationAtYear(cohortData, base, 20, {
      government: GOVERNMENT_PRESETS.anarchy,
      economy: ECONOMY_PRESETS.gift_economy,
    });
    stepYear(forkAn);
    const a20 = forkAn.metrics[20]!.gdpPerCapita;
    const a21 = forkAn.metrics[21]!.gdpPerCapita;
    expect(Math.abs(a21 - a20) / a20).toBeLessThanOrEqual(0.1);
  });

  it('M-11: solo do Ano 0 usa a mesma fórmula do passo anual sem descontinuidade no Ano 1', () => {
    const arid = createSimulation(
      cohortData,
      createScenario({ ...BASELINE_SCENARIO, id: 'soil_arid', environmentId: 'arid_climate', seed: 42 })
    );
    const soilY0 = arid.metrics[0]!.soilFertility;
    stepYear(arid);
    const soilY1 = arid.metrics[1]!.soilFertility;
    expect(Math.abs(soilY1 - soilY0)).toBeLessThan(0.02);
  });
});

describe('Pacote B — M-14: função de produção Cobb-Douglas com estoque único de capital', () => {
  it('M-14: razão capital/produto (K/Y) fica entre 2 e 5 no Ano 0 e no Ano 100 em baseline', () => {
    const sim = runSimulation(
      cohortData,
      { ...BASELINE_SCENARIO, seed: 42, durationYears: 100 },
      100,
      { lightMode: true }
    );
    const ky0 = sim.city.initialCapital / sim.metrics[0]!.gdp;
    const ky100 = sim.city.capital / sim.metrics[100]!.gdp;
    expect(ky0).toBeGreaterThanOrEqual(2);
    expect(ky0).toBeLessThanOrEqual(5);
    expect(ky100).toBeGreaterThanOrEqual(2);
    expect(ky100).toBeLessThanOrEqual(5);
  });

  it('M-14: fatia do capital na renda fica entre 25% e 40% e PIB fecha com soma das rendas', () => {
    for (const id of ['baseline', 'free_market_minarchist', 'oligarchy_extractivist'] as const) {
      const sim = runSimulation(
        cohortData,
        { ...SCENARIO_PRESETS[id]!, seed: 42, durationYears: 50 },
        50,
        { lightMode: true }
      );
      for (const l of sim.ledgers) {
        const capShare = l.capitalIncomeGross / Math.max(1, l.gdp);
        expect(capShare, `${id} ano ${l.year}`).toBeGreaterThanOrEqual(0.25);
        expect(capShare, `${id} ano ${l.year}`).toBeLessThanOrEqual(0.4);
        expect(l.primaryIncomeSum).toBeCloseTo(l.gdp, 2);
      }
      // Confirma que a renda primária bruta de produção (antes dos impostos) fecha exatamente com o PIB
      const prodOut = runProductionStep(
        sim.persons,
        sim.city,
        sim.activeGovernment,
        sim.activeEconomy,
        { foodMultiplier: 1, mortalityMultiplier: 1, productionMultiplier: 1, unemploymentShock: 0, stressAdd: 0 }
      );
      const totalPrimaryIncome = sim.persons
        .filter((p) => p.alive)
        .reduce((s, p) => s + p.annualIncome, 0);
      expect(totalPrimaryIncome).toBeCloseTo(prodOut.gdp, 2);
    }
  });

  it('M-14: razão riqueza privada / PIB não explode para >10 no longo prazo (achado inferido)', () => {
    const sim = runSimulation(
      cohortData,
      { ...BASELINE_SCENARIO, seed: 42, durationYears: 500 },
      500,
      { lightMode: true }
    );
    const totalWealth = sim.persons.filter((p) => p.alive).reduce((s, p) => s + Math.max(0, p.wealth), 0);
    const wealthToGdp = totalWealth / sim.metrics[500]!.gdp;
    expect(wealthToGdp).toBeLessThan(8);
    expect(wealthToGdp).toBeGreaterThan(1);
  }, 60_000);

  it('M-14: produção obedece Cobb-Douglas (α=0,3, elasticidade ao capital ≈ 0,30) e não aplica piso forçado de US$ 250', () => {
    const s1 = createSimulation(cohortData, { ...BASELINE_SCENARIO, seed: 42 });
    const weakWorker = s1.persons.find((p) => p.alive && p.employed)!;
    weakWorker.sector = 'informal';
    weakWorker.education = 0;
    weakWorker.health = 10;
    weakWorker.roleTier = 0.2;
    weakWorker.wealth = 0;
    const prodWeak = runProductionStep(
      s1.persons,
      s1.city,
      s1.activeGovernment,
      s1.activeEconomy,
      { foodMultiplier: 1, mortalityMultiplier: 1, productionMultiplier: 0.5, unemploymentShock: 0, stressAdd: 0 }
    );
    expect(prodWeak.employedOutputByPersonId.get(weakWorker.id)!).toBeLessThan(250);
    expect(weakWorker.annualIncome).toBeLessThan(250);

    // Dobrar estoque de capital com mesma população trabalhadora aumenta PIB em ~2^0.3 - 1 (~23.1%)
    const a = createSimulation(cohortData, createScenario({
      ...BASELINE_SCENARIO,
      seed: 42,
      eventProbabilities: { drought: 0, pandemic: 0, economic_crisis: 0, tech_boom: 0, medical_advance: 0, natural_disaster: 0 },
    }));
    const b = createSimulation(cohortData, createScenario({
      ...BASELINE_SCENARIO,
      seed: 42,
      eventProbabilities: { drought: 0, pandemic: 0, economic_crisis: 0, tech_boom: 0, medical_advance: 0, natural_disaster: 0 },
    }));
    b.city.capital *= 2;
    b.city.publicCapital *= 2;
    for (const p of b.persons) {
      if (p.alive) p.wealth *= 2;
    }
    stepYear(a);
    stepYear(b);
    const ratio = b.metrics[1]!.gdp / a.metrics[1]!.gdp;
    expect(ratio).toBeGreaterThan(1.19);
    expect(ratio).toBeLessThan(1.27);
  });
});

describe('Pacote B — M-13: gasto público depende do dinheiro arrecadado', () => {
  it('M-13: reduzir taxRate de 0,40 para 0,10 na social-democracia derruba saúde, escolaridade e e0 em 50 anos', () => {
    const noEvents = {
      drought: 0,
      pandemic: 0,
      economic_crisis: 0,
      tech_boom: 0,
      medical_advance: 0,
      natural_disaster: 0,
    };
    const highTax = runSimulation(
      cohortData,
      createScenario({
        ...SCENARIO_PRESETS.social_democracy!,
        id: 'socdem_tax40',
        seed: 42,
        durationYears: 50,
        eventProbabilities: noEvents,
        government: {
          ...SCENARIO_PRESETS.social_democracy!.government,
          politicalParticipation: 0,
        },
      }),
      50
    );
    const lowTax = runSimulation(
      cohortData,
      createScenario({
        ...SCENARIO_PRESETS.social_democracy!,
        id: 'socdem_tax10',
        seed: 42,
        durationYears: 50,
        eventProbabilities: noEvents,
        government: {
          ...SCENARIO_PRESETS.social_democracy!.government,
          taxRate: 0.1,
          politicalParticipation: 0,
        },
      }),
      50
    );

    expect(lowTax.metrics[50]!.avgHealth).toBeLessThan(highTax.metrics[50]!.avgHealth - 4);
    expect(lowTax.metrics[50]!.avgEducation).toBeLessThan(highTax.metrics[50]!.avgEducation - 0.5);
    expect(lowTax.metrics[50]!.lifeExpectancy).toBeLessThan(highTax.metrics[50]!.lifeExpectancy - 2);
  });

  it('M-13: imposto 0% remove criação comunal de 18%, e 1% de imposto com controles em 1,0 não entrega serviço gratuito', () => {
    const utopia = runSimulation(
      cohortData,
      { ...SCENARIO_PRESETS.utopian_communism!, seed: 42, durationYears: 20 },
      20,
      { lightMode: true }
    );
    for (const l of utopia.ledgers) {
      expect(l.communalProductShare).toBe(0);
      expect(l.incomeTaxes).toBe(0);
    }

    const freeLunchMyth = runSimulation(
      cohortData,
      createScenario({
        ...SCENARIO_PRESETS.social_democracy!,
        id: 'tax_1pct_sliders_max',
        seed: 42,
        durationYears: 50,
        regimeLocked: true,
        government: {
          ...SCENARIO_PRESETS.social_democracy!.government,
          taxRate: 0.01,
          healthSpending: 1.0,
          educationSpending: 1.0,
          securitySpending: 0.2,
          infraSpending: 0.2,
          redistribution: 0.1,
          politicalParticipation: 0,
        },
      }),
      50
    );
    const funded = runSimulation(
      cohortData,
      createScenario({
        ...SCENARIO_PRESETS.social_democracy!,
        id: 'tax_40pct_sliders_mid',
        seed: 42,
        durationYears: 50,
        regimeLocked: true,
        government: {
          ...SCENARIO_PRESETS.social_democracy!.government,
          taxRate: 0.4,
          healthSpending: 0.5,
          educationSpending: 0.5,
          securitySpending: 0.2,
          infraSpending: 0.2,
          redistribution: 0.1,
          politicalParticipation: 0,
        },
      }),
      50
    );

    expect(freeLunchMyth.metrics[50]!.avgHealth).toBeLessThan(funded.metrics[50]!.avgHealth - 8);
    expect(freeLunchMyth.metrics[50]!.avgEducation).toBeLessThan(funded.metrics[50]!.avgEducation - 1.2);
  });
});

describe('Pacote B — M-17: planejamento central sem resultado por decreto', () => {
  it('M-17: planejamento central não iguala renda por decreto (Gini 0,15..0,35 em 200 anos) e aplica compressão salarial como parâmetro com custo', () => {
    const cp = runSimulation(
      cohortData,
      { ...SCENARIO_PRESETS.central_planning_socialism!, seed: 42, durationYears: 200, regimeLocked: true },
      200,
      { lightMode: true }
    );
    expect(cp.metrics[200]!.incomeGini).toBeGreaterThanOrEqual(0.15);
    expect(cp.metrics[200]!.incomeGini).toBeLessThanOrEqual(0.35);

    const noCompression = runSimulation(
      cohortData,
      createScenario({
        ...SCENARIO_PRESETS.central_planning_socialism!,
        id: 'cp_no_comp',
        seed: 42,
        durationYears: 10,
        government: {
          ...SCENARIO_PRESETS.central_planning_socialism!.government,
          taxRate: 0.25,
          redistribution: 0.25,
        },
        economy: {
          ...ECONOMY_PRESETS.central_planning,
          wageCompression: 0,
        },
      }),
      10
    );
    const highCompression = runSimulation(
      cohortData,
      createScenario({
        ...SCENARIO_PRESETS.central_planning_socialism!,
        id: 'cp_high_comp',
        seed: 42,
        durationYears: 10,
        government: {
          ...SCENARIO_PRESETS.central_planning_socialism!.government,
          taxRate: 0.25,
          redistribution: 0.25,
        },
        economy: {
          ...ECONOMY_PRESETS.central_planning,
          wageCompression: 0.75,
        },
      }),
      10
    );

    expect(highCompression.metrics[1]!.incomeGini).toBeLessThan(noCompression.metrics[1]!.incomeGini - 0.02);
    expect(highCompression.metrics[10]!.gdpPerCapita).toBeLessThan(noCompression.metrics[10]!.gdpPerCapita * 0.96);
  });

  it('M-17: emprego excedente no planejamento cai em subemprego informal e fome por renda vale no ramo planejado', () => {
    const sim = createSimulation(cohortData, {
      ...SCENARIO_PRESETS.central_planning_socialism!,
      seed: 42,
    });
    // Reduz vagas formais abaixo da força de trabalho: excedentes não viram 'services' formais plenos
    sim.city.jobs = { agriculture: 5, industry: 5, services: 5 };
    runLaborMarketStep(
      2,
      sim.persons,
      sim.city,
      sim.activeEconomy,
      { foodMultiplier: 1, mortalityMultiplier: 1, productionMultiplier: 1, unemploymentShock: 0, stressAdd: 0 },
      [],
      new SeededPRNG(42),
      sim.activeGovernment
    );
    const formalCount = sim.persons.filter(
      (p) => p.alive && (p.sector === 'agriculture' || p.sector === 'industry' || p.sector === 'services')
    ).length;
    const informalCount = sim.persons.filter((p) => p.alive && p.sector === 'informal').length;
    expect(formalCount).toBeLessThanOrEqual(15);
    expect(informalCount).toBeGreaterThan(20);

    // Mesmo com oferta abundante de alimentos (foodRatio > 1.2), família com renda zero passa fome no ramo planejado
    sim.city.food = sim.city.foodDemand * 1.5;
    const hh = sim.households.find((h) => h.memberIds.length > 0)!;
    for (const id of hh.memberIds) {
      const m = sim.persons.find((p) => p.id === id);
      if (m) {
        m.annualIncome = 0;
        m.wealth = 0;
      }
    }
    runPricesAndConsumptionStep(2, sim.persons, sim.households, sim.city, sim.activeEconomy);
    const hungryMember = sim.persons.find((p) => p.id === hh.memberIds[0])!;
    expect(hungryMember.hunger).toBeGreaterThan(0.5);
  });
});
