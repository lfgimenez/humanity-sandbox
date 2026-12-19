import { AlertTriangle, Dices, FileText, Loader2, Play, X } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  MonteCarloBandPoint,
  MonteCarloProgress,
  MonteCarloResult,
  ScenarioConfig,
} from '../../../engine/types';
import { SCENARIO_PRESETS } from '../../../scenarios/presets';
import { ScenarioPresetOptions } from '../../primitives/ScenarioSelect';
import type { NarrativeController } from '../../hooks/useNarrative';
import { buildMonteCarloReport } from '../../narrative/advancedReports';
import { formatNum, formatUsd, roundTo } from '../../utils/format';
import { MonteCarloReportModal } from './MonteCarloReportModal';
import { CHART } from '../../theme/chartColors';

export interface SeedRunRequest {
  id: number;
  scenario: ScenarioConfig;
  runs: number;
}

interface MonteCarloViewProps {
  currentScenario: ScenarioConfig;
  /** Pedido vindo do Novo experimento: roda as sementes assim que a tela abre. */
  runRequest?: SeedRunRequest | null;
  narrative: NarrativeController;
  onRunMonteCarlo: (
    scenario: ScenarioConfig,
    runs: number,
    years: number,
    options?: {
      signal?: AbortSignal;
      onProgress?: (progress: MonteCarloProgress) => void;
    }
  ) => Promise<MonteCarloResult>;
}

function formatDuration(ms: number): string {
  const safeMs = Math.max(0, ms);
  const totalSec = safeMs / 1000;
  if (totalSec < 60) {
    return `${formatNum(totalSec, 1)}s`;
  }
  const mins = Math.floor(totalSec / 60);
  const secs = Math.round(totalSec % 60);
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export const MonteCarloView: React.FC<MonteCarloViewProps> = ({
  currentScenario,
  runRequest = null,
  narrative,
  onRunMonteCarlo,
}) => {
  const [selectedId, setSelectedId] = useState<string>('__current__');
  const [runs, setRuns] = useState(20);
  const [years, setYears] = useState(() => currentScenario.durationYears || 100);
  const [yearsDraft, setYearsDraft] = useState(() => String(currentScenario.durationYears || 100));
  const [baseSeed, setBaseSeed] = useState(currentScenario.seed);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState<MonteCarloProgress | null>(null);
  const [liveElapsedMs, setLiveElapsedMs] = useState(0);
  const [cancelledMessage, setCancelledMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<MonteCarloResult | null>(null);
  const [lastRunScenario, setLastRunScenario] = useState<ScenarioConfig>(currentScenario);
  const [reportOpen, setReportOpen] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const runStartRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!loading) return;
    const timer = window.setInterval(() => {
      if (runStartRef.current > 0) {
        setLiveElapsedMs(performance.now() - runStartRef.current);
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [loading]);

  const handledRequestRef = useRef(0);
  useEffect(() => {
    if (!runRequest || runRequest.id === handledRequestRef.current) return;
    handledRequestRef.current = runRequest.id;
    setSelectedId('__current__');
    setRuns(runRequest.runs);
    setBaseSeed(runRequest.scenario.seed);
    setYears(runRequest.scenario.durationYears);
    setYearsDraft(String(runRequest.scenario.durationYears));
    void handleRun({ scenario: runRequest.scenario, runs: runRequest.runs });
  }, [runRequest]);

  const handleCancel = () => {
    abortControllerRef.current?.abort();
  };

  const handleRun = async (override?: { scenario: ScenarioConfig; runs: number }) => {
    const runCount = override?.runs ?? runs;
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    runStartRef.current = performance.now();

    setLoading(true);
    setError(null);
    setCancelledMessage(null);
    setLiveElapsedMs(0);
    setProgress({ completedRuns: 0, totalRuns: runCount, elapsedMs: 0 });
    try {
      const parsedYears = Number(yearsDraft.trim());
      const effectiveYears = override
        ? Math.max(1, Math.min(1000, override.scenario.durationYears))
        : Number.isFinite(parsedYears) && parsedYears >= 1
          ? Math.max(1, Math.min(1000, Math.floor(parsedYears)))
          : years;
      if (effectiveYears !== years) setYears(effectiveYears);
      setYearsDraft(String(effectiveYears));

      const baseTarget =
        override?.scenario ??
        (selectedId === '__current__' ? currentScenario : (SCENARIO_PRESETS[selectedId] ?? currentScenario));
      const target: ScenarioConfig = {
        ...baseTarget,
        seed: override ? override.scenario.seed : baseSeed,
        durationYears: effectiveYears,
      };
      const res = await onRunMonteCarlo(target, runCount, effectiveYears, {
        signal: controller.signal,
        onProgress: (p) => {
          setProgress(p);
          setLiveElapsedMs(p.elapsedMs);
        },
      });
      setLastRunScenario(target);
      setResult(res);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        setCancelledMessage('Execução Monte Carlo cancelada.');
      } else {
        setError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setLoading(false);
    }
  };

  const completedRuns = progress?.completedRuns ?? 0;
  const totalRuns = progress?.totalRuns ?? runs;
  const progressPct = totalRuns > 0 ? Math.round((completedRuns / totalRuns) * 100) : 0;
  const elapsedMs = Math.max(liveElapsedMs, progress?.elapsedMs ?? 0);
  const estimatedRemainingMs =
    completedRuns > 0 && completedRuns < totalRuns
      ? (elapsedMs / completedRuns) * (totalRuns - completedRuns)
      : null;
  const isLargeBatch = runs * years >= 40000;

  const finalScore = result?.series.overallScore[result.series.overallScore.length - 1] ?? null;
  const finalPop = result?.series.population[result.series.population.length - 1] ?? null;
  const finalGdp = result?.series.gdpPerCapita[result.series.gdpPerCapita.length - 1] ?? null;
  const finalGini = result?.series.incomeGini[result.series.incomeGini.length - 1] ?? null;
  const finalHap = result?.series.avgHappiness[result.series.avgHappiness.length - 1] ?? null;

  const report = useMemo(
    () => (result ? buildMonteCarloReport(result, lastRunScenario) : null),
    [result, lastRunScenario]
  );

  const mainColor = CHART.blue;
  const medianColor = CHART.orange;

  return (
    <main className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3 text-[13px]">
      {/* Controls */}
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label
              htmlFor="mc-scenario-select"
              className="mb-1 flex items-center gap-1.5 font-bold text-ink"
            >
              <Dices className="h-4 w-4 text-accent" />
              <span>Simulação Monte Carlo (Faixas p10–p90)</span>
            </label>
            <select
              id="mc-scenario-select"
              aria-label="Selecionar cenário para simulação Monte Carlo"
              disabled={loading}
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="rounded border border-border bg-raised px-2.5 py-1.5 disabled:opacity-60"
            >
              <option value="__current__">Cenário Atual ({currentScenario.namePt})</option>
              <ScenarioPresetOptions />
            </select>
          </div>

          <label>
            <span className="mb-1 block text-[11px] font-semibold uppercase text-muted">
              Execuções (N)
            </span>
            <select
              disabled={loading}
              value={runs}
              onChange={(e) => setRuns(Number(e.target.value))}
              className="rounded border border-border bg-raised px-2 py-1.5 tabular-nums disabled:opacity-60"
            >
              {[10, 20, 30, 50, 100].map((n) => (
                <option key={n} value={n}>
                  {n} sementes
                </option>
              ))}
            </select>
          </label>

          <label>
            <span className="mb-1 block text-[11px] font-semibold uppercase text-muted">
              Horizonte (anos)
            </span>
            <input
              type="number"
              min={1}
              max={1000}
              disabled={loading}
              value={yearsDraft}
              onChange={(e) => {
                const raw = e.target.value;
                setYearsDraft(raw);
                const parsed = Number(raw);
                if (Number.isFinite(parsed) && parsed >= 1) {
                  setYears(Math.max(1, Math.min(1000, Math.floor(parsed))));
                }
              }}
              onBlur={() => {
                const parsed = Number(yearsDraft.trim());
                const clamped =
                  Number.isFinite(parsed) && parsed >= 1
                    ? Math.max(1, Math.min(1000, Math.floor(parsed)))
                    : years;
                setYears(clamped);
                setYearsDraft(String(clamped));
              }}
              className="w-24 rounded border border-border bg-raised px-2 py-1.5 tabular-nums disabled:opacity-60"
            />
          </label>

          <label>
            <span className="mb-1 block text-[11px] font-semibold uppercase text-muted">
              Semente inicial
            </span>
            <input
              type="number"
              min={1}
              disabled={loading}
              value={baseSeed}
              onChange={(e) => setBaseSeed(Math.max(1, Number(e.target.value) || 1))}
              className="w-20 rounded border border-border bg-raised px-2 py-1.5 tabular-nums disabled:opacity-60"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => void handleRun()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 font-semibold text-on-accent shadow-sm hover:bg-accent disabled:opacity-50"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5" />
            )}
            {loading ? `Executando (${completedRuns}/${totalRuns})...` : 'Rodar Monte Carlo'}
          </button>

          <button
            type="button"
            disabled={!result || loading}
            onClick={() => setReportOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-accent/40 bg-accent/15 px-3.5 py-2 font-semibold text-accent transition hover:bg-accent/25 disabled:cursor-not-allowed disabled:border-border disabled:bg-raised disabled:text-muted"
          >
            <FileText className="h-3.5 w-3.5" />
            Relatório &amp; IA
          </button>
        </div>
      </div>

      {isLargeBatch && !loading && (
        <div className="flex items-center gap-2 rounded-lg border border-warn/30 bg-warn/10 px-3 py-2 text-[13px] text-warn">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>
            Lote extenso ({runs} sementes × {years} anos): a execução será distribuída em workers paralelos, mas pode levar alguns minutos conforme o número de núcleos da CPU.
          </span>
        </div>
      )}

      {error && (
        <div className="rounded-lg bg-bad/20 px-3 py-2 text-bad">
          {error}
        </div>
      )}

      {cancelledMessage && !loading && (
        <div className="rounded-lg border border-border bg-raised px-3 py-2 text-ink">
          {cancelledMessage}
        </div>
      )}

      {loading && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-accent/35 bg-surface p-4 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Loader2 className="h-4 w-4 animate-spin text-accent" />
              <div>
                <div className="font-bold text-ink">
                  Simulando lote Monte Carlo em paralelo...
                </div>
                <div className="mt-0.5 tabular-nums text-[13px] text-muted">
                  Semente {completedRuns} de {totalRuns} · {progressPct}%
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="text-right tabular-nums text-[13px] text-muted">
                <div>
                  Decorrido: <strong>{formatDuration(elapsedMs)}</strong>
                </div>
                <div>
                  {estimatedRemainingMs !== null
                    ? `Restante est.: ~${formatDuration(estimatedRemainingMs)}`
                    : 'Estimativa após a 1ª semente...'}
                </div>
              </div>
              <button
                type="button"
                onClick={handleCancel}
                className="inline-flex items-center gap-1 rounded-lg border border-bad/40 bg-bad/10 px-3 py-1.5 text-[13px] font-semibold text-bad transition hover:bg-bad/20"
              >
                <X className="h-3.5 w-3.5" />
                Cancelar
              </button>
            </div>
          </div>

          <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-border">
            <div
              className={`h-full rounded-full bg-accent transition-all duration-300 ${
                completedRuns === 0 ? 'animate-pulse' : ''
              }`}
              style={{ width: `${Math.max(completedRuns === 0 ? 4 : progressPct, 0)}%` }}
            />
          </div>
        </div>
      )}

      {!result && !loading && (
        <div className="rounded-xl border border-dashed border-border p-8 text-center text-muted">
          Escolha o número de execuções (10 a 100 sementes independentes) e clique em{' '}
          <strong>Rodar Monte Carlo</strong> para visualizar as faixas de incerteza p10–p90.
        </div>
      )}

      {result && (
        <>
          {/* Final Year Summary Cards */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
            {finalScore && (
              <div className="rounded-xl border border-accent/35 bg-gradient-to-br from-accent/10 to-accent/10 p-3 tabular-nums">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-accent">
                  Score Composto (0–10)
                </div>
                <div className="mt-1 text-base font-bold text-ink">
                  Média: {formatNum(result.summary.overallScore.mean, 2)}/10
                </div>
                <div className="mt-1 flex justify-between text-[13px] text-muted">
                  <span>p10: {formatNum(result.summary.overallScore.p10, 2)}</span>
                  <span>p50: {formatNum(result.summary.overallScore.p50, 2)}</span>
                  <span>p90: {formatNum(result.summary.overallScore.p90, 2)}</span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[13px] text-muted">
                  <span>
                    Sobrev.: {Math.round(result.summary.survivalRate * 100)}% · Estab.:{' '}
                    {Math.round(result.summary.regimeStabilityRate * 100)}%
                  </span>
                  {result.summary.extinctRuns > 0 && (
                    <span className="rounded border border-bad/40 bg-bad/15 px-1.5 py-0.5 font-semibold text-bad">
                      Extinto no Ano{' '}
                      {result.summary.medianExtinctionYear ?? result.summary.minExtinctionYear ?? result.years}
                      {result.runs > 1 ? ` (${result.summary.extinctRuns}/${result.runs})` : ''}
                    </span>
                  )}
                </div>
              </div>
            )}
            {finalPop && (
              <BandSummaryCard
                title={`População (Ano ${result.years})`}
                pt={finalPop}
                fmt={(v) => `${Math.round(v)} hab.`}
              />
            )}
            {finalGdp && (
              <BandSummaryCard
                title={`PIB/capita (Ano ${result.years})`}
                pt={finalGdp}
                fmt={formatUsd}
              />
            )}
            {finalGini && (
              <BandSummaryCard
                title={`Gini Renda (Ano ${result.years})`}
                pt={finalGini}
                fmt={(v) => formatNum(v, 3)}
              />
            )}
            {finalHap && (
              <BandSummaryCard
                title={`Felicidade (Ano ${result.years})`}
                pt={finalHap}
                fmt={(v) => formatNum(v, 1)}
              />
            )}
          </div>

          {/* Band Charts */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <BandChart title="Score Anual por Ano (0–10)" points={result.series.overallScore} mainColor={mainColor} medianColor={medianColor} domain={[0, 10]} />
            <BandChart title="População (Média + p10–p90)" points={result.series.population} mainColor={mainColor} medianColor={medianColor} />
            <BandChart title="PIB per capita (US$)" points={result.series.gdpPerCapita} mainColor={mainColor} medianColor={medianColor} />
            <BandChart title="Gini de Renda" points={result.series.incomeGini} mainColor={mainColor} medianColor={medianColor} domain={[0, 1]} />
            <BandChart title="Felicidade Média" points={result.series.avgHappiness} mainColor={mainColor} medianColor={medianColor} domain={[0, 100]} />
            <BandChart title="Expectativa de Vida (anos)" points={result.series.lifeExpectancy} mainColor={mainColor} medianColor={medianColor} domain={[30, 95]} />
            <BandChart title="Fertilidade Total (TFR)" points={result.series.totalFertilityRate} mainColor={mainColor} medianColor={medianColor} />
            <BandChart title="Legitimidade (0–1)" points={result.series.legitimacy} mainColor={mainColor} medianColor={medianColor} domain={[0, 1]} />
            <BandChart title="Saúde Ambiental (0–100)" points={result.series.environmentHealth} mainColor={mainColor} medianColor={medianColor} domain={[0, 100]} />
          </div>
        </>
      )}

      <MonteCarloReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        report={report}
        narrative={narrative}
      />
    </main>
  );
};

const BandSummaryCard: React.FC<{
  title: string;
  pt: MonteCarloBandPoint;
  fmt: (v: number) => string;
}> = ({ title, pt, fmt }) => (
  <div className="rounded-xl border border-border bg-surface p-3 tabular-nums">
    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">{title}</div>
    <div className="mt-1 text-base font-bold text-ink">
      Média: {fmt(pt.mean)}
    </div>
    <div className="mt-1 flex justify-between text-[13px] text-muted">
      <span>p10: {fmt(pt.p10)}</span>
      <span>p50: {fmt(pt.p50)}</span>
      <span>p90: {fmt(pt.p90)}</span>
    </div>
  </div>
);

const BandChart: React.FC<{
  title: string;
  points: MonteCarloBandPoint[];
  mainColor: string;
  medianColor: string;
  domain?: [number, number];
}> = ({ title, points, mainColor, medianColor, domain }) => {
  const chartData = useMemo(
    () =>
      points.map((p) => ({
        year: p.year,
        baseP10: p.p10,
        bandSpan: roundTo(Math.max(0, p.p90 - p.p10), 3),
        p10: p.p10,
        p50: p.p50,
        mean: p.mean,
        p90: p.p90,
      })),
    [points]
  );

  return (
    <div className="rounded-xl border border-border bg-surface p-3">
      <h4 className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-muted">
        {title}
      </h4>
      <div className="h-44 w-full tabular-nums">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chartData} margin={{ top: 6, right: 12, left: -12, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
            <XAxis dataKey="year" tick={{ fontSize: 10 }} />
            <YAxis domain={domain} tick={{ fontSize: 10 }} />
            <Tooltip
              content={({ active, payload, label }) => {
                if (!active || !payload || payload.length === 0) return null;
                const d = payload[0]?.payload as (typeof chartData)[number] | undefined;
                if (!d) return null;
                return (
                  <div className="rounded-lg border border-border bg-surface px-2.5 py-2 text-[13px] text-ink shadow-lg">
                    <div className="font-bold">Ano {label}</div>
                    <div>Média: {d.mean}</div>
                    <div>Mediana (p50): {d.p50}</div>
                    <div className="text-muted">
                      Faixa p10–p90: {d.p10} — {d.p90}
                    </div>
                  </div>
                );
              }}
            />
            <Legend wrapperStyle={{ fontSize: '10px' }} />
            <Area
              type="monotone"
              dataKey="baseP10"
              stackId="band"
              stroke="none"
              fill="transparent"
              legendType="none"
              isAnimationActive={false}
            />
            <Area
              type="monotone"
              dataKey="bandSpan"
              name="Faixa p10–p90"
              stackId="band"
              stroke="none"
              fill={mainColor}
              fillOpacity={0.22}
              isAnimationActive={false}
            />
            <Line type="monotone" dataKey="p50" name="Mediana (p50)" stroke={medianColor} strokeDasharray="4 2" dot={false} strokeWidth={1.6} />
            <Line type="monotone" dataKey="mean" name="Média" stroke={mainColor} dot={false} strokeWidth={2} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
