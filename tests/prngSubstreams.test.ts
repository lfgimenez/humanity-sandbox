// M-22 (Pacote D): substreams do PRNG por mÃ³dulo.
// Mudar um sorteio de um mÃ³dulo nÃ£o pode embaralhar os outros, o sorteio cosmÃ©tico do mapa nÃ£o
// pode deslocar nascimentos e mortes, e o Fork sem intervenÃ§Ã£o precisa reproduzir a linha original.
import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import { assignHouseholdTile } from '../src/engine/cityLayout';
import { SeededPRNG } from '../src/engine/prng';
import { createSimulation, forkSimulationAtYear, runSimulation, stepYear } from '../src/engine/simulation';
import { SCENARIO_PRESETS, createScenario } from '../src/scenarios/presets';
import type { Person } from '../src/engine/types';

const data = rawData as any;
const draw = (r: SeededPRNG, n = 12) => Array.from({ length: n }, () => r.next());

function scenario(id: string, seed: number, years: number, probs?: Record<string, number>) {
  const base = SCENARIO_PRESETS[id]!;
  return createScenario({
    ...base,
    seed,
    durationYears: years,
    ...(probs ? { eventProbabilities: { ...base.eventProbabilities, ...probs } as any } : {}),
  });
}

describe('M-22: substreams do PRNG', () => {
  it('fork Ã© determinÃ­stico e nÃ£o avanÃ§a o fluxo pai', () => {
    const root = new SeededPRNG(42);
    for (let i = 0; i < 5; i++) root.next();
    const before = root.getState();
    const a = draw(root.fork('demografia', 7));
    const b = draw(root.fork('demografia', 7));
    expect(a).toEqual(b);
    expect(root.getState()).toBe(before);
  });

  it('rÃ³tulo, ano e semente raiz geram fluxos distintos; semente 0 nÃ£o equivale Ã  1', () => {
    const root = new SeededPRNG(42);
    const demo = draw(root.fork('demografia', 3));
    expect(draw(root.fork('economia', 3))).not.toEqual(demo);
    expect(draw(root.fork('demografia', 4))).not.toEqual(demo);
    expect(draw(new SeededPRNG(0))).not.toEqual(draw(new SeededPRNG(1)));
    expect(draw(new SeededPRNG(0).fork('politica', 1))).not.toEqual(draw(new SeededPRNG(1).fork('politica', 1)));
  });

  it('consumir sorteios extras em um mÃ³dulo nÃ£o altera a sequÃªncia dos outros', () => {
    const rootA = new SeededPRNG(99);
    const rootB = new SeededPRNG(99);
    const demoA = rootA.fork('demografia', 10);
    const demoB = rootB.fork('demografia', 10);
    for (let i = 0; i < 37; i++) demoB.next(); // um mÃ³dulo "muda" de sorteios
    for (const label of ['economia', 'politica', 'eventos', 'cultura', 'migracao']) {
      expect(draw(rootA.fork(label, 10))).toEqual(draw(rootB.fork(label, 10)));
    }
    expect(draw(demoA)).not.toEqual(draw(demoB));
  });

  it('o sorteio cosmÃ©tico de posiÃ§Ã£o no mapa nÃ£o consome o fluxo de quem o chamou', () => {
    const prng = new SeededPRNG(5);
    prng.next();
    const before = prng.getState();
    const t1 = assignHouseholdTile('agricultural', 3, prng);
    const t2 = assignHouseholdTile('agricultural', 3, prng);
    expect(prng.getState()).toBe(before);
    expect(t1).toEqual(t2);
  });

  it('o ruÃ­do de roleTier dos recÃ©m-nascidos depende da semente, nÃ£o sÃ³ do id', () => {
    const fracs = (seed: number) => {
      const st = createSimulation(data, scenario('baseline', seed, 20));
      const out = new Map<number, number>();
      for (let y = 1; y <= 20; y++) {
        stepYear(st);
        const byId = new Map(st.persons.map((p: Person) => [p.id, p]));
        for (const p of st.persons) {
          if (p.birthYear !== y || p.parentIds.length === 0) continue;
          const parents = p.parentIds.map((id) => byId.get(id)).filter(Boolean) as Person[];
          if (!parents.length) continue;
          const pm = parents.reduce((s, q) => s + q.roleTier, 0) / parents.length;
          const f = Math.log(p.roleTier / (0.45 * pm + 0.55)) / 1.25 + 0.5;
          out.set(p.id, f);
        }
      }
      return out;
    };
    const a = fracs(11);
    const b = fracs(12);
    const common = [...a.keys()].filter((id) => b.has(id));
    expect(common.length).toBeGreaterThanOrEqual(3);
    // Antes: o ruído era hash do id, então ~100% das frações coincidiam entre sementes.
    const identical = common.filter((id) => Math.abs(a.get(id)! - b.get(id)!) < 0.01).length;
    expect(identical / common.length).toBeLessThan(0.3);
  }, 60_000);

  it('mesma semente, regimes diferentes: mesmas pandemias, crises e desastres nos mesmos anos', () => {
    const probs = { pandemic: 0.12, economic_crisis: 0.12, natural_disaster: 0.12 };
    const yearsOf = (id: string) => {
      const st = runSimulation(data, scenario(id, 7, 120, probs), 120, { lightMode: false });
      expect(st.civilizationEnded).toBe(false);
      return st.events
        .filter((e) => e.type === 'global_event' && ['pandemic', 'economic_crisis', 'natural_disaster'].includes(String(e.metadata?.eventType)))
        .map((e) => `${e.year}:${e.metadata?.eventType}:${e.metadata?.duration ?? ''}:${e.metadata?.productionDrop ?? ''}`);
    };
    const a = yearsOf('baseline');
    const b = yearsOf('social_democracy');
    expect(a.length).toBeGreaterThan(8);
    expect(a).toEqual(b);
  }, 120_000);

  it('Fork com a mesma semente e sem intervenÃ§Ã£o reproduz a linha original', () => {
    const original = runSimulation(data, scenario('baseline', 21, 70), 70, { lightMode: false });
    const forked = forkSimulationAtYear(data, runSimulation(data, scenario('baseline', 21, 40), 40, { lightMode: false }), 40, {});
    for (let y = forked.year + 1; y <= 70; y++) stepYear(forked);
    for (const y of [41, 55, 70]) {
      const o = original.metrics[y]!;
      const f = forked.metrics[y]!;
      expect(f.population).toBe(o.population);
      expect(f.gdpPerCapita).toBe(o.gdpPerCapita);
      expect(f.incomeGini).toBe(o.incomeGini);
      expect(f.legitimacy).toBe(o.legitimacy);
    }
    expect(forked.activeGovernment.id).toBe(original.activeGovernment.id);
  }, 120_000);

  it('lightMode continua bit a bit idÃªntico ao modo completo', () => {
    for (const id of ['baseline', 'autocracy']) {
      const full = runSimulation(data, scenario(id, 5, 60), 60, { lightMode: false });
      const light = runSimulation(data, scenario(id, 5, 60), 60, { lightMode: true });
      expect(light.prngState).toBe(full.prngState);
      expect(light.metrics.length).toBe(full.metrics.length);
      for (let y = 0; y < full.metrics.length; y++) {
        expect(light.metrics[y]!.population).toBe(full.metrics[y]!.population);
        expect(light.metrics[y]!.gdpPerCapita).toBe(full.metrics[y]!.gdpPerCapita);
        expect(light.metrics[y]!.incomeGini).toBe(full.metrics[y]!.incomeGini);
        expect(light.metrics[y]!.legitimacy).toBe(full.metrics[y]!.legitimacy);
        expect(light.metrics[y]!.governmentId).toBe(full.metrics[y]!.governmentId);
      }
    }
  }, 120_000);
});
