import { computeSmoothedInfantMortalityRate, computeSnapshotScore } from '../../engine/scoring';
import type { ScenarioScoreResult, ScorePillarKey, YearMetrics } from '../../engine/types';
import { scoreDecomposition } from '../reading/scoreDecomposition';

/** Blocos analíticos do relatório da simulação (seção 4 de VALIDACAO-CHROME.md). Funções puras. */

// ---------------------------------------------------------------------------------------------
// R3: cascata da nota
// ---------------------------------------------------------------------------------------------

export interface WaterfallStep {
  key: ScorePillarKey | 'regime' | 'contraction' | 'cap' | 'total';
  labelPt: string;
  /** Pontos da nota, com sinal. Descontos são negativos. */
  value: number;
  kind: 'pillar' | 'deduction' | 'total';
}

const cents = (v: number) => Math.round(v * 100);

/**
 * R3: quanto cada pilar põe na nota, em pontos, e quanto cada desconto tira. Os pilares entram pela
 * média geométrica ponderada: a parte de cada um é w·ln(s) sobre a soma de w·ln(s), aplicada ao
 * agregado dos pilares. Os valores são arredondados em centésimos e a sobra do arredondamento vai
 * para o maior pilar, então a soma fecha exatamente na nota.
 */
export function scoreWaterfall(score: ScenarioScoreResult): WaterfallStep[] {
  const parts = scoreDecomposition(score);
  const aggCents = cents(parts.pillars);
  const totalWeight = score.pillars.reduce((s, p) => s + p.weight, 0) || 1;
  const logs = score.pillars.map((p) => (p.weight / totalWeight) * Math.log(Math.max(0.1, p.score)));
  const logSum = logs.reduce((s, v) => s + v, 0);
  // Perto de ln = 0 a divisão perde sentido: reparte em proporção a peso × nota.
  const shares =
    Math.abs(logSum) >= 0.05
      ? logs.map((l) => l / logSum)
      : (() => {
          const lin = score.pillars.map((p) => p.weight * Math.max(0, p.score));
          const sum = lin.reduce((s, v) => s + v, 0) || 1;
          return lin.map((v) => v / sum);
        })();
  const pillarCents = shares.map((sh) => Math.round(sh * aggCents));
  const residual = aggCents - pillarCents.reduce((s, v) => s + v, 0);
  if (residual !== 0 && pillarCents.length > 0) {
    let maxIdx = 0;
    for (let i = 1; i < pillarCents.length; i++) {
      if (Math.abs(pillarCents[i]!) > Math.abs(pillarCents[maxIdx]!)) maxIdx = i;
    }
    pillarCents[maxIdx]! += residual;
  }

  const steps: WaterfallStep[] = score.pillars.map((p, i) => ({
    key: p.key,
    labelPt: p.labelPt,
    value: pillarCents[i]! / 100,
    kind: 'pillar',
  }));

  const deductionCents = aggCents - cents(score.overall);
  const regimeCents = Math.min(Math.max(0, deductionCents), cents(score.regimePenalty));
  const contractionCents = Math.min(
    Math.max(0, deductionCents - regimeCents),
    cents(score.contractionPenalty ?? 0)
  );
  const capCents = deductionCents - regimeCents - contractionCents;
  if (regimeCents > 0) {
    steps.push({ key: 'regime', labelPt: 'Trocas de regime', value: -regimeCents / 100, kind: 'deduction' });
  }
  if (contractionCents > 0) {
    steps.push({ key: 'contraction', labelPt: 'Contração da população', value: -contractionCents / 100, kind: 'deduction' });
  }
  if (capCents !== 0) {
    steps.push({ key: 'cap', labelPt: 'Teto e arredondamento', value: -capCents / 100, kind: 'deduction' });
  }
  steps.push({ key: 'total', labelPt: 'Nota', value: score.overall, kind: 'total' });
  return steps;
}

/** Soma das partes da cascata, em centésimos inteiros (sem erro de ponto flutuante). */
export function waterfallSumCents(steps: readonly WaterfallStep[]): number {
  return steps.filter((s) => s.kind !== 'total').reduce((sum, s) => sum + cents(s.value), 0);
}

// ---------------------------------------------------------------------------------------------
// Nota do ano em cada ano (usada por R4 e R10)
// ---------------------------------------------------------------------------------------------

export interface YearScorePoint {
  year: number;
  overall: number;
  pillars: Record<ScorePillarKey, number>;
}

/** Nota do ano e notas por pilar de cada ano, com a mesma referência do Ano 0 que a nota do cenário usa. */
export function yearlyScores(metrics: readonly YearMetrics[]): YearScorePoint[] {
  if (metrics.length === 0) return [];
  const reference = metrics[0]!;
  const list = metrics as YearMetrics[];
  return list.map((m, i) => {
    const snap = computeSnapshotScore(m, computeSmoothedInfantMortalityRate(list, i, 10), { reference });
    const pillars = {} as Record<ScorePillarKey, number>;
    for (const p of snap.pillars) pillars[p.key] = p.score;
    return { year: m.year, overall: snap.overall, pillars };
  });
}
