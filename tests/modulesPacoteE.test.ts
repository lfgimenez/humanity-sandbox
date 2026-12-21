import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import {
  alignReligionForGovernment,
  cloneEconomy,
  cloneGovernment,
  ECONOMY_PRESETS,
  GOVERNMENT_PRESETS,
  RELIGIOUS_POLICY_PRESETS,
} from '../src/engine/institutions';
import { religiousWageDiscrimination } from '../src/engine/economy';
import { religiousPersecutionPressure } from '../src/engine/events';
import { computeEffectiveEconomyTech } from '../src/engine/config';
import { applyDecreeToState, DECREE_MIN_INTERVAL_YEARS } from '../src/engine/decrees';
import { createSimulation, runSimulation, stepYear } from '../src/engine/simulation';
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

describe('Pacote E — M-19: religião com perseguição real e sem pisos', () => {
  it('o ateísmo de Estado não preserva um piso de 7% de fiéis, e a fé clandestina aparece', () => {
    let clandestine = 0;
    for (const seed of [1, 2, 42]) {
      const st = runSimulation(
        cohortData,
        createScenario({ ...SCENARIO_PRESETS.central_planning_socialism!, seed, durationYears: 200, regimeLocked: true }),
        200,
        { lightMode: true }
      );
      const last = st.metrics[st.metrics.length - 1]!;
      const believers = last.population - last.religionCounts['sem religião'];
      const floors = st.metrics.filter(
        (m) => m.population >= 30 && m.population - m.religionCounts['sem religião'] === Math.ceil(0.07 * m.population)
      ).length;
      expect(floors / st.metrics.length).toBeLessThan(0.2);
      expect(believers).not.toBe(Math.ceil(0.07 * last.population));
      const early = runSimulation(
        cohortData,
        createScenario({ ...SCENARIO_PRESETS.central_planning_socialism!, seed, durationYears: 40, regimeLocked: true }),
        40,
        { lightMode: true }
      );
      clandestine += early.persons.filter((p) => p.privateReligion && p.privateReligion !== p.religion).length;
    }
    expect(clandestine).toBeGreaterThan(0);
  }, 120_000);

  it('minorias sob Estado confessional intolerante ganham menos e elevam o risco de conflito', () => {
    const theo = RELIGIOUS_POLICY_PRESETS.theocratic_christian;
    const sim = createSimulation(cohortData, createScenario({ ...SCENARIO_PRESETS.theocracy!, seed: 42 }));
    const living = sim.persons.filter((p) => p.alive);
    const minority = living.find((p) => p.religion !== 'cristianismo')!;
    const majority = living.find((p) => p.religion === 'cristianismo')!;
    expect(religiousWageDiscrimination(minority, theo)).toBeGreaterThan(0.05);
    expect(religiousWageDiscrimination(majority, theo)).toBe(0);
    expect(religiousWageDiscrimination(minority, RELIGIOUS_POLICY_PRESETS.secular)).toBe(0);
    expect(religiousPersecutionPressure(living, theo)).toBeGreaterThan(0.02);
    expect(religiousPersecutionPressure(living, RELIGIOUS_POLICY_PRESETS.secular)).toBe(0);
  });

  it('teocracia que sucede o ateísmo de Estado instala religião de fé, não "sem religião"', () => {
    const sim = createSimulation(cohortData, createScenario({ ...SCENARIO_PRESETS.theocracy!, seed: 42 }));
    const rel = alignReligionForGovernment(
      GOVERNMENT_PRESETS.theocracy,
      RELIGIOUS_POLICY_PRESETS.state_atheism,
      sim.persons.filter((p) => p.alive)
    );
    expect(rel.officialReligion).not.toBeNull();
    expect(rel.officialReligion).not.toBe('sem religião');
    const freed = alignReligionForGovernment(
      GOVERNMENT_PRESETS.liberal_democracy,
      RELIGIOUS_POLICY_PRESETS.state_atheism,
      []
    );
    expect(freed.stateAtheism ?? false).toBe(false);
  });
});

describe('Pacote E — M-20: desafios e decretos com efeito e custo', () => {
  const solarWinter = { id: 'sw', type: 'solar_winter', announceYear: 38, targetYear: 40, durationYears: 15, severity: 1.5 };

  it('Inverno Solar de severidade 1,5 por 15 anos causa fome mensurável na democracia liberal', () => {
    const hungerDuringWinter = (seed: number, withWinter: boolean) => {
      const st = runSimulation(
        cohortData,
        createScenario({
          ...SCENARIO_PRESETS.liberal_democracy!,
          seed,
          durationYears: 60,
          regimeLocked: true,
          challenges: withWinter ? [{ ...solarWinter }] : [],
        } as never),
        60,
        { lightMode: true }
      );
      const window = st.metrics.slice(41, 55);
      return window.reduce((s, m) => s + m.avgHunger, 0) / window.length;
    };
    const winter = [1, 2, 42].map((seed) => hungerDuringWinter(seed, true)).sort((a, b) => a - b);
    const control = [1, 2, 42].map((seed) => hungerDuringWinter(seed, false)).sort((a, b) => a - b);
    expect(winter[1]!).toBeGreaterThan(0.03);
    expect(winter[1]! - control[1]!).toBeGreaterThan(0.03);
  }, 120_000);

  it('meteoro sem preparo mata direto, e o abrigo privado protege', () => {
    let shelteredDead = 0;
    let sheltered = 0;
    let exposedDead = 0;
    let exposed = 0;
    for (const seed of [1, 2, 42]) {
      const sim = createSimulation(
        cohortData,
        createScenario({
          ...SCENARIO_PRESETS.anarchy!,
          seed,
          durationYears: 20,
          regimeLocked: true,
          challenges: [{ id: 'mt', type: 'meteor_impact', announceYear: 9, targetYear: 10, durationYears: 1, severity: 1.5 }],
        } as never)
      );
      for (let y = 0; y < 9; y++) stepYear(sim);
      const alive = sim.persons.filter((p) => p.alive);
      // Only the ones that already have a shelter count as sheltered; the rest is exposed.
      const shelteredIds = new Set(alive.filter((p) => p.hasPrivateShelter).map((p) => p.id));
      for (let y = 9; y < 11; y++) stepYear(sim);
      for (const p of alive) {
        const died = !p.alive && p.deathCause === 'catástrofe';
        if (shelteredIds.has(p.id)) {
          sheltered += 1;
          if (died) shelteredDead += 1;
        } else {
          exposed += 1;
          if (died) exposedDead += 1;
        }
      }
    }
    expect(exposed).toBeGreaterThan(50);
    expect(exposedDead / exposed).toBeGreaterThan(0.12);
    if (sheltered > 10) expect(shelteredDead / sheltered).toBeLessThan(exposedDead / exposed);
  }, 120_000);

  it('a Chuva de Dinheiro paga renda durante todo o desafio, não só no primeiro ano', () => {
    const meanAdultIncomeAt = (withRain: boolean, year: number) => {
      const sim = createSimulation(
        cohortData,
        createScenario({
          ...SCENARIO_PRESETS.baseline!,
          seed: 42,
          durationYears: 30,
          regimeLocked: true,
          challenges: withRain
            ? [{ id: 'mr', type: 'money_rain', announceYear: 18, targetYear: 20, durationYears: 6, severity: 1 }]
            : [],
        } as never)
      );
      for (let y = 0; y < year; y++) stepYear(sim);
      const adults = sim.persons.filter((p) => p.alive && sim.year - p.birthYear >= 18);
      return adults.reduce((s, p) => s + p.annualIncome, 0) / adults.length;
    };
    // Third year of the rain: the transfer (0.35 x 22,000) is still being paid.
    expect(meanAdultIncomeAt(true, 22) - meanAdultIncomeAt(false, 22)).toBeGreaterThan(5000);
  }, 120_000);

  it('decreto custa ao tesouro e não pode ser repetido antes do intervalo mínimo', () => {
    const sim = createSimulation(cohortData, createScenario({ ...SCENARIO_PRESETS.baseline!, seed: 42 }));
    for (let y = 0; y < 5; y++) stepYear(sim);
    const treasuryBefore = sim.city.treasury;
    const bedsBefore = sim.city.healthBeds;
    applyDecreeToState(sim, 'emergency_health_investment');
    expect(sim.city.treasury).toBeLessThan(treasuryBefore);
    expect(sim.city.healthBeds).toBeGreaterThan(bedsBefore);
    const bedsAfterFirst = sim.city.healthBeds;
    const refused = applyDecreeToState(sim, 'emergency_health_investment');
    expect(refused.metadata?.refused).toBe(true);
    expect(sim.city.healthBeds).toBe(bedsAfterFirst);
    expect(sim.appliedDecrees.filter((d) => d.decreeId === 'emergency_health_investment')).toHaveLength(1);
    for (let y = 0; y < DECREE_MIN_INTERVAL_YEARS; y++) stepYear(sim);
    const again = applyDecreeToState(sim, 'emergency_health_investment');
    expect(again.metadata?.refused).toBeUndefined();
  });
});

describe('Pacote E — M-29: população e PIB de referência guardados no estado', () => {
  it('a população inicial vem da coorte, não de um 100 fixo no código', () => {
    const sim = createSimulation(cohortData, createScenario({ ...SCENARIO_PRESETS.baseline!, seed: 42 }));
    const living = sim.persons.filter((p) => p.alive).length;
    expect(sim.city.initialPopulation).toBe(living);
    const dir = join(process.cwd(), 'src', 'engine');
    const src = readFileSync(join(dir, 'economy.ts'), 'utf8');
    expect(src).not.toMatch(/gdp \/ \(100 \* 11000\)|livingCount \/ 100\b|initialCapital \/ 100\b/);
  });
});

describe('Pacote E — M-33: código morto removido', () => {
  it('funções e campos sem uso não existem mais no motor', () => {
    const dir = join(process.cwd(), 'src', 'engine');
    const all = readdirSync(dir)
      .filter((f) => f.endsWith('.ts'))
      .map((f) => readFileSync(join(dir, f), 'utf8'))
      .join('\n');
    for (const name of ['function computeLegitimacy(', 'isAutocraticLineageRegime', 'polarizationBoost', 'lastYearBirthsByAgeGroup']) {
      expect(all.includes(name), name).toBe(false);
    }
    const loader = readFileSync(join(process.cwd(), 'src', 'data', 'loader.ts'), 'utf8');
    expect(loader.includes("includes('médic')")).toBe(false);
  });
});

describe('Pacote E — M-34: curva verde não aumenta a tecnologia efetiva', () => {
  it('a tecnologia efetiva da economia circular nunca passa da real e é contínua em 1,5', () => {
    const circular = { circularEconomy: true };
    for (let t = 1.5; t <= 12; t += 0.05) {
      expect(computeEffectiveEconomyTech(t, circular)).toBeLessThanOrEqual(t + 1e-9);
    }
    expect(computeEffectiveEconomyTech(1.501, circular) - 1.5).toBeCloseTo(0.001, 4);
  });
});
