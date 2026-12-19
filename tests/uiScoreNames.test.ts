import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SCORE_NAMES_PT } from '../src/engine/scoring';

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return sources(p);
    return /\.(ts|tsx)$/.test(name) ? [p] : [];
  });
}

const files = sources('src/ui').map((path) => ({ path, text: readFileSync(path, 'utf8') }));

describe('Interface: nomes da nota (S-08) e referência do Ano 0 (S-05)', () => {
  it('nenhum texto da interface usa "Score Geral", "Score Composto" ou "Score Anual"', () => {
    const hits = files.filter((f) => /Score (Geral|Composto|Anual)/.test(f.text)).map((f) => f.path);
    expect(hits).toEqual([]);
  });

  it('a interface usa os dois nomes do motor', () => {
    expect(SCORE_NAMES_PT).toEqual({ year: 'Nota do ano', scenario: 'Nota do cenário' });
    const all = files.map((f) => f.text).join('\n');
    expect(all).toContain(SCORE_NAMES_PT.year);
    expect(all).toContain(SCORE_NAMES_PT.scenario);
  });

  it('computeSnapshotScore na interface sempre recebe a referência do Ano 0', () => {
    const calls = files.flatMap((f) =>
      [...f.text.matchAll(/computeSnapshotScore\(([^)]*)\)/g)].map((m) => ({ path: f.path, args: m[1]! }))
    );
    expect(calls.length).toBeGreaterThan(0);
    for (const c of calls) expect(c.args, c.path).toContain('reference');
  });
});
