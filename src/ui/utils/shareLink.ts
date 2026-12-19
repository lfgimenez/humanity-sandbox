import type { ScenarioConfig } from '../../engine/types';
import { SCENARIO_PRESETS } from '../../scenarios/presets';
import type { Route } from '../hooks/useHashRoute';

/** F-10: o que o link guarda. Só cenários prontos viajam no link; cenário editado não cabe nele. */
export interface ShareParams {
  scenarioId: string;
  seed: number;
  years: number;
}

const MAX_SEED = 4294967295;
const MAX_YEARS = 2000;

function toInt(raw: string | null): number | null {
  if (raw === null || !/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) ? n : null;
}

/**
 * Lê `#/simular?cenario=baseline&semente=42&anos=200`. Devolve null quando falta o cenário ou ele não existe.
 * Semente ou horizonte inválidos caem no valor do próprio cenário pronto.
 */
export function parseShareParams(hash: string): ShareParams | null {
  const query = hash.split('?')[1];
  if (!query) return null;
  const params = new URLSearchParams(query);
  const id = params.get('cenario');
  const preset = id ? SCENARIO_PRESETS[id] : undefined;
  if (!id || !preset) return null;
  const seed = toInt(params.get('semente'));
  const years = toInt(params.get('anos'));
  return {
    scenarioId: id,
    seed: seed !== null && seed <= MAX_SEED ? seed : preset.seed,
    years: years !== null && years >= 1 && years <= MAX_YEARS ? years : preset.durationYears,
  };
}

/** Hash da tela com o cenário e a semente. Cenário que não é pronto deixa só a rota. */
export function buildShareHash(route: Route, scenario: ScenarioConfig): string {
  if (!SCENARIO_PRESETS[scenario.id]) return `#/${route}`;
  const params = new URLSearchParams({
    cenario: scenario.id,
    semente: String(scenario.seed),
    anos: String(scenario.durationYears),
  });
  return `#/${route}?${params.toString()}`;
}

/** O cenário em uso já é o que o link descreve? */
export function shareMatches(p: ShareParams, scenario: ScenarioConfig): boolean {
  return scenario.id === p.scenarioId && scenario.seed === p.seed && scenario.durationYears === p.years;
}

/** O cenário pronto do link, com a semente e o horizonte pedidos. */
export function scenarioFromShare(p: ShareParams): ScenarioConfig | null {
  const preset = SCENARIO_PRESETS[p.scenarioId];
  return preset ? { ...preset, seed: p.seed, durationYears: p.years } : null;
}
