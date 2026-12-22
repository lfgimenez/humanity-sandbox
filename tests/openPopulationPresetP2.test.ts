// Rodada P, item P2: o Capitalismo de Estado & Metrópole Tech vem com população aberta. Fechado, com fecundidade
// perto de 1,55, ele se extinguia em 20 de 20 sementes no Ano 1.000.
import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import { createSimulation, runSimulation } from '../src/engine/simulation';
import { SCENARIO_PRESETS } from '../src/scenarios/presets';
import { countChangedControls, withPreset } from '../src/ui/screens/setup/scenarioDraft';
import { exportSimulationJSON } from '../src/engine/simulation';
import { parseImportedScenarioJson } from '../src/ui/utils/scenarioIO';

const tech = SCENARIO_PRESETS.state_capitalism_tech!;
const cohort = rawData as RawHumanityData;

describe('P2: população aberta no Capitalismo de Estado & Metrópole Tech', () => {
  it('só esse cenário vem aberto', () => {
    const open = Object.values(SCENARIO_PRESETS).filter((s) => s.openPopulation);
    expect(open.map((s) => s.id)).toEqual(['state_capitalism_tech']);
  });

  it('a semente 3, que se extinguia no Ano 423, chega viva ao Ano 500', () => {
    const st = runSimulation(cohort, { ...tech, seed: 3, durationYears: 500 }, 500, { lightMode: true });
    expect(st.metrics[st.metrics.length - 1]!.population).toBeGreaterThan(0);
    expect(st.metrics.reduce((s, m) => s + (m.immigrants ?? 0), 0)).toBeGreaterThan(0);
  });

  it('exportar e importar preserva a população aberta e recusa valor inválido', () => {
    const json = exportSimulationJSON(createSimulation(cohort, { ...tech }));
    const back = parseImportedScenarioJson(json);
    expect(back.ok && back.scenario.openPopulation).toBe(true);
    const data = JSON.parse(json);
    (data.scenario ?? data).openPopulation = 'sim';
    expect(parseImportedScenarioJson(JSON.stringify(data)).ok).toBe(false);
  });

  it('a tela de montagem conta a troca como controle alterado e trocar de modelo volta ao padrão', () => {
    expect(countChangedControls({ ...tech, openPopulation: false }, tech)).toBe(
      countChangedControls(tech, tech) + 1
    );
    expect(withPreset(SCENARIO_PRESETS.baseline!, tech).openPopulation).toBe(false);
  });
});
