import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function sources(dir: string): Array<{ path: string; text: string }> {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return sources(p);
    return /\.(ts|tsx)$/.test(name) ? [{ path: p, text: readFileSync(p, 'utf8') }] : [];
  });
}

describe('Interface: rótulos (M-16)', () => {
  const files = sources('src/ui');

  it('"Índice de Preços" virou "Índice de escassez" na interface e no relatório', () => {
    expect(files.filter((f) => /índice de preços/i.test(f.text)).map((f) => f.path)).toEqual([]);
    const chart = files.find((f) => f.path.replace(/\\/g, '/').endsWith('stats/statsCharts.ts'))!;
    const report = files.find((f) => f.path.replace(/\\/g, '/').endsWith('narrative/reportBuilder.ts'))!;
    expect(chart.text).toContain('Índice de escassez');
    expect(report.text).toContain("makeRow('Índice de escassez'");
  });
});
