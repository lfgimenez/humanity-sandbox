import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import { runSimulation } from '../src/engine/simulation';
import { createScenario, SCENARIO_PRESETS } from '../src/scenarios/presets';
import type { ScenarioConfig, YearMetrics } from '../src/engine/types';

/**
 * Pacote E, tarefa 4: cada parâmetro numérico dos três módulos precisa mexer em algum indicador.
 * Cada parâmetro muda sozinho 30% para mais e para menos (parâmetro em 0 vira 0,3), e algum
 * indicador no Ano 100 precisa variar mais de 5% na mediana de 5 sementes.
 * As exceções aprovadas ficam em DEAD_PARAM_EXCEPTIONS, com o motivo. Ver DECISOES.md (D-14).
 */
const cohortData = rawData as RawHumanityData;
const YEARS = 100;
const SEEDS = [1, 2, 3, 4, 5];
const THRESHOLD = 0.05;

type ModuleKey = 'government' | 'economy' | 'religiousPolicy';

const INDICATORS: Array<[string, (m: YearMetrics) => number]> = [
  ['população', (m) => m.population],
  ['PIB per capita', (m) => m.gdpPerCapita],
  ['felicidade', (m) => m.avgHappiness],
  ['legitimidade', (m) => m.legitimacy],
  ['ambiente', (m) => m.environmentHealth],
  ['Gini de renda', (m) => m.incomeGini],
  ['expectativa de vida', (m) => m.lifeExpectancy],
  ['sem religião', (m) => m.religionCounts['sem religião'] / Math.max(1, m.population)],
  ['escolaridade', (m) => m.avgEducation],
];

/**
 * Parâmetros sem efeito mensurável no cenário de referência, com o motivo. Toda entrada nova
 * precisa de decisão registrada: dar efeito ou remover.
 */
export const DEAD_PARAM_EXCEPTIONS: Record<string, string> = {};

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)]!;
};

function indicatorsFor(scenario: ScenarioConfig): number[] {
  const perSeed = SEEDS.map((seed) => {
    const st = runSimulation(cohortData, { ...scenario, seed, durationYears: YEARS }, YEARS, { lightMode: true });
    const m = st.metrics[Math.min(YEARS, st.metrics.length - 1)]!;
    return INDICATORS.map(([, f]) => f(m));
  });
  return INDICATORS.map((_, i) => median(perSeed.map((row) => row[i]!)));
}

export function findDeadParams(baseScenario: ScenarioConfig): Array<{ param: string; maxChange: number }> {
  const base = indicatorsFor(baseScenario);
  const dead: Array<{ param: string; maxChange: number }> = [];
  for (const moduleKey of ['government', 'economy', 'religiousPolicy'] as ModuleKey[]) {
    const mod = baseScenario[moduleKey] as unknown as Record<string, unknown>;
    for (const [key, value] of Object.entries(mod)) {
      if (typeof value !== 'number') continue;
      let maxChange = 0;
      for (const dir of [1, -1]) {
        const next: number = value === 0 ? (dir > 0 ? 0.3 : 0) : value * (1 + 0.3 * dir);
        if (next === value) continue;
        const scenario = { ...baseScenario, [moduleKey]: { ...mod, [key]: next } } as ScenarioConfig;
        const vals = indicatorsFor(scenario);
        vals.forEach((v, i) => {
          const b = base[i]!;
          const change = Math.abs(v - b) / Math.max(Math.abs(b), 1e-6);
          if (change > maxChange) maxChange = change;
        });
      }
      if (maxChange <= THRESHOLD) dead.push({ param: `${moduleKey}.${key}`, maxChange });
    }
  }
  return dead;
}

describe('Pacote E — parâmetros mortos', () => {
  it('todo parâmetro numérico dos módulos mexe em algum indicador, salvo as exceções aprovadas', () => {
    const baseScenario = createScenario({ ...SCENARIO_PRESETS.baseline!, regimeLocked: true });
    const dead = findDeadParams(baseScenario);
    console.info(`[deadParams] ${dead.map((d) => `${d.param} (${(d.maxChange * 100).toFixed(1)}%)`).join(', ') || 'nenhum'}`);
    expect(dead.map((d) => d.param).sort()).toEqual(Object.keys(DEAD_PARAM_EXCEPTIONS).sort());
  }, 600_000);
});

describe('Pacote E — o detector de parâmetros mortos funciona', () => {
  it('um campo que o motor não lê é apontado como morto', () => {
    const base = createScenario({ ...SCENARIO_PRESETS.baseline!, regimeLocked: true });
    const withUnused = {
      ...base,
      religiousPolicy: { ...base.religiousPolicy, campoSemUso: 0.5 },
    } as unknown as ScenarioConfig;
    const dead = findDeadParams(withUnused).map((d) => d.param);
    expect(dead).toContain('religiousPolicy.campoSemUso');
  }, 600_000);
});
