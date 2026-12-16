import { Check, Copy, Dices, Download, KeyRound, RefreshCw, Sparkles, X } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAccessibleModal } from '../../hooks/useAccessibleModal';
import type { NarrativeController } from '../../hooks/useNarrative';
import {
  type MonteCarloFullReport,
  formatMonteCarloReportAsMarkdown,
  generateTemplateMonteCarloSummary,
} from '../../narrative/advancedReports';
import { formatNum } from '../../utils/format';
import { triggerFileDownload } from '../../utils/scenarioIO';
import { GeminiKeyPanel } from './GeminiKeyPanel';

interface MonteCarloReportModalProps {
  open: boolean;
  onClose: () => void;
  report: MonteCarloFullReport | null;
  narrative: NarrativeController;
}

export const MonteCarloReportModal: React.FC<MonteCarloReportModalProps> = ({
  open,
  onClose,
  report,
  narrative,
}) => {
  const modalRef = useRef<HTMLDivElement>(null);
  useAccessibleModal(open, modalRef, onClose);

  const [tab, setTab] = useState<'report' | 'gemini'>('report');
  const [copied, setCopied] = useState(false);

  const cacheKey = report
    ? `mc:${report.scenarioNamePt}:${report.baseSeed}:${report.runs}:${report.years}`
    : '';
  const cachedResult = cacheKey ? narrative.monteCarloCache[cacheKey] : undefined;
  const isLoading = Boolean(cacheKey && narrative.loadingMonteCarloKey === cacheKey);

  const fallbackText = useMemo(
    () => (report ? generateTemplateMonteCarloSummary(report) : ''),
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
    const md = formatMonteCarloReportAsMarkdown(report, activeResult.text);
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
    const md = formatMonteCarloReportAsMarkdown(report, activeResult.text);
    triggerFileDownload(
      `monte-carlo-${report.runs}runs-${report.years}anos.md`,
      md,
      'text/markdown;charset=utf-8'
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 sm:p-5 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mc-report-title"
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl focus:outline-none dark:border-slate-800 dark:bg-slate-900"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <Dices className="h-4 w-4 text-sky-500" />
            <div>
              <h2
                id="mc-report-title"
                className="text-sm font-bold text-slate-900 dark:text-white"
              >
                Relatório Estatístico Monte Carlo & Análise IA
              </h2>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                {report.scenarioNamePt} · {report.environmentNamePt} · {report.runs} sementes ×{' '}
                {report.years} anos
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div
              role="tablist"
              aria-label="Seções do relatório Monte Carlo"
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
                Relatório Estatístico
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
              aria-label="Fechar relatório Monte Carlo"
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
              {/* Score Geral Probabilístico Banner */}
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/60 md:grid-cols-4">
                <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 p-3 md:col-span-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
                    Score Geral Composto (0–10)
                  </div>
                  <div className="mt-1 flex items-baseline gap-2 tabular-nums">
                    <span className="text-3xl font-extrabold text-slate-900 dark:text-white">
                      {formatNum(report.overallScore.mean, 2)}
                    </span>
                    <span className="text-xs text-slate-500">/ 10,00 · {report.gradeLabelPt}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-3 tabular-nums text-[11px] text-slate-600 dark:text-slate-300">
                    <span>Mediana (p50): <strong>{formatNum(report.overallScore.p50, 2)}</strong></span>
                    <span>Faixa p10–p90: <strong>{formatNum(report.overallScore.p10, 2)}–{formatNum(report.overallScore.p90, 2)}</strong></span>
                    <span>DP: <strong>{formatNum(report.overallScore.stdDev, 2)}</strong></span>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-3 tabular-nums dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Sobrevivência & Regime
                  </div>
                  <div className="mt-1 text-lg font-bold text-emerald-600 dark:text-emerald-400">
                    {formatNum(report.survivalPct, 1)}% vivos
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">
                    Sem ruptura: <strong>{formatNum(report.regimeStabilityPct, 1)}%</strong>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white p-3 tabular-nums dark:border-slate-800 dark:bg-slate-900">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Dinâmica Institucional (média)
                  </div>
                  <div className="mt-1 text-sm font-bold text-slate-900 dark:text-white">
                    {formatNum(report.avgRegimeChanges, 2)} rupturas/run
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">
                    {formatNum(report.avgElections, 1)} eleições · {formatNum(report.avgGlobalEvents, 1)} eventos
                  </div>
                </div>
              </div>

              {/* Statistical AI / Template Narrative */}
              <section className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/50">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                      Síntese Estatística (Templates / IA)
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
                      void narrative.requestMonteCarloSummary(cacheKey, report, {
                        preferGemini: true,
                        forceRefresh: true,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {isLoading ? 'Interpretando com Gemini...' : 'Gerar análise com Gemini'}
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
                        void narrative.requestMonteCarloSummary(cacheKey, report, {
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

              {/* 6 Pillars Probabilistic Breakdown */}
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950/40">
                <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Score por Pilares (Média e Intervalo p10–p90)
                </h4>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {report.pillars.map((p) => (
                    <div
                      key={p.key}
                      className="rounded-lg border border-slate-200 p-2.5 tabular-nums dark:border-slate-800"
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {p.labelPt} ({p.weightPct}%)
                        </span>
                        <span className="font-bold text-sky-600 dark:text-sky-400">
                          {formatNum(p.mean, 2)}
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                        <div className="h-full rounded-full bg-sky-500" style={{ width: `${p.mean * 10}%` }} />
                      </div>
                      <div className="mt-1 text-[10px] text-slate-500">
                        p10–p90: {formatNum(p.p10, 2)} – {formatNum(p.p90, 2)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Final Regimes Distribution */}
              {report.finalRegimes.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950/40">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Distribuição de Regimes Finais (Ano {report.years})
                    </h4>
                    <span className="text-[10px] text-slate-500">
                      Estabilidade sem ruptura: {formatNum(report.regimeStabilityPct, 1)}%
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2 tabular-nums">
                    {report.finalRegimes.map((reg) => (
                      <div
                        key={reg.governmentId}
                        className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] dark:border-slate-800 dark:bg-slate-900"
                      >
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {reg.namePt}
                        </span>
                        <span className="rounded bg-sky-500/15 px-1.5 py-0.5 font-bold text-sky-700 dark:text-sky-300">
                          {reg.count}/{report.runs} ({formatNum(reg.sharePct, 1)}%)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Full Final-Year Distribution Table */}
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950/40">
                <div className="mb-2">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Distribuição Completa no Ano {report.years} ({report.runs} sementes)
                  </h4>
                  <p className="mt-0.5 text-[10px] text-slate-500">
                    O Score Composto pondera o estado final, a trajetória histórica e penalidades por rupturas de regime.
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left tabular-nums text-[11px]">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                        <th className="py-1.5 font-medium">Indicador</th>
                        <th className="py-1.5 text-right font-medium">Mín</th>
                        <th className="py-1.5 text-right font-medium">p10</th>
                        <th className="py-1.5 text-right font-medium">p50 (Mediana)</th>
                        <th className="py-1.5 text-right font-medium">Média</th>
                        <th className="py-1.5 text-right font-medium">p90</th>
                        <th className="py-1.5 text-right font-medium">Máx</th>
                        <th className="py-1.5 text-right font-medium">DP</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.distributionRows.map((r) => (
                        <tr key={r.label} className="border-b border-slate-100 last:border-0 dark:border-slate-900">
                          <td className="py-1.5 font-medium text-slate-800 dark:text-slate-200">{r.label}</td>
                          <td className="py-1.5 text-right text-slate-500">{r.min}</td>
                          <td className="py-1.5 text-right text-slate-500">{r.p10}</td>
                          <td className="py-1.5 text-right font-semibold text-amber-600 dark:text-amber-400">{r.p50}</td>
                          <td className="py-1.5 text-right font-bold text-slate-900 dark:text-white">{r.mean}</td>
                          <td className="py-1.5 text-right text-slate-500">{r.p90}</td>
                          <td className="py-1.5 text-right text-slate-500">{r.max}</td>
                          <td className="py-1.5 text-right text-slate-500">{r.stdDev}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Temporal Milestones Table (Annual Snapshot Score) */}
              {report.milestones.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950/40">
                  <div className="mb-2">
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Marcos Temporais — Score Anual (Mediana p50)
                    </h4>
                    <p className="mt-0.5 text-[10px] text-slate-500">
                      Exibe o Score Anual instantâneo de cada marco temporal (sem média acumulada de trajetória nem penalidade global).
                    </p>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left tabular-nums text-[11px]">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                          <th className="py-1.5 text-right font-medium">Ano</th>
                          <th className="py-1.5 text-right font-medium">Pop. (p50)</th>
                          <th className="py-1.5 text-right font-medium">PIB/cap (p50)</th>
                          <th className="py-1.5 text-right font-medium">Gini (p50)</th>
                          <th className="py-1.5 text-right font-medium">Felic. (p50)</th>
                          <th className="py-1.5 text-right font-medium">Score Anual (p50)</th>
                          <th className="py-1.5 text-right font-medium">Faixa Anual p10–p90</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.milestones.map((m) => (
                          <tr key={m.year} className="border-b border-slate-100 last:border-0 dark:border-slate-900">
                            <td className="py-1.5 text-right font-semibold text-slate-800 dark:text-slate-200">
                              {m.year}
                            </td>
                            <td className="py-1.5 text-right text-slate-600 dark:text-slate-300">
                              {m.popMedian}
                            </td>
                            <td className="py-1.5 text-right text-slate-600 dark:text-slate-300">
                              {m.gdpMedian}
                            </td>
                            <td className="py-1.5 text-right text-slate-600 dark:text-slate-300">
                              {m.giniMedian}
                            </td>
                            <td className="py-1.5 text-right text-slate-600 dark:text-slate-300">
                              {m.hapMedian}
                            </td>
                            <td className="py-1.5 text-right font-bold text-amber-600 dark:text-amber-400">
                              {m.scoreMedian}
                            </td>
                            <td className="py-1.5 text-right text-slate-500">{m.scoreBand}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}

          {tab === 'gemini' && (
            <GeminiKeyPanel
              idPrefix="mc"
              narrative={narrative}
              onBackToReport={() => setTab('report')}
            />
          )}
        </div>
      </div>
    </div>
  );
};
