import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import { generateCulturalName } from '../src/data/nameGenerator';
import type { RawHumanityData } from '../src/data/rawTypes';
import { createScheduledChallenge } from '../src/engine/challenges';
import {
  computeAnnualDeathProbability,
  computeCarryingCapacity,
  computeFertilityFactor,
  runHealthStep,
} from '../src/engine/demography';
import { processGlobalEvents } from '../src/engine/events';
import {
  alignEconomyForGovernment,
  ECONOMY_PRESETS,
  GOVERNMENT_PRESETS,
  RELIGIOUS_POLICY_PRESETS,
} from '../src/engine/institutions';
import { classifyIncomeBracket, computeLineageReport, computeYearMetrics } from '../src/engine/metrics';
import { SeededPRNG } from '../src/engine/prng';
import { computeScenarioScore, computeSmoothedInfantMortalityRate, gradeLabelForScore } from '../src/engine/scoring';
import { createSimulation, runSimulation } from '../src/engine/simulation';
import { createScenario, SCENARIO_PRESETS } from '../src/scenarios/presets';
import { extractScenarioSummaryFacts } from '../src/ui/narrative/factExtractor';
import { buildScenarioFullReport } from '../src/ui/narrative/reportBuilder';
import { generateTemplateScenarioSummary } from '../src/ui/narrative/templateNarrator';
import { CALIBRATION_SEEDS, LONG_CALIBRATION_SEEDS, median, medianOf, RANKING_SEEDS, runAcrossSeeds } from './helpers/seedMedian';

const cohortData = rawData as RawHumanityData;

function buildStateCapitalismTechScenario(environmentId: 'balanced' | 'aging_tech') {
  return createScenario({
    id: `state_cap_1000_${environmentId}`,
    namePt: `Capitalismo de Estado (${environmentId})`,
    descriptionPt: 'Teste de horizonte longo (1000 anos)',
    seed: 42,
    durationYears: 1000,
    environmentId,
    government: GOVERNMENT_PRESETS.technocracy,
    economy: ECONOMY_PRESETS.state_capitalism,
    religiousPolicy: RELIGIOUS_POLICY_PRESETS.secular,
  });
}

describe('Long-Horizon Calibration & Narrative/Name Fixes', () => {
  it('bounds tech/GDP, avoids ecological pinning, preserves income Gini & religious diversity over 1,000y (balanced)', () => {
    // Rodada P: mediana de 20 sementes (LONG_CALIBRATION_SEEDS), mesmos limites de antes.
    const runs = runAcrossSeeds(buildStateCapitalismTechScenario('balanced'), 1000, LONG_CALIBRATION_SEEDS).map((state) => {
      const last = state.metrics[state.metrics.length - 1]!;
      const living = state.persons.filter((p) => p.alive);
      const secularPop = living.filter((p) => p.religion === 'sem religião');
      return {
        last,
        secularShare: living.length > 0 ? secularPop.length / living.length : 0,
        secularAvgReligiosity:
          secularPop.length > 0 ? secularPop.reduce((s, p) => s + p.religiosity, 0) / secularPop.length : 0,
        hasSecular: secularPop.length > 0,
      };
    });
    const med = (f: (r: (typeof runs)[number]) => number) => medianOf(runs, f);

    console.info(
      `[Long1000y balanced, mediana de ${runs.length} sementes] pop=${med((r) => r.last.population)}, tech=${med((r) => r.last.technology).toFixed(2)}x, gdp/cap=${med((r) => r.last.gdpPerCapita).toFixed(0)}, incGini=${med((r) => r.last.incomeGini).toFixed(2)}, env=${med((r) => r.last.environmentHealth).toFixed(1)}%, secularShare=${(med((r) => r.secularShare) * 100).toFixed(1)}%`
    );

    // 1. Tech damping & Cobb-Douglas K^0.3 * L^0.7 balanced-growth GDP range (no $77M explosion)
    expect(med((r) => r.last.population)).toBeGreaterThan(0);
    expect(med((r) => r.last.technology)).toBeGreaterThan(2);
    expect(med((r) => r.last.technology)).toBeLessThan(40);
    expect(med((r) => r.last.gdpPerCapita)).toBeGreaterThan(150_000);
    expect(med((r) => r.last.gdpPerCapita)).toBeLessThan(2_600_000);

    // 2. Environmental Kuznets curve (does not pin at 10%)
    expect(med((r) => r.last.environmentHealth)).toBeGreaterThan(35);

    // 4. Income Gini does not collapse from roleTier saturation
    expect(med((r) => r.last.incomeGini)).toBeGreaterThanOrEqual(0.24);

    // 5. 'sem religião' is not a 100% absorbing state and secular citizens stay genuinely low-religiosity
    expect(med((r) => r.secularShare)).toBeLessThan(0.92);
    const withSecular = runs.filter((r) => r.hasSecular);
    if (withSecular.length > 0) {
      expect(medianOf(withSecular, (r) => r.secularAvgReligiosity)).toBeLessThan(0.12);
    }
  }, 900_000);

  it('simulates aging_tech over 1,000 years without premature collapse and with clean extinction handling (Seed 42)', () => {
    // Pacote K, item 2: a população no Ano 100 usa a mediana de 5 sementes; o tratamento da extinção
    // é invariante e vale para cada semente.
    const runs = runAcrossSeeds(buildStateCapitalismTechScenario('aging_tech'), 1000);
    for (const state of runs) {
      const last = state.metrics[state.metrics.length - 1]!;
      const minPop = Math.min(...state.metrics.map((m) => m.population));
      console.info(
        `[Long1000y aging_tech s${state.scenario.seed}] Y${last.year}: pop=${last.population}, minPop=${minPop}, tech=${last.technology.toFixed(2)}x, TFR=${last.totalFertilityRate}, e0=${last.lifeExpectancy}`
      );
      expect(state.metrics.length).toBe(last.year + 1);
      if (state.civilizationEnded) {
        expect(last.population).toBe(0);
        expect(state.endYear).toBe(last.year);
        expect(state.endCause).toBeTruthy();
      } else {
        expect(last.population).toBeGreaterThan(0);
        expect(last.year).toBe(1000);
      }
    }
    expect(medianOf(runs, (st) => st.metrics[st.metrics.length - 1]!.year)).toBeGreaterThanOrEqual(200);
    expect(medianOf(runs, (st) => st.metrics[Math.min(100, st.metrics.length - 1)]!.population)).toBeGreaterThan(20);
  }, 180_000);

  it('gates stochastic tech_boom behind living population critical mass (<25)', () => {
    const state = createSimulation(cohortData, buildStateCapitalismTechScenario('balanced'));
    for (let i = 20; i < state.persons.length; i++) {
      state.persons[i]!.alive = false;
    }
    const techBefore = state.city.technology;
    const prng = new SeededPRNG(99);
    processGlobalEvents(
      5,
      {
        drought: 0,
        pandemic: 0,
        economic_crisis: 0,
        tech_boom: 1.0,
        medical_advance: 0,
        natural_disaster: 0,
      },
      [],
      [],
      state.city,
      state.persons,
      state.activeGovernment,
      0.7,
      [],
      prng
    );
    expect(state.city.technology).toBe(techBefore);
  });

  it('applies sharp non-linear health and mortality penalties during severe ecological collapse (<25%)', () => {
    const noEvents = {
      foodMultiplier: 1,
      mortalityMultiplier: 1,
      productionMultiplier: 1,
      unemploymentShock: 0,
      stressAdd: 0,
    };

    const healthyState = createSimulation(cohortData, buildStateCapitalismTechScenario('balanced'));
    const collapsedState = createSimulation(cohortData, buildStateCapitalismTechScenario('balanced'));
    healthyState.city.environmentHealth = 80;
    collapsedState.city.environmentHealth = 10;
    for (let i = 0; i < 5; i++) {
      runHealthStep(
        1,
        healthyState.persons,
        healthyState.city,
        healthyState.activeGovernment,
        healthyState.activeEconomy,
        1000,
        noEvents
      );
      runHealthStep(
        1,
        collapsedState.persons,
        collapsedState.city,
        collapsedState.activeGovernment,
        collapsedState.activeEconomy,
        1000,
        noEvents
      );
    }
    const avgHealthOk =
      healthyState.persons.reduce((s, p) => s + p.health, 0) / healthyState.persons.length;
    const avgHealthBad =
      collapsedState.persons.reduce((s, p) => s + p.health, 0) / collapsedState.persons.length;
    expect(avgHealthOk - avgHealthBad).toBeGreaterThan(8);

    const mortHealthy = computeAnnualDeathProbability(
      45,
      avgHealthOk,
      0,
      healthyState.city,
      noEvents,
      0.3
    );
    const mortCollapsed = computeAnnualDeathProbability(
      45,
      avgHealthBad,
      0,
      collapsedState.city,
      noEvents,
      0.3
    );
    expect(mortCollapsed).toBeGreaterThan(mortHealthy * 1.25);
  });

  it('zeros GDP on extinction and formats extinct ruler and 0-lineage narrative without contradictions', () => {
    const scenario = buildStateCapitalismTechScenario('balanced');
    const state = createSimulation(cohortData, scenario);
    for (const p of state.persons) {
      p.alive = false;
      p.deathYear = 50;
    }
    const lastAliveMetrics = state.metrics[0]!;
    const deadMetrics = computeYearMetrics({
      year: 50,
      persons: state.persons,
      households: state.households,
      city: state.city,
      gov: state.activeGovernment,
      econId: state.activeEconomy.id,
      gdp: 500000,
      births: 0,
      deaths: 0,
      infantDeaths: 0,
      legitimacy: 0,
      legitimacyBreakdown: lastAliveMetrics.causalBreakdown.legitimacy,
      happinessBreakdown: lastAliveMetrics.causalBreakdown.happiness,
      incomeGini: 0,
      eventEffects: {
        foodMultiplier: 1,
        mortalityMultiplier: 1,
        productionMultiplier: 1,
        unemploymentShock: 0,
        stressAdd: 0,
      },
      activeEventTypes: [],
      opinionLeaders: [],
      activeRuler: state.activeRuler,
      politicalSpectrum: lastAliveMetrics.politicalSpectrum,
      activeChallenges: state.activeChallenges,
    });

    expect(deadMetrics.population).toBe(0);
    expect(deadMetrics.gdp).toBe(0);
    expect(deadMetrics.gdpPerCapita).toBe(0);

    state.metrics.push(deadMetrics);
    state.year = 50;
    const lineageReport = computeLineageReport(state.persons, state.year);
    const report = buildScenarioFullReport({
      scenario,
      activeGovernmentNamePt: state.activeGovernment.namePt,
      activeEconomyNamePt: state.activeEconomy.namePt,
      metrics: state.metrics,
      events: state.events,
      civilizationEnded: true,
      lineageReport,
      decreesAppliedCount: 0,
    });
    expect(report).not.toBeNull();
    expect(report!.civilizationEnded).toBe(true);
    expect(report!.finalRulerLabelPt).toBe('Nenhum (população extinta)');

    const facts = extractScenarioSummaryFacts({
      scenario,
      activeGovernmentNamePt: state.activeGovernment.namePt,
      activeEconomyNamePt: state.activeEconomy.namePt,
      metrics: state.metrics,
      events: state.events,
      civilizationEnded: true,
      lineageReport,
      decreesAppliedCount: 0,
    });
    expect(facts).not.toBeNull();
    const narrative = generateTemplateScenarioSummary(facts!);
    expect(narrative).not.toContain('lideradas por');
    expect(narrative).not.toContain('0 descendente');
  });

  it('extracts surnames honoring parent cultural name order in intercultural unions', () => {
    const prng = new SeededPRNG(123);

    // Parent is MENA given-first ("Omar Hassan") -> surname MUST be "Hassan", never "Omar"
    for (let i = 0; i < 10; i++) {
      const res = generateCulturalName(prng, 'F', 'Japão', 'Ásia Oriental', 'sem religião', [
        {
          fullName: 'Omar Hassan',
          country: 'Egito',
          region: 'Oriente Médio e Norte da África',
          religion: 'islamismo',
        },
      ]);
      expect(res.fullName.startsWith('Hassan ')).toBe(true);
      expect(res.fullName).not.toContain('Omar');
    }

    // Parent is East Asian surname-first ("Park Ji-ho") -> surname MUST be "Park", never "Ji-ho"
    for (let i = 0; i < 10; i++) {
      const res = generateCulturalName(
        prng,
        'M',
        'Egito',
        'Oriente Médio e Norte da África',
        'islamismo',
        [
          {
            fullName: 'Park Ji-ho',
            country: 'Coreia do Sul',
            region: 'Ásia Oriental',
            religion: 'cristianismo',
          },
        ]
      );
      expect(res.fullName.endsWith(' Park')).toBe(true);
      expect(res.fullName).not.toContain('Ji-ho');
    }

    // Never duplicates given name and surname (e.g. "Ahmed Ahmed")
    for (let i = 0; i < 40; i++) {
      const res = generateCulturalName(
        prng,
        'M',
        'Egito',
        'Oriente Médio e Norte da África',
        'islamismo',
        [
          {
            fullName: 'Layla Ahmed',
            country: 'Egito',
            region: 'Oriente Médio e Norte da África',
            religion: 'islamismo',
          },
        ]
      );
      const parts = res.fullName.split(/\s+/);
      expect(parts[0]?.toLowerCase()).not.toBe(parts[parts.length - 1]?.toLowerCase());
      expect(res.fullName).not.toBe('Ahmed Ahmed');
    }
  });

  it('validates Pacote #2 across all 6 extreme 1,000-year Seed 42 runs & accounting/text invariants', () => {
    // Pacote K, item 2: as faixas de calibração usam a mediana de 5 sementes (CALIBRATION_SEEDS), com
    // os mesmos limites. O balanço nascimentos − mortes é invariante e vale para cada semente; o texto
    // da eco-democracia é conferido na semente 42.
    const summarize = (id: string, state: ReturnType<typeof runSimulation>) => {
      const firstPop = state.metrics[0]!.population;
      const last = state.metrics[state.metrics.length - 1]!;
      const totalBirths = state.metrics.slice(1).reduce((s, m) => s + m.births, 0);
      const totalDeaths = state.metrics.slice(1).reduce((s, m) => s + m.deaths, 0);
      // F-05 (Pacote K): com a população aberta, os imigrantes entram no balanço.
      const totalImmigrants = state.metrics.slice(1).reduce((s, m) => s + (m.immigrants ?? 0), 0);
      expect(
        firstPop + totalBirths + totalImmigrants - totalDeaths,
        `${id} s${state.scenario.seed} births-deaths balance`
      ).toBe(last.population);
      const lastWhileRegime =
        state.metrics.filter((m) => m.governmentId === state.metrics[0]!.governmentId).pop() ?? last;
      return {
        id,
        last,
        lastWhileRegime,
        score: computeScenarioScore(state.metrics, state.events).overall,
        smoothedImr: computeSmoothedInfantMortalityRate(state.metrics, state.metrics.length - 1, 10),
        privateWealthTotal: state.persons.filter((p) => p.alive).reduce((s, p) => s + Math.max(0, p.wealth), 0),
        healthBeds: state.city.healthBeds,
        schoolSeats: state.city.schoolSeats,
        electionsCount: state.events.filter((e) => e.type === 'election').length,
      };
    };
    const across = (id: string, scenario: ReturnType<typeof createScenario>) =>
      runAcrossSeeds(scenario, 1000).map((st) => summarize(id, st));
    type Row = ReturnType<typeof summarize>;
    const med = (rows: Row[], f: (r: Row) => number) => medianOf(rows, f);

    // 1) Tecnocracia + Capitalismo de Estado (balanced & aging_tech)
    const techBal = across('tech_balanced', buildStateCapitalismTechScenario('balanced'));
    const techAging = across('tech_aging', buildStateCapitalismTechScenario('aging_tech'));

    // 2) Oligarquia & Capitalismo de Compadrio — bounded capital return + corruption drag
    const olig = across(
      'oligarchy',
      createScenario({ ...SCENARIO_PRESETS.oligarchy_extractivist!, durationYears: 1000, seed: 42, regimeLocked: true })
    );
    expect(med(olig, (r) => r.last.gdpPerCapita)).toBeLessThan(med(techBal, (r) => r.last.gdpPerCapita) * 1.1);
    expect(med(olig, (r) => r.lastWhileRegime.legitimacy)).toBeLessThan(0.6);

    // 3) Comunismo Clássico Utópico — communal wealth (no private billions) & smoothed IMR
    // Pacote K (D-27): regime fixo. As asserções medem a riqueza sob a economia comunal; em 2 das 5 sementes o regime
    // livre troca para democracia com economia mista, onde riqueza privada é esperada. A semente 42, a única medida
    // antes, ficava na economia comunal até o fim.
    const comm = across(
      'utopian_comm',
      createScenario({ ...SCENARIO_PRESETS.utopian_communism!, durationYears: 1000, seed: 42, regimeLocked: true })
    );
    expect(med(comm, (r) => r.privateWealthTotal - Math.max(1_000_000, r.last.gdp * 2.5))).toBeLessThan(0);
    expect(med(comm, (r) => r.last.wealthGini)).toBeLessThan(0.35);
    for (const r of comm) expect(r.smoothedImr).toBeGreaterThanOrEqual(0);

    // 4) Teocracia Confessional — decoupled school/bed/job expansion, finite territory, indexed poverty
    const theo = across('theocracy', createScenario({ ...SCENARIO_PRESETS.theocracy!, durationYears: 1000, seed: 42 }));
    expect(med(theo, (r) => r.healthBeds)).toBeGreaterThan(20);
    expect(med(theo, (r) => r.schoolSeats)).toBeGreaterThan(30);
    expect(med(theo, (r) => r.last.population)).toBeLessThan(5000);

    // 5) Eco-Democracia em Crise Climática — election summary prose & accounting
    const ecoScenario = createScenario({ ...SCENARIO_PRESETS.eco_democracy_arid!, durationYears: 1000, seed: 42 });
    const eco = across('eco_democracy', ecoScenario);
    expect(med(eco, (r) => r.electionsCount)).toBeGreaterThan(10);
    const eco42 = runSimulation(cohortData, ecoScenario, 1000, { lightMode: true });
    const ecoFacts = extractScenarioSummaryFacts({
      scenario: eco42.scenario,
      activeGovernmentNamePt: eco42.activeGovernment.namePt,
      activeEconomyNamePt: eco42.activeEconomy.namePt,
      metrics: eco42.metrics,
      events: eco42.events,
      civilizationEnded: eco42.civilizationEnded,
      lineageReport: computeLineageReport(eco42.persons, eco42.year),
      decreesAppliedCount: 0,
    })!;
    expect(generateTemplateScenarioSummary(ecoFacts)).toContain('eleições realizadas');

    // Verify severe contraction penalty on aging_tech when < 50% pop
    const agingPop = med(techAging, (r) => r.last.population);
    if (agingPop > 0 && agingPop < 50) {
      expect(med(techAging, (r) => r.score)).toBeLessThan(med(techBal, (r) => r.score));
    }

    console.info(
      '[Pacote2 1000y, mediana de 5 sementes]',
      [techBal, techAging, comm, theo, olig, eco].map((rows) => ({
        id: rows[0]!.id,
        pop: med(rows, (r) => r.last.population),
        gdpCap: Math.round(med(rows, (r) => r.last.gdpPerCapita)),
        gini: med(rows, (r) => r.last.incomeGini).toFixed(2),
        score: med(rows, (r) => r.score),
      }))
    );
  }, 300_000);

  it('validates indexed income brackets, starvation mortality isolation, and singular 1 moradia disaster text', () => {
    // Indexed bracket scales with costIndex
    expect(classifyIncomeBracket(3000, 1)).toBe('middle');
    expect(classifyIncomeBracket(3000, 5)).toBe('extreme');

    // Starvation mortality should not be neutralized by medical/tech discount
    const state = createSimulation(cohortData, buildStateCapitalismTechScenario('balanced'));
    state.city.medicalMortalityMultiplier = 0.35;
    state.city.technology = 25;
    const noEvents = {
      foodMultiplier: 1,
      mortalityMultiplier: 1,
      productionMultiplier: 1,
      unemploymentShock: 0,
      stressAdd: 0,
    };
    const fedDeath = computeAnnualDeathProbability(40, 60, 0, state.city, noEvents, 0.3, 1);
    const starvingDeath = computeAnnualDeathProbability(40, 60, 0.65, state.city, noEvents, 0.3, 1);
    expect(starvingDeath).toBeGreaterThan(fedDeath + 0.06);

    // Singular "1 moradia" on natural_disaster when housingLoss === 1
    state.city.districts.center.housingCapacity = 10; // floor(10 * 0.12) = 1
    const disasterLogs: ReturnType<typeof runSimulation>['events'] = [];
    processGlobalEvents(
      5,
      {
        drought: 0,
        pandemic: 0,
        economic_crisis: 0,
        tech_boom: 0,
        medical_advance: 0,
        natural_disaster: 0,
      },
      [{ year: 5, type: 'natural_disaster', targetDistrict: 'center' }],
      [],
      state.city,
      state.persons,
      state.activeGovernment,
      0.7,
      disasterLogs,
      new SeededPRNG(7)
    );
    expect(disasterLogs[0]?.descriptionPt).toContain('perda de 1 moradia ');
    expect(disasterLogs[0]?.descriptionPt).not.toContain('1 moradias');
  });

  it('validates Mini-Pacote #2.1 across 1,000y Communism, Totalitarian, Right Populism, and verbal agreement', () => {
    const runCompact = (presetId: 'utopian_communism' | 'totalitarian_dictatorship' | 'right_populism') => {
      const scenario = createScenario({
        ...SCENARIO_PRESETS[presetId]!,
        durationYears: 1000,
        seed: 42,
      });
      // Rodada P: uma linha por semente; as asserções usam a mediana de 20 sementes, mesmos limites.
      return runAcrossSeeds(scenario, 1000, LONG_CALIBRATION_SEEDS).map((state) => compactRow(presetId, state));
    };
    const compactRow = (
      presetId: 'utopian_communism' | 'totalitarian_dictatorship' | 'right_populism',
      state: ReturnType<typeof runSimulation>
    ) => {
      const last = state.metrics[state.metrics.length - 1]!;
      const scoreResult = computeScenarioScore(state.metrics, state.events);
      const instPillar = scoreResult.pillars.find((p) => p.key === 'institutions')!.score;
      const firstChangeYear =
        state.events.find((e) => e.type === 'regime_change')?.year ?? state.year;
      const regimeMetrics = state.metrics.filter((m) => m.year <= firstChangeYear);
      const regimeEvents = state.events.filter((e) => e.year <= firstChangeYear);
      const regimeScore = computeScenarioScore(regimeMetrics, regimeEvents);
      const regimeInstPillar = regimeScore.pillars.find((p) => p.key === 'institutions')!.score;
      return {
        id: presetId,
        pop: last.population,
        authority: last.meanValues.authority,
        tradition: last.meanValues.tradition,
        collectivism: last.meanValues.collectivism,
        religiosity: last.meanReligiosity,
        polarizationPct: Math.round(last.politicalSpectrum.polarizationIndex * 100),
        maxPopulistPolarizationPct: Math.round(
          Math.max(
            ...state.metrics
              .filter((m) => m.governmentId === presetId)
              .map((m) => m.politicalSpectrum.polarizationIndex)
          ) * 100
        ),
        instPillar,
        overallScore: scoreResult.overall,
        regimeInstPillar,
        regimeOverallScore: regimeScore.overall,
        grade: scoreResult.gradeLabelPt,
        stayedOriginal: state.activeGovernment.id === presetId,
        regimeChanges: state.events.filter((e) => e.type === 'regime_change').length,
      };
    };

    const comm = runCompact('utopian_communism');
    const tot = runCompact('totalitarian_dictatorship');
    const popR = runCompact('right_populism');
    type CRow = (typeof comm)[number];
    const med = (rows: CRow[], f: (r: CRow) => number) => medianOf(rows, f);

    console.info('[MiniPacote2.1 1000y, 20 sementes]', [comm, tot, popR].map((rows) => rows.map((r) => ({ id: r.id, pop: r.pop, score: r.overallScore }))));

    // 1. Utopian Communism should NOT drift into +0.93 authoritarianism / 87% religiosity
    expect(med(comm, (r) => r.authority)).toBeLessThan(0.25);
    expect(med(comm, (r) => r.religiosity)).toBeLessThan(0.5);

    // 2. Totalitarian dictatorship should NOT receive "Bom (B)" or beat Utopian Communism
    // (per seed: the original regime's own pillar/score if it stayed, otherwise the stretch before the first change)
    for (const r of tot) {
      if (!r.stayedOriginal) expect(r.regimeChanges).toBeGreaterThanOrEqual(1);
    }
    expect(med(tot, (r) => (r.stayedOriginal ? r.instPillar : r.regimeInstPillar))).toBeLessThan(3.5);
    expect(med(tot, (r) => (r.stayedOriginal ? r.overallScore : r.regimeOverallScore))).toBeLessThan(6.5);
    expect(med(tot, (r) => r.overallScore)).toBeLessThan(med(comm, (r) => r.overallScore));

    // 3. Right Populism sustains genuine bipolar polarization while populist instead of 4% homogeneity
    expect(med(popR, (r) => r.maxPopulistPolarizationPct)).toBeGreaterThanOrEqual(18);

    // 4. Narrative verbal agreement ("ocorreu 1 mudança" vs "ocorreram 2 mudanças")
    const sim = runSimulation(
      cohortData,
      createScenario({ ...SCENARIO_PRESETS.baseline!, durationYears: 10, seed: 42 }),
      10
    );
    const baseFacts = extractScenarioSummaryFacts({
      scenario: sim.scenario,
      activeGovernmentNamePt: sim.activeGovernment.namePt,
      activeEconomyNamePt: sim.activeEconomy.namePt,
      metrics: sim.metrics,
      events: sim.events,
      civilizationEnded: false,
      lineageReport: computeLineageReport(sim.persons, sim.year),
      decreesAppliedCount: 0,
    })!;
    expect(
      generateTemplateScenarioSummary({ ...baseFacts, regimeChangesCount: 1 })
    ).toContain('ocorreu 1 mudança de regime');
    expect(
      generateTemplateScenarioSummary({ ...baseFacts, regimeChangesCount: 2 })
    ).toContain('ocorreram 2 mudanças de regime');
  }, 60000);

  it('validates Pacote #3 structural refinements: OECD hybrid poverty, regime econ alignment, job ceiling, env equilibrium & totalitarian price/legit', () => {
    // 1. Hybrid OECD + deprivation classification preserves backwards compatibility while capturing relative poverty & deprivation
    expect(classifyIncomeBracket(50_000, 1, 0, { homeless: true })).toBe('extreme');
    expect(classifyIncomeBracket(50_000, 1, 0, { hunger: 0.4 })).toBe('extreme');
    expect(classifyIncomeBracket(40_000, 1, 200_000)).toBe('extreme');
    expect(classifyIncomeBracket(80_000, 1, 200_000)).toBe('moderate');
    expect(classifyIncomeBracket(250_000, 1, 200_000)).toBe('middle');
    expect(classifyIncomeBracket(400_000, 1, 200_000)).toBe('high');

    // 2. Ideological regime rupture aligns incompatible economic module
    expect(alignEconomyForGovernment('left_populism', ECONOMY_PRESETS.free_market).id).toBe('mixed_economy');
    expect(alignEconomyForGovernment('right_populism', ECONOMY_PRESETS.central_planning).id).toBe('free_market');
    expect(alignEconomyForGovernment('technocracy', ECONOMY_PRESETS.central_planning).id).toBe('state_capitalism');
    expect(alignEconomyForGovernment('communitarianism', ECONOMY_PRESETS.crony_extractivism).id).toBe('cooperativism');

    // 3. 1,000-year Seed 42 benchmark across the 5 target scenarios
    const presetIds = [
      'oligarchy_extractivist',
      'right_populism',
      'totalitarian_dictatorship',
      'eco_democracy_arid',
      'utopian_communism',
    ] as const;

    type Row3 = {
      id: string;
      pop: number;
      gdpCap: number;
      env: number;
      unemp: number;
      informal: number;
      regimeUnempInf: number;
      priceIdx: number;
      regimePriceIdx: number;
      legit: number;
      regimeLegit: number;
      stayedOriginal: boolean;
      score: number;
      brackets: string;
      ext: number;
      mod: number;
      mid: number;
      high: number;
      gov: string;
      econ: string;
      align: string;
    };
    // Pacote K, item 2: uma linha por semente (5 sementes); as asserções usam a mediana.
    const results = new Map<string, Row3[]>();

    for (const id of presetIds) {
      const scenario = createScenario({
        ...SCENARIO_PRESETS[id]!,
        durationYears: 1000,
        seed: 42,
        regimeLocked: true,
      });
      const rows: Row3[] = [];
      for (const state of runAcrossSeeds(scenario, 1000)) {
      const last = state.metrics[state.metrics.length - 1]!;
      const regimeMetrics = state.metrics.filter((m) => m.governmentId === state.metrics[0]!.governmentId);
      const lastWhileRegime = regimeMetrics[regimeMetrics.length - 1] ?? last;
      const meanRegimeLegit =
        regimeMetrics.reduce((s, m) => s + m.legitimacy, 0) / Math.max(1, regimeMetrics.length);
      const score = computeScenarioScore(state.metrics, state.events).overall;
      const b = last.povertyCounts;
      const row = {
        id,
        pop: last.population,
        gdpCap: Math.round(last.gdpPerCapita),
        env: Number(last.environmentHealth.toFixed(1)),
        unemp: Number((last.unemploymentRate * 100).toFixed(1)),
        informal: Number((last.informalShare * 100).toFixed(1)),
        regimeUnempInf: Number(
          ((lastWhileRegime.unemploymentRate + lastWhileRegime.informalShare) * 100).toFixed(1)
        ),
        priceIdx: Number(last.priceIndex.toFixed(2)),
        regimePriceIdx: Number(lastWhileRegime.priceIndex.toFixed(2)),
        legit: Number((last.legitimacy * 100).toFixed(1)),
        regimeLegit: Number((meanRegimeLegit * 100).toFixed(1)),
        stayedOriginal: state.activeGovernment.id === state.metrics[0]!.governmentId,
        score,
        brackets: `${b.extreme}/${b.moderate}/${b.middle}/${b.high}`,
        ext: b.extreme,
        mod: b.moderate,
        mid: b.middle,
        high: b.high,
        gov: state.activeGovernment.namePt,
        econ: state.activeEconomy.namePt,
        align: last.politicalSpectrum.governmentAlignmentPt,
      };
      rows.push(row);
      }
      results.set(id, rows);
    }

    const m3 = (rows: Row3[], f: (r: Row3) => number) => medianOf(rows, f);
    console.info(
      '[Pacote3 1000y, mediana de 5 sementes]',
      [...results.entries()].map(([id, rows]) => ({ id, pop: m3(rows, (r) => r.pop), env: m3(rows, (r) => r.env), legit: m3(rows, (r) => r.legit) }))
    );

    const olig = results.get('oligarchy_extractivist')!;
    const rightPop = results.get('right_populism')!;
    const tot = results.get('totalitarian_dictatorship')!;
    const eco = results.get('eco_democracy_arid')!;
    const comm = results.get('utopian_communism')!;

    for (const rows of results.values()) {
      expect(m3(rows, (r) => r.pop)).toBeGreaterThan(0);
    }

    // Oligarchy sustains structural unemployment + informality and degraded (non-binary) environment
    expect(m3(olig, (r) => r.regimeUnempInf)).toBeGreaterThan(8);
    expect(m3(olig, (r) => r.env)).toBeLessThan(65);

    // Eco-democracy preserves strong environment even in arid climate and beats oligarchy
    expect(m3(eco, (r) => r.env)).toBeGreaterThan(60);
    expect(m3(eco, (r) => r.env)).toBeGreaterThan(m3(olig, (r) => r.env));

    // Totalitarianism respects central-planning price floor and depressed legitimacy
    expect(m3(tot, (r) => r.regimePriceIdx)).toBeGreaterThanOrEqual(0.98);
    expect(m3(tot, (r) => (r.stayedOriginal ? r.legit : r.regimeLegit))).toBeLessThan(55);

    // Relative OECD brackets prevent 100% High collapse in unequal/developed 1000y runs
    expect(m3(rightPop, (r) => r.ext + r.mod + r.mid)).toBeGreaterThan(0);
    expect(m3(comm, (r) => r.pop)).toBeGreaterThan(0);
  }, 300_000);

  it('validates Pacote #4: biome soil cap, green stationary safeguard, education/secular balance & urban density over 200y/1000y', () => {
    // Pacote K, item 2: mediana de 5 sementes (CALIBRATION_SEEDS) em cada comparação, mesmos limites.
    const at = (scenario: ReturnType<typeof createScenario>, years: number) =>
      runAcrossSeeds(scenario, years).map((st) => st.metrics[Math.min(years, st.metrics.length - 1)]!);
    type M = ReturnType<typeof at>[number];
    const md = (rows: M[], f: (m: M) => number) => medianOf(rows, f);
    const aridGreen = at(createScenario({ ...SCENARIO_PRESETS.eco_democracy_arid!, seed: 42, durationYears: 200 }), 200);
    const balGreen = at(
      createScenario({
        ...SCENARIO_PRESETS.eco_democracy_arid!,
        id: 'eco_bal_200',
        environmentId: 'balanced',
        seed: 42,
        durationYears: 200,
      }),
      200
    );
    const aridMkt = at(
      createScenario({
        ...SCENARIO_PRESETS.eco_democracy_arid!,
        id: 'eco_arid_mkt_200',
        economy: ECONOMY_PRESETS.free_market,
        seed: 42,
        durationYears: 200,
      }),
      200
    );

    // Test A: biome soil cap & arid mitigation under Cobb-Douglas GDP without turning desert into 91-99% paradise
    expect(md(aridGreen, (m) => m.soilFertility)).toBeLessThanOrEqual(0.95);
    expect(md(aridGreen, (m) => m.environmentHealth)).toBeGreaterThanOrEqual(64);
    expect(md(aridGreen, (m) => m.environmentHealth)).toBeLessThanOrEqual(86);
    expect(md(aridGreen, (m) => m.environmentHealth)).toBeLessThan(md(balGreen, (m) => m.environmentHealth));

    // Test B: stationary green economy has lower GDP, lower stress, and higher envHealth than free_market
    expect(md(aridGreen, (m) => m.gdpPerCapita)).toBeLessThan(md(aridMkt, (m) => m.gdpPerCapita));
    expect(md(aridGreen, (m) => m.avgStress)).toBeLessThan(md(aridMkt, (m) => m.avgStress));
    expect(md(aridGreen, (m) => m.environmentHealth)).toBeGreaterThan(md(aridMkt, (m) => m.environmentHealth));

    // Test C: higher education advances beyond 2.59 and secular share remains balanced
    expect(md(aridGreen, (m) => m.avgEducation)).toBeGreaterThan(2.65);

    // 1000-year regression check for Eco-Democracy and Right Populism
    const eco1000 = at(
      createScenario({ ...SCENARIO_PRESETS.eco_democracy_arid!, seed: 42, durationYears: 1000, regimeLocked: true }),
      1000
    );
    expect(md(eco1000, (m) => m.population)).toBeGreaterThan(0);
    const secShare = (m: M) => m.religionCounts['sem religião'] / Math.max(1, m.population);
    expect(md(eco1000, secShare)).toBeGreaterThan(0.35);
    expect(md(eco1000, secShare)).toBeLessThan(0.75);
    expect(md(eco1000, (m) => m.povertyCounts.extreme)).toBeLessThanOrEqual(5);

    const rp1000 = at(
      createScenario({ ...SCENARIO_PRESETS.right_populism!, seed: 42, durationYears: 1000, regimeLocked: true }),
      1000
    );
    // M-01: o populismo agora fica no poder (regime fixo); faixa de calibração ampliada (ver DECISOES.md)
    expect(md(rp1000, (m) => m.population)).toBeGreaterThan(800);
    expect(md(rp1000, (m) => m.population)).toBeLessThan(3500);
    expect(md(rp1000, (m) => m.homelessCount / Math.max(1, m.population))).toBeLessThan(0.05);
  }, 300_000);

  it('validates Pacote #5: Year 0->1 continuity, smooth TFR transition, persistent early poverty, price equilibrium & pluralist polarization', () => {
    const base100 = runSimulation(
      cohortData,
      createScenario({ ...SCENARIO_PRESETS.baseline!, seed: 42, durationYears: 100 }),
      100,
      { lightMode: true }
    );
    const eco100 = runSimulation(
      cohortData,
      createScenario({ ...SCENARIO_PRESETS.eco_democracy_arid!, seed: 42, durationYears: 100 }),
      100,
      { lightMode: true }
    );
    const mkt10 = runSimulation(
      cohortData,
      createScenario({ ...SCENARIO_PRESETS.free_market_minarchist!, seed: 42, durationYears: 10 }),
      10,
      { lightMode: true }
    );
    const olig5 = runSimulation(
      cohortData,
      createScenario({ ...SCENARIO_PRESETS.oligarchy_extractivist!, seed: 42, durationYears: 5 }),
      5,
      { lightMode: true }
    );
    const rp100 = runSimulation(
      cohortData,
      createScenario({ ...SCENARIO_PRESETS.right_populism!, seed: 42, durationYears: 100, regimeLocked: true }),
      100,
      { lightMode: true }
    );

    // Year 0 realistic moderate poverty & smooth Year 0->1 GDP and TFR continuity
    const b0 = base100.metrics[0]!;
    const b1 = base100.metrics[1]!;
    expect(b0.povertyCounts.moderate).toBeGreaterThan(0);
    expect(b1.gdpPerCapita / b0.gdpPerCapita).toBeGreaterThan(0.85);
    expect(b1.gdpPerCapita / b0.gdpPerCapita).toBeLessThan(1.15);
    expect(b1.totalFertilityRate / b0.totalFertilityRate).toBeGreaterThan(0.75);
    expect(base100.metrics[5]!.povertyCounts.extreme).toBeGreaterThan(0);
    expect(mkt10.metrics[5]!.povertyCounts.extreme).toBeGreaterThan(0);
    expect(base100.metrics[100]!.priceIndex).toBeGreaterThan(0.8);
    expect(base100.metrics[100]!.priceIndex).toBeLessThan(1.2);

    // Eco-democracy arid Year 1 continuous GDP & zero famine + pluralist polarization separation vs populism
    expect(eco100.metrics[1]!.gdpPerCapita / eco100.metrics[0]!.gdpPerCapita).toBeGreaterThan(0.85);
    expect(eco100.metrics[1]!.gdpPerCapita / eco100.metrics[0]!.gdpPerCapita).toBeLessThan(1.15);
    expect(eco100.metrics[1]!.avgHunger).toBeLessThan(0.05);
    expect(olig5.metrics[1]!.gdpPerCapita / olig5.metrics[0]!.gdpPerCapita).toBeGreaterThan(0.85);
    expect(olig5.metrics[1]!.gdpPerCapita / olig5.metrics[0]!.gdpPerCapita).toBeLessThan(1.15);

    const ecoPol100 = eco100.metrics[100]!.politicalSpectrum.polarizationIndex;
    const basePol100 = base100.metrics[100]!.politicalSpectrum.polarizationIndex;
    const rpPol100 = rp100.metrics[100]!.politicalSpectrum.polarizationIndex;
    expect(ecoPol100).toBeGreaterThan(0.06);
    expect(basePol100).toBeGreaterThan(0.06);
    expect(rpPol100).toBeGreaterThan(ecoPol100 + 0.08);
  });

  it('validates Pacote #5.1: stateless rule-of-law penalty, anarchy realignment, Critical (E) score & genuine catastrophe extinction', () => {
    // 1) Market economies without rule of law lose formal jobs & productivity (never $200k utopia)
    // Pacote K, item 2: mediana de 5 sementes (CALIBRATION_SEEDS), mesmos limites.
    const statelessRows = runAcrossSeeds(
      createScenario({
        ...SCENARIO_PRESETS.anarchy!,
        regimeLocked: true,
        economy: { ...ECONOMY_PRESETS.free_market },
        environmentId: 'arid_climate',
        seed: 42,
        durationYears: 150,
      }),
      150
    ).map((statelessMarket) => {
      const smLast = statelessMarket.metrics[statelessMarket.metrics.length - 1]!;
      const smPeakInformalOrUnemp = Math.max(
        ...statelessMarket.metrics
          .filter((m) => m.population >= 10)
          .map((m) => m.unemploymentRate + m.informalShare)
      );
      const smAnarchySlice = statelessMarket.metrics
        .filter((m) => m.governmentId === 'anarchy' && m.population >= 10)
        .slice(-20);
      const smAvgInformalOrUnemp =
        smAnarchySlice.length > 0
          ? smAnarchySlice.reduce((s, m) => s + m.unemploymentRate + m.informalShare, 0) /
            smAnarchySlice.length
          : smLast.unemploymentRate + smLast.informalShare;
      return {
        gdpPerCapita: smLast.gdpPerCapita,
        peak: smPeakInformalOrUnemp,
        collapsedOrInformal: smLast.population < 25 || smAvgInformalOrUnemp > 0.35 ? 1 : 0,
      };
    });
    expect(medianOf(statelessRows, (r) => r.gdpPerCapita)).toBeLessThan(30000);
    expect(medianOf(statelessRows, (r) => r.peak)).toBeGreaterThan(0.35);
    expect(medianOf(statelessRows, (r) => r.collapsedOrInformal)).toBe(1);

    // 2) Anarchy transition realigns crony/state/central economies to gift_economy and religious policy to secular
    expect(alignEconomyForGovernment('anarchy', ECONOMY_PRESETS.crony_extractivism).id).toBe('gift_economy');
    expect(alignEconomyForGovernment('anarchy', ECONOMY_PRESETS.state_capitalism).id).toBe('gift_economy');
    expect(alignEconomyForGovernment('anarchy', ECONOMY_PRESETS.central_planning).id).toBe('gift_economy');

    const collapsedDictatorship = runSimulation(
      cohortData,
      createScenario({
        ...SCENARIO_PRESETS.totalitarian_dictatorship!,
        economy: { ...ECONOMY_PRESETS.crony_extractivism },
        religiousPolicy: { ...RELIGIOUS_POLICY_PRESETS.theocratic_christian },
        environmentId: 'arid_climate',
        seed: 5,
        durationYears: 25,
        challenges: [
          createScheduledChallenge('solar_winter', {
            announceYear: 5,
            targetYear: 6,
            durationYears: 10,
            severity: 1.5,
          }),
        ],
      }),
      25,
      { lightMode: true }
    );
    expect(collapsedDictatorship.activeGovernment.id).toBe('anarchy');
    expect(collapsedDictatorship.activeEconomy.id).toBe('gift_economy');
    expect(collapsedDictatorship.activeReligionPolicy.id).toBe('secular');
    expect(collapsedDictatorship.activeReligionPolicy.officialReligion).toBeNull();

    // 3) Prolonged Anarchy + Arid settles in Crítico (E) (< 3.5) with devout-tradition consistency
    // Pacote K, item 2: mediana de 5 sementes (CALIBRATION_SEEDS), mesmos limites.
    const anarchyRows = runAcrossSeeds(
      createScenario({
        ...SCENARIO_PRESETS.anarchy!,
        regimeLocked: true,
        environmentId: 'arid_climate',
        seed: 42,
        durationYears: 500,
      }),
      500
    ).map((anarchyArid500) => {
      const living = anarchyArid500.persons.filter((p) => p.alive);
      const lastAlive =
        living.length > 0 ? null : [...anarchyArid500.metrics].reverse().find((m) => m.population > 0);
      return {
        score: computeScenarioScore(anarchyArid500.metrics, anarchyArid500.events).overall,
        meanRelig: lastAlive
          ? lastAlive.meanReligiosity
          : living.reduce((s, p) => s + p.religiosity, 0) / Math.max(1, living.length),
        meanTrad: lastAlive
          ? lastAlive.meanValues.tradition
          : living.reduce((s, p) => s + p.values.tradition, 0) / Math.max(1, living.length),
      };
    });
    const anarchyScore = medianOf(anarchyRows, (r) => r.score);
    expect(anarchyScore).toBeLessThan(3.5);
    expect(gradeLabelForScore(anarchyScore)).toBe('Crítico (E)');
    expect(medianOf(anarchyRows, (r) => r.meanRelig)).toBeGreaterThan(0.7);
    // M-02: valores com ruído geracional e sem convergência forte; a faixa acomoda o ruído (ver DECISOES.md)
    expect(medianOf(anarchyRows, (r) => r.meanTrad)).toBeGreaterThan(-0.25);

    // 4) No artificial small-population fertility rescue: famine collapses fertility toward 0 -> extinction,
    // and carrying capacity K is bounded by min(food / need, housing * avgHouseholdSize)
    const sampleBase = runSimulation(
      cohortData,
      createScenario({ ...SCENARIO_PRESETS.baseline!, seed: 42 }),
      0
    );
    const sampleWoman = sampleBase.persons.find(
      (p) => p.sex === 'F' && -p.birthYear >= 20 && -p.birthYear <= 35
    )!;
    expect(
      computeFertilityFactor(
        { ...sampleWoman, hunger: 0.95, health: 10 },
        10000,
        1.0,
        GOVERNMENT_PRESETS.anarchy
      )
    ).toBeLessThan(0.15);
    const kBase = computeCarryingCapacity(
      0,
      sampleBase.city,
      sampleBase.households,
      sampleBase.persons
    );
    expect(kBase.carryingCapacityK).toBe(
      Math.min(kBase.foodCapacity, kBase.housingCapacityPeople)
    );

    const extinctionRun = runSimulation(
      cohortData,
      createScenario({
        ...SCENARIO_PRESETS.anarchy!,
        regimeLocked: true,
        environmentId: 'arid_climate',
        seed: 42,
        durationYears: 120,
        challenges: [
          createScheduledChallenge('solar_winter', {
            announceYear: 5,
            targetYear: 6,
            durationYears: 80,
            severity: 2.0,
          }),
          createScheduledChallenge('meteor_impact', {
            announceYear: 10,
            targetYear: 12,
            severity: 2.0,
          }),
          createScheduledChallenge('meteor_impact', {
            announceYear: 22,
            targetYear: 24,
            severity: 2.0,
          }),
        ],
      }),
      120,
      { lightMode: true }
    );
    expect(extinctionRun.civilizationEnded).toBe(true);
    expect(extinctionRun.metrics[extinctionRun.metrics.length - 1]!.population).toBe(0);
    expect(computeScenarioScore(extinctionRun.metrics, extinctionRun.events).overall).toBeLessThanOrEqual(
      1.5
    );
  });

  it('validates Pacote #6: aging-tech survival, carry-over reserves, progressive equity, democratic GDP edge, unfunded bed decay & underground religion floor', () => {
    const horizon = 500;
    // Pacote K, item 2: cada preset roda nas 5 sementes de CALIBRATION_SEEDS (a primeira é a 42) e as
    // faixas usam a mediana, com os mesmos limites. O tratamento da extinção vale para cada semente.
    const runPreset500 = (
      id: keyof typeof SCENARIO_PRESETS,
      envOverride?: 'aging_tech',
      seeds: readonly number[] = CALIBRATION_SEEDS
    ) =>
      runAcrossSeeds(
        createScenario({
          ...SCENARIO_PRESETS[id]!,
          ...(envOverride ? { environmentId: envOverride } : {}),
          seed: 42,
          durationYears: horizon,
          regimeLocked: true,
        }),
        horizon,
        seeds
      );
    type St = ReturnType<typeof runPreset500>[number];
    const at = (st: St, year: number) => st.metrics[Math.min(year, st.metrics.length - 1)]!;
    const md = (runs: St[], f: (st: St) => number) => medianOf(runs, f);

    // 1) Rich low-fertility aging societies avoid premature first-century collapse
    const techBal = runPreset500('technocracy');
    const stateCapTech = runPreset500('state_capitalism_tech');
    const socDemAging = runPreset500('social_democracy', 'aging_tech');
    expect(md(techBal, (st) => at(st, horizon).population)).toBeGreaterThanOrEqual(50);
    for (const runs of [stateCapTech, socDemAging]) {
      expect(md(runs, (st) => at(st, 100).population)).toBeGreaterThanOrEqual(30);
      for (const st of runs) {
        const last = st.metrics[st.metrics.length - 1]!;
        if (st.civilizationEnded) {
          expect(last.population).toBe(0);
          expect(st.endYear).toBe(last.year);
        }
      }
      // A cláusula "quem sobrevive tem 30 ou mais no Ano 500" passava só porque a semente 42 se extinguia.
      // Na mediana de 5 sementes ela falha; virou teste-alvo do Pacote K, item 5, em refinementTargets.test.ts.
    }

    // 2) Carry-over fractional reserves allow zero-tax communal reserves to educate citizens realistically under M-13
    // Rodada P: 20 sementes, mesmos limites; a escolaridade é bimodal (armadilha fiscal da educação).
    const utopia = runPreset500('utopian_communism', undefined, LONG_CALIBRATION_SEEDS);
    expect(md(utopia, (st) => at(st, horizon).avgEducation)).toBeGreaterThanOrEqual(2.65);
    expect(md(utopia, (st) => at(st, horizon).avgEducation)).toBeLessThanOrEqual(4.8);

    // 3) Progressive taxation, pensions & cooperativism compress inequality cleanly
    const socDem = runPreset500('social_democracy');
    const comm = runPreset500('communitarianism');
    const freeMkt = runPreset500('free_market_minarchist');
    const leftPop = runPreset500('left_populism');
    const gini = (st: St) => at(st, horizon).incomeGini;
    expect(md(socDem, gini)).toBeLessThan(0.36);
    expect(md(comm, gini)).toBeLessThan(md(freeMkt, gini));
    expect(md(leftPop, gini)).toBeLessThan(0.55);

    // 4) Open democracies surpass corrupt/repressive dictatorships & monarchies in long-run GDP/cap
    const base = runPreset500('baseline');
    const totDict = runPreset500('totalitarian_dictatorship');
    const milDict = runPreset500('military_dictatorship');
    const gdp = (st: St) => at(st, horizon).gdpPerCapita;
    // Pacote K (D-27): o PIB per capita do baseline no Ano 500 é bimodal (armadilha de tecnologia 10 contra 16 em
    // cerca de 1 de cada 6 sementes), e as sementes 1 a 4 caem quase todas no modo baixo. Esta comparação entre
    // cenários usa as 20 sementes do ranking (MIN_SEEDS_FOR_RANKING), com o mesmo limite.
    const base20 = runPreset500('baseline', undefined, RANKING_SEEDS);
    const absMon20 = runPreset500('absolute_monarchy', undefined, RANKING_SEEDS);
    expect(md(base20, gdp)).toBeGreaterThan(md(absMon20, gdp));
    expect(md(socDem, gdp)).toBeGreaterThan(md(totDict, gdp));
    // Per seed pair: compare at the military regime's first change (or the horizon), as before.
    const milGap = socDem.map((sd, k) => {
      const mil = milDict[k]!;
      const milTransitionIdx = mil.events.find((e) => e.type === 'regime_change')?.year ?? horizon;
      const year = Math.min(horizon, Math.max(10, milTransitionIdx));
      return at(sd, year).gdpPerCapita - at(mil, year).gdpPerCapita;
    });
    expect(median(milGap)).toBeGreaterThan(0);

    // 5) Unfunded hospital beds decay toward community floor and curb artificial longevity
    const anarchyFmArid = runAcrossSeeds(
      createScenario({
        ...SCENARIO_PRESETS.anarchy!,
        regimeLocked: true,
        id: 'test_anarchy_fm_arid',
        economy: { ...ECONOMY_PRESETS.free_market },
        environmentId: 'arid_climate',
        seed: 42,
        durationYears: horizon,
      }),
      horizon
    );
    const lastAlive = (st: St) =>
      [...st.metrics].reverse().find((m) => m.population > 0) ?? st.metrics[st.metrics.length - 1]!;
    expect(md(anarchyFmArid, (st) => st.city.healthBeds)).toBeLessThanOrEqual(5);
    expect(md(anarchyFmArid, (st) => lastAlive(st).lifeExpectancy)).toBeLessThan(78);

    // 6) State atheism preserves a small resilient underground religious minority (~5-12%)
    const religiousShare = (st: St) => {
      const m = at(st, horizon);
      return (m.population - (m.religionCounts['sem religião'] ?? 0)) / Math.max(1, m.population);
    };
    expect(md(totDict, religiousShare)).toBeGreaterThan(0.03);
    expect(md(totDict, religiousShare)).toBeLessThan(0.16);

    // 7) Year 0->1 continuity holds without jump & lightMode matches standard mode bit-for-bit
    const base42 = base[0]!;
    expect(base42.metrics[1]!.gdpPerCapita / base42.metrics[0]!.gdpPerCapita).toBeGreaterThan(0.95);
    expect(base42.metrics[1]!.gdpPerCapita / base42.metrics[0]!.gdpPerCapita).toBeLessThan(1.05);
    const stdShort = runSimulation(
      cohortData,
      createScenario({ ...SCENARIO_PRESETS.social_democracy!, seed: 42, durationYears: 40 }),
      40
    );
    const lightShort = runSimulation(
      cohortData,
      createScenario({ ...SCENARIO_PRESETS.social_democracy!, seed: 42, durationYears: 40 }),
      40,
      { lightMode: true }
    );
    expect(lightShort.prngState).toBe(stdShort.prngState);
    expect(lightShort.metrics[40]!.incomeGini).toBe(stdShort.metrics[40]!.incomeGini);
    expect(computeScenarioScore(lightShort.metrics, lightShort.events).overall).toBe(
      computeScenarioScore(stdShort.metrics, stdShort.events).overall
    );
  }, 15000);
});
