import {
  SCORE_PILLAR_META,
  SCORE_WEIGHT_PROFILES,
  type ScoreWeightProfileId,
  type ScoreWeights,
} from '../../../engine/scoring';
import { isTechnicalTie, rescoreSeed, summarizeSeedScores, type SeedScore } from '../../../engine/seedScores';
import type { ScorePillarKey } from '../../../engine/types';
import { SCENARIO_PRESETS } from '../../../scenarios/presets';
import { TOY_MODEL_NOTE_PT } from '../../copy/toyModel';
import { type CsvTable, tablesToCsv } from '../../narrative/reportExport';
import { formatNum, formatPct, formatSigned } from '../../utils/format';
import { buildShareHash } from '../../utils/shareLink';
import { buildRanking, tieRanges, type RankEntry, type RankRow } from './rankingModel';

const PILLAR_KEYS = Object.keys(SCORE_PILLAR_META) as ScorePillarKey[];
const PROFILE_IDS = Object.keys(SCORE_WEIGHT_PROFILES) as ScoreWeightProfileId[];

export interface RankingPillarRow {
  key: ScorePillarKey;
  labelPt: string;
  /** Peso do pilar no perfil em uso, em pontos percentuais. */
  weightPct: number;
  leader: number;
  second: number | null;
  /** 1º menos 2º. */
  deltaSecond: number | null;
  /** Mediana dos outros cenários (todos menos o 1º). */
  othersMedian: number | null;
  /** 1º menos a mediana dos outros. */
  deltaOthers: number | null;
}

export interface RankingTieGroup {
  fromRank: number;
  toRank: number;
  names: string[];
}

export interface RankingProfileRow {
  key: string;
  namePt: string;
  /** Posição em cada perfil pronto. */
  ranks: Record<ScoreWeightProfileId, number>;
  /** Maior distância entre a melhor e a pior posição nos quatro perfis. */
  swing: number;
}

export interface RankingSeedLink {
  seed: number;
  score: number;
  extinct: boolean;
  /** Endereço que abre esta história em Simular. Nulo para cenário que não é pronto. */
  hash: string | null;
}

export interface RankingExtremeRow {
  key: string;
  namePt: string;
  rank: number;
  median: number;
  best: RankingSeedLink;
  worst: RankingSeedLink;
}

/** Q2: quantas sementes sobrevivem e quanto do regime inicial resta. */
export interface RankingSurvivalRow {
  key: string;
  namePt: string;
  rank: number;
  median: number;
  runs: number;
  extinctRuns: number;
  survivors: number;
  /** Mediana só das sementes sobreviventes. Nulo quando todas se extinguiram. */
  survivorMedian: number | null;
  /** Mediana da parte dos anos no regime inicial, de 0 a 1. Nulo quando o lote não guardou o dado. */
  initialShare: number | null;
  /** Sobreviventes que terminam no regime inicial. */
  endsInInitial: number | null;
}

export interface RankingReport {
  profileLabel: string;
  runs: number;
  years: number;
  scenarioCount: number;
  /** R14: cinco linhas que resumem o relatório. */
  summary: string[];
  leader: { namePt: string; median: number; p10: number; p90: number } | null;
  second: { namePt: string; median: number } | null;
  /** Frase que explica a vitória do 1º. */
  whyText: string;
  pillars: RankingPillarRow[];
  ties: RankingTieGroup[];
  tiesText: string;
  survival: RankingSurvivalRow[];
  survivalText: string;
  profiles: RankingProfileRow[];
  /** O 1º lugar é o mesmo nos quatro perfis? */
  leaderHolds: boolean;
  /** A ordem inteira é a mesma nos quatro perfis? */
  orderHolds: boolean;
  profilesText: string;
  extremes: RankingExtremeRow[];
}

function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = (s.length - 1) / 2;
  return (s[Math.floor(mid)]! + s[Math.ceil(mid)]!) / 2;
}

const round2 = (v: number) => Math.round(v * 100) / 100;

/** Mediana da nota de cada pilar entre as sementes. Nulo quando as notas não guardam os pilares. */
export function pillarMedians(scores: readonly SeedScore[]): Record<ScorePillarKey, number> | null {
  if (scores.length === 0 || scores.some((s) => !s.pillars)) return null;
  return Object.fromEntries(
    PILLAR_KEYS.map((k) => [k, round2(median(scores.map((s) => s.pillars![k]))!)])
  ) as Record<ScorePillarKey, number>;
}

/** As entradas com as notas reponderadas por outros pesos. */
export function rescoreEntries(entries: readonly RankEntry[], weights?: ScoreWeights): RankEntry[] {
  return entries.map((e) => ({
    ...e,
    summary: summarizeSeedScores(e.summary.scores.map((s) => rescoreSeed(s, weights))),
  }));
}

/** Grupos em empate técnico com o primeiro do grupo, na ordem do ranking. */
export function tieGroups(rows: readonly RankRow[]): RankingTieGroup[] {
  return tieRanges(rows.map((r) => r.entry)).map(({ from, to }) => ({
    fromRank: rows[from]!.rank,
    toRank: rows[to]!.rank,
    names: rows.slice(from, to + 1).map((r) => r.namePt),
  }));
}

/** Q2: extinção e permanência do regime em cada cenário, na ordem do ranking. */
export function survivalRows(rows: readonly RankRow[]): RankingSurvivalRow[] {
  return rows.map((row) => {
    const scores = row.entry.summary.scores;
    const alive = scores.filter((s) => !s.extinct);
    const tracked = scores.length > 0 && scores.every((s) => s.initialRegimeShare !== undefined);
    const survivorMedian = alive.length > 0 ? summarizeSeedScores(alive).median : null;
    return {
      key: row.key,
      namePt: row.namePt,
      rank: row.rank,
      median: row.median,
      runs: row.runs,
      extinctRuns: row.extinctRuns,
      survivors: alive.length,
      survivorMedian,
      initialShare: tracked ? median(scores.map((s) => s.initialRegimeShare!)) : null,
      endsInInitial: tracked ? alive.filter((s) => s.endsInInitialRegime).length : null,
    };
  });
}

function survivalSentence(survival: readonly RankingSurvivalRow[]): string {
  const extinctions = survival.reduce((n, s) => n + s.extinctRuns, 0);
  const affected = survival.filter((s) => s.extinctRuns > 0).length;
  const extinctPart =
    extinctions === 0
      ? 'Nenhuma semente terminou em extinção.'
      : `${extinctions} ${extinctions === 1 ? 'semente terminou' : 'sementes terminaram'} em extinção, em ${affected} de ${survival.length} cenários.`;
  const tracked = survival.filter((s) => s.endsInInitial !== null && s.survivors > 0);
  if (tracked.length === 0) return extinctPart;
  const lost = tracked.filter((s) => s.endsInInitial === 0).length;
  if (lost === 0) return `${extinctPart} Todo cenário tem ao menos uma semente que termina no regime inicial.`;
  return `${extinctPart} Em ${lost} de ${tracked.length} cenários, nenhuma sobrevivente termina no regime inicial: a nota mede a trajetória que parte dele, não o regime em si.`;
}

/** Link para abrir a história de uma semente em Simular. Só cenário pronto cabe num link. */
export function seedHistoryHash(entry: RankEntry, seed: number, years: number): string | null {
  const preset = SCENARIO_PRESETS[entry.key];
  if (!preset || entry.scenario.id !== entry.key) return null;
  return buildShareHash('simular', { ...preset, seed, durationYears: years });
}

function seedLink(entry: RankEntry, score: SeedScore, years: number): RankingSeedLink {
  return {
    seed: score.seed,
    score: round2(score.overall),
    extinct: score.extinct,
    hash: seedHistoryHash(entry, score.seed, years),
  };
}

function listPt(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} e ${items[items.length - 1]}`;
}

function pillarPhrase(rows: readonly RankingPillarRow[], pick: (r: RankingPillarRow) => number | null): string {
  const scored = rows
    .map((r) => ({ r, d: pick(r) }))
    .filter((x): x is { r: RankingPillarRow; d: number } => x.d !== null);
  const ahead = scored
    .filter((x) => x.d >= 0.05)
    .sort((a, b) => b.d * b.r.weightPct - a.d * a.r.weightPct)
    .slice(0, 2)
    .map((x) => `${x.r.labelPt} (${formatSigned(x.d, 2)})`);
  const behind = scored
    .filter((x) => x.d <= -0.05)
    .sort((a, b) => a.d * a.r.weightPct - b.d * b.r.weightPct)
    .slice(0, 2)
    .map((x) => `${x.r.labelPt} (${formatSigned(x.d, 2)})`);
  const parts: string[] = [];
  if (ahead.length > 0) parts.push(`vence sobretudo em ${listPt(ahead)}`);
  if (behind.length > 0) parts.push(`perde em ${listPt(behind)}`);
  return parts.length > 0 ? parts.join(' e ') : 'fica perto em todos os pilares';
}

/**
 * R11: relatório do ranking. Usa só as notas por semente que o ranking já tem: os perfis de peso
 * são reponderados na hora, sem rodar de novo.
 */
export function buildRankingReport(input: {
  entries: readonly RankEntry[];
  weights?: ScoreWeights;
  profileLabel: string;
  runs: number;
  years: number;
}): RankingReport {
  const { entries, weights, profileLabel, runs, years } = input;
  const rows = buildRanking(rescoreEntries(entries, weights));
  const weightOf = (k: ScorePillarKey) =>
    Math.round((weights ? weights[k] : SCORE_PILLAR_META[k].weight) * 100);

  const first = rows[0] ?? null;
  const runnerUp = rows[1] ?? null;
  const firstPillars = first ? pillarMedians(first.entry.summary.scores) : null;
  const secondPillars = runnerUp ? pillarMedians(runnerUp.entry.summary.scores) : null;
  const othersPillars = rows.slice(1).map((r) => pillarMedians(r.entry.summary.scores));
  const othersComplete = othersPillars.every((p) => p !== null) && othersPillars.length > 0;

  const pillars: RankingPillarRow[] = firstPillars
    ? PILLAR_KEYS.map((key) => {
        const leader = firstPillars[key];
        const second = secondPillars ? secondPillars[key] : null;
        const othersMedian = othersComplete ? median(othersPillars.map((p) => p![key])) : null;
        return {
          key,
          labelPt: SCORE_PILLAR_META[key].labelPt,
          weightPct: weightOf(key),
          leader,
          second,
          deltaSecond: second === null ? null : round2(leader - second),
          othersMedian: othersMedian === null ? null : round2(othersMedian),
          deltaOthers: othersMedian === null ? null : round2(leader - othersMedian),
        };
      })
    : [];

  let whyText: string;
  if (!first) whyText = 'Rode o ranking para ver o relatório.';
  else if (!runnerUp) whyText = `Só ${first.namePt} entrou no ranking.`;
  else if (pillars.length === 0)
    whyText = `${first.namePt} lidera com mediana ${formatNum(first.median, 2)}. As notas por pilar não foram guardadas neste lote.`;
  else {
    const gap = round2(first.median - runnerUp.median);
    whyText =
      `${first.namePt} lidera com mediana ${formatNum(first.median, 2)}, ${formatNum(gap, 2)} acima de ${runnerUp.namePt}. ` +
      `Contra o 2º, ${pillarPhrase(pillars, (r) => r.deltaSecond)}. ` +
      (rows.length > 2 ? `Contra a mediana dos outros, ${pillarPhrase(pillars, (r) => r.deltaOthers)}.` : '');
  }

  const ties = tieGroups(rows);
  const tiesText =
    ties.length === 0
      ? 'Nenhum empate técnico: cada diferença entre vizinhos é maior que a incerteza das medianas.'
      : `Empate técnico: ${ties
          .map((t) => `${t.fromRank}º ao ${t.toRank}º, ${listPt(t.names)}`)
          .join('; ')}. Em cada grupo, a diferença para o primeiro cabe na incerteza das medianas. Mais sementes podem separar os cenários.`;

  const survival = survivalRows(rows);
  const survivalText = survival.length > 0 ? survivalSentence(survival) : '';

  const byProfile = PROFILE_IDS.map((id) => {
    const r = buildRanking(rescoreEntries(entries, SCORE_WEIGHT_PROFILES[id].weights));
    return { id, ranks: Object.fromEntries(r.map((x) => [x.key, x.rank])) as Record<string, number>, first: r[0] };
  });
  const profiles: RankingProfileRow[] = rows.map((row) => {
    const ranks = Object.fromEntries(byProfile.map((p) => [p.id, p.ranks[row.key] ?? 0])) as Record<
      ScoreWeightProfileId,
      number
    >;
    const values = Object.values(ranks);
    return { key: row.key, namePt: row.namePt, ranks, swing: Math.max(...values) - Math.min(...values) };
  });
  const leaderHolds = byProfile.every((p) => p.first?.key === byProfile[0]?.first?.key);
  const orderHolds = profiles.every((p) => p.swing === 0);
  let profilesText: string;
  if (rows.length === 0) profilesText = '';
  else if (orderHolds) profilesText = 'A ordem é a mesma nos quatro perfis de peso: o resultado não depende do que a nota valoriza.';
  else if (leaderHolds) {
    const mover = [...profiles].sort((a, b) => b.swing - a.swing)[0]!;
    profilesText = `${byProfile[0]!.first!.namePt} fica em 1º nos quatro perfis. Abaixo dele a ordem muda: ${mover.namePt} varia ${mover.swing} ${mover.swing === 1 ? 'posição' : 'posições'}.`;
  } else {
    const leaders = byProfile.map((p) => `${p.first?.namePt ?? '—'} em ${SCORE_WEIGHT_PROFILES[p.id].labelPt}`);
    profilesText = `O 1º lugar muda com o perfil: ${listPt(leaders)}. O vencedor depende do que a nota valoriza.`;
  }

  const extremes: RankingExtremeRow[] = rows.map((row) => {
    const scores = [...row.entry.summary.scores].sort((a, b) => b.overall - a.overall || a.seed - b.seed);
    return {
      key: row.key,
      namePt: row.namePt,
      rank: row.rank,
      median: row.median,
      best: seedLink(row.entry, scores[0]!, years),
      worst: seedLink(row.entry, scores[scores.length - 1]!, years),
    };
  });

  const summary: string[] = [];
  if (first) {
    const tieCount =
      ties.length === 0
        ? 'Não há empate técnico no ranking.'
        : `O ranking tem ${ties.length} ${ties.length === 1 ? 'grupo' : 'grupos'} em empate técnico.`;
    summary.push(
      `${first.namePt} fica em 1º entre ${rows.length} cenários, com nota mediana ${formatNum(first.median, 2)} (faixa ${formatNum(first.p10, 2)} a ${formatNum(first.p90, 2)}).`
    );
    summary.push(
      runnerUp
        ? `O 2º é ${runnerUp.namePt}, com ${formatNum(runnerUp.median, 2)}; ${isTechnicalTie(first.entry.summary, runnerUp.entry.summary) ? 'os dois estão em empate técnico' : 'a diferença supera a incerteza das medianas'}. ${tieCount}`
        : 'Não há 2º colocado para comparar.'
    );
    summary.push(survivalText);
    summary.push(
      orderHolds
        ? 'A ordem resiste aos quatro perfis de peso.'
        : leaderHolds
          ? 'O 1º resiste aos quatro perfis de peso; o resto da ordem muda.'
          : 'O 1º lugar muda com o perfil de peso.'
    );
    const widest = [...extremes].sort((a, b) => b.best.score - b.worst.score - (a.best.score - a.worst.score))[0]!;
    summary.push(
      `${widest.namePt} é o que mais depende da semente: de ${formatNum(widest.worst.score, 2)} (semente ${widest.worst.seed}) a ${formatNum(widest.best.score, 2)} (semente ${widest.best.seed}).`
    );
  }

  return {
    profileLabel,
    runs,
    years,
    scenarioCount: rows.length,
    summary,
    leader: first ? { namePt: first.namePt, median: first.median, p10: first.p10, p90: first.p90 } : null,
    second: runnerUp ? { namePt: runnerUp.namePt, median: runnerUp.median } : null,
    whyText,
    pillars,
    ties,
    tiesText,
    survival,
    survivalText,
    profiles,
    leaderHolds,
    orderHolds,
    profilesText,
    extremes,
  };
}

const PROFILE_LABELS = PROFILE_IDS.map((id) => SCORE_WEIGHT_PROFILES[id].labelPt);

function fmtOpt(v: number | null, signed = false): string {
  if (v === null) return '—';
  return signed ? formatSigned(v, 2) : formatNum(v, 2);
}

const SURVIVAL_HEADER = [
  'Cenário',
  'Mediana',
  'Extintas',
  'Mediana das sobreviventes',
  'Tempo no regime inicial',
  'Terminam no regime inicial',
];

/** Q2: textos das colunas de `SURVIVAL_HEADER`, sem o nome do cenário. */
export function survivalCells(s: RankingSurvivalRow): string[] {
  return [
    formatNum(s.median, 2),
    `${s.extinctRuns} de ${s.runs}`,
    fmtOpt(s.survivorMedian),
    s.initialShare === null ? '—' : formatPct(s.initialShare, 0),
    s.endsInInitial === null || s.survivors === 0 ? '—' : `${s.endsInInitial} de ${s.survivors}`,
  ];
}

/** R14: as tabelas do relatório do ranking, para CSV. */
export function rankingReportTables(report: RankingReport): CsvTable[] {
  return [
    {
      title: `Pilares do 1º (${report.leader?.namePt ?? ''})`,
      header: ['Pilar', 'Peso (%)', '1º', '2º', '1º − 2º', 'Mediana dos outros', '1º − outros'],
      rows: report.pillars.map((p) => [
        p.labelPt,
        p.weightPct,
        fmtOpt(p.leader),
        fmtOpt(p.second),
        fmtOpt(p.deltaSecond, true),
        fmtOpt(p.othersMedian),
        fmtOpt(p.deltaOthers, true),
      ]),
    },
    {
      title: 'Sobrevivência e permanência do regime',
      header: SURVIVAL_HEADER,
      rows: report.survival.map((s) => [s.namePt, ...survivalCells(s)]),
    },
    {
      title: 'Posição por perfil de peso',
      header: ['Cenário', ...PROFILE_LABELS, 'Variação'],
      rows: report.profiles.map((p) => [p.namePt, ...PROFILE_IDS.map((id) => p.ranks[id]), p.swing]),
    },
    {
      title: 'Sementes extremas',
      header: ['Posição', 'Cenário', 'Mediana', 'Melhor semente', 'Nota', 'Pior semente', 'Nota'],
      rows: report.extremes.map((e) => [
        e.rank,
        e.namePt,
        formatNum(e.median, 2),
        e.best.seed,
        formatNum(e.best.score, 2),
        e.worst.seed,
        formatNum(e.worst.score, 2),
      ]),
    },
  ];
}

export function rankingReportCsv(report: RankingReport): string {
  return tablesToCsv(rankingReportTables(report));
}

/** R11: o relatório do ranking em Markdown. `origin` completa os links das sementes. */
export function formatRankingReportAsMarkdown(report: RankingReport, origin = ''): string {
  const lines: string[] = [];
  lines.push('# Relatório do ranking');
  lines.push(
    `- **Lote:** ${report.scenarioCount} cenários · sementes 1 a ${report.runs} · ${report.years} anos · perfil de pesos ${report.profileLabel}`
  );
  lines.push(`> ${TOY_MODEL_NOTE_PT}`);
  lines.push('');
  lines.push('## Resumo');
  for (const s of report.summary) lines.push(`- ${s}`);
  lines.push('');
  lines.push('## Por que o 1º vence');
  lines.push(report.whyText);
  if (report.pillars.length > 0) {
    lines.push('');
    lines.push('| Pilar | Peso | 1º | 2º | 1º − 2º | Mediana dos outros | 1º − outros |');
    lines.push('|---|---:|---:|---:|---:|---:|---:|');
    for (const p of report.pillars) {
      lines.push(
        `| ${p.labelPt} | ${p.weightPct}% | ${fmtOpt(p.leader)} | ${fmtOpt(p.second)} | ${fmtOpt(p.deltaSecond, true)} | ${fmtOpt(p.othersMedian)} | ${fmtOpt(p.deltaOthers, true)} |`
      );
    }
  }
  lines.push('');
  lines.push('## Empates técnicos');
  lines.push(report.tiesText);
  lines.push('');
  lines.push('## Sobrevivência e permanência do regime');
  lines.push(report.survivalText);
  lines.push('');
  lines.push(`| ${SURVIVAL_HEADER.join(' | ')} |`);
  lines.push('|---|---:|---:|---:|---:|---:|');
  for (const s of report.survival) lines.push(`| ${[s.namePt, ...survivalCells(s)].join(' | ')} |`);
  lines.push('');
  lines.push('## A ordem resiste aos perfis de peso?');
  lines.push(report.profilesText);
  lines.push('');
  lines.push(`| Cenário | ${PROFILE_LABELS.join(' | ')} |`);
  lines.push(`|---|${PROFILE_LABELS.map(() => '---:').join('|')}|`);
  for (const p of report.profiles) {
    lines.push(`| ${p.namePt} | ${PROFILE_IDS.map((id) => `${p.ranks[id]}º`).join(' | ')} |`);
  }
  lines.push('');
  lines.push('## Sementes extremas');
  lines.push('| Cenário | Mediana | Melhor semente | Pior semente |');
  lines.push('|---|---:|---|---|');
  const cell = (s: RankingSeedLink) => {
    const text = `${s.seed} (${formatNum(s.score, 2)}${s.extinct ? ', extinta' : ''})`;
    return s.hash ? `[${text}](${origin}${s.hash})` : text;
  };
  for (const e of report.extremes) {
    lines.push(`| ${e.namePt} | ${formatNum(e.median, 2)} | ${cell(e.best)} | ${cell(e.worst)} |`);
  }
  return lines.join('\n');
}
