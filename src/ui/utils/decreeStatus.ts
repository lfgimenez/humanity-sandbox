import { DECREE_COST_SHARE_OF_GDP, DECREE_MIN_INTERVAL_YEARS, decreeAvailableFromYear } from '../../engine/decrees';
import type { DecreeId, SimulationEvent, SimulationState } from '../../engine/types';

export interface DecreeStatus {
  /** Ano em que o decreto volta a valer, ou null quando já pode ser aprovado. */
  availableFromYear: number | null;
  /** Custo único, tirado do tesouro (4% do PIB do ano anterior). */
  cost: number;
  /** Parcela do custo que o tesouro cobre (0 a 1). Abaixo de 1, o efeito sai proporcional. */
  funded: number;
}

/** M-20: custo e ano de liberação de um decreto, pela mesma regra do motor. */
export function decreeStatus(
  appliedDecrees: ReadonlyArray<{ year: number; decreeId: DecreeId }>,
  currentYear: number,
  decreeId: DecreeId,
  lastGdp: number,
  treasury: number
): DecreeStatus {
  // `decreeAvailableFromYear` só lê o ano e os decretos aplicados do estado.
  const partial = { year: currentYear, appliedDecrees: [...appliedDecrees] } as unknown as SimulationState;
  const cost = DECREE_COST_SHARE_OF_GDP * Math.max(0, lastGdp);
  return {
    availableFromYear: decreeAvailableFromYear(partial, decreeId),
    cost,
    funded: cost > 0 ? Math.min(1, Math.max(0, treasury / cost)) : 1,
  };
}

/** Último decreto recusado pelo motor (evento com `metadata.refused`), se houver. */
export function lastDecreeRefusal(events: ReadonlyArray<SimulationEvent>): SimulationEvent | null {
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const e = events[i]!;
    if (e.type === 'decree' && e.metadata?.refused === true) return e;
  }
  return null;
}

export { DECREE_COST_SHARE_OF_GDP, DECREE_MIN_INTERVAL_YEARS };

/** Aviso de horizonte atingido: decretos e eventos novos não têm efeito, e diz onde estender o horizonte. */
export function horizonReachedNotice(durationYears: number): string {
  return `Horizonte da simulação (${durationYears} anos) já atingido, então decretos e eventos novos não têm efeito. Estenda o horizonte em "Mais controles", no controle do tempo, ou comece de novo em "Novo experimento".`;
}
