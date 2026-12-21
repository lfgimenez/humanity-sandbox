import type { SimulationEvent } from '../../engine/types';
import { formatNum } from '../utils/format';
import type { MarkKind } from '../utils/eventMarks';

/**
 * Explicação curta de cada tipo de evento, para o botão "Por que isso aconteceu".
 * Texto da interface sobre regras gerais do modelo. Na troca de regime, `explainEvent` usa os dados do evento
 * (F-02: `metadata.causes`, `transitionType`, `violent`, `conflictYears`, `hazard`).
 */
export const EVENT_EXPLANATIONS_PT: Record<MarkKind, string> = {
  drought:
    'Seca: a produção de alimentos cai 30% enquanto ela durar. Com menos comida, a fome sobe e a legitimidade do governo pode cair.',
  pandemic:
    'Pandemia: a mortalidade sobe por alguns anos, mais entre idosos e doentes. Saúde pública e hospitais reduzem o estrago.',
  crisis:
    'Crise: um choque derruba produção, renda ou segurança por alguns anos. Os mais pobres sentem primeiro.',
  boom: 'Avanço: uma melhora de tecnologia ou de medicina eleva a produção ou a saúde da população.',
  regime:
    'Mudança de regime: a legitimidade do governo caiu abaixo do limite e a sociedade trocou de regime.',
  end: 'Fim da civilização: a população chegou a zero.',
  challenge: 'Desafio: um evento que você propôs ou que veio de um desafio em andamento.',
  decree:
    'Decreto: uma intervenção que você aprovou. Ela muda as políticas do governo a partir deste ano e custa parte do PIB.',
  election:
    'Eleição: os moradores escolhem quem governa. O vencedor leva a parte dos votos que aparece na linha, e perder a reeleição derruba o governo da vez sem trocar o regime.',
};

export interface EventExplanation {
  /** Texto geral sobre o tipo de evento. */
  general: string;
  /** Causas citadas pelo motor (só na troca de regime). */
  causes: string[];
  /** Como foi a transição: tipo, violenta ou pacífica, anos de conflito. */
  transition: string | null;
  /** Risco anual de ruptura que o motor calculou naquele ano. */
  hazard: string | null;
}

/** F-02: explicação de um evento. Troca de regime com dados no evento ganha causas e tipo de transição. */
export function explainEvent(event: SimulationEvent, kind: MarkKind): EventExplanation {
  const general = EVENT_EXPLANATIONS_PT[kind];
  const meta = event.metadata;
  // P1-5: o fim da civilização traz a causa registrada pelo motor.
  if (event.type === 'civilization_end') {
    const cause = typeof meta?.cause === 'string' ? meta.cause : null;
    return { general, causes: cause ? [cause] : [], transition: null, hazard: null };
  }
  if (kind !== 'regime' || event.type !== 'regime_change' || !meta) {
    return { general, causes: [], transition: null, hazard: null };
  }
  const causes = typeof meta.causes === 'string' ? meta.causes.split(';').map((c) => c.trim()).filter(Boolean) : [];
  const transitionType = typeof meta.transitionType === 'string' ? meta.transitionType : null;
  let transition: string | null = null;
  if (transitionType) {
    const conflictYears = typeof meta.conflictYears === 'number' ? meta.conflictYears : 0;
    if (meta.violent === true) {
      transition = `Transição violenta (${transitionType})${
        conflictYears > 0 ? `, com ${conflictYears} ${conflictYears === 1 ? 'ano' : 'anos'} de conflito` : ''
      }.`;
    } else {
      transition = `Transição pacífica (${transitionType}).`;
    }
  }
  const hazard = typeof meta.hazard === 'number' ? `Risco de ruptura naquele ano: ${formatNum(meta.hazard * 100, 1)}%.` : null;
  return { general, causes, transition, hazard };
}
