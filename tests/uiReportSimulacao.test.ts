// Relatório da simulação: blocos novos (seção 4 de VALIDACAO-CHROME.md) e limpezas do P2-12.
import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import { runSimulation } from '../src/engine/simulation';
import type { SimulationEvent, YearMetrics } from '../src/engine/types';
import { SCENARIO_PRESETS, createScenario } from '../src/scenarios/presets';
import {
  buildScenarioFullReport,
  formatReportAsMarkdown,
  governingPlatform,
} from '../src/ui/narrative/reportBuilder';

const cohort = rawData as RawHumanityData;
const scenario = createScenario({ ...SCENARIO_PRESETS.baseline!, durationYears: 60, seed: 42 });
const sim = runSimulation(cohort, scenario, 60);

function fullReport() {
  return buildScenarioFullReport({
    scenario,
    activeGovernmentNamePt: sim.activeGovernment.namePt,
    activeEconomyNamePt: sim.activeEconomy.namePt,
    metrics: sim.metrics,
    events: sim.events,
    civilizationEnded: sim.civilizationEnded,
    lineageReport: null,
    decreesAppliedCount: 0,
  })!;
}

describe('Relatório da simulação: P2-12', () => {
  it('a exportação usa os nomes da aba Nota e o dinheiro curto', () => {
    const md = formatReportAsMarkdown(fullReport(), 'Síntese.');
    expect(md).toContain('Pilares:');
    expect(md).toContain('Descontos:');
    expect(md).not.toContain('Média trajetória');
    expect(md).not.toContain('Final: ');
    expect(md).toMatch(/US\$ [\d,]+ mil/);
  });

  it('o regime e a plataforma do governo aparecem separados', () => {
    const md = formatReportAsMarkdown(fullReport(), 'Síntese.');
    expect(md).toContain('Regime ');
    expect(md).not.toMatch(/Governo [^·]*\((Esquerda|Direita|Centro)[^)]*, polarização/);
  });

  it('a plataforma vem do mandato da última eleição', () => {
    const last = { year: 30, activeRuler: null } as unknown as YearMetrics;
    const events: SimulationEvent[] = [
      { year: 10, type: 'election', descriptionPt: '', metadata: { mandate: 'plataforma liberal de mercado (Centro-direita / Direita)' } },
      { year: 20, type: 'election', descriptionPt: '', metadata: { mandate: 'plataforma social-distributiva (Centro-esquerda / Esquerda)' } },
    ];
    expect(governingPlatform(events, last)).toBe('Plataforma social-distributiva (Centro-esquerda / Esquerda)');
    expect(governingPlatform([], last)).toBeNull();
  });
});
