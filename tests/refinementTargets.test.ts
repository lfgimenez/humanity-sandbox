// Testes-alvo do refinamento. Copie para tests/ na raiz do repositório.
//
// Cada teste descreve um comportamento que o motor ainda NÃO tem. Por isso usa `it.fails`:
// hoje a suíte passa porque a asserção falha. Quando o pacote indicado corrigir o motor,
// o Vitest acusa "expected to fail, but passed". Nesse momento troque `it.fails` por `it`.
// Não apague o teste nem afrouxe o limite para fazê-lo passar.
import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import { runSimulation } from '../src/engine/simulation';
import { computeScenarioScore } from '../src/engine/scoring';
import { BATTERY_SCENARIOS, CATASTROPHE_PAIR } from '../scripts/battery-scenarios';
import { createScenario, SCENARIO_PRESETS } from '../src/scenarios/presets';
import { CALIBRATION_SEEDS, median } from './helpers/seedMedian';

const SEED = 42;
const LONG = 120_000;

function run(id: string, years: number, seed = SEED) {
  const sc = BATTERY_SCENARIOS.find((s) => s.id === id);
  if (!sc) throw new Error(`cenário desconhecido: ${id}`);
  const st: any = runSimulation(rawData as any, { ...sc, seed, durationYears: years }, years, { lightMode: true });
  const score: any = computeScenarioScore(st.metrics, st.events);
  return { st, metrics: st.metrics as any[], last: st.metrics[st.metrics.length - 1] as any, score: score.overall as number };
}

describe('alvos do refinamento (motor)', () => {
  // Pacote B, item M-11
  it('M-11: o PIB do Ano 0 depende do sistema econômico', () => {
    const a = run('free_market_minarchist', 1).metrics[0].gdpPerCapita;
    const b = run('central_planning_socialism', 1).metrics[0].gdpPerCapita;
    expect(Math.abs(a - b) / a).toBeGreaterThan(0.05);
  });

  // Pacote B, item M-17
  it('M-17: o planejamento central não termina com Gini de renda abaixo de 0,15', () => {
    expect(run('central_planning_socialism', 200).last.incomeGini).toBeGreaterThanOrEqual(0.15);
  }, LONG);

  // Pacote D, item M-02
  it('M-02: a população da anarquia não converge para autoridade máxima', () => {
    expect(run('anarchy', 150).last.meanValues.authority).toBeLessThan(0.8);
  }, LONG);

  // Pacote D, item M-01
  it('M-01: a autocracia troca de regime mais de uma vez em 500 anos', () => {
    const changes = run('autocracy', 500).st.events.filter((e: any) => e.type === 'regime_change');
    expect(changes.length).toBeGreaterThanOrEqual(2);
  }, LONG);

  // Pacote F, item S-03; critério refeito no Pacote K, item 4 (DECISOES.md, D-24). Depois do Ano 45 as histórias
  // com e sem catástrofe divergem por caos, então a comparação semente a semente não mede o efeito da catástrofe.
  // O alvo compara a mediana de 5 sementes e exige a catástrofe com nota menor ou igual em 4 de 5 (80%, como o
  // aceite de M-20 no documento).
  it.fails('S-03: a catástrofe composta não melhora a nota (mediana de 5 sementes e 4 de 5 pares)', () => {
    const without = CALIBRATION_SEEDS.map((seed) => run(CATASTROPHE_PAIR.without, 500, seed).score);
    const withCat = CALIBRATION_SEEDS.map((seed) => run(CATASTROPHE_PAIR.with, 500, seed).score);
    expect(median(withCat)).toBeLessThanOrEqual(median(without));
    const notBetter = withCat.filter((score, i) => score <= without[i]!).length;
    expect(notBetter / CALIBRATION_SEEDS.length).toBeGreaterThanOrEqual(0.8);
  }, 300_000);

  // Pacote K, item 5. Saiu do teste "Pacote #6" de longHorizonCalibration: com uma semente só (42), a
  // cláusula "quem sobrevive tem 30 pessoas ou mais no Ano 500" nunca era conferida. Com população fechada e
  // fecundidade de 1,3 a 1,8, a extinção dessas sociedades é aritmética, não defeito (DECISOES.md, D-27). O alvo
  // passou a valer para a população aberta (F-05), que é o remédio: mesmo limite de 30 pessoas, mediana de 5
  // sementes, extinção conta como 0.
  it('K-5: com população aberta, sociedades ricas e envelhecidas mantêm 30 pessoas ou mais no Ano 500 (mediana de 5 sementes)', () => {
    for (const [id, env] of [['state_capitalism_tech', undefined], ['social_democracy', 'aging_tech']] as const) {
      const pops = CALIBRATION_SEEDS.map((seed) => {
        const st = runSimulation(
          rawData as any,
          createScenario({
            ...SCENARIO_PRESETS[id]!,
            ...(env ? { environmentId: env } : {}),
            seed,
            durationYears: 500,
            regimeLocked: true,
            openPopulation: true,
          }),
          500,
          { lightMode: true }
        );
        return st.metrics[Math.min(500, st.metrics.length - 1)]!.population;
      });
      expect(median(pops), `${id} ${env ?? ''}`).toBeGreaterThanOrEqual(30);
    }
  }, 300_000);

  // Pacote F, item S-04 (social-democracia já supera comunismo utópico em 12/13 sementes após M-13 remover cota 18% grátis; auditoria restante de 0,96 continua em Pacote F — ver ACHADOS.md)
  it('S-04: o comunismo utópico não vence a social-democracia só por parâmetro declarado', () => {
    expect(run('utopian_communism', 500).score).toBeLessThanOrEqual(run('social_democracy', 500).score);
  }, LONG);
});

describe('garantias que não podem quebrar', () => {
  it('a mesma semente repete a mesma história', () => {
    const a = run('baseline', 60);
    const b = run('baseline', 60);
    expect(a.last.population).toBe(b.last.population);
    expect(a.last.gdpPerCapita).toBe(b.last.gdpPerCapita);
    expect(a.score).toBe(b.score);
  }, LONG);

  it('sementes diferentes contam histórias diferentes', () => {
    expect(run('baseline', 60, 1).last.gdpPerCapita).not.toBe(run('baseline', 60, 2).last.gdpPerCapita);
  }, LONG);
});
