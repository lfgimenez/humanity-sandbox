import { describe, expect, it } from 'vitest';
import { formatUsdShort } from '../src/ui/utils/format';

describe('formatUsdShort em valores grandes (L2)', () => {
  it('abrevia milhões com uma casa e bilhões com uma casa', () => {
    expect(formatUsdShort(12161000)).toBe('12,2 mi');
    expect(formatUsdShort(3150000)).toBe('3,2 mi');
    expect(formatUsdShort(1662000)).toBe('1,7 mi');
    expect(formatUsdShort(1000000)).toBe('1 mi');
    expect(formatUsdShort(3400000000)).toBe('3,4 bi');
  });

  it('usa separador de milhar quando o valor abreviado passa de 100', () => {
    expect(formatUsdShort(250000000)).toBe('250 mi');
    expect(formatUsdShort(1234000000000)).toBe('1.234 bi');
  });

  it('mantém o formato curto abaixo de 1 milhão e o sinal de menos tipográfico', () => {
    expect(formatUsdShort(999000)).toBe('999 mil');
    expect(formatUsdShort(7900)).toBe('7,9 mil');
    expect(formatUsdShort(-2500000)).toBe('−2,5 mi');
  });
});
