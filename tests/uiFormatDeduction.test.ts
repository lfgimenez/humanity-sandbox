import { describe, expect, it } from 'vitest';
import { formatDeduction } from '../src/ui/reading/scoreDecomposition';

describe('formatDeduction', () => {
  it('não mostra "−0,00" quando não há desconto', () => {
    expect(formatDeduction(0)).toBe('0,00');
    expect(formatDeduction(0.001)).toBe('0,00');
  });
  it('mostra o sinal de menos quando há desconto', () => {
    expect(formatDeduction(0.4)).toBe('−0,40');
  });
});
