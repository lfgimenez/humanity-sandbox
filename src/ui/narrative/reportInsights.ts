import { computeSmoothedInfantMortalityRate, computeSnapshotScore, SCORE_PILLAR_META } from '../../engine/scoring';
import type { SeedScoreSummary } from '../../engine/seedScores';
import type { ScenarioScoreResult, ScorePillarKey, SimulationEvent, YearMetrics } from '../../engine/types';
import { scoreDecomposition } from '../reading/scoreDecomposition';
import { classifyEvent } from '../utils/eventMarks';
import { formatNum, formatSigned } from '../utils/format';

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
    const smoothedImr = computeSmoothedInfantMortalityRate(list, i, 10);
    const snap = computeSnapshotScore(m, smoothedImr, { reference });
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

// ---------------------------------------------------------------------------------------------
// R2: onde esta semente cai
// ---------------------------------------------------------------------------------------------

export interface SeedPlacement {
  /** Percentil desta história entre as sementes da faixa (0 a 100). */
  percentile: number;
  /** Quantas sementes da faixa tiveram nota menor que esta. */
  below: number;
  n: number;
  median: number;
  p10: number;
  p90: number;
  /** Nota desta história menos a mediana da faixa. */
  distanceToMedian: number;
  zone: 'topo' | 'acima' | 'abaixo' | 'fundo';
  /** Frase curta: "Esta semente está no topo: 7,6, contra mediana 7,5." */
  sentencePt: string;
}

/** R2: percentil e distância da mediana desta história na faixa de sementes. */
export function seedPlacement(overall: number, band: SeedScoreSummary): SeedPlacement | null {
  if (band.n === 0) return null;
  let below = 0;
  let equal = 0;
  for (const s of band.scores) {
    if (s.overall < overall - 1e-9) below += 1;
    else if (Math.abs(s.overall - overall) <= 1e-9) equal += 1;
  }
  const percentile = Math.round(((below + equal / 2) / band.n) * 100);
  const distanceToMedian = Math.round((overall - band.median) * 100) / 100;
  const zone: SeedPlacement['zone'] =
    overall >= band.p90 ? 'topo' : overall <= band.p10 ? 'fundo' : overall >= band.median ? 'acima' : 'abaixo';
  const zonePt = {
    topo: 'no topo da faixa',
    acima: 'acima da mediana',
    abaixo: 'abaixo da mediana',
    fundo: 'no fundo da faixa',
  }[zone];
  return {
    percentile,
    below,
    n: band.n,
    median: band.median,
    p10: band.p10,
    p90: band.p90,
    distanceToMedian,
    zone,
    sentencePt: `Esta semente está ${zonePt}: ${formatNum(overall, 2)}, contra mediana ${formatNum(band.median, 2)} (${formatSigned(distanceToMedian, 2)}). Fica acima de ${below} de ${band.n} sementes, no percentil ${percentile}.`,
  };
}

/** Ressalvas da comparação com a faixa: outro horizonte ou decretos que a faixa não refaz. */
export function bandCaveats(params: { runYears: number; bandYears: number; decreesCount: number }): string[] {
  const out: string[] = [];
  if (params.runYears !== params.bandYears) {
    out.push(
      `A faixa usa ${params.bandYears} anos e esta história tem ${params.runYears}; a comparação é aproximada.`
    );
  }
  if (params.decreesCount > 0) {
    out.push('A faixa roda o cenário sem os decretos aprovados durante a simulação.');
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// R1: veredito
// ---------------------------------------------------------------------------------------------

export type VerdictAnswer = 'Sim' | 'Não' | 'Em parte';

/** Nota a partir da qual a resposta é "Sim" (Bom, B) e abaixo da qual é "Não" (abaixo de Regular). */
export const VERDICT_YES_FROM = 6.5;
export const VERDICT_NO_BELOW = 5;
/** Pilar abaixo desta nota impede o "Sim": a média esconderia um ponto fraco. */
export const VERDICT_WEAK_PILLAR = 4.5;

export interface Verdict {
  questionPt: string;
  answer: VerdictAnswer;
  evidencesPt: string[];
}

/** A resposta que uma nota dá, com a mesma régua do veredito. */
export function answerForScore(overall: number, extinct: boolean, weakestPillar = 10): VerdictAnswer {
  if (extinct || overall < VERDICT_NO_BELOW) return 'Não';
  if (overall >= VERDICT_YES_FROM && weakestPillar >= VERDICT_WEAK_PILLAR) return 'Sim';
  return 'Em parte';
}

function realIncome(m: YearMetrics): number {
  return m.gdpPerCapita / Math.max(0.5, m.priceIndex);
}

/**
 * R1: responde à pergunta do cenário com "Sim", "Não" ou "Em parte" e três evidências: renda real por
 * pessoa, felicidade e o ponto decisivo (o pilar mais fraco, a estabilidade do regime ou a extinção).
 */
export function buildVerdict(params: {
  questionPt: string;
  score: ScenarioScoreResult;
  metrics: readonly YearMetrics[];
  regimeChanges: number;
  extinct: boolean;
}): Verdict | null {
  const { questionPt, score, metrics, regimeChanges, extinct } = params;
  if (metrics.length === 0) return null;
  const first = metrics[0]!;
  const last = metrics[metrics.length - 1]!;
  const weakest = score.pillars.reduce((a, b) => (b.score < a.score ? b : a), score.pillars[0]!);
  const answer = answerForScore(score.overall, extinct, weakest?.score ?? 10);
  const evidences: string[] = [];

  if (extinct) {
    evidences.push(`A população se extinguiu no Ano ${last.year}.`);
  } else {
    const r0 = realIncome(first);
    const rN = realIncome(last);
    if (r0 > 0 && rN > 0) {
      const ratio = rN / r0;
      evidences.push(
        ratio >= 1.95
          ? `A renda real por pessoa cresceu ${formatNum(ratio, ratio >= 10 ? 0 : 1)} vezes.`
          : ratio >= 1
            ? `A renda real por pessoa subiu ${formatNum((ratio - 1) * 100, 0)}%.`
            : `A renda real por pessoa caiu ${formatNum((1 - ratio) * 100, 0)}%.`
      );
    }
  }
  const dHap = last.avgHappiness - first.avgHappiness;
  if (!extinct) {
    evidences.push(
      Math.abs(dHap) < 1
        ? `A felicidade média ficou estável (${formatNum(last.avgHappiness, 0)} pontos).`
        : `A felicidade média ${dHap > 0 ? 'subiu' : 'caiu'} ${formatNum(Math.abs(dHap), 0)} pontos, para ${formatNum(last.avgHappiness, 0)}.`
    );
  }
  if (answer === 'Sim') {
    evidences.push(
      regimeChanges === 0
        ? 'O regime não mudou no período.'
        : `O resultado resistiu a ${regimeChanges} ${regimeChanges === 1 ? 'troca' : 'trocas'} de regime.`
    );
  } else if (weakest) {
    evidences.push(`O pilar mais fraco foi ${weakest.labelPt}, com ${formatNum(weakest.score, 1)}.`);
  }
  if (evidences.length < 3) {
    evidences.push(
      regimeChanges === 0
        ? 'O regime não mudou no período.'
        : `Houve ${regimeChanges} ${regimeChanges === 1 ? 'troca' : 'trocas'} de regime.`
    );
  }
  return { questionPt, answer, evidencesPt: evidences.slice(0, 3) };
}

export interface VerdictConfidence {
  level: 'alta' | 'média' | 'baixa';
  agreeing: number;
  n: number;
  sentencePt: string;
}

/** R1: confiança do veredito: quantas sementes da faixa dão a mesma resposta. */
export function verdictConfidence(answer: VerdictAnswer, band: SeedScoreSummary): VerdictConfidence | null {
  if (band.n === 0) return null;
  const agreeing = band.scores.filter((s) => {
    const weakest = s.pillars ? Math.min(...Object.values(s.pillars)) : 10;
    return answerForScore(s.overall, s.extinct, weakest) === answer;
  }).length;
  const share = agreeing / band.n;
  const level: VerdictConfidence['level'] = share >= 0.8 ? 'alta' : share >= 0.55 ? 'média' : 'baixa';
  return {
    level,
    agreeing,
    n: band.n,
    sentencePt: `Confiança ${level}: ${agreeing} de ${band.n} sementes dão a mesma resposta.`,
  };
}

// ---------------------------------------------------------------------------------------------
// R7: política com medida
// ---------------------------------------------------------------------------------------------

/** Vitória acima desta parcela dos votos conta como esmagadora. */
export const LANDSLIDE_SHARE = 75;

export interface PoliticsSummary {
  elections: number;
  /** Eleições em que o governo da vez perdeu. */
  incumbentDefeats: number;
  /** Parte das eleições com troca de quem governa (derrota do governo ou nova liderança), em %. */
  alternationPct: number;
  /** Parcela média do vencedor, em %. */
  meanWinnerShare: number | null;
  landslides: number;
  /** Duração média de cada governante no poder, em anos. */
  meanGovernmentYears: number | null;
  governments: number;
  regimeChanges: number;
  polarizationStartPct: number;
  polarizationEndPct: number;
  /** Variação da polarização nos últimos 20 anos, em pontos percentuais. */
  polarizationRecentDelta: number;
  decrees: Array<{ year: number; descriptionPt: string }>;
}

function isAppliedDecree(e: SimulationEvent): boolean {
  if (e.type !== 'decree') return false;
  const meta = e.metadata ?? {};
  if (meta.refused === true) return false;
  return typeof meta.decreeId === 'string' || meta.manualPatch === true;
}

/** R7: alternância, margem dos vencedores, vitórias esmagadoras, duração dos governos, polarização e decretos. */
export function politicsSummary(metrics: readonly YearMetrics[], events: readonly SimulationEvent[]): PoliticsSummary | null {
  if (metrics.length === 0) return null;
  const lastYear = metrics[metrics.length - 1]!.year;
  const elections = events.filter((e) => e.type === 'election' && e.year <= lastYear);
  const shares = elections
    .map((e) => e.metadata?.voteShare)
    .filter((v): v is number => typeof v === 'number');
  const incumbentDefeats = elections.filter((e) => e.metadata?.incumbentLost === true).length;
  const changes = elections.filter((e) => !String(e.descriptionPt).includes('(reeleição)')).length;

  // Governantes: cada troca de pessoa no poder abre um governo novo.
  const tenures: number[] = [];
  let currentId: number | null = null;
  let since = metrics[0]!.year;
  for (const m of metrics) {
    const id = m.activeRuler?.personId ?? null;
    if (id !== currentId) {
      if (currentId !== null) tenures.push(m.year - since);
      currentId = id;
      since = m.year;
    }
  }
  if (currentId !== null) tenures.push(lastYear - since + 1);

  const pol = (m: YearMetrics) => m.politicalSpectrum.polarizationIndex * 100;
  const recentFrom = metrics[Math.max(0, metrics.length - 21)]!;
  return {
    elections: elections.length,
    incumbentDefeats,
    alternationPct: elections.length > 0 ? Math.round((changes / elections.length) * 100) : 0,
    meanWinnerShare: shares.length > 0 ? Math.round((shares.reduce((a, b) => a + b, 0) / shares.length) * 10) / 10 : null,
    landslides: shares.filter((v) => v > LANDSLIDE_SHARE).length,
    meanGovernmentYears: tenures.length > 0 ? Math.round((tenures.reduce((a, b) => a + b, 0) / tenures.length) * 10) / 10 : null,
    governments: tenures.length,
    regimeChanges: events.filter((e) => e.type === 'regime_change' && e.year <= lastYear).length,
    polarizationStartPct: Math.round(pol(metrics[0]!)),
    polarizationEndPct: Math.round(pol(metrics[metrics.length - 1]!)),
    polarizationRecentDelta: Math.round(pol(metrics[metrics.length - 1]!) - pol(recentFrom)),
    decrees: events
      .filter((e) => isAppliedDecree(e) && e.year <= lastYear)
      .map((e) => ({ year: e.year, descriptionPt: e.descriptionPt })),
  };
}

export function politicsMarkdown(p: PoliticsSummary | null): string[] {
  if (!p) return [];
  const lines = ['## Política com medida'];
  if (p.elections > 0) {
    lines.push(
      `- Eleições: ${p.elections}; troca de quem governa em ${p.alternationPct}% delas; o governo da vez perdeu ${p.incumbentDefeats}.`
    );
    if (p.meanWinnerShare !== null) {
      lines.push(
        `- Parcela média do vencedor: ${formatNum(p.meanWinnerShare, 1)}%; vitórias esmagadoras (acima de ${LANDSLIDE_SHARE}%): ${p.landslides}.`
      );
    }
  } else {
    lines.push('- Nenhuma eleição no período.');
  }
  if (p.meanGovernmentYears !== null) {
    lines.push(`- Governantes: ${p.governments}, com ${formatNum(p.meanGovernmentYears, 1)} anos no poder em média.`);
  }
  lines.push(`- Trocas de regime: ${p.regimeChanges}.`);
  lines.push(
    `- Polarização: ${p.polarizationStartPct}% no início, ${p.polarizationEndPct}% no fim (${formatSigned(p.polarizationRecentDelta, 0)} pontos nos últimos 20 anos).`
  );
  if (p.decrees.length > 0) {
    lines.push('', '**Decretos aprovados**');
    for (const d of p.decrees) lines.push(`- Ano ${d.year}: ${d.descriptionPt}`);
  } else {
    lines.push('- Nenhum decreto aprovado.');
  }
  lines.push('');
  return lines;
}

// ---------------------------------------------------------------------------------------------
// R8: riscos à frente
// ---------------------------------------------------------------------------------------------

/** Janela da tendência, em anos. */
export const RISK_TREND_YEARS = 20;
/** Saúde ambiental (%) abaixo da qual o ambiente é crítico. */
export const ENV_CRITICAL = 30;
/** Fertilidade do solo abaixo da qual o pilar ambiental não ganha nada pelo solo (ver scoring). */
export const SOIL_CRITICAL = 0.55;
export const REPLACEMENT_TFR = 2.1;
/** Razão de dependência acima da qual o pilar demográfico começa a perder pontos (ver scoring). */
export const DEPENDENCY_ALERT = 0.5;

export interface TrendRisk {
  labelPt: string;
  current: number;
  /** Variação por ano na janela (mínimos quadrados). */
  slopePerYear: number;
  threshold: number;
  /** Anos até o limite se a tendência seguir; null quando a tendência não leva ao limite. */
  yearsToThreshold: number | null;
  belowNow: boolean;
}

export interface RisksAhead {
  environment: TrendRisk;
  soil: TrendRisk;
  /** Fecundidade média dos últimos 10 anos. */
  fertility: number;
  belowReplacement: boolean;
  dependencyRatio: number | null;
  dependencyDelta: number | null;
  alertsPt: string[];
}

function slope(values: readonly number[]): number {
  const n = values.length;
  if (n < 2) return 0;
  const xm = (n - 1) / 2;
  const ym = values.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  values.forEach((y, x) => {
    num += (x - xm) * (y - ym);
    den += (x - xm) ** 2;
  });
  return den > 0 ? num / den : 0;
}

function trendRisk(labelPt: string, values: readonly number[], threshold: number): TrendRisk {
  const current = values[values.length - 1] ?? 0;
  const s = slope(values);
  const belowNow = current < threshold;
  const yearsToThreshold = !belowNow && s < -1e-6 ? Math.ceil((current - threshold) / -s) : null;
  return { labelPt, current, slopePerYear: s, threshold, yearsToThreshold, belowNow };
}

/** R8: tendência do ambiente e do solo, anos até o limite crítico, fecundidade e razão de dependência. */
export function risksAhead(metrics: readonly YearMetrics[]): RisksAhead | null {
  if (metrics.length < 2) return null;
  const tail = metrics.slice(Math.max(0, metrics.length - RISK_TREND_YEARS - 1));
  const environment = trendRisk('Saúde ambiental', tail.map((m) => m.environmentHealth), ENV_CRITICAL);
  const soil = trendRisk('Fertilidade do solo', tail.map((m) => m.soilFertility), SOIL_CRITICAL);
  const last10 = metrics.slice(Math.max(1, metrics.length - 10));
  const fertility = last10.reduce((a, m) => a + m.totalFertilityRate, 0) / Math.max(1, last10.length);
  const last = metrics[metrics.length - 1]!;
  const dep = last.dependencyRatio ?? null;
  const depStart = tail[0]!.dependencyRatio;
  const dependencyDelta = dep !== null && depStart !== undefined ? dep - depStart : null;
  const extinct = last.population <= 0;

  const alerts: string[] = [];
  for (const r of [environment, soil]) {
    const fmt = (v: number) => (r === soil ? `${formatNum(v * 100, 0)}%` : `${formatNum(v, 0)}%`);
    if (r.belowNow) alerts.push(`${r.labelPt} já está abaixo do limite crítico (${fmt(r.current)}, limite ${fmt(r.threshold)}).`);
    else if (r.yearsToThreshold !== null && r.yearsToThreshold <= 200) {
      alerts.push(`${r.labelPt} cai e chega ao limite crítico (${fmt(r.threshold)}) em cerca de ${r.yearsToThreshold} anos se a tendência seguir.`);
    }
  }
  if (!extinct && fertility < REPLACEMENT_TFR) {
    alerts.push(
      `A fecundidade (${formatNum(fertility, 2)} filhos por mulher nos últimos 10 anos) está abaixo da reposição (${formatNum(REPLACEMENT_TFR, 1)}): sem imigração, a população encolhe.`
    );
  }
  if (!extinct && dep !== null && dep > DEPENDENCY_ALERT) {
    alerts.push(
      `A razão de dependência é ${formatNum(dep, 2)} (${dependencyDelta !== null ? `${formatSigned(dependencyDelta, 2)} em ${RISK_TREND_YEARS} anos` : 'sem tendência'}): poucos adultos em idade ativa sustentam muitos dependentes.`
    );
  }
  return {
    environment,
    soil,
    fertility,
    belowReplacement: fertility < REPLACEMENT_TFR,
    dependencyRatio: dep,
    dependencyDelta,
    alertsPt: alerts,
  };
}

export function risksMarkdown(r: RisksAhead | null): string[] {
  if (!r) return [];
  const lines = [`## Riscos à frente (tendência dos últimos ${RISK_TREND_YEARS} anos)`];
  lines.push(
    `- Saúde ambiental: ${formatNum(r.environment.current, 1)}% (${formatSigned(r.environment.slopePerYear, 2)} pontos por ano).`,
    `- Fertilidade do solo: ${formatNum(r.soil.current * 100, 1)}% (${formatSigned(r.soil.slopePerYear * 100, 2)} pontos por ano).`,
    `- Fecundidade: ${formatNum(r.fertility, 2)} filhos por mulher (reposição: ${formatNum(REPLACEMENT_TFR, 1)}).`
  );
  if (r.dependencyRatio !== null) lines.push(`- Razão de dependência: ${formatNum(r.dependencyRatio, 2)}.`);
  if (r.alertsPt.length > 0) {
    lines.push('', '**Alertas**');
    for (const a of r.alertsPt) lines.push(`- ${a}`);
  } else {
    lines.push('', 'Nenhum alerta: as tendências não levam a um limite crítico.');
  }
  lines.push('');
  return lines;
}

// ---------------------------------------------------------------------------------------------
// R9: o que mudaria esta história
// ---------------------------------------------------------------------------------------------

/** Quanto cada controle sobe e desce na rodada rápida de sensibilidade. */
export const SENSITIVITY_STEP = 0.2;
export const SENSITIVITY_SEEDS = 5;

export interface ControlEffect {
  labelPt: string;
  low: number;
  high: number;
  /** Mediana da nota em cada ponta. */
  lowScore: number;
  highScore: number;
  /** Nota na ponta alta menos a nota na ponta baixa. */
  effect: number;
}

/** Valores baixo e alto do controle: o atual ± o passo, dentro da faixa do controle, com duas casas. */
export function sensitivityRange(current: number, min = 0, max = 1, step = SENSITIVITY_STEP): { low: number; high: number } {
  const r = (v: number) => Math.round(v * 100) / 100;
  return { low: r(Math.max(min, current - step)), high: r(Math.min(max, current + step)) };
}

/** R9: os controles com maior efeito sobre a nota, do maior para o menor em módulo. */
export function rankControlEffects(effects: readonly ControlEffect[], top = 2): ControlEffect[] {
  return [...effects].sort((a, b) => Math.abs(b.effect) - Math.abs(a.effect) || a.labelPt.localeCompare(b.labelPt)).slice(0, top);
}

export function describeControlEffect(e: ControlEffect): string {
  const dir = e.effect >= 0 ? 'Subir' : 'Baixar';
  return `${dir} ${e.labelPt.toLowerCase()} (de ${formatNum(e.effect >= 0 ? e.low : e.high, 2)} para ${formatNum(e.effect >= 0 ? e.high : e.low, 2)}) muda a nota mediana em ${formatSigned(Math.abs(e.effect), 2)} (${formatNum(Math.min(e.lowScore, e.highScore), 2)} para ${formatNum(Math.max(e.lowScore, e.highScore), 2)}).`;
}

export function sensitivityMarkdown(effects: readonly ControlEffect[] | null | undefined, years?: number): string[] {
  const lines = ['## O que mudaria esta história'];
  if (!effects || effects.length === 0) {
    lines.push('Sensibilidade não calculada.', '');
    return lines;
  }
  lines.push(
    `> Rodada rápida: cada controle ${formatNum(SENSITIVITY_STEP, 1)} abaixo e acima do valor atual, ${SENSITIVITY_SEEDS} sementes${years ? `, ${years} anos` : ''}. É uma estimativa, não uma previsão.`
  );
  for (const e of rankControlEffects(effects)) lines.push(`- ${describeControlEffect(e)}`);
  lines.push('');
  return lines;
}
