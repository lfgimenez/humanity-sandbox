import React, { useId } from 'react';
import type { ScenarioConfig, ScenarioScoreResult, SimulationEvent, YearMetrics } from '../../engine/types';
import { TabPanel, Tabs } from '../primitives/Tabs';
import { ChronicleTab } from './ChronicleTab';
import { ScoreTab } from './ScoreTab';
import { SummaryTab } from './SummaryTab';

export type ReadingTab = 'summary' | 'score' | 'chronicle' | 'people';

interface ReadingPanelProps {
  tab: ReadingTab;
  onChangeTab: (tab: ReadingTab) => void;
  scenario: ScenarioConfig;
  metrics: YearMetrics[];
  currentMetrics: YearMetrics | null;
  events: SimulationEvent[];
  viewYear: number;
  isPlaying: boolean;
  score: ScenarioScoreResult | null;
  onOpenCompare: () => void;
  onSeekYear: (year: number) => void;
  /** Conteúdo da aba Pessoas: busca, ficha do habitante e linhagens. */
  people: React.ReactNode;
}

/** Painel de leitura (D-03, D-04): Resumo, Nota, Crônica e Pessoas. */
const ReadingPanelImpl: React.FC<ReadingPanelProps> = ({
  tab,
  onChangeTab,
  scenario,
  metrics,
  currentMetrics,
  events,
  viewYear,
  isPlaying,
  score,
  onOpenCompare,
  onSeekYear,
  people,
}) => {
  const base = useId();
  return (
    <aside
      aria-label="Leitura"
      className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-card border border-border bg-surface"
    >
      <Tabs<ReadingTab>
        idBase={base}
        ariaLabel="Painel de leitura"
        size="touch"
        value={tab}
        onChange={onChangeTab}
        items={[
          { id: 'summary', label: 'Resumo' },
          { id: 'score', label: 'Nota' },
          { id: 'chronicle', label: 'Crônica' },
          { id: 'people', label: 'Pessoas' },
        ]}
      />
      <div className={`min-h-0 flex-1 ${tab === 'people' ? 'overflow-hidden' : 'overflow-y-auto'}`}>
        <TabPanel idBase={base} id="summary" active={tab === 'summary'}>
          <SummaryTab
            scenario={scenario}
            metrics={metrics}
            currentMetrics={currentMetrics}
            events={events}
            viewYear={viewYear}
          />
        </TabPanel>
        <TabPanel idBase={base} id="score" active={tab === 'score'}>
          <ScoreTab scenario={scenario} score={score} viewYear={viewYear} onOpenCompare={onOpenCompare} />
        </TabPanel>
        <TabPanel idBase={base} id="chronicle" active={tab === 'chronicle'}>
          <ChronicleTab events={events} viewYear={viewYear} isPlaying={isPlaying} onSeekYear={onSeekYear} />
        </TabPanel>
        <TabPanel idBase={base} id="people" active={tab === 'people'} className="h-full">
          {people}
        </TabPanel>
      </div>
    </aside>
  );
};

/** D-14: a casca só redesenha quando uma prop muda. */
export const ReadingPanel = React.memo(ReadingPanelImpl);
