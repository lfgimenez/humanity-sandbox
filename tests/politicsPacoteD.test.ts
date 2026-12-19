import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import { runCultureAndBeliefsStep } from '../src/engine/culture';
import { GOVERNMENT_PRESETS, RELIGIOUS_POLICY_PRESETS } from '../src/engine/institutions';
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
      createScenario({ ...SCENARIO_PRESETS.totalitarian_dictatorship!, seed: 42, durationYears: 80 }),
      80
    );
    const adults = sim.persons.filter((p) => p.alive && sim.year - p.birthYear >= 18);
    const dissidents = adults.filter((p) => p.values.authority < -0.1);
    expect(dissidents.length / Math.max(1, adults.length)).toBeGreaterThanOrEqual(0.1);
  }, 30_000);
});
