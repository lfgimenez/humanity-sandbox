import type { YearLedger } from '../../engine/ledger';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { exportMetricsCSV, exportSimulationJSON } from '../../engine/simulation';
import type {
  ActiveChallengeState,
  ActiveRuler,
  CityState,
  DecreeId,
  EconomicSystemModule,
  GovernmentModule,
  Household,
  LineageReport,
  MonteCarloProgress,
  MonteCarloResult,
  PersonRelationsSnapshot,
  PersonStaticMeta,
  PersonYearSnapshot,
  PolicyPatch,
  ReligiousPolicyModule,
  ScenarioConfig,
  ScheduledChallenge,
  ScheduledEvent,
  SimulationEvent,
  YearMetrics,
} from '../../engine/types';
import { SimulationWorkerClient, runMonteCarloPool } from '../../engine/workerClient';
import { BASELINE_SCENARIO, SCENARIO_PRESETS } from '../../scenarios/presets';
import { LruCache } from '../utils/lruCache';
import { triggerFileDownload } from '../utils/scenarioIO';

export type PlaybackSpeed = 1 | 5 | 20;
const SNAPSHOT_CACHE_CAPACITY = 60;

export interface SelectedPersonDetails {
  personId: number;
  meta: PersonStaticMeta | null;
  relations: PersonRelationsSnapshot | null;
  snapshots: PersonYearSnapshot[];
  events: SimulationEvent[];
}

export function useSimulation() {
  const clientRef = useRef<SimulationWorkerClient | null>(null);
  const inFlightRef = useRef(false);
  const snapshotCacheRef = useRef<LruCache<number, PersonYearSnapshot[]>>(
    new LruCache<number, PersonYearSnapshot[]>(SNAPSHOT_CACHE_CAPACITY)
  );

  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scenario, setScenario] = useState<ScenarioConfig>(BASELINE_SCENARIO);

  const [maxYear, setMaxYear] = useState(0);
  const [viewYear, setViewYear] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState<PlaybackSpeed>(5);

  const [civilizationEnded, setCivilizationEnded] = useState(false);
  const [endYear, setEndYear] = useState<number | null>(null);
  const [endCause, setEndCause] = useState<string | null>(null);
  const [city, setCity] = useState<CityState | null>(null);
  const [households, setHouseholds] = useState<Household[]>([]);
  const [activeGovernment, setActiveGovernment] = useState<GovernmentModule>(
    BASELINE_SCENARIO.government
  );
  const [activeEconomy, setActiveEconomy] = useState<EconomicSystemModule>(
    BASELINE_SCENARIO.economy
  );
  const [activeReligionPolicy, setActiveReligionPolicy] = useState<ReligiousPolicyModule>(
    BASELINE_SCENARIO.religiousPolicy
  );
  const [activeRuler, setActiveRuler] = useState<ActiveRuler | null>(null);

  const [metrics, setMetrics] = useState<YearMetrics[]>([]);
  const [events, setEvents] = useState<SimulationEvent[]>([]);
  const [personsMetaMap, setPersonsMetaMap] = useState<Map<number, PersonStaticMeta>>(
    () => new Map()
  );
  const [currentSnapshots, setCurrentSnapshots] = useState<PersonYearSnapshot[]>([]);

  const [selectedPersonId, setSelectedPersonId] = useState<number | null>(null);
  const [pinnedIds, setPinnedIds] = useState<number[]>([]);
  const [followPersonId, setFollowPersonId] = useState<number | null>(null);
  const [selectedDetails, setSelectedDetails] = useState<SelectedPersonDetails | null>(null);
  const [lineageReport, setLineageReport] = useState<LineageReport | null>(null);
  const [scheduledEvents, setScheduledEvents] = useState<ScheduledEvent[]>(
    BASELINE_SCENARIO.scheduledEvents
  );
  const [scheduledChallenges, setScheduledChallenges] = useState<ScheduledChallenge[]>(
    BASELINE_SCENARIO.challenges ?? []
  );
  const [activeChallenges, setActiveChallenges] = useState<ActiveChallengeState[]>([]);
  const [appliedDecrees, setAppliedDecrees] = useState<Array<{ year: number; decreeId: DecreeId }>>(
    []
  );
  const [stateRevision, setStateRevision] = useState(0);

  const applyInitPayload = useCallback(
    (payload: Awaited<ReturnType<SimulationWorkerClient['init']>>) => {
      snapshotCacheRef.current.clear();
      snapshotCacheRef.current.set(payload.year, payload.latestSnapshot);
      const metaMap = new Map<number, PersonStaticMeta>();
      for (const m of payload.personsMeta) metaMap.set(m.id, m);

      setMaxYear(payload.year);
      setViewYear(payload.year);
      setCivilizationEnded(payload.civilizationEnded);
      setEndYear(payload.endYear);
      setEndCause(payload.endCause ?? null);
      setCity(payload.city);
      setHouseholds(payload.households);
      setActiveGovernment(payload.activeGovernment);
      setActiveEconomy(payload.activeEconomy);
      setActiveReligionPolicy(payload.activeReligionPolicy);
      setActiveRuler(payload.activeRuler);
      setMetrics(payload.metrics);
      setEvents(payload.events);
      setPersonsMetaMap(metaMap);
      setCurrentSnapshots(payload.latestSnapshot);
      setScheduledEvents([...payload.scheduledEvents]);
      setScheduledChallenges([...(payload.scheduledChallenges ?? [])]);
      setActiveChallenges([...(payload.activeChallenges ?? [])]);
      setAppliedDecrees([...payload.appliedDecrees]);
      setLineageReport(null);
      setReady(true);
      setError(null);
    },
    []
  );

  useEffect(() => {
    const client = new SimulationWorkerClient();
    clientRef.current = client;
    client
      .init(BASELINE_SCENARIO)
      .then(applyInitPayload)
      .catch((err) => setError(err instanceof Error ? err.message : String(err)));

    return () => {
      client.terminate();
      clientRef.current = null;
    };
  }, [applyInitPayload]);

  const stepBy = useCallback(
    async (years: number) => {
      const client = clientRef.current;
      if (!client || inFlightRef.current || civilizationEnded || maxYear >= scenario.durationYears) {
        return;
      }
      const remaining = Math.max(0, scenario.durationYears - maxYear);
      const clampedYears = Math.min(Math.max(1, Math.floor(years)), remaining);
      if (clampedYears <= 0) return;

      inFlightRef.current = true;
      try {
        const delta = await client.step(clampedYears);
        snapshotCacheRef.current.set(delta.year, delta.latestSnapshot);

        setMaxYear(delta.year);
        setViewYear(delta.year);
        setCivilizationEnded(delta.civilizationEnded);
        setEndYear(delta.endYear);
        setEndCause(delta.endCause ?? null);
        setCity(delta.city);
        setHouseholds(delta.households);
        setActiveGovernment(delta.activeGovernment);
        setActiveEconomy(delta.activeEconomy);
        setActiveReligionPolicy(delta.activeReligionPolicy);
        setActiveRuler(delta.activeRuler);
        setActiveChallenges([...(delta.activeChallenges ?? [])]);

        if (delta.newMetrics.length > 0) {
          setMetrics((prev) => [...prev, ...delta.newMetrics]);
        }
        if (delta.newEvents.length > 0) {
          setEvents((prev) => [...prev, ...delta.newEvents]);
        }
        if (delta.newPersonsMeta.length > 0) {
          setPersonsMetaMap((prev) => {
            const next = new Map(prev);
            for (const m of delta.newPersonsMeta) next.set(m.id, m);
            return next;
          });
        }
        setCurrentSnapshots(delta.latestSnapshot);
        if (delta.civilizationEnded || delta.year >= scenario.durationYears) {
          setIsPlaying(false);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
        setIsPlaying(false);
      } finally {
        inFlightRef.current = false;
      }
    },
    [civilizationEnded, maxYear, scenario.durationYears]
  );

  const seekYear = useCallback(
    async (targetYear: number) => {
      const clamped = Math.max(0, Math.min(maxYear, Math.round(targetYear)));
      setViewYear(clamped);

      const cached = snapshotCacheRef.current.get(clamped);
      if (cached) {
        setCurrentSnapshots(cached);
        return;
      }

      const client = clientRef.current;
      if (!client) return;
      try {
        const snaps = await client.getSnapshot(clamped);
        snapshotCacheRef.current.set(clamped, snaps);
        setCurrentSnapshots(snaps);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [maxYear]
  );

  /** R5, R10: retrato de um ano sem mudar o ano visto (relatório da simulação). */
  const loadSnapshots = useCallback(async (year: number): Promise<PersonYearSnapshot[]> => {
    const cached = snapshotCacheRef.current.get(year);
    if (cached) return cached;
    const client = clientRef.current;
    if (!client) return [];
    const snaps = await client.getSnapshot(year);
    snapshotCacheRef.current.set(year, snaps);
    return snaps;
  }, []);

  const applyCustomScenario = useCallback(
    async (newScenario: ScenarioConfig) => {
      const client = clientRef.current;
      if (!client) return;
      setIsPlaying(false);
      setScenario(newScenario);
      setScheduledEvents([...newScenario.scheduledEvents]);
      setScheduledChallenges([...(newScenario.challenges ?? [])]);
      setActiveChallenges([]);
      setAppliedDecrees([]);
      inFlightRef.current = true;
      try {
        const payload = await client.reset(newScenario);
        applyInitPayload(payload);
        setStateRevision((r) => r + 1);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        inFlightRef.current = false;
      }
    },
    [applyInitPayload]
  );

  const selectScenarioPreset = useCallback(
    async (presetId: string) => {
      const preset = SCENARIO_PRESETS[presetId];
      if (!preset) return;
      await applyCustomScenario({ ...preset, durationYears: scenario.durationYears });
    },
    [applyCustomScenario, scenario.durationYears]
  );

  const updateDurationYears = useCallback(async (nextYears: number) => {
    const client = clientRef.current;
    if (!client) return;
    try {
      const applied = await client.setDuration(nextYears);
      setScenario((prev) => ({ ...prev, durationYears: applied }));
      setStateRevision((r) => r + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  const resetSimulation = useCallback(async () => {
    await applyCustomScenario(scenario);
  }, [applyCustomScenario, scenario]);

  const injectEvent = useCallback(async (event: ScheduledEvent) => {
    const client = clientRef.current;
    if (!client) return;
    try {
      const updated = await client.injectEvent(event);
      setScheduledEvents([...updated]);
      setScenario((prev) => ({ ...prev, scheduledEvents: updated.map((e) => ({ ...e })) }));
      setStateRevision((r) => r + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  const addChallenge = useCallback(async (challenge: ScheduledChallenge) => {
    const client = clientRef.current;
    if (!client) return;
    try {
      const res = await client.addChallenge(challenge);
      setScheduledChallenges([...res.scheduledChallenges]);
      setActiveChallenges([...res.activeChallenges]);
      const endYear = Math.max(
        1,
        Math.floor(challenge.targetYear) + Math.max(1, Math.floor(challenge.durationYears)) - 1
      );
      setScenario((prev) => ({
        ...prev,
        durationYears: Math.min(2000, Math.max(prev.durationYears, endYear)),
        challenges: res.scheduledChallenges.map((c) => ({ ...c })),
      }));
      setStateRevision((r) => r + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  const removeChallenge = useCallback(async (challengeId: string) => {
    const client = clientRef.current;
    if (!client) return;
    try {
      const res = await client.removeChallenge(challengeId);
      setScheduledChallenges([...res.scheduledChallenges]);
      setActiveChallenges([...res.activeChallenges]);
      setScenario((prev) => ({
        ...prev,
        challenges: res.scheduledChallenges.map((c) => ({ ...c })),
      }));
      setStateRevision((r) => r + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  const applyDecree = useCallback(async (decreeId: DecreeId) => {
    const client = clientRef.current;
    if (!client) return;
    try {
      const res = await client.applyDecree(decreeId);
      setActiveGovernment(res.activeGovernment);
      setActiveEconomy(res.activeEconomy);
      setActiveReligionPolicy(res.activeReligionPolicy);
      setCity(res.city);
      setEvents((prev) => [...prev, res.event]);
      // M-20: decreto recusado (dentro do intervalo mínimo) não conta como aplicado.
      if (res.event.metadata?.refused !== true) {
        setAppliedDecrees((prev) => [...prev, { year: res.event.year, decreeId }]);
      }
      setStateRevision((r) => r + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  const updatePoliciesLive = useCallback(async (patch: PolicyPatch) => {
    const client = clientRef.current;
    if (!client) return;
    try {
      const res = await client.updatePolicies(patch);
      setActiveGovernment(res.activeGovernment);
      setActiveEconomy(res.activeEconomy);
      setActiveReligionPolicy(res.activeReligionPolicy);
      setEvents((prev) => [...prev, res.event]);
      setStateRevision((r) => r + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  const forkInPlace = useCallback(
    async (forkYear: number, overrides: Partial<ScenarioConfig>) => {
      const client = clientRef.current;
      if (!client) return;
      setIsPlaying(false);
      inFlightRef.current = true;
      try {
        const payload = await client.fork(forkYear, overrides);
        setScenario((prev) => ({
          ...prev,
          ...overrides,
          government: payload.activeGovernment,
          economy: payload.activeEconomy,
          religiousPolicy: payload.activeReligionPolicy,
          scheduledEvents: payload.scheduledEvents.map((e) => ({ ...e })),
        }));
        applyInitPayload(payload);
        setStateRevision((r) => r + 1);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        inFlightRef.current = false;
      }
    },
    [applyInitPayload]
  );

  const runMonteCarloSim = useCallback(
    async (
      targetScenario: ScenarioConfig,
      runs: number,
      years?: number,
      options?: {
        signal?: AbortSignal;
        onProgress?: (progress: MonteCarloProgress) => void;
        seeds?: readonly number[];
      }
    ): Promise<MonteCarloResult> => {
      return runMonteCarloPool(targetScenario, runs, years, options);
    },
    []
  );

  /** F-03: os livros-razão anuais vêm do estado completo do motor. Chame só com a simulação pausada. */
  const loadLedgers = useCallback(async (): Promise<YearLedger[]> => {
    const client = clientRef.current;
    if (!client) return [];
    const fullState = await client.getState();
    return fullState.ledgers;
  }, []);

  /**
   * M-19: a fé privada de uma pessoa. O motor ainda não a põe no instantâneo nem na linha do tempo da pessoa,
   * então a leitura vem do estado completo, só quando a pessoa pede (o ano atual, com a simulação pausada).
   */
  const loadPrivateFaith = useCallback(async (personId: number): Promise<string | null> => {
    const client = clientRef.current;
    if (!client) return null;
    const fullState = await client.getState();
    return fullState.persons.find((p) => p.id === personId)?.privateReligion ?? null;
  }, []);

  const exportCurrentJson = useCallback(async () => {
    const client = clientRef.current;
    if (!client) return;
    const fullState = await client.getState();
    const json = exportSimulationJSON(fullState);
    triggerFileDownload(
      `sandbox-humanidade-${fullState.scenario.id}-ano${fullState.year}.json`,
      json,
      'application/json;charset=utf-8'
    );
  }, []);

  const exportCurrentCsv = useCallback(async () => {
    const csv = exportMetricsCSV(metrics);
    triggerFileDownload(
      `sandbox-humanidade-${scenario.id}-ano${maxYear}.csv`,
      csv,
      'text/csv;charset=utf-8'
    );
  }, [metrics, scenario.id, maxYear]);

  // Playback timer
  useEffect(() => {
    if (!isPlaying || !ready) return;

    const intervalMs = speed === 1 ? 950 : speed === 5 ? 200 : 90;
    const yearsPerTick = speed === 20 ? 2 : 1;

    const timer = window.setInterval(() => {
      if (viewYear < maxYear) {
        const nextView = Math.min(maxYear, viewYear + yearsPerTick);
        void seekYear(nextView);
        return;
      }
      if (civilizationEnded || maxYear >= scenario.durationYears) {
        setIsPlaying(false);
        return;
      }
      void stepBy(yearsPerTick);
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [isPlaying, ready, speed, viewYear, maxYear, civilizationEnded, scenario.durationYears, seekYear, stepBy]);

  // Load full timeline & relations for selected person on demand
  useEffect(() => {
    const client = clientRef.current;
    if (!client || !ready || selectedPersonId === null) {
      setSelectedDetails(null);
      return;
    }
    let cancelled = false;
    client
      .getPersonTimeline(selectedPersonId)
      .then((res) => {
        if (!cancelled) {
          setSelectedDetails({
            personId: selectedPersonId,
            meta: res.meta,
            relations: res.relations,
            snapshots: res.snapshots,
            events: res.events,
          });
        }
      })
      .catch(() => {
        // Keep previous details silently on transient races
      });
    return () => {
      cancelled = true;
    };
  }, [ready, selectedPersonId, maxYear]);

  const togglePinPerson = useCallback((personId: number) => {
    setPinnedIds((prev) =>
      prev.includes(personId) ? prev.filter((id) => id !== personId) : [...prev, personId]
    );
  }, []);

  const toggleFollowPerson = useCallback((personId: number) => {
    setFollowPersonId((prev) => (prev === personId ? null : personId));
  }, []);

  const refreshLineages = useCallback(async () => {
    const client = clientRef.current;
    if (!client || !ready) return;
    try {
      const report = await client.getLineages();
      setLineageReport(report);
    } catch {
      // ignore transient resets
    }
  }, [ready]);

  const currentMetrics = useMemo(() => {
    return metrics[viewYear] ?? metrics[metrics.length - 1] ?? null;
  }, [metrics, viewYear]);

  return {
    loadLedgers,
    loadPrivateFaith,
    ready,
    error,
    scenario,
    maxYear,
    viewYear,
    isPlaying,
    setIsPlaying,
    speed,
    setSpeed,
    civilizationEnded,
    endYear,
    endCause,
    city,
    households,
    activeGovernment,
    activeEconomy,
    activeReligionPolicy,
    activeRuler,
    metrics,
    currentMetrics,
    events,
    personsMetaMap,
    currentSnapshots,
    selectedPersonId,
    setSelectedPersonId,
    selectedDetails,
    lineageReport,
    refreshLineages,
    scheduledEvents,
    scheduledChallenges,
    activeChallenges,
    appliedDecrees,
    stateRevision,
    pinnedIds,
    togglePinPerson,
    followPersonId,
    toggleFollowPerson,
    stepBy,
    seekYear,
    loadSnapshots,
    selectScenarioPreset,
    applyCustomScenario,
    resetSimulation,
    injectEvent,
    addChallenge,
    removeChallenge,
    applyDecree,
    updatePoliciesLive,
    updateDurationYears,
    forkInPlace,
    runMonteCarloSim,
    exportCurrentJson,
    exportCurrentCsv,
  };
}
