import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('Botão Relatório do cabeçalho (L6)', () => {
  const src = readFileSync('src/ui/layout/AppHeader.tsx', 'utf8');

  it('fica sempre com contorno: o estado "relatório novo" é um ponto, não preenchimento', () => {
    expect(src).not.toMatch(/variant=\{reportIsPrimary/);
    expect(src).toMatch(/Relatório\s*\{reportIsPrimary &&/);
  });
});
