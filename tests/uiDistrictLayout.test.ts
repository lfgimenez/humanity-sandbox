import { describe, expect, it } from 'vitest';
import { DOT_STEP, dotCenter, packDots } from '../src/ui/stage/districtLayout';

describe('Mapa de distritos com passo fixo (L3)', () => {
  it('usa o mesmo passo em distritos com contagens diferentes enquanto todos cabem', () => {
    for (const count of [1, 4, 8, 15, 30, 60]) {
      const layout = packDots(count, 246, 150);
      expect(layout.cell).toBe(DOT_STEP);
      expect(layout.perDot).toBe(1);
    }
  });

  it('começa no canto superior esquerdo da grade', () => {
    const layout = packDots(4, 246, 150);
    const first = dotCenter(0, layout, 12, 40);
    expect(first.x).toBe(12 + DOT_STEP / 2);
    expect(first.y).toBe(40 + DOT_STEP / 2);
    const second = dotCenter(1, layout, 12, 40);
    expect(second.y).toBe(first.y);
    expect(second.x - first.x).toBe(DOT_STEP);
  });

  it('só reduz o passo quando o distrito não comporta todos os pontos', () => {
    const roomy = packDots(49, 246, 150);
    const tight = packDots(49, 120, 50);
    expect(roomy.cell).toBe(DOT_STEP);
    expect(tight.cell).toBeLessThan(DOT_STEP);
    expect(tight.cols * tight.rows).toBeGreaterThanOrEqual(tight.dots);
  });

  it('mantém todos os pontos dentro da área disponível', () => {
    const w = 246;
    const h = 104;
    for (const count of [5, 15, 49, 90]) {
      const layout = packDots(count, w, h);
      expect(layout.usedCols * layout.cell).toBeLessThanOrEqual(w);
      expect(layout.usedRows * layout.cell).toBeLessThanOrEqual(h);
    }
  });
});
