import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { AssumptionsModal } from './components/AssumptionsModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LeadersLineagesPanel } from './components/LeadersLineagesPanel';
import { NarrativeSummaryModal } from './components/NarrativeSummaryModal';
import { PersonPanel } from './components/PersonPanel';
import { ForkModal } from './components/scenarios/ForkModal';
import { LiveDecreesModal } from './components/scenarios/LiveDecreesModal';
import type { SeedRunRequest } from './screens/compare/RankingScreen';
import { SetupScreen } from './screens/SetupScreen';
import { SEEDS_TO_COMPARE } from './screens/setup/scenarioDraft';
import type { ForkComparatorSpec } from './components/scenarios/ScenarioComparatorView';
import { CivilizationStage, type StageViewMode } from './components/views/CivilizationStage';
import { isAnyModalOpen } from './hooks/modalCounter';
import { useHashRoute } from './hooks/useHashRoute';
import { useNarrative } from './hooks/useNarrative';
import { useScenarioScore } from './hooks/useScenarioScore';
import { useSimulation } from './hooks/useSimulation';
import { AppHeader, type AppMode } from './layout/AppHeader';
import { IndicatorStrip } from './layout/IndicatorStrip';
import { ConfirmDialog } from './primitives/ConfirmDialog';
import { PeopleTab } from './reading/PeopleTab';
import { ReadingPanel, type ReadingTab } from './reading/ReadingPanel';
import { CompareScreen } from './screens/CompareScreen';
import { Transport } from './transport/Transport';
import { useTheme } from './theme/useTheme';
import type { HeatmapMode, MapColorMode } from './utils/colors';
import {
  buildShareHash,
  parseShareParams,
  scenarioFromShare,
  shareMatches,
  type ShareParams,
} from './utils/shareLink';

const ChallengesModal = lazy(() =>
  import('./components/scenarios/ChallengesModal').then((m) => ({
    default: m.ChallengesModal,
  }))
);

export const App: React.FC = () => {
  const sim = useSimulation();
  const [route, setRoute] = useHashRoute();
  const appMode: AppMode = route === 'comparar' ? 'compare' : route === 'novo' ? 'setup' : 'simulation';
  const [pairRequest, setPairRequest] = useState(0);
  const [seedRunRequest, setSeedRunRequest] = useState<SeedRunRequest | null>(null);
  const [compareMounted, setCompareMounted] = useState(route === 'comparar');
  useEffect(() => {
    if (route === 'comparar') setCompareMounted(true);
  }, [route]);
  const [pendingConfirm, setPendingConfirm] = useState<
    { kind: 'reset' } | { kind: 'preset'; presetId: string } | { kind: 'share'; params: ShareParams } | null
  >(null);
  const [stageView, setStageView] = useState<StageViewMode>('city');
  const { darkTheme, toggleTheme } = useTheme();
  const [readingTab, setReadingTab] = useState<ReadingTab>('summary');
  const [colorMode, setColorMode] = useState<MapColorMode>('income');
  const [heatmapMode, setHeatmapMode] = useState<HeatmapMode>('none');
  const [pauseOnMajorEvent, setPauseOnMajorEvent] = useState(false);
  const prevMaxYearRef = useRef(0);

  const [assumptionsOpen, setAssumptionsOpen] = useState(false);
  const [decreesOpen, setDecreesOpen] = useState(false);
  const [challengesOpen, setChallengesOpen] = useState(false);
  const [narrativeOpen, setNarrativeOpen] = useState(false);
  const [narrativeRunNonce, setNarrativeRunNonce] = useState(0);
  const [forkOpen, setForkOpen] = useState(false);
  const [forkComparatorSpec, setForkComparatorSpec] = useState<ForkComparatorSpec | null>(null);

  // F-10: o cenário e a semente vivem no hash. Ao abrir um link, aplica o cenário; depois mantém o hash em dia.
  const shareReadyRef = useRef(false);
  const shareTargetRef = useRef<ShareParams | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const { applyCustomScenario } = sim;
  const applyShare = useCallback(
    (params: ShareParams) => {
      const target = scenarioFromShare(params);
      if (!target) return;
      shareTargetRef.current = params;
      setNarrativeRunNonce((n) => n + 1);
      void applyCustomScenario(target);
    },
    [applyCustomScenario]
  );
  useEffect(() => {
    if (!sim.ready || shareReadyRef.current) return;
    shareReadyRef.current = true;
    const params = parseShareParams(window.location.hash);
    if (params && !shareMatches(params, sim.scenario)) applyShare(params);
  }, [sim.ready, sim.scenario, applyShare]);
  useEffect(() => {
    if (!sim.ready || !shareReadyRef.current) return;
    const target = shareTargetRef.current;
    if (target) {
      if (!shareMatches(target, sim.scenario)) return;
      shareTargetRef.current = null;
    }
    const hash = buildShareHash(route, sim.scenario);
    if (window.location.hash !== hash) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${hash}`);
    }
  }, [sim.ready, route, sim.scenario]);
  const simulatedYearsRef = useRef(0);
  simulatedYearsRef.current = sim.maxYear;
  const scenarioRef = useRef(sim.scenario);
  scenarioRef.current = sim.scenario;
  useEffect(() => {
    const onHashChange = () => {
      const params = parseShareParams(window.location.hash);
      if (!params) return;
      const pending = shareTargetRef.current;
      if (pending && pending.scenarioId === params.scenarioId && pending.seed === params.seed && pending.years === params.years) return;
      const current = scenarioRef.current;
      if (shareMatches(params, current)) return;
      if (simulatedYearsRef.current > 0) setPendingConfirm({ kind: 'share', params });
      else applyShare(params);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [applyShare]);
  const copyLink = () => {
    const hash = buildShareHash(route, sim.scenario);
    const url = `${window.location.origin}${window.location.pathname}${window.location.search}${hash}`;
    void navigator.clipboard?.writeText(url).then(() => {
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 2000);
    });
  };

  const score = useScenarioScore(sim.metrics, sim.events, sim.viewYear);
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
    assumptionsOpen || decreesOpen || challengesOpen || narrativeOpen || forkOpen;

  // Global keyboard shortcuts (Escape to close modals; Space / Arrows for playback)
  useEffect(() => {
    const horizonReached = sim.civilizationEnded || sim.maxYear >= sim.scenario.durationYears;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && anyModalOpen) {
        setAssumptionsOpen(false);
        setDecreesOpen(false);
        setChallengesOpen(false);
        setNarrativeOpen(false);
        setForkOpen(false);
        return;
      }

      if (anyModalOpen || isAnyModalOpen() || appMode !== 'simulation') return;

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
    setReadingTab('people');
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
          onOpenConfig={() => {
            sim.setIsPlaying(false);
            setRoute('novo');
          }}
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
          onCopyLink={copyLink}
          linkCopied={linkCopied}
        />

        {sim.error && (
          <div className="bg-bad px-4 py-1.5 text-[13px] font-medium text-on-accent">
            Erro no motor: {sim.error}
          </div>
        )}

        {appMode === 'simulation' && (
          <ErrorBoundary regionLabel="estatísticas">
            <IndicatorStrip
              metrics={sim.metrics}
              currentMetrics={sim.currentMetrics}
              viewYear={sim.viewYear}
              score={score}
              onOpenScore={() => setReadingTab('score')}
            />
          </ErrorBoundary>
        )}

        {appMode === 'simulation' && (
          <>
            {/* Main Civilization Stage + Contextual Inspector */}
            <main className="grid min-h-0 flex-1 grid-cols-1 gap-3 p-3 pb-[84px] lg:grid-cols-12 lg:pb-3">
              <section className="h-[62dvh] min-h-[320px] sm:h-[55dvh] lg:h-auto lg:min-h-[340px] lg:col-span-7 xl:col-span-8">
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
                    governmentNamePt={sim.activeGovernment.namePt}
                    onOpenSummary={openNarrativeSummary}
                    loadLedgers={sim.loadLedgers}
                    ledgerKey={`${sim.scenario.id}:${sim.scenario.seed}:${sim.stateRevision}`}
                  />
                </ErrorBoundary>
              </section>

              <div className="-mt-3.5 flex h-[460px] min-w-0 flex-col lg:col-span-5 lg:mt-0 lg:h-auto lg:min-h-0 xl:col-span-4">
                <ErrorBoundary regionLabel="painel">
                  <ReadingPanel
                    tab={readingTab}
                    onChangeTab={setReadingTab}
                    scenario={sim.scenario}
                    metrics={sim.metrics}
                    currentMetrics={sim.currentMetrics}
                    events={sim.events}
                    viewYear={sim.viewYear}
                    isPlaying={sim.isPlaying}
                    score={score}
                    onOpenCompare={() => setRoute('comparar')}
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
                            onOpenNarrativeConfig={openNarrativeSummary}
                            onSelectPerson={handleSelectPerson}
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
                            onSelectPerson={handleSelectPerson}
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

        {appMode === 'setup' && (
          <SetupScreen
            scenario={sim.scenario}
            simulatedYears={sim.maxYear}
            onRun={(scen) => {
              setRoute('simular');
              setNarrativeRunNonce((n) => n + 1);
              void sim.applyCustomScenario(scen);
            }}
            onRunSeeds={(scen) => {
              setNarrativeRunNonce((n) => n + 1);
              void sim.applyCustomScenario(scen);
              setSeedRunRequest((r) => ({ id: (r?.id ?? 0) + 1, scenario: scen, runs: SEEDS_TO_COMPARE }));
              setRoute('comparar');
            }}
            onExportJson={() => void sim.exportCurrentJson()}
            onExportCsv={() => void sim.exportCurrentCsv()}
          />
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
              seedRunRequest={seedRunRequest}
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
            else if (action?.kind === 'share') applyShare(action.params);
          }}
        />

        <LiveDecreesModal
          open={decreesOpen}
          onClose={() => setDecreesOpen(false)}
          maxYear={sim.maxYear}
          durationYears={sim.scenario.durationYears}
          appliedDecrees={sim.appliedDecrees}
          scheduledEvents={sim.scheduledEvents}
          lastGdp={sim.metrics[sim.metrics.length - 1]?.gdp ?? 0}
          treasury={sim.city?.treasury ?? 0}
          events={sim.events}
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

export default App;
