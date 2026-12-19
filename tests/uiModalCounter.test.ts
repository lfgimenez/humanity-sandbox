import { describe, expect, it } from 'vitest';
import { isAnyModalOpen, registerOpenModal } from '../src/ui/hooks/modalCounter';

describe('D-13: contador de modais abertos', () => {
  it('liga os atalhos de novo só quando o último modal fecha', () => {
    expect(isAnyModalOpen()).toBe(false);
    const a = registerOpenModal();
    const b = registerOpenModal();
    expect(isAnyModalOpen()).toBe(true);
    a();
    expect(isAnyModalOpen()).toBe(true);
    b();
    expect(isAnyModalOpen()).toBe(false);
  });

  it('ignora a liberação repetida do mesmo modal', () => {
    const a = registerOpenModal();
    const b = registerOpenModal();
    a();
    a();
    expect(isAnyModalOpen()).toBe(true);
    b();
    expect(isAnyModalOpen()).toBe(false);
  });
});
