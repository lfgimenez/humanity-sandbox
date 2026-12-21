import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import { runMonteCarloPool } from '../src/engine/workerClient';
import { runMonteCarloSeed } from '../src/engine/simulation';
import type { ScorePillarKey } from '../src/engine/types';
import { SCENARIO_PRESETS } from '../src/scenarios/presets';
import {
  buildMonteCarloReport,
  formatMonteCarloReportAsMarkdown,
  monteCarloReportCsv,
} from '../src/ui/narrative/advancedReports';
import {
  buildMonteCarloInsights,
  digestSeedRun,
  normalizeRuptureCause,
  type SeedDigest,
} from '../src/ui/narrative/monteCarloInsights';
import { runMonteCarloDetailed } from '../src/ui/utils/monteCarloRunsPool';
import { makeMockWorker } from './helpers/mockWorker';

const P: Record<ScorePillarKey, number> = {
  wellbeing: 5,
  prosperity: 5,
  equity: 5,
  institutions: 5,
  environment: 5,
  demography: 5,
};

function digest(seed: number, overall: number, extra: Partial<SeedDigest> = {}): SeedDigest {
  return {
    seed,
    overall,
    pillars: { ...P, wellbeing: overall },
    extinct: false,
    extinctionYear: null,
    extinctionCause: null,
    ruptures: [],
    globalEvents: [],
    finalRegimeNamePt: 'Democracia Liberal',
    ...extra,
  };
}

describe('R12: Monte Carlo explicativo', () => {
  it('mede quanto um evento cedo tira da nota e onde caem as sementes que o tiveram', () => {
    const ds: SeedDigest[] = [];
    for (let i = 1; i <= 12; i++) {
      const early = i > 8; // as 4 piores têm pandemia cedo
      ds.push(
        digest(i, early ? 5 : 7 + i * 0.01, {
          globalEvents: [{ year: early ? 12 : 80, eventType: 'pandemic' }],
        })
      );
    }
    const ins = buildMonteCarloInsights(ds, 100);
    expect(ins.earlyCutoff).toBe(30);
    expect(ins.tercileSize).toBe(4);
    const f = ins.factors.find((x) => x.label === 'pandemia antes do Ano 30')!;
    expect(f).toBeDefined();
    expect(f.effect).toBeLessThan(-1.5);
    expect(f.inBottom).toBe(4);
    expect(f.inTop).toBe(0);
    expect(f.text).toMatch(/^Pandemia antes do Ano 30 tira 2,\d da nota \(4 de 12 sementes; 4 no terço de baixo, nenhuma no de cima\)\.$/);
    // "pandemia" a qualquer momento vale para todas as sementes: não dá para comparar.
    expect(ins.factors.some((x) => x.label === 'pandemia')).toBe(false);
  });

  it('conta causas de ruptura sem os números e causas de extinção', () => {
    const ds = [
      digest(1, 3, {
        ruptures: [{ year: 20, causes: ['legitimidade 22%', 'fome em 40% da população'], violent: true }],
        extinct: true,
        extinctionYear: 90,
        extinctionCause: 'colapso demográfico',
        finalRegimeNamePt: 'Anarquia',
      }),
      digest(2, 4, { ruptures: [{ year: 40, causes: ['legitimidade 30%', 'crise econômica'], violent: false }] }),
      digest(3, 6),
    ];
    const ins = buildMonteCarloInsights(ds, 100);
    expect(ins.ruptureSeeds).toBe(2);
    expect(ins.violentRuptures).toBe(1);
    expect(ins.ruptureCauses[0]).toEqual({ cause: 'legitimidade baixa', count: 2 });
    expect(ins.ruptureCauses.map((c) => c.cause)).toContain('fome');
    expect(ins.extinctSeeds).toBe(1);
    expect(ins.extinctionText).toContain('colapso demográfico');
    expect(ins.regimes.map((r) => r.namePt)).toEqual(['Democracia Liberal', 'Anarquia']);
    expect(ins.tercileSize).toBe(0);
  });

  it('normaliza causas de ruptura', () => {
    expect(normalizeRuptureCause('desigualdade alta (Gini 0.52)')).toBe('desigualdade alta');
    expect(normalizeRuptureCause('sucessão contestada')).toBe('sucessão contestada');
  });

  it('o resumo da semente usa a mesma nota do agregado e o pool guarda as sementes', async () => {
    const scenario = { ...SCENARIO_PRESETS.baseline!, durationYears: 15 };
    const run = runMonteCarloSeed(rawData as RawHumanityData, scenario, 3, 0, 15);
    const d = digestSeedRun(run);
    expect(d.seed).toBe(3);
    expect(Object.keys(d.pillars)).toHaveLength(6);

    const seeds = [1, 2, 3, 4, 5, 6];
    const detailed = await runMonteCarloDetailed(scenario, seeds, 15, { workerFactory: makeMockWorker });
    const plain = await runMonteCarloPool(scenario, seeds.length, 15, { seeds, workerFactory: makeMockWorker });
    expect(detailed.result.summary.overallScore).toEqual(plain.summary.overallScore);
    expect(detailed.digests.map((x) => x.seed)).toEqual(seeds);
    expect(detailed.digests[2]!.overall).toBeCloseTo(d.overall, 6);

    const report = buildMonteCarloReport(
      detailed.result,
      scenario,
      buildMonteCarloInsights(detailed.digests, 15)
    );
    expect(report.summary).toHaveLength(5);
    const md = formatMonteCarloReportAsMarkdown(report, 'Síntese.');
    expect(md).toContain('## Resumo');
    expect(md).toContain('## O que separa as boas das más sementes');
    expect(md).toContain('## Rupturas e extinção');
    expect(md).toContain('## Regime final e pilares');
    expect(monteCarloReportCsv(report)).toContain('Regime final e pilares');
    // Dinheiro no formato curto da interface.
    expect(report.distributionRows.find((r) => r.label === 'PIB per capita')!.p50).toMatch(/^US\$ [\d,]+ (mil|mi)$|^US\$ \d+$/);
  });
});
