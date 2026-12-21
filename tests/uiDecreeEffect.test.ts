import { describe, expect, it } from 'vitest';
import type { DecreeId, SimulationEvent } from '../src/engine/types';
import { BASELINE_SCENARIO } from '../src/scenarios/presets';
import {
  DECREE_EFFECT_SEEDS,
  decreeEffectMarkdown,
  decreesWithout,
  manualPatchCount,
  manualPatchNote,
  measureDecreeAcrossSeeds,
  measureDecreeEffect,
  runDecreeHistory,
  summarizeDecreeSeeds,
  type DecreeEffect,
  type DecreeEffectClient,
} from '../src/ui/narrative/decreeEffect';
import { makeMockClient } from './helpers/mockClient';

const decrees = [
  { year: 5, decreeId: 'education_expansion' as DecreeId },
  { year: 20, decreeId: 'universal_basic_income' as DecreeId },
];
const scenario = { ...BASELINE_SCENARIO, seed: 3, durationYears: 30 };

function effect(seed: number, delta: number): DecreeEffect {
  return { seed, withScore: 6 + delta, withoutScore: 6, delta, pillars: [] };
}

describe('U1: medir o efeito de um decreto', () => {
  it('tira só o decreto escolhido e mantém os outros', () => {
    expect(decreesWithout(decrees, 0)).toEqual([decrees[1]]);
    expect(decreesWithout(decrees, 1)).toEqual([decrees[0]]);
    expect(decreesWithout(decrees, 7)).toEqual(decrees);
  });

  it('refaz a história com os decretos nos mesmos anos', async () => {
    const c = makeMockClient();
    const h = await runDecreeHistory(c, scenario, 30, decrees);
    expect(h.metrics).toHaveLength(31);
    const years = h.events.filter((e) => e.type === 'decree').map((e) => e.year);
    expect(years).toEqual([5, 20]);
  });

  it('compara as duas rodadas na Nota e em cada pilar, e encerra os workers', async () => {
    const clients: ReturnType<typeof makeMockClient>[] = [];
    const createClient = (): DecreeEffectClient => {
      const c = makeMockClient();
      clients.push(c);
      return c;
    };
    const e = await measureDecreeEffect({ createClient, scenario, decrees, index: 0, years: 30 });
    expect(e.seed).toBe(3);
    expect(e.delta).toBeCloseTo(e.withScore - e.withoutScore, 1);
    expect(e.pillars).toHaveLength(6);
    for (const p of e.pillars) expect(p.delta).toBeCloseTo(p.withScore - p.withoutScore, 1);
    expect(clients).toHaveLength(2);
    expect(clients.every((c) => c.terminated)).toBe(true);
  });

  it('sem diferença, medir o decreto que não existe dá diferença zero', async () => {
    const e = await measureDecreeEffect({
      createClient: makeMockClient,
      scenario,
      decrees,
      index: 9,
      years: 20,
    });
    expect(e.delta).toBe(0);
  });

  it('roda as sementes 1 a 10, com progresso', async () => {
    const progress: number[] = [];
    const s = await measureDecreeAcrossSeeds({
      createClient: makeMockClient,
      scenario,
      decrees,
      index: 0,
      years: 12,
      seeds: [1, 2, 3],
      onProgress: (done) => progress.push(done),
    });
    expect(s.seeds).toBe(3);
    expect(progress).toEqual([0, 1, 2, 3]);
    expect(s.helps + s.hurts + s.ties).toBe(3);
    expect(DECREE_EFFECT_SEEDS).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  it('cancela: rejeita com AbortError e encerra os workers', async () => {
    const clients: ReturnType<typeof makeMockClient>[] = [];
    const ctl = new AbortController();
    const p = measureDecreeEffect({
      createClient: () => {
        const c = makeMockClient();
        clients.push(c);
        return c;
      },
      scenario,
      decrees,
      index: 0,
      years: 30,
      signal: ctl.signal,
    });
    ctl.abort();
    await expect(p).rejects.toMatchObject({ name: 'AbortError' });
    expect(clients.every((c) => c.terminated)).toBe(true);
  });

  it('diz se o efeito se mantém, é tendência ou depende da semente', () => {
    const holds = summarizeDecreeSeeds(Array.from({ length: 10 }, (_, i) => effect(i + 1, i < 8 ? 0.5 : -0.3)), 100, 'Renda básica');
    expect(holds.helps).toBe(8);
    expect(holds.shareHelps).toBeCloseTo(0.8, 2);
    expect(holds.verdict).toBe('se mantém');
    expect(holds.text).toContain('melhora a Nota em 8 (80%)');

    const trend = summarizeDecreeSeeds(Array.from({ length: 10 }, (_, i) => effect(i + 1, i < 6 ? 0.5 : -0.3)), 100, 'X');
    expect(trend.verdict).toBe('tendência');

    const mixed = summarizeDecreeSeeds(Array.from({ length: 10 }, (_, i) => effect(i + 1, i % 2 ? 0.5 : -0.5)), 100, 'X');
    expect(mixed.verdict).toBe('depende da semente');

    const hurts = summarizeDecreeSeeds(Array.from({ length: 10 }, (_, i) => effect(i + 1, -0.4)), 100, 'X');
    expect(hurts.verdict).toBe('se mantém');
    expect(hurts.medianDelta).toBeLessThan(0);
    expect(hurts.text).toContain('piora a Nota');
  });

  it('avisa das reformas manuais, que a medida não refaz', () => {
    const ev = (manual: boolean): SimulationEvent =>
      ({ year: 1, type: 'decree', descriptionPt: 'x', metadata: manual ? { manualPatch: true } : { decreeId: 'x' } }) as unknown as SimulationEvent;
    expect(manualPatchCount([ev(true), ev(false), ev(true)])).toBe(2);
    expect(manualPatchNote(0)).toBeNull();
    expect(manualPatchNote(1)).toContain('1 reforma manual');
    expect(manualPatchNote(2)).toContain('2 reformas manuais');
  });

  it('exporta no Markdown só o que foi medido', () => {
    expect(decreeEffectMarkdown(null)).toEqual([]);
    expect(
      decreeEffectMarkdown([{ index: 0, year: 5, decreeId: 'education_expansion', namePt: 'Educação', single: null, seeds: null }])
    ).toEqual([]);
    const md = decreeEffectMarkdown([
      { index: 0, year: 5, decreeId: 'education_expansion', namePt: 'Expansão da educação', single: effect(3, 0.4), seeds: null },
    ]).join('\n');
    expect(md).toContain('## Efeito medido dos decretos');
    expect(md).toContain('### Ano 5: Expansão da educação');
    expect(md).toContain('+0,40');
  });
});

describe('U1: o relatório em Markdown traz o efeito medido', () => {
  it('só quando foi calculado', async () => {
    const { formatReportAsMarkdown, buildScenarioFullReport } = await import('../src/ui/narrative/reportBuilder');
    const c = makeMockClient();
    const h = await runDecreeHistory(c, scenario, 30, decrees);
    const report = buildScenarioFullReport({
      scenario,
      activeGovernmentNamePt: 'Governo',
      activeEconomyNamePt: 'Economia',
      metrics: h.metrics,
      events: h.events,
      civilizationEnded: false,
      endCause: null,
      lineageReport: null,
      decreesAppliedCount: 2,
    })!;
    const without = formatReportAsMarkdown(report, 'Síntese.', {});
    expect(without).not.toContain('Efeito medido dos decretos');
    const withEffect = formatReportAsMarkdown(report, 'Síntese.', {
      decreeEffects: [
        { index: 0, year: 5, decreeId: 'education_expansion', namePt: 'Expansão da educação', single: effect(3, 0.4), seeds: null },
      ],
    });
    expect(withEffect).toContain('## Efeito medido dos decretos');
  });
});
