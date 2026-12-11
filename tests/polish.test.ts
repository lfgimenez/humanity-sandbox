import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { getLegendItems } from '../src/ui/utils/colors';
import { LruCache } from '../src/ui/utils/lruCache';

function collectTsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectTsFiles(full));
    } else if (entry.isFile() && (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx'))) {
      out.push(full);
    }
  }
  return out;
}

describe('Phase 6 Polish, Memory Bounds & Compliance Audits', () => {
  it('bounds snapshot cache with LruCache eviction and recency promotion', () => {
    const cache = new LruCache<number, string>(3);
    cache.set(1, 'y1');
    cache.set(2, 'y2');
    cache.set(3, 'y3');
    expect(cache.size).toBe(3);

    // Access key 1 so key 2 becomes least recently used
    expect(cache.get(1)).toBe('y1');

    cache.set(4, 'y4');
    expect(cache.size).toBe(3);
    expect(cache.has(2)).toBe(false);
    expect(cache.has(1)).toBe(true);
    expect(cache.has(3)).toBe(true);
    expect(cache.has(4)).toBe(true);

    expect(cache.delete(3)).toBe(true);
    expect(cache.size).toBe(2);
    cache.clear();
    expect(cache.size).toBe(0);
  });

  it('uses zero localStorage or sessionStorage across all src/ modules (in-memory only)', () => {
    const srcRoot = path.resolve(process.cwd(), 'src');
    const files = collectTsFiles(srcRoot);
    expect(files.length).toBeGreaterThan(20);

    const forbidden = ['localStorage.', 'sessionStorage.', 'window.localStorage', 'window.sessionStorage'];
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      for (const token of forbidden) {
        expect(content, `Unexpected ${token} in ${file}`).not.toContain(token);
      }
    }
  });

  it('provides distinct colorblind-accessible legends for every map color mode', () => {
    const modes = ['income', 'health', 'happiness', 'religion', 'ethnicity', 'age', 'education'] as const;
    for (const mode of modes) {
      const std = getLegendItems(mode, false);
      const cb = getLegendItems(mode, true);
      expect(std.length).toBeGreaterThanOrEqual(2);
      expect(cb.length).toBe(std.length);
      expect(cb.map((x) => x.label)).toEqual(std.map((x) => x.label));
      expect(cb.map((x) => x.color)).not.toEqual(std.map((x) => x.color));
    }
  });
});
