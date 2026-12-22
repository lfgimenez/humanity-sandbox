// Pacote K, item 2: os testes de calibração de longo prazo comparam a mediana de cinco sementes,
// com o mesmo limite de antes. O modelo é caótico: uma semente sozinha quebra com qualquer mudança
// de dinâmica, mesmo quando o comportamento médio continua dentro da faixa (DECISOES.md, D-23).
import rawData from '../../humanidade_100.json';
import type { RawHumanityData } from '../../src/data/rawTypes';
import { runSimulation } from '../../src/engine/simulation';
import type { ScenarioConfig, SimulationState } from '../../src/engine/types';

export const CALIBRATION_SEEDS: readonly number[] = [42, 1, 2, 3, 4];

/** Pacote K (D-27): 20 seeds, as the ranking requires (MIN_SEEDS_FOR_RANKING), for comparisons between scenarios
 * whose distribution is bimodal and where 5 seeds do not represent it. */
export const RANKING_SEEDS: readonly number[] = Array.from({ length: 20 }, (_, i) => i + 1);

/** Rodada P: as 5 sementes de calibração mais as 15 seguintes. Contém CALIBRATION_SEEDS inteira, para que a troca de 5
 * para 20 não tire nenhuma semente que já falhava. Usada nas comparações que viravam por acaso com 5 sementes. */
export const LONG_CALIBRATION_SEEDS: readonly number[] = [42, ...Array.from({ length: 19 }, (_, i) => i + 1)];

export function median(values: readonly number[]): number {
  if (values.length === 0) return NaN;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/** Runs the scenario once per calibration seed, in light mode, for `years` years. */
export function runAcrossSeeds(
  scenario: ScenarioConfig,
  years: number,
  seeds: readonly number[] = CALIBRATION_SEEDS
): SimulationState[] {
  return seeds.map((seed) =>
    runSimulation(rawData as RawHumanityData, { ...scenario, seed, durationYears: years }, years, {
      lightMode: true,
    })
  );
}

/** Median of `pick` over the items (one item per seed). */
export function medianOf<T>(items: readonly T[], pick: (item: T) => number): number {
  return median(items.map(pick));
}
