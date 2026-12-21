import { aggregatePillars } from '../../engine/scoring';
import type { ScenarioScoreResult } from '../../engine/types';
import { formatNum, roundTo } from '../utils/format';

export interface ScoreDecomposition {
  /** Média geométrica ponderada dos seis pilares. */
  pillars: number;
  /** Tudo o que sai dos pilares até a nota: trocas de regime, contração severa e teto da extinção. */
  deductions: number;
  overall: number;
}

/**
 * P1-4: a conta que a aba Nota mostra. Os pilares já misturam o estado final (60%) e a trajetória (40%);
 * a nota é a média ponderada dos pilares menos os descontos. A soma fecha por construção.
 */
export function scoreDecomposition(score: ScenarioScoreResult): ScoreDecomposition {
  const pillars = roundTo(score.pillarAggregate ?? aggregatePillars(score.pillars), 2);
  return {
    pillars,
    deductions: Math.max(0, roundTo(pillars - score.overall, 2)),
    overall: score.overall,
  };
}

/** Descontos com sinal de menos, sem "−0,00" quando não há desconto. */
export function formatDeduction(deductions: number): string {
  const text = formatNum(deductions, 2);
  return roundTo(deductions, 2) === 0 ? text : `−${text}`;
}
