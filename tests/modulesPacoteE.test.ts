import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import { cloneEconomy, cloneGovernment, ECONOMY_PRESETS, GOVERNMENT_PRESETS } from '../src/engine/institutions';
import { runSimulation } from '../src/engine/simulation';
import { SCENARIO_PRESETS, createScenario } from '../src/scenarios/presets';
import { BATTERY_SCENARIOS } from '../scripts/battery-scenarios';
import type { EconomicSystemModule, GovernmentModule } from '../src/engine/types';

const cohortData = rawData as RawHumanityData;

describe('Pacote E — M-28: comportamento por parâmetro, não por id', () => {
  it('não compara id de módulo com texto fixo em src/engine fora de institutions.ts', () => {
    const dir = join(process.cwd(), 'src', 'engine');
    const offenders: string[] = [];
    for (const file of readdirSync(dir)) {
      if (!file.endsWith('.ts') || file === 'institutions.ts') continue;
      const src = readFileSync(join(dir, file), 'utf8');
      src.split('\n').forEach((line, i) => {
        if (/\.id\s*[!=]==\s*'/.test(line) || /switch\s*\(\s*\w+\.id\s*\)/.test(line)) {
          offenders.push(`${file}:${i + 1}`);
        }
      });
    }
    expect(offenders).toEqual([]);
  });

  it('um módulo personalizado recebe o efeito do campo, sem depender do id', () => {
    const base = SCENARIO_PRESETS.baseline!;
    const run = (econ: EconomicSystemModule) =>
      runSimulation(
        cohortData,
        createScenario({ ...base, seed: 42, durationYears: 60, economy: econ, regimeLocked: true }),
        60,
        { lightMode: true }
      );
    const plain = run(cloneEconomy(ECONOMY_PRESETS.mixed_economy));
    const regulated = run({ ...cloneEconomy(ECONOMY_PRESETS.mixed_economy), envRecoveryBonus: 16 });
    expect(regulated.city.environmentHealth).toBeGreaterThan(plain.city.environmentHealth + 1);
  }, 60_000);

  it('um módulo salvo antes de M-28 recebe os traços do preset de origem', () => {
    const { envRecoveryBonus: _b, envPressureMultiplier: _m, crisisStrategy: _c, ...legacy } =
      GOVERNMENT_PRESETS.eco_democracy as GovernmentModule;
    const restored = cloneGovernment(legacy as GovernmentModule);
    expect(restored.envRecoveryBonus).toBe(10);
    expect(restored.envPressureMultiplier).toBe(0.8);
    const explicitZero = cloneGovernment({ ...GOVERNMENT_PRESETS.eco_democracy, envRecoveryBonus: 0 });
    expect(explicitZero.envRecoveryBonus).toBe(0);
  });
});

describe('Pacote E — M-15: crescimento sensível ao regime', () => {
  it('tecnologia no Ano 200 difere pelo menos 40% entre inovação 0,90 e 0,25, com o resto igual', () => {
    const techAt200 = (innovationIncentive: number) => {
      const values = [1, 2, 42].map((seed) => {
        const st = runSimulation(
          cohortData,
          createScenario({
            ...SCENARIO_PRESETS.baseline!,
            seed,
            durationYears: 200,
            regimeLocked: true,
            economy: { ...cloneEconomy(ECONOMY_PRESETS.mixed_economy), innovationIncentive },
          }),
          200,
          { lightMode: true }
        );
        return st.city.technology;
      });
      return values.sort((a, b) => a - b)[1]!;
    };
    expect(techAt200(0.9) / techAt200(0.25)).toBeGreaterThanOrEqual(1.4);
  }, 120_000);
});

describe('Pacote E — M-16: o índice reverte para 1,0, então é escassez, não inflação', () => {
  it('textos do motor chamam o índice de escassez, sem falar em preços ou inflação', () => {
    const dir = join(process.cwd(), 'src', 'engine');
    const offenders: string[] = [];
    for (const file of readdirSync(dir)) {
      if (!file.endsWith('.ts')) continue;
      const src = readFileSync(join(dir, file), 'utf8');
      src.split('\n').forEach((line, i) => {
        if (/índice de preços|choque de preços|estabilidade de preços|inflação/i.test(line)) {
          offenders.push(`${file}:${i + 1}`);
        }
      });
    }
    expect(offenders).toEqual([]);
  });
});

describe('Pacote E — M-18: ambiente como estoque que pode colapsar', () => {
  const runCustom = (id: string, seed: number, years: number) => {
    const sc = BATTERY_SCENARIOS.find((s) => s.id === id)!;
    return runSimulation(cohortData, { ...sc, seed, durationYears: years, regimeLocked: true }, years, {
      lightMode: true,
    });
  };

  it('totalitarismo de compadrio no árido esgota o solo, passa fome e perde população', () => {
    for (const seed of [1, 2, 3]) {
      const st = runCustom('custom_tot_crony_arid', seed, 300);
      const pops = st.metrics.map((m) => m.population);
      const peak = Math.max(...pops);
      expect(Math.min(...st.metrics.map((m) => m.soilFertility))).toBeLessThan(0.5);
      expect(Math.max(...st.metrics.slice(150).map((m) => m.avgHunger))).toBeGreaterThan(0.2);
      expect(pops[pops.length - 1]!).toBeLessThan(peak * 0.75);
    }
  }, 120_000);

  it('a eco-democracia árida recupera o ambiente em décadas, não em dez anos', () => {
    const st = runCustom('eco_democracy_arid', 42, 60);
    const env = (y: number) => st.metrics[y]!.environmentHealth;
    expect(env(50) - env(10)).toBeGreaterThan(4);
    expect(env(50)).toBeGreaterThan(env(0) + 8);
  }, 60_000);
});
