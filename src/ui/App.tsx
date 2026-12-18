import { BarChart3, Crown, Newspaper, User } from 'lucide-react';
import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { AssumptionsModal } from './components/AssumptionsModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { EventsHighlightsPanel } from './components/EventsHighlightsPanel';
import { LeadersLineagesPanel } from './components/LeadersLineagesPanel';
import { NarrativeSummaryModal } from './components/NarrativeSummaryModal';
import { PersonPanel } from './components/PersonPanel';
import { ForkModal } from './components/scenarios/ForkModal';
import { LiveDecreesModal } from './components/scenarios/LiveDecreesModal';
import { ScenarioConfigModal } from './components/scenarios/ScenarioConfigModal';
import type { ForkComparatorSpec } from './components/scenarios/ScenarioComparatorView';
import { FullStatsPanel } from './components/stats/FullStatsPanel';
import { TimeControlBar } from './components/TimeControlBar';
import { type AppViewMode, TopBar } from './components/TopBar';
import { CivilizationStage, type StageViewMode } from './components/views/CivilizationStage';
import { useNarrative } from './hooks/useNarrative';
import { useSimulation } from './hooks/useSimulation';
import type { HeatmapMode, MapColorMode } from './utils/colors';

const ScenarioComparatorView = lazy(() =>
  import('./components/scenarios/ScenarioComparatorView').then((m) => ({
    default: m.ScenarioComparatorView,
  }))
);
const MonteCarloView = lazy(() =>
  import('./components/scenarios/MonteCarloView').then((m) => ({
    default: m.MonteCarloView,
  }))
);
const ChallengesModal = lazy(() =>
  import('./components/scenarios/ChallengesModal').then((m) => ({
    default: m.ChallengesModal,
  }))
);

type RightTab = 'person' | 'stats' | 'lineages' | 'events';

export const App: React.FC = () => {
  const sim = useSimulation();
  const [appMode, setAppMode] = useState<AppViewMode>('simulation');
  const [comparatorMounted, setComparatorMounted] = useState(false);
  const [stageView, setStageView] = useState<StageViewMode>('diorama');
  const [darkTheme, setDarkTheme] = useState(true);
  const [rightTab, setRightTab] = useState<RightTab>('person');
  const [colorMode, setColorMode] = useState<MapColorMode>('income');
  const [heatmapMode, setHeatmapMode] = useState<HeatmapMode>('none');
  const [colorblind, setColorblind] = useState(false);
  const [pauseOnMajorEvent, setPauseOnMajorEvent] = useState(false);
  const prevMaxYearRef = useRef(0);

  const [assumptionsOpen, setAssumptionsOpen] = useState(false);
  const [configOpen, setConfigOpen] = useState(false);
  const [decreesOpen, setDecreesOpen] = useState(false);
  const [challengesOpen, setChallengesOpen] = useState(false);
  const [narrativeOpen, setNarrativeOpen] = useState(false);
  const [narrativeRunNonce, setNarrativeRunNonce] = useState(0);
  const [forkOpen, setForkOpen] = useState(false);
  const [forkComparatorSpec, setForkComparatorSpec] = useState<ForkComparatorSpec | null>(null);

  const runKey = `${sim.scenario.id}:${sim.scenario.seed}:${narrativeRunNonce}:${sim.stateRevision}`;
  const narrative = useNarrative(runKey);

  // Auto-pause on severe global event or regime rupture when enabled
  useEffect(() => {
    const prevY = prevMaxYearRef.current;
    prevMaxYearRef.current = sim.maxYear;
    if (!pauseOnMajorEvent || !sim.isPlaying || sim.maxYear <= prevY) return;
    const hitMajor = sim.events.some(
      (e) =>
        e.year > prevY &&
        e.year <= sim.maxYear &&
        (e.type === 'global_event' || e.type === 'regime_change' || e.type === 'civilization_end')
    );
    if (hitMajor) {
      sim.setIsPlaying(false);
    }
  }, [pauseOnMajorEvent, sim]);

  const openNarrativeSummary = () => {
    sim.setIsPlaying(false);
    setNarrativeOpen(true);
    if (!sim.lineageReport || sim.lineageReport.year !== sim.maxYear) {
      void sim.refreshLineages();
    }
  };

  const scenarioReachedEnd =
    sim.civilizationEnded || (sim.maxYear > 0 && sim.maxYear >= sim.scenario.durationYears);

  const anyModalOpen =
    assumptionsOpen || configOpen || decreesOpen || challengesOpen || narrativeOpen || forkOpen;

  // Global keyboard shortcuts (Escape to close modals; Space / Arrows for playback)
  useEffect(() => {
    const horizonReached = sim.civilizationEnded || sim.maxYear >= sim.scenario.durationYears;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && anyModalOpen) {
        setAssumptionsOpen(false);
        setConfigOpen(false);
        setDecreesOpen(false);
        setChallengesOpen(false);
        setNarrativeOpen(false);
        setForkOpen(false);
        return;
      }

      if (anyModalOpen || appMode !== 'simulation') return;

      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable
      ) {
        return;
      }

      if (e.code === 'Space') {
        // Preserve native button/link activation when focused on a control
        if (tag === 'BUTTON' || tag === 'A') return;
        if (horizonReached && sim.viewYear >= sim.maxYear) return;
        e.preventDefault();
        sim.setIsPlaying((p) => !p);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        sim.setIsPlaying(false);
        if (sim.viewYear > 0) void sim.seekYear(sim.viewYear - 1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        sim.setIsPlaying(false);
        if (e.shiftKey) {
          if (!horizonReached) void sim.stepBy(10);
        } else if (sim.viewYear < sim.maxYear) {
          void sim.seekYear(sim.viewYear + 1);
        } else if (!horizonReached) {
          void sim.stepBy(1);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [anyModalOpen, appMode, sim]);

  const handleSelectPerson = (id: number) => {
    sim.setSelectedPersonId(id);
    setRightTab('person');
  };

  return (
    <div className={darkTheme ? 'dark min-h-screen lg:h-screen' : 'min-h-screen lg:h-screen'}>
      <div className="flex min-h-screen flex-col bg-slate-100 text-slate-900 dark:bg-slate-950 dark:text-slate-100 lg:h-screen lg:overflow-hidden">
        <TopBar
          appMode={appMode}
          onChangeAppMode={(m) => {
            sim.setIsPlaying(false);
            if (m === 'comparator') setComparatorMounted(true);
            setAppMode(m);
          }}
          scenario={sim.scenario}
          activeGovernment={sim.activeGovernment}
          activeEconomy={sim.activeEconomy}
          activeReligionPolicy={sim.activeReligionPolicy}
          currentMetrics={sim.currentMetrics}
          previousWindowMetrics={sim.metrics[Math.max(0, sim.viewYear - 10)] ?? null}
          viewYear={sim.viewYear}
          maxYear={sim.maxYear}
          darkTheme={darkTheme}
          onToggleTheme={() => setDarkTheme((d) => !d)}
          onSelectPreset={(id) => {
            setNarrativeRunNonce((n) => n + 1);
            void sim.selectScenarioPreset(id);
          }}
          onOpenConfig={() => setConfigOpen(true)}
          onOpenDecrees={() => setDecreesOpen(true)}
          onOpenChallenges={() => setChallengesOpen(true)}
          challengesCount={sim.scheduledChallenges.length}
          onOpenNarrative={openNarrativeSummary}
          onOpenAssumptions={() => setAssumptionsOpen(true)}
          hasGeminiKey={narrative.hasApiKey}
          highlightSummary={scenarioReachedEnd}
        />

        {sim.error && (
          <div className="bg-rose-600 px-4 py-1.5 text-xs font-medium text-white">
            Erro no motor: {sim.error}
          </div>
        )}

        {appMode === 'simulation' && (
          <>
            {/* Main Civilization Stage + Contextual Inspector */}
            <main className="grid min-h-0 flex-1 grid-cols-1 gap-3 p-3 lg:grid-cols-12">
              <section className="min-h-[340px] lg:col-span-7 xl:col-span-8">
                <ErrorBoundary regionLabel="palco">
                  <CivilizationStage
                    activeView={stageView}
                    onChangeView={setStageView}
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
                    onChangeColorMode={setColorMode}
                    heatmapMode={heatmapMode}
                    onChangeHeatmapMode={setHeatmapMode}
                    colorblind={colorblind}
                    onToggleColorblind={() => setColorblind((c) => !c)}
                    onSelectPerson={handleSelectPerson}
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
                    onOpenSummary={openNarrativeSummary}
                  />
                </ErrorBoundary>
              </section>

              <aside className="flex min-h-[540px] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:col-span-5 lg:min-h-0 xl:col-span-4">
                <ErrorBoundary regionLabel="painel">
                  <nav
                    role="tablist"
                    aria-label="Painéis de inspeção"
                    className="grid grid-cols-4 border-b border-slate-200 text-[11px] font-semibold dark:border-slate-800"
                  >
                    <TabButton
                      active={rightTab === 'person'}
                      onClick={() => setRightTab('person')}
                      icon={<User className="h-3.5 w-3.5" />}
                      label="Pessoa"
                    />
                    <TabButton
                      active={rightTab === 'stats'}
                      onClick={() => setRightTab('stats')}
                      icon={<BarChart3 className="h-3.5 w-3.5" />}
                      label="Estatísticas"
                    />
                    <TabButton
                      active={rightTab === 'lineages'}
                      onClick={() => setRightTab('lineages')}
                      icon={<Crown className="h-3.5 w-3.5" />}
                      label="Linhagens"
                    />
                    <TabButton
                      active={rightTab === 'events'}
                      onClick={() => setRightTab('events')}
                      icon={<Newspaper className="h-3.5 w-3.5" />}
                      label="Eventos"
                    />
                  </nav>

                  <div role="tabpanel" className="min-h-0 flex-1 overflow-hidden">
                    {rightTab === 'person' && (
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
                        activeGovernmentNamePt={sim.activeGovernment.namePt}
                        activeEconomyNamePt={sim.activeEconomy.namePt}
                        isPlaying={sim.isPlaying}
                        narrative={narrative}
                        onOpenNarrativeConfig={openNarrativeSummary}
                        onSelectPerson={handleSelectPerson}
                        onTogglePin={sim.togglePinPerson}
                        onToggleFollow={sim.toggleFollowPerson}
                        onSeekYear={(y) => {
                          sim.setIsPlaying(false);
                          void sim.seekYear(y);
                        }}
                      />
                    )}

                    {rightTab === 'stats' && (
                      <ErrorBoundary regionLabel="estatísticas">
                        <FullStatsPanel
                          metrics={sim.metrics}
                          events={sim.events}
                          currentSnapshots={sim.currentSnapshots}
                          personsMetaMap={sim.personsMetaMap}
                          viewYear={sim.viewYear}
                          colorblind={colorblind}
                          onSeekYear={(y) => {
                            sim.setIsPlaying(false);
                            void sim.seekYear(y);
                          }}
                        />
                      </ErrorBoundary>
                    )}

                    {rightTab === 'lineages' && (
                      <LeadersLineagesPanel
                        currentMetrics={sim.currentMetrics}
                        activeRuler={sim.activeRuler}
                        lineageReport={sim.lineageReport}
                        maxYear={sim.maxYear}
                        onRefreshLineages={() => void sim.refreshLineages()}
                        onSelectPerson={handleSelectPerson}
                      />
                    )}

                    {rightTab === 'events' && (
                      <EventsHighlightsPanel
                        events={sim.events}
                        currentMetrics={sim.currentMetrics}
                        viewYear={sim.viewYear}
                        onSelectPerson={handleSelectPerson}
                        onSeekYear={(y) => {
                          sim.setIsPlaying(false);
                          void sim.seekYear(y);
                        }}
                      />
                    )}
                  </div>
                </ErrorBoundary>
              </aside>
            </main>

            <TimeControlBar
              viewYear={sim.viewYear}
              maxYear={sim.maxYear}
              durationYears={sim.scenario.durationYears}
              isPlaying={sim.isPlaying}
              speed={sim.speed}
              civilizationEnded={sim.civilizationEnded}
              endYear={sim.endYear}
              endCause={sim.endCause}
              events={sim.events}
              pauseOnMajorEvent={pauseOnMajorEvent}
              onTogglePauseOnMajorEvent={() => setPauseOnMajorEvent((v) => !v)}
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
              onReset={() => {
                setNarrativeRunNonce((n) => n + 1);
                void sim.resetSimulation();
              }}
              onOpenFork={() => {
                sim.setIsPlaying(false);
                setForkOpen(true);
              }}
              onChangeDurationYears={(years) => void sim.updateDurationYears(years)}
            />
          </>
        )}

        {comparatorMounted && (
          <div className={appMode === 'comparator' ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}>
            <ErrorBoundary regionLabel="comparador">
              <Suspense fallback={<LazyViewFallback label="Carregando comparador de cenários..." />}>
                <ScenarioComparatorView
                  currentScenario={sim.scenario}
                  initialForkSpec={forkComparatorSpec}
                  darkTheme={darkTheme}
                  colorblind={colorblind}
                  narrative={narrative}
                  onToggleColorblind={() => setColorblind((c) => !c)}
                  isActive={appMode === 'comparator'}
                />
              </Suspense>
            </ErrorBoundary>
          </div>
        )}

        {appMode === 'montecarlo' && (
          <ErrorBoundary regionLabel="Monte Carlo">
            <Suspense fallback={<LazyViewFallback label="Carregando modo Monte Carlo..." />}>
              <MonteCarloView
                currentScenario={sim.scenario}
                colorblind={colorblind}
                narrative={narrative}
                onRunMonteCarlo={sim.runMonteCarloSim}
              />
            </Suspense>
          </ErrorBoundary>
        )}

        <ScenarioConfigModal
          open={configOpen}
          onClose={() => setConfigOpen(false)}
          scenario={sim.scenario}
          onApplyScenario={(newScen) => {
            setAppMode('simulation');
            setNarrativeRunNonce((n) => n + 1);
            void sim.applyCustomScenario(newScen);
          }}
          onExportJson={() => void sim.exportCurrentJson()}
          onExportCsv={() => void sim.exportCurrentCsv()}
        />

        <LiveDecreesModal
          open={decreesOpen}
          onClose={() => setDecreesOpen(false)}
          maxYear={sim.maxYear}
          durationYears={sim.scenario.durationYears}
          appliedDecrees={sim.appliedDecrees}
          scheduledEvents={sim.scheduledEvents}
          onApplyDecree={(id) => void sim.applyDecree(id)}
          onInjectEvent={(ev) => void sim.injectEvent(ev)}
        />

        {challengesOpen && (
          <Suspense fallback={null}>
            <ChallengesModal
              open={challengesOpen}
              onClose={() => setChallengesOpen(false)}
              currentYear={sim.maxYear}
              durationYears={sim.scenario.durationYears}
              scheduledChallenges={sim.scheduledChallenges}
              activeChallenges={sim.activeChallenges}
              onAddChallenge={(c) => void sim.addChallenge(c)}
              onRemoveChallenge={(id) => void sim.removeChallenge(id)}
            />
          </Suspense>
        )}

        <ForkModal
          open={forkOpen}
          onClose={() => setForkOpen(false)}
          forkYear={sim.viewYear}
          currentGovernment={sim.activeGovernment}
          currentEconomy={sim.activeEconomy}
          currentReligiousPolicy={sim.activeReligionPolicy}
          onForkInPlace={(fy, overrides) => {
            setNarrativeRunNonce((n) => n + 1);
            void sim.forkInPlace(fy, overrides);
          }}
          onForkAndCompare={(fy, overrides) => {
            setForkComparatorSpec({
              baseScenario: {
                ...sim.scenario,
                scheduledEvents: sim.scheduledEvents.map((e) => ({ ...e })),
                challenges: sim.scheduledChallenges.map((c) => ({ ...c })),
              },
              forkYear: fy,
              branchOverrides: overrides,
              appliedDecrees: sim.appliedDecrees.map((d) => ({ ...d })),
            });
            setComparatorMounted(true);
            setAppMode('comparator');
          }}
        />

        <AssumptionsModal
          open={assumptionsOpen}
          onClose={() => setAssumptionsOpen(false)}
          government={sim.activeGovernment}
          economy={sim.activeEconomy}
          religiousPolicy={sim.activeReligionPolicy}
        />

        <NarrativeSummaryModal
          open={narrativeOpen}
          onClose={() => setNarrativeOpen(false)}
          scenario={sim.scenario}
          activeGovernmentNamePt={sim.activeGovernment.namePt}
          activeEconomyNamePt={sim.activeEconomy.namePt}
          metrics={sim.metrics}
          events={sim.events}
          civilizationEnded={sim.civilizationEnded}
          endCause={sim.endCause}
          lineageReport={sim.lineageReport}
          decreesAppliedCount={sim.appliedDecrees.length}
          city={sim.city}
          currentSnapshots={sim.currentSnapshots}
          personsMetaMap={sim.personsMetaMap}
          narrative={narrative}
        />
      </div>
    </div>
  );
};

const TabButton: React.FC<{
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}> = ({ active, onClick, icon, label }) => (
  <button
    type="button"
    role="tab"
    aria-selected={active}
    onClick={onClick}
    className={`flex items-center justify-center gap-1 border-b-2 py-2.5 transition ${
      active
        ? 'border-sky-500 text-sky-600 dark:text-sky-400'
        : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
    }`}
  >
    {icon}
    <span className="truncate">{label}</span>
  </button>
);

const LazyViewFallback: React.FC<{ label: string }> = ({ label }) => (
  <div className="flex flex-1 items-center justify-center p-8 text-xs font-medium text-slate-600 dark:text-slate-300">
    {label}
  </div>
);

export default App;
