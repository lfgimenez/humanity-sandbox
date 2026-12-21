import { describe, expect, it } from 'vitest';
import { SCORE_WEIGHT_PROFILES, reweightScore } from '../src/engine/scoring';
import { summarizeSeedScores, type SeedScore } from '../src/engine/seedScores';
import type { ScorePillarKey } from '../src/engine/types';
import { SCENARIO_PRESETS } from '../src/scenarios/presets';
import type { RankEntry } from '../src/ui/screens/compare/rankingModel';
import {
  buildRankingReport,
  formatRankingReportAsMarkdown,
  rankingReportCsv,
  seedHistoryHash,
} from '../src/ui/screens/compare/rankingReport';

type Pillars = Record<ScorePillarKey, number>;

function pillars(p: Partial<Pillars>, base = 5): Pillars {
  return {
    wellbeing: base,
    prosperity: base,
    equity: base,
    institutions: base,
    environment: base,
    demography: base,
    ...p,
  };
}

/** Sementes 1 a n com pilares em torno de `base`, com variação pequena e determinística. */
function entry(key: string, p: Partial<Pillars>, base: number, n = 20, spread = 0.1): RankEntry {
  const scenario = SCENARIO_PRESETS[key] ?? { ...SCENARIO_PRESETS.baseline!, id: 'custom_x', namePt: 'Meu cenário' };
  const scores: SeedScore[] = Array.from({ length: n }, (_, i) => {
    const jitter = ((i % 5) - 2) * spread;
    const pl = pillars(
      Object.fromEntries(Object.entries(p).map(([k, v]) => [k, (v as number) + jitter])) as Partial<Pillars>,
      base + jitter
    );
    return { seed: i + 1, overall: reweightScore(pl, 0, false), extinct: false, pillars: pl, deductions: 0 };
  });
  return { key, namePt: scenario.namePt, scenario, summary: summarizeSeedScores(scores) };
}

describe('R11: relatório do ranking', () => {
  const entries = [
    entry('social_democracy', { wellbeing: 8, equity: 8 }, 6),
    entry('baseline', {}, 5.5),
    entry('autocracy', { prosperity: 7 }, 4),
    entry('anarchy', {}, 3),
  ];

  it('explica o 1º pilar por pilar contra o 2º e a mediana dos outros', () => {
    const r = buildRankingReport({ entries, profileLabel: 'Equilibrado', runs: 20, years: 100 });
    expect(r.leader?.namePt).toBe(SCENARIO_PRESETS.social_democracy!.namePt);
    expect(r.pillars).toHaveLength(6);
    const wb = r.pillars.find((p) => p.key === 'wellbeing')!;
    expect(wb.deltaSecond).toBeCloseTo(2.5, 1);
    expect(wb.deltaOthers).toBeGreaterThan(0);
    expect(r.whyText).toContain('vence sobretudo em');
    expect(r.summary).toHaveLength(5);
  });

  it('mostra a posição de cada cenário nos quatro perfis de peso, sem rodar de novo', () => {
    const r = buildRankingReport({ entries, profileLabel: 'Equilibrado', runs: 20, years: 100 });
    expect(r.profiles).toHaveLength(4);
    for (const p of r.profiles) expect(Object.keys(p.ranks)).toHaveLength(Object.keys(SCORE_WEIGHT_PROFILES).length);
    expect(r.leaderHolds).toBe(true);
    expect(r.profilesText.length).toBeGreaterThan(0);
  });

  it('detecta quando o 1º lugar muda com o perfil', () => {
    const swap = [
      entry('social_democracy', { wellbeing: 9, environment: 1 }, 5),
      entry('baseline', { environment: 9.5, wellbeing: 3 }, 5),
    ];
    const r = buildRankingReport({ entries: swap, profileLabel: 'Equilibrado', runs: 20, years: 100 });
    expect(r.leaderHolds).toBe(false);
    expect(r.orderHolds).toBe(false);
    expect(r.profilesText).toContain('muda com o perfil');
  });

  it('marca empate técnico entre cenários próximos', () => {
    const close = [entry('baseline', {}, 5, 20, 0.5), entry('autocracy', {}, 5.05, 20, 0.5), entry('anarchy', {}, 1)];
    const r = buildRankingReport({ entries: close, profileLabel: 'Equilibrado', runs: 20, years: 100 });
    expect(r.ties).toHaveLength(1);
    expect(r.ties[0]!.fromRank).toBe(1);
    expect(r.ties[0]!.toRank).toBe(2);
    expect(r.tiesText).toContain('Empate técnico');
  });

  it('dá melhor e pior semente com link para Simular, menos para cenário que não é pronto', () => {
    const withCustom = [...entries, entry('current', {}, 2)];
    const r = buildRankingReport({ entries: withCustom, profileLabel: 'Equilibrado', runs: 20, years: 150 });
    const sd = r.extremes.find((e) => e.key === 'social_democracy')!;
    expect(sd.best.score).toBeGreaterThanOrEqual(sd.worst.score);
    expect(sd.best.hash).toBe(`#/simular?cenario=social_democracy&semente=${sd.best.seed}&anos=150`);
    const custom = r.extremes.find((e) => e.key === 'current')!;
    expect(custom.best.hash).toBeNull();
    expect(seedHistoryHash(withCustom[0]!, 3, 100)).toBe('#/simular?cenario=social_democracy&semente=3&anos=100');
  });

  it('exporta Markdown e CSV com as seções novas', () => {
    const r = buildRankingReport({ entries, profileLabel: 'Equilibrado', runs: 20, years: 100 });
    const md = formatRankingReportAsMarkdown(r, 'http://x');
    expect(md).toContain('# Relatório do ranking');
    expect(md).toContain('## Por que o 1º vence');
    expect(md).toContain('## Empates técnicos');
    expect(md).toContain('## A ordem resiste aos perfis de peso?');
    expect(md).toContain('](http://x#/simular?cenario=');
    const csv = rankingReportCsv(r);
    expect(csv).toContain('Posição por perfil de peso');
    expect(csv.split('\n')[1]).toContain(';');
  });
});
