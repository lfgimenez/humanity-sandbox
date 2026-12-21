import { describe, expect, it } from 'vitest';
import type { SimulationEvent } from '../src/engine/types';
import { buildTimelineMarks, classifyChronicleEvent, classifyEvent } from '../src/ui/utils/eventMarks';

const approved: SimulationEvent = {
  year: 30,
  type: 'decree',
  descriptionPt: 'Decreto aprovado: Pacto Nacional pela Educação',
  metadata: { decreeId: 'education_pact' },
};
const refused: SimulationEvent = { ...approved, metadata: { decreeId: 'education_pact', refused: true } };
const succession: SimulationEvent = {
  year: 40,
  type: 'decree',
  descriptionPt: 'Sucessão no poder',
  metadata: { subtype: 'succession' },
};

describe('P1-7: decreto aparece na Crônica e na linha do tempo', () => {
  it('decreto aprovado vira marca e entra na Crônica', () => {
    expect(classifyEvent(approved)?.kind).toBe('decree');
    expect(classifyChronicleEvent(approved)?.labelPt).toBe('Decreto');
    expect(buildTimelineMarks([approved], 100)).toHaveLength(1);
  });

  it('decreto recusado e sucessão não viram marca', () => {
    expect(classifyEvent(refused)).toBeNull();
    expect(classifyEvent(succession)).toBeNull();
  });
});
