import { useEffect } from 'react';
import { isAnyModalOpen } from './modalCounter';
import type { useSimulation } from './useSimulation';

interface GlobalShortcutsOptions {
  /** Algum modal do App está aberto. */
  anyModalOpen: boolean;
  /** Atalhos de reprodução só valem na tela Simular. */
  enabled: boolean;
  /** Fecha todos os modais do App (Escape). */
  onCloseModals: () => void;
}

/** Atalhos globais: Escape fecha modais; Espaço e setas controlam a reprodução (D-16). */
export function useGlobalShortcuts(
  sim: ReturnType<typeof useSimulation>,
  { anyModalOpen, enabled, onCloseModals }: GlobalShortcutsOptions
): void {
  useEffect(() => {
    const horizonReached = sim.civilizationEnded || sim.maxYear >= sim.scenario.durationYears;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && anyModalOpen) {
        onCloseModals();
        return;
      }

      if (anyModalOpen || isAnyModalOpen() || !enabled) return;

      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable
      ) {
        return;
      }

      if (e.code === 'Space') {
        // Preserve native button/link activation when focused on a control
        if (tag === 'BUTTON' || tag === 'A') return;
        if (horizonReached && sim.viewYear >= sim.maxYear) return;
        e.preventDefault();
        sim.setIsPlaying((p) => !p);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        sim.setIsPlaying(false);
        if (sim.viewYear > 0) void sim.seekYear(sim.viewYear - 1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        sim.setIsPlaying(false);
        if (e.shiftKey) {
          if (!horizonReached) void sim.stepBy(10);
        } else if (sim.viewYear < sim.maxYear) {
          void sim.seekYear(sim.viewYear + 1);
        } else if (!horizonReached) {
          void sim.stepBy(1);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [anyModalOpen, enabled, onCloseModals, sim]);
}
