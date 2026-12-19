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
  legendItemsFor,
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
    () => legendItemsFor(colorMode, incomeContext),
    [colorMode, incomeContext]
  );

  // If the user selects the classic 2D Map, delegate directly so its built-in zoom/pan bar stays integrated
  if (activeView === 'map') {
    return (
      <div className="relative flex h-full flex-col overflow-hidden rounded-xl border border-border bg-surface">
        <StageSwitcherHeader
          activeView={activeView}
          onChangeView={onChangeView}
          colorMode={colorMode}
          onChangeColorMode={onChangeColorMode}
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
    <div className="relative flex h-full flex-col overflow-hidden rounded-xl border border-border bg-surface">
      <StageSwitcherHeader
        activeView={activeView}
        onChangeView={onChangeView}
        colorMode={colorMode}
        onChangeColorMode={onChangeColorMode}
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
            compact={compact}
            onSeekYear={onSeekYear}
          />
        )}

        {/* Unified compact color legend strip for Diorama & Hubs */}
        {activeView !== 'river' && !compact && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-raised px-3 py-1 text-[10px]">
            <div className="flex flex-wrap items-center gap-3">
              {legendItems.map((item) => (
                <span key={item.label} className="inline-flex items-center gap-1.5 text-ink">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
                  {item.label}
                </span>
              ))}
            </div>
            <span className="text-muted">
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
  showColorSelector: boolean;
  legendOpen: boolean;
  onToggleLegend: () => void;
  compact: boolean;
}> = ({
  activeView,
  onChangeView,
  colorMode,
  onChangeColorMode,
  showColorSelector,
  legendOpen,
  onToggleLegend,
  compact,
}) => (
  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-raised/90 px-2.5 py-1.5 text-xs">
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
              ? 'bg-accent text-on-accent shadow-xs'
              : 'text-on-accent hover:bg-border/70'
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
            <span className="text-muted">Lente:</span>
            <select
              value={colorMode}
              onChange={(e) => onChangeColorMode(e.target.value as MapColorMode)}
              className="rounded border border-border bg-surface px-2 py-0.5 text-[11px] font-medium text-ink"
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
          onClick={onToggleLegend}
          aria-pressed={legendOpen}
          title="Legenda completa de símbolos, cores e balões"
          aria-label="Abrir legenda completa"
          className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold transition ${
            legendOpen
              ? 'border-accent bg-accent/15 text-accent'
              : 'border-border text-muted hover:bg-raised'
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
  <div className="absolute right-3 top-3 z-40 w-72 rounded-xl border border-border bg-surface/95 p-3 text-[11px] shadow-2xl backdrop-blur-xs">
    <div className="mb-2 flex items-center justify-between">
      <span className="font-bold text-ink">Guia de Símbolos & Lentes</span>
      <button
        type="button"
        onClick={onClose}
        aria-label="Fechar legenda"
        className="rounded p-0.5 text-muted hover:bg-border"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>

    <div className="space-y-2 text-ink">
      <div>
        <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted">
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

      <div className="border-t border-border pt-2">
        <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted">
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
