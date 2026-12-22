import React, { lazy, Suspense } from 'react';
import type { ScenarioConfig } from '../../engine/types';
import { AssumptionsModal } from '../components/AssumptionsModal';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { NarrativeSummaryModal } from '../components/NarrativeSummaryModal';
import { ForkModal } from '../components/scenarios/ForkModal';
import { LiveDecreesModal } from '../components/scenarios/LiveDecreesModal';
import type { NarrativeController } from '../hooks/useNarrative';
import type { useSimulation } from '../hooks/useSimulation';
import { ConfirmDialog } from '../primitives/ConfirmDialog';
import { LAZY_MODULES } from '../utils/lazyModules';

const ChallengesModal = lazy(() =>
  LAZY_MODULES.challenges().then((m) => ({
    default: m.ChallengesModal,
  }))
);

/** Confirmação pendente antes de descartar anos já simulados. */
export type PendingConfirmKind = 'reset' | 'preset' | 'share';

export interface ModalHostProps {
  sim: ReturnType<typeof useSimulation>;
  narrative: NarrativeController;
  confirm: { open: boolean; kind: PendingConfirmKind | null };
  onCancelConfirm: () => void;
  onConfirm: () => void;
  decreesOpen: boolean;
  onCloseDecrees: () => void;
  challengesOpen: boolean;
  onCloseChallenges: () => void;
  forkOpen: boolean;
  onCloseFork: () => void;
  onForkInPlace: (forkYear: number, overrides: Partial<ScenarioConfig>) => void;
  onForkAndCompare: (forkYear: number, overrides: Partial<ScenarioConfig>) => void;
  assumptionsOpen: boolean;
  onCloseAssumptions: () => void;
  narrativeOpen: boolean;
  onCloseNarrative: () => void;
}

/** Todos os modais do App num lugar só (D-16). */
export const ModalHost: React.FC<ModalHostProps> = ({
  sim,
  narrative,
  confirm,
  onCancelConfirm,
  onConfirm,
  decreesOpen,
  onCloseDecrees,
  challengesOpen,
  onCloseChallenges,
  forkOpen,
  onCloseFork,
  onForkInPlace,
  onForkAndCompare,
  assumptionsOpen,
  onCloseAssumptions,
  narrativeOpen,
  onCloseNarrative,
}) => (
  <>
    <ConfirmDialog
      open={confirm.open}
      title={confirm.kind === 'reset' ? 'Reiniciar a simulação?' : 'Trocar de cenário?'}
      message={
        <p>
          A simulação já tem {sim.maxYear} {sim.maxYear === 1 ? 'ano' : 'anos'}. Se continuar, esses anos
          são descartados e o ano 0 volta a ser o início.
        </p>
      }
      confirmLabel={confirm.kind === 'reset' ? 'Reiniciar' : 'Trocar de cenário'}
      danger
      onCancel={onCancelConfirm}
      onConfirm={onConfirm}
    />

    <LiveDecreesModal
      open={decreesOpen}
      onClose={onCloseDecrees}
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
      <ErrorBoundary regionLabel="desafios" overlay onReset={onCloseChallenges}>
        <Suspense fallback={null}>
          <ChallengesModal
            open={challengesOpen}
            onClose={onCloseChallenges}
            currentYear={sim.maxYear}
            durationYears={sim.scenario.durationYears}
            scheduledChallenges={sim.scheduledChallenges}
            activeChallenges={sim.activeChallenges}
            onAddChallenge={(c) => void sim.addChallenge(c)}
            onRemoveChallenge={(id) => void sim.removeChallenge(id)}
          />
        </Suspense>
      </ErrorBoundary>
    )}

    <ForkModal
      open={forkOpen}
      onClose={onCloseFork}
      forkYear={sim.viewYear}
      currentGovernment={sim.activeGovernment}
      currentEconomy={sim.activeEconomy}
      currentReligiousPolicy={sim.activeReligionPolicy}
      onForkInPlace={onForkInPlace}
      onForkAndCompare={onForkAndCompare}
    />

    <AssumptionsModal
      open={assumptionsOpen}
      onClose={onCloseAssumptions}
      government={sim.activeGovernment}
      economy={sim.activeEconomy}
      religiousPolicy={sim.activeReligionPolicy}
    />

    <NarrativeSummaryModal
      open={narrativeOpen}
      onClose={onCloseNarrative}
      scenario={sim.scenario}
      activeGovernmentNamePt={sim.activeGovernment.namePt}
      activeEconomyNamePt={sim.activeEconomy.namePt}
      metrics={sim.metrics}
      events={sim.events}
      civilizationEnded={sim.civilizationEnded}
      endCause={sim.endCause}
      lineageReport={sim.lineageReport}
      decreesAppliedCount={sim.appliedDecrees.length}
      appliedDecrees={sim.appliedDecrees}
      city={sim.city}
      currentSnapshots={sim.currentSnapshots}
      personsMetaMap={sim.personsMetaMap}
      loadSnapshots={sim.loadSnapshots}
      narrative={narrative}
    />
  </>
);
