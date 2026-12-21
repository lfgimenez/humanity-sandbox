import { describe, expect, it } from 'vitest';
import { modalHeightClasses } from '../src/ui/primitives/Modal';

describe('P0-1: altura dos modais', () => {
  it('modal alto tem altura fixa e não cresce com o conteúdo', () => {
    const c = modalHeightClasses(true).split(' ');
    expect(c).toContain('sm:h-[92vh]');
    expect(c).not.toContain('sm:h-auto');
  });

  it('modal comum cresce até 90% da tela', () => {
    const c = modalHeightClasses(false).split(' ');
    expect(c).toContain('sm:max-h-[90vh]');
    expect(c).toContain('sm:h-auto');
  });
});
