import { describe, expect, it } from 'vitest';
import { joinPt } from '../src/ui/utils/format';

describe('P2-14: lista em português', () => {
  it('junta com vírgula e "e" no último', () => {
    expect(joinPt([])).toBe('');
    expect(joinPt(['A'])).toBe('A');
    expect(joinPt(['A', 'B'])).toBe('A e B');
    expect(joinPt(['Cristianismo', 'Islamismo', 'Hinduísmo', 'Budismo'])).toBe(
      'Cristianismo, Islamismo, Hinduísmo e Budismo'
    );
  });
});

import { formatSigned } from '../src/ui/utils/format';

describe('P2-15: eixo de valores sem zero negativo', () => {
  it('mostra 0,0 para valor que arredonda a zero', () => {
    expect(formatSigned(-0.04, 1)).toBe('0,0');
    expect(formatSigned(0.3, 1)).toBe('+0,3');
    expect(formatSigned(-0.3, 1)).toBe('−0,3');
  });
});

import { ppChangeTone, truncateAtWord } from '../src/ui/utils/seculosModel';

describe('P2-17: Séculos', () => {
  it('variação pequena de pontos percentuais é neutra', () => {
    expect(ppChangeTone(-1)).toBe('neutral');
    expect(ppChangeTone(1.9)).toBe('neutral');
    expect(ppChangeTone(-5)).toBe('bad');
    expect(ppChangeTone(5)).toBe('good');
  });
  it('corta no limite de palavra com reticências', () => {
    expect(truncateAtWord('curto', 74)).toBe('curto');
    const out = truncateAtWord('A coalizão venceu com plataforma de reformas amplas e estáveis', 30);
    expect(out.endsWith('…')).toBe(true);
    expect(out).toBe('A coalizão venceu com…');
    expect(out).not.toMatch(/ pl…$/);
    expect(out.length).toBeLessThanOrEqual(31);
  });
});

import { yearFromRatio } from '../src/ui/transport/Timeline';

describe('P2-21: fim da linha do tempo', () => {
  it('encaixa no último ano perto do fim da trilha', () => {
    expect(yearFromRatio(0.99, 100, 100)).toBe(100);
    expect(yearFromRatio(0.985, 100, 100)).toBe(100);
    expect(yearFromRatio(0.5, 100, 100)).toBe(50);
    expect(yearFromRatio(0.96, 100, 100)).toBe(96);
  });
  it('respeita o último ano já simulado', () => {
    expect(yearFromRatio(1, 100, 60)).toBe(60);
  });
});

import { horizonReachedNotice } from '../src/ui/utils/decreeStatus';

describe('E2: aviso de horizonte atingido', () => {
  it('cita os lugares que existem e não a tela Configurar', () => {
    const msg = horizonReachedNotice(100);
    expect(msg).toContain('100 anos');
    expect(msg).toContain('Mais controles');
    expect(msg).toContain('Novo experimento');
    expect(msg).not.toContain('Configurar');
  });
});
