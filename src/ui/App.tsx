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
import { CivilizationStage, type StageViewMode } from './components/views/CivilizationStage';
import { useHashRoute } from './hooks/useHashRoute';
import { useNarrative } from './hooks/useNarrative';
import { useSimulation } from './hooks/useSimulation';
import { AppHeader, type AppMode } from './layout/AppHeader';
import { IndicatorStrip } from './layout/IndicatorStrip';
import { ConfirmDialog } from './primitives/ConfirmDialog';
import { CompareScreen } from './screens/CompareScreen';
import { Transport } from './transport/Transport';
import { useTheme } from './theme/useTheme';
import type { HeatmapMode, MapColorMode } from './utils/colors';

const ChallengesModal = lazy(() =>
  import('./components/scenarios/ChallengesModal').then((m) => ({
    default: m.ChallengesModal,
  }))
);

type RightTab = 'person' | 'stats' | 'lineages' | 'events';

export const App: React.FC = () => {
  const sim = useSimulation();
  const [route, setRoute] = useHashRoute();
  const appMode: AppMode = route === 'comparar' ? 'compare' : 'simulation';
  const [pairRequest, setPairRequest] = useState(0);
  const [compareMounted, setCompareMounted] = useState(route === 'comparar');
  useEffect(() => {
    if (route === 'comparar') setCompareMounted(true);
  }, [route]);
  const [pendingConfirm, setPendingConfirm] = useState<
    { kind: 'reset' } | { kind: 'preset'; presetId: string } | null
  >(null);
  const [stageView, setStageView] = useState<StageViewMode>('diorama');
  const { darkTheme, toggleTheme } = useTheme();
  const [rightTab, setRightTab] = useState<RightTab>('person');
  const [colorMode, setColorMode] = useState<MapColorMode>('income');
  const [heatmapMode, setHeatmapMode] = useState<HeatmapMode>('none');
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

  const applyPreset = (id: string) => {
    setNarrativeRunNonce((n) => n + 1);
    void sim.selectScenarioPreset(id);
  };
  const resetNow = () => {
    setNarrativeRunNonce((n) => n + 1);
    void sim.resetSimulation();
  };

  const handleSelectPerson = (id: number) => {
    sim.setSelectedPersonId(id);
    setRightTab('person');
  };

  return (
    <div className="min-h-screen lg:h-screen">
      <div className="flex min-h-screen flex-col bg-bg text-ink lg:h-screen lg:overflow-hidden">
        <AppHeader
          mode={appMode}
          onChangeMode={(m) => {
            sim.setIsPlaying(false);
            setRoute(m === 'compare' ? 'comparar' : 'simular');
          }}
          scenario={sim.scenario}
          onSelectPreset={(id) => {
            if (sim.maxYear > 0) setPendingConfirm({ kind: 'preset', presetId: id });
            else applyPreset(id);
          }}
          onOpenConfig={() => setConfigOpen(true)}
          onOpenDecrees={() => setDecreesOpen(true)}
          onOpenChallenges={() => setChallengesOpen(true)}
          challengesCount={sim.scheduledChallenges.length}
          onOpenFork={() => {
            sim.setIsPlaying(false);
            setForkOpen(true);
          }}
          forkYear={sim.viewYear}
          reportIsPrimary={scenarioReachedEnd}
          onOpenReport={openNarrativeSummary}
          hasGeminiKey={narrative.hasApiKey}
          darkTheme={darkTheme}
          onToggleTheme={toggleTheme}
          onOpenAssumptions={() => setAssumptionsOpen(true)}
        />

        {sim.error && (
          <div className="bg-bad px-4 py-1.5 text-[13px] font-medium text-on-accent">
            Erro no motor: {sim.error}
          </div>
        )}

        {appMode === 'simulation' && (
          <IndicatorStrip
            metrics={sim.metrics}
            currentMetrics={sim.currentMetrics}
            viewYear={sim.viewYear}
          />
        )}

        {appMode === 'simulation' && (
          <>
            {/* Main Civilization Stage + Contextual Inspector */}
            <main className="grid min-h-0 flex-1 grid-cols-1 gap-3 p-3 pb-[84px] lg:grid-cols-12 lg:pb-3">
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

              <aside className="flex min-h-[540px] flex-col overflow-hidden rounded-xl border border-border bg-surface lg:col-span-5 lg:min-h-0 xl:col-span-4">
                <ErrorBoundary regionLabel="painel">
                  <nav
                    role="tablist"
                    aria-label="Painéis de inspeção"
                    className="grid grid-cols-4 border-b border-border text-[13px] font-semibold"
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
                sim.setIsPlaying(false);
                if (sim.maxYear > 0) setPendingConfirm({ kind: 'reset' });
                else resetNow();
              }}
              onExtendHorizon={() =>
                void sim.updateDurationYears(Math.min(2000, sim.scenario.durationYears + 50))
              }
            />
          </>
        )}

        {compareMounted && (
          <div className={appMode === 'compare' ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}>
            <CompareScreen
              currentScenario={sim.scenario}
              initialForkSpec={forkComparatorSpec}
              darkTheme={darkTheme}
              narrative={narrative}
              isActive={appMode === 'compare'}
              pairRequest={pairRequest}
              onRunMonteCarlo={sim.runMonteCarloSim}
            />
          </div>
        )}

        <ConfirmDialog
          open={pendingConfirm !== null}
          title={pendingConfirm?.kind === 'reset' ? 'Reiniciar a simulação?' : 'Trocar de cenário?'}
          message={
            <p>
              A simulação já tem {sim.maxYear} {sim.maxYear === 1 ? 'ano' : 'anos'}. Se continuar, esses anos
              são descartados e o ano 0 volta a ser o início.
            </p>
          }
          confirmLabel={pendingConfirm?.kind === 'reset' ? 'Reiniciar' : 'Trocar de cenário'}
          danger
          onCancel={() => setPendingConfirm(null)}
          onConfirm={() => {
            const action = pendingConfirm;
            setPendingConfirm(null);
            if (action?.kind === 'reset') resetNow();
            else if (action?.kind === 'preset') applyPreset(action.presetId);
          }}
        />

        <ScenarioConfigModal
          open={configOpen}
          onClose={() => setConfigOpen(false)}
          scenario={sim.scenario}
          onApplyScenario={(newScen) => {
            setRoute('simular');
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
            setPairRequest((n) => n + 1);
            setRoute('comparar');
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
        ? 'border-accent text-accent'
        : 'border-transparent text-muted hover:text-ink'
    }`}
  >
    {icon}
    <span className="truncate">{label}</span>
  </button>
);

export default App;
