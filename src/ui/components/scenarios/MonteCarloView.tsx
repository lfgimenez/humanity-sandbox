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
import { SCENARIO_CATEGORY_ORDER, SCENARIO_PRESETS } from '../../../scenarios/presets';
import type { NarrativeController } from '../../hooks/useNarrative';
import { buildMonteCarloReport } from '../../narrative/advancedReports';
import { formatNum, formatUsd } from '../../utils/format';
import { MonteCarloReportModal } from './MonteCarloReportModal';

interface MonteCarloViewProps {
  currentScenario: ScenarioConfig;
  colorblind: boolean;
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
    return `${totalSec.toFixed(1).replace('.', ',')}s`;
  }
  const mins = Math.floor(totalSec / 60);
  const secs = Math.round(totalSec % 60);
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export const MonteCarloView: React.FC<MonteCarloViewProps> = ({
  currentScenario,
  colorblind,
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

  const handleCancel = () => {
    abortControllerRef.current?.abort();
  };

  const handleRun = async () => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    runStartRef.current = performance.now();

    setLoading(true);
    setError(null);
    setCancelledMessage(null);
    setLiveElapsedMs(0);
    setProgress({ completedRuns: 0, totalRuns: runs, elapsedMs: 0 });
    try {
      const parsedYears = Number(yearsDraft.trim());
      const effectiveYears =
        Number.isFinite(parsedYears) && parsedYears >= 1
          ? Math.max(1, Math.min(1000, Math.floor(parsedYears)))
          : years;
      if (effectiveYears !== years) setYears(effectiveYears);
      setYearsDraft(String(effectiveYears));

      const baseTarget =
        selectedId === '__current__'
          ? currentScenario
          : (SCENARIO_PRESETS[selectedId] ?? currentScenario);
      const target: ScenarioConfig = {
        ...baseTarget,
        seed: baseSeed,
        durationYears: effectiveYears,
      };
      const res = await onRunMonteCarlo(target, runs, effectiveYears, {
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

  const mainColor = colorblind ? '#0072B2' : '#38bdf8';
  const medianColor = colorblind ? '#E69F00' : '#f59e0b';

  return (
    <main className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3 text-xs">
      {/* Controls */}
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label
              htmlFor="mc-scenario-select"
              className="mb-1 flex items-center gap-1.5 font-bold text-slate-800 dark:text-white"
            >
              <Dices className="h-4 w-4 text-sky-500" />
              <span>Simulação Monte Carlo (Faixas p10–p90)</span>
            </label>
            <select
              id="mc-scenario-select"
              aria-label="Selecionar cenário para simulação Monte Carlo"
              disabled={loading}
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="rounded border border-slate-300 bg-slate-50 px-2.5 py-1.5 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="__current__">Cenário Atual ({currentScenario.namePt})</option>
              {SCENARIO_CATEGORY_ORDER.map((cat) => {
                const items = Object.values(SCENARIO_PRESETS).filter(
                  (p) => (p.categoryPt ?? 'Democracias & Reformas') === cat
                );
                if (items.length === 0) return null;
                return (
                  <optgroup key={cat} label={cat}>
                    {items.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.namePt}
                      </option>
                    ))}
                  </optgroup>
                );
              })}
            </select>
          </div>

          <label>
            <span className="mb-1 block text-[10px] font-semibold uppercase text-slate-500">
              Execuções (N)
            </span>
            <select
              disabled={loading}
              value={runs}
              onChange={(e) => setRuns(Number(e.target.value))}
              className="rounded border border-slate-300 bg-slate-50 px-2 py-1.5 tabular-nums disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800"
            >
              {[10, 20, 30, 50, 100].map((n) => (
                <option key={n} value={n}>
                  {n} sementes
                </option>
              ))}
            </select>
          </label>

          <label>
            <span className="mb-1 block text-[10px] font-semibold uppercase text-slate-500">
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
              className="w-24 rounded border border-slate-300 bg-slate-50 px-2 py-1.5 tabular-nums disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800"
            />
          </label>

          <label>
            <span className="mb-1 block text-[10px] font-semibold uppercase text-slate-500">
              Semente inicial
            </span>
            <input
              type="number"
              min={1}
              disabled={loading}
              value={baseSeed}
              onChange={(e) => setBaseSeed(Math.max(1, Number(e.target.value) || 1))}
              className="w-20 rounded border border-slate-300 bg-slate-50 px-2 py-1.5 tabular-nums disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => void handleRun()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 font-semibold text-white shadow-sm hover:bg-sky-500 disabled:opacity-50"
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
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-3.5 py-2 font-semibold text-indigo-700 transition hover:bg-indigo-500/25 disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-100 disabled:text-slate-500 dark:text-indigo-200 dark:disabled:border-slate-700 dark:disabled:bg-slate-800 dark:disabled:text-slate-400"
          >
            <FileText className="h-3.5 w-3.5" />
            Relatório &amp; IA
          </button>
        </div>
      </div>

      {isLargeBatch && !loading && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>
            Lote extenso ({runs} sementes × {years} anos): a execução será distribuída em workers paralelos, mas pode levar alguns minutos conforme o número de núcleos da CPU.
          </span>
        </div>
      )}

      {error && (
        <div className="rounded-lg bg-rose-600/20 px-3 py-2 text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {cancelledMessage && !loading && (
        <div className="rounded-lg border border-slate-300 bg-slate-100 px-3 py-2 text-slate-700 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300">
          {cancelledMessage}
        </div>
      )}

      {loading && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-sky-500/35 bg-white p-4 shadow-sm dark:border-sky-500/30 dark:bg-slate-900"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Loader2 className="h-4 w-4 animate-spin text-sky-500" />
              <div>
                <div className="font-bold text-slate-900 dark:text-white">
                  Simulando lote Monte Carlo em paralelo...
                </div>
                <div className="mt-0.5 tabular-nums text-[11px] text-slate-600 dark:text-slate-300">
                  Semente {completedRuns} de {totalRuns} · {progressPct}%
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="text-right tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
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
                className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-500/20 dark:text-rose-300"
              >
                <X className="h-3.5 w-3.5" />
                Cancelar
              </button>
            </div>
          </div>

          <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className={`h-full rounded-full bg-sky-500 transition-all duration-300 ${
                completedRuns === 0 ? 'animate-pulse' : ''
              }`}
              style={{ width: `${Math.max(completedRuns === 0 ? 4 : progressPct, 0)}%` }}
            />
          </div>
        </div>
      )}

      {!result && !loading && (
        <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-slate-500 dark:border-slate-700">
          Escolha o número de execuções (10 a 100 sementes independentes) e clique em{' '}
          <strong>Rodar Monte Carlo</strong> para visualizar as faixas de incerteza p10–p90.
        </div>
      )}

      {result && (
        <>
          {/* Final Year Summary Cards */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
            {finalScore && (
              <div className="rounded-xl border border-indigo-500/35 bg-gradient-to-br from-indigo-500/10 to-sky-500/10 p-3 tabular-nums">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-indigo-400">
                  Score Composto (0–10)
                </div>
                <div className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                  Média: {result.summary.overallScore.mean.toFixed(2)}/10
                </div>
                <div className="mt-1 flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>p10: {formatNum(result.summary.overallScore.p10, 2)}</span>
                  <span>p50: {formatNum(result.summary.overallScore.p50, 2)}</span>
                  <span>p90: {formatNum(result.summary.overallScore.p90, 2)}</span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400">
                  <span>
                    Sobrev.: {Math.round(result.summary.survivalRate * 100)}% · Estab.:{' '}
                    {Math.round(result.summary.regimeStabilityRate * 100)}%
                  </span>
                  {result.summary.extinctRuns > 0 && (
                    <span className="rounded border border-rose-500/40 bg-rose-600/15 px-1.5 py-0.5 font-semibold text-rose-700 dark:text-rose-300">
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
                fmt={(v) => v.toFixed(3)}
              />
            )}
            {finalHap && (
              <BandSummaryCard
                title={`Felicidade (Ano ${result.years})`}
                pt={finalHap}
                fmt={(v) => v.toFixed(1)}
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
  <div className="rounded-xl border border-slate-200 bg-white p-3 tabular-nums dark:border-slate-800 dark:bg-slate-900">
    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">{title}</div>
    <div className="mt-1 text-base font-bold text-slate-900 dark:text-white">
      Média: {fmt(pt.mean)}
    </div>
    <div className="mt-1 flex justify-between text-[11px] text-slate-500">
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
        bandSpan: Number(Math.max(0, p.p90 - p.p10).toFixed(3)),
        p10: p.p10,
        p50: p.p50,
        mean: p.mean,
        p90: p.p90,
      })),
    [points]
  );

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
      <h4 className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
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
                  <div className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-[11px] text-slate-100 shadow-lg">
                    <div className="font-bold">Ano {label}</div>
                    <div>Média: {d.mean}</div>
                    <div>Mediana (p50): {d.p50}</div>
                    <div className="text-slate-400">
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
