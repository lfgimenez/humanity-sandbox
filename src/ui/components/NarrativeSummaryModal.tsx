import {
  BookOpen,
  Check,
  Copy,
  Download,
  KeyRound,
  Link2,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { getChallengePrivatePrepLabels } from '../../engine/challenges';
import type {
  CityState,
  DecreeId,
  LineageReport,
  PersonStaticMeta,
  PersonYearSnapshot,
  ScenarioConfig,
  SimulationEvent,
  YearMetrics,
} from '../../engine/types';
import {
  buildSummaryCacheKey,
  type NarrativeController,
} from '../hooks/useNarrative';
import { extractScenarioSummaryFacts } from '../narrative/factExtractor';
import { GeminiKeyPanel } from './scenarios/GeminiKeyPanel';
import {
  buildScenarioFullReport,
  formatReportAsMarkdown,
  pluralPt,
  type ReportMetricRow,
} from '../narrative/reportBuilder';
import { generateTemplateScenarioSummary } from '../narrative/templateNarrator';
import { formatNum, formatUsdText } from '../utils/format';
import { formatDeduction, scoreDecomposition } from '../reading/scoreDecomposition';
import { scoreWaterfall } from '../narrative/reportInsights';
import { ReportSection } from './report/ReportSection';
import { ScoreWaterfall } from './report/ScoreWaterfall';
import { TurningPoints } from './report/TurningPoints';
import { SeedPlacementBlock } from './report/SeedPlacementBlock';
import { VerdictBlock } from './report/VerdictBlock';
import { WinnersLosersBlock } from './report/WinnersLosersBlock';
import { HumanCostBlock } from './report/HumanCostBlock';
import { PoliticsBlock } from './report/PoliticsBlock';
import { DecreeEffectBlock } from './report/DecreeEffectBlock';
import { useDecreeEffect } from '../hooks/useDecreeEffect';
import { manualPatchCount, manualPatchNote } from '../narrative/decreeEffect';
import { RisksBlock } from './report/RisksBlock';
import { SensitivityBlock } from './report/SensitivityBlock';
import { useReportSensitivity } from '../hooks/useReportSensitivity';
import { reportSummaryLines, reportYearlyCsv, reproducibleLink } from '../narrative/reportFormat';
import { triggerFileDownload } from '../utils/scenarioIO';
import { Button } from '../primitives/Button';
import { AgePyramidChart, PillarLinesChart, RegimeBand } from './report/ReportCharts';
import { agePyramid, regimeSpans, winnersAndLosers } from '../narrative/reportPeople';
import { useSeedBand } from '../hooks/useSeedBand';
import { Modal } from '../primitives';
import { TOY_MODEL_NOTE_PT } from '../copy/toyModel';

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
  /** U1: decretos aprovados (ano e id), para medir o efeito de cada um. */
  appliedDecrees?: Array<{ year: number; decreeId: DecreeId }>;
  city?: CityState | null;
  currentSnapshots?: PersonYearSnapshot[];
  personsMetaMap?: Map<number, PersonStaticMeta>;
  /** R5, R10: retrato de um ano qualquer (Ano 0 e ano final). */
  loadSnapshots?: (year: number) => Promise<PersonYearSnapshot[]>;
  narrative: NarrativeController;
}

type ModalTab = 'report' | 'gemini';

const NO_DECREES: Array<{ year: number; decreeId: DecreeId }> = [];
const firstYearOf = (m: YearMetrics[]) => m[0]?.year ?? 0;
const lastYearOf = (m: YearMetrics[]) => m[m.length - 1]?.year ?? 0;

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
  appliedDecrees = NO_DECREES,
  city,
  currentSnapshots,
  personsMetaMap,
  loadSnapshots,
  narrative,
}) => {
  const [modalTab, setModalTab] = useState<ModalTab>('report');
  const [copied, setCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const band = useSeedBand(scenario);
  const sens = useReportSensitivity(scenario);
  const effectYears = Math.max(0, lastYearOf(metrics) - firstYearOf(metrics));
  const decreeEffect = useDecreeEffect(scenario, appliedDecrees, effectYears);
  const [snapPair, setSnapPair] = useState<{
    endYear: number;
    y0: PersonYearSnapshot[];
    yN: PersonYearSnapshot[];
  } | null>(null);
  const [snapLoading, setSnapLoading] = useState(false);
  const lastYear = metrics[metrics.length - 1]?.year ?? 0;
  const firstYear = metrics[0]?.year ?? 0;

  // Retratos do Ano 0 e do ano final, carregados uma vez por abertura do relatório.
  useEffect(() => {
    if (!open || !loadSnapshots || metrics.length < 2) return;
    if (snapPair && snapPair.endYear === lastYear) return;
    let cancelled = false;
    setSnapLoading(true);
    Promise.all([loadSnapshots(firstYear), loadSnapshots(lastYear)])
      .then(([y0, yN]) => {
        if (!cancelled) setSnapPair({ endYear: lastYear, y0, yN });
      })
      .catch(() => {
        if (!cancelled) setSnapPair(null);
      })
      .finally(() => {
        if (!cancelled) setSnapLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // snapPair fica fora das dependências: ele é o resultado desta carga.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, loadSnapshots, firstYear, lastYear, metrics.length, scenario]);

  const winners = useMemo(() => {
    if (!open || !snapPair || !personsMetaMap || metrics.length < 2) return null;
    return winnersAndLosers({
      snap0: snapPair.y0,
      snapN: snapPair.yN,
      meta: personsMetaMap,
      startYear: firstYear,
      endYear: snapPair.endYear,
      priceIndex0: metrics[0]!.priceIndex,
      priceIndexN: metrics[metrics.length - 1]!.priceIndex,
    });
  }, [open, snapPair, personsMetaMap, metrics, firstYear]);

  const pyramid = useMemo(
    () => (open && snapPair && personsMetaMap ? agePyramid(snapPair.y0, snapPair.yN, personsMetaMap) : null),
    [open, snapPair, personsMetaMap]
  );
  const spans = useMemo(() => (open ? regimeSpans(metrics) : []), [open, metrics]);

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

  const scoreParts = useMemo(
    () => (fullReport ? scoreDecomposition(fullReport.score) : null),
    [fullReport]
  );

  const waterfall = useMemo(
    () => (fullReport ? scoreWaterfall(fullReport.score) : null),
    [fullReport]
  );

  const link = useMemo(() => {
    if (!open || !fullReport) return null;
    const base = typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : '';
    return reproducibleLink(scenario, base, fullReport.politics?.decrees ?? []);
  }, [open, fullReport, scenario]);

  const reportExtras = useMemo(
    () => ({
      link,
      band: band.summary ? { summary: band.summary, years: band.years } : null,
      winners,
      sensitivity: sens.effects ? { effects: sens.effects, years: sens.years } : null,
      decreeEffects: decreeEffect.reports,
    }),
    [band.summary, band.years, winners, sens.effects, sens.years, link, decreeEffect.reports]
  );

  const summaryLines = useMemo(
    () => (fullReport ? reportSummaryLines(fullReport, reportExtras) : []),
    [fullReport, reportExtras]
  );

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
    const md = formatReportAsMarkdown(fullReport, activeResult.text, reportExtras);
    try {
      await navigator.clipboard.writeText(md);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  const handleDownloadCsv = () => {
    if (!fullReport) return;
    triggerFileDownload(
      `relatorio-${scenario.id}-ano-${fullReport.endYear}.csv`,
      reportYearlyCsv(metrics, fullReport.yearScores),
      'text/csv;charset=utf-8'
    );
  };

  const handleCopyLink = async () => {
    if (!link?.url) return;
    try {
      await navigator.clipboard.writeText(link.url);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      // Área de transferência indisponível
    }
  };

  const handleDownloadMarkdown = () => {
    if (!activeResult || !fullReport) return;
    const md = formatReportAsMarkdown(fullReport, activeResult.text, reportExtras);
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
    <Modal open={open} onClose={onClose} labelledBy="narrative-summary-title" size="5xl" tall>
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-4 w-4 text-accent" />
            <div>
              <h2
                id="narrative-summary-title"
                className="text-sm font-bold text-ink"
              >
                Relatório da simulação
              </h2>
              {fullReport && (
                <p className="text-[13px] text-muted">
                  {fullReport.scenarioNamePt} · {fullReport.environmentNamePt} · Semente{' '}
                  {fullReport.seed} · Ano {fullReport.startYear} → {fullReport.endYear}
                  {fullReport.civilizationEnded && (
                    <span className="ml-2 font-semibold text-bad">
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
              className="flex items-center rounded-lg border border-border p-0.5 text-[13px]"
            >
              <button
                type="button"
                role="tab"
                aria-selected={modalTab === 'report'}
                onClick={() => setModalTab('report')}
                className={`rounded-md px-2.5 py-1 text-[13px] font-semibold transition ${
                  modalTab === 'report'
                    ? 'bg-accent text-on-accent'
                    : 'text-muted hover:text-ink'
                }`}
              >
                Relatório
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={modalTab === 'gemini'}
                onClick={() => setModalTab('gemini')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] font-semibold transition ${
                  modalTab === 'gemini'
                    ? 'bg-accent text-on-accent'
                    : 'text-muted hover:text-ink'
                }`}
              >
                <KeyRound className="h-3 w-3" />
                <span>Análise com IA</span>
                {narrative.hasApiKey && (
                  <span className="h-1.5 w-1.5 rounded-full bg-good" />
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar relatório"
              className="rounded-lg p-1.5 text-muted transition hover:bg-raised hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-[13px]">
          {modalTab === 'report' && fullReport && (
            <>
              {/* Composite Overall Score Card */}
              <div className="rounded-xl border border-accent/30 bg-accent/5 p-3.5">
                <p className="m-0 mb-2 text-[12px] text-muted">{TOY_MODEL_NOTE_PT}</p>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-accent">
                      Nota do cenário (0,00 – 10,00)
                    </div>
                    <div className="mt-0.5 flex items-baseline gap-2 tabular-nums">
                      <span className="text-2xl font-extrabold text-ink">
                        {formatNum(fullReport.score.overall, 2)}
                      </span>
                      <span className="text-[13px] font-semibold text-muted">
                        / 10,00 · {fullReport.score.gradeLabelPt}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-3 tabular-nums text-[13px] text-muted">
                    <span>
                      Pilares: <strong>{formatNum(scoreParts!.pillars, 2)}</strong>
                    </span>
                    <span className={scoreParts!.deductions > 0 ? 'text-bad' : undefined}>
                      Descontos: <strong>{formatDeduction(scoreParts!.deductions)}</strong>
                    </span>
                    <span>
                      Nota: <strong>{formatNum(scoreParts!.overall, 2)}</strong>
                    </span>
                  </div>
                </div>

              </div>

              <section aria-labelledby="relatorio-sumario" className="rounded-xl border border-border bg-surface p-3.5">
                <h3 id="relatorio-sumario" className="m-0 text-[11px] font-bold uppercase tracking-wider text-muted">
                  Sumário
                </h3>
                <ul className="m-0 mt-1.5 flex list-disc flex-col gap-0.5 pl-4 text-ink">
                  {summaryLines.map((l) => (
                    <li key={l}>{l}</li>
                  ))}
                </ul>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <Button variant="secondary" onClick={handleDownloadCsv}>
                    <Download className="h-3.5 w-3.5" />
                    Dados anuais (.csv)
                  </Button>
                  <Button variant="secondary" disabled={!link?.url} onClick={() => void handleCopyLink()}>
                    {linkCopied ? <Check className="h-3.5 w-3.5 text-good" /> : <Link2 className="h-3.5 w-3.5" />}
                    {linkCopied ? 'Link copiado' : 'Copiar link que reproduz'}
                  </Button>
                  {link && <span className="text-muted">{link.notePt}</span>}
                </div>
              </section>

              {fullReport.verdict && <VerdictBlock verdict={fullReport.verdict} band={band} />}

              <ReportSection id="relatorio-semente" title="Onde esta semente cai">
                <SeedPlacementBlock
                  band={band}
                  overall={fullReport.score.overall}
                  runYears={fullReport.endYear - fullReport.startYear}
                  decreesCount={fullReport.decreesCount}
                />
              </ReportSection>

              <ReportSection id="relatorio-cascata" title="Cascata da nota">
                <ScoreWaterfall steps={waterfall!} score={fullReport.score} />
              </ReportSection>

              <ReportSection id="relatorio-virada" title="Pontos de virada">
                <TurningPoints data={fullReport.turningPoints} />
              </ReportSection>

              <ReportSection id="relatorio-graficos" title="Gráficos">
                <div className="flex flex-col gap-4">
                  <div>
                    <h4 className="m-0 mb-1 text-[12px] font-semibold text-ink">Pilares ano a ano (0 a 10)</h4>
                    <PillarLinesChart series={fullReport.yearScores} />
                  </div>
                  <div>
                    <h4 className="m-0 mb-1 text-[12px] font-semibold text-ink">Regimes e eventos</h4>
                    <RegimeBand
                      spans={spans}
                      events={events}
                      startYear={fullReport.startYear}
                      endYear={fullReport.endYear}
                    />
                  </div>
                  <div>
                    <h4 className="m-0 mb-1 text-[12px] font-semibold text-ink">Pirâmide etária</h4>
                    {pyramid ? (
                      <AgePyramidChart rows={pyramid} startYear={fullReport.startYear} endYear={fullReport.endYear} />
                    ) : (
                      <p className="m-0 text-muted">
                        {snapLoading ? 'Carregando os retratos...' : 'Retratos do Ano 0 e do ano final indisponíveis.'}
                      </p>
                    )}
                  </div>
                </div>
              </ReportSection>

              {/* 6 Key KPIs (single-line values, no awkward wraps) */}
              <div className="grid grid-cols-2 gap-2 tabular-nums sm:grid-cols-3 lg:grid-cols-6">
                <HeroKpiCard
                  label="População"
                  value={`${fullReport.popStart} → ${fullReport.popEnd}`}
                  sub={`Pico: ${fullReport.popPeak} (Ano ${fullReport.popPeakYear})`}
                />
                <HeroKpiCard
                  label="PIB / capita"
                  value={formatUsdText(metrics[metrics.length - 1]?.gdpPerCapita ?? 0)}
                  sub={`Início: ${formatUsdText(metrics[0]?.gdpPerCapita ?? 0)}`}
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
              <section className="space-y-2.5 rounded-xl border border-border bg-raised p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-ink">
                      Síntese Narrativa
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

                  <span className="tabular-nums text-[13px] text-muted">
                    {fullReport.globalEventsCount}{' '}
                    {pluralPt(fullReport.globalEventsCount, 'evento global', 'eventos globais')} ·{' '}
                    {fullReport.electionsCount}{' '}
                    {pluralPt(fullReport.electionsCount, 'eleição', 'eleições')} ·{' '}
                    {fullReport.regimeChangesCount}{' '}
                    {pluralPt(fullReport.regimeChangesCount, 'mudança de regime', 'mudanças de regime')}
                  </span>
                </div>

                {activeResult && (
                  <div className="space-y-2 rounded-lg border border-border bg-surface p-3.5 text-[13px] leading-relaxed text-ink">
                    {splitNarrativeParagraphs(activeResult.text).map((para, idx) => (
                      <p key={idx}>{para}</p>
                    ))}
                  </div>
                )}

                {activeResult?.fallbackReason && (
                  <p className="rounded-md border border-warn/30 bg-warn/10 px-2.5 py-1.5 text-[13px] text-warn">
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
                    className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-[13px] font-semibold text-on-accent transition hover:bg-accent disabled:cursor-not-allowed disabled:border disabled:border-border disabled:bg-border disabled:text-muted"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {isLoading ? 'Gerando com Gemini...' : 'Gerar narrativa com Gemini'}
                  </button>

                  {!narrative.hasApiKey && (
                    <button
                      type="button"
                      onClick={() => setModalTab('gemini')}
                      className="text-[13px] font-medium text-accent hover:underline"
                    >
                      Configurar a chave do Gemini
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
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-[13px] font-medium text-ink transition hover:bg-raised disabled:opacity-50"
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
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-[13px] font-medium text-ink transition hover:bg-raised disabled:opacity-50"
                    >
                      {copied ? (
                        <Check className="h-3.5 w-3.5 text-good" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copied ? 'Relatório copiado' : 'Copiar (.md)'}
                    </button>

                    <button
                      type="button"
                      disabled={!activeResult}
                      onClick={handleDownloadMarkdown}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-[13px] font-medium text-ink transition hover:bg-raised disabled:opacity-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Baixar (.md)
                    </button>
                  </div>
                </div>
              </section>

              <ReportSection id="relatorio-indicadores" title={`Indicadores do Ano ${fullReport.startYear} ao Ano ${fullReport.endYear}`}>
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
                  footnote={`Regime: ${fullReport.governmentEndPt}${fullReport.governingPlatformPt ? ` · Governo: ${fullReport.governingPlatformPt}` : ''} · Política religiosa: ${fullReport.religiousPolicyPt} · Governante: ${fullReport.finalRulerLabelPt}.`}
                />
              </div>

              <MetricTableCard
                title="Economia & Meio Ambiente"
                startYear={fullReport.startYear}
                endYear={fullReport.endYear}
                rows={fullReport.economyRows}
                footnote={`Sistema econômico: ${fullReport.economyEndPt}.`}
              />
              </ReportSection>

              <ReportSection id="relatorio-ganhos" title="Quem ganhou e quem perdeu">
                <WinnersLosersBlock data={winners} loading={snapLoading} />
              </ReportSection>

              {fullReport.humanCost && (
                <ReportSection id="relatorio-custo" title="Custo humano">
                  <HumanCostBlock data={fullReport.humanCost} />
                </ReportSection>
              )}

              {fullReport.politics && (
                <ReportSection id="relatorio-politica" title="Política com medida">
                  <PoliticsBlock
                    data={fullReport.politics}
                    effectSlot={
                      appliedDecrees.length > 0 ? (
                        <DecreeEffectBlock
                          controller={decreeEffect}
                          years={effectYears}
                          seed={scenario.seed}
                          note={manualPatchNote(manualPatchCount(events))}
                        />
                      ) : undefined
                    }
                  />
                </ReportSection>
              )}

              {fullReport.risks && (
                <ReportSection id="relatorio-riscos" title="Riscos à frente">
                  <RisksBlock data={fullReport.risks} />
                </ReportSection>
              )}

              <ReportSection id="relatorio-sensibilidade" title="O que mudaria esta história">
                <SensitivityBlock sens={sens} />
              </ReportSection>

              <ReportSection id="relatorio-sociedade" title="Religiões, valores e faixas de renda">
              {/* Breakdown Grid: Religions + Values + Income Brackets */}
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
                {/* Religions */}
                <div className="rounded-xl border border-border bg-surface p-3.5">
                  <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted">
                    Religiões (Ano {fullReport.startYear} → {fullReport.endYear})
                  </h4>
                  <div className="space-y-2 tabular-nums">
                    {fullReport.religions.map((r) => (
                      <div key={r.religion}>
                        <div className="flex justify-between text-[13px]">
                          <span className="font-medium text-ink">
                            {r.label}
                          </span>
                          <span className="text-muted">
                            {formatNum(r.startPct, 1)}% →{' '}
                            <strong className="text-ink">
                              {formatNum(r.endPct, 1)}%
                            </strong>{' '}
                            ({r.endCount})
                          </span>
                        </div>
                        <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-border">
                          <div
                            className="h-full rounded-full bg-accent"
                            style={{ width: `${Math.min(100, r.endPct)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 5 Values Axes */}
                <div className="rounded-xl border border-border bg-surface p-3.5">
                  <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted">
                    5 Eixos de Valores (−1 a +1)
                  </h4>
                  <div className="space-y-2 tabular-nums">
                    {fullReport.values.map((v) => {
                      const posPct = Math.max(0, Math.min(100, ((v.endVal + 1) / 2) * 100));
                      return (
                        <div key={v.axis}>
                          <div className="flex justify-between gap-2 text-[13px]">
                            <span className="truncate font-medium text-ink">
                              {v.label.split(' (')[0]}
                            </span>
                            <span className="shrink-0 text-muted">
                              {formatNum(v.startVal, 2)} →{' '}
                              <strong className="text-ink">
                                {v.endVal >= 0 ? `+${formatNum(v.endVal, 2)}` : formatNum(v.endVal, 2)}
                              </strong>
                            </span>
                          </div>
                          <div className="relative mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-border">
                            <div
                              className="h-full rounded-full bg-accent"
                              style={{ width: `${posPct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Income Brackets */}
                <div className="rounded-xl border border-border bg-surface p-3.5">
                  <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted">
                    Faixas de Renda (Ano {fullReport.endYear})
                  </h4>
                  <div className="space-y-2 tabular-nums">
                    {fullReport.incomeBracketsEnd.map((b) => (
                      <div key={b.label}>
                        <div className="flex justify-between gap-2 text-[13px]">
                          <span className="font-medium text-ink">
                            {b.label}
                          </span>
                          <span className="shrink-0 whitespace-nowrap font-semibold text-ink">
                            {formatNum(b.pct, 1)}% ({b.count})
                          </span>
                        </div>
                        <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-border">
                          <div
                            className="h-full rounded-full bg-good"
                            style={{ width: `${Math.min(100, b.pct)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              </ReportSection>

              <ReportSection id="relatorio-linhagens" title="Distritos, linhagens e líderes">
              {/* Districts + Lineages & Leaders */}
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                {city && (
                  <div className="rounded-xl border border-border bg-surface p-3.5">
                    <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted">
                      Distritos no Ano {fullReport.endYear}
                    </h4>
                    <table className="w-full text-left tabular-nums text-[13px]">
                      <thead>
                        <tr className="border-b border-border text-muted">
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
                            className="border-b border-border last:border-0"
                          >
                            <td className="py-1 font-medium text-ink">
                              {d.label}
                            </td>
                            <td className="py-1 text-right">{d.residents}</td>
                            <td className="py-1 text-right text-muted">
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

                <div className="rounded-xl border border-border bg-surface p-3.5">
                  <div className="mb-2 flex items-center justify-between">
                    <h4 className="text-[11px] font-bold uppercase tracking-wider text-muted">
                      Linhagens e líderes
                    </h4>
                    {fullReport.survivingLineagesCount !== null && (
                      <span className="tabular-nums text-[13px] font-semibold text-accent">
                        {fullReport.survivingLineagesCount} vivas · {fullReport.extinctLineagesCount ?? 0} extintas
                      </span>
                    )}
                  </div>
                  {fullReport.topLineages.length > 0 ? (
                    <>
                      <ul className="space-y-1 text-[13px] tabular-nums">
                        {fullReport.topLineages.map((l, idx) => (
                          <li
                            key={l.founderName}
                            className="flex items-center justify-between rounded bg-raised px-2 py-1"
                          >
                            <span className="font-medium text-ink">
                              {idx + 1}. {l.founderName} ({l.country})
                            </span>
                            <span className="text-muted">
                              <strong>{l.descendants}</strong>{' '}
                              {pluralPt(l.descendants, 'descendente', 'descendentes')} ·{' '}
                              {formatUsdText(l.wealth)}
                            </span>
                          </li>
                        ))}
                      </ul>
                      <p className="mt-1.5 text-[13px] text-muted">
                        Nota: em população fechada, descendentes e patrimônios por linhagem se sobrepõem e não são aditivos.
                      </p>
                    </>
                  ) : (
                    <p className="text-[13px] text-muted">Calculando linhagens...</p>
                  )}

                  {fullReport.opinionLeaders.length > 0 && (
                    <div className="mt-2.5 border-t border-border pt-2">
                      <div className="mb-1 text-[11px] font-semibold uppercase text-muted">
                        Líderes de opinião atuais
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {fullReport.opinionLeaders.slice(0, 5).map((ol) => (
                          <span
                            key={ol.personId}
                            className="rounded border border-warn/30 bg-warn/10 px-1.5 py-0.5 text-[13px] text-warn"
                          >
                            {ol.name} ({ol.dominantIdeologyPt})
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
              </ReportSection>

              <ReportSection id="relatorio-marcos" title="Marcos da trajetória" defaultOpen={false}>
              {/* Trajectory Milestones Table */}
              {fullReport.trajectoryCheckpoints.length > 0 && (
                <div className="rounded-xl border border-border bg-surface p-3.5">
                  <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted">
                    Marcos Temporais da Trajetória
                  </h4>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left tabular-nums text-[13px]">
                      <thead>
                        <tr className="border-b border-border text-muted">
                          <th className="py-1 text-right font-medium">Ano</th>
                          <th className="py-1 text-right font-medium">População</th>
                          <th className="py-1 text-right font-medium">PIB/hab</th>
                          <th className="py-1 text-right font-medium">Gini</th>
                          <th className="py-1 text-right font-medium">Felicidade</th>
                          <th className="py-1 text-right font-medium">Saúde Amb.</th>
                          <th className="py-1 text-right font-medium">Nota do ano</th>
                        </tr>
                      </thead>
                      <tbody>
                        {fullReport.trajectoryCheckpoints.map((cp) => (
                          <tr
                            key={cp.year}
                            className="border-b border-border last:border-0"
                          >
                            <td className="py-1 text-right font-semibold text-ink">
                              {cp.year}
                            </td>
                            <td className="py-1 text-right">{cp.pop}</td>
                            <td className="py-1 text-right">{cp.gdpPerCapita}</td>
                            <td className="py-1 text-right">{cp.gini}</td>
                            <td className="py-1 text-right">{cp.happiness}</td>
                            <td className="py-1 text-right">{cp.envHealth}</td>
                            <td className="py-1 text-right font-bold text-accent">
                              {cp.annualScore}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
              </ReportSection>

              {/* Society Challenges */}
              {fullReport.challengesSummary.length > 0 && (
                <div className="rounded-xl border border-warn/30 bg-warn/5 p-3.5">
                  <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-warn">
                    Desafios da Sociedade ({fullReport.challengesSummary.length})
                  </h4>
                  <div className="space-y-2 text-[13px]">
                    {fullReport.challengesSummary.map((c) => {
                      const totalSt = Object.values(c.stanceCounts).reduce((a, b) => a + b, 0);
                      const pct = (n: number) => (totalSt > 0 ? Math.round((n / totalSt) * 100) : 0);
                      const prepLabels = getChallengePrivatePrepLabels(c.type);
                      const preImpact = c.preImpactProgress ?? c.collectiveProgress;
                      return (
                        <div
                          key={c.id}
                          className="rounded-lg border border-border bg-surface p-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-ink">
                              {c.namePt} (Aviso Ano {c.announceYear} · Alvo Ano {c.targetYear})
                            </span>
                            <span className="tabular-nums font-semibold text-accent">
                              Preparo prévio: {formatNum(preImpact, 1)}% · Resposta total:{' '}
                              {formatNum(c.collectiveProgress, 1)}% · {c.privatePreparedCount}{' '}
                              {prepLabels.countLabelPt}
                            </span>
                          </div>
                          <p className="mt-1 text-muted">
                            Estratégia: {c.regimeStrategyPt} · Reação: {pct(c.stanceCounts.mobilize)}% mobilizados,{' '}
                            {pct(c.stanceCounts.hoard)}% {prepLabels.stanceLabelPt.toLowerCase()},{' '}
                            {pct(c.stanceCounts.spiritual)}% fé, {pct(c.stanceCounts.protest)}% protestando
                          </p>
                          {c.outcomeSummaryPt && (
                            <p className="mt-1 font-medium text-ink">
                              Desfecho: {c.outcomeSummaryPt}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <ReportSection id="relatorio-historia" title="Marcos históricos" defaultOpen={false}>
              {/* Historical Milestones */}
              {fullReport.timelineMilestones.length > 0 && (
                <div className="rounded-xl border border-border bg-surface p-3.5">
                  <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted">
                    Marcos Históricos ({fullReport.timelineMilestones.length})
                  </h4>
                  <div className="max-h-40 space-y-1 overflow-y-auto pr-1 text-[13px]">
                    {fullReport.timelineMilestones.map((m, idx) => (
                      <div
                        key={`${m.year}-${m.categoryPt}-${idx}`}
                        className="flex items-start gap-2 border-b border-border py-1 last:border-0"
                      >
                        <span className="shrink-0 rounded bg-raised px-1.5 py-0.5 font-semibold tabular-nums text-ink">
                          Ano {m.year}
                        </span>
                        <span className="shrink-0 font-semibold text-accent">
                          {m.categoryPt}
                        </span>
                        <span className="text-ink">
                          {m.descriptionPt}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              </ReportSection>
            </>
          )}

          {modalTab === 'gemini' && (
            <GeminiKeyPanel
              idPrefix="narrative"
              narrative={narrative}
              onBackToReport={() => setModalTab('report')}
              showAutoDiary
            />
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end border-t border-border px-5 py-2.5 text-[13px] text-muted">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-border bg-raised px-3 py-1.5 font-semibold text-ink transition hover:bg-border"
          >
            Fechar
          </button>
        </div>
      </Modal>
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
  <div className="rounded-lg border border-border bg-raised px-3 py-2">
    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">
      {label}
    </div>
    <div className="mt-0.5 whitespace-nowrap text-[13px] font-bold text-ink">
      {value}
    </div>
    <div className="mt-0.5 whitespace-nowrap text-[13px] text-muted">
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
  <div className="rounded-xl border border-border bg-surface p-3.5">
    <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted">
      {title}
    </h4>
    <table className="w-full text-left tabular-nums text-[13px]">
      <thead>
        <tr className="border-b border-border text-muted">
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
              ? 'text-good'
              : r.deltaTone === 'negative'
                ? 'text-bad'
                : 'text-muted';
          return (
            <tr
              key={r.label}
              className="border-b border-border last:border-0"
            >
              <td className="py-1 font-medium text-ink">{r.label}</td>
              <td className="py-1 text-right whitespace-nowrap text-muted">
                {r.startValue}
              </td>
              <td className="py-1 text-right whitespace-nowrap font-semibold text-ink">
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
      <p className="mt-2 text-[13px] text-muted">{footnote}</p>
    )}
  </div>
);
