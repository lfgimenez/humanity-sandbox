import { describe, expect, it } from 'vitest';
import { tickYears } from '../src/ui/transport/Timeline';

describe('Marcas do eixo da linha do tempo (L5)', () => {
  it('mostra cinco marcas em eixo largo', () => {
    expect(tickYears(100)).toEqual([0, 25, 50, 75, 100]);
  });

  it('mostra início, meio e fim em eixo estreito', () => {
    expect(tickYears(100, true)).toEqual([0, 50, 100]);
    expect(tickYears(250, true)).toEqual([0, 125, 250]);
  });
});
