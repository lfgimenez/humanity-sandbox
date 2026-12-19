import { Check, Copy, Dices, Download, KeyRound, RefreshCw, Sparkles, X } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import type { NarrativeController } from '../../hooks/useNarrative';
import {
  type MonteCarloFullReport,
  formatMonteCarloReportAsMarkdown,
  generateTemplateMonteCarloSummary,
} from '../../narrative/advancedReports';
import { formatNum } from '../../utils/format';
import { triggerFileDownload } from '../../utils/scenarioIO';
import { GeminiKeyPanel } from './GeminiKeyPanel';
import { Modal } from '../../primitives';
import { TOY_MODEL_NOTE_PT } from '../../copy/toyModel';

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
    <Modal open={open} onClose={onClose} labelledBy="mc-report-title" size="5xl" tall>
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3">
          <div className="flex items-center gap-2.5">
            <Dices className="h-4 w-4 text-accent" />
            <div>
              <h2
                id="mc-report-title"
                className="text-sm font-bold text-ink"
              >
                Relatório Estatístico Monte Carlo & Análise IA
              </h2>
              <p className="text-[13px] text-muted">
                {report.scenarioNamePt} · {report.environmentNamePt} · {report.runs} sementes ×{' '}
                {report.years} anos
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div
              role="tablist"
              aria-label="Seções do relatório Monte Carlo"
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
                Relatório Estatístico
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
              aria-label="Fechar relatório Monte Carlo"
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
              {/* Nota do cenário probabilística Banner */}
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-raised p-4 md:grid-cols-4">
                <div className="rounded-lg border border-accent/30 bg-accent/10 p-3 md:col-span-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-accent">
                    Nota do cenário (0–10)
                  </div>
                  <div className="mt-1 flex items-baseline gap-2 tabular-nums">
                    <span className="text-3xl font-extrabold text-ink">
                      {formatNum(report.overallScore.mean, 2)}
                    </span>
                    <span className="text-[13px] text-muted">/ 10,00 · {report.gradeLabelPt}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-3 tabular-nums text-[13px] text-muted">
                    <span>Mediana (p50): <strong>{formatNum(report.overallScore.p50, 2)}</strong></span>
                    <span>Faixa p10–p90: <strong>{formatNum(report.overallScore.p10, 2)}–{formatNum(report.overallScore.p90, 2)}</strong></span>
                    <span>DP: <strong>{formatNum(report.overallScore.stdDev, 2)}</strong></span>
                  </div>
                </div>

                <div className="rounded-lg border border-border bg-surface p-3 tabular-nums">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                    Sobrevivência & Regime
                  </div>
                  <div className="mt-1 text-lg font-bold text-good">
                    {formatNum(report.survivalPct, 1)}% vivos
                  </div>
                  <div className="text-[13px] text-muted">
                    Sem ruptura: <strong>{formatNum(report.regimeStabilityPct, 1)}%</strong>
                  </div>
                </div>

                <div className="rounded-lg border border-border bg-surface p-3 tabular-nums">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                    Dinâmica Institucional (média)
                  </div>
                  <div className="mt-1 text-sm font-bold text-ink">
                    {formatNum(report.avgRegimeChanges, 2)} rupturas/run
                  </div>
                  <div className="text-[13px] text-muted">
                    {formatNum(report.avgElections, 1)} eleições · {formatNum(report.avgGlobalEvents, 1)} eventos
                  </div>
                </div>
              </div>

              {/* Statistical AI / Template Narrative */}
              <section className="space-y-2.5 rounded-xl border border-border bg-raised p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-ink">
                      Síntese Estatística (Templates / IA)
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
                      void narrative.requestMonteCarloSummary(cacheKey, report, {
                        preferGemini: true,
                        forceRefresh: true,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-[13px] font-semibold text-on-accent hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {isLoading ? 'Interpretando com Gemini...' : 'Gerar análise com Gemini'}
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
                        void narrative.requestMonteCarloSummary(cacheKey, report, {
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

              {/* 6 Pillars Probabilistic Breakdown */}
              <div className="rounded-xl border border-border bg-surface p-3.5">
                <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted">
                  Nota do cenário por pilares (Média e Intervalo p10–p90)
                </h4>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {report.pillars.map((p) => (
                    <div
                      key={p.key}
                      className="rounded-lg border border-border p-2.5 tabular-nums"
                    >
                      <div className="flex items-center justify-between text-[13px]">
                        <span className="font-semibold text-ink">
                          {p.labelPt} ({p.weightPct}%)
                        </span>
                        <span className="font-bold text-accent">
                          {formatNum(p.mean, 2)}
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-border">
                        <div className="h-full rounded-full bg-accent" style={{ width: `${p.mean * 10}%` }} />
                      </div>
                      <div className="mt-1 text-[13px] text-muted">
                        p10–p90: {formatNum(p.p10, 2)} – {formatNum(p.p90, 2)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Final Regimes Distribution */}
              {report.finalRegimes.length > 0 && (
                <div className="rounded-xl border border-border bg-surface p-3.5">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-muted">
                      Distribuição de Regimes Finais (Ano {report.years})
                    </h4>
                    <span className="text-[13px] text-muted">
                      Estabilidade sem ruptura: {formatNum(report.regimeStabilityPct, 1)}%
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2 tabular-nums">
                    {report.finalRegimes.map((reg) => (
                      <div
                        key={reg.governmentId}
                        className="flex items-center gap-2 rounded-lg border border-border bg-raised px-2.5 py-1.5 text-[13px]"
                      >
                        <span className="font-semibold text-ink">
                          {reg.namePt}
                        </span>
                        <span className="rounded bg-accent/15 px-1.5 py-0.5 font-bold text-accent">
                          {reg.count}/{report.runs} ({formatNum(reg.sharePct, 1)}%)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Full Final-Year Distribution Table */}
              <div className="rounded-xl border border-border bg-surface p-3.5">
                <div className="mb-2">
                  <h4 className="text-[11px] font-bold uppercase tracking-wider text-muted">
                    Distribuição Completa no Ano {report.years} ({report.runs} sementes)
                  </h4>
                  <p className="mt-0.5 text-[13px] text-muted">
                    A Nota do cenário pondera o estado final, a trajetória histórica e penalidades por rupturas de regime.
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left tabular-nums text-[13px]">
                    <thead>
                      <tr className="border-b border-border text-muted">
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
                        <tr key={r.label} className="border-b border-border last:border-0">
                          <td className="py-1.5 font-medium text-ink">{r.label}</td>
                          <td className="py-1.5 text-right text-muted">{r.min}</td>
                          <td className="py-1.5 text-right text-muted">{r.p10}</td>
                          <td className="py-1.5 text-right font-semibold text-warn">{r.p50}</td>
                          <td className="py-1.5 text-right font-bold text-ink">{r.mean}</td>
                          <td className="py-1.5 text-right text-muted">{r.p90}</td>
                          <td className="py-1.5 text-right text-muted">{r.max}</td>
                          <td className="py-1.5 text-right text-muted">{r.stdDev}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Temporal Milestones Table (Annual Snapshot Score) */}
              {report.milestones.length > 0 && (
                <div className="rounded-xl border border-border bg-surface p-3.5">
                  <div className="mb-2">
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-muted">
                      Marcos Temporais — Nota do ano (Mediana p50)
                    </h4>
                    <p className="mt-0.5 text-[13px] text-muted">
                      Exibe a Nota do ano de cada marco temporal (sem média acumulada de trajetória nem penalidade global).
                    </p>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left tabular-nums text-[13px]">
                      <thead>
                        <tr className="border-b border-border text-muted">
                          <th className="py-1.5 text-right font-medium">Ano</th>
                          <th className="py-1.5 text-right font-medium">Pop. (p50)</th>
                          <th className="py-1.5 text-right font-medium">PIB/cap (p50)</th>
                          <th className="py-1.5 text-right font-medium">Gini (p50)</th>
                          <th className="py-1.5 text-right font-medium">Felic. (p50)</th>
                          <th className="py-1.5 text-right font-medium">Nota do ano (p50)</th>
                          <th className="py-1.5 text-right font-medium">Faixa Anual p10–p90</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.milestones.map((m) => (
                          <tr key={m.year} className="border-b border-border last:border-0">
                            <td className="py-1.5 text-right font-semibold text-ink">
                              {m.year}
                            </td>
                            <td className="py-1.5 text-right text-muted">
                              {m.popMedian}
                            </td>
                            <td className="py-1.5 text-right text-muted">
                              {m.gdpMedian}
                            </td>
                            <td className="py-1.5 text-right text-muted">
                              {m.giniMedian}
                            </td>
                            <td className="py-1.5 text-right text-muted">
                              {m.hapMedian}
                            </td>
                            <td className="py-1.5 text-right font-bold text-warn">
                              {m.scoreMedian}
                            </td>
                            <td className="py-1.5 text-right text-muted">{m.scoreBand}</td>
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
      </Modal>
  );
};
