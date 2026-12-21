import React, { useCallback, useMemo, useState } from 'react';
import type {
  PersonStaticMeta,
  PersonYearSnapshot,
  SimulationEvent,
  YearMetrics,
} from '../../../engine/types';
import {
  extractChartMilestones,
  type MilestoneFilterMode,
} from '../../utils/statsHelpers';
import { AgePyramidChart } from './AgePyramidChart';
import { CausalXRayCard } from './CausalXRayCard';
import { GroupComparisonPanel } from './GroupComparisonPanel';
import { PoliticalCompassCard } from './PoliticalCompassCard';
import { ExpandedStatsModal } from './ExpandedStatsModal';
import { buildStatsRows } from './statsSeries';
import { StatsTabs, type StatsSubTab } from './StatsTabs';
import { type MetricChartConfig, MetricLineChart } from './MetricLineChart';
import {
  CULTURE_CHARTS,
  DEMOGRAPHY_CHARTS,
  ECONOMY_CHARTS,
  RELIGIOSITY_CHART,
  VALUE_AXIS_CHARTS,
} from './statsCharts';

interface FullStatsPanelProps {
  metrics: YearMetrics[];
  events: SimulationEvent[];
  currentSnapshots: PersonYearSnapshot[];
  personsMetaMap: Map<number, PersonStaticMeta>;
  viewYear: number;
  onSeekYear: (year: number) => void;
}

type WindowYears = 50 | 100 | 0;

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
  const [windowYears, setWindowYears] = useState<WindowYears>(0);
  const [expanded, setExpanded] = useState(false);
  const closeExpanded = useCallback(() => setExpanded(false), []);

  const milestones = useMemo(
    () => extractChartMilestones(events, milestoneMode),
    [events, milestoneMode]
  );

  const series = useMemo(() => buildStatsRows(metrics), [metrics]);

  const maxSeriesYear = series.length > 0 ? series[series.length - 1]!.year : 0;
  const windowed = useMemo(
    () => (windowYears === 0 ? series : series.filter((r) => r.year >= maxSeriesYear - windowYears)),
    [series, windowYears, maxSeriesYear]
  );

  const currentMetrics = metrics[viewYear] ?? metrics[metrics.length - 1] ?? null;
  const previousMetrics = viewYear > 0 ? (metrics[viewYear - 1] ?? null) : null;

  if (series.length === 0) {
    return <div className="p-4 text-[13px] text-muted">Aguardando métricas...</div>;
  }

  const smallPopulation = currentMetrics !== null && currentMetrics.population < 50;

  const renderChart = (config: MetricChartConfig, heightClass: string, compact = false) => (
    <MetricLineChart
      key={config.id}
      config={config}
      rows={windowed}
      viewYear={viewYear}
      milestones={milestones}
      onSeekYear={onSeekYear}
      heightClass={heightClass}
      compact={compact}
    />
  );

  const renderDashboardContent = (isExpanded: boolean) => {
    const chartHeightClass = isExpanded ? 'h-56' : 'h-48';
    const gridClass = isExpanded ? 'grid grid-cols-1 gap-3 lg:grid-cols-2' : 'space-y-3';

    return (
      <div className="flex-1 space-y-3 overflow-y-auto p-3 text-[13px]">
        {/* Controls bar: milestones filter + click-to-seek hint */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-raised px-2.5 py-1.5 text-[13px] text-muted">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold uppercase tracking-wider">Marcos:</span>
            {(
              [
                ['none', 'Nenhum'],
                ['major', 'Crises e regimes'],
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
                    : 'bg-surface text-muted ring-1 ring-border hover:bg-raised'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div role="group" aria-label="Janela de anos" className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold uppercase tracking-wider">Janela:</span>
            {(
              [
                [50, '50 anos'],
                [100, '100 anos'],
                [0, 'Tudo'],
              ] as Array<[WindowYears, string]>
            ).map(([w, label]) => (
              <button
                key={w}
                type="button"
                aria-pressed={windowYears === w}
                onClick={() => setWindowYears(w)}
                className={`rounded px-1.5 py-0.5 font-medium transition ${
                  windowYears === w
                    ? 'bg-accent text-on-accent'
                    : 'bg-surface text-muted ring-1 ring-border hover:bg-raised'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-muted" /> Ano atual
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

        {smallPopulation && (
          <p role="status" className="rounded-lg border border-warn/40 bg-warn/10 px-2.5 py-1.5 text-[13px] text-ink">
            Indicadores instáveis com população pequena: com menos de 50 habitantes, um nascimento ou uma morte muda o número.
          </p>
        )}

        {subTab === 'demography' && (
          <div className={gridClass}>
            <AgePyramidChart
              snapshots={currentSnapshots}
              metaMap={personsMetaMap}
              viewYear={viewYear}
            />
            {DEMOGRAPHY_CHARTS.map((config) => renderChart(config, chartHeightClass))}
          </div>
        )}

        {subTab === 'economy' && <div className={gridClass}>{ECONOMY_CHARTS.map((config) => renderChart(config, chartHeightClass))}</div>}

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

            {CULTURE_CHARTS.map((config) => renderChart(config, chartHeightClass))}

            <section className={`space-y-1.5 ${isExpanded ? 'lg:col-span-2' : ''}`} aria-label="Valores médios da sociedade">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-ink">Valores médios (−1 a +1)</h3>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
                {VALUE_AXIS_CHARTS.map((config) => renderChart(config, 'h-28', true))}
              </div>
            </section>

            {renderChart(RELIGIOSITY_CHART, chartHeightClass)}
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

  return (
    <>
      <div className="flex h-full flex-col overflow-hidden">
        <StatsTabs subTab={subTab} onChange={setSubTab} onExpand={() => setExpanded(true)} />
        {renderDashboardContent(false)}
      </div>

      {expanded && (
        <ExpandedStatsModal viewYear={viewYear} onClose={closeExpanded}>
          <StatsTabs subTab={subTab} onChange={setSubTab} />
          {renderDashboardContent(true)}
        </ExpandedStatsModal>
      )}
    </>
  );
};
