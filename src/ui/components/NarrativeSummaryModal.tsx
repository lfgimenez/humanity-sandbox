import {
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  PlugZap,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getChallengePrivatePrepLabels } from '../../engine/challenges';
import type {
  CityState,
  LineageReport,
  PersonStaticMeta,
  PersonYearSnapshot,
  ScenarioConfig,
  SimulationEvent,
  YearMetrics,
} from '../../engine/types';
import { useAccessibleModal } from '../hooks/useAccessibleModal';
import {
  buildSummaryCacheKey,
  type NarrativeController,
} from '../hooks/useNarrative';
import { extractScenarioSummaryFacts } from '../narrative/factExtractor';
import {
  GEMINI_MODEL_OPTIONS,
  type GeminiNarrativeModel,
  testGeminiConnection,
} from '../narrative/geminiNarrator';
import {
  buildScenarioFullReport,
  formatReportAsMarkdown,
  pluralPt,
  type ReportMetricRow,
} from '../narrative/reportBuilder';
import { generateTemplateScenarioSummary } from '../narrative/templateNarrator';
import { formatNum, formatUsd } from '../utils/format';

interface NarrativeSummaryModalProps {
  open: boolean;
  onClose: () => void;
  scenario: ScenarioConfig;
  activeGovernmentNamePt: string;
  activeEconomyNamePt: string;
  metrics: YearMetrics[];
  events: SimulationEvent[];
  civilizationEnded: boolean;
  endCause?: string | null;
  lineageReport: LineageReport | null;
  decreesAppliedCount: number;
  city?: CityState | null;
  currentSnapshots?: PersonYearSnapshot[];
  personsMetaMap?: Map<number, PersonStaticMeta>;
  narrative: NarrativeController;
}

type ModalTab = 'report' | 'gemini';

export const NarrativeSummaryModal: React.FC<NarrativeSummaryModalProps> = ({
  open,
  onClose,
  scenario,
  activeGovernmentNamePt,
  activeEconomyNamePt,
  metrics,
  events,
  civilizationEnded,
  endCause = null,
  lineageReport,
  decreesAppliedCount,
  city,
  currentSnapshots,
  personsMetaMap,
  narrative,
}) => {
  const [modalTab, setModalTab] = useState<ModalTab>('report');
  const [showKey, setShowKey] = useState(false);
  const [copied, setCopied] = useState(false);
  const [testingConnection, setTestingConnection] = useState(false);
  const [connectionResult, setConnectionResult] = useState<{
    ok: boolean;
    detailPt: string;
  } | null>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  useAccessibleModal(open, modalRef, onClose);

  useEffect(() => {
    setConnectionResult(null);
  }, [narrative.apiKey, narrative.model]);

  const handleTestConnection = async () => {
    setTestingConnection(true);
    setConnectionResult(null);
    const res = await testGeminiConnection(narrative.apiKey, narrative.model);
    setConnectionResult(res);
    setTestingConnection(false);
  };

  const facts = useMemo(() => {
    if (!open) return null;
    return extractScenarioSummaryFacts({
      scenario,
      activeGovernmentNamePt,
      activeEconomyNamePt,
      metrics,
      events,
      civilizationEnded,
      endCause,
      lineageReport,
      decreesAppliedCount,
    });
  }, [
    open,
    scenario,
    activeGovernmentNamePt,
    activeEconomyNamePt,
    metrics,
    events,
    civilizationEnded,
    endCause,
    lineageReport,
    decreesAppliedCount,
  ]);

  const fullReport = useMemo(() => {
    if (!open) return null;
    return buildScenarioFullReport({
      scenario,
      activeGovernmentNamePt,
      activeEconomyNamePt,
      metrics,
      events,
      civilizationEnded,
      endCause,
      lineageReport,
      decreesAppliedCount,
      city,
      currentSnapshots,
      personsMetaMap,
    });
  }, [
    open,
    scenario,
    activeGovernmentNamePt,
    activeEconomyNamePt,
    metrics,
    events,
    civilizationEnded,
    endCause,
    lineageReport,
    decreesAppliedCount,
    city,
    currentSnapshots,
    personsMetaMap,
  ]);

  const summaryKey = facts ? buildSummaryCacheKey(narrative.runKey, facts.endYear) : '';
  const cachedResult = summaryKey ? narrative.summaryCache[summaryKey] : undefined;
  const isLoading = Boolean(summaryKey && narrative.loadingSummaryKey === summaryKey);

  const fallbackText = useMemo(() => {
    if (!facts) return '';
    return generateTemplateScenarioSummary(facts);
  }, [facts]);

  const activeResult =
    cachedResult ?? (fallbackText ? { text: fallbackText, source: 'template' as const } : null);

  useEffect(() => {
    if (open) {
      setModalTab('report');
    } else {
      setCopied(false);
    }
  }, [open]);

  if (!open) return null;

  const handleCopyMarkdown = async () => {
    if (!activeResult || !fullReport) return;
    const md = formatReportAsMarkdown(fullReport, activeResult.text);
    try {
      await navigator.clipboard.writeText(md);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  const handleDownloadMarkdown = () => {
    if (!activeResult || !fullReport) return;
    const md = formatReportAsMarkdown(fullReport, activeResult.text);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `relatorio-${scenario.id}-ano-${fullReport.endYear}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 sm:p-5 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="narrative-summary-title"
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl focus:outline-none dark:border-slate-800 dark:bg-slate-900"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-4 w-4 text-sky-500" />
            <div>
              <h2
                id="narrative-summary-title"
                className="text-sm font-bold text-slate-900 dark:text-white"
              >
                Relatório Completo do Cenário & Narrativa
              </h2>
              {fullReport && (
                <p className="text-[11px] text-slate-600 dark:text-slate-400">
                  {fullReport.scenarioNamePt} · {fullReport.environmentNamePt} · Semente{' '}
                  {fullReport.seed} · Ano {fullReport.startYear} → {fullReport.endYear}
                  {fullReport.civilizationEnded && (
                    <span className="ml-2 font-semibold text-rose-700 dark:text-rose-300">
                      · Extinto no Ano {fullReport.endYear}
                      {fullReport.endCause ? ` (${fullReport.endCause})` : ''}
                    </span>
                  )}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div
              role="tablist"
              aria-label="Seções do relatório"
              className="flex items-center rounded-lg border border-slate-300 p-0.5 text-xs dark:border-slate-700"
            >
              <button
                type="button"
                role="tab"
                aria-selected={modalTab === 'report'}
                onClick={() => setModalTab('report')}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                  modalTab === 'report'
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                Relatório Completo
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={modalTab === 'gemini'}
                onClick={() => setModalTab('gemini')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                  modalTab === 'gemini'
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <KeyRound className="h-3 w-3" />
                <span>Configurar Gemini API</span>
                {narrative.hasApiKey && (
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar relatório e narrativa"
              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
          {modalTab === 'report' && fullReport && (
            <>
              {/* Composite Overall Score Card */}
              <div className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-3.5 dark:bg-sky-500/10">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-300">
                      Score Geral do Cenário (0,00 – 10,00)
                    </div>
                    <div className="mt-0.5 flex items-baseline gap-2 tabular-nums">
                      <span className="text-2xl font-extrabold text-slate-900 dark:text-white">
                        {formatNum(fullReport.score.overall, 2)}
                      </span>
                      <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        / 10,00 · {fullReport.score.gradeLabelPt}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-3 tabular-nums text-[11px] text-slate-600 dark:text-slate-300">
                    <span>
                      Ano final: <strong>{formatNum(fullReport.score.finalSnapshotScore, 2)}</strong>
                    </span>
                    <span>
                      Média trajetória:{' '}
                      <strong>{formatNum(fullReport.score.trajectoryAverageScore, 2)}</strong>
                    </span>
                    {fullReport.score.regimePenalty > 0 && (
                      <span className="text-rose-600 dark:text-rose-400">
                        Penalidade rupturas:{' '}
                        <strong>−{formatNum(fullReport.score.regimePenalty, 2)}</strong>
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                  {fullReport.score.pillars.map((p) => (
                    <div
                      key={p.key}
                      title={p.descriptionPt}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 tabular-nums dark:border-slate-800 dark:bg-slate-900"
                    >
                      <div className="truncate text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                        {p.labelPt}
                      </div>
                      <div className="mt-0.5 flex items-baseline justify-between">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          {formatNum(p.score, 2)}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {Math.round(p.weight * 100)}%
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 6 Key KPIs (single-line values, no awkward wraps) */}
              <div className="grid grid-cols-2 gap-2 tabular-nums sm:grid-cols-3 lg:grid-cols-6">
                <HeroKpiCard
                  label="População"
                  value={`${fullReport.popStart} → ${fullReport.popEnd}`}
                  sub={`Pico: ${fullReport.popPeak} (Ano ${fullReport.popPeakYear})`}
                />
                <HeroKpiCard
                  label="PIB / capita"
                  value={formatUsd(
                    metrics[metrics.length - 1]?.gdpPerCapita ?? 0
                  )}
                  sub={`Início: ${formatUsd(metrics[0]?.gdpPerCapita ?? 0)}`}
                />
                <HeroKpiCard
                  label="Gini (Renda)"
                  value={`${formatNum(metrics[0]?.incomeGini ?? 0, 2)} → ${formatNum(
                    metrics[metrics.length - 1]?.incomeGini ?? 0,
                    2
                  )}`}
                  sub={`Patrimônio: ${formatNum(metrics[metrics.length - 1]?.wealthGini ?? 0, 2)}`}
                />
                <HeroKpiCard
                  label="Exp. de Vida"
                  value={`${formatNum(metrics[metrics.length - 1]?.lifeExpectancy ?? 0, 1)} anos`}
                  sub={`TFR: ${formatNum(metrics[metrics.length - 1]?.totalFertilityRate ?? 0, 2)}${
                    metrics[metrics.length - 1]?.meanAgeAtDeath != null
                      ? ` · Morrer (10a): ${formatNum(metrics[metrics.length - 1]!.meanAgeAtDeath!, 1)}a`
                      : ''
                  }`}
                />
                <HeroKpiCard
                  label="Felicidade"
                  value={`${formatNum(metrics[metrics.length - 1]?.avgHappiness ?? 0, 1)} pts`}
                  sub={`Saúde: ${formatNum(metrics[metrics.length - 1]?.avgHealth ?? 0, 1)} pts`}
                />
                <HeroKpiCard
                  label="Legitimidade"
                  value={`${formatNum((metrics[metrics.length - 1]?.legitimacy ?? 0) * 100, 0)}%`}
                  sub={`Ambiente: ${formatNum(metrics[metrics.length - 1]?.environmentHealth ?? 0, 0)}%`}
                />
              </div>

              {/* Narrative Synthesis Card */}
              <section className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/50">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                      Síntese Narrativa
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

                  <span className="tabular-nums text-[11px] text-slate-600 dark:text-slate-400">
                    {fullReport.globalEventsCount}{' '}
                    {pluralPt(fullReport.globalEventsCount, 'evento global', 'eventos globais')} ·{' '}
                    {fullReport.electionsCount}{' '}
                    {pluralPt(fullReport.electionsCount, 'eleição', 'eleições')} ·{' '}
                    {fullReport.regimeChangesCount}{' '}
                    {pluralPt(fullReport.regimeChangesCount, 'mudança de regime', 'mudanças de regime')}
                  </span>
                </div>

                {activeResult && (
                  <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3.5 text-[13px] leading-relaxed text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
                    {splitNarrativeParagraphs(activeResult.text).map((para, idx) => (
                      <p key={idx}>{para}</p>
                    ))}
                  </div>
                )}

                {activeResult?.fallbackReason && (
                  <p className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-800 dark:text-amber-300">
                    {activeResult.fallbackReason}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    disabled={!facts || !narrative.hasApiKey || isLoading}
                    onClick={() => {
                      if (facts) {
                        void narrative.requestSummary(facts, {
                          preferGemini: true,
                          forceRefresh: true,
                        });
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-sky-500 disabled:cursor-not-allowed disabled:border disabled:border-slate-300 disabled:bg-slate-200 disabled:text-slate-600 dark:disabled:border-slate-700 dark:disabled:bg-slate-800 dark:disabled:text-slate-400"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {isLoading ? 'Gerando com Gemini...' : 'Gerar narrativa com Gemini'}
                  </button>

                  {!narrative.hasApiKey && (
                    <button
                      type="button"
                      onClick={() => setModalTab('gemini')}
                      className="text-[11px] font-medium text-sky-600 hover:underline dark:text-sky-400"
                    >
                      Inserir chave Gemini na aba de configuração
                    </button>
                  )}

                  {narrative.hasApiKey && (
                    <button
                      type="button"
                      disabled={!facts || isLoading}
                      onClick={() => {
                        if (facts) {
                          void narrative.requestSummary(facts, {
                            preferGemini: false,
                            forceRefresh: true,
                          });
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Usar templates locais
                    </button>
                  )}

                  <div className="ml-auto flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!activeResult}
                      onClick={() => void handleCopyMarkdown()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      {copied ? (
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copied ? 'Relatório copiado' : 'Copiar (.md)'}
                    </button>

                    <button
                      type="button"
                      disabled={!activeResult}
                      onClick={handleDownloadMarkdown}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Baixar (.md)
                    </button>
                  </div>
                </div>
              </section>

              {/* Detailed Comparative Tables */}
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                <MetricTableCard
                  title="Demografia"
                  startYear={fullReport.startYear}
                  endYear={fullReport.endYear}
                  rows={fullReport.demographyRows}
                  footnote={`Acumulado: ${fullReport.totalBirths} nascimentos, ${fullReport.totalDeaths} óbitos (${fullReport.totalInfantDeaths} infantis).`}
                />
                <MetricTableCard
                  title="Sociedade, Cultura & Política"
                  startYear={fullReport.startYear}
                  endYear={fullReport.endYear}
                  rows={fullReport.societyRows}
                  footnote={`Regime: ${fullReport.governmentEndPt} (${fullReport.governmentAlignmentPt}) · Política: ${fullReport.religiousPolicyPt} · Governante: ${fullReport.finalRulerLabelPt}.`}
                />
              </div>

              <MetricTableCard
                title="Economia & Meio Ambiente"
                startYear={fullReport.startYear}
                endYear={fullReport.endYear}
                rows={fullReport.economyRows}
                footnote={`Sistema econômico: ${fullReport.economyEndPt}.`}
              />

              {/* Breakdown Grid: Religions + Values + Income Brackets */}
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
                {/* Religions */}
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950/40">
                  <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Religiões (Ano {fullReport.startYear} → {fullReport.endYear})
                  </h4>
                  <div className="space-y-2 tabular-nums">
                    {fullReport.religions.map((r) => (
                      <div key={r.religion}>
                        <div className="flex justify-between text-[11px]">
                          <span className="font-medium text-slate-800 dark:text-slate-200">
                            {r.label}
                          </span>
                          <span className="text-slate-600 dark:text-slate-400">
                            {formatNum(r.startPct, 1)}% →{' '}
                            <strong className="text-slate-900 dark:text-white">
                              {formatNum(r.endPct, 1)}%
                            </strong>{' '}
                            ({r.endCount})
                          </span>
                        </div>
                        <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                          <div
                            className="h-full rounded-full bg-sky-500"
                            style={{ width: `${Math.min(100, r.endPct)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 5 Values Axes */}
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950/40">
                  <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    5 Eixos de Valores (−1 a +1)
                  </h4>
                  <div className="space-y-2 tabular-nums">
                    {fullReport.values.map((v) => {
                      const posPct = Math.max(0, Math.min(100, ((v.endVal + 1) / 2) * 100));
                      return (
                        <div key={v.axis}>
                          <div className="flex justify-between gap-2 text-[11px]">
                            <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                              {v.label.split(' (')[0]}
                            </span>
                            <span className="shrink-0 text-slate-600 dark:text-slate-400">
                              {formatNum(v.startVal, 2)} →{' '}
                              <strong className="text-slate-900 dark:text-white">
                                {v.endVal >= 0 ? `+${formatNum(v.endVal, 2)}` : formatNum(v.endVal, 2)}
                              </strong>
                            </span>
                          </div>
                          <div className="relative mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                            <div
                              className="h-full rounded-full bg-indigo-500"
                              style={{ width: `${posPct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Income Brackets */}
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950/40">
                  <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Faixas de Renda (Ano {fullReport.endYear})
                  </h4>
                  <div className="space-y-2 tabular-nums">
                    {fullReport.incomeBracketsEnd.map((b) => (
                      <div key={b.label}>
                        <div className="flex justify-between gap-2 text-[11px]">
                          <span className="font-medium text-slate-800 dark:text-slate-200">
                            {b.label}
                          </span>
                          <span className="shrink-0 whitespace-nowrap font-semibold text-slate-900 dark:text-white">
                            {formatNum(b.pct, 1)}% ({b.count})
                          </span>
                        </div>
                        <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                          <div
                            className="h-full rounded-full bg-emerald-500"
                            style={{ width: `${Math.min(100, b.pct)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Districts + Lineages & Leaders */}
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                {city && (
                  <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950/40">
                    <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Distritos no Ano {fullReport.endYear}
                    </h4>
                    <table className="w-full text-left tabular-nums text-[11px]">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-600 dark:border-slate-800 dark:text-slate-400">
                          <th className="py-1 font-medium">Distrito</th>
                          <th className="py-1 text-right font-medium">Hab.</th>
                          <th className="py-1 text-right font-medium">Casas</th>
                          <th className="py-1 text-right font-medium">Felic.</th>
                        </tr>
                      </thead>
                      <tbody>
                        {fullReport.districts.map((d) => (
                          <tr
                            key={d.id}
                            className="border-b border-slate-100 last:border-0 dark:border-slate-900"
                          >
                            <td className="py-1 font-medium text-slate-800 dark:text-slate-200">
                              {d.label}
                            </td>
                            <td className="py-1 text-right">{d.residents}</td>
                            <td className="py-1 text-right text-slate-600 dark:text-slate-400">
                              {d.households}/{d.capacity}
                            </td>
                            <td className="py-1 text-right font-semibold">
                              {d.avgHappiness !== null ? formatNum(d.avgHappiness, 1) : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950/40">
                  <div className="mb-2 flex items-center justify-between">
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      Top 5 Linhagens & Líderes
                    </h4>
                    {fullReport.survivingLineagesCount !== null && (
                      <span className="tabular-nums text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                        {fullReport.survivingLineagesCount} vivas · {fullReport.extinctLineagesCount ?? 0} extintas
                      </span>
                    )}
                  </div>
                  {fullReport.topLineages.length > 0 ? (
                    <>
                      <ul className="space-y-1 text-[11px] tabular-nums">
                        {fullReport.topLineages.map((l, idx) => (
                          <li
                            key={l.founderName}
                            className="flex items-center justify-between rounded bg-slate-50 px-2 py-1 dark:bg-slate-900"
                          >
                            <span className="font-medium text-slate-800 dark:text-slate-200">
                              {idx + 1}. {l.founderName} ({l.country})
                            </span>
                            <span className="text-slate-600 dark:text-slate-300">
                              <strong>{l.descendants}</strong>{' '}
                              {pluralPt(l.descendants, 'descendente', 'descendentes')} ·{' '}
                              {formatUsd(l.wealth)}
                            </span>
                          </li>
                        ))}
                      </ul>
                      <p className="mt-1.5 text-[10px] text-slate-500">
                        Nota: em população fechada, descendentes e patrimônios por linhagem se sobrepõem e não são aditivos.
                      </p>
                    </>
                  ) : (
                    <p className="text-[11px] text-slate-500">Calculando linhagens...</p>
                  )}

                  {fullReport.opinionLeaders.length > 0 && (
                    <div className="mt-2.5 border-t border-slate-200 pt-2 dark:border-slate-800">
                      <div className="mb-1 text-[10px] font-semibold uppercase text-slate-500">
                        Líderes de opinião atuais
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {fullReport.opinionLeaders.slice(0, 5).map((ol) => (
                          <span
                            key={ol.personId}
                            className="rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] text-amber-800 dark:text-amber-200"
                          >
                            {ol.name} ({ol.dominantIdeologyPt})
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Trajectory Milestones Table */}
              {fullReport.trajectoryCheckpoints.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950/40">
                  <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Marcos Temporais da Trajetória
                  </h4>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left tabular-nums text-[11px]">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-600 dark:border-slate-800 dark:text-slate-400">
                          <th className="py-1 text-right font-medium">Ano</th>
                          <th className="py-1 text-right font-medium">População</th>
                          <th className="py-1 text-right font-medium">PIB/hab</th>
                          <th className="py-1 text-right font-medium">Gini</th>
                          <th className="py-1 text-right font-medium">Felicidade</th>
                          <th className="py-1 text-right font-medium">Saúde Amb.</th>
                          <th className="py-1 text-right font-medium">Score Anual</th>
                        </tr>
                      </thead>
                      <tbody>
                        {fullReport.trajectoryCheckpoints.map((cp) => (
                          <tr
                            key={cp.year}
                            className="border-b border-slate-100 last:border-0 dark:border-slate-900"
                          >
                            <td className="py-1 text-right font-semibold text-slate-800 dark:text-slate-200">
                              {cp.year}
                            </td>
                            <td className="py-1 text-right">{cp.pop}</td>
                            <td className="py-1 text-right">{cp.gdpPerCapita}</td>
                            <td className="py-1 text-right">{cp.gini}</td>
                            <td className="py-1 text-right">{cp.happiness}</td>
                            <td className="py-1 text-right">{cp.envHealth}</td>
                            <td className="py-1 text-right font-bold text-sky-600 dark:text-sky-400">
                              {cp.annualScore}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Society Challenges */}
              {fullReport.challengesSummary.length > 0 && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3.5">
                  <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-300">
                    Desafios da Sociedade ({fullReport.challengesSummary.length})
                  </h4>
                  <div className="space-y-2 text-[11px]">
                    {fullReport.challengesSummary.map((c) => {
                      const totalSt = Object.values(c.stanceCounts).reduce((a, b) => a + b, 0);
                      const pct = (n: number) => (totalSt > 0 ? Math.round((n / totalSt) * 100) : 0);
                      const prepLabels = getChallengePrivatePrepLabels(c.type);
                      const preImpact = c.preImpactProgress ?? c.collectiveProgress;
                      return (
                        <div
                          key={c.id}
                          className="rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-950/60"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-slate-900 dark:text-white">
                              {c.namePt} (Aviso Ano {c.announceYear} · Alvo Ano {c.targetYear})
                            </span>
                            <span className="tabular-nums font-semibold text-sky-600 dark:text-sky-400">
                              Preparo prévio: {formatNum(preImpact, 1)}% · Resposta total:{' '}
                              {formatNum(c.collectiveProgress, 1)}% · {c.privatePreparedCount}{' '}
                              {prepLabels.countLabelPt}
                            </span>
                          </div>
                          <p className="mt-1 text-slate-600 dark:text-slate-400">
                            Estratégia: {c.regimeStrategyPt} · Reação: {pct(c.stanceCounts.mobilize)}% mobilizados,{' '}
                            {pct(c.stanceCounts.hoard)}% {prepLabels.stanceLabelPt.toLowerCase()},{' '}
                            {pct(c.stanceCounts.spiritual)}% fé, {pct(c.stanceCounts.protest)}% protestando
                          </p>
                          {c.outcomeSummaryPt && (
                            <p className="mt-1 font-medium text-slate-800 dark:text-slate-200">
                              Desfecho: {c.outcomeSummaryPt}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Historical Milestones */}
              {fullReport.timelineMilestones.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950/40">
                  <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Marcos Históricos ({fullReport.timelineMilestones.length})
                  </h4>
                  <div className="max-h-40 space-y-1 overflow-y-auto pr-1 text-[11px]">
                    {fullReport.timelineMilestones.map((m, idx) => (
                      <div
                        key={`${m.year}-${m.categoryPt}-${idx}`}
                        className="flex items-start gap-2 border-b border-slate-100 py-1 last:border-0 dark:border-slate-900"
                      >
                        <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-semibold tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          Ano {m.year}
                        </span>
                        <span className="shrink-0 font-semibold text-sky-600 dark:text-sky-400">
                          {m.categoryPt}
                        </span>
                        <span className="text-slate-700 dark:text-slate-300">
                          {m.descriptionPt}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {modalTab === 'gemini' && (
            <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/40">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-amber-500" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    Gemini API Opcional (apenas em memória)
                  </h3>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    narrative.hasApiKey
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                  }`}
                >
                  {narrative.hasApiKey ? 'Chave ativa na sessão' : 'Modo offline (templates)'}
                </span>
              </div>

              <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                Sem chave de API, todos os diários, biografias póstumas e este relatório funcionam instantaneamente com templates locais determinísticos. Se você informar uma chave da Gemini API, ela fica{' '}
                <strong>exclusivamente na memória RAM desta aba</strong> (nunca é gravada em{' '}
                <code className="rounded bg-slate-200 px-1 dark:bg-slate-800">localStorage</code>{' '}
                nem incluída em exportações).
              </p>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="gemini-api-key-input"
                    className="mb-1 block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Chave da Gemini API
                  </label>
                  <div className="flex items-center gap-1">
                    <input
                      id="gemini-api-key-input"
                      type={showKey ? 'text' : 'password'}
                      value={narrative.apiKey}
                      onChange={(e) => narrative.setApiKey(e.target.value)}
                      placeholder="AIza..."
                      autoComplete="off"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey((s) => !s)}
                      aria-label={showKey ? 'Ocultar chave' : 'Mostrar chave'}
                      className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      {showKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    </button>
                    {narrative.hasApiKey && (
                      <button
                        type="button"
                        onClick={() => narrative.setApiKey('')}
                        aria-label="Limpar chave da sessão"
                        className="rounded-lg border border-rose-500/40 bg-white p-1.5 text-rose-600 hover:bg-rose-500/10 dark:bg-slate-900 dark:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="gemini-model-select"
                    className="mb-1 block text-[11px] font-semibold text-slate-700 dark:text-slate-300"
                  >
                    Modelo Gemini
                  </label>
                  <select
                    id="gemini-model-select"
                    value={narrative.model}
                    onChange={(e) => narrative.setModel(e.target.value as GeminiNarrativeModel)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  >
                    {GEMINI_MODEL_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.labelPt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-[11px] text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={narrative.autoGeminiForPinned}
                  onChange={(e) => narrative.setAutoGeminiForPinned(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                />
                <span>
                  Gerar diário automaticamente com Gemini ao inspecionar personagens acompanhados (apenas quando pausado)
                </span>
              </label>

              <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                Dica: utilize uma chave criada no <strong>Google AI Studio</strong> sem restrições de
                HTTP Referrer que bloqueiem{' '}
                <code className="rounded bg-slate-200 px-1 dark:bg-slate-800">localhost</code>.
              </p>

              {connectionResult && (
                <div
                  role="status"
                  className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-[11px] ${
                    connectionResult.ok
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                  }`}
                >
                  {connectionResult.ok ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>{connectionResult.detailPt}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setModalTab('report')}
                  className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500"
                >
                  Voltar ao Relatório
                </button>
                <button
                  type="button"
                  disabled={!narrative.hasApiKey || testingConnection}
                  onClick={() => void handleTestConnection()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  {testingConnection ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <PlugZap className="h-3.5 w-3.5" />
                  )}
                  {testingConnection ? 'Testando...' : 'Testar conexão'}
                </button>
              </div>
            </section>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 px-5 py-2.5 text-[11px] text-slate-600 dark:border-slate-800 dark:text-slate-400">
          <span>
            Cache em memória: {Object.keys(narrative.diaryCache).length}{' '}
            {pluralPt(Object.keys(narrative.diaryCache).length, 'diário', 'diários')} ·{' '}
            {Object.keys(narrative.bioCache).length}{' '}
            {pluralPt(Object.keys(narrative.bioCache).length, 'biografia', 'biografias')}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-slate-100 px-3 py-1.5 font-semibold text-slate-800 transition hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};

function splitNarrativeParagraphs(text: string): string[] {
  const existing = text
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (existing.length > 1) return existing;

  // Split safely at sentence boundaries (avoiding thousands separators like "10.926")
  const tokens = text
    .trim()
    .replace(/(\d)\.(\d)/g, '$1__DOT__$2')
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.replace(/__DOT__/g, '.').trim())
    .filter(Boolean);

  if (tokens.length <= 3) return [text];
  const mid = Math.ceil(tokens.length / 2);
  return [tokens.slice(0, mid).join(' '), tokens.slice(mid).join(' ')];
}

const HeroKpiCard: React.FC<{ label: string; value: string; sub: string }> = ({
  label,
  value,
  sub,
}) => (
  <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/60">
    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
      {label}
    </div>
    <div className="mt-0.5 whitespace-nowrap text-xs font-bold text-slate-900 dark:text-white">
      {value}
    </div>
    <div className="mt-0.5 whitespace-nowrap text-[10px] text-slate-600 dark:text-slate-400">
      {sub}
    </div>
  </div>
);

const MetricTableCard: React.FC<{
  title: string;
  startYear: number;
  endYear: number;
  rows: ReportMetricRow[];
  footnote?: string;
}> = ({ title, startYear, endYear, rows, footnote }) => (
  <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-950/40">
    <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
      {title}
    </h4>
    <table className="w-full text-left tabular-nums text-[11px]">
      <thead>
        <tr className="border-b border-slate-200 text-slate-600 dark:border-slate-800 dark:text-slate-400">
          <th className="py-1 font-medium">Indicador</th>
          <th className="py-1 text-right font-medium">Ano {startYear}</th>
          <th className="py-1 text-right font-medium">Ano {endYear}</th>
          <th className="py-1 text-right font-medium">Δ</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const deltaCls =
            r.deltaTone === 'positive'
              ? 'text-emerald-600 dark:text-emerald-400'
              : r.deltaTone === 'negative'
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-slate-500 dark:text-slate-400';
          return (
            <tr
              key={r.label}
              className="border-b border-slate-100 last:border-0 dark:border-slate-900"
            >
              <td className="py-1 font-medium text-slate-800 dark:text-slate-200">{r.label}</td>
              <td className="py-1 text-right whitespace-nowrap text-slate-600 dark:text-slate-400">
                {r.startValue}
              </td>
              <td className="py-1 text-right whitespace-nowrap font-semibold text-slate-900 dark:text-white">
                {r.endValue}
              </td>
              <td className={`py-1 text-right whitespace-nowrap font-semibold ${deltaCls}`}>
                {r.deltaText}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
    {footnote && (
      <p className="mt-2 text-[10px] text-slate-500 dark:text-slate-400">{footnote}</p>
    )}
  </div>
);
