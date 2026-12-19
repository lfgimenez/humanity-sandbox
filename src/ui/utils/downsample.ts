/** Número máximo de pontos que um gráfico de linha desenha (D-07). */
export const MAX_CHART_POINTS = 300;

/** Média móvel à direita: cada ano usa até `window` anos, contando o próprio. */
export function trailingMean(values: ReadonlyArray<number | null>, window: number): Array<number | null> {
  const out: Array<number | null> = [];
  for (let i = 0; i < values.length; i++) {
    let sum = 0;
    let n = 0;
    for (let j = Math.max(0, i - window + 1); j <= i; j++) {
      const v = values[j];
      if (v !== null && v !== undefined && Number.isFinite(v)) {
        sum += v;
        n++;
      }
    }
    out.push(n > 0 ? sum / n : null);
  }
  return out;
}

/**
 * Reduz a série a no máximo `maxPoints` linhas, sempre com a primeira, a última e, em cada trecho,
 * as linhas onde cada chave tem o mínimo e o máximo. Os picos e os vales sobrevivem.
 */
export function downsampleRows<T extends Record<string, unknown>>(
  rows: ReadonlyArray<T>,
  keys: ReadonlyArray<string>,
  maxPoints: number = MAX_CHART_POINTS
): T[] {
  const n = rows.length;
  if (n <= maxPoints || keys.length === 0) return rows.slice();
  const perBucket = 2 * keys.length;
  const buckets = Math.max(1, Math.floor((maxPoints - 2) / perBucket));
  const size = (n - 2) / buckets;
  const picked = new Set<number>([0, n - 1]);
  for (let b = 0; b < buckets; b++) {
    const from = 1 + Math.floor(b * size);
    const to = Math.min(n - 1, 1 + Math.floor((b + 1) * size));
    for (const key of keys) {
      let lo = -1;
      let hi = -1;
      for (let i = from; i < to; i++) {
        const v = rows[i]![key];
        if (typeof v !== 'number' || !Number.isFinite(v)) continue;
        if (lo < 0 || v < (rows[lo]![key] as number)) lo = i;
        if (hi < 0 || v > (rows[hi]![key] as number)) hi = i;
      }
      if (lo >= 0) picked.add(lo);
      if (hi >= 0) picked.add(hi);
    }
  }
  return [...picked].sort((a, b) => a - b).map((i) => rows[i]!);
}
