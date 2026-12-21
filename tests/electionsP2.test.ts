// P2-18: eleições multipartidárias em democracia liberal raramente dão mais de 60% ao vencedor.
import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import {
  GOVERNMENT_PRESETS,
  cloneEconomy,
  cloneGovernment,
  cloneReligiousPolicy,
  identifyOpinionLeaders,
  runPeriodicElection,
} from '../src/engine/institutions';
import { SeededPRNG } from '../src/engine/prng';
import { createSimulation, runSimulation, stepYear } from '../src/engine/simulation';
import { SCENARIO_PRESETS } from '../src/scenarios/presets';

const data = rawData as RawHumanityData;

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const n = s.length;
  return n % 2 ? s[(n - 1) / 2]! : (s[n / 2 - 1]! + s[n / 2]!) / 2;
}

describe('P2-18: dispersão do voto nas eleições', () => {
  it('no baseline, a fatia mediana do vencedor fica entre 40% e 62% e menos de 10% passam de 75%', () => {
    const shares: number[] = [];
    for (const seed of [1, 2, 3, 7, 42]) {
      const st = runSimulation(data, { ...structuredClone(SCENARIO_PRESETS.baseline!), seed }, 100, {
        lightMode: true,
      });
      for (const e of st.events) {
        if (e.type === 'election') shares.push(Number(e.metadata?.voteShare));
      }
    }
    expect(shares.length).toBeGreaterThanOrEqual(50);
    const med = median(shares);
    expect(med).toBeGreaterThanOrEqual(40);
    expect(med).toBeLessThanOrEqual(62);
    const landslides = shares.filter((s) => s > 75).length / shares.length;
    expect(landslides).toBeLessThan(0.1);
  }, 120_000);

  it('repressão e pouca liberdade civil dão vantagem ao governo e elevam a fatia do incumbente', () => {
    const sim = createSimulation(data, structuredClone(SCENARIO_PRESETS.baseline!));
    for (let i = 0; i < 12; i++) stepYear(sim);
    const year = sim.year + 1;
    const living = sim.persons.filter((p) => p.alive);
    const leaders = identifyOpinionLeaders(year, living);
    const ruler = sim.activeRuler;
    expect(ruler).not.toBeNull();

    const incumbentShare = (repression: number, civilLiberty: number): number => {
      const shares: number[] = [];
      for (let s = 0; s < 12; s++) {
        const gov = cloneGovernment(GOVERNMENT_PRESETS.liberal_democracy);
        gov.repression = repression;
        gov.civilLiberty = civilLiberty;
        const r = runPeriodicElection(
          year,
          living,
          leaders,
          gov,
          cloneEconomy(sim.activeEconomy),
          cloneReligiousPolicy(sim.activeReligionPolicy),
          0,
          0.35,
          ruler,
          new SeededPRNG(1000 + s),
          { baseline: cloneGovernment(GOVERNMENT_PRESETS.liberal_democracy), retrospective: 0 }
        );
        expect(r.happened).toBe(true);
        const won = r.event!.personId === ruler!.personId;
        const share = Number(r.event!.metadata?.voteShare);
        // Fatia do incumbente: a do vencedor, se ele venceu; se perdeu, no máximo 100 - vencedor.
        shares.push(won ? share : 100 - share);
      }
      return median(shares);
    };

    const free = incumbentShare(0.1, 0.9);
    const controlled = incumbentShare(0.85, 0.1);
    expect(controlled).toBeGreaterThan(free + 15);
    expect(controlled).toBeGreaterThanOrEqual(70);
  }, 120_000);
});
