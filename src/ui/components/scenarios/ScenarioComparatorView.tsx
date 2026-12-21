import { AlertTriangle, FastForward, FileText, Pause, Play, RotateCcw } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { computeScenarioScore, computeSnapshotScore } from '../../../engine/scoring';
import type {
  CityState,
  DecreeId,
  PersonStaticMeta,
  PersonYearSnapshot,
  ScenarioConfig,
  SimulationEvent,
  YearMetrics,
} from '../../../engine/types';
import { SimulationWorkerClient } from '../../../engine/workerClient';
import { SCENARIO_PRESETS } from '../../../scenarios/presets';
import { ScenarioPresetOptions } from '../../primitives/ScenarioSelect';
import type { NarrativeController } from '../../hooks/useNarrative';
import { buildComparatorReport } from '../../narrative/advancedReports';
import { type MapColorMode, MAP_COLOR_MODE_LABELS } from '../../utils/colors';
import { formatNum, formatPct, formatUsdText, roundTo } from '../../utils/format';
import { LruCache } from '../../utils/lruCache';
import {
  CITY_MODES,
  CivilizationStage,
  VIEW_TABS,
  type CityViewMode,
  type StageViewMode,
} from '../views/CivilizationStage';
import { Tabs } from '../../primitives/Tabs';
import { ComparatorReportModal } from './ComparatorReportModal';
import { DiffRow } from './ComparatorDiffRow';
import { OverlayChart } from './ComparatorOverlayChart';
import { CHART } from '../../theme/chartColors';

import { type AppliedDecree, applyDecreesAt, stepWithDecrees } from './comparatorDecrees';

const NO_DECREES: readonly AppliedDecree[] = [];

export const COMPARATOR_SNAPSHOT_CACHE_CAPACITY = 60;

export interface ForkComparatorSpec {
  baseScenario: ScenarioConfig;
  forkYear: number;
  branchOverrides: Partial<ScenarioConfig>;
  appliedDecrees?: Array<{ year: number; decreeId: DecreeId }>;
}

interface ScenarioComparatorViewProps {
  currentScenario: ScenarioConfig;
  initialForkSpec: ForkComparatorSpec | null;
  darkTheme: boolean;
  narrative: NarrativeController;
  isActive?: boolean;
  /** P1-8: decretos aprovados em Simular, refeitos quando um lado é o cenário atual. */
  currentDecrees?: readonly AppliedDecree[];
}

interface SideState {
  city: CityState | null;
  scenario: ScenarioConfig | null;
  metrics: YearMetrics[];
  events: SimulationEvent[];
  currentSnapshot: PersonYearSnapshot[];
  currentSnapshotYear: number;
  metaMap: Map<number, PersonStaticMeta>;
  civilizationEnded: boolean;
  endYear: number | null;
  endCause: string | null;
  label: string;
}

const EMPTY_SIDE: SideState = {
  city: null,
  scenario: null,
  metrics: [],
  events: [],
  currentSnapshot: [],
  currentSnapshotYear: 0,
  metaMap: new Map(),
  civilizationEnded: false,
  endYear: null,
  endCause: null,
  label: '',
};

export const ScenarioComparatorView: React.FC<ScenarioComparatorViewProps> = ({
  currentScenario,
  initialForkSpec,
  darkTheme,
  narrative,
  isActive = true,
  currentDecrees = NO_DECREES,
}) => {
  const clientARef = useRef<SimulationWorkerClient | null>(null);
  const decreesARef = useRef<readonly AppliedDecree[]>([]);
  const decreesBRef = useRef<readonly AppliedDecree[]>([]);
  const clientBRef = useRef<SimulationWorkerClient | null>(null);
  const cacheARef = useRef<LruCache<number, PersonYearSnapshot[]>>(
    new LruCache<number, PersonYearSnapshot[]>(COMPARATOR_SNAPSHOT_CACHE_CAPACITY)
  );
  const cacheBRef = useRef<LruCache<number, PersonYearSnapshot[]>>(
    new LruCache<number, PersonYearSnapshot[]>(COMPARATOR_SNAPSHOT_CACHE_CAPACITY)
  );
  const seekSeqRef = useRef(0);
  const inFlightRef = useRef(false);

  const [presetAId, setPresetAId] = useState<string>('__current__');
  const [presetBId, setPresetBId] = useState<string>('central_planning_socialism');
  const [sharedSeed, setSharedSeed] = useState<number>(currentScenario.seed);
  const [horizonYears, setHorizonYears] = useState<number>(() => currentScenario.durationYears || 100);
  const [horizonDraft, setHorizonDraft] = useState<string>(() =>
    String(currentScenario.durationYears || 100)
  );
  const [colorMode, setColorMode] = useState<MapColorMode>('income');
  const [stageView, setStageView] = useState<StageViewMode>('city');
  const [cityMode, setCityMode] = useState<CityViewMode>('districts');

  const [sideA, setSideA] = useState<SideState>(EMPTY_SIDE);
  const [sideB, setSideB] = useState<SideState>(EMPTY_SIDE);
  const [durationA, setDurationA] = useState<number>(currentScenario.durationYears);
  const [durationB, setDurationB] = useState<number>(currentScenario.durationYears);
  const [syncYear, setSyncYear] = useState(0);
  const [maxYear, setMaxYear] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);

  const cloneScenario = useCallback((base: ScenarioConfig, seedOverride?: number): ScenarioConfig => {
    return {
      ...base,
      seed: seedOverride ?? base.seed,
      government: { ...base.government },
      economy: { ...base.economy },
      religiousPolicy: { ...base.religiousPolicy },
      eventProbabilities: { ...base.eventProbabilities },
      scheduledEvents: base.scheduledEvents.map((e) => ({ ...e })),
      challenges: (base.challenges ?? []).map((c) => ({ ...c })),
    };
  }, []);

  const resolveScenario = useCallback(
    (id: string): ScenarioConfig => {
      if (id === '__current__') {
        return { ...cloneScenario(currentScenario, sharedSeed), durationYears: horizonYears };
      }
      const p = SCENARIO_PRESETS[id] ?? SCENARIO_PRESETS.baseline!;
      const cloned = cloneScenario(p, sharedSeed);
      const sharedChallenges =
        (cloned.challenges?.length ?? 0) > 0
          ? cloned.challenges
          : (currentScenario.challenges ?? []).map((c) => ({ ...c }));
      return { ...cloned, durationYears: horizonYears, challenges: sharedChallenges };
    },
    [cloneScenario, currentScenario, sharedSeed, horizonYears]
  );

  const initBoth = useCallback(
    async (forkSpec: ForkComparatorSpec | null) => {
      const cA = clientARef.current;
      const cB = clientBRef.current;
      if (!cA || !cB) return;

      setIsPlaying(false);
      setBusy(true);
      setError(null);
      inFlightRef.current = true;
      seekSeqRef.current += 1;
      cacheARef.current.clear();
      cacheBRef.current.clear();
      try {
        if (forkSpec) {
          decreesARef.current = [];
          decreesBRef.current = [];
          const base = cloneScenario(forkSpec.baseScenario);
          const decrees = (forkSpec.appliedDecrees ?? []).filter(
            (d) => d.year <= forkSpec.forkYear
          );
          await cA.init(base);
          await cB.init(base);

          const applyDecreesAt = async (y: number) => {
            for (const d of decrees) {
              if (d.year === y) {
                await Promise.all([cA.applyDecree(d.decreeId), cB.applyDecree(d.decreeId)]);
              }
            }
          };

          await applyDecreesAt(0);
          if (forkSpec.forkYear > 0) {
            if (decrees.some((d) => d.year > 0)) {
              for (let y = 1; y <= forkSpec.forkYear; y++) {
                await Promise.all([cA.step(1), cB.step(1)]);
                await applyDecreesAt(y);
              }
            } else {
              await Promise.all([cA.step(forkSpec.forkYear), cB.step(forkSpec.forkYear)]);
            }
          }

          const aState = await cA.run(forkSpec.forkYear);
          const bForked = await cB.fork(forkSpec.forkYear, forkSpec.branchOverrides);

          cacheARef.current.set(aState.year, aState.latestSnapshot);
          cacheBRef.current.set(bForked.year, bForked.latestSnapshot);

          const forkedDurationB = forkSpec.branchOverrides.durationYears ?? base.durationYears;
          const maxForkDur = Math.max(base.durationYears, forkedDurationB);
          setDurationA(base.durationYears);
          setDurationB(forkedDurationB);
          setHorizonYears(maxForkDur);
          setHorizonDraft(String(maxForkDur));
          const forkedScen = cloneScenario({ ...base, ...forkSpec.branchOverrides });
          setSideA({
            city: aState.city,
            scenario: base,
            metrics: aState.metrics,
            events: aState.events,
            currentSnapshot: aState.latestSnapshot,
            currentSnapshotYear: aState.year,
            metaMap: new Map(aState.personsMeta.map((m) => [m.id, m])),
            civilizationEnded: aState.civilizationEnded,
            endYear: aState.endYear,
            endCause: aState.endCause,
            label: `${base.namePt} (original)`,
          });
          setSideB({
            city: bForked.city,
            scenario: forkedScen,
            metrics: bForked.metrics,
            events: bForked.events,
            currentSnapshot: bForked.latestSnapshot,
            currentSnapshotYear: bForked.year,
            metaMap: new Map(bForked.personsMeta.map((m) => [m.id, m])),
            civilizationEnded: bForked.civilizationEnded,
            endYear: bForked.endYear,
            endCause: bForked.endCause,
            label: forkSpec.branchOverrides.namePt ?? 'Linha Bifurcada',
          });
          setMaxYear(forkSpec.forkYear);
          setSyncYear(forkSpec.forkYear);
          setReportOpen(false);
        } else {
          const scenA = resolveScenario(presetAId);
          const scenB = resolveScenario(presetBId);
          const [resA, resB] = await Promise.all([cA.reset(scenA), cB.reset(scenB)]);
          // P1-8: o cenário atual leva os decretos aprovados em Simular, no mesmo ano.
          decreesARef.current = presetAId === '__current__' ? currentDecrees : [];
          decreesBRef.current = presetBId === '__current__' ? currentDecrees : [];
          const [decA0, decB0] = await Promise.all([
            applyDecreesAt(cA, 0, decreesARef.current),
            applyDecreesAt(cB, 0, decreesBRef.current),
          ]);

          cacheARef.current.set(0, resA.latestSnapshot);
          cacheBRef.current.set(0, resB.latestSnapshot);

          setDurationA(scenA.durationYears);
          setDurationB(scenB.durationYears);
          setSideA({
            city: resA.city,
            scenario: scenA,
            metrics: resA.metrics,
            events: [...resA.events, ...decA0],
            currentSnapshot: resA.latestSnapshot,
            currentSnapshotYear: 0,
            metaMap: new Map(resA.personsMeta.map((m) => [m.id, m])),
            civilizationEnded: resA.civilizationEnded,
            endYear: resA.endYear,
            endCause: resA.endCause,
            label: scenA.namePt,
          });
          setSideB({
            city: resB.city,
            scenario: scenB,
            metrics: resB.metrics,
            events: [...resB.events, ...decB0],
            currentSnapshot: resB.latestSnapshot,
            currentSnapshotYear: 0,
            metaMap: new Map(resB.personsMeta.map((m) => [m.id, m])),
            civilizationEnded: resB.civilizationEnded,
            endYear: resB.endYear,
            endCause: resB.endCause,
            label: scenB.namePt,
          });
          setMaxYear(0);
          setSyncYear(0);
          setReportOpen(false);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        inFlightRef.current = false;
        setBusy(false);
      }
    },
    [cloneScenario, presetAId, presetBId, resolveScenario, currentDecrees]
  );

  // Create and terminate both Web Workers cleanly
  useEffect(() => {
    const cA = new SimulationWorkerClient();
    const cB = new SimulationWorkerClient();
    clientARef.current = cA;
    clientBRef.current = cB;

    void initBoth(initialForkSpec);

    return () => {
      cA.terminate();
      cB.terminate();
      clientARef.current = null;
      clientBRef.current = null;
    };
  }, [initialForkSpec]); // dependências parciais de propósito

  const currentOptionLabel =
    currentDecrees.length > 0
      ? `Cenário Atual (${currentScenario.namePt}, com ${currentDecrees.length} ${currentDecrees.length === 1 ? 'decreto' : 'decretos'})`
      : `Cenário Atual (${currentScenario.namePt})`;
  const sideAYear = Math.max(0, sideA.metrics.length - 1);
  const sideBYear = Math.max(0, sideB.metrics.length - 1);
  const sideAReached = sideA.civilizationEnded || sideAYear >= durationA;
  const sideBReached = sideB.civilizationEnded || sideBYear >= durationB;
  const bothReachedHorizon = sideAReached && sideBReached;

  const applyHorizonLive = useCallback(async () => {
    const parsed = Number(horizonDraft.trim());
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setHorizonDraft(String(horizonYears));
      return;
    }
    const minAllowed = Math.max(1, sideAYear, sideBYear);
    const clamped = Math.max(minAllowed, Math.min(2000, Math.floor(parsed)));
    setHorizonDraft(String(clamped));
    if (clamped === horizonYears && durationA === clamped && durationB === clamped) return;

    setHorizonYears(clamped);
    setDurationA(clamped);
    setDurationB(clamped);
    setSideA((prev) =>
      prev.scenario ? { ...prev, scenario: { ...prev.scenario, durationYears: clamped } } : prev
    );
    setSideB((prev) =>
      prev.scenario ? { ...prev, scenario: { ...prev.scenario, durationYears: clamped } } : prev
    );

    const cA = clientARef.current;
    const cB = clientBRef.current;
    if (cA && cB && sideA.metrics.length > 0 && sideB.metrics.length > 0) {
      try {
        await Promise.all([cA.setDuration(clamped), cB.setDuration(clamped)]);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    }
  }, [
    horizonDraft,
    horizonYears,
    durationA,
    durationB,
    sideAYear,
    sideBYear,
    sideA.metrics.length,
    sideB.metrics.length,
  ]);

  const stepBoth = useCallback(
    async (years: number) => {
      const cA = clientARef.current;
      const cB = clientBRef.current;
      if (!cA || !cB || inFlightRef.current || bothReachedHorizon) return;
      inFlightRef.current = true;
      seekSeqRef.current += 1;
      setError(null);
      try {
        const [dA, dB] = await Promise.all([
          sideAReached ? Promise.resolve(null) : stepWithDecrees(cA, sideAYear, years, decreesARef.current),
          sideBReached ? Promise.resolve(null) : stepWithDecrees(cB, sideBYear, years, decreesBRef.current),
        ]);
        const targetYear = Math.max(dA?.year ?? sideAYear, dB?.year ?? sideBYear);

        if (dA) {
          cacheARef.current.set(dA.year, dA.latestSnapshot);
          setSideA((prev) => {
            const nextMeta = new Map(prev.metaMap);
            for (const m of dA.newPersonsMeta) nextMeta.set(m.id, m);
            return {
              ...prev,
              city: dA.city,
              metrics: [...prev.metrics, ...dA.newMetrics],
              events: [...prev.events, ...dA.newEvents],
              currentSnapshot: dA.latestSnapshot,
              currentSnapshotYear: dA.year,
              metaMap: nextMeta,
              civilizationEnded: dA.civilizationEnded,
              endYear: dA.endYear,
              endCause: dA.endCause,
            };
          });
        } else if (sideA.currentSnapshotYear !== sideAYear) {
          const snapA = cacheARef.current.get(sideAYear) ?? (await cA.getSnapshot(sideAYear));
          cacheARef.current.set(sideAYear, snapA);
          setSideA((prev) => ({
            ...prev,
            currentSnapshot: snapA,
            currentSnapshotYear: sideAYear,
          }));
        }

        if (dB) {
          cacheBRef.current.set(dB.year, dB.latestSnapshot);
          setSideB((prev) => {
            const nextMeta = new Map(prev.metaMap);
            for (const m of dB.newPersonsMeta) nextMeta.set(m.id, m);
            return {
              ...prev,
              city: dB.city,
              metrics: [...prev.metrics, ...dB.newMetrics],
              events: [...prev.events, ...dB.newEvents],
              currentSnapshot: dB.latestSnapshot,
              currentSnapshotYear: dB.year,
              metaMap: nextMeta,
              civilizationEnded: dB.civilizationEnded,
              endYear: dB.endYear,
              endCause: dB.endCause,
            };
          });
        } else if (sideB.currentSnapshotYear !== sideBYear) {
          const snapB = cacheBRef.current.get(sideBYear) ?? (await cB.getSnapshot(sideBYear));
          cacheBRef.current.set(sideBYear, snapB);
          setSideB((prev) => ({
            ...prev,
            currentSnapshot: snapB,
            currentSnapshotYear: sideBYear,
          }));
        }

        setMaxYear(targetYear);
        setSyncYear(targetYear);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
        setIsPlaying(false);
      } finally {
        inFlightRef.current = false;
      }
    },
    [
      bothReachedHorizon,
      sideAReached,
      sideBReached,
      sideAYear,
      sideBYear,
      sideA.currentSnapshotYear,
      sideB.currentSnapshotYear,
    ]
  );

  const seekBoth = useCallback(
    async (year: number) => {
      const clamped = Math.max(0, Math.min(maxYear, Math.round(year)));
      setSyncYear(clamped);

      const cA = clientARef.current;
      const cB = clientBRef.current;
      if (!cA || !cB) return;

      const reqSeq = ++seekSeqRef.current;
      try {
        const clampedA = Math.min(clamped, sideAYear);
        const clampedB = Math.min(clamped, sideBYear);

        const cachedA = cacheARef.current.get(clampedA);
        const cachedB = cacheBRef.current.get(clampedB);

        const [snapsA, snapsB] = await Promise.all([
          cachedA ? Promise.resolve(cachedA) : cA.getSnapshot(clampedA),
          cachedB ? Promise.resolve(cachedB) : cB.getSnapshot(clampedB),
        ]);

        if (!cachedA) cacheARef.current.set(clampedA, snapsA);
        if (!cachedB) cacheBRef.current.set(clampedB, snapsB);

        if (seekSeqRef.current !== reqSeq) return;

        setSideA((prev) =>
          prev.currentSnapshotYear === clampedA && prev.currentSnapshot === snapsA
            ? prev
            : { ...prev, currentSnapshot: snapsA, currentSnapshotYear: clampedA }
        );
        setSideB((prev) =>
          prev.currentSnapshotYear === clampedB && prev.currentSnapshot === snapsB
            ? prev
            : { ...prev, currentSnapshot: snapsB, currentSnapshotYear: clampedB }
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [maxYear, sideAYear, sideBYear]
  );

  useEffect(() => {
    if (!isActive && isPlaying) {
      setIsPlaying(false);
    }
  }, [isActive, isPlaying]);

  // Synced playback
  useEffect(() => {
    if (!isPlaying || !isActive) return;
    const timer = window.setInterval(() => {
      if (syncYear < maxYear) {
        void seekBoth(syncYear + 1);
      } else if (bothReachedHorizon) {
        setIsPlaying(false);
      } else {
        void stepBoth(1);
      }
    }, 220);
    return () => window.clearInterval(timer);
  }, [isPlaying, syncYear, maxYear, bothReachedHorizon, seekBoth, stepBoth]);

  const combinedSeries = useMemo(() => {
    const len = Math.max(sideA.metrics.length, sideB.metrics.length);
    const rows = [];
    for (let i = 0; i < len; i++) {
      const a = sideA.metrics[i];
      const b = sideB.metrics[i];
      rows.push({
        year: i,
        // S-05: a nota do ano pontua o crescimento desde o Ano 0 da própria execução.
        scoreA: a ? computeSnapshotScore(a, undefined, { reference: sideA.metrics[0] }).overall : null,
        scoreB: b ? computeSnapshotScore(b, undefined, { reference: sideB.metrics[0] }).overall : null,
        popA: a?.population ?? null,
        popB: b?.population ?? null,
        gdpA: a ? Math.round(a.gdpPerCapita) : null,
        gdpB: b ? Math.round(b.gdpPerCapita) : null,
        giniA: a ? roundTo(a.incomeGini, 3) : null,
        giniB: b ? roundTo(b.incomeGini, 3) : null,
        hapA: a ? roundTo(a.avgHappiness, 1) : null,
        hapB: b ? roundTo(b.avgHappiness, 1) : null,
        tfrA: a ? roundTo(a.totalFertilityRate, 2) : null,
        tfrB: b ? roundTo(b.totalFertilityRate, 2) : null,
        legA: a ? roundTo((a.legitimacy * 100), 1) : null,
        legB: b ? roundTo((b.legitimacy * 100), 1) : null,
        envA: a ? roundTo(a.environmentHealth, 1) : null,
        envB: b ? roundTo(b.environmentHealth, 1) : null,
      });
    }
    return rows;
  }, [sideA.metrics, sideB.metrics]);

  const mA = sideA.metrics[syncYear] ?? sideA.metrics[sideA.metrics.length - 1] ?? null;
  const mB = sideB.metrics[syncYear] ?? sideB.metrics[sideB.metrics.length - 1] ?? null;
  const snapScoreA = useMemo(
    () => (mA ? computeSnapshotScore(mA, undefined, { reference: sideA.metrics[0] }) : null),
    [mA, sideA.metrics]
  );
  const snapScoreB = useMemo(
    () => (mB ? computeSnapshotScore(mB, undefined, { reference: sideB.metrics[0] }) : null),
    [mB, sideB.metrics]
  );
  const fullScoreA = useMemo(
    () => (sideA.metrics.length > 0 ? computeScenarioScore(sideA.metrics, sideA.events) : null),
    [sideA.metrics, sideA.events]
  );
  const fullScoreB = useMemo(
    () => (sideB.metrics.length > 0 ? computeScenarioScore(sideB.metrics, sideB.events) : null),
    [sideB.metrics, sideB.events]
  );

  const comparatorReport = useMemo(() => {
    if (!reportOpen || !sideA.scenario || !sideB.scenario) return null;
    return buildComparatorReport({
      labelA: sideA.label || sideA.scenario.namePt,
      labelB: sideB.label || sideB.scenario.namePt,
      scenarioA: sideA.scenario,
      scenarioB: sideB.scenario,
      metricsA: sideA.metrics,
      metricsB: sideB.metrics,
      eventsA: sideA.events,
      eventsB: sideB.events,
      syncYear,
      sharedSeed,
    });
  }, [reportOpen, sideA, sideB, syncYear, sharedSeed]);

  const snapYearA = Math.min(syncYear, sideAYear);
  const snapYearB = Math.min(syncYear, sideBYear);
  const snapsA = sideA.currentSnapshot;
  const snapsB = sideB.currentSnapshot;

  const colorA = CHART.blue;
  const colorB = CHART.orange;
  const maxHorizon = Math.max(durationA, durationB);
  const canAdvanceOrReplay = syncYear < maxYear || !bothReachedHorizon;

  return (
    <main className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3 text-[13px]">
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-bad/40 bg-bad/10 px-3 py-2 text-[13px] text-bad"
        >
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            Erro no comparador: {error}
          </span>
          <button
            type="button"
            onClick={() => void initBoth(initialForkSpec)}
            className="rounded border border-bad/40 px-2 py-0.5 text-[13px] font-semibold hover:bg-bad/20"
          >
            Tentar novamente
          </button>
        </div>
      )}
      <h1 className="sr-only">Comparar lado a lado</h1>
      {/* Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3 py-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-2 max-sm:w-full">
          <label className="flex min-w-0 items-center gap-1.5 max-sm:w-full">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: colorA }} />
            <span className="font-semibold">A:</span>
            <select
              value={presetAId}
              onChange={(e) => setPresetAId(e.target.value)}
              className="min-w-0 flex-1 rounded border border-control bg-raised px-2 py-1"
            >
              <option value="__current__">{currentOptionLabel}</option>
              <ScenarioPresetOptions />
            </select>
          </label>

          <label className="flex min-w-0 items-center gap-1.5 max-sm:w-full">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: colorB }} />
            <span className="font-semibold">B:</span>
            <select
              value={presetBId}
              onChange={(e) => setPresetBId(e.target.value)}
              className="min-w-0 flex-1 rounded border border-control bg-raised px-2 py-1"
            >
              <ScenarioPresetOptions />
            </select>
          </label>

          <label className="flex items-center gap-1">
            <span className="text-muted">Semente:</span>
            <input
              type="number"
              min={1}
              value={sharedSeed}
              onChange={(e) => setSharedSeed(Math.max(1, Number(e.target.value) || 1))}
              className="w-16 rounded border border-control bg-raised px-1.5 py-1 tabular-nums"
            />
          </label>

          <label className="flex items-center gap-1">
            <span className="text-muted">Horizonte (anos):</span>
            <input
              type="number"
              min={Math.max(1, sideAYear, sideBYear)}
              max={2000}
              value={horizonDraft}
              onChange={(e) => setHorizonDraft(e.target.value)}
              onBlur={() => void applyHorizonLive()}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  void applyHorizonLive();
                  (e.target as HTMLInputElement).blur();
                } else if (e.key === 'Escape') {
                  setHorizonDraft(String(horizonYears));
                  (e.target as HTMLInputElement).blur();
                }
              }}
              title="Alterar duração (1 a 2000 anos; Enter aplica sem reiniciar)"
              className="w-16 rounded border border-control bg-raised px-1.5 py-1 tabular-nums"
            />
          </label>

          <button
            type="button"
            disabled={busy}
            onClick={() => void initBoth(null)}
            className="inline-flex items-center gap-1 rounded border border-border bg-raised px-2.5 py-1 font-semibold text-ink transition hover:bg-border"
          >
            <RotateCcw className="h-3 w-3" />
            Aplicar
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={!canAdvanceOrReplay}
            onClick={() => setIsPlaying((p) => !p)}
            className="inline-flex items-center gap-1 rounded bg-accent px-2.5 py-1 font-semibold text-on-accent hover:bg-accent disabled:opacity-40"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {isPlaying ? 'Pausar' : 'Reproduzir'}
          </button>
          <button
            type="button"
            disabled={!canAdvanceOrReplay}
            onClick={() => {
              setIsPlaying(false);
              if (syncYear < maxYear) void seekBoth(syncYear + 1);
              else void stepBoth(1);
            }}
            className="rounded border border-border px-2 py-1 font-medium hover:bg-raised disabled:opacity-40"
          >
            +1 ano
          </button>
          <button
            type="button"
            disabled={bothReachedHorizon}
            onClick={() => {
              setIsPlaying(false);
              void stepBoth(10);
            }}
            className="inline-flex items-center gap-1 rounded border border-border px-2 py-1 font-medium hover:bg-raised disabled:opacity-40"
          >
            <FastForward className="h-3 w-3" />
            +10 anos
          </button>
          <button
            type="button"
            disabled={bothReachedHorizon}
            onClick={() => {
              setIsPlaying(false);
              void stepBoth(60);
            }}
            className="rounded border border-border px-2 py-1 font-medium hover:bg-raised disabled:opacity-40"
          >
            +60 anos
          </button>
          <button
            type="button"
            disabled={busy || sideA.metrics.length === 0 || sideB.metrics.length === 0}
            onClick={() => {
              setIsPlaying(false);
              setReportOpen(true);
            }}
            className="inline-flex items-center gap-1 rounded border border-accent/40 bg-accent/15 px-2.5 py-1 font-semibold text-accent transition hover:bg-accent/25 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <FileText className="h-3 w-3" />
            Relatório da comparação
          </button>
        </div>
      </div>

      {/* Synced timeline slider */}
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface px-3 py-1.5">
        <span className="font-bold tabular-nums">Ano sincronizado: {syncYear}</span>
        <input
          type="range"
          aria-label="Ano sincronizado dos dois cenários"
          min={0}
          max={Math.max(0, maxYear)}
          value={syncYear}
          onChange={(e) => {
            setIsPlaying(false);
            void seekBoth(Number(e.target.value));
          }}
          className="h-1.5 flex-1 cursor-pointer accent-accent"
        />
        {fullScoreA && fullScoreB && (
          <div className="flex items-center gap-2 rounded-md border border-accent/30 bg-accent/10 px-2.5 py-0.5 text-[13px] tabular-nums">
            <span className="font-semibold text-accent">Nota do cenário:</span>
            <span className="font-bold" style={{ color: colorA }}>
              A {formatNum(fullScoreA.overall, 2)}
            </span>
            <span className="text-muted">vs</span>
            <span className="font-bold" style={{ color: colorB }}>
              B {formatNum(fullScoreB.overall, 2)}
            </span>
          </div>
        )}
        <span className="tabular-nums text-muted">
          Simulado: {maxYear}/{maxHorizon}
        </span>
      </div>

      {/* Um seletor de visão só, acima dos dois palcos (D-09) */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Tabs<StageViewMode>
          idBase="comparator-stage"
          ariaLabel="Visão dos dois palcos"
          variant="pill"
          value={stageView === 'charts' || stageView === 'ledger' ? 'city' : stageView}
          onChange={setStageView}
          items={VIEW_TABS.filter((t) => t.id !== 'charts' && t.id !== 'ledger').map((t) => ({ id: t.id, label: t.label }))}
        />
        {stageView === 'city' && (
          <div role="group" aria-label="Vista da cidade" className="flex rounded-control border border-border p-0.5">
            {CITY_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                aria-pressed={cityMode === m.id}
                title={m.hint}
                onClick={() => setCityMode(m.id)}
                className={`min-h-8 rounded-[4px] px-2.5 text-[12px] transition ${
                  cityMode === m.id ? 'bg-raised font-semibold text-ink' : 'text-muted hover:text-ink'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Side-by-side Stages */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="flex h-80 flex-col">
          <div className="mb-1 flex items-center justify-between px-1 font-semibold">
            <span className="truncate" style={{ color: colorA }}>
              Cenário A: {sideA.label || MAP_COLOR_MODE_LABELS[colorMode]}
            </span>
            <span className="flex shrink-0 items-center gap-1.5 tabular-nums text-muted">
              Ano {sideAYear}/{durationA}
              {mA ? ` · ${mA.population} hab.` : ''}
              {sideA.civilizationEnded && (
                <span
                  title={sideA.endCause ?? undefined}
                  className="rounded border border-bad/40 bg-bad/15 px-1.5 py-0.5 text-[13px] font-semibold text-bad"
                >
                  Extinto no Ano {sideA.endYear ?? sideA.metrics[sideA.metrics.length - 1]?.year ?? sideAYear}
                </span>
              )}
            </span>
          </div>
          <div className="min-h-0 flex-1">
            <CivilizationStage
              activeView={stageView}
              onChangeView={setStageView}
              city={sideA.city}
              snapshots={snapsA}
              personsMetaMap={sideA.metaMap}
              metrics={sideA.metrics}
              events={sideA.events}
              selectedPersonId={null}
              pinnedIds={[]}
              followPersonId={null}
              isPlaying={isPlaying}
              darkTheme={darkTheme}
              colorMode={colorMode}
              onChangeColorMode={setColorMode}
              heatmapMode="none"
              onChangeHeatmapMode={() => {}}
              onSelectPerson={() => {}}
              onSeekYear={(y) => {
                setIsPlaying(false);
                void seekBoth(y);
              }}
              civilizationEnded={sideA.civilizationEnded}
              viewYear={snapYearA}
              maxYear={sideAYear}
              endYear={sideA.endYear}
              activeChallenges={mA?.activeChallenges}
              activeRulerPersonId={mA?.activeRuler?.personId ?? null}
              activeEventTypes={mA?.activeEventTypes}
              opinionLeaders={mA?.opinionLeaders}
              compact
              hideBar
              cityMode={cityMode}
              onChangeCityMode={setCityMode}
            />
          </div>
        </div>

        <div className="flex h-80 flex-col">
          <div className="mb-1 flex items-center justify-between px-1 font-semibold">
            <span className="truncate" style={{ color: colorB }}>
              Cenário B: {sideB.label}
            </span>
            <span className="flex shrink-0 items-center gap-1.5 tabular-nums text-muted">
              Ano {sideBYear}/{durationB}
              {mB ? ` · ${mB.population} hab.` : ''}
              {sideB.civilizationEnded && (
                <span
                  title={sideB.endCause ?? undefined}
                  className="rounded border border-bad/40 bg-bad/15 px-1.5 py-0.5 text-[13px] font-semibold text-bad"
                >
                  Extinto no Ano {sideB.endYear ?? sideB.metrics[sideB.metrics.length - 1]?.year ?? sideBYear}
                </span>
              )}
            </span>
          </div>
          <div className="min-h-0 flex-1">
            <CivilizationStage
              activeView={stageView}
              onChangeView={setStageView}
              city={sideB.city}
              snapshots={snapsB}
              personsMetaMap={sideB.metaMap}
              metrics={sideB.metrics}
              events={sideB.events}
              selectedPersonId={null}
              pinnedIds={[]}
              followPersonId={null}
              isPlaying={isPlaying}
              darkTheme={darkTheme}
              colorMode={colorMode}
              onChangeColorMode={setColorMode}
              heatmapMode="none"
              onChangeHeatmapMode={() => {}}
              onSelectPerson={() => {}}
              onSeekYear={(y) => {
                setIsPlaying(false);
                void seekBoth(y);
              }}
              civilizationEnded={sideB.civilizationEnded}
              viewYear={snapYearB}
              maxYear={sideBYear}
              endYear={sideB.endYear}
              activeChallenges={mB?.activeChallenges}
              activeRulerPersonId={mB?.activeRuler?.personId ?? null}
              activeEventTypes={mB?.activeEventTypes}
              opinionLeaders={mB?.opinionLeaders}
              compact
              hideBar
              cityMode={cityMode}
              onChangeCityMode={setCityMode}
            />
          </div>
        </div>
      </div>

      {/* Overlaid Comparison Charts (4x2 symmetrical grid — zero orphan cards) */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        <OverlayChart title="Nota (0 a 10)" data={combinedSeries} keyA="scoreA" keyB="scoreB" colorA={colorA} colorB={colorB} syncYear={syncYear} domain={[0, 10]} />
        <OverlayChart title="População (habitantes)" data={combinedSeries} keyA="popA" keyB="popB" colorA={colorA} colorB={colorB} syncYear={syncYear} />
        <OverlayChart title="Renda por pessoa (US$/ano)" data={combinedSeries} keyA="gdpA" keyB="gdpB" colorA={colorA} colorB={colorB} syncYear={syncYear} />
        <OverlayChart title="Desigualdade de renda (Gini, 0 a 1)" data={combinedSeries} keyA="giniA" keyB="giniB" colorA={colorA} colorB={colorB} syncYear={syncYear} domain={[0, 1]} />
        <OverlayChart title="Felicidade (0 a 100)" data={combinedSeries} keyA="hapA" keyB="hapB" colorA={colorA} colorB={colorB} syncYear={syncYear} domain={[0, 100]} />
        <OverlayChart title="Filhos por mulher (TFR)" data={combinedSeries} keyA="tfrA" keyB="tfrB" colorA={colorA} colorB={colorB} syncYear={syncYear} />
        <OverlayChart title="Legitimidade (%)" data={combinedSeries} keyA="legA" keyB="legB" colorA={colorA} colorB={colorB} syncYear={syncYear} domain={[0, 100]} />
        <OverlayChart title="Saúde ambiental (%)" data={combinedSeries} keyA="envA" keyB="envB" colorA={colorA} colorB={colorB} syncYear={syncYear} domain={[0, 100]} />
      </div>

      {/* Final Differences Table */}
      {mA && mB && (
        <div className="rounded-xl border border-border bg-surface p-3">
          <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-muted">
            Diferenças no ano {syncYear}
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left tabular-nums text-[13px]">
              <thead>
                <tr className="border-b border-border text-muted">
                  <th scope="col" className="py-1.5 font-medium">Indicador</th>
                  <th scope="col" className="py-1.5 text-right font-medium" style={{ color: colorA }}>Cenário A</th>
                  <th scope="col" className="py-1.5 text-right font-medium" style={{ color: colorB }}>Cenário B</th>
                  <th scope="col" className="py-1.5 text-right font-medium">Diferença (B − A)</th>
                </tr>
              </thead>
              <tbody>
                {snapScoreA && snapScoreB && (
                  <DiffRow label="Nota no ano (0 a 10)" a={snapScoreA.overall} b={snapScoreB.overall} fmt={(v) => formatNum(v, 2)} digits={2} />
                )}
                <DiffRow label="População" a={mA.population} b={mB.population} fmt={(v) => `${Math.round(v)}`} />
                <DiffRow label="Renda por pessoa" a={mA.gdpPerCapita} b={mB.gdpPerCapita} fmt={formatUsdText} kind="relative" />
                <DiffRow label="Desigualdade de renda (Gini)" a={mA.incomeGini} b={mB.incomeGini} fmt={(v) => formatNum(v, 3)} invertGood digits={3} />
                <DiffRow label="Desigualdade de patrimônio (Gini)" a={mA.wealthGini} b={mB.wealthGini} fmt={(v) => formatNum(v, 3)} invertGood digits={3} />
                <DiffRow label="Felicidade" a={mA.avgHappiness} b={mB.avgHappiness} fmt={(v) => formatNum(v, 1)} digits={1} />
                <DiffRow label="Expectativa de vida" a={mA.lifeExpectancy} b={mB.lifeExpectancy} fmt={(v) => `${formatNum(v, 1)} anos`} digits={1} />
                <DiffRow
                  label="Idade média ao morrer (10 anos)"
                  a={mA.meanAgeAtDeath ?? 0}
                  b={mB.meanAgeAtDeath ?? 0}
                  fmt={(v) => (v > 0 ? `${formatNum(v, 1)} anos` : '—')}
                  digits={1}
                />
                <DiffRow label="Filhos por mulher (TFR)" a={mA.totalFertilityRate} b={mB.totalFertilityRate} fmt={(v) => formatNum(v, 2)} digits={2} />
                <DiffRow label="Legitimidade" a={mA.legitimacy} b={mB.legitimacy} fmt={(v) => formatPct(v, 1)} kind="pp" ppScale={100} />
                <DiffRow label="Saúde ambiental" a={mA.environmentHealth} b={mB.environmentHealth} fmt={(v) => `${formatNum(v, 1)}%`} kind="pp" />
              </tbody>
            </table>
          </div>
        </div>
      )}
      <ComparatorReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        report={comparatorReport}
        narrative={narrative}
        colorA={colorA}
        colorB={colorB}
        hasInterventions={
          Boolean(initialForkSpec) ||
          (currentDecrees.length > 0 && (presetAId === '__current__' || presetBId === '__current__'))
        }
      />
    </main>
  );
};
