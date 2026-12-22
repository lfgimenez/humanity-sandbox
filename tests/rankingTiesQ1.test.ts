import { describe, expect, it } from 'vitest';
import { isTechnicalTie, summarizeSeedScores, type SeedScore } from '../src/engine/seedScores';
import { SCENARIO_PRESETS } from '../src/scenarios/presets';
import { buildRanking, type RankEntry } from '../src/ui/screens/compare/rankingModel';
import { tieGroups } from '../src/ui/screens/compare/rankingReport';

/** Notas espalhadas de forma regular em torno do centro, de −spread a +spread. */
function scores(center: number, spread: number, n: number): SeedScore[] {
  return Array.from({ length: n }, (_, i) => ({
    seed: i + 1,
    overall: center + spread * ((2 * i) / (n - 1) - 1),
    extinct: false,
  }));
}

function entry(key: string, center: number, spread: number, n: number): RankEntry {
  return {
    key,
    namePt: key,
    scenario: { ...SCENARIO_PRESETS.baseline!, id: key, namePt: key },
    summary: summarizeSeedScores(scores(center, spread, n)),
  };
}

describe('Q1: empate técnico pela incerteza da mediana', () => {
  it('mais sementes separam a mesma diferença', () => {
    const tie = (n: number) =>
      isTechnicalTie(summarizeSeedScores(scores(7, 1, n)), summarizeSeedScores(scores(7.4, 1, n)));
    expect(tie(10)).toBe(true);
    expect(tie(200)).toBe(false);
  });

  it('poucas extinções não fazem cenários distantes empatarem', () => {
    const withExtinctions = scores(7.6, 0.4, 50).map((s, i) => (i % 25 === 0 ? { ...s, overall: 1.5, extinct: true } : s));
    expect(isTechnicalTie(summarizeSeedScores(withExtinctions), summarizeSeedScores(scores(6.9, 0.4, 50)))).toBe(false);
  });

  it('o empate não passa de vizinho em vizinho: todo membro empata com o primeiro do grupo', () => {
    const rows = buildRanking(Array.from({ length: 12 }, (_, i) => entry(`c${i}`, 8 - i * 0.2, 1, 50)));
    // Cada vizinho empata com o seguinte; o primeiro e o último não.
    expect(isTechnicalTie(rows[0]!.entry.summary, rows[1]!.entry.summary)).toBe(true);
    expect(isTechnicalTie(rows[0]!.entry.summary, rows[11]!.entry.summary)).toBe(false);
    const groups = tieGroups(rows);
    expect(groups.length).toBeGreaterThan(1);
    for (const g of groups) {
      for (let r = g.fromRank + 1; r <= g.toRank; r += 1) {
        expect(isTechnicalTie(rows[g.fromRank - 1]!.entry.summary, rows[r - 1]!.entry.summary)).toBe(true);
      }
    }
    expect(rows[0]!.tieNote).not.toContain('12º');
  });
});
