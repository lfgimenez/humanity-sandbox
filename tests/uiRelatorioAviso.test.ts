import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import { runMonteCarlo, runSimulation } from '../src/engine/simulation';
import { SCENARIO_PRESETS, createScenario } from '../src/scenarios/presets';
import { TOY_MODEL_NOTE_PT } from '../src/ui/copy/toyModel';
import {
  buildComparatorReport,
  buildMonteCarloReport,
  formatComparatorReportAsMarkdown,
  formatMonteCarloReportAsMarkdown,
} from '../src/ui/narrative/advancedReports';
import { buildScenarioFullReport, formatReportAsMarkdown } from '../src/ui/narrative/reportBuilder';

const cohort = rawData as RawHumanityData;

describe('Interface: aviso de modelo de brinquedo nos relatórios exportados (F-09)', () => {
  const scenario = createScenario({ ...SCENARIO_PRESETS.baseline!, durationYears: 15, seed: 7 });
  const sim = runSimulation(cohort, scenario, 15);

  it('o texto do aviso diz que serve para comparar hipóteses e não prever países', () => {
    expect(TOY_MODEL_NOTE_PT).toContain('Modelo de brinquedo');
    expect(TOY_MODEL_NOTE_PT).toContain('não para prever países');
  });

  it('o relatório da simulação traz o aviso e a ressalva de semente única', () => {
    const report = buildScenarioFullReport({
      scenario,
      activeGovernmentNamePt: scenario.government.namePt,
      activeEconomyNamePt: scenario.economy.namePt,
      metrics: sim.metrics,
      events: sim.events,
      civilizationEnded: sim.civilizationEnded,
      lineageReport: null,
      decreesAppliedCount: 0,
    })!;
    const md = formatReportAsMarkdown(report, 'Síntese.');
    expect(md).toContain(TOY_MODEL_NOTE_PT);
    expect(md).toContain('uma história possível');
  });

  it('o relatório do comparador traz o aviso', () => {
    const other = createScenario({ ...SCENARIO_PRESETS.autocracy!, durationYears: 15, seed: 7 });
    const stateB = runSimulation(cohort, other, 15);
    const report = buildComparatorReport({
      labelA: scenario.namePt,
      labelB: other.namePt,
      scenarioA: scenario,
      scenarioB: other,
      metricsA: sim.metrics,
      metricsB: stateB.metrics,
      eventsA: sim.events,
      eventsB: stateB.events,
      syncYear: 10,
      sharedSeed: 7,
    })!;
    expect(formatComparatorReportAsMarkdown(report, 'Síntese.')).toContain(TOY_MODEL_NOTE_PT);
  });

  it('o relatório Monte Carlo traz o aviso', () => {
    const mc = runMonteCarlo(cohort, scenario, 3, 10);
    expect(formatMonteCarloReportAsMarkdown(buildMonteCarloReport(mc, scenario), 'Síntese.')).toContain(
      TOY_MODEL_NOTE_PT
    );
  });

  it('sem metrics (estado vazio), não há relatório para exportar', () => {
    expect(
      buildScenarioFullReport({
        scenario,
        activeGovernmentNamePt: '',
        activeEconomyNamePt: '',
        metrics: [],
        events: [],
        civilizationEnded: false,
        lineageReport: null,
        decreesAppliedCount: 0,
      })
    ).toBeNull();
  });
});
