import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { ForkComparatorSpec } from './components/scenarios/ScenarioComparatorView';
import type { StageViewMode } from './components/views/CivilizationStage';
import { useGlobalShortcuts } from './hooks/useGlobalShortcuts';
import { useHashRoute } from './hooks/useHashRoute';
import { useNarrative } from './hooks/useNarrative';
import { useScenarioScore } from './hooks/useScenarioScore';
import { useSimulation } from './hooks/useSimulation';
import { AppHeader, type AppMode } from './layout/AppHeader';
import { ModalHost } from './layout/ModalHost';
import type { ReadingTab } from './reading/ReadingPanel';
import { CompareScreen } from './screens/CompareScreen';
import type { SeedRunRequest } from './screens/compare/RankingScreen';
import { SetupScreen } from './screens/SetupScreen';
import { SEEDS_TO_COMPARE } from './screens/setup/scenarioDraft';
import { SimulationScreen } from './screens/SimulationScreen';
import { useTheme } from './theme/useTheme';
import type { HeatmapMode, MapColorMode } from './utils/colors';
import {
  buildShareHash,
  parseShareParams,
  scenarioFromShare,
  shareMatches,
  type ShareParams,
} from './utils/shareLink';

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
  // R11: o cenário e a semente que o próprio app escreveu por último no endereço. Um link novo, que traz
  // outro cenário junto com outra rota (ex.: "#/simular?..." aberto em Comparar), não pode ser apagado
  // pela troca de rota antes de o ouvinte de hashchange lê-lo.
  const syncedQueryRef = useRef<string | null>(null);
  useEffect(() => {
    if (!sim.ready || !shareReadyRef.current) return;
    const target = shareTargetRef.current;
    if (target) {
      if (!shareMatches(target, sim.scenario)) return;
      shareTargetRef.current = null;
    }
    const incoming = parseShareParams(window.location.hash);
    const incomingQuery = window.location.hash.split('?')[1] ?? '';
    if (
      incoming &&
      !shareMatches(incoming, sim.scenario) &&
      syncedQueryRef.current !== null &&
      incomingQuery !== syncedQueryRef.current
    ) {
      return;
    }
    const hash = buildShareHash(route, sim.scenario);
    syncedQueryRef.current = hash.split('?')[1] ?? '';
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

  const closeAllModals = useCallback(() => {
    setAssumptionsOpen(false);
    setDecreesOpen(false);
    setChallengesOpen(false);
    setNarrativeOpen(false);
    setForkOpen(false);
  }, []);
  // Atalhos globais (Escape fecha modais; Espaço e setas controlam a reprodução)
  useGlobalShortcuts(sim, { anyModalOpen, enabled: appMode === 'simulation', onCloseModals: closeAllModals });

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
    <div className="min-h-screen lg:h-screen lg:overflow-hidden">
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
          <SimulationScreen
            sim={sim}
            score={score}
            narrative={narrative}
            darkTheme={darkTheme}
            stageView={stageView}
            onChangeStageView={setStageView}
            readingTab={readingTab}
            onChangeReadingTab={setReadingTab}
            colorMode={colorMode}
            onChangeColorMode={setColorMode}
            heatmapMode={heatmapMode}
            onChangeHeatmapMode={setHeatmapMode}
            pauseOnMajorEvent={pauseOnMajorEvent}
            onTogglePauseOnMajorEvent={() => setPauseOnMajorEvent((v) => !v)}
            onSelectPerson={handleSelectPerson}
            onOpenSummary={openNarrativeSummary}
            onOpenCompare={() => setRoute('comparar')}
            onReset={() => {
              sim.setIsPlaying(false);
              if (sim.maxYear > 0) setPendingConfirm({ kind: 'reset' });
              else resetNow();
            }}
          />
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
              currentDecrees={sim.appliedDecrees}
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

        <ModalHost
          sim={sim}
          narrative={narrative}
          confirm={{ open: pendingConfirm !== null, kind: pendingConfirm?.kind ?? null }}
          onCancelConfirm={() => {
            // P1-9: ao recusar um link, o endereço volta ao cenário atual. Se ficasse o link recusado,
            // colar o mesmo link de novo não disparava nada.
            if (pendingConfirm?.kind === 'share') {
              const hash = buildShareHash(route, sim.scenario);
              if (window.location.hash !== hash) {
                window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${hash}`);
              }
            }
            setPendingConfirm(null);
          }}
          onConfirm={() => {
            const action = pendingConfirm;
            setPendingConfirm(null);
            if (action?.kind === 'reset') resetNow();
            else if (action?.kind === 'preset') applyPreset(action.presetId);
            else if (action?.kind === 'share') applyShare(action.params);
          }}
          decreesOpen={decreesOpen}
          onCloseDecrees={() => setDecreesOpen(false)}
          challengesOpen={challengesOpen}
          onCloseChallenges={() => setChallengesOpen(false)}
          forkOpen={forkOpen}
          onCloseFork={() => setForkOpen(false)}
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
          assumptionsOpen={assumptionsOpen}
          onCloseAssumptions={() => setAssumptionsOpen(false)}
          narrativeOpen={narrativeOpen}
          onCloseNarrative={() => setNarrativeOpen(false)}
        />
      </div>
    </div>
  );
};

export default App;
