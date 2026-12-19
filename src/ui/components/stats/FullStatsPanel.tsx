import { Maximize2, X } from 'lucide-react';
import React, { useCallback, useMemo, useState } from 'react';
import type {
  PersonStaticMeta,
  PersonYearSnapshot,
  SimulationEvent,
  YearMetrics,
} from '../../../engine/types';
import { roundTo } from '../../utils/format';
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
import { type MetricChartConfig, MetricLineChart, type StatsRow } from './MetricLineChart';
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

type StatsSubTab = 'demography' | 'economy' | 'culture' | 'groups';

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

  const series = useMemo((): StatsRow[] => {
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

      const unemploymentPct = roundTo((m.unemploymentRate * 100), 1);
      const informalPct = roundTo((m.informalShare * 100), 1);
      const priceIndex = roundTo(m.priceIndex, 2);
      const avgHungerPct = roundTo((m.avgHunger * 100), 1);
      const technology = roundTo(m.technology, 2);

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
        tfr: roundTo(m.totalFertilityRate, 2),
        infantMortalityRate: Math.round(m.infantMortalityRate * 10) / 10,
        prematureDeaths: m.prematureDeaths ?? null,
        dependencyPer100: m.dependencyRatio != null ? roundTo(m.dependencyRatio * 100, 0) : null,
        gdpPerCapita: Math.round(m.gdpPerCapita),
        priceIndex,
        incomeGini: roundTo(m.incomeGini, 3),
        wealthGini: roundTo(m.wealthGini, 3),
        povExtremePct: povShares[0]!,
        povModeratePct: povShares[1]!,
        povMiddlePct: povShares[2]!,
        povHighPct: povShares[3]!,
        unemploymentPct,
        informalPct,
        technology,
        environmentHealth: roundTo(m.environmentHealth, 1),
        soilFertilityPct: roundTo((m.soilFertility * 100), 1),
        avgHealth: roundTo(m.avgHealth, 1),
        avgHappiness: roundTo(m.avgHappiness, 1),
        avgEducation: roundTo(m.avgEducation, 2),
        avgHungerPct,
        homelessCount: m.homelessCount,
        legitimacyPct: roundTo((m.legitimacy * 100), 1),
        relCrist: relShares[0]!,
        relIslam: relShares[1]!,
        relHindu: relShares[2]!,
        relBud: relShares[3]!,
        relNone: relShares[4]!,
        relOther: relShares[5]!,
        valAuthority: roundTo(m.meanValues.authority, 2),
        valTradition: roundTo(m.meanValues.tradition, 2),
        valCollectivism: roundTo(m.meanValues.collectivism, 2),
        valNationalism: roundTo(m.meanValues.nationalism, 2),
        valPragmatism: roundTo(m.meanValues.pragmatism, 2),
        meanReligiosityPct: roundTo((m.meanReligiosity * 100), 1),
        popEconAxis: roundTo(m.politicalSpectrum.populationEconomicMean, 2),
        govEconAxis: roundTo(m.politicalSpectrum.governmentEconomicAxis, 2),
        polarizationPct: Math.round(m.politicalSpectrum.polarizationIndex * 100),
      };
    });

    return rows;
  }, [metrics]);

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

  const renderSubTabs = (allowExpandButton: boolean) => (
    <div className="flex shrink-0 flex-nowrap items-center justify-between gap-1 border-b border-border bg-raised px-2.5 py-1.5 text-[13px] font-semibold">
      <div className="flex min-w-0 flex-nowrap items-center gap-0.5 overflow-x-auto" role="tablist" aria-label="Categorias de estatísticas">
        {(
          [
            ['demography', 'Demografia'],
            ['economy', 'Economia'],
            ['culture', 'Cultura e política'],
            ['groups', 'Grupos'],
          ] as Array<[StatsSubTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={subTab === id}
            onClick={() => setSubTab(id)}
            className={`shrink-0 rounded-md px-2 py-1 text-[13px] transition ${
              subTab === id
                ? 'bg-accent text-on-accent'
                : 'text-muted hover:bg-border/70'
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
          title="Expandir os gráficos em tela ampla"
          aria-label="Expandir os gráficos"
          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-[13px] font-semibold text-ink transition hover:bg-raised"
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
                  Gráficos completos — ano {viewYear}
                </h2>
                <span className="text-[13px] text-muted">
                  Clique em qualquer ponto dos gráficos para navegar no replay
                </span>
              </div>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                aria-label="Fechar os gráficos expandidos"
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
