/** FNV-1a 32-bit hash of a label. */
function hashLabel(label: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < label.length; i++) {
    h ^= label.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Murmur3-style avalanche mix of two 32-bit words. */
function mix32(a: number, b: number): number {
  let h = (a ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = (h ^ b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/**
 * Deterministic 32-bit PRNG based on Mulberry32.
 * Purely deterministic with explicit seed state.
 */
export class SeededPRNG {
  private state: number;

  constructor(seed: number) {
    // Normalize seed to an unsigned 32-bit integer. Seed 0 gets its own constant so it is not
    // an alias of seed 1 (M-22).
    const s = Math.floor(seed) >>> 0;
    this.state = s === 0 ? 0x9e3779b9 : s;
  }

  /**
   * M-22: derives an independent substream from the current state without advancing it.
   * The stream is a pure function of (this.state, label, salt): consuming draws from one fork
   * never changes any other fork derived from the same root.
   */
  fork(label: string, salt = 0): SeededPRNG {
    return new SeededPRNG(mix32(mix32(this.state, hashLabel(label)), salt >>> 0));
  }

  static fromState(state: number): SeededPRNG {
    const prng = new SeededPRNG(1);
    prng.state = state >>> 0;
    return prng;
  }

  getState(): number {
    return this.state >>> 0;
  }

  /** Returns a float in [0, 1) */
  next(): number {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Returns a float in [min, max) */
  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  /** Returns an integer in [min, max] inclusive */
  int(min: number, max: number): number {
    const lo = Math.ceil(min);
    const hi = Math.floor(max);
    if (hi <= lo) return lo;
    return Math.floor(this.next() * (hi - lo + 1)) + lo;
  }

  /** Returns true with probability p */
  chance(probability: number): boolean {
    if (probability <= 0) return false;
    if (probability >= 1) return true;
    return this.next() < probability;
  }

  /** Approximate normal sample via sum of 4 uniforms (Irwin-Hall centered) */
  normalApprox(mean = 0, std = 1): number {
    const u = this.next() + this.next() + this.next() + this.next();
    // Mean = 2, variance = 4 * (1/12) = 1/3 -> std = sqrt(1/3) ≈ 0.57735
    const z = (u - 2) * 1.7320508075688772;
    return mean + z * std;
  }

  /** Deterministically pick an element from a non-empty array */
  pick<T>(items: readonly T[]): T {
    if (items.length === 0) {
      throw new Error('Cannot pick from empty array');
    }
    const idx = Math.floor(this.next() * items.length);
    return items[idx]!;
  }

  /** In-place Fisher-Yates shuffle */
  shuffle<T>(items: T[]): T[] {
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      const tmp = items[i]!;
      items[i] = items[j]!;
      items[j] = tmp;
    }
    return items;
  }
}
