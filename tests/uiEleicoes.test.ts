// Eleições na Crônica: parte dos votos e derrota do governo vêm dos metadados do evento.
import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import { runSimulation } from '../src/engine/simulation';
import type { SimulationEvent } from '../src/engine/types';
import { SCENARIO_PRESETS } from '../src/scenarios/presets';
import { buildTimelineMarks, classifyChronicleEvent, classifyEvent, electionDetail } from '../src/ui/utils/eventMarks';

const state = runSimulation(
  rawData as RawHumanityData,
  { ...SCENARIO_PRESETS.baseline!, seed: 42, durationYears: 60 },
  60,
  { lightMode: true }
);
const elections = state.events.filter((e) => e.type === 'election');

describe('Interface: eleições (voteShare e incumbentLost)', () => {
  it('o motor registra eleições no baseline', () => {
    expect(elections.length).toBeGreaterThan(2);
  });

  it('lê a parte dos votos e a derrota do governo dos metadados', () => {
    for (const e of elections) {
      const d = electionDetail(e)!;
      expect(d.voteShare).not.toBeNull();
      expect(d.voteShare!).toBeGreaterThan(0);
      expect(d.voteShare!).toBeLessThanOrEqual(100);
      expect(d.incumbentLost).toBe(e.metadata?.incumbentLost === true);
    }
  });

  it('eleição entra na Crônica, mas não vira marca na linha do tempo', () => {
    const e = elections[0]!;
    expect(classifyEvent(e)).toBeNull();
    expect(classifyChronicleEvent(e)?.labelPt).toBe('Eleição');
    expect(buildTimelineMarks(elections, 60)).toEqual([]);
  });

  it('evento sem metadados não quebra e devolve null fora de eleição', () => {
    const bare = { year: 5, type: 'election', descriptionPt: 'x' } as SimulationEvent;
    expect(electionDetail(bare)).toEqual({ voteShare: null, incumbentLost: false, candidates: null });
    expect(electionDetail({ year: 5, type: 'regime_change', descriptionPt: 'x' } as SimulationEvent)).toBeNull();
  });
});
