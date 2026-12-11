import { Award, Check, Columns2, Copy, Download, KeyRound, RefreshCw, Sparkles, X } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAccessibleModal } from '../../hooks/useAccessibleModal';
import type { NarrativeController } from '../../hooks/useNarrative';
import {
  type ComparatorFullReport,
  formatComparatorReportAsMarkdown,
  generateTemplateComparatorSummary,
} from '../../narrative/advancedReports';
import { formatNum } from '../../utils/format';
import { triggerFileDownload } from '../../utils/scenarioIO';
import { GeminiKeyPanel } from './GeminiKeyPanel';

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
  const modalRef = useRef<HTMLDivElement>(null);
  useAccessibleModal(open, modalRef, onClose);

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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 sm:p-5 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="comparator-report-title"
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl focus:outline-none dark:border-slate-800 dark:bg-slate-900"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <Columns2 className="h-4 w-4 text-sky-500" />
            <div>
              <h2
                id="comparator-report-title"
                className="text-sm font-bold text-slate-900 dark:text-white"
              >
                Relatório Comparativo & Análise IA
              </h2>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                Semente {report.seed} · {report.sideA.label} vs {report.sideB.label}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div
              role="tablist"
              aria-label="Seções do relatório comparativo"
              className="flex items-center rounded-lg border border-slate-300 p-0.5 text-xs dark:border-slate-700"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'report'}
                onClick={() => setTab('report')}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                  tab === 'report'
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                Relatório Comparativo
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'gemini'}
                onClick={() => setTab('gemini')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                  tab === 'gemini'
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <KeyRound className="h-3 w-3" />
                <span>Configurar Gemini API</span>
                {narrative.hasApiKey && <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />}
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar relatório comparativo"
              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
          {tab === 'report' && (
            <>
              {/* Score Geral A vs B Banner */}
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/60 md:grid-cols-3">
                <div className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: colorA }}>
                    Cenário A · Ano {report.sideA.finalYear}
                  </div>
                  <div className="mt-1 flex items-baseline gap-2 tabular-nums">
                    <span className="text-2xl font-extrabold text-slate-900 dark:text-white">
                      {formatNum(report.sideA.score.overall, 2)}
                    </span>
                    <span className="text-xs text-slate-500">/ 10,00</span>
                  </div>
                  <div className="mt-0.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    {report.sideA.score.gradeLabelPt}
                  </div>
                  <div className="mt-1 truncate text-[10px] text-slate-500">{report.sideA.label}</div>
                </div>

                <div className="flex flex-col items-center justify-center rounded-lg border border-sky-500/30 bg-sky-500/10 p-3 text-center">
                  <Award className="h-5 w-5 text-sky-500" />
                  <div className="mt-1 text-xs font-bold text-slate-900 dark:text-white">
                    {report.winnerLabelPt}
                  </div>
                  <div className="mt-1 tabular-nums text-[11px] text-slate-600 dark:text-slate-300">
                    Δ (B − A):{' '}
                    <strong>
                      {report.scoreDelta >= 0 ? '+' : '−'}
                      {formatNum(Math.abs(report.scoreDelta), 2)} pts
                    </strong>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: colorB }}>
                    Cenário B · Ano {report.sideB.finalYear}
                  </div>
                  <div className="mt-1 flex items-baseline gap-2 tabular-nums">
                    <span className="text-2xl font-extrabold text-slate-900 dark:text-white">
                      {formatNum(report.sideB.score.overall, 2)}
                    </span>
                    <span className="text-xs text-slate-500">/ 10,00</span>
                  </div>
                  <div className="mt-0.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    {report.sideB.score.gradeLabelPt}
                  </div>
                  <div className="mt-1 truncate text-[10px] text-slate-500">{report.sideB.label}</div>
                </div>
              </div>

              {/* Narrative Synthesis */}
              <section className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/50">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                      Análise Comparativa (Templates / IA)
                    </h3>
                    {activeResult && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          activeResult.source === 'gemini'
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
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
                  <div className="rounded-lg border border-slate-200 bg-white p-3.5 text-[13px] leading-relaxed text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
                    {activeResult.text}
                  </div>
                )}

                {activeResult?.fallbackReason && (
                  <p className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-800 dark:text-amber-300">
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
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {isLoading ? 'Analisando com Gemini...' : 'Gerar análise com Gemini'}
                  </button>

                  {!narrative.hasApiKey && (
                    <button
                      type="button"
                      onClick={() => setTab('gemini')}
                      className="text-[11px] font-medium text-sky-600 hover:underline dark:text-sky-400"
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
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Usar templates locais
                    </button>
                  )}

                  <div className="ml-auto flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyMarkdown()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                      {copied ? 'Copiado' : 'Copiar (.md)'}
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadMarkdown}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Baixar (.md)
                    </button>
                  </div>
                </div>
              </section>

              {/* 6 Pillars Comparison */}
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950/40">
                <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Decomposição do Score por Pilares (0–10)
                </h4>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {report.pillarComparisons.map((p) => (
                    <div
                      key={p.key}
                      className="rounded-lg border border-slate-200 p-2.5 tabular-nums dark:border-slate-800"
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {p.labelPt} <span className="text-slate-400">({p.weightPct}%)</span>
                        </span>
                        <span
                          className={`font-bold ${
                            Math.abs(p.delta) < 0.05
                              ? 'text-slate-400'
                              : p.delta > 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {p.delta >= 0 ? `+${formatNum(p.delta, 2)}` : `−${formatNum(Math.abs(p.delta), 2)}`}
                        </span>
                      </div>
                      <div className="mt-1.5 space-y-1 text-[10px]">
                        <div className="flex items-center gap-2">
                          <span className="w-6 font-bold" style={{ color: colorA }}>A</span>
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                            <div className="h-full rounded-full" style={{ width: `${p.scoreA * 10}%`, backgroundColor: colorA }} />
                          </div>
                          <span className="w-8 text-right font-semibold">{formatNum(p.scoreA, 2)}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="w-6 font-bold" style={{ color: colorB }}>B</span>
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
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
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950/40">
                <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Estatísticas Completas (Final, Média Histórica, Pico e Mínimo)
                </h4>
                <div className="overflow-x-auto">
                  <table className="w-full text-left tabular-nums text-[11px]">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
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
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : r.deltaTone === 'negative'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-500';
                        return (
                          <tr key={r.label} className="border-b border-slate-100 last:border-0 dark:border-slate-900">
                            <td className="py-1.5 font-medium text-slate-800 dark:text-slate-200">{r.label}</td>
                            <td className="py-1.5 text-right whitespace-nowrap">{r.finalA}</td>
                            <td className="py-1.5 text-right whitespace-nowrap">{r.finalB}</td>
                            <td className={`py-1.5 text-right whitespace-nowrap font-semibold ${tone}`}>{r.deltaText}</td>
                            <td className="py-1.5 text-right whitespace-nowrap text-slate-500">{r.meanA}</td>
                            <td className="py-1.5 text-right whitespace-nowrap text-slate-500">{r.meanB}</td>
                            <td className="py-1.5 text-right whitespace-nowrap text-slate-500">{r.peakA}</td>
                            <td className="py-1.5 text-right whitespace-nowrap text-slate-500">{r.peakB}</td>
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
      </div>
    </div>
  );
};
