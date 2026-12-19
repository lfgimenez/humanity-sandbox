import { describe, expect, it } from 'vitest';
import { GOVERNMENT_PRESETS } from '../src/engine/institutions';
import { SCENARIO_PRESETS } from '../src/scenarios/presets';
import {
  ALL_PARAMS,
  MAIN_PARAMS,
  cloneScenario,
  countChangedControls,
  finalizeScenario,
  getParam,
  referenceValue,
  setParam,
  withPreset,
} from '../src/ui/screens/setup/scenarioDraft';
import { PARAM_EFFECTS_PT } from '../src/ui/copy/paramEffects';
import { PRESET_QUESTIONS } from '../src/ui/copy/presetQuestions';

const base = SCENARIO_PRESETS.baseline!;

describe('Interface: Novo experimento (H3)', () => {
  it('modelo pronto sem alterações mantém nome e id', () => {
    const draft = cloneScenario(base);
    expect(countChangedControls(draft, base)).toBe(0);
    const final = finalizeScenario(draft, base);
    expect(final.id).toBe(base.id);
    expect(final.namePt).toBe(base.namePt);
  });

  it('mudar só semente e horizonte não renomeia o cenário', () => {
    const draft = { ...cloneScenario(base), seed: 777, durationYears: 200 };
    expect(countChangedControls(draft, base)).toBe(0);
    expect(finalizeScenario(draft, base).namePt).toBe(base.namePt);
  });

  it('conta os controles mexidos e nomeia como cenário próprio', () => {
    const tax = MAIN_PARAMS[0]!;
    let draft = cloneScenario(base);
    draft = setParam(draft, tax, Math.min(0.85, getParam(draft, tax) + 0.2));
    expect(finalizeScenario(draft, base).namePt).toBe('Cenário próprio, 1 controle alterado');
    expect(finalizeScenario(draft, base).id).toBe('custom');
    draft = setParam(draft, MAIN_PARAMS[1]!, 0.95);
    expect(finalizeScenario(draft, base).namePt).toBe('Cenário próprio, 2 controles alterados');
  });

  it('trocar o governo conta uma vez; os controles passam a ser comparados com o novo modelo', () => {
    const other = GOVERNMENT_PRESETS.autocracy;
    const draft = { ...cloneScenario(base), government: { ...other } };
    expect(countChangedControls(draft, base)).toBe(1);
  });

  it('a marca de cada controle vem do modelo do módulo escolhido', () => {
    const draft = cloneScenario(base);
    for (const spec of ALL_PARAMS) {
      expect(referenceValue(draft, spec)).not.toBeNull();
    }
    expect(referenceValue(draft, MAIN_PARAMS[0]!)).toBeCloseTo(GOVERNMENT_PRESETS[draft.government.id]!.taxRate);
  });

  it('trocar o modelo pronto mantém semente, horizonte e desafios', () => {
    const prev = { ...cloneScenario(base), seed: 99, durationYears: 300 };
    const next = withPreset(SCENARIO_PRESETS.anarchy!, prev);
    expect(next.seed).toBe(99);
    expect(next.durationYears).toBe(300);
    expect(next.id).toBe('anarchy');
  });

  it('todo controle tem frase de efeito e todo modelo tem pergunta', () => {
    for (const spec of ALL_PARAMS) {
      expect(PARAM_EFFECTS_PT[`${spec.module}.${spec.key}`], spec.key).toBeTruthy();
    }
    for (const id of Object.keys(SCENARIO_PRESETS)) {
      expect(PRESET_QUESTIONS[id], id).toBeTruthy();
    }
  });
});
