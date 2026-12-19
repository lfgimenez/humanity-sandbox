import { getCityEnvironment } from './environments';
import type {
  DecreeDefinition,
  DecreeId,
  GovernmentModule,
  PolicyPatch,
  SimulationEvent,
  SimulationState,
} from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export const DECREE_CATALOG: Record<DecreeId, DecreeDefinition> = {
  universal_basic_income: {
    id: 'universal_basic_income',
    namePt: 'Renda Básica Universal',
    descriptionPt: 'Eleva redistribuição (+0,20) e alíquota tributária (+0,08) para reduzir pobreza e fome.',
  },
  agrarian_reform: {
    id: 'agrarian_reform',
    namePt: 'Reforma Agrária e Crédito Rural',
    descriptionPt: 'Amplia produtividade agrícola (+12%), vagas no campo (+6) e fertilidade do solo.',
  },
  emergency_health_investment: {
    id: 'emergency_health_investment',
    namePt: 'Plano Emergencial de Saúde',
    descriptionPt: 'Aumenta gasto com saúde (+0,20) e expande imediatamente +10 leitos hospitalares.',
  },
  education_expansion: {
    id: 'education_expansion',
    namePt: 'Pacto Nacional pela Educação',
    descriptionPt: 'Eleva gasto educacional (+0,20) e abre imediatamente +12 vagas escolares.',
  },
  green_transition: {
    id: 'green_transition',
    namePt: 'Transição Ecológica e Energia Limpa',
    descriptionPt: 'Eleva gasto em infraestrutura (+0,15), recupera +14 pontos ambientais e acelera inovação.',
  },
  religious_freedom_act: {
    id: 'religious_freedom_act',
    namePt: 'Estatuto de Liberdade Religiosa',
    descriptionPt: 'Aumenta tolerância (+0,35), laicidade (+0,25) e liberdades civis (+0,10).',
  },
  austerity_deregulation: {
    id: 'austerity_deregulation',
    namePt: 'Choque Liberal e Desregulamentação',
    descriptionPt: 'Reduz impostos (−0,08) e planejamento (−0,15), elevando eficiência produtiva (+0,06).',
  },
  wealth_tax_reform: {
    id: 'wealth_tax_reform',
    namePt: 'Imposto sobre Grandes Fortunas',
    descriptionPt: 'Taxa 10% do patrimônio acima de US$ 250 mil e injeta no tesouro para redistribuição.',
  },
};

/**
 * M-04: a decree or reform changes the policy baseline by the same amount it changes the active
 * government, so later elections move policy around the decreed level instead of undoing it.
 */
function carryPolicyChangeToBaseline(
  state: SimulationState,
  before: GovernmentModule
): void {
  const baseline = state.policyBaseline;
  if (!baseline) return;
  const after = state.activeGovernment as unknown as Record<string, unknown>;
  const prev = before as unknown as Record<string, unknown>;
  const base = baseline as unknown as Record<string, unknown>;
  for (const key of Object.keys(after)) {
    const a = after[key];
    const b = prev[key];
    if (typeof a === 'number' && typeof b === 'number' && typeof base[key] === 'number' && a !== b) {
      base[key] = Number(((base[key] as number) + (a - b)).toFixed(4));
    }
  }
}

export function applyDecreeToState(state: SimulationState, decreeId: DecreeId): SimulationEvent {
  const def = DECREE_CATALOG[decreeId];
  const gov = state.activeGovernment;
  const govBefore = { ...gov };
  const econ = state.activeEconomy;
  const rel = state.activeReligionPolicy;

  switch (decreeId) {
    case 'universal_basic_income': {
      gov.redistribution = clamp(Number((gov.redistribution + 0.2).toFixed(3)), 0, 1);
      gov.taxRate = clamp(Number((gov.taxRate + 0.08).toFixed(3)), 0, 0.85);
      break;
    }
    case 'agrarian_reform': {
      const envPreset = getCityEnvironment(state.city.environmentId);
      state.city.foodPerFarmerBase *= 1.12;
      state.city.jobs.agriculture += 6;
      state.city.soilFertility = clamp(
        Number((state.city.soilFertility + 0.06).toFixed(3)),
        0.55,
        envPreset.maxSoilFertility
      );
      break;
    }
    case 'emergency_health_investment': {
      gov.healthSpending = clamp(Number((gov.healthSpending + 0.2).toFixed(3)), 0, 1);
      state.city.healthBeds += 10;
      break;
    }
    case 'education_expansion': {
      gov.educationSpending = clamp(Number((gov.educationSpending + 0.2).toFixed(3)), 0, 1);
      state.city.schoolSeats += 12;
      break;
    }
    case 'green_transition': {
      gov.infraSpending = clamp(Number((gov.infraSpending + 0.15).toFixed(3)), 0, 1);
      econ.innovationIncentive = clamp(Number((econ.innovationIncentive + 0.1).toFixed(3)), 0, 1);
      state.city.environmentHealth = clamp(state.city.environmentHealth + 14, 10, 100);
      break;
    }
    case 'religious_freedom_act': {
      rel.tolerance = clamp(Number((rel.tolerance + 0.35).toFixed(3)), 0, 1);
      rel.laicity = clamp(Number((rel.laicity + 0.25).toFixed(3)), 0, 1);
      gov.civilLiberty = clamp(Number((gov.civilLiberty + 0.1).toFixed(3)), 0, 1);
      break;
    }
    case 'austerity_deregulation': {
      gov.taxRate = clamp(Number((gov.taxRate - 0.08).toFixed(3)), 0, 0.85);
      econ.planning = clamp(Number((econ.planning - 0.15).toFixed(3)), 0, 1);
      econ.market = clamp(Number((econ.market + 0.12).toFixed(3)), 0, 1);
      econ.productiveEfficiency = clamp(Number((econ.productiveEfficiency + 0.06).toFixed(3)), 0.5, 1.5);
      break;
    }
    case 'wealth_tax_reform': {
      let collected = 0;
      for (const p of state.persons) {
        if (!p.alive || p.wealth <= 250000) continue;
        const tax = (p.wealth - 250000) * 0.1;
        p.wealth -= tax;
        collected += tax;
      }
      state.city.treasury += collected;
      gov.redistribution = clamp(Number((gov.redistribution + 0.1).toFixed(3)), 0, 1);
      break;
    }
  }

  carryPolicyChangeToBaseline(state, govBefore);
  state.appliedDecrees.push({ year: state.year, decreeId });
  const event: SimulationEvent = {
    year: state.year,
    type: 'decree',
    descriptionPt: `Decreto aprovado: ${def.namePt} — ${def.descriptionPt}`,
    metadata: { decreeId },
  };
  state.events.push(event);
  return event;
}

export function applyPolicyPatchToState(state: SimulationState, patch: PolicyPatch): SimulationEvent {
  if (patch.government) {
    const govBefore = { ...state.activeGovernment };
    Object.assign(state.activeGovernment, patch.government);
    carryPolicyChangeToBaseline(state, govBefore);
  }
  if (patch.economy) {
    Object.assign(state.activeEconomy, patch.economy);
  }
  if (patch.religiousPolicy) {
    Object.assign(state.activeReligionPolicy, patch.religiousPolicy);
  }

  state.appliedPolicyPatches.push({ year: state.year, patch });
  const event: SimulationEvent = {
    year: state.year,
    type: 'decree',
    descriptionPt: `Reforma institucional aplicada manualmente no ano ${state.year}.`,
    metadata: { manualPatch: true },
  };
  state.events.push(event);
  return event;
}
