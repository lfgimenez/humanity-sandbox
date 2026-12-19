import { Award, Check, Columns2, Copy, Download, KeyRound, RefreshCw, Sparkles, X } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import type { NarrativeController } from '../../hooks/useNarrative';
import {
  type ComparatorFullReport,
  formatComparatorReportAsMarkdown,
  generateTemplateComparatorSummary,
} from '../../narrative/advancedReports';
import { formatNum } from '../../utils/format';
import { triggerFileDownload } from '../../utils/scenarioIO';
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
}

export const ComparatorReportModal: React.FC<ComparatorReportModalProps> = ({
  open,
  onClose,
  report,
  narrative,
  colorA,
  colorB,
}) => {

  const [tab, setTab] = useState<'report' | 'gemini'>('report');
  const [copied, setCopied] = useState(false);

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

  useEffect(() => {
    if (!open) setCopied(false);
  }, [open]);

  if (!open || !report) return null;

  const handleCopyMarkdown = async () => {
    if (!activeResult) return;
    const md = formatComparatorReportAsMarkdown(report, activeResult.text);
    try {
      await navigator.clipboard.writeText(md);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleDownloadMarkdown = () => {
    if (!activeResult) return;
    const md = formatComparatorReportAsMarkdown(report, activeResult.text);
    triggerFileDownload(
      `comparativo-a-vs-b-sem-${report.seed}.md`,
      md,
      'text/markdown;charset=utf-8'
    );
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
                <span>Configurar Gemini API</span>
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

              {/* Narrative Synthesis */}
              <section className="space-y-2.5 rounded-xl border border-border bg-raised p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-ink">
                      Análise Comparativa (Templates / IA)
                    </h3>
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
                      Inserir chave Gemini na aba de configuração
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

                  <div className="ml-auto flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyMarkdown()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-[13px] font-medium text-ink hover:bg-raised"
                    >
                      {copied ? <Check className="h-3.5 w-3.5 text-good" /> : <Copy className="h-3.5 w-3.5" />}
                      {copied ? 'Copiado' : 'Copiar (.md)'}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadMarkdown}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-[13px] font-medium text-ink hover:bg-raised"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Baixar (.md)
                    </button>
                  </div>
                </div>
              </section>

              {/* 6 Pillars Comparison */}
              <div className="rounded-xl border border-border bg-surface p-3.5">
                <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted">
                  Decomposição da Nota do cenário por pilares (0–10)
                </h4>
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
              </div>

              {/* Deep Statistical Table */}
              <div className="rounded-xl border border-border bg-surface p-3.5">
                <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted">
                  Estatísticas Completas (Final, Média Histórica, Pico e Mínimo)
                </h4>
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
              </div>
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
