import { Sparkles } from 'lucide-react';
import React, { useMemo } from 'react';
import type { PersonStaticMeta, YearMetrics } from '../../../engine/types';
import { buildBioCacheKey, type NarrativeController } from '../../hooks/useNarrative';
import type { SelectedPersonDetails } from '../../hooks/useSimulation';
import { extractBiographyFacts } from '../../narrative/factExtractor';
import { generateTemplateBiography } from '../../narrative/templateNarrator';

interface PersonBiographyProps {
  meta: PersonStaticMeta;
  selectedDetails: SelectedPersonDetails | null;
  metrics: YearMetrics[];
  personsMetaMap: Map<number, PersonStaticMeta>;
  activeGovernmentNamePt: string;
  narrative: NarrativeController;
}

/** Biografia final de quem já morreu (D-16: saiu de PersonPanel). */
export const PersonBiography: React.FC<PersonBiographyProps> = ({
  meta,
  selectedDetails,
  metrics,
  personsMetaMap,
  activeGovernmentNamePt,
  narrative,
}) => {
  const relations = selectedDetails?.relations ?? null;
  const bioFacts = useMemo(() => {
    if (!meta || !selectedDetails || selectedDetails.personId !== meta.id) return null;
    return extractBiographyFacts({
      meta,
      snapshots: selectedDetails.snapshots,
      personEvents: selectedDetails.events,
      relations,
      personsMetaMap,
      metrics,
      fallbackGovernmentNamePt: activeGovernmentNamePt,
    });
  }, [meta, selectedDetails, relations, personsMetaMap, metrics, activeGovernmentNamePt]);

  const bioCacheKey = bioFacts ? buildBioCacheKey(narrative.runKey, bioFacts.personId) : '';
  const cachedBio = bioCacheKey ? narrative.bioCache[bioCacheKey] : undefined;
  const bioFallbackText = useMemo(
    () => (bioFacts ? generateTemplateBiography(bioFacts) : ''),
    [bioFacts]
  );
  const displayedBio =
    cachedBio ?? (bioFallbackText ? { text: bioFallbackText, source: 'template' as const } : null);
  const isLoadingBio = Boolean(bioCacheKey && narrative.loadingBioKey === bioCacheKey);

  if (!(bioFacts && displayedBio)) return null;
  return (
          <div className="space-y-2 rounded-lg border border-bad/30 bg-bad/5 p-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-bad">
            Biografia Final · Ano {bioFacts.deathYear}
          </span>
          {narrative.hasApiKey && (
            <button
              type="button"
              disabled={isLoadingBio}
              onClick={() =>
                void narrative.requestBiography(bioFacts, {
                  preferGemini: true,
                  forceRefresh: true,
                })
              }
              className="inline-flex items-center gap-1 rounded border border-bad/40 bg-surface/80 px-2 py-0.5 text-[13px] font-semibold text-bad hover:bg-surface disabled:opacity-50"
            >
              <Sparkles className="h-3 w-3" />
              {isLoadingBio ? 'Gerando...' : 'Gerar com Gemini'}
            </button>
          )}
        </div>
        <p className="text-[13px] leading-relaxed text-ink">
          {displayedBio.text}
        </p>
      </div>
  );
};
