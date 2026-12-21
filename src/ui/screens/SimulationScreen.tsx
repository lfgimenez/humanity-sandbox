import React from 'react';
import type { ScenarioScoreResult } from '../../engine/types';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { LeadersLineagesPanel } from '../components/LeadersLineagesPanel';
import { PersonPanel } from '../components/PersonPanel';
import { CivilizationStage, type StageViewMode } from '../components/views/CivilizationStage';
import type { NarrativeController } from '../hooks/useNarrative';
import type { useSimulation } from '../hooks/useSimulation';
import { IndicatorStrip } from '../layout/IndicatorStrip';
import { PeopleTab } from '../reading/PeopleTab';
import { ReadingPanel, type ReadingTab } from '../reading/ReadingPanel';
import { Transport } from '../transport/Transport';
import type { HeatmapMode, MapColorMode } from '../utils/colors';

export interface SimulationScreenProps {
  sim: ReturnType<typeof useSimulation>;
  score: ScenarioScoreResult | null;
  narrative: NarrativeController;
  darkTheme: boolean;
  stageView: StageViewMode;
  onChangeStageView: (view: StageViewMode) => void;
  readingTab: ReadingTab;
  onChangeReadingTab: (tab: ReadingTab) => void;
  colorMode: MapColorMode;
  onChangeColorMode: (mode: MapColorMode) => void;
  heatmapMode: HeatmapMode;
  onChangeHeatmapMode: (mode: HeatmapMode) => void;
  pauseOnMajorEvent: boolean;
  onTogglePauseOnMajorEvent: () => void;
  onSelectPerson: (id: number) => void;
  onOpenSummary: () => void;
  onOpenCompare: () => void;
  onReset: () => void;
}

/** Tela Simular: faixa de indicadores, palco, painel de leitura e transporte (D-16). */
export const SimulationScreen: React.FC<SimulationScreenProps> = ({
  sim,
  score,
  narrative,
  darkTheme,
  stageView,
  onChangeStageView,
  readingTab,
  onChangeReadingTab,
  colorMode,
  onChangeColorMode,
  heatmapMode,
  onChangeHeatmapMode,
  pauseOnMajorEvent,
  onTogglePauseOnMajorEvent,
  onSelectPerson,
  onOpenSummary,
  onOpenCompare,
  onReset,
}) => (
  <>
  <ErrorBoundary regionLabel="estatísticas">
    <IndicatorStrip
      metrics={sim.metrics}
      currentMetrics={sim.currentMetrics}
      viewYear={sim.viewYear}
      score={score}
      onOpenScore={() => onChangeReadingTab('score')}
    />
  </ErrorBoundary>

    {/* Main Civilization Stage + Contextual Inspector */}
    <main className="grid min-h-0 flex-1 grid-cols-1 gap-3 p-3 pb-[84px] lg:grid-cols-12 lg:pb-3">
      <h1 className="sr-only">Simular: {sim.scenario.namePt}</h1>
      <section className="h-[62dvh] min-h-[320px] sm:h-[55dvh] lg:h-auto lg:min-h-[340px] lg:col-span-7 xl:col-span-8">
        <ErrorBoundary regionLabel="palco">
          <CivilizationStage
            activeView={stageView}
            onChangeView={onChangeStageView}
            city={sim.city}
            snapshots={sim.currentSnapshots}
            personsMetaMap={sim.personsMetaMap}
            metrics={sim.metrics}
            events={sim.events}
            selectedPersonId={sim.selectedPersonId}
            pinnedIds={sim.pinnedIds}
            followPersonId={sim.followPersonId}
            isPlaying={sim.isPlaying}
            darkTheme={darkTheme}
            colorMode={colorMode}
            onChangeColorMode={onChangeColorMode}
            heatmapMode={heatmapMode}
            onChangeHeatmapMode={onChangeHeatmapMode}
            onSelectPerson={onSelectPerson}
            onSeekYear={(y) => {
              sim.setIsPlaying(false);
              void sim.seekYear(y);
            }}
            civilizationEnded={sim.civilizationEnded}
            viewYear={sim.viewYear}
            maxYear={sim.maxYear}
            endYear={sim.endYear}
            activeChallenges={sim.currentMetrics?.activeChallenges}
            activeRulerPersonId={sim.activeRuler?.personId ?? null}
            activeEventTypes={sim.currentMetrics?.activeEventTypes}
            opinionLeaders={sim.currentMetrics?.opinionLeaders}
            governmentNamePt={sim.activeGovernment.namePt}
            onOpenSummary={onOpenSummary}
            loadLedgers={sim.loadLedgers}
            ledgerKey={`${sim.scenario.id}:${sim.scenario.seed}:${sim.stateRevision}`}
          />
        </ErrorBoundary>
      </section>

      <div className="-mt-3.5 flex h-[460px] min-w-0 flex-col lg:col-span-5 lg:mt-0 lg:h-auto lg:min-h-0 xl:col-span-4">
        <ErrorBoundary regionLabel="painel">
          <ReadingPanel
            tab={readingTab}
            onChangeTab={onChangeReadingTab}
            scenario={sim.scenario}
            metrics={sim.metrics}
            currentMetrics={sim.currentMetrics}
            events={sim.events}
            viewYear={sim.viewYear}
            isPlaying={sim.isPlaying}
            score={score}
            onOpenCompare={onOpenCompare}
            onSeekYear={(y) => {
              sim.setIsPlaying(false);
              void sim.seekYear(y);
            }}
            people={
              <PeopleTab
                person={
                  <PersonPanel
                    snapshots={sim.currentSnapshots}
                    personsMetaMap={sim.personsMetaMap}
                    selectedPersonId={sim.selectedPersonId}
                    selectedDetails={sim.selectedDetails}
                    pinnedIds={sim.pinnedIds}
                    followPersonId={sim.followPersonId}
                    viewYear={sim.viewYear}
                    metrics={sim.metrics}
                    allEvents={sim.events}
                    latestYear={sim.maxYear}
                    loadPrivateFaith={sim.loadPrivateFaith}
                    activeGovernmentNamePt={sim.activeGovernment.namePt}
                    activeEconomyNamePt={sim.activeEconomy.namePt}
                    isPlaying={sim.isPlaying}
                    narrative={narrative}
                    onOpenNarrativeConfig={onOpenSummary}
                    onSelectPerson={onSelectPerson}
                    onTogglePin={sim.togglePinPerson}
                    onToggleFollow={sim.toggleFollowPerson}
                    onSeekYear={(y) => {
                      sim.setIsPlaying(false);
                      void sim.seekYear(y);
                    }}
                  />
                }
                lineages={
                  <LeadersLineagesPanel
                    currentMetrics={sim.currentMetrics}
                    activeRuler={sim.activeRuler}
                    lineageReport={sim.lineageReport}
                    maxYear={sim.maxYear}
                    onRefreshLineages={() => void sim.refreshLineages()}
                    onSelectPerson={onSelectPerson}
                  />
                }
              />
            }
          />
        </ErrorBoundary>
      </div>
    </main>

    <Transport
      viewYear={sim.viewYear}
      maxYear={sim.maxYear}
      durationYears={sim.scenario.durationYears}
      isPlaying={sim.isPlaying}
      speed={sim.speed}
      civilizationEnded={sim.civilizationEnded}
      endYear={sim.endYear}
      endCause={sim.endCause}
      events={sim.events}
      metrics={sim.metrics}
      pauseOnMajorEvent={pauseOnMajorEvent}
      onTogglePauseOnMajorEvent={onTogglePauseOnMajorEvent}
      onTogglePlay={() => sim.setIsPlaying((p) => !p)}
      onChangeSpeed={sim.setSpeed}
      onStepBy={(n) => {
        sim.setIsPlaying(false);
        void sim.stepBy(n);
      }}
      onSeekYear={(y) => {
        sim.setIsPlaying(false);
        void sim.seekYear(y);
      }}
      onReset={onReset}
      onExtendHorizon={() =>
        void sim.updateDurationYears(Math.min(2000, sim.scenario.durationYears + 50))
      }
    />
  </>
);
