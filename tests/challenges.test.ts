import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import {
  CHALLENGE_ORDER,
  createScheduledChallenge,
  getChallengePrivatePrepLabels,
  processChallengesStep,
} from '../src/engine/challenges';
import { createSimulation, exportSimulationJSON, runSimulation } from '../src/engine/simulation';
import { createWorkerHandler } from '../src/engine/simulation.worker';
import {
  BASELINE_SCENARIO,
  SCENARIO_PRESETS,
  createScenario,
} from '../src/scenarios/presets';
import { buildScenarioFullReport } from '../src/ui/narrative/reportBuilder';
import { parseImportedScenarioJson } from '../src/ui/utils/scenarioIO';

const cohortData = rawData as RawHumanityData;

describe('Society Challenges & Citizen Behavior System', () => {
  it('uses zero Math.random in challenges engine and preserves strict zero-challenge determinism', () => {
    const filePath = path.resolve(process.cwd(), 'src/engine/challenges.ts');
    const source = fs.readFileSync(filePath, 'utf8');
    expect(source).not.toContain('Math.random');

    const runA = runSimulation(cohortData, BASELINE_SCENARIO, 30);
    const runB = runSimulation(
      cohortData,
      createScenario({ ...BASELINE_SCENARIO, challenges: [] }),
      30
    );
    expect(runA.metrics).toEqual(runB.metrics);
    expect(runA.events).toEqual(runB.events);
  });

  it('triggers meteor warning, citizen stances, regime differentiation, and clean resolution', () => {
    const meteor = createScheduledChallenge('meteor_impact', {
      announceYear: 5,
      targetYear: 20,
      severity: 1.0,
    });

    const techState = runSimulation(
      cohortData,
      createScenario({
        ...SCENARIO_PRESETS.state_capitalism_tech!,
        seed: 42,
        durationYears: 25,
        challenges: [meteor],
      }),
      25
    );

    const anarchyState = runSimulation(
      cohortData,
      createScenario({
        ...SCENARIO_PRESETS.anarchy!,
        seed: 42,
        durationYears: 25,
        challenges: [meteor],
      }),
      25
    );

    // Warning phase check at Year 12
    const techY12 = techState.metrics[12]!;
    expect(techY12.activeChallenges).toHaveLength(1);
    const chY12 = techY12.activeChallenges[0]!;
    expect(chY12.phase).toBe('warning');
    const stanceTotal = Object.values(chY12.stanceCounts).reduce((a, b) => a + b, 0);
    expect(stanceTotal).toBeGreaterThan(20);

    // Snapshots record citizen stances during active warning
    const snapY12 = techState.snapshotsByYear[12]!;
    expect(snapY12.some((s) => s.challengeStance !== undefined)).toBe(true);

    // Impact at Year 20 & resolution by Year 21
    const techImpact = techState.metrics[20]!.activeChallenges[0]!;
    const anarchyImpact = anarchyState.metrics[20]!.activeChallenges[0]!;
    expect(techImpact.phase).toBe('active');
    expect(techImpact.outcome).toBeDefined();
    expect(techImpact.collectiveProgress).toBeGreaterThanOrEqual(anarchyImpact.collectiveProgress);

    const techResolved = techState.metrics[22]!.activeChallenges[0]!;
    expect(techResolved.phase).toBe('resolved');

    // Full report picks up challengesSummary and 'Desafio' milestone
    const report = buildScenarioFullReport({
      scenario: techState.scenario,
      activeGovernmentNamePt: techState.activeGovernment.namePt,
      activeEconomyNamePt: techState.activeEconomy.namePt,
      metrics: techState.metrics,
      events: techState.events,
      civilizationEnded: techState.civilizationEnded,
      lineageReport: null,
      decreesAppliedCount: 0,
    });
    expect(report).not.toBeNull();
    expect(report!.challengesSummary).toHaveLength(1);
    expect(report!.timelineMilestones.some((m) => m.categoryPt === 'Desafio')).toBe(true);
  });

  it('runs all 6 challenge types over 30 years with zero NaNs and finite metrics', () => {
    for (const type of CHALLENGE_ORDER) {
      const challenge = createScheduledChallenge(type, {
        announceYear: 5,
        targetYear: 12,
        durationYears: type === 'meteor_impact' ? 1 : 6,
        severity: 1.0,
      });

      const sim = runSimulation(
        cohortData,
        createScenario({
          ...BASELINE_SCENARIO,
          seed: 77,
          durationYears: 30,
          challenges: [challenge],
        }),
        30
      );

      expect(sim.metrics).toHaveLength(31);
      for (const m of sim.metrics) {
        for (const [k, v] of Object.entries(m)) {
          if (typeof v === 'number') {
            expect(Number.isFinite(v), `${type} had non-finite ${k} at year ${m.year}`).toBe(true);
          }
        }
      }
      const endChallenge = sim.metrics[30]!.activeChallenges[0]!;
      expect(endChallenge.phase).toBe('resolved');
    }
  });

  it('supports worker ADD_CHALLENGE / REMOVE_CHALLENGE and JSON round-trip', () => {
    const worker = createWorkerHandler(cohortData);
    worker({
      id: '1',
      type: 'INIT',
      scenario: { ...BASELINE_SCENARIO, durationYears: 20 },
    });

    const meteor = createScheduledChallenge('meteor_impact', {
      id: 'meteor-test-70',
      announceYear: 10,
      targetYear: 35,
      severity: 1.2,
    });

    const added = worker({ id: '2', type: 'ADD_CHALLENGE', challenge: meteor });
    expect(added.ok && added.type === 'CHALLENGES_UPDATED').toBe(true);
    if (added.ok && added.type === 'CHALLENGES_UPDATED') {
      expect(added.scheduledChallenges).toHaveLength(1);
    }

    // Horizon auto-extended past 20 to cover targetYear 35
    const runRes = worker({ id: '3', type: 'RUN' });
    expect(runRes.ok && runRes.type === 'COMPLETED' ? runRes.payload.year : -1).toBe(35);

    // JSON export -> parse preserves challenges
    const stateRes = worker({ id: '4', type: 'GET_STATE' });
    expect(stateRes.ok && stateRes.type === 'STATE').toBe(true);
    if (stateRes.ok && stateRes.type === 'STATE') {
      const json = exportSimulationJSON(stateRes.state);
      const parsed = parseImportedScenarioJson(json);
      expect(parsed.ok).toBe(true);
      if (parsed.ok) {
        expect(parsed.scenario.challenges).toHaveLength(1);
        expect(parsed.scenario.challenges![0]!.id).toBe('meteor-test-70');
      }
    }

    // Test REMOVE_CHALLENGE on fresh worker before announceYear
    const worker2 = createWorkerHandler(cohortData);
    worker2({ id: 'a', type: 'INIT', scenario: BASELINE_SCENARIO });
    worker2({ id: 'b', type: 'ADD_CHALLENGE', challenge: meteor });
    const removed = worker2({ id: 'c', type: 'REMOVE_CHALLENGE', challengeId: 'meteor-test-70' });
    expect(removed.ok && removed.type === 'CHALLENGES_UPDATED').toBe(true);
    if (removed.ok && removed.type === 'CHALLENGES_UPDATED') {
      expect(removed.scheduledChallenges).toHaveLength(0);
    }
  });

  it('tracks preImpactProgress separately, prevents city_wall auto-aversion without mobilization/protest, damps long warnings, and uses contextual labels', () => {
    const blackout = createScheduledChallenge('tech_blackout', {
      announceYear: 5,
      targetYear: 12,
      durationYears: 8,
    });
    const sim = runSimulation(
      cohortData,
      createScenario({ ...BASELINE_SCENARIO, seed: 42, durationYears: 22, challenges: [blackout] }),
      22
    );
    const chAtImpact = sim.metrics[12]!.activeChallenges[0]!;
    const chAtEnd = sim.metrics[22]!.activeChallenges[0]!;
    expect(chAtImpact.preImpactProgress).toBeGreaterThan(0);
    expect(chAtEnd.preImpactProgress).toBe(chAtImpact.preImpactProgress);
    expect(chAtEnd.collectiveProgress).toBeGreaterThan(chAtEnd.preImpactProgress);

    // city_wall must NOT gain automatic progress or be averted when mobilize + protest === 0%
    const wallSim = createSimulation(cohortData, BASELINE_SCENARIO);
    for (const p of wallSim.persons) {
      p.values.collectivism = -0.9;
      p.values.authority = 0.9;
      p.values.pragmatism = 0.9;
      p.stress = 0;
    }
    const wallChallenge = createScheduledChallenge('city_wall', {
      id: 'wall-passive',
      announceYear: 1,
      targetYear: 1,
      durationYears: 5,
    });
    const wallRes = processChallengesStep({
      year: 1,
      scheduledChallenges: [wallChallenge],
      previousActive: [],
      city: wallSim.city,
      persons: wallSim.persons,
      gov: wallSim.activeGovernment,
      legitimacy: 0.95,
      logs: [],
    });
    const wallState = wallRes.activeChallenges[0]!;
    expect(wallState.stanceCounts.mobilize).toBe(0);
    expect(wallState.stanceCounts.protest).toBe(0);
    expect(wallState.collectiveProgress).toBe(0);
    expect(wallState.outcome).not.toBe('averted');

    // Contextual labels do not show "abrigos privados" for non-physical challenges
    expect(getChallengePrivatePrepLabels('meteor_impact').countLabelPt).toContain('abrigo');
    expect(getChallengePrivatePrepLabels('solar_winter').countLabelPt).toContain('abrigo');
    expect(getChallengePrivatePrepLabels('city_wall').countLabelPt).not.toContain('abrigo');
    expect(getChallengePrivatePrepLabels('money_rain').countLabelPt).not.toContain('abrigo');
    expect(getChallengePrivatePrepLabels('tech_blackout').countLabelPt).not.toContain('abrigo');
    expect(getChallengePrivatePrepLabels('longevity_boom').countLabelPt).not.toContain('abrigo');
  });
});
