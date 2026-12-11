import { Activity, HelpCircle, Layers, Map as MapIcon, Mountain, X } from 'lucide-react';
import React, { useMemo, useState } from 'react';
import type {
  ActiveChallengeState,
  CityState,
  GlobalEventType,
  OpinionLeaderSummary,
  PersonStaticMeta,
  PersonYearSnapshot,
  SimulationEvent,
  YearMetrics,
} from '../../../engine/types';
import {
  getLegendItems,
  HEATMAP_MODE_LABELS,
  type HeatmapMode,
  MAP_COLOR_MODE_LABELS,
  type MapColorMode,
} from '../../utils/colors';
import { CityMapCanvas } from '../CityMapCanvas';
import { CivilizationRiverView } from './CivilizationRiverView';
import { IsometricDioramaView } from './IsometricDioramaView';
import { LivingHubsView } from './LivingHubsView';
import { computeIncomeColorContext } from './viewDataHelpers';

export type StageViewMode = 'diorama' | 'hubs' | 'river' | 'map';

interface CivilizationStageProps {
  activeView: StageViewMode;
  onChangeView: (view: StageViewMode) => void;
  city: CityState | null;
  snapshots: PersonYearSnapshot[];
  personsMetaMap: Map<number, PersonStaticMeta>;
  metrics: YearMetrics[];
  events: SimulationEvent[];
  selectedPersonId: number | null;
  pinnedIds: number[];
  followPersonId: number | null;
  isPlaying: boolean;
  darkTheme: boolean;
  colorMode: MapColorMode;
  onChangeColorMode: (mode: MapColorMode) => void;
  heatmapMode: HeatmapMode;
  onChangeHeatmapMode: (mode: HeatmapMode) => void;
  colorblind: boolean;
  onToggleColorblind: () => void;
  onSelectPerson: (personId: number) => void;
  onSeekYear: (year: number) => void;
  civilizationEnded: boolean;
  viewYear: number;
  maxYear: number;
  endYear: number | null;
  activeChallenges?: ActiveChallengeState[];
  activeRulerPersonId?: number | null;
  activeEventTypes?: GlobalEventType[];
  opinionLeaders?: OpinionLeaderSummary[];
  compact?: boolean;
  onOpenSummary?: () => void;
}

const VIEW_OPTIONS: Array<{
  id: StageViewMode;
  label: string;
  hint: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'diorama',
    label: 'Diorama Vivo',
    hint: 'Conceito C · Cidade 2.5D evolutiva com brilho de densidade',
    icon: <Mountain className="h-3.5 w-3.5" />,
  },
  {
    id: 'hubs',
    label: 'Núcleos & Fluxos',
    hint: 'Conceito A · Distritos proporcionais e fluxos de migração',
    icon: <Activity className="h-3.5 w-3.5" />,
  },
  {
    id: 'river',
    label: 'Rio do Tempo',
    hint: 'Conceito B · Evolução histórica secular, mobilidade e décadas',
    icon: <Layers className="h-3.5 w-3.5" />,
  },
  {
    id: 'map',
    label: 'Mapa 2D',
    hint: 'Grade clássica corrigida (densidade automática acima de 260 hab.)',
    icon: <MapIcon className="h-3.5 w-3.5" />,
  },
];

export const CivilizationStage: React.FC<CivilizationStageProps> = ({
  activeView,
  onChangeView,
  city,
  snapshots,
  personsMetaMap,
  metrics,
  events,
  selectedPersonId,
  pinnedIds,
  followPersonId,
  isPlaying,
  darkTheme,
  colorMode,
  onChangeColorMode,
  heatmapMode,
  onChangeHeatmapMode,
  colorblind,
  onToggleColorblind,
  onSelectPerson,
  onSeekYear,
  civilizationEnded,
  viewYear,
  maxYear,
  endYear,
  activeChallenges = [],
  activeRulerPersonId = null,
  activeEventTypes = [],
  opinionLeaders = [],
  compact = false,
  onOpenSummary,
}) => {
  const [legendOpen, setLegendOpen] = useState(false);

  const currentMetrics = metrics[viewYear] ?? metrics[metrics.length - 1] ?? null;
  const incomeContext = useMemo(
    () => computeIncomeColorContext(snapshots, city),
    [snapshots, city]
  );
  const legendItems = useMemo(
    () => getLegendItems(colorMode, colorblind, incomeContext),
    [colorMode, colorblind, incomeContext]
  );

  // If the user selects the classic 2D Map, delegate directly so its built-in zoom/pan bar stays integrated
  if (activeView === 'map') {
    return (
      <div className="relative flex h-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <StageSwitcherHeader
          activeView={activeView}
          onChangeView={onChangeView}
          colorMode={colorMode}
          onChangeColorMode={onChangeColorMode}
          colorblind={colorblind}
          onToggleColorblind={onToggleColorblind}
          showColorSelector={false}
          legendOpen={legendOpen}
          onToggleLegend={() => setLegendOpen((v) => !v)}
          compact={compact}
        />
        <div className="relative min-h-0 flex-1">
          <CityMapCanvas
            city={city}
            snapshots={snapshots}
            personsMetaMap={personsMetaMap}
            selectedPersonId={selectedPersonId}
            pinnedIds={pinnedIds}
            followPersonId={followPersonId}
            isPlaying={isPlaying}
            darkTheme={darkTheme}
            colorMode={colorMode}
            onChangeColorMode={onChangeColorMode}
            heatmapMode={heatmapMode}
            onChangeHeatmapMode={onChangeHeatmapMode}
            colorblind={colorblind}
            onToggleColorblind={onToggleColorblind}
            onSelectPerson={onSelectPerson}
            civilizationEnded={civilizationEnded}
            viewYear={viewYear}
            endYear={endYear}
            activeChallenges={activeChallenges}
            activeRulerPersonId={activeRulerPersonId}
            activeEventTypes={activeEventTypes}
            onOpenSummary={onOpenSummary}
            borderless
          />
          {legendOpen && (
            <LegendPopover legendItems={legendItems} onClose={() => setLegendOpen(false)} />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex h-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <StageSwitcherHeader
        activeView={activeView}
        onChangeView={onChangeView}
        colorMode={colorMode}
        onChangeColorMode={onChangeColorMode}
        colorblind={colorblind}
        onToggleColorblind={onToggleColorblind}
        showColorSelector={activeView !== 'river'}
        legendOpen={legendOpen}
        onToggleLegend={() => setLegendOpen((v) => !v)}
        compact={compact}
      />

      <div className="relative min-h-0 flex-1">
        {activeView === 'diorama' && (
          <IsometricDioramaView
            city={city}
            snapshots={snapshots}
            personsMetaMap={personsMetaMap}
            events={events}
            currentMetrics={currentMetrics}
            selectedPersonId={selectedPersonId}
            pinnedIds={pinnedIds}
            isPlaying={isPlaying}
            darkTheme={darkTheme}
            colorMode={colorMode}
            colorblind={colorblind}
            viewYear={viewYear}
            activeChallenges={activeChallenges}
            activeRulerPersonId={activeRulerPersonId}
            activeEventTypes={activeEventTypes}
            opinionLeaders={opinionLeaders}
            compact={compact}
            onSelectPerson={onSelectPerson}
          />
        )}

        {activeView === 'hubs' && (
          <LivingHubsView
            city={city}
            snapshots={snapshots}
            personsMetaMap={personsMetaMap}
            events={events}
            currentMetrics={currentMetrics}
            selectedPersonId={selectedPersonId}
            pinnedIds={pinnedIds}
            isPlaying={isPlaying}
            darkTheme={darkTheme}
            colorMode={colorMode}
            colorblind={colorblind}
            viewYear={viewYear}
            activeChallenges={activeChallenges}
            activeRulerPersonId={activeRulerPersonId}
            activeEventTypes={activeEventTypes}
            opinionLeaders={opinionLeaders}
            compact={compact}
            onSelectPerson={onSelectPerson}
          />
        )}

        {activeView === 'river' && (
          <CivilizationRiverView
            metrics={metrics}
            events={events}
            viewYear={viewYear}
            maxYear={maxYear}
            darkTheme={darkTheme}
            colorblind={colorblind}
            compact={compact}
            onSeekYear={onSeekYear}
          />
        )}

        {/* Unified compact color legend strip for Diorama & Hubs */}
        {activeView !== 'river' && !compact && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-3 py-1 text-[10px] dark:border-slate-800 dark:bg-slate-950">
            <div className="flex flex-wrap items-center gap-3">
              {legendItems.map((item) => (
                <span key={item.label} className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
                  {item.label}
                </span>
              ))}
            </div>
            <span className="text-slate-500 dark:text-slate-400">
              {heatmapMode !== 'none' ? `${HEATMAP_MODE_LABELS[heatmapMode]} · ` : ''}
              Coroa: governante · Anel: acompanhado/sel. · Clique em ? para guia completo
            </span>
          </div>
        )}

        {legendOpen && (
          <LegendPopover legendItems={legendItems} onClose={() => setLegendOpen(false)} />
        )}
      </div>
    </div>
  );
};

const StageSwitcherHeader: React.FC<{
  activeView: StageViewMode;
  onChangeView: (v: StageViewMode) => void;
  colorMode: MapColorMode;
  onChangeColorMode: (m: MapColorMode) => void;
  colorblind: boolean;
  onToggleColorblind: () => void;
  showColorSelector: boolean;
  legendOpen: boolean;
  onToggleLegend: () => void;
  compact: boolean;
}> = ({
  activeView,
  onChangeView,
  colorMode,
  onChangeColorMode,
  colorblind,
  onToggleColorblind,
  showColorSelector,
  legendOpen,
  onToggleLegend,
  compact,
}) => (
  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/90 px-2.5 py-1.5 text-xs dark:border-slate-800 dark:bg-slate-950/80">
    <div
      role="tablist"
      aria-label="Alternar visualização da civilização"
      className="flex flex-wrap items-center gap-1"
    >
      {VIEW_OPTIONS.map((opt) => (
        <button
          key={opt.id}
          type="button"
          role="tab"
          aria-selected={activeView === opt.id}
          title={opt.hint}
          onClick={() => onChangeView(opt.id)}
          className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition ${
            activeView === opt.id
              ? 'bg-sky-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          {opt.icon}
          <span>{opt.label}</span>
        </button>
      ))}
    </div>

    {!compact && (
      <div className="flex flex-wrap items-center gap-1.5">
        {showColorSelector && (
          <label className="flex items-center gap-1 text-[11px]">
            <span className="text-slate-500 dark:text-slate-400">Lente:</span>
            <select
              value={colorMode}
              onChange={(e) => onChangeColorMode(e.target.value as MapColorMode)}
              className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {(Object.keys(MAP_COLOR_MODE_LABELS) as MapColorMode[]).map((m) => (
                <option key={m} value={m}>
                  {MAP_COLOR_MODE_LABELS[m]}
                </option>
              ))}
            </select>
          </label>
        )}

        <button
          type="button"
          onClick={onToggleColorblind}
          aria-pressed={colorblind}
          className={`rounded border px-2 py-0.5 text-[10px] font-semibold transition ${
            colorblind
              ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
              : 'border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          Daltônico
        </button>

        <button
          type="button"
          onClick={onToggleLegend}
          aria-pressed={legendOpen}
          title="Legenda completa de símbolos, cores e balões"
          aria-label="Abrir legenda completa"
          className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold transition ${
            legendOpen
              ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300'
              : 'border-slate-300 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
          }`}
        >
          <HelpCircle className="h-3 w-3" />
          <span>Legenda</span>
        </button>
      </div>
    )}
  </div>
);

const LegendPopover: React.FC<{
  legendItems: Array<{ label: string; color: string }>;
  onClose: () => void;
}> = ({ legendItems, onClose }) => (
  <div className="absolute right-3 top-3 z-40 w-72 rounded-xl border border-slate-300 bg-white/95 p-3 text-[11px] shadow-2xl backdrop-blur-xs dark:border-slate-700 dark:bg-slate-900/95">
    <div className="mb-2 flex items-center justify-between">
      <span className="font-bold text-slate-900 dark:text-white">Guia de Símbolos & Lentes</span>
      <button
        type="button"
        onClick={onClose}
        aria-label="Fechar legenda"
        className="rounded p-0.5 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>

    <div className="space-y-2 text-slate-700 dark:text-slate-300">
      <div>
        <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Escala de Cor Ativa
        </div>
        <div className="flex flex-wrap gap-2">
          {legendItems.map((it) => (
            <span key={it.label} className="inline-flex items-center gap-1 text-[10px]">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: it.color }} />
              {it.label}
            </span>
          ))}
        </div>
      </div>

      <div className="border-t border-slate-200 pt-2 dark:border-slate-800">
        <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Marcadores de Cidadãos & Desafios
        </div>
        <ul className="space-y-1 text-[10px]">
          <li><strong>Coroa dourada:</strong> Chefe de Estado / Governante atual</li>
          <li><strong>Anel branco/dourado:</strong> Pessoa selecionada ou acompanhada</li>
          <li><strong>Balão + (azul):</strong> Mobilizado coletivamente</li>
          <li><strong>Balão P (âmbar):</strong> Busca abrigo ou reserva privada</li>
          <li><strong>Balão ✦ (violeta):</strong> Resposta espiritual / fé</li>
          <li><strong>Balão ! (rosa) / ⌂:</strong> Protesto, fome severa ou sem-teto</li>
        </ul>
      </div>
    </div>
  </div>
);
