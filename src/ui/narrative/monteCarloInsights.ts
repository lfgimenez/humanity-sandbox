import { SCORE_PILLAR_META, computeScenarioScore } from '../../engine/scoring';
import type {
  GlobalEventType,
  MonteCarloSeedRunResult,
  ScorePillarKey,
} from '../../engine/types';
import { formatNum } from '../utils/format';
import { GLOBAL_EVENT_LABELS_PT } from './factExtractor';

const PILLAR_KEYS = Object.keys(SCORE_PILLAR_META) as ScorePillarKey[];

/** R12: o que o relatório Monte Carlo precisa de cada semente, sem as séries anuais. */
export interface SeedDigest {
  seed: number;
  overall: number;
  pillars: Record<ScorePillarKey, number>;
  extinct: boolean;
  extinctionYear: number | null;
  extinctionCause: string | null;
  ruptures: Array<{ year: number; causes: string[]; violent: boolean }>;
  globalEvents: Array<{ year: number; eventType: GlobalEventType }>;
  finalRegimeNamePt: string;
}

/** R12: resume uma semente rodada. A nota é a mesma de `aggregateMonteCarloRuns`. */
export function digestSeedRun(run: MonteCarloSeedRunResult): SeedDigest {
  const score = computeScenarioScore(run.metrics, run.events);
  const last = run.metrics[run.metrics.length - 1];
  const extinct = !last || last.population <= 0;
  const end = run.events.find((e) => e.type === 'civilization_end');
  const endCause = end?.metadata?.cause;
  return {
    seed: run.seed,
    overall: score.overall,
    pillars: Object.fromEntries(score.pillars.map((p) => [p.key, p.score])) as Record<ScorePillarKey, number>,
    extinct,
    extinctionYear: extinct ? (end?.year ?? last?.year ?? null) : null,
    extinctionCause: extinct ? (typeof endCause === 'string' ? endCause : 'causa não registrada') : null,
    ruptures: run.events
      .filter((e) => e.type === 'regime_change')
      .map((e) => ({
        year: e.year,
        causes: String(e.metadata?.causes ?? '')
          .split(';')
          .map((c) => c.trim())
          .filter(Boolean),
        violent: e.metadata?.violent === true,
      })),
    globalEvents: run.events
      .filter((e) => e.type === 'global_event' && typeof e.metadata?.eventType === 'string')
      .map((e) => ({ year: e.year, eventType: e.metadata!.eventType as GlobalEventType })),
    finalRegimeNamePt: run.finalGovernmentNamePt,
  };
}

/** Uma causa de ruptura sem os números do ano: "fome em 34% da população" vira "fome". */
export function normalizeRuptureCause(raw: string): string {
  const c = raw.trim().toLowerCase();
  if (c.startsWith('legitimidade')) return 'legitimidade baixa';
  if (c.startsWith('fome')) return 'fome';
  if (c.startsWith('desigualdade')) return 'desigualdade alta';
  if (c.startsWith('autoridade') || c.startsWith('coesão') || c.startsWith('coesao')) return 'formação de Estado';
  const cut = c.split(/[\d(]/)[0]!.trim().replace(/\s+(em|de|com)$/, '');
  return cut || c;
}

export interface MonteCarloFactor {
  /** Ex.: "pandemia antes do Ano 30". */
  label: string;
  seedsWith: number;
  seedsWithout: number;
  /** Nota média com o fator menos a nota média sem ele. */
  effect: number;
  /** Quantas sementes do terço de cima e do terço de baixo têm o fator. */
  inTop: number;
  inBottom: number;
  text: string;
}

export interface MonteCarloCauseCount {
  cause: string;
  count: number;
}

export interface MonteCarloRegimeProfile {
  namePt: string;
  count: number;
  meanOverall: number;
  pillars: Record<ScorePillarKey, number>;
}

export interface MonteCarloInsights {
  n: number;
  years: number;
  /** Ano que separa "cedo" de "tarde" nos fatores. */
  earlyCutoff: number;
  tercileSize: number;
  topMean: number | null;
  bottomMean: number | null;
  tercileText: string;
  factors: MonteCarloFactor[];
  ruptureSeeds: number;
  ruptureTotal: number;
  violentRuptures: number;
  firstRuptureMedianYear: number | null;
  ruptureCauses: MonteCarloCauseCount[];
  ruptureText: string;
  extinctSeeds: number;
  extinctionMedianYear: number | null;
  extinctionCauses: MonteCarloCauseCount[];
  extinctionText: string;
  regimes: MonteCarloRegimeProfile[];
}

const mean = (v: readonly number[]) => (v.length ? v.reduce((s, x) => s + x, 0) / v.length : 0);
const round2 = (v: number) => Math.round(v * 100) / 100;

function medianInt(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor((s.length - 1) / 2)]!;
}

function countBy(items: readonly string[]): MonteCarloCauseCount[] {
  const map = new Map<string, number>();
  for (const it of items) map.set(it, (map.get(it) ?? 0) + 1);
  return [...map.entries()]
    .map(([cause, count]) => ({ cause, count }))
    .sort((a, b) => b.count - a.count || a.cause.localeCompare(b.cause, 'pt-BR'));
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Menor grupo aceito para medir o efeito de um fator. */
export const MIN_FACTOR_GROUP = 2;
/** Efeito abaixo disto não entra na lista. */
export const MIN_FACTOR_EFFECT = 0.1;

/**
 * R12: o que separa as boas das más sementes. Compara o terço de cima com o de baixo, mede o efeito
 * de cada tipo de evento (e do momento em que ele chega) na nota média, conta as causas de ruptura e
 * de extinção e mostra a nota por pilar de cada regime final. É correlação entre sementes, não causa.
 */
export function buildMonteCarloInsights(digests: readonly SeedDigest[], years: number): MonteCarloInsights {
  const n = digests.length;
  const earlyCutoff = Math.max(10, Math.round(years * 0.3));
  const sorted = [...digests].sort((a, b) => b.overall - a.overall || a.seed - b.seed);
  const tercileSize = n >= 6 ? Math.floor(n / 3) : 0;
  const top = new Set(sorted.slice(0, tercileSize).map((d) => d.seed));
  const bottom = new Set(sorted.slice(n - tercileSize).map((d) => d.seed));
  const topMean = tercileSize > 0 ? round2(mean(sorted.slice(0, tercileSize).map((d) => d.overall))) : null;
  const bottomMean = tercileSize > 0 ? round2(mean(sorted.slice(n - tercileSize).map((d) => d.overall))) : null;
  const tercileText =
    tercileSize > 0
      ? `As ${tercileSize} melhores sementes têm nota média ${formatNum(topMean!, 2)}; as ${tercileSize} piores, ${formatNum(bottomMean!, 2)}.`
      : 'Com menos de 6 sementes não dá para comparar o terço de cima com o de baixo.';

  // Fatores: cada tipo de evento, a qualquer momento e antes do corte; e a ruptura de regime.
  const candidates: Array<{ label: string; test: (d: SeedDigest) => boolean }> = [];
  const eventTypes = [...new Set(digests.flatMap((d) => d.globalEvents.map((e) => e.eventType)))].sort();
  for (const t of eventTypes) {
    const name = GLOBAL_EVENT_LABELS_PT[t] ?? t;
    candidates.push({ label: name, test: (d) => d.globalEvents.some((e) => e.eventType === t) });
    candidates.push({
      label: `${name} antes do Ano ${earlyCutoff}`,
      test: (d) => d.globalEvents.some((e) => e.eventType === t && e.year < earlyCutoff),
    });
  }
  candidates.push({ label: 'troca de regime', test: (d) => d.ruptures.length > 0 });
  candidates.push({
    label: `troca de regime antes do Ano ${earlyCutoff}`,
    test: (d) => d.ruptures.some((r) => r.year < earlyCutoff),
  });

  const seen = new Set<string>();
  const factors: MonteCarloFactor[] = [];
  for (const c of candidates) {
    const withF = digests.filter(c.test);
    const without = digests.filter((d) => !c.test(d));
    if (withF.length < MIN_FACTOR_GROUP || without.length < MIN_FACTOR_GROUP) continue;
    const membership = withF.map((d) => d.seed).join(',');
    if (seen.has(membership)) continue; // "antes do Ano X" igual ao "a qualquer momento" não acrescenta nada.
    seen.add(membership);
    const effect = round2(mean(withF.map((d) => d.overall)) - mean(without.map((d) => d.overall)));
    if (Math.abs(effect) < MIN_FACTOR_EFFECT) continue;
    const inTop = withF.filter((d) => top.has(d.seed)).length;
    const inBottom = withF.filter((d) => bottom.has(d.seed)).length;
    const verb = effect < 0 ? `tira ${formatNum(Math.abs(effect), 1)} da nota` : `soma ${formatNum(effect, 1)} à nota`;
    const terciles =
      tercileSize > 0
        ? `; ${inBottom} no terço de baixo, ${inTop === 0 ? 'nenhuma' : inTop} no de cima`
        : '';
    factors.push({
      label: c.label,
      seedsWith: withF.length,
      seedsWithout: without.length,
      effect,
      inTop,
      inBottom,
      text: `${capitalize(c.label)} ${verb} (${withF.length} de ${n} sementes${terciles}).`,
    });
  }
  factors.sort((a, b) => Math.abs(b.effect) - Math.abs(a.effect) || a.label.localeCompare(b.label, 'pt-BR'));
  factors.splice(6);

  const rupturing = digests.filter((d) => d.ruptures.length > 0);
  const allRuptures = digests.flatMap((d) => d.ruptures);
  const ruptureCauses = countBy(
    allRuptures.flatMap((r) => [...new Set(r.causes.map(normalizeRuptureCause))])
  );
  const firstRuptureMedianYear = medianInt(rupturing.map((d) => d.ruptures[0]!.year));
  const violentRuptures = allRuptures.filter((r) => r.violent).length;
  const ruptureText =
    allRuptures.length === 0
      ? 'Nenhuma semente trocou de regime.'
      : `${rupturing.length} de ${n} sementes trocaram de regime, ${allRuptures.length} ${allRuptures.length === 1 ? 'vez' : 'vezes'} no total` +
        `${violentRuptures > 0 ? ` (${violentRuptures} com violência)` : ''}. A primeira troca chega, na mediana, no Ano ${firstRuptureMedianYear}.` +
        (ruptureCauses.length > 0
          ? ` Causas mais citadas: ${ruptureCauses
              .slice(0, 3)
              .map((c) => `${c.cause} (${c.count})`)
              .join(', ')}.`
          : '');

  const extinct = digests.filter((d) => d.extinct);
  const extinctionCauses = countBy(extinct.map((d) => d.extinctionCause ?? 'causa não registrada'));
  const extinctionMedianYear = medianInt(extinct.map((d) => d.extinctionYear ?? years));
  const extinctionText =
    extinct.length === 0
      ? `Nenhuma semente chegou à extinção em ${years} anos.`
      : `${extinct.length} de ${n} sementes chegaram à extinção, na mediana no Ano ${extinctionMedianYear}. ` +
        `Causa registrada: ${extinctionCauses.map((c) => `${c.cause} (${c.count})`).join('; ')}.`;

  const byRegime = new Map<string, SeedDigest[]>();
  for (const d of digests) byRegime.set(d.finalRegimeNamePt, [...(byRegime.get(d.finalRegimeNamePt) ?? []), d]);
  const regimes: MonteCarloRegimeProfile[] = [...byRegime.entries()]
    .map(([namePt, ds]) => ({
      namePt,
      count: ds.length,
      meanOverall: round2(mean(ds.map((d) => d.overall))),
      pillars: Object.fromEntries(PILLAR_KEYS.map((k) => [k, round2(mean(ds.map((d) => d.pillars[k])))])) as Record<
        ScorePillarKey,
        number
      >,
    }))
    .sort((a, b) => b.count - a.count || b.meanOverall - a.meanOverall);

  return {
    n,
    years,
    earlyCutoff,
    tercileSize,
    topMean,
    bottomMean,
    tercileText,
    factors,
    ruptureSeeds: rupturing.length,
    ruptureTotal: allRuptures.length,
    violentRuptures,
    firstRuptureMedianYear,
    ruptureCauses,
    ruptureText,
    extinctSeeds: extinct.length,
    extinctionMedianYear,
    extinctionCauses,
    extinctionText,
    regimes,
  };
}
