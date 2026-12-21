import { SCORE_PILLAR_META } from '../../engine/scoring';
import { exportMetricsCSV } from '../../engine/simulation';
import type { ScenarioConfig, ScorePillarKey, YearMetrics } from '../../engine/types';
import { SCENARIO_PRESETS } from '../../scenarios/presets';
import { buildShareHash } from '../utils/shareLink';
import { formatNum, formatSigned } from '../utils/format';
import { formatDeduction, scoreDecomposition } from '../reading/scoreDecomposition';
import type { ReportExtras, ScenarioFullReport } from './reportBuilder';
import { seedPlacement, verdictConfidence, type YearScorePoint } from './reportInsights';

/** R14: formato do relatório da simulação (sumário, CSV anual e link que reproduz a história). */

/** R14: cinco linhas que resumem o relatório, na ordem: resposta, nota, gente e renda, pilares, alerta. */
export function reportSummaryLines(report: ScenarioFullReport, extras: ReportExtras = {}): string[] {
  const lines: string[] = [];
  const parts = scoreDecomposition(report.score);
  if (report.verdict) {
    const conf = extras.band ? verdictConfidence(report.verdict.answer, extras.band.summary) : null;
    lines.push(
      `${report.verdict.answer}: ${report.verdict.questionPt} ${conf ? `Confiança ${conf.level} (${conf.agreeing} de ${conf.n} sementes).` : 'Confiança não medida.'}`
    );
  }
  const placement = extras.band ? seedPlacement(report.score.overall, extras.band.summary) : null;
  lines.push(
    `Nota ${formatNum(report.score.overall, 2)} (${report.score.gradeLabelPt}): pilares ${formatNum(parts.pillars, 2)}, descontos ${formatDeduction(parts.deductions)}${placement ? `; percentil ${placement.percentile} entre ${placement.n} sementes` : ''}.`
  );
  lines.push(
    report.civilizationEnded
      ? `A população foi de ${report.popStart} a zero no Ano ${report.endYear}.`
      : `A população foi de ${report.popStart} para ${report.popEnd} habitantes em ${report.endYear - report.startYear} anos (pico de ${report.popPeak} no Ano ${report.popPeakYear}).`
  );
  const sorted = [...report.score.pillars].sort((a, b) => b.score - a.score);
  const best = sorted[0];
  const worst = sorted[sorted.length - 1];
  if (best && worst) {
    lines.push(
      `Pilar mais forte: ${best.labelPt} (${formatNum(best.score, 1)}); mais fraco: ${worst.labelPt} (${formatNum(worst.score, 1)}).`
    );
  }
  const fall = [...report.turningPoints.falls].sort((a, b) => a.delta - b.delta)[0];
  const alert = report.risks?.alertsPt[0];
  if (alert) lines.push(`Risco: ${alert}`);
  else if (fall) lines.push(`Maior queda: Anos ${fall.fromYear} a ${fall.toYear}, nota ${formatSigned(fall.delta, 2)}.`);
  else lines.push('Sem queda marcante da nota nem alerta de risco.');
  return lines.slice(0, 5);
}

const PILLAR_CSV: Record<ScorePillarKey, string> = {
  wellbeing: 'pilarBemEstar',
  prosperity: 'pilarProsperidade',
  equity: 'pilarEquidade',
  institutions: 'pilarInstituicoes',
  environment: 'pilarAmbiente',
  demography: 'pilarDemografia',
};

/** R14: CSV anual das métricas do motor com a nota do ano e a nota de cada pilar ao lado. */
export function reportYearlyCsv(metrics: YearMetrics[], scores: readonly YearScorePoint[]): string {
  const base = exportMetricsCSV(metrics).split('\n');
  if (scores.length !== metrics.length) return base.join('\n');
  const keys = Object.keys(SCORE_PILLAR_META) as ScorePillarKey[];
  const header = `${base[0]},notaDoAno,${keys.map((k) => PILLAR_CSV[k]).join(',')}`;
  const rows = base.slice(1).map((row, i) => {
    const s = scores[i]!;
    return `${row},${s.overall},${keys.map((k) => s.pillars[k]).join(',')}`;
  });
  return [header, ...rows].join('\n');
}

export interface ReproducibleLink {
  /** Endereço que abre o mesmo cenário, semente e horizonte; null para cenário editado. */
  url: string | null;
  notePt: string;
}

/**
 * R14: link que reproduz a história. Só cenários prontos cabem no link (F-10). Decretos e eventos
 * aplicados durante a simulação não viajam no link: a nota lista o que refazer à mão.
 */
export function reproducibleLink(
  scenario: ScenarioConfig,
  baseUrl: string,
  decrees: ReadonlyArray<{ year: number; descriptionPt: string }>
): ReproducibleLink {
  const preset = SCENARIO_PRESETS[scenario.id];
  const decreeNote =
    decrees.length > 0
      ? ` Os decretos não entram no link; refaça à mão: ${decrees.map((d) => `Ano ${d.year}, ${d.descriptionPt}`).join('; ')}.`
      : '';
  if (!preset) {
    return {
      url: null,
      notePt: `Cenário editado: o link não guarda os controles. Exporte o cenário em JSON para repetir a história (semente ${scenario.seed}, ${scenario.durationYears} anos).${decreeNote}`,
    };
  }
  return {
    url: `${baseUrl}${buildShareHash('simular', scenario)}`,
    notePt: `Abre ${scenario.namePt} com a semente ${scenario.seed} e ${scenario.durationYears} anos.${decreeNote}`,
  };
}
