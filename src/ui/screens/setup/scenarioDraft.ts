import {
  ECONOMY_PRESETS,
  GOVERNMENT_PRESETS,
  RELIGIOUS_POLICY_PRESETS,
  cloneEconomy,
  cloneGovernment,
  cloneReligiousPolicy,
} from '../../../engine/institutions';
import type { EventProbabilities, ScenarioConfig, ScheduledEvent } from '../../../engine/types';
import { PARAM_EFFECTS_PT } from '../../copy/paramEffects';

export type ParamModule = 'government' | 'economy' | 'religiousPolicy';

export interface ParamSpec {
  module: ParamModule;
  key: string;
  label: string;
  min?: number;
  max?: number;
  step?: number;
  isMultiplier?: boolean;
}

export function paramId(spec: ParamSpec): string {
  return `${spec.module}.${spec.key}`;
}

export function paramEffect(spec: ParamSpec): string {
  return PARAM_EFFECTS_PT[paramId(spec)] ?? '';
}

const gov = (key: string, label: string, extra: Partial<ParamSpec> = {}): ParamSpec => ({
  module: 'government',
  key,
  label,
  ...extra,
});
const eco = (key: string, label: string, extra: Partial<ParamSpec> = {}): ParamSpec => ({
  module: 'economy',
  key,
  label,
  ...extra,
});
const rel = (key: string, label: string): ParamSpec => ({ module: 'religiousPolicy', key, label });

/** Os seis controles que ficam sempre à vista. */
export const MAIN_PARAMS: ParamSpec[] = [
  gov('taxRate', 'Carga tributária', { max: 0.85 }),
  gov('redistribution', 'Redistribuição'),
  gov('civilLiberty', 'Liberdade civil'),
  gov('repression', 'Repressão'),
  gov('corruption', 'Corrupção'),
  gov('stateCapacity', 'Capacidade do Estado'),
];

/** Controles de "Mais ajustes". */
export const MORE_PARAMS: ParamSpec[] = [
  gov('healthSpending', 'Gasto em saúde'),
  gov('educationSpending', 'Gasto em educação'),
  gov('securitySpending', 'Gasto em segurança'),
  gov('infraSpending', 'Gasto em infraestrutura'),
  gov('religiousInfluence', 'Influência religiosa'),
  gov('politicalParticipation', 'Participação política'),
  eco('privateProperty', 'Propriedade privada'),
  eco('market', 'Mercado'),
  eco('planning', 'Planejamento estatal'),
  eco('productiveEfficiency', 'Eficiência produtiva', { min: 0.5, max: 1.5, isMultiplier: true }),
  eco('innovationIncentive', 'Incentivo à inovação'),
  eco('naturalInequality', 'Desigualdade natural'),
  rel('tolerance', 'Tolerância religiosa'),
  rel('laicity', 'Laicidade'),
  rel('templeFunding', 'Financiamento de templos'),
  rel('religiousEducation', 'Ensino religioso'),
];

export const ALL_PARAMS: ParamSpec[] = [...MAIN_PARAMS, ...MORE_PARAMS];

export const EVENT_KEYS: Array<keyof EventProbabilities> = [
  'drought',
  'pandemic',
  'economic_crisis',
  'tech_boom',
  'medical_advance',
  'natural_disaster',
];

export const EVENT_LABELS_PT: Record<keyof EventProbabilities | 'internal_conflict', string> = {
  drought: 'Seca',
  pandemic: 'Pandemia',
  economic_crisis: 'Crise econômica',
  tech_boom: 'Boom tecnológico',
  medical_advance: 'Avanço médico',
  natural_disaster: 'Desastre natural',
  internal_conflict: 'Conflito interno',
};

type NumericBag = Record<string, number>;

export function getParam(draft: ScenarioConfig, spec: ParamSpec): number {
  return (draft[spec.module] as unknown as NumericBag)[spec.key] ?? 0;
}

export function setParam(draft: ScenarioConfig, spec: ParamSpec, value: number): ScenarioConfig {
  return { ...draft, [spec.module]: { ...draft[spec.module], [spec.key]: value } };
}

/** Valor do controle no modelo pronto do módulo escolhido (a marca no controle). */
export function referenceValue(draft: ScenarioConfig, spec: ParamSpec): number | null {
  const table: Record<ParamModule, Record<string, unknown>> = {
    government: GOVERNMENT_PRESETS,
    economy: ECONOMY_PRESETS,
    religiousPolicy: RELIGIOUS_POLICY_PRESETS,
  };
  const preset = table[spec.module][draft[spec.module].id] as NumericBag | undefined;
  const v = preset?.[spec.key];
  return typeof v === 'number' ? v : null;
}

const EPS = 1e-9;

function eventKey(ev: ScheduledEvent): string {
  return `${ev.year}|${ev.type}|${ev.targetDistrict ?? ''}`;
}

/**
 * Quantos controles o usuário mexeu em relação ao ponto de partida (`base`).
 * Semente, horizonte e desafios não contam: mudar só isso não renomeia o cenário.
 */
export function countChangedControls(draft: ScenarioConfig, base: ScenarioConfig): number {
  let n = 0;
  if (draft.government.id !== base.government.id) n += 1;
  if (draft.economy.id !== base.economy.id) n += 1;
  if (draft.religiousPolicy.id !== base.religiousPolicy.id) n += 1;
  if ((draft.religiousPolicy.officialReligion ?? null) !== (base.religiousPolicy.officialReligion ?? null)) n += 1;
  if ((draft.environmentId ?? 'balanced') !== (base.environmentId ?? 'balanced')) n += 1;
  if ((draft.immigrationPerYear ?? 0) !== (base.immigrationPerYear ?? 0)) n += 1;
  if (Boolean(draft.openPopulation) !== Boolean(base.openPopulation)) n += 1;
  if (Boolean(draft.regimeLocked) !== Boolean(base.regimeLocked)) n += 1;

  for (const spec of ALL_PARAMS) {
    const ref = referenceValue(draft, spec);
    if (ref !== null && Math.abs(getParam(draft, spec) - ref) > EPS) n += 1;
  }
  for (const k of EVENT_KEYS) {
    if (Math.abs((draft.eventProbabilities[k] ?? 0) - (base.eventProbabilities[k] ?? 0)) > EPS) n += 1;
  }
  const baseEvents = new Set(base.scheduledEvents.map(eventKey));
  const draftEvents = new Set(draft.scheduledEvents.map(eventKey));
  for (const k of draftEvents) if (!baseEvents.has(k)) n += 1;
  for (const k of baseEvents) if (!draftEvents.has(k)) n += 1;
  return n;
}

/** Nome de um cenário alterado: mantém o nome da base ("Democracia Social, 1 controle alterado"). */
export function customName(changed: number, baseName = 'Cenário próprio'): string {
  const root = baseName.replace(/,\s*\d+ controles? alterados?$/, '');
  return changed === 1 ? `${root}, 1 controle alterado` : `${root}, ${changed} controles alterados`;
}

/** Cenário pronto para rodar, com nome e id coerentes com o que foi mexido. */
export function finalizeScenario(draft: ScenarioConfig, base: ScenarioConfig): ScenarioConfig {
  const changed = countChangedControls(draft, base);
  if (changed === 0) return { ...draft, id: base.id, namePt: base.namePt, descriptionPt: base.descriptionPt };
  return { ...draft, id: 'custom', namePt: customName(changed, base.namePt) };
}

export function cloneScenario(s: ScenarioConfig): ScenarioConfig {
  return {
    ...s,
    government: cloneGovernment(s.government),
    economy: cloneEconomy(s.economy),
    religiousPolicy: cloneReligiousPolicy(s.religiousPolicy),
    eventProbabilities: { ...s.eventProbabilities },
    scheduledEvents: s.scheduledEvents.map((e) => ({ ...e })),
    challenges: (s.challenges ?? []).map((c) => ({ ...c })),
  };
}

/** Liga ou desliga a trava de regime. Desligada, o campo some do cenário, como nos modelos prontos. */
export function setRegimeLocked(draft: ScenarioConfig, locked: boolean): ScenarioConfig {
  const { regimeLocked: _omit, ...rest } = draft;
  void _omit;
  return locked ? { ...rest, regimeLocked: true } : rest;
}

/** Troca o modelo pronto e preserva o que é do experimento: semente, horizonte e desafios. */
export function withPreset(preset: ScenarioConfig, prev: ScenarioConfig): ScenarioConfig {
  return {
    ...cloneScenario(preset),
    environmentId: preset.environmentId ?? 'balanced',
    immigrationPerYear: preset.immigrationPerYear ?? 0,
    ...(preset.regimeLocked ? { regimeLocked: true } : {}),
    seed: prev.seed,
    durationYears: prev.durationYears,
    challenges: (prev.challenges ?? []).map((c) => ({ ...c })),
  };
}

export const HORIZON_OPTIONS = [100, 200, 500, 1000];
export const SEEDS_TO_COMPARE = 20;
