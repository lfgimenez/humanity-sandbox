import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import { CITY_ENVIRONMENTS } from '../src/engine/environments';
import { ECONOMY_PRESETS, GOVERNMENT_PRESETS } from '../src/engine/institutions';
import { runSimulation } from '../src/engine/simulation';
import { BASELINE_SCENARIO, SCENARIO_PRESETS, createScenario } from '../src/scenarios/presets';

const cohortData = rawData as RawHumanityData;

describe('Expanded Regimes (Ditaduras, Monarquias, Populismos, Comunismo Utópico), Left/Right & Environments', () => {
  it('runs all 22 curated presets cleanly without NaN and produces valid Left/Right spectrum metrics', () => {
    const presetList = Object.values(SCENARIO_PRESETS);
    expect(presetList.length).toBe(22);

    for (const preset of presetList) {
      const sim = runSimulation(cohortData, { ...preset, seed: 42 }, 40);
      const m40 = sim.metrics[40]!;
      expect(m40.population).toBeGreaterThan(0);
      expect(Number.isFinite(m40.gdpPerCapita)).toBe(true);
      expect(Number.isFinite(m40.avgHealth)).toBe(true);
      expect(Number.isFinite(m40.politicalSpectrum.populationEconomicMean)).toBe(true);

      const shares = m40.politicalSpectrum.shares;
      const sumShares =
        shares.left + shares.centerLeft + shares.center + shares.centerRight + shares.right;
      expect(Math.abs(sumShares - 100)).toBeLessThan(0.5);
    }
  });

  it('supports Monarchies (dynastic succession upon monarch death) and Constitutional Monarchy elections', () => {
    const absMon = runSimulation(cohortData, { ...SCENARIO_PRESETS.absolute_monarchy!, regimeLocked: true }, 90);
    const y0Ruler = absMon.metrics[0]!.activeRuler;
    expect(y0Ruler).not.toBeNull();
    expect(y0Ruler?.style).toBe('monarch');
    expect(['Rei', 'Rainha']).toContain(y0Ruler?.titlePt);

    // Absolute monarchy holds no general elections
    expect(absMon.events.filter((e) => e.type === 'election')).toHaveLength(0);
    // Over 90 years, at least one dynastic succession occurs as the initial monarch ages & dies
    const successions = absMon.events.filter((e) =>
      e.descriptionPt.includes('Sucessão dinástica')
    );
    expect(successions.length).toBeGreaterThanOrEqual(1);

    const constMon = runSimulation(cohortData, { ...SCENARIO_PRESETS.constitutional_monarchy!, regimeLocked: true }, 40);
    expect(constMon.metrics[0]!.activeRuler?.style).toBe('monarch');
    expect(constMon.events.filter((e) => e.type === 'election').length).toBeGreaterThanOrEqual(4);
  });

  it('blocks elections under Dictatorships and differentiates Military (Right) vs Totalitarian (Left) alignment', () => {
    const mil = runSimulation(cohortData, { ...SCENARIO_PRESETS.military_dictatorship!, regimeLocked: true }, 40);
    const tot = runSimulation(cohortData, { ...SCENARIO_PRESETS.totalitarian_dictatorship!, regimeLocked: true }, 40);

    const milDictatorshipElections = mil.events.filter(
      (e) =>
        e.type === 'election' &&
        (mil.metrics[Math.max(0, e.year - 1)]?.governmentId === 'military_dictatorship' ||
          mil.metrics[e.year]?.governmentId === 'military_dictatorship')
    );
    expect(milDictatorshipElections).toHaveLength(0);
    expect(tot.events.filter((e) => e.type === 'election')).toHaveLength(0);

    expect(mil.metrics[0]!.politicalSpectrum.governmentEconomicAxis).toBeGreaterThan(0.15);
    expect(tot.metrics[0]!.politicalSpectrum.governmentEconomicAxis).toBeLessThan(-0.35);
    expect(mil.metrics[0]!.activeRuler?.titlePt).toMatch(/General-Presidente|Comandante-Presidente/);
    expect(tot.metrics[0]!.activeRuler?.titlePt).toMatch(/Líder Suprem/);
  });

  it('models Utopian Communism without state coercion/ruler and with solidarity-linked output', () => {
    const utopia = runSimulation(
      cohortData,
      createScenario({
        id: 'utopia_test',
        namePt: 'Teste Comunismo Utópico',
        descriptionPt: 'Teste',
        government: GOVERNMENT_PRESETS.utopian_communism,
        economy: ECONOMY_PRESETS.utopian_common,
      }),
      50
    );

    expect(utopia.metrics[0]!.activeRuler).toBeNull();
    expect(utopia.activeGovernment.repression).toBe(0);
    expect(utopia.metrics[50]!.incomeGini).toBeLessThan(0.18);
    expect(utopia.metrics[50]!.politicalSpectrum.governmentEconomicAxis).toBeLessThan(-0.45);
  });

  it('models Populist rulers with early legitimacy appeal, institutional erosion, and elevated polarization', () => {
    const base = runSimulation(cohortData, BASELINE_SCENARIO, 25);
    const popLeft = runSimulation(cohortData, { ...SCENARIO_PRESETS.left_populism!, regimeLocked: true }, 25);
    const popRight = runSimulation(cohortData, { ...SCENARIO_PRESETS.right_populism!, regimeLocked: true }, 25);

    expect(popLeft.metrics[0]!.activeRuler?.style).toBe('populist_left');
    expect(popRight.metrics[0]!.activeRuler?.style).toBe('populist_right');

    // Populist governance erodes stateCapacity / increases corruption over time
    expect(popLeft.activeGovernment.corruption).toBeGreaterThan(
      GOVERNMENT_PRESETS.left_populism.corruption
    );
    expect(popRight.activeGovernment.stateCapacity).toBeLessThan(
      GOVERNMENT_PRESETS.right_populism.stateCapacity
    );

    expect(popLeft.metrics[25]!.politicalSpectrum.polarizationIndex).toBeGreaterThan(
      base.metrics[25]!.politicalSpectrum.polarizationIndex
    );
  });

  it('applies distinct initial city conditions and multi-decade dynamics across all 6 environments', () => {
    expect(Object.keys(CITY_ENVIRONMENTS)).toHaveLength(6);

    const balanced = runSimulation(cohortData, BASELINE_SCENARIO, 25);
    const arid = runSimulation(
      cohortData,
      createScenario({ ...BASELINE_SCENARIO, id: 'env-arid', environmentId: 'arid_climate' }),
      25
    );
    const tech = runSimulation(
      cohortData,
      createScenario({ ...BASELINE_SCENARIO, id: 'env-tech', environmentId: 'aging_tech' }),
      25
    );
    const crisis = runSimulation(
      cohortData,
      createScenario({ ...BASELINE_SCENARIO, id: 'env-crisis', environmentId: 'post_crisis' }),
      25
    );

    expect(arid.metrics[0]!.environmentHealth).toBeLessThan(
      balanced.metrics[0]!.environmentHealth
    );
    expect(tech.metrics[0]!.technology).toBeGreaterThan(balanced.metrics[0]!.technology);
    expect(crisis.metrics[0]!.avgStress).toBeGreaterThan(balanced.metrics[0]!.avgStress);
    expect(crisis.metrics[0]!.capital).toBeLessThan(balanced.metrics[0]!.capital);
  });
});
