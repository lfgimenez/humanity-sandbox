import { Award, Columns2, Dices, KeyRound, RefreshCw, Sparkles, X } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { SeedScoreSummary } from '../../../engine/seedScores';
import type { MonteCarloProgress, ScenarioConfig } from '../../../engine/types';
import { runScoreAcrossSeedsPool } from '../../../engine/workerClient';
import { GEMINI_KEY_LABEL } from '../../copy/gemini';
import type { NarrativeController } from '../../hooks/useNarrative';
import {
  type ComparatorFullReport,
  comparatorReportCsv,
  formatComparatorReportAsMarkdown,
  generateTemplateComparatorSummary,
} from '../../narrative/advancedReports';
import { type ComparatorRobustness, summarizeRobustness } from '../../narrative/comparatorDivergence';
import { Button } from '../../primitives/Button';
import { formatNum } from '../../utils/format';
import { ReportExportBar, ReportSection, ReportSummary } from '../reports/ReportParts';
import { ComparatorDivergenceChart } from './ComparatorDivergenceChart';
import { GeminiKeyPanel } from './GeminiKeyPanel';
import { Modal } from '../../primitives';
import { TOY_MODEL_NOTE_PT } from '../../copy/toyModel';

interface ComparatorReportModalProps {
  open: boolean;
  onClose: () => void;
  report: ComparatorFullReport | null;
  narrative: NarrativeController;
  colorA: string;
  colorB: string;
  /** R13: há decretos ao vivo ou bifurcação, que o teste em 20 sementes não refaz. */
  hasInterventions?: boolean;
  /** R13: nota em várias sementes. Sem valor, usa o pool de workers. */
  runScoreAcrossSeeds?: (
    scenario: ScenarioConfig,
    seeds: readonly number[],
    years: number,
    options?: { signal?: AbortSignal; onProgress?: (p: MonteCarloProgress) => void }
  ) => Promise<SeedScoreSummary>;
}

/** R13: sementes do teste de robustez, as mesmas do ranking. */
export const ROBUSTNESS_SEEDS = Array.from({ length: 20 }, (_, i) => i + 1);

export const ComparatorReportModal: React.FC<ComparatorReportModalProps> = ({
  open,
  onClose,
  report,
  narrative,
  colorA,
  colorB,
  hasInterventions = false,
  runScoreAcrossSeeds = runScoreAcrossSeedsPool,
}) => {

  const [tab, setTab] = useState<'report' | 'gemini'>('report');
  const [robustness, setRobustness] = useState<ComparatorRobustness | null>(null);
  const [robustStatus, setRobustStatus] = useState<'idle' | 'running' | 'error'>('idle');
  const [robustError, setRobustError] = useState<string | null>(null);
  const [robustDone, setRobustDone] = useState(0);
  const abortRef = useRef<AbortController | null>(null);

  const cacheKey = report
    ? `cmp:${report.seed}:${report.sideA.label}:${report.sideB.label}:${report.sideA.finalYear}:${report.sideB.finalYear}`
    : '';
  const cachedResult = cacheKey ? narrative.comparatorCache[cacheKey] : undefined;
  const isLoading = Boolean(cacheKey && narrative.loadingComparatorKey === cacheKey);

  const fallbackText = useMemo(
    () => (report ? generateTemplateComparatorSummary(report) : ''),
    [report]
  );

  const activeResult =
    cachedResult ?? (fallbackText ? { text: fallbackText, source: 'template' as const } : null);

  // O teste vale para este par de cenários e este horizonte; outro relatório começa sem ele.
  const robustKey = report
    ? `${report.scenarioA.id}:${report.scenarioB.id}:${Math.max(report.sideA.finalYear, report.sideB.finalYear)}`
    : '';
  useEffect(() => {
    abortRef.current?.abort();
    setRobustness(null);
    setRobustStatus('idle');
    setRobustError(null);
  }, [robustKey]);
  useEffect(() => {
    if (!open) abortRef.current?.abort();
  }, [open]);
  useEffect(() => () => abortRef.current?.abort(), []);

  if (!open || !report) return null;

  const robustYears = Math.max(1, report.sideA.finalYear, report.sideB.finalYear);
  const runRobustness = async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setRobustStatus('running');
    setRobustError(null);
    setRobustDone(0);
    const total = ROBUSTNESS_SEEDS.length;
    try {
      const a = await runScoreAcrossSeeds(
        { ...report.scenarioA, durationYears: robustYears },
        ROBUSTNESS_SEEDS,
        robustYears,
        { signal: controller.signal, onProgress: (p) => setRobustDone(p.completedRuns) }
      );
      const b = await runScoreAcrossSeeds(
        { ...report.scenarioB, durationYears: robustYears },
        ROBUSTNESS_SEEDS,
        robustYears,
        { signal: controller.signal, onProgress: (p) => setRobustDone(total + p.completedRuns) }
      );
      setRobustness(summarizeRobustness(a, b, report.sideA.label, report.sideB.label, robustYears));
      setRobustStatus('idle');
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        setRobustStatus('idle');
        return;
      }
      setRobustError(err instanceof Error ? err.message : String(err));
      setRobustStatus('error');
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  };

  return (
    <Modal open={open} onClose={onClose} labelledBy="comparator-report-title" size="5xl" tall>
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3">
          <div className="flex items-center gap-2.5">
            <Columns2 className="h-4 w-4 text-accent" />
            <div>
              <h2
                id="comparator-report-title"
                className="text-sm font-bold text-ink"
              >
                Relatório Comparativo & Análise IA
              </h2>
              <p className="text-[13px] text-muted">
                Semente {report.seed} · {report.sideA.label} vs {report.sideB.label}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div
              role="tablist"
              aria-label="Seções do relatório comparativo"
              className="flex items-center rounded-lg border border-border p-0.5 text-[13px]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'report'}
                onClick={() => setTab('report')}
                className={`rounded-md px-2.5 py-1 text-[13px] font-semibold transition ${
                  tab === 'report'
                    ? 'bg-accent text-on-accent'
                    : 'text-muted hover:text-ink'
                }`}
              >
                Relatório Comparativo
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'gemini'}
                onClick={() => setTab('gemini')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] font-semibold transition ${
                  tab === 'gemini'
                    ? 'bg-accent text-on-accent'
                    : 'text-muted hover:text-ink'
                }`}
              >
                <KeyRound className="h-3 w-3" />
                <span>{GEMINI_KEY_LABEL}</span>
                {narrative.hasApiKey && <span className="h-1.5 w-1.5 rounded-full bg-good" />}
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar relatório comparativo"
              className="rounded-lg p-1.5 text-muted transition hover:bg-raised hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-[13px]">
          {tab === 'report' && (
            <>
              <p className="m-0 text-[12px] text-muted">{TOY_MODEL_NOTE_PT}</p>
              {/* Nota do cenário A vs B Banner */}
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-raised p-4 md:grid-cols-3">
                <div className="rounded-lg border border-border bg-surface p-3">
                  <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: colorA }}>
                    Cenário A · Ano {report.sideA.finalYear}
                  </div>
                  <div className="mt-1 flex items-baseline gap-2 tabular-nums">
                    <span className="text-2xl font-extrabold text-ink">
                      {formatNum(report.sideA.score.overall, 2)}
                    </span>
                    <span className="text-[13px] text-muted">/ 10,00</span>
                  </div>
                  <div className="mt-0.5 text-[13px] font-semibold text-muted">
                    {report.sideA.score.gradeLabelPt}
                  </div>
                  <div className="mt-1 truncate text-[13px] text-muted">{report.sideA.label}</div>
                </div>

                <div className="flex flex-col items-center justify-center rounded-lg border border-accent/30 bg-accent/10 p-3 text-center">
                  <Award className="h-5 w-5 text-accent" />
                  <div className="mt-1 text-[13px] font-bold text-ink">
                    {report.winnerLabelPt}
                  </div>
                  <div className="mt-1 tabular-nums text-[13px] text-muted">
                    Δ (B − A):{' '}
                    <strong>
                      {report.scoreDelta >= 0 ? '+' : '−'}
                      {formatNum(Math.abs(report.scoreDelta), 2)} pts
                    </strong>
                  </div>
                </div>

                <div className="rounded-lg border border-border bg-surface p-3">
                  <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: colorB }}>
                    Cenário B · Ano {report.sideB.finalYear}
                  </div>
                  <div className="mt-1 flex items-baseline gap-2 tabular-nums">
                    <span className="text-2xl font-extrabold text-ink">
                      {formatNum(report.sideB.score.overall, 2)}
                    </span>
                    <span className="text-[13px] text-muted">/ 10,00</span>
                  </div>
                  <div className="mt-0.5 text-[13px] font-semibold text-muted">
                    {report.sideB.score.gradeLabelPt}
                  </div>
                  <div className="mt-1 truncate text-[13px] text-muted">{report.sideB.label}</div>
                </div>
              </div>

              <ReportSummary lines={report.summary} />
              {activeResult && (
                <ReportExportBar
                  baseName={`comparativo-a-vs-b-sem-${report.seed}`}
                  markdown={() => formatComparatorReportAsMarkdown(report, activeResult.text, robustness)}
                  csv={() => comparatorReportCsv(report, robustness)}
                />
              )}

              {/* Narrative Synthesis */}
              <ReportSection title="Análise comparativa (modelo local ou Gemini)">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {activeResult && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[13px] font-semibold ${
                          activeResult.source === 'gemini'
                            ? 'bg-good/15 text-good'
                            : 'bg-border text-ink'
                        }`}
                      >
                        {activeResult.source === 'gemini'
                          ? `Gemini (${activeResult.model ?? narrative.model})`
                          : 'Templates locais'}
                      </span>
                    )}
                  </div>
                </div>

                {activeResult && (
                  <div className="rounded-lg border border-border bg-surface p-3.5 text-[13px] leading-relaxed text-ink">
                    {activeResult.text}
                  </div>
                )}

                {activeResult?.fallbackReason && (
                  <p className="rounded-md border border-warn/30 bg-warn/10 px-2.5 py-1.5 text-[13px] text-warn">
                    {activeResult.fallbackReason}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!narrative.hasApiKey || isLoading}
                    onClick={() =>
                      void narrative.requestComparatorSummary(cacheKey, report, {
                        preferGemini: true,
                        forceRefresh: true,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-[13px] font-semibold text-on-accent hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {isLoading ? 'Analisando com Gemini...' : 'Gerar análise com Gemini'}
                  </button>

                  {!narrative.hasApiKey && (
                    <button
                      type="button"
                      onClick={() => setTab('gemini')}
                      className="text-[13px] font-medium text-accent hover:underline"
                    >
                      {GEMINI_KEY_LABEL}
                    </button>
                  )}

                  {narrative.hasApiKey && (
                    <button
                      type="button"
                      disabled={isLoading}
                      onClick={() =>
                        void narrative.requestComparatorSummary(cacheKey, report, {
                          preferGemini: false,
                          forceRefresh: true,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-[13px] font-medium text-ink hover:bg-raised"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Usar templates locais
                    </button>
                  )}

                </div>
              </ReportSection>


              <ReportSection
                title="Quando as trajetórias se separam"
                subtitle="Diferença de Nota do ano, B menos A, no total e por pilar. Acima de zero, B vai melhor."
              >
                <p className="m-0 text-ink">{report.divergenceText}</p>
                <ComparatorDivergenceChart rows={report.yearSeries} divergenceYear={report.divergence?.year ?? null} />
              </ReportSection>

              <ReportSection
                title="A vantagem resiste a outras sementes?"
                subtitle={`Roda os dois cenários nas sementes 1 a ${ROBUSTNESS_SEEDS.length}, com ${robustYears} anos, e compara semente a semente.`}
              >
                {robustness ? (
                  <p className="m-0 text-ink">{robustness.text}</p>
                ) : (
                  <p className="m-0 text-muted">
                    A comparação acima usa uma semente só. O teste diz se a vantagem vale para outras histórias.
                  </p>
                )}
                {hasInterventions && (
                  <p className="m-0 text-[12px] text-warn">
                    Decretos aprovados ao vivo e bifurcações não entram no teste: ele roda as configurações dos dois cenários desde o Ano 0.
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant={robustness ? 'secondary' : 'primary'}
                    disabled={robustStatus === 'running'}
                    onClick={() => void runRobustness()}
                  >
                    <Dices className="h-3.5 w-3.5" aria-hidden="true" />
                    {robustStatus === 'running'
                      ? `Rodando ${robustDone} de ${ROBUSTNESS_SEEDS.length * 2}…`
                      : robustness
                        ? 'Testar de novo'
                        : `Testar em ${ROBUSTNESS_SEEDS.length} sementes`}
                  </Button>
                  {robustStatus === 'running' && (
                    <Button variant="ghost" onClick={() => abortRef.current?.abort()}>
                      Cancelar
                    </Button>
                  )}
                </div>
                {robustError && (
                  <p role="alert" className="m-0 text-[13px] text-bad">
                    {robustError}
                  </p>
                )}
              </ReportSection>

              {/* 6 Pillars Comparison */}
              <ReportSection title="Nota do cenário por pilar (0–10)">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {report.pillarComparisons.map((p) => (
                    <div
                      key={p.key}
                      className="rounded-lg border border-border p-2.5 tabular-nums"
                    >
                      <div className="flex items-center justify-between text-[13px]">
                        <span className="font-semibold text-ink">
                          {p.labelPt} <span className="text-muted">({p.weightPct}%)</span>
                        </span>
                        <span
                          className={`font-bold ${
                            Math.abs(p.delta) < 0.05
                              ? 'text-muted'
                              : p.delta > 0
                                ? 'text-good'
                                : 'text-bad'
                          }`}
                        >
                          {p.delta >= 0 ? `+${formatNum(p.delta, 2)}` : `−${formatNum(Math.abs(p.delta), 2)}`}
                        </span>
                      </div>
                      <div className="mt-1.5 space-y-1 text-[13px]">
                        <div className="flex items-center gap-2">
                          <span className="w-6 font-bold" style={{ color: colorA }}>A</span>
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-border">
                            <div className="h-full rounded-full" style={{ width: `${p.scoreA * 10}%`, backgroundColor: colorA }} />
                          </div>
                          <span className="w-8 text-right font-semibold">{formatNum(p.scoreA, 2)}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="w-6 font-bold" style={{ color: colorB }}>B</span>
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-border">
                            <div className="h-full rounded-full" style={{ width: `${p.scoreB * 10}%`, backgroundColor: colorB }} />
                          </div>
                          <span className="w-8 text-right font-semibold">{formatNum(p.scoreB, 2)}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </ReportSection>

              {/* Deep Statistical Table */}
              <ReportSection title="Estatísticas completas (final, média histórica, pico e mínimo)">
                <div className="overflow-x-auto">
                  <table className="w-full text-left tabular-nums text-[13px]">
                    <thead>
                      <tr className="border-b border-border text-muted">
                        <th className="py-1.5 font-medium">Indicador</th>
                        <th className="py-1.5 text-right font-medium" style={{ color: colorA }}>Final A</th>
                        <th className="py-1.5 text-right font-medium" style={{ color: colorB }}>Final B</th>
                        <th className="py-1.5 text-right font-medium">Δ Final</th>
                        <th className="py-1.5 text-right font-medium">Média A</th>
                        <th className="py-1.5 text-right font-medium">Média B</th>
                        <th className="py-1.5 text-right font-medium">Pico A</th>
                        <th className="py-1.5 text-right font-medium">Pico B</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.metricComparisons.map((r) => {
                        const tone =
                          r.deltaTone === 'positive'
                            ? 'text-good'
                            : r.deltaTone === 'negative'
                              ? 'text-bad'
                              : 'text-muted';
                        return (
                          <tr key={r.label} className="border-b border-border last:border-0">
                            <td className="py-1.5 font-medium text-ink">{r.label}</td>
                            <td className="py-1.5 text-right whitespace-nowrap">{r.finalA}</td>
                            <td className="py-1.5 text-right whitespace-nowrap">{r.finalB}</td>
                            <td className={`py-1.5 text-right whitespace-nowrap font-semibold ${tone}`}>{r.deltaText}</td>
                            <td className="py-1.5 text-right whitespace-nowrap text-muted">{r.meanA}</td>
                            <td className="py-1.5 text-right whitespace-nowrap text-muted">{r.meanB}</td>
                            <td className="py-1.5 text-right whitespace-nowrap text-muted">{r.peakA}</td>
                            <td className="py-1.5 text-right whitespace-nowrap text-muted">{r.peakB}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </ReportSection>
            </>
          )}

          {tab === 'gemini' && (
            <GeminiKeyPanel
              idPrefix="comparator"
              narrative={narrative}
              onBackToReport={() => setTab('report')}
            />
          )}
        </div>
      </Modal>
  );
};
