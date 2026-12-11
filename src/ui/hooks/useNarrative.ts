import { useCallback, useEffect, useRef, useState } from 'react';
import type { ComparatorFullReport, MonteCarloFullReport } from '../narrative/advancedReports';
import type { BiographyFacts, DiaryFacts, ScenarioSummaryFacts } from '../narrative/factExtractor';
import {
  type GeminiNarrativeModel,
  generateBiographyNarrative,
  generateComparatorNarrative,
  generateDiaryNarrative,
  generateMonteCarloNarrative,
  generateScenarioSummaryNarrative,
  type NarrativeResult,
} from '../narrative/geminiNarrator';

export function buildDiaryCacheKey(runKey: string, personId: number, year: number): string {
  return `${runKey}:diary:${personId}:${year}`;
}

export function buildBioCacheKey(runKey: string, personId: number): string {
  return `${runKey}:bio:${personId}`;
}

export function buildSummaryCacheKey(runKey: string, endYear: number): string {
  return `${runKey}:summary:${endYear}`;
}

export interface RequestNarrativeOptions {
  preferGemini?: boolean;
  forceRefresh?: boolean;
}

export interface NarrativeController {
  runKey: string;
  apiKey: string;
  setApiKey: (key: string) => void;
  hasApiKey: boolean;
  model: GeminiNarrativeModel;
  setModel: (model: GeminiNarrativeModel) => void;
  autoGeminiForPinned: boolean;
  setAutoGeminiForPinned: (enabled: boolean) => void;
  diaryCache: Record<string, NarrativeResult>;
  bioCache: Record<string, NarrativeResult>;
  summaryCache: Record<string, NarrativeResult>;
  comparatorCache: Record<string, NarrativeResult>;
  monteCarloCache: Record<string, NarrativeResult>;
  loadingDiaryKey: string | null;
  loadingBioKey: string | null;
  loadingSummaryKey: string | null;
  loadingComparatorKey: string | null;
  loadingMonteCarloKey: string | null;
  requestDiary: (facts: DiaryFacts, opts?: RequestNarrativeOptions) => Promise<NarrativeResult>;
  requestBiography: (
    facts: BiographyFacts,
    opts?: RequestNarrativeOptions
  ) => Promise<NarrativeResult>;
  requestSummary: (
    facts: ScenarioSummaryFacts,
    opts?: RequestNarrativeOptions
  ) => Promise<NarrativeResult>;
  requestComparatorSummary: (
    cacheKey: string,
    report: ComparatorFullReport,
    opts?: RequestNarrativeOptions
  ) => Promise<NarrativeResult>;
  requestMonteCarloSummary: (
    cacheKey: string,
    report: MonteCarloFullReport,
    opts?: RequestNarrativeOptions
  ) => Promise<NarrativeResult>;
  clearCache: () => void;
}

export function useNarrative(runKey: string): NarrativeController {
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState<GeminiNarrativeModel>('gemini-3.5-flash-lite');
  const [autoGeminiForPinned, setAutoGeminiForPinned] = useState(false);

  const [diaryCache, setDiaryCache] = useState<Record<string, NarrativeResult>>({});
  const [bioCache, setBioCache] = useState<Record<string, NarrativeResult>>({});
  const [summaryCache, setSummaryCache] = useState<Record<string, NarrativeResult>>({});
  const [comparatorCache, setComparatorCache] = useState<Record<string, NarrativeResult>>({});
  const [monteCarloCache, setMonteCarloCache] = useState<Record<string, NarrativeResult>>({});

  const [loadingDiaryKey, setLoadingDiaryKey] = useState<string | null>(null);
  const [loadingBioKey, setLoadingBioKey] = useState<string | null>(null);
  const [loadingSummaryKey, setLoadingSummaryKey] = useState<string | null>(null);
  const [loadingComparatorKey, setLoadingComparatorKey] = useState<string | null>(null);
  const [loadingMonteCarloKey, setLoadingMonteCarloKey] = useState<string | null>(null);

  const runKeyRef = useRef(runKey);
  const diaryCacheRef = useRef(diaryCache);
  const bioCacheRef = useRef(bioCache);
  const summaryCacheRef = useRef(summaryCache);
  const comparatorCacheRef = useRef(comparatorCache);
  const monteCarloCacheRef = useRef(monteCarloCache);

  diaryCacheRef.current = diaryCache;
  bioCacheRef.current = bioCache;
  summaryCacheRef.current = summaryCache;
  comparatorCacheRef.current = comparatorCache;
  monteCarloCacheRef.current = monteCarloCache;

  const clearCache = useCallback(() => {
    setDiaryCache({});
    setBioCache({});
    setSummaryCache({});
    setComparatorCache({});
    setMonteCarloCache({});
    setLoadingDiaryKey(null);
    setLoadingBioKey(null);
    setLoadingSummaryKey(null);
    setLoadingComparatorKey(null);
    setLoadingMonteCarloKey(null);
  }, []);

  useEffect(() => {
    runKeyRef.current = runKey;
    clearCache();
  }, [runKey, clearCache]);

  const trimmedKey = apiKey.trim();
  const hasApiKey = trimmedKey.length > 0;

  const requestDiary = useCallback(
    async (facts: DiaryFacts, opts: RequestNarrativeOptions = {}): Promise<NarrativeResult> => {
      const activeRunKey = runKeyRef.current;
      const cacheKey = buildDiaryCacheKey(activeRunKey, facts.personId, facts.year);
      const existing = diaryCacheRef.current[cacheKey];
      const wantGemini = Boolean(opts.preferGemini && trimmedKey);

      if (!opts.forceRefresh && existing) {
        if (!wantGemini || (existing.source === 'gemini' && existing.model === model)) {
          return existing;
        }
      }

      if (wantGemini) setLoadingDiaryKey(cacheKey);
      try {
        const res = await generateDiaryNarrative(facts, {
          apiKey: wantGemini ? trimmedKey : '',
          model,
        });
        if (runKeyRef.current === activeRunKey) {
          setDiaryCache((prev) => ({ ...prev, [cacheKey]: res }));
        }
        return res;
      } finally {
        if (wantGemini) {
          setLoadingDiaryKey((curr) => (curr === cacheKey ? null : curr));
        }
      }
    },
    [trimmedKey, model]
  );

  const requestBiography = useCallback(
    async (facts: BiographyFacts, opts: RequestNarrativeOptions = {}): Promise<NarrativeResult> => {
      const activeRunKey = runKeyRef.current;
      const cacheKey = buildBioCacheKey(activeRunKey, facts.personId);
      const existing = bioCacheRef.current[cacheKey];
      const wantGemini = Boolean(opts.preferGemini && trimmedKey);

      if (!opts.forceRefresh && existing) {
        if (!wantGemini || (existing.source === 'gemini' && existing.model === model)) {
          return existing;
        }
      }

      if (wantGemini) setLoadingBioKey(cacheKey);
      try {
        const res = await generateBiographyNarrative(facts, {
          apiKey: wantGemini ? trimmedKey : '',
          model,
        });
        if (runKeyRef.current === activeRunKey) {
          setBioCache((prev) => ({ ...prev, [cacheKey]: res }));
        }
        return res;
      } finally {
        if (wantGemini) {
          setLoadingBioKey((curr) => (curr === cacheKey ? null : curr));
        }
      }
    },
    [trimmedKey, model]
  );

  const requestSummary = useCallback(
    async (
      facts: ScenarioSummaryFacts,
      opts: RequestNarrativeOptions = {}
    ): Promise<NarrativeResult> => {
      const activeRunKey = runKeyRef.current;
      const cacheKey = buildSummaryCacheKey(activeRunKey, facts.endYear);
      const existing = summaryCacheRef.current[cacheKey];
      const wantGemini = Boolean(opts.preferGemini && trimmedKey);

      if (!opts.forceRefresh && existing) {
        if (!wantGemini || (existing.source === 'gemini' && existing.model === model)) {
          return existing;
        }
      }

      if (wantGemini) setLoadingSummaryKey(cacheKey);
      try {
        const res = await generateScenarioSummaryNarrative(facts, {
          apiKey: wantGemini ? trimmedKey : '',
          model,
        });
        if (runKeyRef.current === activeRunKey) {
          setSummaryCache((prev) => ({ ...prev, [cacheKey]: res }));
        }
        return res;
      } finally {
        if (wantGemini) {
          setLoadingSummaryKey((curr) => (curr === cacheKey ? null : curr));
        }
      }
    },
    [trimmedKey, model]
  );

  const requestComparatorSummary = useCallback(
    async (
      cacheKey: string,
      report: ComparatorFullReport,
      opts: RequestNarrativeOptions = {}
    ): Promise<NarrativeResult> => {
      const existing = comparatorCacheRef.current[cacheKey];
      const wantGemini = Boolean(opts.preferGemini && trimmedKey);

      if (!opts.forceRefresh && existing) {
        if (!wantGemini || (existing.source === 'gemini' && existing.model === model)) {
          return existing;
        }
      }

      if (wantGemini) setLoadingComparatorKey(cacheKey);
      try {
        const res = await generateComparatorNarrative(report, {
          apiKey: wantGemini ? trimmedKey : '',
          model,
        });
        setComparatorCache((prev) => ({ ...prev, [cacheKey]: res }));
        return res;
      } finally {
        if (wantGemini) {
          setLoadingComparatorKey((curr) => (curr === cacheKey ? null : curr));
        }
      }
    },
    [trimmedKey, model]
  );

  const requestMonteCarloSummary = useCallback(
    async (
      cacheKey: string,
      report: MonteCarloFullReport,
      opts: RequestNarrativeOptions = {}
    ): Promise<NarrativeResult> => {
      const existing = monteCarloCacheRef.current[cacheKey];
      const wantGemini = Boolean(opts.preferGemini && trimmedKey);

      if (!opts.forceRefresh && existing) {
        if (!wantGemini || (existing.source === 'gemini' && existing.model === model)) {
          return existing;
        }
      }

      if (wantGemini) setLoadingMonteCarloKey(cacheKey);
      try {
        const res = await generateMonteCarloNarrative(report, {
          apiKey: wantGemini ? trimmedKey : '',
          model,
        });
        setMonteCarloCache((prev) => ({ ...prev, [cacheKey]: res }));
        return res;
      } finally {
        if (wantGemini) {
          setLoadingMonteCarloKey((curr) => (curr === cacheKey ? null : curr));
        }
      }
    },
    [trimmedKey, model]
  );

  return {
    runKey,
    apiKey,
    setApiKey,
    hasApiKey,
    model,
    setModel,
    autoGeminiForPinned,
    setAutoGeminiForPinned,
    diaryCache,
    bioCache,
    summaryCache,
    comparatorCache,
    monteCarloCache,
    loadingDiaryKey,
    loadingBioKey,
    loadingSummaryKey,
    loadingComparatorKey,
    loadingMonteCarloKey,
    requestDiary,
    requestBiography,
    requestSummary,
    requestComparatorSummary,
    requestMonteCarloSummary,
    clearCache,
  };
}
