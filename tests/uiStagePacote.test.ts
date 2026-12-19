import { describe, expect, it } from 'vitest';
import type { SimulationEvent } from '../src/engine/types';
import { packDots, pickDotPeople } from '../src/ui/stage/districtLayout';
import { annotateRegimeSpans, regimeSpanTitle, buildRegimeSpans, buildTimelineMarks, classifyEvent } from '../src/ui/utils/eventMarks';
import { formatSigned, formatUsdShort } from '../src/ui/utils/format';

describe('Interface: mapa de distritos (D-05)', () => {
  it('cabe todo mundo em um ponto por habitante enquanto a área comporta', () => {
    const layout = packDots(60, 246, 150);
    expect(layout.perDot).toBe(1);
    expect(layout.dots).toBe(60);
    expect(layout.cols * layout.rows).toBeGreaterThanOrEqual(60);
  });

  it('agrupa em amostra regular quando nem a célula mínima comporta', () => {
    const layout = packDots(20000, 246, 150);
    expect(layout.perDot).toBeGreaterThan(1);
    const people = Array.from({ length: 20000 }, (_, i) => i);
    const picked = pickDotPeople(people, layout);
    expect(picked.length).toBeLessThanOrEqual(layout.cols * layout.rows);
    expect(picked[0]).toBe(0);
  });

  it('não desenha ponto sem habitante', () => {
    expect(packDots(0, 246, 150).dots).toBe(0);
  });
});

function ev(year: number, type: SimulationEvent['type'], eventType?: string): SimulationEvent {
  return { year, type, descriptionPt: `evento ${year}`, metadata: eventType ? { eventType } : undefined };
}

describe('Interface: marcas da linha do tempo (D-06)', () => {
  it('dá forma por tipo de evento', () => {
    expect(classifyEvent(ev(10, 'global_event', 'drought'))?.shape).toBe('triangle');
    expect(classifyEvent(ev(10, 'global_event', 'economic_crisis'))?.shape).toBe('diamond');
    expect(classifyEvent(ev(10, 'global_event', 'pandemic'))?.shape).toBe('circle');
    expect(classifyEvent(ev(10, 'regime_change'))?.shape).toBe('square');
    expect(classifyEvent(ev(10, 'birth'))).toBeNull();
  });

  it('agrupa eventos que ficam a poucos pixels e mantém a marca mais grave', () => {
    const marks = buildTimelineMarks(
      [ev(100, 'global_event', 'drought'), ev(101, 'global_event', 'economic_crisis'), ev(300, 'regime_change')],
      500
    );
    expect(marks).toHaveLength(2);
    expect(marks[0]!.events).toHaveLength(2);
    expect(marks[0]!.info.kind).toBe('crisis');
  });

  it('lê as faixas de regime do governo ativo em cada ano', () => {
    const spans = buildRegimeSpans([
      { year: 0, governmentId: 'a' },
      { year: 1, governmentId: 'a' },
      { year: 2, governmentId: 'b' },
      { year: 3, governmentId: 'b' },
    ]);
    expect(spans).toEqual([
      { fromYear: 0, toYear: 2, governmentId: 'a' },
      { fromYear: 2, toYear: 3, governmentId: 'b' },
    ]);
  });
});

describe('Interface: faixa de regime com a forma da transição (F-08)', () => {
  const spans = buildRegimeSpans([
    { year: 0, governmentId: 'a' },
    { year: 1, governmentId: 'a' },
    { year: 2, governmentId: 'b' },
    { year: 3, governmentId: 'b' },
    { year: 4, governmentId: 'c' },
  ]);
  const change = (year: number, to: string, transitionType: string, violent: boolean, conflictYears: number) =>
    ({
      year,
      type: 'regime_change',
      descriptionPt: 'troca',
      metadata: { from: 'x', to, transitionType, violent, conflictYears },
    }) as const;

  it('um segmento por período, com o evento que abriu cada um', () => {
    const out = annotateRegimeSpans(spans, [change(1, 'b', 'golpe militar', true, 2), change(4, 'c', 'reforma pacífica', false, 0)]);
    expect(out).toHaveLength(3);
    expect(out[0]!.entry).toBeNull();
    expect(out[1]!.entry).toEqual({ transitionType: 'golpe militar', violent: true, conflictYears: 2 });
    expect(out[2]!.entry).toEqual({ transitionType: 'reforma pacífica', violent: false, conflictYears: 0 });
    expect(regimeSpanTitle('Junta', out[1]!)).toBe('Junta: anos 2 a 4. Entrou por golpe militar (violenta, 2 anos de conflito)');
    expect(regimeSpanTitle('Social-democracia', out[2]!)).toContain('pacífica');
  });

  it('sem eventos (estado vazio), as faixas ficam sem forma de entrada', () => {
    const out = annotateRegimeSpans(spans, []);
    expect(out.map((s) => s.entry)).toEqual([null, null, null]);
    expect(regimeSpanTitle('A', out[0]!)).toBe('A: anos 0 a 2');
    expect(annotateRegimeSpans([], [])).toEqual([]);
  });
});

describe('Interface: formatação curta', () => {
  it('escreve renda e variação em português', () => {
    expect(formatUsdShort(7900)).toBe('7,9 mil');
    expect(formatUsdShort(117000)).toBe('117 mil');
    expect(formatUsdShort(842)).toBe('842');
    expect(formatSigned(7)).toBe('+7');
    expect(formatSigned(-0.02, 2)).toBe('−0,02');
    expect(formatSigned(0.001, 2)).toBe('0,00');
  });
});
