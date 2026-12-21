import { BookOpen, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import React, { useEffect, useMemo } from 'react';
import type { PersonStaticMeta, SimulationEvent, YearMetrics } from '../../../engine/types';
import { buildDiaryCacheKey, type NarrativeController } from '../../hooks/useNarrative';
import type { SelectedPersonDetails } from '../../hooks/useSimulation';
import { extractDiaryFacts } from '../../narrative/factExtractor';
import { generateTemplateDiary } from '../../narrative/templateNarrator';

interface PersonDiaryProps {
  meta: PersonStaticMeta;
  selectedDetails: SelectedPersonDetails | null;
  allEvents: SimulationEvent[];
  metrics: YearMetrics[];
  personsMetaMap: Map<number, PersonStaticMeta>;
  activeGovernmentNamePt: string;
  activeEconomyNamePt: string;
  viewYear: number;
  isPinned: boolean;
  isPlaying: boolean;
  narrative: NarrativeController;
  onOpenNarrativeConfig: () => void;
  onSeekYear: (year: number) => void;
}

/** Diário anual da pessoa, em modelo ou por Gemini (D-16: saiu de PersonPanel). */
export const PersonDiary: React.FC<PersonDiaryProps> = ({
  meta,
  selectedDetails,
  allEvents,
  metrics,
  personsMetaMap,
  activeGovernmentNamePt,
  activeEconomyNamePt,
  viewYear,
  isPinned,
  isPlaying,
  narrative,
  onOpenNarrativeConfig,
  onSeekYear,
}) => {
  const relations = selectedDetails?.relations ?? null;
  const personYears = useMemo(() => {
    if (!selectedDetails) return [];
    return selectedDetails.snapshots.map((s) => s.year);
  }, [selectedDetails]);

  const minDiaryYear = personYears.length > 0 ? personYears[0] : viewYear;
  const maxDiaryYear = personYears.length > 0 ? personYears[personYears.length - 1] : viewYear;
  const effectiveDiaryYear = Math.max(minDiaryYear, Math.min(maxDiaryYear, viewYear));

  const diaryFacts = useMemo(() => {
    if (!meta || !selectedDetails || selectedDetails.personId !== meta.id) return null;
    return extractDiaryFacts({
      meta,
      snapshots: selectedDetails.snapshots,
      personEvents: selectedDetails.events,
      allEvents,
      metrics,
      relations,
      personsMetaMap,
      year: effectiveDiaryYear,
      governmentNamePt: activeGovernmentNamePt,
      economyNamePt: activeEconomyNamePt,
    });
  }, [
    meta,
    selectedDetails,
    allEvents,
    metrics,
    relations,
    personsMetaMap,
    effectiveDiaryYear,
    activeGovernmentNamePt,
    activeEconomyNamePt,
  ]);

  const diaryAge = diaryFacts
    ? selectedDetails?.snapshots.find((s) => s.year === diaryFacts.year)?.age ?? null
    : null;

  const diaryCacheKey = diaryFacts
    ? buildDiaryCacheKey(narrative.runKey, diaryFacts.personId, diaryFacts.year)
    : '';
  const cachedDiary = diaryCacheKey ? narrative.diaryCache[diaryCacheKey] : undefined;
  const diaryFallbackText = useMemo(
    () => (diaryFacts ? generateTemplateDiary(diaryFacts) : ''),
    [diaryFacts]
  );
  const displayedDiary =
    cachedDiary ?? (diaryFallbackText ? { text: diaryFallbackText, source: 'template' as const } : null);
  const isLoadingDiary = Boolean(diaryCacheKey && narrative.loadingDiaryKey === diaryCacheKey);

  // Optional auto-generation via Gemini when inspecting a pinned character (only while paused)
  useEffect(() => {
    if (!diaryFacts || !isPinned || !narrative.autoGeminiForPinned || !narrative.hasApiKey || isPlaying) {
      return;
    }
    if (cachedDiary?.source === 'gemini' && cachedDiary.model === narrative.model) {
      return;
    }
    void narrative.requestDiary(diaryFacts, { preferGemini: true });
  }, [
    diaryFacts,
    isPinned,
    narrative.autoGeminiForPinned,
    narrative.hasApiKey,
    narrative.model,
    narrative.requestDiary,
    isPlaying,
    cachedDiary,
  ]);

  if (!(diaryFacts && displayedDiary)) return null;
  return (
          <div className="space-y-2 rounded-lg border border-border bg-surface p-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <BookOpen className="h-3.5 w-3.5 text-accent" />
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
              Diário Anual · Ano {diaryFacts.year}
              {diaryAge !== null && ` · ${diaryAge} ${diaryAge === 1 ? 'ano' : 'anos'} de idade`}
            </span>
            <span
              className={`rounded-full px-1.5 py-0.5 text-[13px] font-semibold ${
                displayedDiary.source === 'gemini'
                  ? 'bg-good/15 text-good'
                  : 'bg-border text-muted'
              }`}
            >
              {displayedDiary.source === 'gemini' ? 'Gemini' : 'Template'}
            </span>
          </div>
  
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={diaryFacts.year <= minDiaryYear}
              onClick={() => onSeekYear(diaryFacts.year - 1)}
              aria-label="Ano anterior do diário"
              className="rounded border border-border p-0.5 text-muted hover:bg-raised disabled:opacity-35"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={diaryFacts.year >= maxDiaryYear}
              onClick={() => onSeekYear(diaryFacts.year + 1)}
              aria-label="Próximo ano do diário"
              className="rounded border border-border p-0.5 text-muted hover:bg-raised disabled:opacity-35"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
  
        <p className="rounded-md bg-raised p-2 text-[13px] leading-relaxed text-ink">
          {displayedDiary.text}
        </p>
  
        {displayedDiary.fallbackReason && (
          <p className="text-[13px] text-warn">
            {displayedDiary.fallbackReason}
          </p>
        )}
  
        <div className="flex items-center justify-between gap-2">
          {!isPinned && (
            <span className="text-[13px] text-muted">
              Dica: clique em "Acompanhar" para fixar e acompanhar os diários.
            </span>
          )}
          {narrative.hasApiKey ? (
            <button
              type="button"
              disabled={isLoadingDiary}
              onClick={() =>
                void narrative.requestDiary(diaryFacts, {
                  preferGemini: true,
                  forceRefresh: true,
                })
              }
              className="ml-auto inline-flex items-center gap-1 rounded border border-accent/40 bg-accent/10 px-2 py-0.5 text-[13px] font-semibold text-accent transition hover:bg-accent/20 disabled:opacity-50"
            >
              <Sparkles className="h-3 w-3" />
              {isLoadingDiary
                ? 'Gerando...'
                : displayedDiary.source === 'gemini'
                  ? 'Regenerar Gemini'
                  : 'Narrar com Gemini'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenNarrativeConfig}
              className="ml-auto text-[13px] font-medium text-accent hover:underline"
            >
              Ativar Gemini (opcional)
            </button>
          )}
        </div>
      </div>
  );
};
