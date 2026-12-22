import { CHALLENGE_CATALOG } from '../../engine/challenges';
import { SIMULATION_CONFIG } from '../../engine/config';
import { CITY_ENVIRONMENTS } from '../../engine/environments';
import {
  ECONOMY_PRESETS,
  GOVERNMENT_PRESETS,
  RELIGIOUS_POLICY_PRESETS,
} from '../../engine/institutions';
import type {
  CityEnvironmentId,
  EconomicPresetId,
  EconomicSystemModule,
  EventProbabilities,
  GlobalEventType,
  GovernmentModule,
  GovernmentPresetId,
  Religion,
  ReligiousPolicyModule,
  ReligiousPolicyPresetId,
  ResidentialDistrictId,
  ScenarioConfig,
  ScheduledChallenge,
  ScheduledEvent,
  SocietyChallengeType,
} from '../../engine/types';

export const MAX_IMPORT_JSON_BYTES = 2 * 1024 * 1024; // 2 MB

export type ImportScenarioResult =
  | { ok: true; scenario: ScenarioConfig; info?: string }
  | { ok: false; error: string };

const VALID_RELIGIONS: ReadonlySet<string> = new Set<Religion>([
  'cristianismo',
  'islamismo',
  'hinduísmo',
  'budismo',
  'sem religião',
  'outras',
]);

const VALID_EVENT_PROB_KEYS: ReadonlySet<string> = new Set<keyof EventProbabilities>([
  'drought',
  'pandemic',
  'economic_crisis',
  'tech_boom',
  'medical_advance',
  'natural_disaster',
]);

const VALID_GLOBAL_EVENT_TYPES: ReadonlySet<string> = new Set<GlobalEventType>([
  'drought',
  'pandemic',
  'economic_crisis',
  'tech_boom',
  'medical_advance',
  'natural_disaster',
  'internal_conflict',
]);

const VALID_RESIDENTIAL_DISTRICTS: ReadonlySet<string> = new Set<ResidentialDistrictId>([
  'center',
  'industrial',
  'popular',
  'upscale',
  'agricultural',
]);

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

type FieldResult<T> = { ok: true; value: T } | { ok: false; error: string };

function fail(error: string): { ok: false; error: string } {
  return { ok: false, error };
}

function validateNumberField(
  obj: Record<string, unknown>,
  key: string,
  path: string,
  min: number,
  max: number,
  integerOnly = false
): FieldResult<number> {
  const val = obj[key];
  if (val === undefined) {
    return fail(`Campo "${path}" obrigatório.`);
  }
  if (typeof val !== 'number' || !Number.isFinite(val)) {
    return fail(`Campo "${path}" inválido: esperado número finito.`);
  }
  if (integerOnly && !Number.isInteger(val)) {
    return fail(`Campo "${path}" inválido: esperado número inteiro.`);
  }
  if (val < min || val > max) {
    return fail(`Campo "${path}" fora da faixa permitida (${min} a ${max}).`);
  }
  return { ok: true, value: val };
}

function validateNonEmptyString(
  obj: Record<string, unknown>,
  key: string,
  path: string
): FieldResult<string> {
  const val = obj[key];
  if (val === undefined) {
    return fail(`Campo "${path}" obrigatório.`);
  }
  if (typeof val !== 'string' || val.trim().length === 0) {
    return fail(`Campo "${path}" inválido: esperado texto não vazio.`);
  }
  return { ok: true, value: val };
}

function validateGovernmentModule(raw: unknown): FieldResult<GovernmentModule> {
  if (!isRecord(raw)) {
    return fail('Campo "government" obrigatório e deve ser um objeto.');
  }
  const idRes = validateNonEmptyString(raw, 'id', 'government.id');
  if (!idRes.ok) return idRes;
  if (!(idRes.value in GOVERNMENT_PRESETS)) {
    return fail(`Campo "government.id" inválido: regime "${idRes.value}" desconhecido.`);
  }
  const nameRes = validateNonEmptyString(raw, 'namePt', 'government.namePt');
  if (!nameRes.ok) return nameRes;

  const ranges: Array<[keyof Omit<GovernmentModule, 'id' | 'namePt'>, number, number]> = [
    ['taxRate', 0, 0.85],
    ['redistribution', 0, 1],
    ['civilLiberty', 0, 1],
    ['repression', 0, 1],
    ['corruption', 0, 1],
    ['stateCapacity', 0, 1],
    ['healthSpending', 0, 1],
    ['educationSpending', 0, 1],
    ['securitySpending', 0, 1],
    ['infraSpending', 0, 1],
    ['religiousInfluence', 0, 1],
    ['politicalParticipation', 0, 1],
  ];

  const nums: Partial<Record<keyof Omit<GovernmentModule, 'id' | 'namePt'>, number>> = {};
  for (const [key, min, max] of ranges) {
    const res = validateNumberField(raw, key, `government.${key}`, min, max);
    if (!res.ok) return res;
    nums[key] = res.value;
  }

  return {
    ok: true,
    value: {
      id: idRes.value as GovernmentPresetId,
      namePt: nameRes.value,
      taxRate: nums.taxRate!,
      redistribution: nums.redistribution!,
      civilLiberty: nums.civilLiberty!,
      repression: nums.repression!,
      corruption: nums.corruption!,
      stateCapacity: nums.stateCapacity!,
      healthSpending: nums.healthSpending!,
      educationSpending: nums.educationSpending!,
      securitySpending: nums.securitySpending!,
      infraSpending: nums.infraSpending!,
      religiousInfluence: nums.religiousInfluence!,
      politicalParticipation: nums.politicalParticipation!,
    },
  };
}

function validateEconomyModule(raw: unknown): FieldResult<EconomicSystemModule> {
  if (!isRecord(raw)) {
    return fail('Campo "economy" obrigatório e deve ser um objeto.');
  }
  const idRes = validateNonEmptyString(raw, 'id', 'economy.id');
  if (!idRes.ok) return idRes;
  if (!(idRes.value in ECONOMY_PRESETS)) {
    return fail(`Campo "economy.id" inválido: sistema econômico "${idRes.value}" desconhecido.`);
  }
  const nameRes = validateNonEmptyString(raw, 'namePt', 'economy.namePt');
  if (!nameRes.ok) return nameRes;

  const ranges: Array<[keyof Omit<EconomicSystemModule, 'id' | 'namePt' | 'wageCompression'>, number, number]> = [
    ['privateProperty', 0, 1],
    ['market', 0, 1],
    ['planning', 0, 1],
    ['productiveEfficiency', 0.5, 1.5],
    ['innovationIncentive', 0, 1],
    ['naturalInequality', 0, 1],
  ];

  const nums: Partial<Record<keyof Omit<EconomicSystemModule, 'id' | 'namePt' | 'wageCompression'>, number>> = {};
  for (const [key, min, max] of ranges) {
    const res = validateNumberField(raw, key, `economy.${key}`, min, max);
    if (!res.ok) return res;
    nums[key] = res.value;
  }

  let wageCompression = ECONOMY_PRESETS[idRes.value as EconomicPresetId].wageCompression ?? 0;
  if (raw.wageCompression !== undefined) {
    const wcRes = validateNumberField(raw, 'wageCompression', 'economy.wageCompression', 0, 0.85);
    if (!wcRes.ok) return wcRes;
    wageCompression = wcRes.value;
  }

  return {
    ok: true,
    value: {
      id: idRes.value as EconomicPresetId,
      namePt: nameRes.value,
      privateProperty: nums.privateProperty!,
      market: nums.market!,
      planning: nums.planning!,
      productiveEfficiency: nums.productiveEfficiency!,
      innovationIncentive: nums.innovationIncentive!,
      naturalInequality: nums.naturalInequality!,
      wageCompression,
    },
  };
}

function validateReligiousPolicyModule(raw: unknown): FieldResult<ReligiousPolicyModule> {
  if (!isRecord(raw)) {
    return fail('Campo "religiousPolicy" obrigatório e deve ser um objeto.');
  }
  const idRes = validateNonEmptyString(raw, 'id', 'religiousPolicy.id');
  if (!idRes.ok) return idRes;
  if (!(idRes.value in RELIGIOUS_POLICY_PRESETS)) {
    return fail(
      `Campo "religiousPolicy.id" inválido: política religiosa "${idRes.value}" desconhecida.`
    );
  }
  const nameRes = validateNonEmptyString(raw, 'namePt', 'religiousPolicy.namePt');
  if (!nameRes.ok) return nameRes;

  const rawOfficial = raw.officialReligion;
  if (
    rawOfficial !== null &&
    (typeof rawOfficial !== 'string' || !VALID_RELIGIONS.has(rawOfficial))
  ) {
    return fail(
      'Campo "religiousPolicy.officialReligion" inválido: esperado null ou religião válida.'
    );
  }

  const ranges: Array<
    [keyof Omit<ReligiousPolicyModule, 'id' | 'namePt' | 'officialReligion'>, number, number]
  > = [
    ['tolerance', 0, 1],
    ['laicity', 0, 1],
    ['templeFunding', 0, 1],
    ['religiousEducation', 0, 1],
  ];

  const nums: Partial<
    Record<keyof Omit<ReligiousPolicyModule, 'id' | 'namePt' | 'officialReligion'>, number>
  > = {};
  for (const [key, min, max] of ranges) {
    const res = validateNumberField(raw, key, `religiousPolicy.${key}`, min, max);
    if (!res.ok) return res;
    nums[key] = res.value;
  }

  return {
    ok: true,
    value: {
      id: idRes.value as ReligiousPolicyPresetId,
      namePt: nameRes.value,
      officialReligion: rawOfficial as Religion | null,
      tolerance: nums.tolerance!,
      laicity: nums.laicity!,
      templeFunding: nums.templeFunding!,
      religiousEducation: nums.religiousEducation!,
    },
  };
}

function validateEventProbabilities(raw: unknown): FieldResult<EventProbabilities> {
  const out: EventProbabilities = { ...SIMULATION_CONFIG.events.defaultProbabilities };
  if (raw === undefined) return { ok: true, value: out };
  if (!isRecord(raw)) {
    return fail('Campo "eventProbabilities" inválido: esperado objeto.');
  }
  for (const key of Object.keys(raw)) {
    if (!VALID_EVENT_PROB_KEYS.has(key)) {
      return fail(`Campo "eventProbabilities.${key}" inválido: tipo de evento desconhecido.`);
    }
    const res = validateNumberField(raw, key, `eventProbabilities.${key}`, 0, 1);
    if (!res.ok) return res;
    out[key as keyof EventProbabilities] = res.value;
  }
  return { ok: true, value: out };
}

function validateScheduledEvents(raw: unknown): FieldResult<ScheduledEvent[]> {
  if (raw === undefined) return { ok: true, value: [] };
  if (!Array.isArray(raw)) {
    return fail('Campo "scheduledEvents" inválido: esperado lista.');
  }
  const out: ScheduledEvent[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!isRecord(item)) {
      return fail(`Campo "scheduledEvents[${i}]" inválido: esperado objeto.`);
    }
    const yearRes = validateNumberField(item, 'year', `scheduledEvents[${i}].year`, 1, 2000, true);
    if (!yearRes.ok) return yearRes;

    const typeVal = item.type;
    if (typeof typeVal !== 'string' || !VALID_GLOBAL_EVENT_TYPES.has(typeVal)) {
      return fail(
        `Campo "scheduledEvents[${i}].type" inválido: tipo "${String(typeVal)}" desconhecido.`
      );
    }

    let targetDistrict: ResidentialDistrictId | undefined;
    if (item.targetDistrict !== undefined) {
      if (
        typeof item.targetDistrict !== 'string' ||
        !VALID_RESIDENTIAL_DISTRICTS.has(item.targetDistrict)
      ) {
        return fail(
          `Campo "scheduledEvents[${i}].targetDistrict" inválido: distrito "${String(item.targetDistrict)}" desconhecido.`
        );
      }
      targetDistrict = item.targetDistrict as ResidentialDistrictId;
    }

    out.push({
      year: yearRes.value,
      type: typeVal as GlobalEventType,
      ...(targetDistrict ? { targetDistrict } : {}),
    });
  }
  return { ok: true, value: out };
}

function validateChallenges(raw: unknown): FieldResult<ScheduledChallenge[] | undefined> {
  if (raw === undefined) return { ok: true, value: undefined };
  if (!Array.isArray(raw)) {
    return fail('Campo "challenges" inválido: esperado lista.');
  }
  const out: ScheduledChallenge[] = [];
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!isRecord(item)) {
      return fail(`Campo "challenges[${i}]" inválido: esperado objeto.`);
    }
    const idRes = validateNonEmptyString(item, 'id', `challenges[${i}].id`);
    if (!idRes.ok) return idRes;

    const typeVal = item.type;
    if (typeof typeVal !== 'string' || !(typeVal in CHALLENGE_CATALOG)) {
      return fail(
        `Campo "challenges[${i}].type" inválido: desafio "${String(typeVal)}" desconhecido.`
      );
    }

    const announceRes = validateNumberField(
      item,
      'announceYear',
      `challenges[${i}].announceYear`,
      1,
      2000,
      true
    );
    if (!announceRes.ok) return announceRes;

    const targetRes = validateNumberField(
      item,
      'targetYear',
      `challenges[${i}].targetYear`,
      announceRes.value,
      2000,
      true
    );
    if (!targetRes.ok) return targetRes;

    const durationRes = validateNumberField(
      item,
      'durationYears',
      `challenges[${i}].durationYears`,
      1,
      2000,
      true
    );
    if (!durationRes.ok) return durationRes;

    const severityRes = validateNumberField(
      item,
      'severity',
      `challenges[${i}].severity`,
      0.4,
      2.0
    );
    if (!severityRes.ok) return severityRes;

    out.push({
      id: idRes.value,
      type: typeVal as SocietyChallengeType,
      announceYear: announceRes.value,
      targetYear: targetRes.value,
      durationYears: durationRes.value,
      severity: severityRes.value,
    });
  }
  return { ok: true, value: out };
}

/**
 * Validates and parses either a standalone ScenarioConfig JSON or a full exported simulation JSON,
 * rejecting payloads over 2 MB and checking field types and bounds (M-36).
 */
export function parseImportedScenarioJson(rawText: string): ImportScenarioResult {
  if (typeof rawText !== 'string') {
    return fail('Conteúdo JSON inválido.');
  }

  const byteLength = new TextEncoder().encode(rawText).byteLength;
  if (byteLength > MAX_IMPORT_JSON_BYTES) {
    return fail('Arquivo JSON excede o limite máximo de 2 MB.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return fail('Arquivo JSON inválido (erro de sintaxe).');
  }

  if (!isRecord(parsed)) {
    return fail('Formato JSON inválido: esperado objeto raiz.');
  }

  if (parsed.scenario !== undefined && !isRecord(parsed.scenario)) {
    return fail('Campo "scenario" inválido: esperado objeto.');
  }

  const candidate = isRecord(parsed.scenario) ? parsed.scenario : parsed;

  let seed = 42;
  if (candidate.seed !== undefined) {
    const seedRes = validateNumberField(candidate, 'seed', 'seed', 1, 2_147_483_647, true);
    if (!seedRes.ok) return seedRes;
    seed = seedRes.value;
  }

  let durationYears = 100;
  if (candidate.durationYears !== undefined) {
    const durRes = validateNumberField(candidate, 'durationYears', 'durationYears', 1, 2000, true);
    if (!durRes.ok) return durRes;
    durationYears = durRes.value;
  }

  let immigrationPerYear = 0;
  if (candidate.immigrationPerYear !== undefined) {
    const immRes = validateNumberField(
      candidate,
      'immigrationPerYear',
      'immigrationPerYear',
      0,
      50,
      true
    );
    if (!immRes.ok) return immRes;
    immigrationPerYear = immRes.value;
  }

  // Trava de regime: sem o campo vale "livre" (o regime pode mudar). Só aceita verdadeiro ou falso.
  let regimeLocked = false;
  if (candidate.regimeLocked !== undefined) {
    if (typeof candidate.regimeLocked !== 'boolean') {
      return fail('Campo "regimeLocked" inválido: esperado verdadeiro ou falso.');
    }
    regimeLocked = candidate.regimeLocked;
  }

  // População aberta: sem o campo vale "fechada". Só aceita verdadeiro ou falso.
  let openPopulation = false;
  if (candidate.openPopulation !== undefined) {
    if (typeof candidate.openPopulation !== 'boolean') {
      return fail('Campo "openPopulation" inválido: esperado verdadeiro ou falso.');
    }
    openPopulation = candidate.openPopulation;
  }

  let environmentId: CityEnvironmentId = 'balanced';
  if (candidate.environmentId !== undefined) {
    if (
      typeof candidate.environmentId !== 'string' ||
      !(candidate.environmentId in CITY_ENVIRONMENTS)
    ) {
      return fail(
        `Campo "environmentId" inválido: ambiente "${String(candidate.environmentId)}" desconhecido.`
      );
    }
    environmentId = candidate.environmentId as CityEnvironmentId;
  }

  let id = `imported-${seed}`;
  if (candidate.id !== undefined) {
    const idRes = validateNonEmptyString(candidate, 'id', 'id');
    if (!idRes.ok) return idRes;
    id = idRes.value;
  }

  let namePt = 'Cenário Importado';
  if (candidate.namePt !== undefined) {
    const nameRes = validateNonEmptyString(candidate, 'namePt', 'namePt');
    if (!nameRes.ok) return nameRes;
    namePt = nameRes.value;
  }

  let descriptionPt = 'Cenário importado via JSON.';
  if (candidate.descriptionPt !== undefined) {
    if (typeof candidate.descriptionPt !== 'string') {
      return fail('Campo "descriptionPt" inválido: esperado texto.');
    }
    descriptionPt = candidate.descriptionPt;
  }

  let categoryPt: string | undefined;
  if (candidate.categoryPt !== undefined) {
    const catRes = validateNonEmptyString(candidate, 'categoryPt', 'categoryPt');
    if (!catRes.ok) return catRes;
    categoryPt = catRes.value;
  }

  const govRes = validateGovernmentModule(candidate.government);
  if (!govRes.ok) return govRes;

  const econRes = validateEconomyModule(candidate.economy);
  if (!econRes.ok) return econRes;

  const relRes = validateReligiousPolicyModule(candidate.religiousPolicy);
  if (!relRes.ok) return relRes;

  const probRes = validateEventProbabilities(candidate.eventProbabilities);
  if (!probRes.ok) return probRes;

  const schedRes = validateScheduledEvents(candidate.scheduledEvents);
  if (!schedRes.ok) return schedRes;

  const chalRes = validateChallenges(candidate.challenges);
  if (!chalRes.ok) return chalRes;

  const scenario: ScenarioConfig = {
    id,
    namePt,
    descriptionPt,
    ...(categoryPt !== undefined ? { categoryPt } : {}),
    environmentId,
    seed,
    durationYears,
    immigrationPerYear,
    openPopulation,
    ...(regimeLocked ? { regimeLocked: true } : {}),
    government: govRes.value,
    economy: econRes.value,
    religiousPolicy: relRes.value,
    eventProbabilities: probRes.value,
    scheduledEvents: schedRes.value,
    ...(chalRes.value !== undefined ? { challenges: chalRes.value } : {}),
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
