import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import { computeLineageReport } from '../src/engine/metrics';
import { runSimulation } from '../src/engine/simulation';
import type { PersonRelationsSnapshot, PersonStaticMeta, PersonYearSnapshot } from '../src/engine/types';
import { BASELINE_SCENARIO } from '../src/scenarios/presets';
import {
  buildBioCacheKey,
  buildDiaryCacheKey,
  buildSummaryCacheKey,
} from '../src/ui/hooks/useNarrative';
import {
  countSentencesPt,
  extractBiographyFacts,
  extractDiaryFacts,
  extractScenarioSummaryFacts,
} from '../src/ui/narrative/factExtractor';
import {
  extractGeminiErrorDetail,
  generateBiographyNarrative,
  generateDiaryNarrative,
  generateScenarioSummaryNarrative,
  testGeminiConnection,
} from '../src/ui/narrative/geminiNarrator';
import {
  buildScenarioFullReport,
  formatReportAsMarkdown,
  pluralPt,
} from '../src/ui/narrative/reportBuilder';
import {
  generateTemplateBiography,
  generateTemplateDiary,
  generateTemplateScenarioSummary,
} from '../src/ui/narrative/templateNarrator';

const cohortData = rawData as RawHumanityData;

function buildMetaMap(
  persons: ReturnType<typeof runSimulation>['persons']
): Map<number, PersonStaticMeta> {
  const map = new Map<number, PersonStaticMeta>();
  for (const p of persons) {
    map.set(p.id, {
      id: p.id,
      name: p.name,
      firstName: p.firstName,
      sex: p.sex,
      birthYear: p.birthYear,
      country: p.country,
      region: p.region,
      ethnicity: p.ethnicity,
      parentIds: p.parentIds,
      ancestorFounderIds: p.ancestorFounderIds,
      originalBio: p.originalBio,
      originalOccupation: p.originalOccupation,
    });
  }
  return map;
}

function collectPersonSnapshots(
  snapshotsByYear: Record<number, PersonYearSnapshot[]>,
  personId: number
): PersonYearSnapshot[] {
  const list: PersonYearSnapshot[] = [];
  const years = Object.keys(snapshotsByYear)
    .map(Number)
    .sort((a, b) => a - b);
  for (const y of years) {
    const snap = snapshotsByYear[y]?.find((s) => s.personId === personId);
    if (snap) list.push(snap);
  }
  return list;
}

describe('Narrative Layer (Phase 5)', () => {
  it('generates deterministic 1st-person 2-3 sentence diary entries strictly grounded in simulation facts', () => {
    const state = runSimulation(cohortData, BASELINE_SCENARIO, 15);
    const metaMap = buildMetaMap(state.persons);
    const p1 = state.persons[0];
    const p1Meta = metaMap.get(p1.id)!;
    const p1Snaps = collectPersonSnapshots(state.snapshotsByYear, p1.id);
    const p1Events = state.events.filter(
      (e) => e.personId === p1.id || e.relatedPersonId === p1.id
    );
    const p1Rel: PersonRelationsSnapshot = {
      alive: p1.alive,
      deathYear: p1.deathYear,
      deathCause: p1.deathCause,
      maritalStatus: p1.maritalStatus,
      partnerId: p1.partnerId,
      parentIds: p1.parentIds,
      childrenIds: p1.childrenIds,
      ties: p1.ties,
    };

    for (const targetYear of [0, 5]) {
      const facts = extractDiaryFacts({
        meta: p1Meta,
        snapshots: p1Snaps,
        personEvents: p1Events,
        allEvents: state.events,
        metrics: state.metrics,
        relations: p1Rel,
        personsMetaMap: metaMap,
        year: targetYear,
        governmentNamePt: state.activeGovernment.namePt,
        economyNamePt: state.activeEconomy.namePt,
      });

      expect(facts).not.toBeNull();
      const textA = generateTemplateDiary(facts!);
      const textB = generateTemplateDiary(facts!);
      expect(textA).toBe(textB);
      expect(textA).not.toContain('NaN');
      expect(textA).not.toContain('undefined');

      const sentenceCount = countSentencesPt(textA);
      expect(sentenceCount).toBeGreaterThanOrEqual(2);
      expect(sentenceCount).toBeLessThanOrEqual(3);
      expect(textA).toMatch(/\b(eu|meu|minha|minhas|me)\b/i);
      expect(textA).toContain(`Ano ${targetYear}`);
    }
  });

  it('generates posthumous biography and death-year diary for deceased characters', () => {
    const state = runSimulation(cohortData, BASELINE_SCENARIO, 45);
    const metaMap = buildMetaMap(state.persons);
    const deceased = state.persons.find((p) => !p.alive && p.deathYear !== null);
    expect(deceased).toBeDefined();

    const meta = metaMap.get(deceased!.id)!;
    const snaps = collectPersonSnapshots(state.snapshotsByYear, deceased!.id);
    const pEvents = state.events.filter(
      (e) => e.personId === deceased!.id || e.relatedPersonId === deceased!.id
    );
    const rel: PersonRelationsSnapshot = {
      alive: deceased!.alive,
      deathYear: deceased!.deathYear,
      deathCause: deceased!.deathCause,
      maritalStatus: deceased!.maritalStatus,
      partnerId: deceased!.partnerId,
      parentIds: deceased!.parentIds,
      childrenIds: deceased!.childrenIds,
      ties: deceased!.ties,
    };

    const bioFacts = extractBiographyFacts({
      meta,
      snapshots: snaps,
      personEvents: pEvents,
      relations: rel,
      personsMetaMap: metaMap,
      metrics: state.metrics,
      fallbackGovernmentNamePt: state.activeGovernment.namePt,
    });

    expect(bioFacts).not.toBeNull();
    const bioText = generateTemplateBiography(bioFacts!);
    const sentences = countSentencesPt(bioText);
    expect(sentences).toBeGreaterThanOrEqual(3);
    expect(sentences).toBeLessThanOrEqual(5);
    expect(bioText).toContain(deceased!.name);
    expect(bioText).toContain(`Ano ${deceased!.deathYear}`);
  });

  it('generates 5-8 sentence scenario summary grounded in simulation metrics and lineages', () => {
    const state = runSimulation(cohortData, BASELINE_SCENARIO, 30);
    const lineages = computeLineageReport(state.persons, state.year);
    const facts = extractScenarioSummaryFacts({
      scenario: BASELINE_SCENARIO,
      activeGovernmentNamePt: state.activeGovernment.namePt,
      activeEconomyNamePt: state.activeEconomy.namePt,
      metrics: state.metrics,
      events: state.events,
      civilizationEnded: state.civilizationEnded,
      lineageReport: lineages,
      decreesAppliedCount: state.appliedDecrees.length,
    });

    expect(facts).not.toBeNull();
    const summary = generateTemplateScenarioSummary(facts!);
    const sentences = countSentencesPt(summary);
    expect(sentences).toBeGreaterThanOrEqual(5);
    expect(sentences).toBeLessThanOrEqual(8);
    expect(summary).toContain(BASELINE_SCENARIO.namePt);
    expect(summary).toContain(`Ano ${state.year}`);
  });

  it('falls back safely to templates when Gemini API key is missing, fails, or returns empty', async () => {
    const state = runSimulation(cohortData, BASELINE_SCENARIO, 5);
    const metaMap = buildMetaMap(state.persons);
    const p1 = state.persons[0];
    const diaryFacts = extractDiaryFacts({
      meta: metaMap.get(p1.id)!,
      snapshots: collectPersonSnapshots(state.snapshotsByYear, p1.id),
      personEvents: state.events,
      allEvents: state.events,
      metrics: state.metrics,
      relations: null,
      personsMetaMap: metaMap,
      year: 3,
      governmentNamePt: state.activeGovernment.namePt,
      economyNamePt: state.activeEconomy.namePt,
    })!;

    const noKeyRes = await generateDiaryNarrative(diaryFacts, { apiKey: '' });
    expect(noKeyRes.source).toBe('template');
    expect(noKeyRes.fallbackReason).toBeUndefined();

    const errorRes = await generateDiaryNarrative(diaryFacts, {
      apiKey: 'fake-key-for-test',
      model: 'gemini-3.5-flash-lite',
      caller: async () => {
        throw new Error('429 Rate Limit');
      },
    });
    expect(errorRes.source).toBe('template');
    expect(errorRes.fallbackReason).toContain('429 Rate Limit');
    expect(errorRes.text).toBe(noKeyRes.text);

    const emptyRes = await generateDiaryNarrative(diaryFacts, {
      apiKey: 'fake-key-for-test',
      caller: async () => '   ',
    });
    expect(emptyRes.source).toBe('template');
    expect(emptyRes.fallbackReason).toBeDefined();

    let capturedModel = '';
    const okRes = await generateDiaryNarrative(diaryFacts, {
      apiKey: 'fake-key-for-test',
      model: 'gemini-4-hydrogen',
      caller: async (req) => {
        capturedModel = req.model;
        return `No Ano ${diaryFacts.year}, eu trabalhei duro em meu distrito. Minha saúde ficou em ${diaryFacts.health}/100.`;
      },
    });
    expect(okRes.source).toBe('gemini');
    expect(okRes.model).toBe('gemini-4-hydrogen');
    expect(capturedModel).toBe('gemini-4-hydrogen');

    const summaryFacts = extractScenarioSummaryFacts({
      scenario: BASELINE_SCENARIO,
      activeGovernmentNamePt: state.activeGovernment.namePt,
      activeEconomyNamePt: state.activeEconomy.namePt,
      metrics: state.metrics,
      events: state.events,
      civilizationEnded: state.civilizationEnded,
      lineageReport: null,
      decreesAppliedCount: 0,
    })!;
    const sumOk = await generateScenarioSummaryNarrative(summaryFacts, {
      apiKey: 'fake-key',
      caller: async () => 'Resumo gerado em teste.',
    });
    expect(sumOk.source).toBe('gemini');

    const bioRes = await generateBiographyNarrative(
      {
        personId: 99,
        name: 'Teste Silva',
        sex: 'F',
        country: 'Brasil',
        ethnicity: 'Pardo',
        birthYear: -20,
        deathYear: 30,
        ageAtDeath: 50,
        deathCause: 'causas naturais',
        districtsLived: ['center'],
        peakIncome: 12000,
        peakIncomeYear: 20,
        peakWealth: 30000,
        peakWealthYear: 25,
        finalWealth: 28000,
        maxEducation: 3,
        finalReligion: 'cristianismo',
        finalSector: 'services',
        marriagesCount: 1,
        divorcesCount: 0,
        partnerName: null,
        childrenCount: 2,
        childrenNames: ['Ana', 'Bruno'],
        majorEventsPt: [],
        governmentAtDeathPt: 'Democracia Liberal',
      },
      { apiKey: '' }
    );
    expect(bioRes.source).toBe('template');
  });

  it('builds isolated memory cache keys per runKey, personId, and year', () => {
    expect(buildDiaryCacheKey('baseline:42:0', 7, 12)).toBe('baseline:42:0:diary:7:12');
    expect(buildDiaryCacheKey('baseline:42:1', 7, 12)).not.toBe(
      buildDiaryCacheKey('baseline:42:0', 7, 12)
    );
    expect(buildBioCacheKey('baseline:42:0', 7)).toBe('baseline:42:0:bio:7');
    expect(buildSummaryCacheKey('baseline:42:0', 100)).toBe('baseline:42:0:summary:100');
  });

  it('builds a full structured scenario report and markdown export without mechanical (s) plurals', () => {
    const state = runSimulation(cohortData, BASELINE_SCENARIO, 25);
    const lineages = computeLineageReport(state.persons, state.year);
    const report = buildScenarioFullReport({
      scenario: BASELINE_SCENARIO,
      activeGovernmentNamePt: state.activeGovernment.namePt,
      activeEconomyNamePt: state.activeEconomy.namePt,
      metrics: state.metrics,
      events: state.events,
      civilizationEnded: state.civilizationEnded,
      lineageReport: lineages,
      decreesAppliedCount: state.appliedDecrees.length,
      city: state.city,
    });

    expect(report).not.toBeNull();
    expect(report!.demographyRows.length).toBeGreaterThanOrEqual(5);
    expect(report!.economyRows.length).toBeGreaterThanOrEqual(8);
    expect(report!.societyRows.length).toBeGreaterThanOrEqual(7);
    expect(report!.values).toHaveLength(5);
    expect(report!.districts).toHaveLength(5);

    const facts = extractScenarioSummaryFacts({
      scenario: BASELINE_SCENARIO,
      activeGovernmentNamePt: state.activeGovernment.namePt,
      activeEconomyNamePt: state.activeEconomy.namePt,
      metrics: state.metrics,
      events: state.events,
      civilizationEnded: state.civilizationEnded,
      lineageReport: lineages,
      decreesAppliedCount: state.appliedDecrees.length,
    })!;
    const narrative = generateTemplateScenarioSummary(facts);
    expect(narrative).not.toContain('(s)');
    expect(narrative).not.toContain('(is)');

    const md = formatReportAsMarkdown(report!, narrative);
    expect(md).toContain('## Demografia');
    expect(md).toContain('## Economia & Meio Ambiente');
    expect(md).toContain('## 5 Eixos de Valores Médios');
    expect(md).toContain('## Marcos Temporais da Trajetória');
    expect(md).toContain('sobrepõem e não são aditivos');
    expect(md).toContain('taxa acumulada');
    expect(md).not.toContain('NaN');

    expect(pluralPt(1, 'decreto', 'decretos')).toBe('decreto');
    expect(pluralPt(0, 'decreto', 'decretos')).toBe('decretos');
  });

  it('decodes Speakeasy-wrapped 403 errors from body JSON and supports testGeminiConnection', async () => {
    const wrappedErr = Object.assign(
      new Error('403 API error occurred: {"httpMeta":{"response":{},"request":{}}}'),
      {
        statusCode: 403,
        body: JSON.stringify({
          error: {
            code: 403,
            message: 'Requests from referer http://localhost:5173/ are blocked.',
            status: 'PERMISSION_DENIED',
          },
        }),
      }
    );

    const decoded = extractGeminiErrorDetail(wrappedErr);
    expect(decoded).toContain('HTTP 403 (PERMISSION_DENIED)');
    expect(decoded).toContain('referer http://localhost:5173/');
    expect(decoded).not.toContain('httpMeta');

    const empty403 = Object.assign(
      new Error('403 API error occurred: {"httpMeta":{"response":{},"request":{}}}'),
      { statusCode: 403, body: '' }
    );
    const decodedEmpty = extractGeminiErrorDetail(empty403);
    expect(decodedEmpty).toContain('HTTP 403');
    expect(decodedEmpty).toContain('Google AI Studio');
    expect(decodedEmpty).not.toContain('httpMeta');

    const state = runSimulation(cohortData, BASELINE_SCENARIO, 10);
    const facts = extractScenarioSummaryFacts({
      scenario: BASELINE_SCENARIO,
      activeGovernmentNamePt: state.activeGovernment.namePt,
      activeEconomyNamePt: state.activeEconomy.namePt,
      metrics: state.metrics,
      events: state.events,
      civilizationEnded: state.civilizationEnded,
      lineageReport: null,
      decreesAppliedCount: 0,
    })!;
    const res = await generateScenarioSummaryNarrative(facts, {
      apiKey: 'fake-key',
      caller: async () => {
        throw wrappedErr;
      },
    });
    expect(res.source).toBe('template');
    expect(res.fallbackReason).toContain('referer http://localhost:5173/');
    expect(res.fallbackReason).not.toContain('httpMeta');

    const okTest = await testGeminiConnection('  my-key  ', 'gemini-3.5-flash-lite', async () => 'OK');
    expect(okTest.ok).toBe(true);
    expect(okTest.detailPt).toContain('gemini-3.5-flash-lite');

    const failTest = await testGeminiConnection('my-key', 'gemini-3.5-flash-lite', async () => {
      throw wrappedErr;
    });
    expect(failTest.ok).toBe(false);
    expect(failTest.detailPt).toContain('PERMISSION_DENIED');

    const blankTest = await testGeminiConnection('   ', 'gemini-3.5-flash-lite');
    expect(blankTest.ok).toBe(false);
  });
});
