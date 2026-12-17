import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import { ECONOMY_PRESETS, GOVERNMENT_PRESETS } from '../src/engine/institutions';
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
      const before = olig.metrics[y]!.gdpPerCapita;
      const after = olig.metrics[y + 1]!.gdpPerCapita;
      expect(Math.abs(after - before) / before).toBeLessThanOrEqual(0.1);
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
