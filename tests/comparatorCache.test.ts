import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { COMPARATOR_SNAPSHOT_CACHE_CAPACITY } from '../src/ui/components/scenarios/ScenarioComparatorView';
import { LruCache } from '../src/ui/utils/lruCache';

describe('D-14: cache LRU de retratos no Comparador', () => {
  it('limita o cache de retratos à capacidade definida e despeja os anos menos recentes', () => {
    expect(COMPARATOR_SNAPSHOT_CACHE_CAPACITY).toBe(60);

    const cache = new LruCache<number, number[]>(COMPARATOR_SNAPSHOT_CACHE_CAPACITY);
    for (let y = 0; y < 200; y++) {
      cache.set(y, [y]);
    }

    expect(cache.size).toBe(COMPARATOR_SNAPSHOT_CACHE_CAPACITY);
    expect(cache.has(0)).toBe(false);
    expect(cache.has(139)).toBe(false);
    expect(cache.has(140)).toBe(true);
    expect(cache.has(199)).toBe(true);

    // Accessing year 140 refreshes recency so year 141 is evicted next
    expect(cache.get(140)).toEqual([140]);
    cache.set(200, [200]);
    expect(cache.size).toBe(COMPARATOR_SNAPSHOT_CACHE_CAPACITY);
    expect(cache.has(140)).toBe(true);
    expect(cache.has(141)).toBe(false);
  });

  it('mantém os caches LRU fora do estado React em ScenarioComparatorView', () => {
    const src = fs.readFileSync(
      path.resolve(process.cwd(), 'src/ui/components/scenarios/ScenarioComparatorView.tsx'),
      'utf8'
    );

    expect(src).toContain('useRef<LruCache<number, PersonYearSnapshot[]>>');
    expect(src).not.toContain('snapshotsByYear:');
  });
});
