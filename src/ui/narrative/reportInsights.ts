import { computeSmoothedInfantMortalityRate, computeSnapshotScore, SCORE_PILLAR_META } from '../../engine/scoring';
import type { ScenarioScoreResult, ScorePillarKey, SimulationEvent, YearMetrics } from '../../engine/types';
import { scoreDecomposition } from '../reading/scoreDecomposition';
import { classifyEvent } from '../utils/eventMarks';
import { formatSigned } from '../utils/format';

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

// ---------------------------------------------------------------------------------------------
// R4: pontos de virada
// ---------------------------------------------------------------------------------------------

export interface TurningPoint {
  fromYear: number;
  toYear: number;
  /** Variação da nota do ano na janela. */
  delta: number;
  direction: 'up' | 'down';
  /** Eventos marcantes da janela, em rótulo curto ("Seca no Ano 28"). */
  eventsPt: string[];
  /** Pilar que mais mexeu na janela, no mesmo sentido da nota quando houver. */
  pillarKey: ScorePillarKey;
  pillarLabelPt: string;
  pillarDelta: number;
}

/** Janela padrão dos pontos de virada, em anos. */
export const TURNING_WINDOW_YEARS = 5;

function windowEvents(events: readonly SimulationEvent[], from: number, to: number): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const e of events) {
    if (e.year < from || e.year > to) continue;
    const info = classifyEvent(e);
    if (!info || info.kind === 'election') continue;
    const label = `${info.labelPt} no Ano ${e.year}`;
    if (seen.has(label)) continue;
    seen.add(label);
    out.push(label);
  }
  return out.slice(0, 4);
}

/**
 * R4: as `count` maiores subidas e quedas da nota do ano em janelas de `window` anos, sem sobreposição
 * entre janelas do mesmo sentido, com os eventos da janela e o pilar que mais mexeu.
 */
export function turningPoints(
  series: readonly YearScorePoint[],
  events: readonly SimulationEvent[],
  window = TURNING_WINDOW_YEARS,
  count = 3
): { rises: TurningPoint[]; falls: TurningPoint[] } {
  // A nota do Ano 0 não tem crescimento para medir; começa no Ano 1.
  const pts = series.length > 1 ? series.slice(1) : [];
  if (pts.length <= window) return { rises: [], falls: [] };
  const candidates: Array<{ i: number; delta: number }> = [];
  for (let i = window; i < pts.length; i++) {
    candidates.push({ i, delta: pts[i]!.overall - pts[i - window]!.overall });
  }

  const pick = (sign: 1 | -1): TurningPoint[] => {
    const sorted = candidates
      .filter((c) => sign * c.delta > 0.005)
      .sort((a, b) => sign * b.delta - sign * a.delta || a.i - b.i);
    const chosen: Array<{ i: number; delta: number }> = [];
    for (const c of sorted) {
      if (chosen.length >= count) break;
      if (chosen.some((x) => Math.abs(x.i - c.i) < window)) continue;
      chosen.push(c);
    }
    return chosen
      .sort((a, b) => a.i - b.i)
      .map(({ i, delta }) => {
        const start = pts[i - window]!;
        const end = pts[i]!;
        let best: ScorePillarKey = 'wellbeing';
        let bestDelta = 0;
        for (const key of Object.keys(end.pillars) as ScorePillarKey[]) {
          const d = end.pillars[key] - start.pillars[key];
          // Prefere o pilar que andou no mesmo sentido da nota; empate fica com o maior em módulo.
          const score = (sign * d > 0 ? 1000 : 0) + Math.abs(d);
          const bestScore = (sign * bestDelta > 0 ? 1000 : 0) + Math.abs(bestDelta);
          if (score > bestScore) {
            best = key;
            bestDelta = d;
          }
        }
        return {
          fromYear: start.year,
          toYear: end.year,
          delta,
          direction: sign > 0 ? 'up' : 'down',
          eventsPt: windowEvents(events, start.year, end.year),
          pillarKey: best,
          pillarLabelPt: SCORE_PILLAR_META[best].labelPt,
          pillarDelta: bestDelta,
        } satisfies TurningPoint;
      });
  };

  return { rises: pick(1), falls: pick(-1) };
}

/** Frase de um ponto de virada: "Anos 28 a 33: Seca no Ano 28; Bem-Estar & Saúde −0,9." */
export function describeTurningPoint(tp: TurningPoint): string {
  const evs = tp.eventsPt.length > 0 ? tp.eventsPt.join(', ') : 'sem evento marcante';
  return `Anos ${tp.fromYear} a ${tp.toYear}: nota ${formatSigned(tp.delta, 2)} (${evs}); ${tp.pillarLabelPt} ${formatSigned(tp.pillarDelta, 1)}.`;
}

export function turningPointsMarkdown(tp: { rises: TurningPoint[]; falls: TurningPoint[] }): string[] {
  if (tp.rises.length === 0 && tp.falls.length === 0) return [];
  const lines = [`## Pontos de virada (janelas de ${TURNING_WINDOW_YEARS} anos)`];
  if (tp.rises.length > 0) {
    lines.push('**Maiores subidas da nota do ano**');
    for (const r of tp.rises) lines.push(`- ${describeTurningPoint(r)}`);
  }
  if (tp.falls.length > 0) {
    lines.push('**Maiores quedas da nota do ano**');
    for (const f of tp.falls) lines.push(`- ${describeTurningPoint(f)}`);
  }
  lines.push('');
  return lines;
}
