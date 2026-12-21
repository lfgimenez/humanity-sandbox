// F-07: modo validação compara o Ano 0 e o Ano 50 do baseline com referências do mundo real.
import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import { runSimulation } from '../src/engine/simulation';
import { SCENARIO_PRESETS } from '../src/scenarios/presets';
import {
  VALIDATION_REFERENCES,
  VALIDATION_SEEDS,
  deviationOf,
  evaluateValidation,
  median,
  statusOf,
  summarizeValidation,
} from '../src/ui/screens/compare/validationModel';

const seriesBySeed = VALIDATION_SEEDS.slice(0, 3).map(
  (seed) =>
    runSimulation(rawData as RawHumanityData, { ...SCENARIO_PRESETS.baseline!, seed, durationYears: 50 }, 50, {
      lightMode: true,
    }).metrics
);
const rows = evaluateValidation(seriesBySeed);
const cell = (id: string, year: 0 | 50) => rows.find((r) => r.reference.id === id)!.cells.find((c) => c.year === year)!;

describe('Interface: modo validação (F-07)', () => {
  it('calcula o desvio relativo e a mediana', () => {
    expect(deviationOf(80, 73)).toBeCloseTo(7 / 73, 9);
    expect(deviationOf(5, 0)).toBe(0);
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(statusOf(68, 68, 78)).toBe('dentro');
    expect(statusOf(67.9, 68, 78)).toBe('fora');
  });

  it('cada referência tem faixa que contém o próprio valor de referência', () => {
    expect(VALIDATION_REFERENCES.map((r) => r.id)).toEqual([
      'lifeExpectancy',
      'totalFertilityRate',
      'incomeGini',
      'infantMortalityRate',
      'capitalOutput',
    ]);
    for (const r of VALIDATION_REFERENCES) {
      expect(r.low).toBeLessThan(r.ref);
      expect(r.ref).toBeLessThan(r.high);
    }
  });

  it('o baseline mede os cinco indicadores nos anos 0 e 50', () => {
    for (const row of rows) {
      expect(row.cells.map((c) => c.year)).toEqual([0, 50]);
      for (const c of row.cells) {
        expect(Number.isFinite(c.value)).toBe(true);
        expect(c.value).toBeGreaterThan(0);
        expect(c.min).toBeLessThanOrEqual(c.value);
        expect(c.max).toBeGreaterThanOrEqual(c.value);
        expect(c.status).toBe(statusOf(c.value, row.reference.low, row.reference.high));
      }
    }
  });

  it('no Ano 50 o baseline fica na faixa real de expectativa de vida, fecundidade, mortalidade infantil e capital/produto', () => {
    for (const id of ['lifeExpectancy', 'totalFertilityRate', 'infantMortalityRate', 'capitalOutput']) {
      const c = cell(id, 50);
      expect(c.status, `${id} no Ano 50: ${c.value}`).toBe('dentro');
    }
  });

  it('o Gini do baseline parte acima da referência e a validação mostra o desvio', () => {
    // Achado: o baseline parte de Gini perto de 0,55, acima da média mundial de 0,40. A tela mostra isso, não esconde.
    expect(cell('incomeGini', 0).deviation).toBeGreaterThan(0.2);
    const summary = summarizeValidation(rows);
    expect(summary[0].total).toBe(5);
    expect(summary[50].total).toBe(5);
    expect(summary[50].inside).toBeGreaterThanOrEqual(4);
  });
});
