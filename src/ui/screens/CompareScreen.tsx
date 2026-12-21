import React, { lazy, Suspense, useState } from 'react';
import type { DecreeId, ScenarioConfig } from '../../engine/types';
import type { MonteCarloProgress, MonteCarloResult } from '../../engine/types';
import type { NarrativeController } from '../hooks/useNarrative';
import type { ForkComparatorSpec } from '../components/scenarios/ScenarioComparatorView';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { TabPanel, Tabs } from '../primitives/Tabs';
import type { SeedRunRequest } from './compare/RankingScreen';
import { useRanking } from './compare/useRanking';

const ScenarioComparatorView = lazy(() =>
  import('../components/scenarios/ScenarioComparatorView').then((m) => ({
    default: m.ScenarioComparatorView,
  }))
);
const RankingScreen = lazy(() =>
  import('./compare/RankingScreen').then((m) => ({ default: m.RankingScreen }))
);
const ValidationScreen = lazy(() =>
  import('./compare/ValidationScreen').then((m) => ({ default: m.ValidationScreen }))
);
const SensitivityScreen = lazy(() =>
  import('./compare/SensitivityScreen').then((m) => ({ default: m.SensitivityScreen }))
);

type CompareTab = 'ranking' | 'pair' | 'sensitivity' | 'validation';

interface CompareScreenProps {
  currentScenario: ScenarioConfig;
  /** P1-8: decretos aprovados em Simular. */
  currentDecrees?: ReadonlyArray<{ year: number; decreeId: DecreeId }>;
  initialForkSpec: ForkComparatorSpec | null;
  darkTheme: boolean;
  narrative: NarrativeController;
  isActive: boolean;
  /** Abre direto na comparação lado a lado (vem de Bifurcar e comparar). */
  pairRequest: number;
  /** Pedido do Novo experimento: abre o ranking e roda as sementes. */
  seedRunRequest: SeedRunRequest | null;
  onRunMonteCarlo: (
    scenario: ScenarioConfig,
    runs: number,
    years: number,
    options?: { signal?: AbortSignal; onProgress?: (progress: MonteCarloProgress) => void; seeds?: readonly number[] }
  ) => Promise<MonteCarloResult>;
}

const Fallback: React.FC<{ label: string }> = ({ label }) => (
  <div className="flex flex-1 items-center justify-center p-8 text-[13px] font-medium text-muted">{label}</div>
);

/** Tela Comparar: ranking por sementes (antes Monte Carlo) e dois cenários lado a lado. */
export const CompareScreen: React.FC<CompareScreenProps> = ({
  currentScenario,
  currentDecrees,
  initialForkSpec,
  darkTheme,
  narrative,
  isActive,
  pairRequest,
  seedRunRequest,
  onRunMonteCarlo,
}) => {
  // O ranking vive aqui para guardar os resultados ao trocar de aba.
  const ranking = useRanking();
  const handledRequestRef = React.useRef(0);
  const markHandled = React.useCallback((id: number) => {
    handledRequestRef.current = id;
  }, []);
  const pendingRequest =
    seedRunRequest && seedRunRequest.id > handledRequestRef.current ? seedRunRequest : null;
  const [tab, setTab] = useState<CompareTab>('ranking');
  const [visited, setVisited] = useState<Record<CompareTab, boolean>>({ ranking: true, pair: false, sensitivity: false, validation: false });
  const activeTab = tab;

  React.useEffect(() => {
    if (seedRunRequest) {
      setTab('ranking');
      setVisited((v) => ({ ...v, ranking: true }));
    }
  }, [seedRunRequest]);

  React.useEffect(() => {
    if (pairRequest > 0) {
      setTab('pair');
      setVisited((v) => ({ ...v, pair: true }));
    }
  }, [pairRequest]);

  const choose = (next: CompareTab) => {
    setTab(next);
    setVisited((v) => ({ ...v, [next]: true }));
  };

  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <div className="border-b border-border bg-surface px-5">
        <Tabs<CompareTab>
          idBase="compare"
          ariaLabel="Tipo de comparação"
          value={activeTab}
          onChange={choose}
          items={[
            { id: 'ranking', label: 'Ranking por sementes' },
            { id: 'pair', label: 'Dois cenários lado a lado' },
            { id: 'sensitivity', label: 'Sensibilidade' },
            { id: 'validation', label: 'Validação' },
          ]}
          layout="natural"
          className="border-b-0 max-sm:max-w-full max-sm:overflow-x-auto scroll-hide"
        />
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-auto">
        <TabPanel idBase="compare" id="ranking" active={activeTab === 'ranking'} className="flex min-h-0 flex-1 flex-col">
          <ErrorBoundary regionLabel="ranking por sementes">
            <Suspense fallback={<Fallback label="Carregando o ranking por sementes..." />}>
              {visited.ranking && (
                <RankingScreen
                  ranking={ranking}
                  runMonteCarlo={onRunMonteCarlo}
                  currentScenario={currentScenario}
                  runRequest={pendingRequest}
                  onRequestHandled={markHandled}
                  narrative={narrative}
                />
              )}
            </Suspense>
          </ErrorBoundary>
        </TabPanel>
        <TabPanel idBase="compare" id="sensitivity" active={activeTab === 'sensitivity'} className="flex min-h-0 flex-1 flex-col">
          <ErrorBoundary regionLabel="análise de sensibilidade">
            <Suspense fallback={<Fallback label="Carregando a análise de sensibilidade..." />}>
              {visited.sensitivity && (
                <SensitivityScreen currentScenario={currentScenario} runMonteCarlo={onRunMonteCarlo} />
              )}
            </Suspense>
          </ErrorBoundary>
        </TabPanel>
        <TabPanel idBase="compare" id="validation" active={activeTab === 'validation'} className="flex min-h-0 flex-1 flex-col">
          <ErrorBoundary regionLabel="modo validação">
            <Suspense fallback={<Fallback label="Carregando o modo validação..." />}>
              {visited.validation && <ValidationScreen />}
            </Suspense>
          </ErrorBoundary>
        </TabPanel>
        {/* O comparador fica montado depois da primeira visita para guardar os resultados. */}
        {visited.pair && (
          <div className={activeTab === 'pair' ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}>
            <ErrorBoundary regionLabel="comparador">
              <Suspense fallback={<Fallback label="Carregando o comparador de cenários..." />}>
                <ScenarioComparatorView
                  currentScenario={currentScenario}
                  currentDecrees={currentDecrees}
                  initialForkSpec={initialForkSpec}
                  darkTheme={darkTheme}
                  narrative={narrative}
                  isActive={isActive && activeTab === 'pair'}
                />
              </Suspense>
            </ErrorBoundary>
          </div>
        )}
      </div>
    </main>
  );
};
