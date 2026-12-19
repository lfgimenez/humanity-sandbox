// Cenários da bateria de validação: os 22 modelos prontos e 8 combinações personalizadas.
// Copie para scripts/ na raiz do repositório.
import { SCENARIO_PRESETS, createScenario } from '../src/scenarios/presets';
import {
  ECONOMY_PRESETS,
  GOVERNMENT_PRESETS,
  RELIGIOUS_POLICY_PRESETS,
  cloneEconomy,
  cloneGovernment,
  cloneReligiousPolicy,
} from '../src/engine/institutions';
import type { ScenarioConfig } from '../src/engine/types';

type AnyRecord = Record<string, any>;
const G = GOVERNMENT_PRESETS as AnyRecord;
const E = ECONOMY_PRESETS as AnyRecord;
const R = RELIGIOUS_POLICY_PRESETS as AnyRecord;

function custom(id: string, g: string, e: string, r: string, env: string, challenges?: AnyRecord[]): ScenarioConfig {
  return createScenario({
    id,
    namePt: id,
    descriptionPt: id,
    environmentId: env as ScenarioConfig['environmentId'],
    government: cloneGovernment(G[g]),
    economy: cloneEconomy(E[e]),
    religiousPolicy: cloneReligiousPolicy(R[r]),
    ...(challenges ? { challenges: challenges as ScenarioConfig['challenges'] } : {}),
  });
}

export const CUSTOM_SCENARIOS: ScenarioConfig[] = [
  custom('custom_anarchy_arid', 'anarchy', 'gift_economy', 'secular', 'arid_climate'),
  custom('custom_anarchy_fm_arid', 'anarchy', 'free_market', 'secular', 'arid_climate'),
  custom('custom_tot_crony_arid', 'totalitarian_dictatorship', 'crony_extractivism', 'theocratic_christian', 'arid_climate'),
  custom('custom_catastrophe_ext', 'anarchy', 'gift_economy', 'secular', 'arid_climate', [
    { id: 'sw', type: 'solar_winter', announceYear: 38, targetYear: 40, durationYears: 15, severity: 1.5 },
    { id: 'mt', type: 'meteor_impact', announceYear: 42, targetYear: 45, durationYears: 1, severity: 1.5 },
  ]),
  custom('custom_eco_balanced', 'eco_democracy', 'green_economy', 'secular', 'balanced'),
  custom('custom_theocracy_arid', 'theocracy', 'mixed_economy', 'theocratic_christian', 'arid_climate'),
  custom('custom_minarchy_ind', 'minarchy', 'free_market', 'secular', 'industrial_boom'),
  custom('custom_socdem_aging', 'social_democracy', 'mixed_economy', 'secular', 'aging_tech'),
];

export const BATTERY_SCENARIOS: ScenarioConfig[] = [...Object.values(SCENARIO_PRESETS), ...CUSTOM_SCENARIOS];

/** Par usado no critério "catástrofe nunca melhora a nota": mesmo cenário, sem e com desafios. */
export const CATASTROPHE_PAIR = { without: 'custom_anarchy_arid', with: 'custom_catastrophe_ext' } as const;
