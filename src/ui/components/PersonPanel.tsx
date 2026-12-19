import React, { useMemo, useState } from 'react';
import type {
  PersonStaticMeta,
  PersonYearSnapshot,
  SimulationEvent,
  YearMetrics,
} from '../../engine/types';
import type { NarrativeController } from '../hooks/useNarrative';
import type { SelectedPersonDetails } from '../hooks/useSimulation';
import { DISTRICT_LABELS } from '../utils/format';
import { PersonBiography } from './person/PersonBiography';
import { PersonDiary } from './person/PersonDiary';
import { PersonGenealogy } from './person/PersonGenealogy';
import { PersonHeader } from './person/PersonHeader';
import { PersonLifeTimeline } from './person/PersonLifeTimeline';
import { PersonSearch } from './person/PersonSearch';
import { PersonTrajectoryCharts } from './person/PersonTrajectoryCharts';

interface PersonPanelProps {
  snapshots: PersonYearSnapshot[];
  personsMetaMap: Map<number, PersonStaticMeta>;
  selectedPersonId: number | null;
  selectedDetails: SelectedPersonDetails | null;
  pinnedIds: number[];
  followPersonId: number | null;
  viewYear: number;
  metrics: YearMetrics[];
  allEvents: SimulationEvent[];
  /** Último ano simulado. A fé privada só existe para esse ano. */
  latestYear: number;
  loadPrivateFaith?: (personId: number) => Promise<string | null>;
  activeGovernmentNamePt: string;
  activeEconomyNamePt: string;
  isPlaying: boolean;
  narrative: NarrativeController;
  onOpenNarrativeConfig: () => void;
  onSelectPerson: (id: number) => void;
  onTogglePin: (id: number) => void;
  onToggleFollow: (id: number) => void;
  onSeekYear: (year: number) => void;
}

export const PersonPanel: React.FC<PersonPanelProps> = ({
  snapshots,
  personsMetaMap,
  selectedPersonId,
  selectedDetails,
  pinnedIds,
  followPersonId,
  viewYear,
  metrics,
  allEvents,
  latestYear,
  loadPrivateFaith,
  activeGovernmentNamePt,
  activeEconomyNamePt,
  isPlaying,
  narrative,
  onOpenNarrativeConfig,
  onSelectPerson,
  onTogglePin,
  onToggleFollow,
  onSeekYear,
}) => {
  const [query, setQuery] = useState('');

  const livingList = useMemo(() => {
    const q = query.trim().toLowerCase();
    return snapshots
      .filter((s) => s.alive)
      .filter((s) => {
        if (!q) return true;
        const meta = personsMetaMap.get(s.personId);
        return (
          meta?.name.toLowerCase().includes(q) ||
          meta?.country.toLowerCase().includes(q) ||
          DISTRICT_LABELS[s.district].toLowerCase().includes(q)
        );
      })
      .slice(0, 40);
  }, [snapshots, personsMetaMap, query]);

  const currentSnap = useMemo(() => {
    if (selectedPersonId === null) return null;
    const fromYear = snapshots.find((s) => s.personId === selectedPersonId);
    if (fromYear) return fromYear;
    if (selectedDetails && selectedDetails.snapshots.length > 0) {
      return selectedDetails.snapshots[selectedDetails.snapshots.length - 1] ?? null;
    }
    return null;
  }, [snapshots, selectedPersonId, selectedDetails]);

  const meta = selectedPersonId !== null ? personsMetaMap.get(selectedPersonId) ?? selectedDetails?.meta ?? null : null;
  const relations = selectedDetails?.relations ?? null;
  const isPinned = selectedPersonId !== null && pinnedIds.includes(selectedPersonId);
  const isFollowing = selectedPersonId !== null && followPersonId === selectedPersonId;

  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto p-3 text-[13px]">
      {/* Pinned & Quick Search */}
      <PersonSearch
        query={query}
        onChangeQuery={setQuery}
        livingList={livingList}
        pinnedIds={pinnedIds}
        personsMetaMap={personsMetaMap}
        selectedPersonId={selectedPersonId}
        onSelectPerson={onSelectPerson}
      />

      {/* Selected Character Detail */}
      {meta && currentSnap ? (
        <>
          <PersonHeader
            meta={meta}
            currentSnap={currentSnap}
            selectedDetails={selectedDetails}
            selectedPersonId={selectedPersonId}
            isPinned={isPinned}
            isFollowing={isFollowing}
            isPlaying={isPlaying}
            viewYear={viewYear}
            latestYear={latestYear}
            loadPrivateFaith={loadPrivateFaith}
            onTogglePin={onTogglePin}
            onToggleFollow={onToggleFollow}
          />
          <PersonLifeTimeline meta={meta} selectedDetails={selectedDetails} viewYear={viewYear} onSeekYear={onSeekYear} />
          <PersonTrajectoryCharts selectedDetails={selectedDetails} viewYear={viewYear} />
          <PersonDiary
            meta={meta}
            selectedDetails={selectedDetails}
            allEvents={allEvents}
            metrics={metrics}
            personsMetaMap={personsMetaMap}
            activeGovernmentNamePt={activeGovernmentNamePt}
            activeEconomyNamePt={activeEconomyNamePt}
            viewYear={viewYear}
            isPinned={isPinned}
            isPlaying={isPlaying}
            narrative={narrative}
            onOpenNarrativeConfig={onOpenNarrativeConfig}
            onSeekYear={onSeekYear}
          />
          <PersonBiography
            meta={meta}
            selectedDetails={selectedDetails}
            metrics={metrics}
            personsMetaMap={personsMetaMap}
            activeGovernmentNamePt={activeGovernmentNamePt}
            narrative={narrative}
          />
          <PersonGenealogy relations={relations} personsMetaMap={personsMetaMap} onSelectPerson={onSelectPerson} />
        </>
      ) : (
        <div className="rounded-lg border border-dashed border-border p-6 text-center text-muted">
          Clique em qualquer habitante no mapa ou use a busca acima para inspecionar sua vida.
        </div>
      )}
    </div>
  );
};
