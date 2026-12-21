import { SCORE_PILLAR_META, computeSnapshotScore } from '../../engine/scoring';
import type { SeedScoreSummary } from '../../engine/seedScores';
import type { ScorePillarKey, YearMetrics } from '../../engine/types';
import { formatNum, formatSigned } from '../utils/format';

const PILLAR_KEYS = Object.keys(SCORE_PILLAR_META) as ScorePillarKey[];

/** R13: um ano da comparação. `gap` e os pilares são B menos A, na Nota do ano. */
export type ComparatorYearRow = {
  year: number;
  scoreA: number;
  scoreB: number;
  gap: number;
} & Record<ScorePillarKey, number>;

const round2 = (v: number) => Math.round(v * 100) / 100;

/** R13: Nota do ano dos dois lados e a diferença por pilar, ano a ano. Cada lado mede o crescimento desde o próprio Ano 0. */
export function comparatorYearSeries(metricsA: readonly YearMetrics[], metricsB: readonly YearMetrics[]): ComparatorYearRow[] {
  const n = Math.min(metricsA.length, metricsB.length);
  const rows: ComparatorYearRow[] = [];
  for (let i = 0; i < n; i++) {
    const a = computeSnapshotScore(metricsA[i]!, undefined, { reference: metricsA[0] });
    const b = computeSnapshotScore(metricsB[i]!, undefined, { reference: metricsB[0] });
    const row = {
      year: metricsA[i]!.year,
      scoreA: round2(a.overall),
      scoreB: round2(b.overall),
      gap: round2(b.overall - a.overall),
    } as ComparatorYearRow;
    for (const k of PILLAR_KEYS) {
      const pa = a.pillars.find((p) => p.key === k)?.score ?? 0;
      const pb = b.pillars.find((p) => p.key === k)?.score ?? 0;
      row[k] = round2(pb - pa);
    }
    rows.push(row);
  }
  return rows;
}

/** Diferença de Nota do ano a partir da qual as trajetórias contam como separadas. */
export const DIVERGENCE_THRESHOLD = 0.5;
/** Anos iniciais ignorados: o crescimento do começo (prosperidade, população) abre diferenças que logo se fecham. */
export const DIVERGENCE_IGNORE_YEARS = 10;
/** Quando o horizonte é curto, ignora-se esta fração dele no lugar dos 10 anos, se for menor. */
export const DIVERGENCE_IGNORE_SHARE = 0.1;
/** Anos seguidos acima do limiar, com o mesmo sinal, para a separação valer. */
export const DIVERGENCE_PERSIST_YEARS = 20;
/** Anos mínimos de série para aceitar uma separação perto do fim, quando restam menos que `DIVERGENCE_PERSIST_YEARS`. */
export const DIVERGENCE_MIN_TAIL_YEARS = 3;
/** Anos seguidos abaixo do limiar, depois da separação, para dizer que as trajetórias voltaram a se aproximar. */
export const DIVERGENCE_REJOIN_YEARS = 10;

export interface ComparatorDivergence {
  year: number;
  /** Quem fica à frente depois da separação. */
  leader: 'A' | 'B';
  /** Diferença B − A no ano da separação. */
  gapAtYear: number;
  /** Primeiro ano em que a diferença volta a ficar abaixo do limiar por `DIVERGENCE_REJOIN_YEARS` anos ou mais. Ausente se não volta. */
  reconvergedYear?: number;
}

/** Anos iniciais que a busca ignora: 10, ou 10% do horizonte se isso for menos. */
export function divergenceIgnoredYears(horizonYears: number): number {
  return Math.min(DIVERGENCE_IGNORE_YEARS, Math.round(Math.max(0, horizonYears) * DIVERGENCE_IGNORE_SHARE));
}

/**
 * R13: o primeiro ano, fora dos anos iniciais, em que a diferença de Nota do ano passa do limiar e fica acima
 * dele, com o mesmo sinal, por `window` anos (20). Perto do fim vale o que resta da série, desde que sejam pelo
 * menos 3 anos. Se, depois, a diferença cai abaixo do limiar por 10 anos ou mais, devolve também o ano em que
 * as trajetórias voltam a se aproximar. Nulo quando elas não se separam.
 */
export function findDivergenceYear(
  rows: readonly ComparatorYearRow[],
  threshold = DIVERGENCE_THRESHOLD,
  window = DIVERGENCE_PERSIST_YEARS
): ComparatorDivergence | null {
  const skip = divergenceIgnoredYears(rows.length - 1);
  for (let i = skip; i < rows.length; i++) {
    const g = rows[i]!.gap;
    if (Math.abs(g) < threshold) continue;
    const end = Math.min(rows.length, i + window);
    if (end - i < Math.min(DIVERGENCE_MIN_TAIL_YEARS, window)) break;
    const sign = Math.sign(g);
    let holds = true;
    for (let j = i; j < end; j++) {
      const gj = rows[j]!.gap;
      if (Math.abs(gj) < threshold || Math.sign(gj) !== sign) {
        holds = false;
        break;
      }
    }
    if (!holds) continue;
    const found: ComparatorDivergence = { year: rows[i]!.year, leader: sign > 0 ? 'B' : 'A', gapAtYear: g };
    const rejoin = findReconvergence(rows, end, threshold);
    if (rejoin !== null) found.reconvergedYear = rejoin;
    return found;
  }
  return null;
}

/** Primeiro ano, a partir de `from`, que abre uma sequência de `DIVERGENCE_REJOIN_YEARS` anos ou mais com a diferença abaixo do limiar. */
function findReconvergence(rows: readonly ComparatorYearRow[], from: number, threshold: number): number | null {
  let runStart = -1;
  for (let k = from; k < rows.length; k++) {
    if (Math.abs(rows[k]!.gap) < threshold) {
      if (runStart < 0) runStart = k;
      if (k - runStart + 1 >= DIVERGENCE_REJOIN_YEARS) return rows[runStart]!.year;
    } else {
      runStart = -1;
    }
  }
  return null;
}

export function divergenceText(
  d: ComparatorDivergence | null,
  labelA: string,
  labelB: string,
  lastYear: number,
  finalGap: number | null = null
): string {
  if (!d)
    return `As trajetórias não se separam: depois dos anos iniciais, a diferença de Nota do ano não fica acima de ${formatNum(DIVERGENCE_THRESHOLD, 1)} ponto por ${DIVERGENCE_PERSIST_YEARS} anos seguidos até o Ano ${lastYear}.`;
  const leader = d.leader === 'A' ? labelA : labelB;
  const rule = `${leader} fica à frente por mais de ${formatNum(DIVERGENCE_THRESHOLD, 1)} ponto de Nota do ano por ${DIVERGENCE_PERSIST_YEARS} anos seguidos`;
  if (d.reconvergedYear !== undefined) {
    const back = `As trajetórias separaram-se no Ano ${d.year} e voltaram a se aproximar no Ano ${d.reconvergedYear}: entre os dois, ${rule}, mas depois a diferença fica abaixo de ${formatNum(DIVERGENCE_THRESHOLD, 1)} ponto por ${DIVERGENCE_REJOIN_YEARS} anos ou mais.`;
    return finalGap === null ? back : `${back} No Ano ${lastYear}, B − A é ${formatSigned(finalGap, 2)}.`;
  }
  const head = `As trajetórias se separam no Ano ${d.year}: a partir dele, ${rule}.`;
  if (finalGap === null) return head;
  const sameSide = Math.sign(finalGap) === (d.leader === 'B' ? 1 : -1);
  const tail =
    sameSide && Math.abs(finalGap) >= DIVERGENCE_THRESHOLD
      ? ` A diferença se mantém até o Ano ${lastYear} (${formatSigned(finalGap, 2)}, B − A).`
      : ` Depois ela diminui: no Ano ${lastYear}, B − A é ${formatSigned(finalGap, 2)}.`;
  return head + tail;
}

/** R13: pilar que mais separa os lados, na média dos anos depois da separação (ou de toda a série). */
export function widestPillarGap(
  rows: readonly ComparatorYearRow[],
  fromYear = 0
): { key: ScorePillarKey; labelPt: string; meanGap: number } | null {
  const span = rows.filter((r) => r.year >= fromYear);
  if (span.length === 0) return null;
  const best = PILLAR_KEYS.map((k) => ({
    key: k,
    labelPt: SCORE_PILLAR_META[k].labelPt,
    meanGap: round2(span.reduce((s, r) => s + r[k], 0) / span.length),
  })).sort((a, b) => Math.abs(b.meanGap) - Math.abs(a.meanGap))[0]!;
  return best;
}

export interface ComparatorRobustness {
  seeds: number;
  years: number;
  /** Mediana de A − B entre as sementes. */
  medianDiff: number;
  aWins: number;
  bWins: number;
  ties: number;
  /** Fração das sementes em que A vence B. */
  shareAWins: number;
  verdict: 'robusta' | 'tendência' | 'depende da semente';
  text: string;
}

/**
 * R13: compara A e B semente a semente (as mesmas sementes nos dois lados). A vantagem é robusta quando
 * o lado da mediana vence em pelo menos 75% das sementes; tendência a partir de 60%.
 */
export function summarizeRobustness(
  a: SeedScoreSummary,
  b: SeedScoreSummary,
  labelA: string,
  labelB: string,
  years: number
): ComparatorRobustness {
  const bySeed = new Map(b.scores.map((s) => [s.seed, s.overall]));
  const diffs = a.scores
    .filter((s) => bySeed.has(s.seed))
    .map((s) => round2(s.overall - bySeed.get(s.seed)!));
  const n = diffs.length;
  const sorted = [...diffs].sort((x, y) => x - y);
  const medianDiff = n > 0 ? round2((sorted[Math.floor((n - 1) / 2)]! + sorted[Math.ceil((n - 1) / 2)]!) / 2) : 0;
  const aWins = diffs.filter((d) => d > 0).length;
  const bWins = diffs.filter((d) => d < 0).length;
  const ties = n - aWins - bWins;
  const shareAWins = n > 0 ? aWins / n : 0;
  const leaderWins = medianDiff >= 0 ? aWins : bWins;
  const share = n > 0 ? leaderWins / n : 0;
  const verdict: ComparatorRobustness['verdict'] =
    share >= 0.75 && medianDiff !== 0 ? 'robusta' : share >= 0.6 && medianDiff !== 0 ? 'tendência' : 'depende da semente';
  const leader = medianDiff >= 0 ? labelA : labelB;
  const head = `Em ${n} sementes de ${years} anos, ${labelA} vence em ${aWins} (${Math.round(shareAWins * 100)}%) e ${labelB} em ${bWins}${ties > 0 ? `, com ${ties} ${ties === 1 ? 'empate' : 'empates'}` : ''}. Mediana da diferença A − B: ${formatSigned(medianDiff, 2)}.`;
  const tail =
    verdict === 'robusta'
      ? ` A vantagem de ${leader} é robusta: não depende da semente.`
      : verdict === 'tendência'
        ? ` ${leader} tende a ir melhor, mas a vantagem não vale para toda semente.`
        : ' A vantagem depende da semente: nenhum dos dois vence com folga.';
  return { seeds: n, years, medianDiff, aWins, bWins, ties, shareAWins, verdict, text: head + tail };
}
