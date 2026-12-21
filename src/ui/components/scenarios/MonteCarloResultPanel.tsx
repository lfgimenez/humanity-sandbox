import React, { useMemo } from 'react';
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
import type { MonteCarloBandPoint, MonteCarloResult } from '../../../engine/types';
import { CHART } from '../../theme/chartColors';
import { formatNum, formatUsdText, roundTo } from '../../utils/format';

/** Resumo e faixas p10–p90 ao longo do tempo de um lote de sementes de um cenário. */
export const MonteCarloResultPanel: React.FC<{ result: MonteCarloResult }> = ({ result }) => {
  const finalScore = result.series.overallScore[result.series.overallScore.length - 1] ?? null;
  const finalPop = result.series.population[result.series.population.length - 1] ?? null;
  const finalGdp = result.series.gdpPerCapita[result.series.gdpPerCapita.length - 1] ?? null;
  const finalGini = result.series.incomeGini[result.series.incomeGini.length - 1] ?? null;
  const finalHap = result.series.avgHappiness[result.series.avgHappiness.length - 1] ?? null;
  const mainColor = CHART.blue;
  const medianColor = CHART.orange;
  return (
    <>
          {/* Final Year Summary Cards */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
            {finalScore && (
              <div className="rounded-xl border border-accent/35 bg-gradient-to-br from-accent/10 to-accent/10 p-3 tabular-nums">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-accent">
                  Nota do cenário (0–10)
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
                fmt={formatUsdText}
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
            <BandChart title="Nota do ano, ano a ano (0–10)" points={result.series.overallScore} mainColor={mainColor} medianColor={medianColor} domain={[0, 10]} />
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
