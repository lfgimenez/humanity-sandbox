import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SeededPRNG } from '../src/engine/prng';

function collectTsFiles(dir: string): string[] {
  const entries = readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectTsFiles(full));
    } else if (entry.name.endsWith('.ts')) {
      files.push(full);
    }
  }
  return files;
}

describe('SeededPRNG (mulberry32)', () => {
  it('produces identical sequences for the same seed', () => {
    const a = new SeededPRNG(123456);
    const b = new SeededPRNG(123456);
    const seqA = Array.from({ length: 50 }, () => a.next());
    const seqB = Array.from({ length: 50 }, () => b.next());
    expect(seqA).toEqual(seqB);
  });

  it('produces different sequences for different seeds', () => {
    const a = new SeededPRNG(1);
    const b = new SeededPRNG(2);
    expect(a.next()).not.toEqual(b.next());
  });

  it('supports exact state serialization and restoration', () => {
    const prng = new SeededPRNG(999);
    for (let i = 0; i < 15; i++) prng.next();
    const saved = prng.getState();
    const restored = SeededPRNG.fromState(saved);
    expect(Array.from({ length: 20 }, () => prng.next())).toEqual(
      Array.from({ length: 20 }, () => restored.next())
    );
  });

  it('never uses Math.random anywhere in src/engine or src/data', () => {
    const files = [
      ...collectTsFiles(join(process.cwd(), 'src', 'engine')),
      ...collectTsFiles(join(process.cwd(), 'src', 'data')),
      ...collectTsFiles(join(process.cwd(), 'src', 'scenarios')),
    ];
    for (const file of files) {
      const content = readFileSync(file, 'utf8');
      expect(content, `Math.random found in ${file}`).not.toContain('Math.random');
    }
  });
});
