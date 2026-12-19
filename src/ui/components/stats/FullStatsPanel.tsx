import { Maximize2, X } from 'lucide-react';
import React, { useCallback, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  PersonStaticMeta,
  PersonYearSnapshot,
  SimulationEvent,
  YearMetrics,
} from '../../../engine/types';
import { formatNum, formatUsd } from '../../utils/format';
import {
  extractChartMilestones,
  type MilestoneFilterMode,
  normalizeSharesTo100,
} from '../../utils/statsHelpers';
import { AgePyramidChart } from './AgePyramidChart';
import { CausalXRayCard } from './CausalXRayCard';
import { GroupComparisonPanel } from './GroupComparisonPanel';
import { PoliticalCompassCard } from './PoliticalCompassCard';
import { Modal } from '../../primitives';
import { CHART } from '../../theme/chartColors';

interface FullStatsPanelProps {
  metrics: YearMetrics[];
  events: SimulationEvent[];
  currentSnapshots: PersonYearSnapshot[];
  personsMetaMap: Map<number, PersonStaticMeta>;
  viewYear: number;
  onSeekYear: (year: number) => void;
}

type StatsSubTab = 'demography' | 'economy' | 'culture' | 'groups';

const TOOLTIP_STYLE: React.CSSProperties = {
  fontSize: '11px',
  backgroundColor: CHART.surface,
  borderColor: CHART.border,
  color: CHART.ink,
  borderRadius: '8px',
};

const CHART_MARGIN = { top: 8, right: 16, left: 4, bottom: 2 };

export const FullStatsPanel: React.FC<FullStatsPanelProps> = ({
  metrics,
  events,
  currentSnapshots,
  personsMetaMap,
  viewYear,
  onSeekYear,
}) => {
  const [subTab, setSubTab] = useState<StatsSubTab>('demography');
  const [milestoneMode, setMilestoneMode] = useState<MilestoneFilterMode>('major');
  const [expanded, setExpanded] = useState(false);
  const closeExpanded = useCallback(() => setExpanded(false), []);

  const milestones = useMemo(
    () => extractChartMilestones(events, milestoneMode),
    [events, milestoneMode]
  );

  const {
    series,
    unempDomainMax,
    priceDomainMax,
    hungerDomainMax,
    techDomainMax,
  } = useMemo(() => {
    let maxUnempOrInf = 15;
    let maxPrice = 1.4;
    let maxHunger = 10;
    let maxTech = 1.5;

    const rows = metrics.map((m) => {
      const relShares = normalizeSharesTo100([
        m.religionCounts.cristianismo,
        m.religionCounts.islamismo,
        m.religionCounts['hinduísmo'],
        m.religionCounts.budismo,
        m.religionCounts['sem religião'],
        m.religionCounts.outras,
      ]);

      const povShares = normalizeSharesTo100([
        m.povertyCounts.extreme,
        m.povertyCounts.moderate,
        m.povertyCounts.middle,
        m.povertyCounts.high,
      ]);

      const unemploymentPct = Number((m.unemploymentRate * 100).toFixed(1));
      const informalPct = Number((m.informalShare * 100).toFixed(1));
      const priceIndex = Number(m.priceIndex.toFixed(2));
      const avgHungerPct = Number((m.avgHunger * 100).toFixed(1));
      const technology = Number(m.technology.toFixed(2));

      if (unemploymentPct > maxUnempOrInf) maxUnempOrInf = unemploymentPct;
      if (informalPct > maxUnempOrInf) maxUnempOrInf = informalPct;
      if (priceIndex > maxPrice) maxPrice = priceIndex;
      if (avgHungerPct > maxHunger) maxHunger = avgHungerPct;
      if (technology > maxTech) maxTech = technology;

      return {
        year: m.year,
        population: m.population,
        householdsCount: m.householdsCount,
        births: m.births,
        deaths: m.deaths,
        lifeExpectancy: Math.round(m.lifeExpectancy * 10) / 10,
        meanAgeAtDeath:
          m.meanAgeAtDeath !== null && m.meanAgeAtDeath !== undefined
            ? Math.round(m.meanAgeAtDeath * 10) / 10
            : null,
        tfr: Number(m.totalFertilityRate.toFixed(2)),
        infantMortalityRate: Math.round(m.infantMortalityRate * 10) / 10,
        gdpPerCapita: Math.round(m.gdpPerCapita),
        priceIndex,
        incomeGini: Number(m.incomeGini.toFixed(3)),
        wealthGini: Number(m.wealthGini.toFixed(3)),
        povExtremePct: povShares[0]!,
        povModeratePct: povShares[1]!,
        povMiddlePct: povShares[2]!,
        povHighPct: povShares[3]!,
        unemploymentPct,
        informalPct,
        technology,
        environmentHealth: Number(m.environmentHealth.toFixed(1)),
        soilFertilityPct: Number((m.soilFertility * 100).toFixed(1)),
        avgHealth: Number(m.avgHealth.toFixed(1)),
        avgHappiness: Number(m.avgHappiness.toFixed(1)),
        avgEducation: Number(m.avgEducation.toFixed(2)),
        avgHungerPct,
        homelessCount: m.homelessCount,
        legitimacyPct: Number((m.legitimacy * 100).toFixed(1)),
        relCrist: relShares[0]!,
        relIslam: relShares[1]!,
        relHindu: relShares[2]!,
        relBud: relShares[3]!,
        relNone: relShares[4]!,
        relOther: relShares[5]!,
        valAuthority: Number(m.meanValues.authority.toFixed(2)),
        valTradition: Number(m.meanValues.tradition.toFixed(2)),
        valCollectivism: Number(m.meanValues.collectivism.toFixed(2)),
        valNationalism: Number(m.meanValues.nationalism.toFixed(2)),
        valPragmatism: Number(m.meanValues.pragmatism.toFixed(2)),
        meanReligiosityPct: Number((m.meanReligiosity * 100).toFixed(1)),
        popEconAxis: Number(m.politicalSpectrum.populationEconomicMean.toFixed(2)),
        govEconAxis: Number(m.politicalSpectrum.governmentEconomicAxis.toFixed(2)),
        polarizationPct: Math.round(m.politicalSpectrum.polarizationIndex * 100),
      };
    });

    return {
      series: rows,
      unempDomainMax: Math.min(100, Math.max(20, Math.ceil((maxUnempOrInf + 4) / 5) * 5)),
      priceDomainMax: Number((Math.ceil((maxPrice + 0.15) * 4) / 4).toFixed(2)),
      hungerDomainMax: Math.min(100, Math.max(20, Math.ceil((maxHunger + 4) / 20) * 20)),
      techDomainMax: Number((Math.ceil((maxTech + 0.25) * 2) / 2).toFixed(1)),
    };
  }, [metrics]);

  const currentMetrics = metrics[viewYear] ?? metrics[metrics.length - 1] ?? null;
  const previousMetrics = viewYear > 0 ? (metrics[viewYear - 1] ?? null) : null;

  const handleChartClick = (state: { activeLabel?: string | number } | null) => {
    if (state?.activeLabel !== undefined) {
      const y = Number(state.activeLabel);
      if (Number.isFinite(y)) onSeekYear(y);
    }
  };

  if (series.length === 0) {
    return <div className="p-4 text-xs text-muted">Aguardando métricas...</div>;
  }

  const renderDashboardContent = (isExpanded: boolean) => {
    const chartHeightClass = isExpanded ? 'h-56' : 'h-48';
    const gridClass = isExpanded ? 'grid grid-cols-1 gap-3 lg:grid-cols-2' : 'space-y-3';

    return (
      <div className="flex-1 space-y-3 overflow-y-auto p-3 text-xs">
        {/* Controls bar: milestones filter + click-to-seek hint */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-raised px-2.5 py-1.5 text-[10px] text-muted">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold uppercase tracking-wider">Marcos:</span>
            {(
              [
                ['none', 'Nenhum'],
                ['major', 'Crises & Regimes'],
                ['all', 'Todos'],
              ] as Array<[MilestoneFilterMode, string]>
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                aria-pressed={milestoneMode === m}
                onClick={() => setMilestoneMode(m)}
                className={`rounded px-1.5 py-0.5 font-medium transition ${
                  milestoneMode === m
                    ? 'bg-accent text-on-accent'
                    : 'bg-surface text-on-accent ring-1 ring-border hover:bg-raised'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-warn" /> Ano atual
            </span>
            {milestoneMode !== 'none' && (
              <>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-accent" /> Evento
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full bg-bad" /> Regime
                </span>
              </>
            )}
            {milestoneMode === 'all' && (
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-accent" /> Eleição
              </span>
            )}
          </div>
        </div>

        {subTab === 'demography' && (
          <div className={gridClass}>
            <AgePyramidChart
              snapshots={currentSnapshots}
              metaMap={personsMetaMap}
              viewYear={viewYear}
            />

            <ChartCard title="População Total & Domicílios" heightClass={chartHeightClass}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series} onClick={handleChartClick} margin={CHART_MARGIN}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                  <XAxis dataKey="year" type="number" domain={[0, 'dataMax']} allowDecimals={false} tick={{ fontSize: 10 }} />
                  <YAxis width={42} tick={{ fontSize: 10 }} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} labelFormatter={(l) => `Ano ${l}`} />
                  <Legend wrapperStyle={{ fontSize: '10px' }} />
                  {milestones.map((m) => (
                    <ReferenceLine key={`p-${m.year}`} x={m.year} stroke={m.color} strokeDasharray="2 2" strokeOpacity={0.4} />
                  ))}
                  <ReferenceLine x={viewYear} stroke={CHART.now} strokeWidth={1.5} />
                  <Line type="monotone" dataKey="population" name="Habitantes" stroke={CHART.blue} dot={false} strokeWidth={2} isAnimationActive={false} />
                  <Line type="monotone" dataKey="householdsCount" name="Domicílios" stroke={CHART.muted} dot={false} strokeWidth={1.7} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Nascimentos & Óbitos por Ano" heightClass={chartHeightClass}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series} onClick={handleChartClick} margin={CHART_MARGIN}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                  <XAxis dataKey="year" type="number" domain={[0, 'dataMax']} allowDecimals={false} tick={{ fontSize: 10 }} />
                  <YAxis width={42} allowDecimals={false} tick={{ fontSize: 10 }} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} labelFormatter={(l) => `Ano ${l}`} />
                  <Legend wrapperStyle={{ fontSize: '10px' }} />
                  <ReferenceLine x={viewYear} stroke={CHART.now} strokeWidth={1.5} />
                  <Line type="monotone" dataKey="births" name="Nascimentos" stroke={CHART.green} dot={false} strokeWidth={1.8} isAnimationActive={false} />
                  <Line type="monotone" dataKey="deaths" name="Óbitos" stroke={CHART.vermilion} dot={false} strokeWidth={1.8} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard
              title="Expectativa de Vida (e0) e Idade Média ao Morrer (10a)"
              heightClass={chartHeightClass}
            >
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series} onClick={handleChartClick} margin={CHART_MARGIN}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                  <XAxis dataKey="year" type="number" domain={[0, 'dataMax']} allowDecimals={false} tick={{ fontSize: 10 }} />
                  <YAxis width={44} domain={[0, 95]} tick={{ fontSize: 10 }} tickFormatter={(v: number) => `${v}a`} />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    labelFormatter={(l) => `Ano ${l}`}
                    formatter={(v: number, name: string) => [`${formatNum(v, 1)} anos`, name]}
                  />
                  <Legend wrapperStyle={{ fontSize: '10px' }} />
                  {milestones.map((m) => (
                    <ReferenceLine key={`e0-${m.year}`} x={m.year} stroke={m.color} strokeDasharray="2 2" strokeOpacity={0.4} />
                  ))}
                  <ReferenceLine x={viewYear} stroke={CHART.now} strokeWidth={1.5} />
                  <Line type="monotone" dataKey="lifeExpectancy" name="Exp. vida (e0)" stroke="var(--color-rose-400, currentColor)" dot={false} strokeWidth={2} isAnimationActive={false} />
                  <Line type="monotone" dataKey="meanAgeAtDeath" name="Idade média ao morrer (10a)" stroke="var(--color-sky-400, currentColor)" strokeDasharray="4 3" dot={false} strokeWidth={1.6} connectNulls={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Taxa de Fertilidade Total (filhos / mulher)" heightClass={chartHeightClass}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series} onClick={handleChartClick} margin={CHART_MARGIN}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                  <XAxis dataKey="year" type="number" domain={[0, 'dataMax']} allowDecimals={false} tick={{ fontSize: 10 }} />
                  <YAxis width={42} domain={[0, 4]} tick={{ fontSize: 10 }} tickFormatter={(v: number) => formatNum(v, 1)} />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    labelFormatter={(l) => `Ano ${l}`}
                    formatter={(v: number) => [formatNum(v, 2), 'TFR']}
                  />
                  <ReferenceLine y={2.1} stroke={CHART.muted} strokeDasharray="4 4" />
                  <ReferenceLine x={viewYear} stroke={CHART.now} strokeWidth={1.5} />
                  <Line type="monotone" dataKey="tfr" name="Fertilidade (TFR)" stroke={CHART.blue} dot={false} strokeWidth={2} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Mortalidade Infantil (média móvel 10a, ‰)" heightClass={chartHeightClass}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series} onClick={handleChartClick} margin={CHART_MARGIN}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                  <XAxis dataKey="year" type="number" domain={[0, 'dataMax']} allowDecimals={false} tick={{ fontSize: 10 }} />
                  <YAxis width={44} tick={{ fontSize: 10 }} tickFormatter={(v: number) => `${v}‰`} />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    labelFormatter={(l) => `Ano ${l}`}
                    formatter={(v: number) => [`${formatNum(v, 1)}‰`, 'Mortalidade infantil (10a)']}
                  />
                  <ReferenceLine x={viewYear} stroke={CHART.now} strokeWidth={1.5} />
                  <Line type="monotone" dataKey="infantMortalityRate" name="Mort. infantil (10a, ‰)" stroke="var(--color-amber-500, currentColor)" dot={false} strokeWidth={1.8} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>
        )}

        {subTab === 'economy' && (
          <div className={gridClass}>
            <ChartCard title="PIB per capita (US$ anuais)" heightClass={chartHeightClass}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series} onClick={handleChartClick} margin={CHART_MARGIN}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                  <XAxis dataKey="year" type="number" domain={[0, 'dataMax']} allowDecimals={false} tick={{ fontSize: 10 }} />
                  <YAxis
                    width={52}
                    tick={{ fontSize: 10 }}
                    tickFormatter={(v: number) => (v >= 1000 ? `$${Math.round(v / 1000)}k` : `$${v}`)}
                  />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    labelFormatter={(l) => `Ano ${l}`}
                    formatter={(v: number) => [formatUsd(v), 'PIB / capita']}
                  />
                  {milestones.map((m) => (
                    <ReferenceLine key={`gdp-${m.year}`} x={m.year} stroke={m.color} strokeDasharray="2 2" strokeOpacity={0.4} />
                  ))}
                  <ReferenceLine x={viewYear} stroke={CHART.now} strokeWidth={1.5} />
                  <Line type="monotone" dataKey="gdpPerCapita" name="PIB/capita" stroke={CHART.green} dot={false} strokeWidth={2} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Índice de Preços (Custo de Vida · Base 1,00)" heightClass={chartHeightClass}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series} onClick={handleChartClick} margin={CHART_MARGIN}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                  <XAxis dataKey="year" type="number" domain={[0, 'dataMax']} allowDecimals={false} tick={{ fontSize: 10 }} />
                  <YAxis
                    width={44}
                    domain={[0.7, priceDomainMax]}
                    tick={{ fontSize: 10 }}
                    tickFormatter={(v: number) => formatNum(v, 2)}
                  />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    labelFormatter={(l) => `Ano ${l}`}
                    formatter={(v: number) => [formatNum(v, 2), 'Índice de preços']}
                  />
                  <ReferenceLine y={1} stroke={CHART.muted} strokeDasharray="4 4" />
                  <ReferenceLine x={viewYear} stroke={CHART.now} strokeWidth={1.5} />
                  <Line type="monotone" dataKey="priceIndex" name="Índice de preços" stroke={CHART.orange} dot={false} strokeWidth={2} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Desigualdade — Índice de Gini (0 = igual · 1 = máx.)" heightClass={chartHeightClass}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series} onClick={handleChartClick} margin={CHART_MARGIN}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                  <XAxis dataKey="year" type="number" domain={[0, 'dataMax']} allowDecimals={false} tick={{ fontSize: 10 }} />
                  <YAxis width={42} domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} tick={{ fontSize: 10 }} tickFormatter={(v: number) => formatNum(v, 2)} />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    labelFormatter={(l) => `Ano ${l}`}
                    formatter={(v: number, n: string) => [formatNum(v, 2), n]}
                  />
                  <Legend wrapperStyle={{ fontSize: '10px' }} />
                  <ReferenceLine x={viewYear} stroke={CHART.now} strokeWidth={1.5} />
                  <Line type="monotone" dataKey="incomeGini" name="Gini Renda" stroke={CHART.orange} dot={false} strokeWidth={2} isAnimationActive={false} />
                  <Line type="monotone" dataKey="wealthGini" name="Gini Patrimônio" stroke={CHART.pink} dot={false} strokeWidth={1.8} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Distribuição de Adultos por Faixa de Renda (%)" heightClass={chartHeightClass}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={series} onClick={handleChartClick} margin={CHART_MARGIN}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                  <XAxis dataKey="year" type="number" domain={[0, 'dataMax']} allowDecimals={false} tick={{ fontSize: 10 }} />
                  <YAxis
                    width={46}
                    domain={[0, 100]}
                    allowDataOverflow
                    ticks={[0, 25, 50, 75, 100]}
                    tick={{ fontSize: 10 }}
                    tickFormatter={(v: number) => `${v}%`}
                  />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    labelFormatter={(l) => `Ano ${l}`}
                    formatter={(v: number, n: string) => [`${formatNum(v, 1)}%`, n]}
                  />
                  <Legend wrapperStyle={{ fontSize: '10px' }} />
                  <ReferenceLine x={viewYear} stroke={CHART.now} strokeWidth={1.5} />
                  <Area type="monotone" dataKey="povExtremePct" stackId="1" name="Extrema (<$785)" stroke={CHART.vermilion} fill={CHART.vermilion} fillOpacity={0.6} isAnimationActive={false} />
                  <Area type="monotone" dataKey="povModeratePct" stackId="1" name="Moderada" stroke={CHART.orange} fill={CHART.orange} fillOpacity={0.6} isAnimationActive={false} />
                  <Area type="monotone" dataKey="povMiddlePct" stackId="1" name="Média" stroke={CHART.blue} fill={CHART.blue} fillOpacity={0.55} isAnimationActive={false} />
                  <Area type="monotone" dataKey="povHighPct" stackId="1" name="Alta (>$25k)" stroke={CHART.green} fill={CHART.green} fillOpacity={0.6} isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Desemprego & Setor Informal (% da força de trabalho)" heightClass={chartHeightClass}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series} onClick={handleChartClick} margin={CHART_MARGIN}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                  <XAxis dataKey="year" type="number" domain={[0, 'dataMax']} allowDecimals={false} tick={{ fontSize: 10 }} />
                  <YAxis width={44} domain={[0, unempDomainMax]} tick={{ fontSize: 10 }} tickFormatter={(v: number) => `${v}%`} />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    labelFormatter={(l) => `Ano ${l}`}
                    formatter={(v: number, n: string) => [`${formatNum(v, 1)}%`, n]}
                  />
                  <Legend wrapperStyle={{ fontSize: '10px' }} />
                  <ReferenceLine x={viewYear} stroke={CHART.now} strokeWidth={1.5} />
                  <Line type="monotone" dataKey="unemploymentPct" name="Desemprego (%)" stroke={CHART.vermilion} dot={false} strokeWidth={1.8} isAnimationActive={false} />
                  <Line type="monotone" dataKey="informalPct" name="Informal (%)" stroke={CHART.orange} dot={false} strokeWidth={1.8} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Meio Ambiente & Fertilidade do Solo (%)" heightClass={chartHeightClass}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series} onClick={handleChartClick} margin={CHART_MARGIN}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                  <XAxis dataKey="year" type="number" domain={[0, 'dataMax']} allowDecimals={false} tick={{ fontSize: 10 }} />
                  <YAxis width={44} domain={[0, 120]} ticks={[0, 25, 50, 75, 100]} tick={{ fontSize: 10 }} tickFormatter={(v: number) => `${v}%`} />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    labelFormatter={(l) => `Ano ${l}`}
                    formatter={(v: number, n: string) => [`${formatNum(v, 1)}%`, n]}
                  />
                  <Legend wrapperStyle={{ fontSize: '10px' }} />
                  <ReferenceLine x={viewYear} stroke={CHART.now} strokeWidth={1.5} />
                  <Line type="monotone" dataKey="environmentHealth" name="Saúde Ambiental (%)" stroke={CHART.green} dot={false} strokeWidth={2} isAnimationActive={false} />
                  <Line type="monotone" dataKey="soilFertilityPct" name="Fertilidade Solo (%)" stroke={CHART.green} dot={false} strokeWidth={1.7} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Progresso Tecnológico (Ano 0 = 1,0×)" heightClass={chartHeightClass}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series} onClick={handleChartClick} margin={CHART_MARGIN}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                  <XAxis dataKey="year" type="number" domain={[0, 'dataMax']} allowDecimals={false} tick={{ fontSize: 10 }} />
                  <YAxis width={44} domain={[1, techDomainMax]} tick={{ fontSize: 10 }} tickFormatter={(v: number) => `${formatNum(v, 1)}×`} />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    labelFormatter={(l) => `Ano ${l}`}
                    formatter={(v: number) => [`${formatNum(v, 2)}×`, 'Tecnologia']}
                  />
                  <ReferenceLine x={viewYear} stroke={CHART.now} strokeWidth={1.5} />
                  <Line type="monotone" dataKey="technology" name="Tecnologia" stroke={CHART.blue} dot={false} strokeWidth={2} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>
        )}

        {subTab === 'culture' && (
          <div className={gridClass}>
            {currentMetrics && (
              <div className={isExpanded ? 'lg:col-span-2' : ''}>
                <PoliticalCompassCard currentMetrics={currentMetrics} />
              </div>
            )}
            {currentMetrics && (
              <div className={isExpanded ? 'lg:col-span-2' : ''}>
                <CausalXRayCard
                  currentMetrics={currentMetrics}
                  previousMetrics={previousMetrics}
                />
              </div>
            )}

            <ChartCard title="Espectro Esquerda ↔ Direita (−1 a +1)" heightClass={chartHeightClass}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series} onClick={handleChartClick} margin={CHART_MARGIN}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                  <XAxis dataKey="year" type="number" domain={[0, 'dataMax']} allowDecimals={false} tick={{ fontSize: 10 }} />
                  <YAxis width={42} domain={[-1, 1]} ticks={[-1, -0.5, 0, 0.5, 1]} tick={{ fontSize: 10 }} tickFormatter={(v: number) => formatNum(v, 1)} />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    labelFormatter={(l) => `Ano ${l}`}
                    formatter={(v: number, n: string) => [formatNum(v, 2), n]}
                  />
                  <Legend wrapperStyle={{ fontSize: '10px' }} />
                  <ReferenceLine y={0} stroke={CHART.muted} strokeDasharray="3 3" />
                  <ReferenceLine x={viewYear} stroke={CHART.now} strokeWidth={1.5} />
                  <Line type="monotone" dataKey="popEconAxis" name="População (Esq↔Dir)" stroke={CHART.blue} dot={false} strokeWidth={2} isAnimationActive={false} />
                  <Line type="monotone" dataKey="govEconAxis" name="Governo (Esq↔Dir)" stroke={CHART.orange} dot={false} strokeWidth={2} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Legitimidade Política (%) · Limiar de crise = 35%" heightClass={chartHeightClass}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series} onClick={handleChartClick} margin={CHART_MARGIN}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                  <XAxis dataKey="year" type="number" domain={[0, 'dataMax']} allowDecimals={false} tick={{ fontSize: 10 }} />
                  <YAxis width={44} domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tick={{ fontSize: 10 }} tickFormatter={(v: number) => `${v}%`} />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    labelFormatter={(l) => `Ano ${l}`}
                    formatter={(v: number) => [`${formatNum(v, 1)}%`, 'Legitimidade']}
                  />
                  <ReferenceLine y={35} stroke={CHART.vermilion} strokeDasharray="4 4" />
                  {milestones.map((m) => (
                    <ReferenceLine key={`leg-${m.year}`} x={m.year} stroke={m.color} strokeDasharray="2 2" strokeOpacity={0.4} />
                  ))}
                  <ReferenceLine x={viewYear} stroke={CHART.now} strokeWidth={1.5} />
                  <Line type="monotone" dataKey="legitimacyPct" name="Legitimidade (%)" stroke={CHART.blue} dot={false} strokeWidth={2} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Felicidade & Saúde Médias (0–100 pts)" heightClass={chartHeightClass}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series} onClick={handleChartClick} margin={CHART_MARGIN}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                  <XAxis dataKey="year" type="number" domain={[0, 'dataMax']} allowDecimals={false} tick={{ fontSize: 10 }} />
                  <YAxis width={44} domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tick={{ fontSize: 10 }} />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    labelFormatter={(l) => `Ano ${l}`}
                    formatter={(v: number, n: string) => [`${formatNum(v, 1)} pts`, n]}
                  />
                  <Legend wrapperStyle={{ fontSize: '10px' }} />
                  <ReferenceLine x={viewYear} stroke={CHART.now} strokeWidth={1.5} />
                  <Line type="monotone" dataKey="avgHappiness" name="Felicidade" stroke={CHART.blue} dot={false} strokeWidth={2} isAnimationActive={false} />
                  <Line type="monotone" dataKey="avgHealth" name="Saúde" stroke={CHART.green} dot={false} strokeWidth={2} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Escolaridade Média (0 a 5)" heightClass={chartHeightClass}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series} onClick={handleChartClick} margin={CHART_MARGIN}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                  <XAxis dataKey="year" type="number" domain={[0, 'dataMax']} allowDecimals={false} tick={{ fontSize: 10 }} />
                  <YAxis width={40} domain={[0, 5]} ticks={[0, 1, 2, 3, 4, 5]} tick={{ fontSize: 10 }} />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    labelFormatter={(l) => `Ano ${l}`}
                    formatter={(v: number) => [formatNum(v, 2), 'Escolaridade']}
                  />
                  <ReferenceLine x={viewYear} stroke={CHART.now} strokeWidth={1.5} />
                  <Line type="monotone" dataKey="avgEducation" name="Escolaridade" stroke={CHART.pink} dot={false} strokeWidth={2} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Fome Média (% da população)" heightClass={chartHeightClass}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series} onClick={handleChartClick} margin={CHART_MARGIN}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                  <XAxis dataKey="year" type="number" domain={[0, 'dataMax']} allowDecimals={false} tick={{ fontSize: 10 }} />
                  <YAxis
                    width={44}
                    domain={[0, hungerDomainMax]}
                    ticks={[0, hungerDomainMax * 0.25, hungerDomainMax * 0.5, hungerDomainMax * 0.75, hungerDomainMax]}
                    tick={{ fontSize: 10 }}
                    tickFormatter={(v: number) => `${Math.round(v)}%`}
                  />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    labelFormatter={(l) => `Ano ${l}`}
                    formatter={(v: number, n: string) => [`${formatNum(v, 1)}%`, n]}
                  />
                  <ReferenceLine x={viewYear} stroke={CHART.now} strokeWidth={1.5} />
                  <Line type="monotone" dataKey="avgHungerPct" name="Fome média (%)" stroke={CHART.vermilion} dot={false} strokeWidth={2} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Participação das Religiões (%)" heightClass={chartHeightClass}>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={series} onClick={handleChartClick} margin={CHART_MARGIN}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                  <XAxis dataKey="year" type="number" domain={[0, 'dataMax']} allowDecimals={false} tick={{ fontSize: 10 }} />
                  <YAxis
                    width={46}
                    domain={[0, 100]}
                    allowDataOverflow
                    ticks={[0, 25, 50, 75, 100]}
                    tick={{ fontSize: 10 }}
                    tickFormatter={(v: number) => `${v}%`}
                  />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    labelFormatter={(l) => `Ano ${l}`}
                    formatter={(v: number, n: string) => [`${formatNum(v, 1)}%`, n]}
                  />
                  <Legend wrapperStyle={{ fontSize: '10px' }} />
                  <ReferenceLine x={viewYear} stroke={CHART.now} strokeWidth={1.5} />
                  <Area type="monotone" dataKey="relCrist" stackId="1" name="Crist." stroke={CHART.blue} fill={CHART.blue} fillOpacity={0.6} isAnimationActive={false} />
                  <Area type="monotone" dataKey="relIslam" stackId="1" name="Islam." stroke={CHART.green} fill={CHART.green} fillOpacity={0.6} isAnimationActive={false} />
                  <Area type="monotone" dataKey="relHindu" stackId="1" name="Hindu" stroke={CHART.orange} fill={CHART.orange} fillOpacity={0.6} isAnimationActive={false} />
                  <Area type="monotone" dataKey="relBud" stackId="1" name="Bud." stroke={CHART.yellow} fill={CHART.yellow} fillOpacity={0.6} isAnimationActive={false} />
                  <Area type="monotone" dataKey="relNone" stackId="1" name="Sem rel." stroke={CHART.muted} fill={CHART.muted} fillOpacity={0.6} isAnimationActive={false} />
                  <Area type="monotone" dataKey="relOther" stackId="1" name="Outras" stroke={CHART.pink} fill={CHART.pink} fillOpacity={0.6} isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="5 Eixos de Valores Médios (−1 a +1)" heightClass={chartHeightClass}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series} onClick={handleChartClick} margin={CHART_MARGIN}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                  <XAxis dataKey="year" type="number" domain={[0, 'dataMax']} allowDecimals={false} tick={{ fontSize: 10 }} />
                  <YAxis width={42} domain={[-1, 1]} ticks={[-1, -0.5, 0, 0.5, 1]} tick={{ fontSize: 10 }} tickFormatter={(v: number) => formatNum(v, 1)} />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    labelFormatter={(l) => `Ano ${l}`}
                    formatter={(v: number, n: string) => [formatNum(v, 2), n]}
                  />
                  <Legend wrapperStyle={{ fontSize: '10px' }} />
                  <ReferenceLine y={0} stroke={CHART.muted} strokeDasharray="3 3" />
                  <ReferenceLine x={viewYear} stroke={CHART.now} strokeWidth={1.5} />
                  <Line type="monotone" dataKey="valAuthority" name="Autoridade" stroke={CHART.vermilion} dot={false} strokeWidth={1.7} isAnimationActive={false} />
                  <Line type="monotone" dataKey="valTradition" name="Tradição" stroke={CHART.orange} dot={false} strokeWidth={1.7} isAnimationActive={false} />
                  <Line type="monotone" dataKey="valCollectivism" name="Coletivismo" stroke={CHART.green} dot={false} strokeWidth={1.7} isAnimationActive={false} />
                  <Line type="monotone" dataKey="valNationalism" name="Nacionalismo" stroke={CHART.blue} dot={false} strokeWidth={1.7} isAnimationActive={false} />
                  <Line type="monotone" dataKey="valPragmatism" name="Pragmatismo" stroke={CHART.pink} dot={false} strokeWidth={1.7} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Religiosidade Média (%)" heightClass={chartHeightClass}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={series} onClick={handleChartClick} margin={CHART_MARGIN}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                  <XAxis dataKey="year" type="number" domain={[0, 'dataMax']} allowDecimals={false} tick={{ fontSize: 10 }} />
                  <YAxis width={44} domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tick={{ fontSize: 10 }} tickFormatter={(v: number) => `${v}%`} />
                  <Tooltip
                    contentStyle={TOOLTIP_STYLE}
                    labelFormatter={(l) => `Ano ${l}`}
                    formatter={(v: number) => [`${formatNum(v, 1)}%`, 'Religiosidade média']}
                  />
                  <ReferenceLine x={viewYear} stroke={CHART.now} strokeWidth={1.5} />
                  <Line type="monotone" dataKey="meanReligiosityPct" name="Religiosidade (%)" stroke={CHART.pink} dot={false} strokeWidth={2} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>
        )}

        {subTab === 'groups' && (
          <GroupComparisonPanel
            metrics={metrics}
            events={events}
            currentSnapshots={currentSnapshots}
            personsMetaMap={personsMetaMap}
            viewYear={viewYear}
            milestoneMode={milestoneMode}
            onSeekYear={onSeekYear}
          />
        )}
      </div>
    );
  };

  const renderSubTabs = (allowExpandButton: boolean) => (
    <div className="flex shrink-0 flex-nowrap items-center justify-between gap-1 border-b border-border bg-raised px-2.5 py-1.5 text-[11px] font-semibold">
      <div className="flex min-w-0 flex-nowrap items-center gap-0.5 overflow-x-auto" role="tablist" aria-label="Categorias de estatísticas">
        {(
          [
            ['demography', 'Demografia'],
            ['economy', 'Economia'],
            ['culture', 'Cultura & Pol.'],
            ['groups', 'Grupos'],
          ] as Array<[StatsSubTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={subTab === id}
            onClick={() => setSubTab(id)}
            className={`shrink-0 rounded-md px-2 py-1 text-[10px] transition ${
              subTab === id
                ? 'bg-accent text-on-accent'
                : 'text-on-accent hover:bg-border/70'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {allowExpandButton && (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          title="Expandir dashboard em tela ampla"
          aria-label="Expandir dashboard de estatísticas"
          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-[10px] font-semibold text-ink transition hover:bg-raised"
        >
          <Maximize2 className="h-3 w-3" />
          Expandir
        </button>
      )}
    </div>
  );

  return (
    <>
      <div className="flex h-full flex-col overflow-hidden">
        {renderSubTabs(true)}
        {renderDashboardContent(false)}
      </div>

      {expanded && (
        <Modal open={true} onClose={closeExpanded} labelledBy="expanded-stats-title" size="7xl" tall>
            <div className="flex items-center justify-between border-b border-border px-5 py-3">
              <div className="flex items-center gap-2">
                <h2
                  id="expanded-stats-title"
                  className="text-sm font-bold text-ink"
                >
                  Dashboard Completo de Estatísticas — Ano {viewYear}
                </h2>
                <span className="text-[11px] text-muted">
                  Clique em qualquer ponto dos gráficos para navegar no replay
                </span>
              </div>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                aria-label="Fechar dashboard expandido"
                className="rounded-lg p-1.5 text-muted transition hover:bg-raised hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {renderSubTabs(false)}
            {renderDashboardContent(true)}
          </Modal>
      )}
    </>
  );
};

const ChartCard: React.FC<{
  title: string;
  heightClass: string;
  children: React.ReactNode;
}> = ({ title, heightClass, children }) => (
  <div className="rounded-lg border border-border bg-surface p-3">
    <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink">
      {title}
    </h3>
    <div className={`${heightClass} w-full tabular-nums`}>{children}</div>
  </div>
);
