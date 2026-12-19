import { describe, expect, it } from 'vitest';
import { DECREE_COST_SHARE_OF_GDP, DECREE_MIN_INTERVAL_YEARS } from '../src/engine/decrees';
import type { SimulationEvent } from '../src/engine/types';
import { decreeStatus, lastDecreeRefusal } from '../src/ui/utils/decreeStatus';

describe('Interface: custo e liberação de decretos (M-20)', () => {
  it('decreto nunca aplicado está livre e custa 4% do PIB', () => {
    const s = decreeStatus([], 30, 'universal_basic_income', 1000, 500);
    expect(s.availableFromYear).toBeNull();
    expect(s.cost).toBeCloseTo(1000 * DECREE_COST_SHARE_OF_GDP);
    expect(s.funded).toBe(1);
  });

  it('dentro do intervalo mínimo, diz o ano de liberação pela regra do motor', () => {
    const applied = [{ year: 30, decreeId: 'agrarian_reform' as const }];
    expect(decreeStatus(applied, 35, 'agrarian_reform', 1000, 500).availableFromYear).toBe(30 + DECREE_MIN_INTERVAL_YEARS);
    expect(decreeStatus(applied, 40, 'agrarian_reform', 1000, 500).availableFromYear).toBeNull();
    expect(decreeStatus(applied, 35, 'universal_basic_income', 1000, 500).availableFromYear).toBeNull();
  });

  it('tesouro curto cobre só parte do custo', () => {
    const s = decreeStatus([], 5, 'universal_basic_income', 1000, 10);
    expect(s.funded).toBeCloseTo(10 / (1000 * DECREE_COST_SHARE_OF_GDP));
  });

  it('sem PIB (estado vazio), o custo é zero e está coberto', () => {
    const s = decreeStatus([], 0, 'universal_basic_income', 0, 0);
    expect(s).toEqual({ availableFromYear: null, cost: 0, funded: 1 });
  });

  it('acha o último decreto recusado', () => {
    const ev = (year: number, refused: boolean): SimulationEvent => ({
      year,
      type: 'decree',
      descriptionPt: refused ? `Decreto recusado em ${year}` : 'Decreto aprovado',
      metadata: { decreeId: 'agrarian_reform', refused, availableFromYear: year + 10 },
    });
    expect(lastDecreeRefusal([ev(10, false), ev(12, true), ev(13, false)])?.year).toBe(12);
    expect(lastDecreeRefusal([ev(10, false)])).toBeNull();
    expect(lastDecreeRefusal([])).toBeNull();
  });
});
