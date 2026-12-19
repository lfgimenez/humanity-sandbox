import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import { runCultureAndBeliefsStep } from '../src/engine/culture';
import { SIMULATION_CONFIG } from '../src/engine/config';
import {
  computeRegimeHazard,
  computeStateFormationProbability,
  GOVERNMENT_PRESETS,
  RELIGIOUS_POLICY_PRESETS,
} from '../src/engine/institutions';
import { SeededPRNG } from '../src/engine/prng';
import { createSimulation, runSimulation } from '../src/engine/simulation';
import { SCENARIO_PRESETS, createScenario } from '../src/scenarios/presets';

const cohortData = rawData as RawHumanityData;

function stdDev(xs: number[]): number {
  if (xs.length === 0) return 0;
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / xs.length);
}

describe('Pacote D — M-02: valores, reatância e ruído geracional', () => {
  it('não usa paridade de id (p.id % 2) para polarização em src/engine/culture.ts', () => {
    const src = readFileSync(join(process.cwd(), 'src', 'engine', 'culture.ts'), 'utf8');
    expect(src).not.toMatch(/\.id\s*%\s*2/);
  });

  it('cidadãos infelizes sob alta repressão sofrem reatância e se afastam do alvo do regime', () => {
    const sim = createSimulation(
      cohortData,
      createScenario({ ...SCENARIO_PRESETS.totalitarian_dictatorship!, seed: 42 })
    );
    const living = sim.persons.filter((p) => p.alive);
    for (const p of living) {
      p.values.authority = 0.2;
      p.values.tradition = 0.2;
      p.values.collectivism = 0.2;
      p.ties = [];
      p.stress = 20;
      p.hunger = 0;
      p.education = 1;
    }
    const unhappy = living.slice(0, Math.floor(living.length / 2));
    const happy = living.slice(Math.floor(living.length / 2));
    for (const p of unhappy) p.happiness = 25;
    for (const p of happy) p.happiness = 78;

    runCultureAndBeliefsStep(
      1,
      sim.persons,
      { ...sim.city, security: 0.7 },
      GOVERNMENT_PRESETS.totalitarian_dictatorship,
      RELIGIOUS_POLICY_PRESETS.secular,
      [],
      new SeededPRNG(42),
      0
    );

    const meanUnhappyAuth = unhappy.reduce((s, p) => s + p.values.authority, 0) / unhappy.length;
    const meanHappyAuth = happy.reduce((s, p) => s + p.values.authority, 0) / happy.length;
    expect(meanUnhappyAuth).toBeLessThan(0.2);
    expect(meanHappyAuth).toBeGreaterThan(meanUnhappyAuth);
  });

  it('impede saturação dos eixos médios em ±0,85 e mantém desvio-padrão >= 0,25 no Ano 500', () => {
    const axes = ['authority', 'tradition', 'collectivism', 'nationalism'] as const;

    for (const id of ['theocracy', 'totalitarian_dictatorship', 'absolute_monarchy'] as const) {
      const sim = runSimulation(
        cohortData,
        createScenario({ ...SCENARIO_PRESETS[id]!, seed: 42, durationYears: 500 }),
        500
      );
      const lastAlive = [...sim.metrics].reverse().find((m) => m.population > 0)!;
      for (const axis of axes) {
        expect(
          Math.abs(lastAlive.meanValues[axis]),
          `${id} ${axis}=${lastAlive.meanValues[axis]}`
        ).toBeLessThanOrEqual(0.85);
      }
      if (!sim.civilizationEnded) {
        const living = sim.persons.filter((p) => p.alive);
        for (const axis of ['authority', 'tradition', 'collectivism'] as const) {
          const sd = stdDev(living.map((p) => p.values[axis]));
          expect(sd, `${id} sd(${axis})=${sd.toFixed(3)}`).toBeGreaterThanOrEqual(0.25);
        }
      }
    }

    const base = runSimulation(
      cohortData,
      createScenario({ ...SCENARIO_PRESETS.baseline!, seed: 42, durationYears: 500 }),
      500
    );
    const baseLiving = base.persons.filter((p) => p.alive);
    for (const axis of ['authority', 'tradition', 'collectivism'] as const) {
      const sd = stdDev(baseLiving.map((p) => p.values[axis]));
      expect(sd, `baseline sd(${axis})=${sd.toFixed(3)}`).toBeGreaterThanOrEqual(0.25);
    }

    const anarchy150 = runSimulation(
      cohortData,
      createScenario({ ...SCENARIO_PRESETS.anarchy!, seed: 42, durationYears: 150 }),
      150,
      { lightMode: true }
    );
    const aLast = [...anarchy150.metrics].reverse().find((m) => m.population > 0)!;
    expect(aLast.meanValues.authority).toBeLessThan(0.8);
  }, 60_000);

  it('sustenta grupo dissidente mensurável (>= 10% com authority < -0,10) sob ditadura', () => {
    const sim = runSimulation(
      cohortData,
      createScenario({ ...SCENARIO_PRESETS.totalitarian_dictatorship!, seed: 42, durationYears: 80, regimeLocked: true }),
      80
    );
    const adults = sim.persons.filter((p) => p.alive && sim.year - p.birthYear >= 18);
    const dissidents = adults.filter((p) => p.values.authority < -0.1);
    expect(dissidents.length / Math.max(1, adults.length)).toBeGreaterThanOrEqual(0.1);
  }, 30_000);
});

describe('Pacote D — M-01: troca de regime por risco anual contínuo', () => {
  const base = {
    meanHunger: 0,
    incomeGini: 0.35,
    regimeAgeYears: 1000,
    economicCrisis: false,
    challengeLost: false,
  };

  it('remove o limiar fixo de legitimidade da configuração', () => {
    expect((SIMULATION_CONFIG.politics as Record<string, unknown>).legitimacyThreshold).toBeUndefined();
  });

  it('o risco cai de forma contínua com a legitimidade e nunca é zero', () => {
    const gov = GOVERNMENT_PRESETS.liberal_democracy;
    const levels = [0.2, 0.3, 0.35, 0.36, 0.5, 0.7, 0.9].map(
      (legitimacy) => computeRegimeHazard({ ...base, legitimacy, gov }).probability
    );
    for (let i = 1; i < levels.length; i++) expect(levels[i]).toBeLessThan(levels[i - 1]!);
    expect(levels[levels.length - 1]).toBeGreaterThan(0);
    // sem degrau: 0,35 e 0,36 ficam próximos
    expect(levels[2]! / levels[3]!).toBeLessThan(1.2);
  });

  it('repressão reduz o risco; fome, desigualdade e crise aumentam', () => {
    const open = { ...GOVERNMENT_PRESETS.liberal_democracy, repression: 0.1, stateCapacity: 0.8 };
    const harsh = { ...open, repression: 0.95 };
    const ref = computeRegimeHazard({ ...base, legitimacy: 0.4, gov: open }).probability;
    expect(computeRegimeHazard({ ...base, legitimacy: 0.4, gov: harsh }).probability).toBeLessThan(ref);
    expect(computeRegimeHazard({ ...base, legitimacy: 0.4, gov: harsh }).probability).toBeGreaterThan(0);
    expect(computeRegimeHazard({ ...base, legitimacy: 0.4, gov: open, meanHunger: 0.3 }).probability).toBeGreaterThan(ref);
    expect(computeRegimeHazard({ ...base, legitimacy: 0.4, gov: open, incomeGini: 0.62 }).probability).toBeGreaterThan(ref);
    expect(computeRegimeHazard({ ...base, legitimacy: 0.4, gov: open, economicCrisis: true }).probability).toBeGreaterThan(ref);
    expect(computeRegimeHazard({ ...base, legitimacy: 0.4, gov: open, regimeAgeYears: 1 }).probability).toBeGreaterThan(ref);
  });

  it('regimes instáveis trocam mais de uma vez e há troca depois do Ano 50', () => {
    const counts: number[] = [];
    let late = 0;
    for (const seed of [1, 2, 3, 4, 5]) {
      const st = runSimulation(
        cohortData,
        createScenario({ ...SCENARIO_PRESETS.autocracy!, seed, durationYears: 300 }),
        300,
        { lightMode: true }
      );
      const changes = st.events.filter((e) => e.type === 'regime_change');
      counts.push(changes.length);
      if (changes.some((e) => e.year > 50)) late++;
      for (const e of changes) expect(e.descriptionPt).toMatch(/legitimidade \d+%|^Formação de Estado/);
    }
    counts.sort((a, b) => a - b);
    expect(counts[2]).toBeGreaterThanOrEqual(2);
    expect(late).toBeGreaterThanOrEqual(2);
  }, 60_000);
});

describe('Pacote D — M-03: formação de Estado a partir da anarquia', () => {
  it('probabilidade anual cresce com autoridade e insegurança', () => {
    expect(computeStateFormationProbability(0, 0.9)).toBeCloseTo(0.01, 6);
    expect(computeStateFormationProbability(0.5, 0.9)).toBeCloseTo(0.06, 6);
    expect(computeStateFormationProbability(0, 0.2)).toBeCloseTo(0.055, 6);
    expect(computeStateFormationProbability(-0.5, 0.9)).toBeCloseTo(0.01, 6);
  });

  it('a anarquia forma Estado em até 100 anos em pelo menos 80% das sementes, com causa na crônica', () => {
    let formed = 0;
    const seeds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    for (const seed of seeds) {
      const st = runSimulation(
        cohortData,
        createScenario({ ...SCENARIO_PRESETS.anarchy!, seed, durationYears: 100 }),
        100,
        { lightMode: true }
      );
      const first = st.events.find((e) => e.type === 'regime_change');
      if (first) {
        formed++;
        expect(first.descriptionPt).toMatch(/^Formação de Estado \(autoridade média/);
      }
    }
    expect(formed / seeds.length).toBeGreaterThanOrEqual(0.8);
  }, 60_000);
});
