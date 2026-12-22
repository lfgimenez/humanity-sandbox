import rawCohortData from '../../humanidade_100.json';
import type { RawHumanityData } from '../data/rawTypes';
import { computeScenarioScore, reweightScore, type ScoreOptions, type ScoreWeights } from './scoring';
import { runSimulation } from './simulation';
import type { ScenarioConfig, ScorePillarKey } from './types';

/** S-07: score of one seed of a scenario. */
export interface SeedScore {
  seed: number;
  overall: number;
  extinct: boolean;
  /** P1-10: nota de cada pilar, para reponderar sem rodar de novo. */
  pillars?: Record<ScorePillarKey, number>;
  /** P1-10: descontos (trocas de regime e contração severa). */
  deductions?: number;
  /** Q2: parte dos anos vividos sob o regime do início do cenário, de 0 a 1. */
  initialRegimeShare?: number;
  /** Q2: o último ano registrado ainda está sob o regime do início? */
  endsInInitialRegime?: boolean;
}

/** P1-10: a nota da semente com outros pesos. Sem os pilares guardados, devolve a nota original. */
export function rescoreSeed(score: SeedScore, weights?: ScoreWeights): SeedScore {
  if (!score.pillars) return score;
  return { ...score, overall: reweightScore(score.pillars, score.deductions ?? 0, score.extinct, weights) };
}

/** S-07: scenario score across seeds, as median and p10–p90 band. */
export interface SeedScoreSummary {
  seeds: number[];
  scores: SeedScore[];
  n: number;
  median: number;
  p10: number;
  p90: number;
  stdDev: number;
  /** Share of seeds whose population went extinct. */
  extinctShare: number;
}

/** S-07: comparisons need at least this many seeds to support a ranking. */
export const MIN_SEEDS_FOR_RANKING = 20;

function quantileSorted(sorted: readonly number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo]! * (1 - (pos - lo)) + sorted[hi]! * (pos - lo);
}

const round2 = (v: number) => Number(v.toFixed(2));

/** S-07: median, p10, p90 and standard deviation of per-seed scores. */
export function summarizeSeedScores(scores: readonly SeedScore[]): SeedScoreSummary {
  const values = scores.map((s) => s.overall).sort((a, b) => a - b);
  const n = values.length;
  const mean = n > 0 ? values.reduce((s, v) => s + v, 0) / n : 0;
  const variance = n > 0 ? values.reduce((s, v) => s + (v - mean) ** 2, 0) / n : 0;
  return {
    seeds: scores.map((s) => s.seed),
    scores: [...scores],
    n,
    median: round2(quantileSorted(values, 0.5)),
    p10: round2(quantileSorted(values, 0.1)),
    p90: round2(quantileSorted(values, 0.9)),
    stdDev: round2(Math.sqrt(variance)),
    extinctShare: n > 0 ? round2(scores.filter((s) => s.extinct).length / n) : 0,
  };
}

/** Q1: width of the p10–p90 band of a normal distribution, in standard deviations. */
const P10_P90_WIDTH_IN_SD = 2.563;
/** Q1: standard error of the median relative to the standard error of the mean, √(π/2). */
const MEDIAN_SE_FACTOR = 1.2533;
/** Q1: 95% interval. */
const TIE_Z = 1.96;

/**
 * Q1: approximate standard error of the median. The spread comes from the p10–p90 band, so a few
 * extinct seeds (score 1.5) do not inflate it, and it shrinks as seeds are added.
 */
export function medianStandardError(s: SeedScoreSummary): number {
  if (s.n === 0) return 0;
  return (MEDIAN_SE_FACTOR * ((s.p90 - s.p10) / P10_P90_WIDTH_IN_SD)) / Math.sqrt(s.n);
}

/**
 * S-07, Q1: "empate técnico" when the gap between two medians fits inside the 95% uncertainty of
 * that gap. More seeds narrow the uncertainty and separate scenarios.
 */
export function isTechnicalTie(a: SeedScoreSummary, b: SeedScoreSummary): boolean {
  const gapError = Math.hypot(medianStandardError(a), medianStandardError(b));
  return Math.abs(a.median - b.median) < TIE_Z * gapError;
}

/** S-07: runs one seed of a scenario and scores it. */
export function scoreSeed(
  scenario: ScenarioConfig,
  seed: number,
  years: number,
  options: { rawData?: RawHumanityData; scoreOptions?: ScoreOptions } = {}
): SeedScore {
  const rawData = options.rawData ?? (rawCohortData as RawHumanityData);
  const st = runSimulation(rawData, { ...scenario, seed, durationYears: years }, years, { lightMode: true });
  const last = st.metrics[st.metrics.length - 1];
  const initialRegime = st.metrics[0]?.governmentId;
  const yearsInInitialRegime = st.metrics.filter((m) => m.governmentId === initialRegime).length;
  const result = computeScenarioScore(st.metrics, st.events, options.scoreOptions);
  const pillars = Object.fromEntries(result.pillars.map((p) => [p.key, p.score])) as Record<ScorePillarKey, number>;
  return {
    seed,
    overall: result.overall,
    extinct: !last || last.population <= 0,
    pillars,
    deductions: Number((result.regimePenalty + (result.contractionPenalty ?? 0)).toFixed(2)),
    ...(last
      ? {
          initialRegimeShare: yearsInInitialRegime / st.metrics.length,
          endsInInitialRegime: last.governmentId === initialRegime,
        }
      : {}),
  };
}

export class ScoreAcrossSeedsCancelled extends Error {
  constructor() {
    super('Cálculo da nota entre sementes cancelado.');
    this.name = 'AbortError';
  }
}

/**
 * S-07: scenario score across seeds (median, p10, p90). Synchronous: call it inside a worker, or use
 * `runScoreAcrossSeedsPool` from `workerClient.ts`, which spreads the seeds over a worker pool and
 * cancels by terminating the workers. `shouldCancel` is checked between seeds.
 */
export function scoreAcrossSeeds(
  scenario: ScenarioConfig,
  seeds: readonly number[],
  years: number,
  options: {
    rawData?: RawHumanityData;
    scoreOptions?: ScoreOptions;
    shouldCancel?: () => boolean;
    onSeed?: (score: SeedScore, done: number, total: number) => void;
  } = {}
): SeedScoreSummary {
  const scores: SeedScore[] = [];
  for (const seed of seeds) {
    if (options.shouldCancel?.()) throw new ScoreAcrossSeedsCancelled();
    const score = scoreSeed(scenario, seed, years, options);
    scores.push(score);
    options.onSeed?.(score, scores.length, seeds.length);
  }
  return summarizeSeedScores(scores);
}
