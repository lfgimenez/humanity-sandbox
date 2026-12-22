import { describe, expect, it } from 'vitest';
import { scoreSeed, summarizeSeedScores, type SeedScore } from '../src/engine/seedScores';
import { SCENARIO_PRESETS } from '../src/scenarios/presets';
import type { RankEntry } from '../src/ui/screens/compare/rankingModel';
import {
  buildRankingReport,
  formatRankingReportAsMarkdown,
  rankingReportCsv,
} from '../src/ui/screens/compare/rankingReport';

function entry(key: string, list: Array<Partial<SeedScore>>): RankEntry {
  const scenario = SCENARIO_PRESETS[key]!;
  return {
    key,
    namePt: scenario.namePt,
    scenario,
    summary: summarizeSeedScores(list.map((s, i) => ({ seed: i + 1, overall: 7, extinct: false, ...s }))),
  };
}

const build = (entries: RankEntry[]) =>
  buildRankingReport({ entries, profileLabel: 'Equilibrado', runs: 4, years: 1000 });

describe('Q2: extinção e permanência do regime no relatório do ranking', () => {
  it('a nota da semente guarda o tempo no regime inicial e se ele chegou ao fim', () => {
    const locked = scoreSeed({ ...SCENARIO_PRESETS.autocracy!, regimeLocked: true }, 1, 60);
    expect(locked.initialRegimeShare).toBe(1);
    expect(locked.endsInInitialRegime).toBe(true);
    const free = scoreSeed(SCENARIO_PRESETS.anarchy!, 1, 200);
    expect(free.initialRegimeShare).toBeGreaterThan(0);
    expect(free.initialRegimeShare).toBeLessThan(1);
  });

  it('separa a mediana de todas as sementes da mediana das sobreviventes', () => {
    const r = build([
      entry('oligarchy_extractivist', [
        { overall: 1.5, extinct: true, initialRegimeShare: 0.4, endsInInitialRegime: true },
        { overall: 1.5, extinct: true, initialRegimeShare: 0.4, endsInInitialRegime: false },
        { overall: 6, initialRegimeShare: 0.01, endsInInitialRegime: false },
        { overall: 7, initialRegimeShare: 0.03, endsInInitialRegime: false },
      ]),
      entry('baseline', Array(4).fill({ initialRegimeShare: 0.8, endsInInitialRegime: true })),
    ]);
    const o = r.survival.find((s) => s.key === 'oligarchy_extractivist')!;
    expect(o).toMatchObject({ extinctRuns: 2, runs: 4, median: 3.75, survivorMedian: 6.5, endsInInitial: 0, survivors: 2 });
    expect(o.initialShare).toBeCloseTo(0.215, 3);
    expect(r.survivalText).toContain('1 de 2 cenários');
    expect(r.summary).toHaveLength(5);
    const md = formatRankingReportAsMarkdown(r);
    expect(md).toContain('## Sobrevivência e permanência do regime');
    expect(md).toContain('2 de 4');
    expect(rankingReportCsv(r)).toContain('Sobrevivência e permanência do regime');
  });

  it('sem extinção, as duas medianas são iguais até no arredondamento', () => {
    const r = build([entry('baseline', [{ overall: 7.38 }, { overall: 7.39 }])]);
    expect(r.survival[0]!.survivorMedian).toBe(r.survival[0]!.median);
  });

  it('cenário extinto em todas as sementes fica sem mediana de sobreviventes', () => {
    const r = build([entry('baseline', Array(4).fill({ overall: 1.5, extinct: true }))]);
    expect(r.survival[0]!.survivorMedian).toBeNull();
    expect(r.survival[0]!.initialShare).toBeNull();
    expect(formatRankingReportAsMarkdown(r)).toContain('—');
  });
});
