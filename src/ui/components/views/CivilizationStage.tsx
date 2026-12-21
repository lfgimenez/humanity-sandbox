import { HelpCircle, X } from 'lucide-react';
import React, { useId, useMemo, useState } from 'react';
import type { YearLedger } from '../../../engine/ledger';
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
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useLedgers } from '../../hooks/useLedgers';
import { useThrottledValue } from '../../hooks/useThrottledValue';
import { panelId, Tabs, tabId } from '../../primitives/Tabs';
import { DistrictMap } from '../../stage/DistrictMap';
import {
  HEATMAP_MODE_LABELS,
  type HeatmapMode,
  legendItemsFor,
  MAP_COLOR_MODE_LABELS,
  type MapColorMode,
} from '../../utils/colors';
import { CityMapCanvas } from '../CityMapCanvas';
import { FullStatsPanel } from '../stats/FullStatsPanel';
import { LedgerPanel } from '../stats/LedgerPanel';
import { CivilizationRiverView } from './CivilizationRiverView';
import { IsometricDioramaView } from './IsometricDioramaView';
import { LivingHubsView } from './LivingHubsView';
import { computeIncomeColorContext } from './viewDataHelpers';

export type StageViewMode = 'city' | 'hubs' | 'river' | 'charts' | 'ledger';
export type CityViewMode = 'districts' | 'diorama' | 'map';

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
  governmentNamePt?: string;
  compact?: boolean;
  /** Esconde a barra de visões: quem usa o palco duas vezes mostra um seletor só (D-09). */
  hideBar?: boolean;
  /** Vista da cidade controlada de fora. Sem isso, o palco guarda a sua. */
  cityMode?: CityViewMode;
  onChangeCityMode?: (mode: CityViewMode) => void;
  onOpenSummary?: () => void;
  /** F-03: lê os livros-razão anuais do motor. Sem isso a aba Economia não aparece. */
  loadLedgers?: () => Promise<YearLedger[]>;
  /** Muda quando a simulação recomeça, para a aba Economia buscar de novo. */
  ledgerKey?: string;
}

export const VIEW_TABS: Array<{ id: StageViewMode; label: string; hint: string }> = [
  { id: 'city', label: 'Cidade', hint: 'Cada ponto é um habitante' },
  { id: 'hubs', label: 'Fluxos', hint: 'Quem migra para onde' },
  { id: 'river', label: 'Séculos', hint: 'Como a sociedade mudou' },
  { id: 'charts', label: 'Gráficos', hint: 'Os números ano a ano' },
  { id: 'ledger', label: 'Economia', hint: 'Para onde vai o dinheiro, ano a ano' },
];

export const CITY_MODES: Array<{ id: CityViewMode; label: string; hint: string }> = [
  { id: 'districts', label: 'Distritos', hint: 'Cada ponto é um habitante' },
  { id: 'diorama', label: 'Vista 3D', hint: 'Veja a cidade crescer' },
  { id: 'map', label: 'Mapa', hint: 'Cada habitante no mapa' },
];

const FOOTER_HINTS: Record<StageViewMode, string> = {
  city: 'Clique em um habitante para acompanhar a vida dele',
  hubs: 'Quem migra para onde. Clique em um núcleo ou personagem.',
  river: 'Como a sociedade mudou. Clique em um ano para voltar a ele.',
  charts: 'Os números ano a ano. Clique em um gráfico para ir ao ano.',
  ledger: 'Para onde vai o dinheiro, ano a ano.',
};

const CivilizationStageImpl: React.FC<CivilizationStageProps> = ({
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
  governmentNamePt = '',
  compact = false,
  hideBar = false,
  cityMode: cityModeProp,
  onChangeCityMode,
  onOpenSummary,
  loadLedgers,
  ledgerKey = '',
}) => {
  const base = useId();
  const [legendOpen, setLegendOpen] = useState(false);
  const phone = useMediaQuery('(max-width: 639px)');
  // D-14: os gráficos pesados atualizam a 4 Hz enquanto a simulação toca.
  const statsMetrics = useThrottledValue(metrics, 250, isPlaying);
  const statsYear = useThrottledValue(viewYear, 250, isPlaying);
  const [cityModeState, setCityModeState] = useState<CityViewMode>('districts');
  const cityMode = cityModeProp ?? cityModeState;
  const setCityMode = onChangeCityMode ?? setCityModeState;

  const currentMetrics = metrics[viewYear] ?? metrics[metrics.length - 1] ?? null;
  const incomeContext = useMemo(() => computeIncomeColorContext(snapshots, city), [snapshots, city]);
  const legendItems = useMemo(() => legendItemsFor(colorMode, incomeContext), [colorMode, incomeContext]);

  const tabs = VIEW_TABS.filter((t) => (!compact || (t.id !== 'charts' && t.id !== 'ledger')) && (t.id !== 'ledger' || loadLedgers));
  const view: StageViewMode =
    (compact && (activeView === 'charts' || activeView === 'ledger')) || (activeView === 'ledger' && !loadLedgers)
      ? 'city'
      : activeView;
  const ledgerState = useLedgers(loadLedgers, view === 'ledger', !isPlaying, maxYear, ledgerKey);
  const showLens = !compact && (view === 'city' || view === 'hubs');
  const showFooter = view !== 'charts' && view !== 'river' && view !== 'ledger' && !compact;

  return (
    <div className="relative flex h-full min-h-0 flex-col overflow-hidden rounded-card border border-border bg-surface">
      {!hideBar && (
        <>
      {/* Uma barra só: visões à esquerda, lente à direita (D-05) */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-border px-3 py-2">
        <Tabs<StageViewMode>
          idBase={base}
          ariaLabel="Visões do palco"
          variant="pill"
          size={phone ? 'touch' : 'md'}
          value={view}
          onChange={onChangeView}
          items={tabs.map((t) => ({ id: t.id, label: t.label }))}
          className="max-sm:max-w-full max-sm:overflow-x-auto scroll-hide"
        />
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 max-sm:w-full max-sm:flex-nowrap max-sm:justify-between">
          {view === 'city' && (
            <div role="group" aria-label="Vista da cidade" className="flex rounded-control border border-border p-0.5">
              {CITY_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={cityMode === m.id}
                  title={m.hint}
                  onClick={() => setCityMode(m.id)}
                  className={`min-h-8 rounded-[4px] px-2.5 text-[12px] transition max-sm:min-h-11 ${
                    cityMode === m.id ? 'bg-raised font-semibold text-ink' : 'text-muted hover:text-ink'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          )}
          {showLens && (
            <label className="flex items-center gap-2">
              <span className="label max-sm:sr-only">Lente</span>
              <select
                value={colorMode}
                onChange={(e) => onChangeColorMode(e.target.value as MapColorMode)}
                className="min-h-8 rounded-control border border-control bg-surface px-2 text-[13px] text-ink max-sm:min-h-11"
              >
                {(Object.keys(MAP_COLOR_MODE_LABELS) as MapColorMode[]).map((m) => (
                  <option key={m} value={m}>
                    {MAP_COLOR_MODE_LABELS[m]}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </div>
        </>
      )}

      <div
        id={panelId(base, view)}
        role="tabpanel"
        aria-labelledby={tabId(base, view)}
        className="relative min-h-0 flex-1"
      >
        {view === 'city' && (
          <>
            {cityMode === 'districts' && (
              <DistrictMap
                city={city}
                snapshots={snapshots}
                personsMetaMap={personsMetaMap}
                colorMode={colorMode}
                incomeContext={incomeContext}
                selectedPersonId={selectedPersonId}
                activeRulerPersonId={activeRulerPersonId}
                governmentNamePt={governmentNamePt}
                viewYear={viewYear}
                onSelectPerson={onSelectPerson}
              />
            )}
            {cityMode === 'diorama' && (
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
            {cityMode === 'map' && (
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
            )}
          </>
        )}

        {view === 'hubs' && (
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

        {view === 'river' && (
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

        {view === 'charts' && (
          <div className="h-full overflow-hidden">
            <FullStatsPanel
              metrics={statsMetrics}
              events={events}
              currentSnapshots={snapshots}
              personsMetaMap={personsMetaMap}
              viewYear={statsYear}
              onSeekYear={onSeekYear}
            />
          </div>
        )}

        {view === 'ledger' && (
          <LedgerPanel
            ledgers={ledgerState.ledgers}
            loading={ledgerState.loading}
            error={ledgerState.error}
            viewYear={viewYear}
            isPlaying={isPlaying}
          />
        )}

        {legendOpen && <LegendPopover legendItems={legendItems} onClose={() => setLegendOpen(false)} />}
      </div>

      {showFooter && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-border bg-surface px-3.5 py-2 text-[13px]">
          <span className="hidden text-muted xl:inline">{FOOTER_HINTS[view]}</span>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="label max-sm:w-full">{MAP_COLOR_MODE_LABELS[colorMode]}</span>
            {legendItems.map((item) => (
              <span key={item.label} className="inline-flex items-center gap-1.5 text-muted">
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-pill"
                  style={{ backgroundColor: item.color }}
                />
                {item.label}
              </span>
            ))}
            {heatmapMode !== 'none' && cityMode === 'map' && view === 'city' && (
              <span className="text-muted">{HEATMAP_MODE_LABELS[heatmapMode]}</span>
            )}
            <button
              type="button"
              onClick={() => setLegendOpen((v) => !v)}
              aria-pressed={legendOpen}
              title="Guia de símbolos, cores e balões"
              className="inline-flex min-h-11 items-center gap-1 rounded-control px-1.5 text-muted transition hover:bg-raised hover:text-ink sm:min-h-8"
            >
              <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
              Guia
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

const LegendPopover: React.FC<{
  legendItems: Array<{ label: string; color: string }>;
  onClose: () => void;
}> = ({ legendItems, onClose }) => (
  <div className="absolute right-3 top-3 z-40 w-72 rounded-card border border-border bg-surface/95 p-3 text-[13px] shadow-2xl backdrop-blur-xs">
    <div className="mb-2 flex items-center justify-between">
      <span className="font-semibold text-ink">Guia de símbolos e lentes</span>
      <button
        type="button"
        onClick={onClose}
        aria-label="Fechar guia"
        className="flex min-h-8 min-w-8 items-center justify-center rounded-control text-muted hover:bg-raised"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>

    <div className="space-y-2 text-ink">
      <div>
        <div className="label mb-1">Escala de cor ativa</div>
        <div className="flex flex-wrap gap-2">
          {legendItems.map((it) => (
            <span key={it.label} className="inline-flex items-center gap-1 text-[13px]">
              <span className="h-2.5 w-2.5 rounded-pill" style={{ backgroundColor: it.color }} />
              {it.label}
            </span>
          ))}
        </div>
      </div>

      <div className="border-t border-border pt-2">
        <div className="label mb-1">Marcadores de cidadãos e desafios</div>
        <ul className="space-y-1 text-[13px]">
          <li><strong>Coroa dourada:</strong> chefe de Estado ou governante atual</li>
          <li><strong>Anel branco ou dourado:</strong> pessoa selecionada ou acompanhada</li>
          <li><strong>Ponto menor:</strong> criança</li>
          <li><strong>Linha rosa:</strong> casal</li>
          <li><strong>Balão + (azul):</strong> mobilizado coletivamente</li>
          <li><strong>Balão P (âmbar):</strong> busca abrigo ou reserva privada</li>
          <li><strong>Balão ✦ (violeta):</strong> resposta espiritual ou de fé</li>
          <li><strong>Balão ! (rosa) ou ⌂:</strong> protesto, fome severa ou sem-teto</li>
        </ul>
      </div>
    </div>
  </div>
);

/** D-14: a casca só redesenha quando uma prop muda. */
export const CivilizationStage = React.memo(CivilizationStageImpl);
