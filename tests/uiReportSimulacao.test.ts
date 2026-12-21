// Relatório da simulação: blocos novos (seção 4 de VALIDACAO-CHROME.md) e limpezas do P2-12.
import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import { runSimulation } from '../src/engine/simulation';
import type { SimulationEvent, YearMetrics } from '../src/engine/types';
import { SCENARIO_PRESETS, createScenario } from '../src/scenarios/presets';
import {
  buildScenarioFullReport,
  distinctTopLineages,
  formatReportAsMarkdown,
  governingPlatform,
} from '../src/ui/narrative/reportBuilder';
import { summarizeSeedScores } from '../src/engine/seedScores';
import { toPersonStaticMeta } from '../src/engine/metrics';
import { reportSummaryLines, reportYearlyCsv, reproducibleLink } from '../src/ui/narrative/reportFormat';
import { MIN_GROUP_SIZE, agePyramid, humanCost, regimeSpans, incomeQuintiles, winnersAndLosers } from '../src/ui/narrative/reportPeople';
import { seedBandKey } from '../src/ui/hooks/useSeedBand';
import {
  answerForScore,
  bandCaveats,
  buildVerdict,
  politicsSummary,
  rankControlEffects,
  risksAhead,
  sensitivityRange,
  verdictConfidence,
  scoreWaterfall,
  seedPlacement,
  turningPoints,
  waterfallSumCents,
  yearlyScores,
  type YearScorePoint,
} from '../src/ui/narrative/reportInsights';
import { computeScenarioScore } from '../src/engine/scoring';
import type { ScenarioScoreResult } from '../src/engine/types';

const cohort = rawData as RawHumanityData;
const scenario = createScenario({ ...SCENARIO_PRESETS.baseline!, durationYears: 60, seed: 42 });
const sim = runSimulation(cohort, scenario, 60);

function fullReport() {
  return buildScenarioFullReport({
    scenario,
    activeGovernmentNamePt: sim.activeGovernment.namePt,
    activeEconomyNamePt: sim.activeEconomy.namePt,
    metrics: sim.metrics,
    events: sim.events,
    civilizationEnded: sim.civilizationEnded,
    lineageReport: null,
    decreesAppliedCount: 0,
  })!;
}

describe('Relatório da simulação: P2-12', () => {
  it('a exportação usa os nomes da aba Nota e o dinheiro curto', () => {
    const md = formatReportAsMarkdown(fullReport(), 'Síntese.');
    expect(md).toContain('Pilares:');
    expect(md).toContain('Descontos:');
    expect(md).not.toContain('Média trajetória');
    expect(md).not.toContain('Final: ');
    expect(md).toMatch(/US\$ [\d,]+ mil/);
  });

  it('o regime e a plataforma do governo aparecem separados', () => {
    const md = formatReportAsMarkdown(fullReport(), 'Síntese.');
    expect(md).toContain('Regime ');
    expect(md).not.toMatch(/Governo [^·]*\((Esquerda|Direita|Centro)[^)]*, polarização/);
  });

  it('a plataforma vem do mandato da última eleição', () => {
    const last = { year: 30, activeRuler: null } as unknown as YearMetrics;
    const events: SimulationEvent[] = [
      { year: 10, type: 'election', descriptionPt: '', metadata: { mandate: 'plataforma liberal de mercado (Centro-direita / Direita)' } },
      { year: 20, type: 'election', descriptionPt: '', metadata: { mandate: 'plataforma social-distributiva (Centro-esquerda / Esquerda)' } },
    ];
    expect(governingPlatform(events, last)).toBe('Plataforma social-distributiva (Centro-esquerda / Esquerda)');
    expect(governingPlatform([], last)).toBeNull();
  });
});

describe('Relatório da simulação: R3 cascata da nota', () => {
  it('os pilares somam o agregado e a cascata fecha na nota, em centésimos exatos', () => {
    const score = computeScenarioScore(sim.metrics, sim.events);
    const steps = scoreWaterfall(score);
    const pillarCents = steps.filter((s) => s.kind === 'pillar').reduce((a, s) => a + Math.round(s.value * 100), 0);
    expect(pillarCents).toBe(Math.round(score.pillarAggregate! * 100));
    expect(waterfallSumCents(steps)).toBe(Math.round(score.overall * 100));
    expect(steps[steps.length - 1]!.value).toBe(score.overall);
    expect(steps.filter((s) => s.kind === 'pillar')).toHaveLength(6);
  });

  it('fecha também com descontos de regime, contração e teto da extinção', () => {
    const base = computeScenarioScore(sim.metrics, sim.events);
    const cases: ScenarioScoreResult[] = [
      { ...base, pillarAggregate: 6.37, regimePenalty: 0.5, contractionPenalty: 0.3, overall: 5.57 },
      { ...base, pillarAggregate: 4.2, regimePenalty: 0.25, contractionPenalty: 0, overall: 1.5 },
      { ...base, pillarAggregate: 0.9, regimePenalty: 0.8, contractionPenalty: 1.5, overall: 0 },
    ];
    for (const score of cases) {
      const steps = scoreWaterfall(score);
      expect(waterfallSumCents(steps)).toBe(Math.round(score.overall * 100));
      for (const s of steps.filter((x) => x.kind === 'deduction')) expect(s.value).toBeLessThanOrEqual(0);
    }
  });

  it('a exportação traz a cascata', () => {
    expect(formatReportAsMarkdown(fullReport(), 'Síntese.')).toContain('## Cascata da Nota do cenário');
  });
});

describe('Relatório da simulação: R4 pontos de virada', () => {
  const pillars = (v: number) => ({ wellbeing: v, prosperity: 5, equity: 5, institutions: 5, environment: 5, demography: 5 });
  const series: YearScorePoint[] = [0, 5, 5, 5, 5, 5, 5, 4, 3, 3, 3, 3, 3, 4, 5, 6, 6, 6, 6, 6, 6].map((v, year) => ({
    year,
    overall: v,
    pillars: pillars(v),
  }));

  it('acha a queda e a subida, sem janelas sobrepostas, com o pilar que mexeu e os eventos', () => {
    const events: SimulationEvent[] = [
      { year: 7, type: 'global_event', descriptionPt: 'Seca', metadata: { eventType: 'drought' } },
      { year: 8, type: 'election', descriptionPt: 'Eleição' },
    ];
    const tp = turningPoints(series, events, 5, 3);
    expect(tp.falls[0]!.delta).toBeCloseTo(-2, 5);
    expect(tp.falls[0]!.pillarKey).toBe('wellbeing');
    expect(tp.falls[0]!.eventsPt).toEqual(['Seca no Ano 7']);
    expect(tp.rises.some((r) => r.delta >= 2.9)).toBe(true);
    for (const list of [tp.rises, tp.falls]) {
      for (let i = 1; i < list.length; i++) expect(list[i]!.toYear - list[i - 1]!.toYear).toBeGreaterThanOrEqual(5);
    }
  });

  it('série curta não tem ponto de virada', () => {
    expect(turningPoints(series.slice(0, 4), [])).toEqual({ rises: [], falls: [] });
  });

  it('a nota do ano sai para cada ano e a exportação traz o bloco', () => {
    expect(yearlyScores(sim.metrics)).toHaveLength(sim.metrics.length);
    const report = fullReport();
    if (report.turningPoints.rises.length + report.turningPoints.falls.length > 0) {
      expect(formatReportAsMarkdown(report, 'Síntese.')).toContain('## Pontos de virada');
    }
  });
});

describe('Relatório da simulação: R2 onde esta semente cai', () => {
  const band = summarizeSeedScores(
    [5, 5.5, 6, 6.2, 6.4, 6.6, 6.8, 7, 7.2, 7.4].map((overall, i) => ({ seed: i + 1, overall, extinct: false }))
  );

  it('dá o percentil, a distância da mediana e a zona', () => {
    const top = seedPlacement(7.5, band)!;
    expect(top.below).toBe(10);
    expect(top.percentile).toBe(100);
    expect(top.zone).toBe('topo');
    expect(top.distanceToMedian).toBeCloseTo(7.5 - band.median, 2);
    const mid = seedPlacement(6.4, band)!;
    expect(mid.below).toBe(4);
    expect(mid.percentile).toBe(45);
    expect(mid.zone).toBe('abaixo');
    expect(seedPlacement(4, band)!.zone).toBe('fundo');
  });

  it('avisa quando o horizonte ou os decretos diferem', () => {
    expect(bandCaveats({ runYears: 100, bandYears: 100, decreesCount: 0 })).toEqual([]);
    expect(bandCaveats({ runYears: 500, bandYears: 300, decreesCount: 1 })).toHaveLength(2);
  });

  it('a chave da faixa ignora a semente e muda com o cenário', () => {
    expect(seedBandKey({ ...scenario, seed: 1 }, 60)).toBe(seedBandKey({ ...scenario, seed: 2 }, 60));
    expect(seedBandKey(scenario, 60)).not.toBe(seedBandKey(scenario, 100));
  });

  it('a exportação diz quando a faixa não foi medida e mostra o percentil quando foi', () => {
    const report = fullReport();
    expect(formatReportAsMarkdown(report, 'Síntese.')).toContain('confiança não medida');
    expect(formatReportAsMarkdown(report, 'Síntese.', { band: { summary: band, years: 60 } })).toContain('percentil');
  });
});

describe('Relatório da simulação: R1 veredito', () => {
  it('responde com a régua da nota: extinção e nota baixa dão Não, pilar fraco impede o Sim', () => {
    expect(answerForScore(7, false, 6)).toBe('Sim');
    expect(answerForScore(7, false, 3)).toBe('Em parte');
    expect(answerForScore(5.5, false)).toBe('Em parte');
    expect(answerForScore(4.9, false)).toBe('Não');
    expect(answerForScore(9, true)).toBe('Não');
  });

  it('traz a pergunta do cenário e três evidências', () => {
    const report = fullReport();
    expect(report.verdict!.questionPt).toBe('A democracia liberal sustenta o bem-estar por muitas gerações?');
    expect(report.verdict!.evidencesPt).toHaveLength(3);
    expect(['Sim', 'Não', 'Em parte']).toContain(report.verdict!.answer);
    const v = buildVerdict({
      questionPt: 'Q?',
      score: report.score,
      metrics: sim.metrics,
      regimeChanges: 0,
      extinct: true,
    })!;
    expect(v.answer).toBe('Não');
    expect(v.evidencesPt[0]).toContain('extinguiu');
  });

  it('a confiança conta as sementes que dão a mesma resposta', () => {
    const band = summarizeSeedScores(
      Array.from({ length: 20 }, (_, i) => ({ seed: i + 1, overall: i < 17 ? 7 : 4, extinct: false }))
    );
    const c = verdictConfidence('Sim', band)!;
    expect(c.agreeing).toBe(17);
    expect(c.level).toBe('alta');
    expect(verdictConfidence('Não', band)!.level).toBe('baixa');
  });

  it('a exportação traz o veredito e diz quando a confiança não foi medida', () => {
    const md = formatReportAsMarkdown(fullReport(), 'Síntese.');
    expect(md).toContain('## Veredito:');
    expect(md).toContain('Confiança não medida');
  });
});

describe('Relatório da simulação: P2-13 linhagens sem empate repetido', () => {
  it('junta fundadores empatados numa linha e mostra no máximo 3 linhas distintas', () => {
    const entry = (founderName: string, livingDescendantsCount: number, totalLivingWealth: number) => ({
      founderId: 0,
      founderName,
      founderCountry: 'Brasil',
      founderIncomeBracket: 'middle' as const,
      livingDescendantsCount,
      totalDescendantsEver: livingDescendantsCount,
      extinct: false,
      totalLivingWealth,
      meanHappiness: 50,
    });
    const top = distinctTopLineages({
      year: 60,
      survivingLineagesCount: 6,
      extinctLineagesCount: 0,
      entries: [entry('Ana', 56, 10841613), entry('Bia', 56, 10841613), entry('Caio', 40, 9000000), entry('Davi', 40, 9000000), entry('Eva', 30, 1), entry('Fábio', 20, 1)],
    });
    expect(top).toHaveLength(3);
    expect(top[0]!.founderName).toBe('Ana e Bia');
    expect(new Set(top.map((t) => `${t.descendants}|${t.wealth}`)).size).toBe(3);
  });
});

describe('Relatório da simulação: R5 quem ganhou e quem perdeu', () => {
  const meta = new Map(sim.persons.map((p) => [p.id, toPersonStaticMeta(p)]));
  const lastYear = sim.metrics[sim.metrics.length - 1]!.year;
  const w = winnersAndLosers({
    snap0: sim.snapshotsByYear[0]!,
    snapN: sim.snapshotsByYear[lastYear]!,
    meta,
    startYear: 0,
    endYear: lastYear,
    priceIndex0: sim.metrics[0]!.priceIndex,
    priceIndexN: sim.metrics[sim.metrics.length - 1]!.priceIndex,
  })!;

  it('compara cinco quintos de renda e grupos com tamanho mínimo', () => {
    expect(w.quintiles).toHaveLength(5);
    expect(w.quintiles[0]!.startIncome).toBeLessThanOrEqual(w.quintiles[4]!.startIncome);
    for (const row of [...w.districts, ...w.religions, ...w.sexes, ...w.ethnicities]) {
      expect(row.startCount).toBeGreaterThanOrEqual(MIN_GROUP_SIZE);
      expect(row.endCount).toBeGreaterThanOrEqual(MIN_GROUP_SIZE);
      expect(Number.isFinite(row.growthPct)).toBe(true);
    }
    expect(w.sexes.map((s) => s.label).sort()).toEqual(['Homens', 'Mulheres']);
  });

  it('a mobilidade só aparece com amostra suficiente e sempre explica o motivo', () => {
    if (w.mobility) expect(w.mobility.sample).toBeGreaterThanOrEqual(8);
    else expect(w.mobilityNotePt).toContain('Mobilidade não medida');
  });

  it('quintos repartem os adultos em grupos quase iguais', () => {
    const q = incomeQuintiles(sim.snapshotsByYear[0]!.filter((s) => s.alive && s.age >= 18));
    const sizes = q.map((g) => g.length);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
  });

  it('a exportação traz o bloco com os quintos', () => {
    const md = formatReportAsMarkdown(fullReport(), 'Síntese.', { winners: w });
    expect(md).toContain('## Quem ganhou e quem perdeu');
    expect(md).toContain('1º quinto (mais pobre)');
  });
});

describe('Relatório da simulação: R6 custo humano', () => {
  it('soma as mortes, divide por causa e conta anos de vida perdidos', () => {
    const metrics = [
      { year: 0, population: 100, deaths: 0, infantDeaths: 0, prematureDeaths: 0 },
      { year: 1, population: 100, deaths: 3, infantDeaths: 1, prematureDeaths: 1 },
      { year: 2, population: 98, deaths: 1, infantDeaths: 0, prematureDeaths: 0 },
    ] as unknown as YearMetrics[];
    const events: SimulationEvent[] = [
      { year: 1, type: 'death', descriptionPt: '', metadata: { age: 0, cause: 'mortalidade infantil' } },
      { year: 1, type: 'death', descriptionPt: '', metadata: { age: 40, cause: 'doença' } },
      { year: 1, type: 'death', descriptionPt: '', metadata: { age: 80, cause: 'causas naturais' } },
      { year: 2, type: 'death', descriptionPt: '', metadata: { age: 70, cause: 'doença' } },
    ];
    const h = humanCost(metrics, events)!;
    expect(h.totalDeaths).toBe(4);
    expect(h.causes[0]).toMatchObject({ causePt: 'doença', count: 2, sharePct: 50, meanAge: 55 });
    expect(h.yearsOfLifeLost).toBe(75 + 35 + 5);
    expect(h.worstYear!.year).toBe(1);
    expect(h.coveragePct).toBe(100);
  });

  it('a simulação real registra causas e a exportação traz o bloco', () => {
    const report = fullReport();
    expect(report.humanCost!.causes.length).toBeGreaterThan(0);
    expect(formatReportAsMarkdown(report, 'Síntese.')).toContain('## Custo humano');
  });
});

describe('Relatório da simulação: R7 política com medida', () => {
  it('mede alternância, margem, vitórias esmagadoras, governos e decretos', () => {
    const m = (year: number, rulerId: number | null, pol: number) =>
      ({ year, activeRuler: rulerId === null ? null : { personId: rulerId }, politicalSpectrum: { polarizationIndex: pol } }) as unknown as YearMetrics;
    const metrics = [m(0, 1, 0.2), m(1, 1, 0.2), m(2, 1, 0.2), m(3, 2, 0.3), m(4, 2, 0.3), m(5, 2, 0.4)];
    const events: SimulationEvent[] = [
      { year: 3, type: 'election', descriptionPt: 'x (derrota do governo).', metadata: { voteShare: 80, incumbentLost: true } },
      { year: 5, type: 'election', descriptionPt: 'x (reeleição).', metadata: { voteShare: 60, incumbentLost: false } },
      { year: 2, type: 'decree', descriptionPt: 'Decreto A', metadata: { decreeId: 'a' } },
      { year: 4, type: 'decree', descriptionPt: 'Recusado', metadata: { decreeId: 'b', refused: true } },
    ];
    const p = politicsSummary(metrics, events)!;
    expect(p.elections).toBe(2);
    expect(p.alternationPct).toBe(50);
    expect(p.meanWinnerShare).toBe(70);
    expect(p.landslides).toBe(1);
    expect(p.governments).toBe(2);
    expect(p.meanGovernmentYears).toBe(3);
    expect(p.polarizationStartPct).toBe(20);
    expect(p.polarizationEndPct).toBe(40);
    expect(p.decrees).toEqual([{ year: 2, descriptionPt: 'Decreto A' }]);
  });

  it('a exportação traz o bloco', () => {
    expect(formatReportAsMarkdown(fullReport(), 'Síntese.')).toContain('## Política com medida');
  });
});

describe('Relatório da simulação: R8 riscos à frente', () => {
  const mk = (env: number, soil: number, tfr: number, dep: number, year: number) =>
    ({ year, population: 100, environmentHealth: env, soilFertility: soil, totalFertilityRate: tfr, dependencyRatio: dep }) as unknown as YearMetrics;

  it('projeta os anos até o limite do ambiente e alerta fecundidade e dependência', () => {
    const metrics = Array.from({ length: 21 }, (_, i) => mk(60 - i, 0.9, 1.6, 0.6 + i * 0.01, i));
    const r = risksAhead(metrics)!;
    expect(r.environment.slopePerYear).toBeCloseTo(-1, 5);
    expect(r.environment.yearsToThreshold).toBe(10);
    expect(r.soil.yearsToThreshold).toBeNull();
    expect(r.belowReplacement).toBe(true);
    expect(r.alertsPt.some((a) => a.includes('reposição'))).toBe(true);
    expect(r.alertsPt.some((a) => a.includes('dependência'))).toBe(true);
  });

  it('tendência estável não gera alerta de ambiente', () => {
    const r = risksAhead(Array.from({ length: 21 }, (_, i) => mk(80, 0.9, 2.1, 0.4, i)))!;
    expect(r.environment.yearsToThreshold).toBeNull();
    expect(r.alertsPt).toEqual([]);
  });

  it('a exportação traz o bloco', () => {
    expect(formatReportAsMarkdown(fullReport(), 'Síntese.')).toContain('## Riscos à frente');
  });
});

describe('Relatório da simulação: R10 dados dos gráficos', () => {
  const meta = new Map(sim.persons.map((p) => [p.id, toPersonStaticMeta(p)]));
  it('a pirâmide soma os vivos com sexo conhecido e põe homens em negativo', () => {
    const last = sim.metrics[sim.metrics.length - 1]!.year;
    const rows = agePyramid(sim.snapshotsByYear[0]!, sim.snapshotsByYear[last]!, meta);
    expect(rows).toHaveLength(9);
    expect(rows[0]!.bandPt).toBe('80+');
    const alive0 = sim.snapshotsByYear[0]!.filter((s) => s.alive).length;
    expect(rows.reduce((a, r) => a - r.menStart + r.womenStart, 0)).toBe(alive0);
    for (const r of rows) expect(r.menEnd).toBeLessThanOrEqual(0);
  });

  it('os trechos de regime cobrem todos os anos sem buraco', () => {
    const spans = regimeSpans(sim.metrics);
    expect(spans[0]!.fromYear).toBe(0);
    expect(spans[spans.length - 1]!.toYear).toBe(sim.metrics[sim.metrics.length - 1]!.year);
    for (let i = 1; i < spans.length; i++) expect(spans[i]!.fromYear).toBe(spans[i - 1]!.toYear + 1);
  });
});

describe('Relatório da simulação: R9 o que mudaria esta história', () => {
  const eff = (labelPt: string, effect: number) => ({ labelPt, low: 0.1, high: 0.5, lowScore: 6, highScore: 6 + effect, effect });

  it('as pontas ficam dentro da faixa do controle', () => {
    expect(sensitivityRange(0.1)).toEqual({ low: 0, high: 0.3 });
    expect(sensitivityRange(0.75, 0, 0.85)).toEqual({ low: 0.55, high: 0.85 });
  });

  it('ordena os controles pelo efeito em módulo e fica com os dois maiores', () => {
    const top = rankControlEffects([eff('Carga tributária', 0.3), eff('Redistribuição', -0.8), eff('Liberdade civil', 0.1)]);
    expect(top.map((e) => e.labelPt)).toEqual(['Redistribuição', 'Carga tributária']);
  });

  it('a exportação diz quando não calculou e mostra os controles quando calculou', () => {
    const report = fullReport();
    expect(formatReportAsMarkdown(report, 'S.')).toContain('Sensibilidade não calculada');
    const md = formatReportAsMarkdown(report, 'S.', { sensitivity: { effects: [eff('Redistribuição', -0.8)], years: 60 } });
    expect(md).toContain('Baixar redistribuição');
  });
});

describe('Relatório da simulação: R14 formato e exportação', () => {
  it('o sumário tem cinco linhas, a primeira com a resposta', () => {
    const lines = reportSummaryLines(fullReport());
    expect(lines).toHaveLength(5);
    expect(lines[0]).toMatch(/^(Sim|Não|Em parte): /);
    expect(lines[1]).toContain('Nota ');
  });

  it('o CSV anual traz a nota do ano e os pilares em cada linha', () => {
    const csv = reportYearlyCsv(sim.metrics, yearlyScores(sim.metrics)).split('\n');
    expect(csv).toHaveLength(sim.metrics.length + 1);
    expect(csv[0]).toContain('notaDoAno,pilarBemEstar');
    const cols = csv[0]!.split(',').length;
    for (const row of csv.slice(1)) expect(row.split(',')).toHaveLength(cols);
  });

  it('o link reproduz cenário pronto, semente e horizonte e lista os decretos', () => {
    const link = reproducibleLink(scenario, 'https://app/', [{ year: 30, descriptionPt: 'Decreto X' }]);
    expect(link.url).toBe('https://app/#/simular?cenario=baseline&semente=42&anos=60');
    expect(link.notePt).toContain('Ano 30, Decreto X');
    const custom = reproducibleLink({ ...scenario, id: 'meu-cenario' }, 'https://app/', []);
    expect(custom.url).toBeNull();
  });

  it('a exportação em Markdown traz o sumário e o link', () => {
    const md = formatReportAsMarkdown(fullReport(), 'S.', {
      link: reproducibleLink(scenario, 'https://app/', []),
    });
    expect(md).toContain('## Sumário');
    expect(md).toContain('**Reproduzir:** https://app/#/simular?cenario=baseline');
    expect(md).not.toContain('NaN');
  });
});
