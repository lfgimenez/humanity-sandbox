import { describe, expect, it } from 'vitest';
import { downsampleRows, MAX_CHART_POINTS, trailingMean } from '../src/ui/utils/downsample';

describe('D-07: redução da série e média móvel', () => {
  it('mantém a série curta como está', () => {
    const rows = Array.from({ length: 120 }, (_, i) => ({ year: i, v: i }));
    expect(downsampleRows(rows, ['v'])).toHaveLength(120);
  });

  it('reduz a 300 pontos ou menos e preserva o pico, o vale e as pontas', () => {
    const rows = Array.from({ length: 1000 }, (_, i) => ({ year: i, v: Math.sin(i / 20) * 10 }));
    rows[413] = { year: 413, v: 99 };
    rows[777] = { year: 777, v: -99 };
    const out = downsampleRows(rows, ['v']);
    expect(out.length).toBeLessThanOrEqual(MAX_CHART_POINTS);
    expect(out[0]!.year).toBe(0);
    expect(out[out.length - 1]!.year).toBe(999);
    expect(Math.max(...out.map((r) => r.v))).toBe(99);
    expect(Math.min(...out.map((r) => r.v))).toBe(-99);
    expect(out.map((r) => r.year)).toEqual([...out.map((r) => r.year)].sort((a, b) => a - b));
  });

  it('respeita o limite com várias séries no mesmo gráfico', () => {
    const rows = Array.from({ length: 2000 }, (_, i) => ({ year: i, a: i % 17, b: (i * 7) % 31, c: i, d: -i, e: i % 5 }));
    expect(downsampleRows(rows, ['a', 'b', 'c', 'd', 'e']).length).toBeLessThanOrEqual(MAX_CHART_POINTS);
  });

  it('calcula a média móvel à direita e ignora lacunas', () => {
    expect(trailingMean([2, 4, 6, 8], 2)).toEqual([2, 3, 5, 7]);
    expect(trailingMean([null, 4, null, 8], 3)).toEqual([null, 4, 4, 6]);
  });
});
