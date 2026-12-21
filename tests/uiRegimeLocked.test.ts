// Trava de regime no Novo experimento: interruptor, contagem de controles e importação de JSON.
import { describe, expect, it } from 'vitest';
import { SCENARIO_PRESETS } from '../src/scenarios/presets';
import { countChangedControls, setRegimeLocked, withPreset } from '../src/ui/screens/setup/scenarioDraft';
import { parseImportedScenarioJson } from '../src/ui/utils/scenarioIO';

const base = SCENARIO_PRESETS.baseline!;

describe('Interface: trava de regime (regimeLocked)', () => {
  it('liga e desliga sem deixar o campo no cenário desligado', () => {
    const locked = setRegimeLocked(base, true);
    expect(locked.regimeLocked).toBe(true);
    const unlocked = setRegimeLocked(locked, false);
    expect('regimeLocked' in unlocked).toBe(false);
    expect(base.regimeLocked).toBeUndefined();
  });

  it('conta como um controle alterado', () => {
    expect(countChangedControls(base, base)).toBe(0);
    expect(countChangedControls(setRegimeLocked(base, true), base)).toBe(1);
  });

  it('trocar o modelo pronto leva a trava do modelo, não a do rascunho anterior', () => {
    const locked = setRegimeLocked(base, true);
    expect(withPreset(SCENARIO_PRESETS.social_democracy!, locked).regimeLocked).toBeUndefined();
  });

  it('a importação de JSON preserva a trava ligada', () => {
    const json = JSON.stringify({ ...base, regimeLocked: true });
    const res = parseImportedScenarioJson(json);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.scenario.regimeLocked).toBe(true);
  });

  it('a importação sem o campo deixa o regime livre', () => {
    const res = parseImportedScenarioJson(JSON.stringify(base));
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.scenario.regimeLocked).toBeUndefined();
  });

  it('a importação recusa valor que não é verdadeiro ou falso', () => {
    const res = parseImportedScenarioJson(JSON.stringify({ ...base, regimeLocked: 'sim' }));
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain('regimeLocked');
  });
});
