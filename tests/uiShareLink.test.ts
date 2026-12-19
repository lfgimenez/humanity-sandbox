import { describe, expect, it } from 'vitest';
import { SCENARIO_PRESETS } from '../src/scenarios/presets';
import { hashWithRoute } from '../src/ui/hooks/useHashRoute';
import { buildShareHash, parseShareParams, scenarioFromShare, shareMatches } from '../src/ui/utils/shareLink';

const baseline = SCENARIO_PRESETS.baseline!;
const other = Object.values(SCENARIO_PRESETS).find((s) => s.id !== 'baseline')!;

describe('Interface: cenário e semente no hash (F-10)', () => {
  it('o link reabre o mesmo cenário e a mesma semente', () => {
    const scenario = { ...other, seed: 1234, durationYears: 321 };
    const hash = buildShareHash('simular', scenario);
    expect(hash).toBe(`#/simular?cenario=${other.id}&semente=1234&anos=321`);
    const params = parseShareParams(hash)!;
    expect(params).toEqual({ scenarioId: other.id, seed: 1234, years: 321 });
    const reopened = scenarioFromShare(params)!;
    expect(reopened.id).toBe(other.id);
    expect(reopened.seed).toBe(1234);
    expect(reopened.durationYears).toBe(321);
    expect(reopened.government).toEqual(other.government);
    expect(shareMatches(params, reopened)).toBe(true);
    expect(shareMatches(params, baseline)).toBe(false);
  });

  it('sem parâmetros (estado vazio), não há cenário no link', () => {
    expect(parseShareParams('')).toBeNull();
    expect(parseShareParams('#/simular')).toBeNull();
    expect(parseShareParams('#/comparar?tema=escuro')).toBeNull();
  });

  it('cenário desconhecido é ignorado', () => {
    expect(parseShareParams('#/simular?cenario=nao_existe&semente=1')).toBeNull();
  });

  it('semente ou horizonte inválidos caem nos valores do cenário pronto', () => {
    const p = parseShareParams('#/simular?cenario=baseline&semente=-4&anos=999999')!;
    expect(p.seed).toBe(baseline.seed);
    expect(p.years).toBe(baseline.durationYears);
    const q = parseShareParams('#/simular?cenario=baseline&semente=abc&anos=0')!;
    expect(q.seed).toBe(baseline.seed);
    expect(q.years).toBe(baseline.durationYears);
    expect(parseShareParams('#/simular?cenario=baseline&semente=99999999999')!.seed).toBe(baseline.seed);
  });

  it('cenário editado não vai no link: fica só a rota', () => {
    expect(buildShareHash('novo', { ...baseline, id: 'custom_abc' })).toBe('#/novo');
  });

  it('trocar de rota mantém o cenário e a semente', () => {
    expect(hashWithRoute('#/simular?cenario=baseline&semente=7&anos=100', 'comparar')).toBe(
      '#/comparar?cenario=baseline&semente=7&anos=100'
    );
    expect(hashWithRoute('', 'novo')).toBe('#/novo');
  });
});
