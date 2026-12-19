import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import { computeScenarioScore, computeSnapshotScore } from '../src/engine/scoring';
import { runSimulation } from '../src/engine/simulation';
import { createScenario, SCENARIO_PRESETS } from '../src/scenarios/presets';
import type { YearMetrics } from '../src/engine/types';

const cohortData = rawData as RawHumanityData;

function baselineRun(years = 40, seed = 42) {
  return runSimulation(cohortData, createScenario({ ...SCENARIO_PRESETS.baseline!, seed, durationYears: years }), years, {
    lightMode: true,
  });
}

function withFreedom(m: YearMetrics, freedomContrib: number): YearMetrics {
  return {
    ...m,
    causalBreakdown: {
      ...m.causalBreakdown,
      legitimacy: { ...m.causalBreakdown.legitimacy, freedomContrib },
    },
  };
}

describe('Pacote F — S-01: uma variável, um pilar', () => {
  it('a liberdade percebida muda só o pilar de instituições', () => {
    const last = baselineRun().metrics.at(-1)!;
    const free = computeSnapshotScore(withFreedom(last, 0.2));
    const unfree = computeSnapshotScore(withFreedom(last, 0));
    for (const p of free.pillars) {
      const q = unfree.pillars.find((x) => x.key === p.key)!;
      if (p.key === 'institutions') expect(q.score).toBeLessThan(p.score);
      else expect(q.score).toBe(p.score);
    }
  });

  it('fome, expectativa de vida e desemprego mexem em um pilar cada', () => {
    const last = baselineRun().metrics.at(-1)!;
    const base = computeSnapshotScore(last);
    const variants: Array<[Partial<YearMetrics>, string]> = [
      [{ avgHunger: 0.3 }, 'wellbeing'],
      [{ lifeExpectancy: 50 }, 'demography'],
      [{ unemploymentRate: 0.3 }, 'prosperity'],
    ];
    for (const [patch, pillar] of variants) {
      const changed = computeSnapshotScore({ ...last, ...patch }).pillars.filter(
        (p) => p.score !== base.pillars.find((b) => b.key === p.key)!.score
      );
      expect(changed.map((p) => p.key)).toEqual([pillar]);
    }
  });

  it('sem liberdade não há teto geral, salvo com a penalidade normativa ligada', () => {
    const st = baselineRun();
    const metrics = st.metrics.map((m) => withFreedom(m, 0));
    const plain = computeScenarioScore(metrics, st.events);
    const normative = computeScenarioScore(metrics, st.events, { normativeFreedomPenalty: true });
    expect(normative.overall).toBeLessThanOrEqual(6.2);
    expect(plain.overall).toBeGreaterThanOrEqual(normative.overall);
  });
});

describe('Pacote F — S-02: estado final como média de 20 anos', () => {
  it('uma seca no último ano quase não move a nota do cenário', () => {
    const st = baselineRun(80);
    const base = computeScenarioScore(st.metrics, st.events).overall;
    const shocked = st.metrics.map((m, i) =>
      i === st.metrics.length - 1 ? { ...m, avgHunger: 0.35, avgHappiness: m.avgHappiness * 0.7, gdpPerCapita: m.gdpPerCapita * 0.6 } : m
    );
    const after = computeScenarioScore(shocked, st.events).overall;
    expect(Math.abs(base - after)).toBeLessThan(0.15);
  });
});

describe('Pacote F — S-03: catástrofe não melhora a nota', () => {
  it('o nível da população não muda o pilar demográfico (só taxas e estrutura)', () => {
    const last = baselineRun().metrics.at(-1)!;
    const scale = (k: number): YearMetrics => ({
      ...last,
      population: last.population * k,
      births: last.births * k,
      deaths: last.deaths * k,
      immigrants: (last.immigrants ?? 0) * k,
      infantDeaths: last.infantDeaths * k,
    });
    const demo = (m: YearMetrics) => computeSnapshotScore(m).pillars.find((p) => p.key === 'demography')!.score;
    expect(demo(scale(0.6))).toBe(demo(scale(1)));
    expect(demo(scale(3))).toBe(demo(scale(1)));
  });

  it('mortes prematuras acumuladas baixam o pilar de bem-estar do cenário', () => {
    const st = baselineRun(60);
    const base = computeScenarioScore(st.metrics, st.events);
    const struck = st.metrics.map((m, i) =>
      i >= 20 && i < 25 ? { ...m, prematureDeaths: (m.prematureDeaths ?? 0) + Math.round(m.population * 0.12) } : m
    );
    const hit = computeScenarioScore(struck, st.events);
    const wb = (r: typeof base) => r.pillars.find((p) => p.key === 'wellbeing')!.score;
    expect(wb(hit)).toBeLessThan(wb(base));
    expect(hit.overall).toBeLessThan(base.overall);
  });
});

describe('Pacote F — S-04: sem bônus por nome', () => {
  it('miséria universal não conta como equidade', () => {
    const last = baselineRun().metrics.at(-1)!;
    const equity = (m: YearMetrics) => computeSnapshotScore(m).pillars.find((p) => p.key === 'equity')!.score;
    const misery: YearMetrics = { ...last, incomeGini: 0, wealthGini: 0, medianAdultIncome: 0 };
    expect(equity(misery)).toBe(0);
    const half: YearMetrics = { ...last, medianAdultIncome: (last.subsistenceCostAdult ?? 900) * 0.5 };
    expect(equity(half)).toBeLessThan(equity({ ...last, medianAdultIncome: (last.subsistenceCostAdult ?? 900) * 2 }));
  });

  it('as métricas trazem a renda mediana adulta e o custo de subsistência', () => {
    const last = baselineRun(10).metrics.at(-1)!;
    expect(last.medianAdultIncome).toBeGreaterThan(0);
    expect(last.subsistenceCostAdult).toBeGreaterThan(0);
  });
});

describe('Pacote F — S-05: prosperidade que não satura', () => {
  it('com o Ano 0 como referência, o PIB per capita pontua o crescimento, não o nível', () => {
    const st = baselineRun(60);
    const ref = st.metrics[0]!;
    const last = st.metrics.at(-1)!;
    const pros = (m: YearMetrics) =>
      computeSnapshotScore(m, undefined, { reference: ref }).pillars.find((p) => p.key === 'prosperity')!.score;
    // Um país rico que parou de crescer não ganha nota cheia; um que cresce mais pontua mais.
    const atYear = (year: number, gdpPerCapita: number): YearMetrics => ({ ...last, year, gdpPerCapita, priceIndex: 1 });
    const richStagnant = atYear(500, ref.gdpPerCapita / Math.max(0.5, ref.priceIndex) * 40);
    const richGrowing = atYear(500, ref.gdpPerCapita / Math.max(0.5, ref.priceIndex) * 400);
    const levelOnly = (m: YearMetrics) => computeSnapshotScore(m).pillars.find((p) => p.key === 'prosperity')!.score;
    expect(levelOnly(richStagnant)).toBe(levelOnly(richGrowing));
    expect(pros(richGrowing)).toBeGreaterThan(pros(richStagnant));
  });

  it('a nota do cenário usa o Ano 0 da própria série como referência', () => {
    const st = baselineRun(60);
    const own = computeScenarioScore(st.metrics, st.events);
    const explicit = computeScenarioScore(st.metrics, st.events, { reference: st.metrics[0]! });
    expect(own.overall).toBe(explicit.overall);
  });
});

describe('Pacote F — S-06: penalidade de regime por século', () => {
  it('três trocas em 100 anos custam mais que três trocas em 500', () => {
    const st = baselineRun(500);
    const ev = (years: number[]) =>
      years.map((year) => ({ year, type: 'regime_change' as const, descriptionPt: 'teste' }));
    const short = computeScenarioScore(st.metrics.slice(0, 101), ev([20, 50, 80]));
    const long = computeScenarioScore(st.metrics, ev([100, 250, 400]));
    expect(short.regimePenalty).toBeCloseTo(0.75, 2);
    expect(long.regimePenalty).toBeCloseTo(0.15, 2);
  }, 120_000);
});

describe('Pacote F — S-08: dois nomes para a nota', () => {
  it('o motor expõe "Nota do ano" e "Nota do cenário" e não usa "Score" nos textos', async () => {
    const scoring = await import('../src/engine/scoring');
    const { MODEL_ASSUMPTIONS } = await import('../src/engine/assumptions');
    expect(scoring.SCORE_NAMES_PT).toEqual({ year: 'Nota do ano', scenario: 'Nota do cenário' });
    const texts = [
      ...MODEL_ASSUMPTIONS.flatMap((a) => [a.topicPt, a.assumptionPt]),
      ...Object.values(scoring.SCORE_PILLAR_META).flatMap((p) => [p.labelPt, p.descriptionPt]),
    ];
    expect(texts.filter((t) => /\bScore\b/.test(t))).toEqual([]);
  });
});

describe('Pacote F — S-09: pesos ajustáveis', () => {
  it('os quatro perfis somam 1 e o Equilibrado reproduz a nota padrão', async () => {
    const { SCORE_WEIGHT_PROFILES } = await import('../src/engine/scoring');
    const ids = Object.keys(SCORE_WEIGHT_PROFILES).sort();
    expect(ids).toEqual(['balanced', 'freedom', 'sustainability', 'wellbeing']);
    for (const p of Object.values(SCORE_WEIGHT_PROFILES)) {
      expect(Object.values(p.weights).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
    }
    const st = baselineRun(60);
    const def = computeScenarioScore(st.metrics, st.events);
    const bal = computeScenarioScore(st.metrics, st.events, { weights: SCORE_WEIGHT_PROFILES.balanced.weights });
    expect(bal.overall).toBe(def.overall);
  });

  it('o peso muda a nota na direção do pilar favorecido, e o modo livre normaliza', async () => {
    const { SCORE_WEIGHT_PROFILES } = await import('../src/engine/scoring');
    const st = baselineRun(60);
    const base = computeScenarioScore(st.metrics, st.events);
    const best = [...base.pillars].sort((a, b) => b.score - a.score)[0]!;
    const worst = [...base.pillars].sort((a, b) => a.score - b.score)[0]!;
    const tilt = (key: string, w: number) => {
      const weights = { ...SCORE_WEIGHT_PROFILES.balanced.weights, [key]: w };
      return computeScenarioScore(st.metrics, st.events, { weights }).overall;
    };
    expect(tilt(best.key, 2)).toBeGreaterThan(base.overall);
    expect(tilt(worst.key, 2)).toBeLessThan(base.overall);
    const doubled = Object.fromEntries(
      Object.entries(SCORE_WEIGHT_PROFILES.balanced.weights).map(([k, v]) => [k, v * 2])
    ) as typeof SCORE_WEIGHT_PROFILES.balanced.weights;
    expect(computeScenarioScore(st.metrics, st.events, { weights: doubled }).overall).toBe(base.overall);
  });
});

describe('Pacote F — S-07: nota com incerteza', () => {
  const scenario = createScenario({ ...SCENARIO_PRESETS.baseline!, durationYears: 30 });

  it('scoreAcrossSeeds devolve mediana, p10 e p90 e repete com as mesmas sementes', async () => {
    const { scoreAcrossSeeds } = await import('../src/engine/seedScores');
    const a = scoreAcrossSeeds(scenario, [1, 2, 3, 4, 5], 30);
    const b = scoreAcrossSeeds(scenario, [1, 2, 3, 4, 5], 30);
    expect(a).toEqual(b);
    expect(a.n).toBe(5);
    expect(a.p10).toBeLessThanOrEqual(a.median);
    expect(a.median).toBeLessThanOrEqual(a.p90);
    const single = computeScenarioScore(
      runSimulation(cohortData, { ...scenario, seed: 3, durationYears: 30 }, 30, { lightMode: true }).metrics,
      runSimulation(cohortData, { ...scenario, seed: 3, durationYears: 30 }, 30, { lightMode: true }).events
    ).overall;
    expect(a.scores.find((s) => s.seed === 3)!.overall).toBe(single);
  }, 120_000);

  it('pode ser cancelada entre sementes', async () => {
    const { scoreAcrossSeeds } = await import('../src/engine/seedScores');
    let calls = 0;
    expect(() => scoreAcrossSeeds(scenario, [1, 2, 3], 30, { shouldCancel: () => ++calls > 1 })).toThrow(/cancelado/);
  }, 120_000);

  it('roda no pool de workers com o mesmo resultado e cancela terminando os workers', async () => {
    const { scoreAcrossSeeds } = await import('../src/engine/seedScores');
    const { runScoreAcrossSeedsPool } = await import('../src/engine/workerClient');
    const { createWorkerHandler } = await import('../src/engine/simulation.worker');
    const made: Array<{ terminated: boolean }> = [];
    const factory = () => {
      const handler = createWorkerHandler(cohortData);
      const rec = { terminated: false };
      made.push(rec);
      const mock = {
        onmessage: null as ((ev: MessageEvent) => void) | null,
        onerror: null,
        postMessage(req: any) {
          setTimeout(() => {
            if (rec.terminated) return;
            mock.onmessage?.({ data: handler(req) } as MessageEvent);
          }, 0);
        },
        terminate() {
          rec.terminated = true;
        },
      };
      return mock as unknown as Worker;
    };
    const pooled = await runScoreAcrossSeedsPool(scenario, [1, 2, 3, 4], 30, { workerFactory: factory });
    expect(pooled).toEqual(scoreAcrossSeeds(scenario, [1, 2, 3, 4], 30));
    expect(made.every((w) => w.terminated)).toBe(true);

    const ctrl = new AbortController();
    made.length = 0;
    const pending = runScoreAcrossSeedsPool(scenario, [1, 2, 3, 4, 5, 6], 30, { workerFactory: factory, signal: ctrl.signal });
    ctrl.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    expect(made.every((w) => w.terminated)).toBe(true);
  }, 120_000);

  it('empate técnico quando a diferença das medianas é menor que o desvio entre sementes', async () => {
    const { isTechnicalTie, summarizeSeedScores } = await import('../src/engine/seedScores');
    const mk = (xs: number[]) => summarizeSeedScores(xs.map((overall, i) => ({ seed: i, overall, extinct: false })));
    expect(isTechnicalTie(mk([5, 6, 7, 5.5, 6.5]), mk([5.4, 6.4, 7.4, 5.9, 6.9]))).toBe(true);
    expect(isTechnicalTie(mk([5, 5.1, 4.9, 5.05, 4.95]), mk([7, 7.1, 6.9, 7.05, 6.95]))).toBe(false);
  });
});
