import type { MarkKind } from '../utils/eventMarks';

/**
 * Explicação curta de cada tipo de evento, para o botão "Por que isso aconteceu".
 * Texto da interface sobre regras gerais do modelo. TODO(motor): causa específica da troca de regime.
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
};
