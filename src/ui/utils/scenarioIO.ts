import { SIMULATION_CONFIG } from '../../engine/config';
import { CITY_ENVIRONMENTS } from '../../engine/environments';
import type { CityEnvironmentId, ScenarioConfig } from '../../engine/types';

export type ImportScenarioResult =
  | { ok: true; scenario: ScenarioConfig; info?: string }
  | { ok: false; error: string };

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

/**
 * Validates and parses either a standalone ScenarioConfig JSON or a full exported simulation JSON.
 */
export function parseImportedScenarioJson(rawText: string): ImportScenarioResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'Arquivo JSON inválido (erro de sintaxe).' };
  }

  if (!isRecord(parsed)) {
    return { ok: false, error: 'Formato JSON inválido: esperado objeto raiz.' };
  }

  const candidate = isRecord(parsed.scenario) ? parsed.scenario : parsed;

  if (
    !isRecord(candidate.government) ||
    !isRecord(candidate.economy) ||
    !isRecord(candidate.religiousPolicy)
  ) {
    return {
      ok: false,
      error: 'JSON não contém os módulos obrigatórios (government, economy, religiousPolicy).',
    };
  }

  const seed =
    typeof candidate.seed === 'number' && Number.isFinite(candidate.seed)
      ? Math.max(1, Math.floor(candidate.seed))
      : 42;
  const durationYears =
    typeof candidate.durationYears === 'number' && Number.isFinite(candidate.durationYears)
      ? Math.max(1, Math.min(2000, Math.floor(candidate.durationYears)))
      : 100;

  const rawEnvId = candidate.environmentId;
  const environmentId: CityEnvironmentId =
    typeof rawEnvId === 'string' && rawEnvId in CITY_ENVIRONMENTS
      ? (rawEnvId as CityEnvironmentId)
      : 'balanced';

  const scenario: ScenarioConfig = {
    id: typeof candidate.id === 'string' && candidate.id ? candidate.id : `imported-${seed}`,
    namePt:
      typeof candidate.namePt === 'string' && candidate.namePt
        ? candidate.namePt
        : 'Cenário Importado',
    descriptionPt:
      typeof candidate.descriptionPt === 'string'
        ? candidate.descriptionPt
        : 'Cenário importado via JSON.',
    ...(typeof candidate.categoryPt === 'string' ? { categoryPt: candidate.categoryPt } : {}),
    environmentId,
    seed,
    durationYears,
    government: candidate.government as unknown as ScenarioConfig['government'],
    economy: candidate.economy as unknown as ScenarioConfig['economy'],
    religiousPolicy: candidate.religiousPolicy as unknown as ScenarioConfig['religiousPolicy'],
    eventProbabilities: isRecord(candidate.eventProbabilities)
      ? {
          ...SIMULATION_CONFIG.events.defaultProbabilities,
          ...(candidate.eventProbabilities as unknown as ScenarioConfig['eventProbabilities']),
        }
      : { ...SIMULATION_CONFIG.events.defaultProbabilities },
    scheduledEvents: Array.isArray(candidate.scheduledEvents)
      ? (candidate.scheduledEvents as ScenarioConfig['scheduledEvents'])
      : [],
    ...(Array.isArray(candidate.challenges)
      ? { challenges: candidate.challenges as ScenarioConfig['challenges'] }
      : {}),
  };

  const appliedDecreesCount = Array.isArray(parsed.appliedDecrees) ? parsed.appliedDecrees.length : 0;
  const info =
    appliedDecreesCount > 0
      ? `Configuração carregada para nova execução a partir do Ano 0 (${appliedDecreesCount} decreto(s) ao vivo da execução anterior não são reaplicados automaticamente).`
      : 'Configuração carregada para nova execução a partir do Ano 0.';

  return { ok: true, scenario, info };
}

export function triggerFileDownload(
  filename: string,
  content: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
