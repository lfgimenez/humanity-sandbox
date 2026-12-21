// Roda a bateria de validação sem a interface e grava um CSV com uma linha por cenário e semente.
//
// Uso (na raiz do repositório):
//   npx vite-node scripts/run-battery.ts -- --seeds 42 --years 500
//   npx vite-node scripts/run-battery.ts -- --seeds 1-20 --years 500 --out battery/bateria.csv
//   npx vite-node scripts/run-battery.ts -- --seeds 42 --only baseline,anarchy
//   npx vite-node scripts/run-battery.ts -- --seeds 1-20 --open --out battery/aberta.csv   (F-05: população aberta)
//
// Depois: npx vite-node scripts/check-acceptance.ts -- battery/bateria.csv
import fs from 'node:fs';
import path from 'node:path';
import rawData from '../humanidade_100.json';
import { runSimulation } from '../src/engine/simulation';
import { computeScenarioScore } from '../src/engine/scoring';
import { BATTERY_SCENARIOS } from './battery-scenarios';

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}
function parseSeeds(spec: string): number[] {
  const out: number[] = [];
  for (const part of spec.split(',')) {
    const m = /^(\d+)-(\d+)$/.exec(part.trim());
    if (m) for (let s = Number(m[1]); s <= Number(m[2]); s++) out.push(s);
    else if (part.trim()) out.push(Number(part));
  }
  return out;
}
const openPopulation = process.argv.includes('--open');
const r = (v: unknown, d = 2): string => (typeof v === 'number' && Number.isFinite(v) ? v.toFixed(d) : '');

const seeds = parseSeeds(arg('seeds', '42'));
const years = Number(arg('years', '500'));
const outFile = arg('out', 'battery/bateria.csv');
const only = arg('only', '').split(',').filter(Boolean);
const scenarios = only.length ? BATTERY_SCENARIOS.filter((s) => only.includes(s.id)) : BATTERY_SCENARIOS;

const COLUMNS = [
  'id', 'seed', 'years', 'ended', 'lastYear', 'score', 'scoreFinal', 'scoreTrajectory', 'regimePenalty',
  'pop0', 'popEnd', 'popMin', 'gdppc0', 'gdppcEnd', 'gini0', 'giniEnd', 'giniMin', 'e0_0', 'e0End', 'e0MaxJump',
  'tfr0', 'tfrEnd', 'legEnd', 'envEnd', 'envMin', 'priceMin', 'priceMax', 'authorityEnd', 'nationalismAbsMax',
  'regimeChanges', 'firstRegimeChange', 'lastRegimeChange', 'govStart', 'govEnd', 'ms',
];
const rows: string[] = [COLUMNS.join(',')];

for (const sc of scenarios) {
  for (const seed of seeds) {
    const t0 = Date.now();
    const st: any = runSimulation(
      rawData as any,
      { ...sc, seed, durationYears: years, ...(openPopulation ? { openPopulation: true } : {}) },
      years,
      { lightMode: true }
    );
    const score: any = computeScenarioScore(st.metrics, st.events);
    const m: any[] = st.metrics;
    const first = m[0];
    const last = m[m.length - 1];
    const regime = st.events.filter((e: any) => e.type === 'regime_change');
    let e0MaxJump = 0;
    for (let i = 1; i < m.length; i++) {
      if (m[i].population === 0 || m[i - 1].population === 0) continue;
      e0MaxJump = Math.max(e0MaxJump, Math.abs(m[i].lifeExpectancy - m[i - 1].lifeExpectancy));
    }
    const min = (k: string) => Math.min(...m.map((x) => x[k]));
    const max = (k: string) => Math.max(...m.map((x) => x[k]));
    const row: Record<string, string | number> = {
      id: sc.id, seed, years, ended: st.civilizationEnded ? 1 : 0, lastYear: st.year,
      score: r(score.overall), scoreFinal: r(score.finalSnapshotScore), scoreTrajectory: r(score.trajectoryAverageScore), regimePenalty: r(score.regimePenalty),
      pop0: first.population, popEnd: last.population, popMin: min('population'),
      gdppc0: r(first.gdpPerCapita, 0), gdppcEnd: r(last.gdpPerCapita, 0),
      gini0: r(first.incomeGini, 3), giniEnd: r(last.incomeGini, 3), giniMin: r(min('incomeGini'), 3),
      e0_0: r(first.lifeExpectancy, 1), e0End: r(last.lifeExpectancy, 1), e0MaxJump: r(e0MaxJump, 1),
      tfr0: r(first.totalFertilityRate), tfrEnd: r(last.totalFertilityRate),
      legEnd: r(last.legitimacy, 3), envEnd: r(last.environmentHealth, 1), envMin: r(min('environmentHealth'), 1),
      priceMin: r(min('priceIndex')), priceMax: r(max('priceIndex')),
      authorityEnd: r(last.meanValues?.authority, 3),
      nationalismAbsMax: r(Math.max(...m.map((x) => Math.abs(x.meanValues?.nationalism ?? 0))), 3),
      regimeChanges: regime.length,
      firstRegimeChange: regime.length ? regime[0].year : '', lastRegimeChange: regime.length ? regime[regime.length - 1].year : '',
      govStart: first.governmentId, govEnd: last.governmentId, ms: Date.now() - t0,
    };
    rows.push(COLUMNS.map((c) => row[c]).join(','));
    console.error(`${sc.id} semente ${seed}: nota ${row.score}, pop ${row.popEnd}, ${row.ms} ms`);
  }
}
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, rows.join('\n') + '\n');
console.error(`\n${rows.length - 1} execuções gravadas em ${outFile}`);
