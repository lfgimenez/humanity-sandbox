import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import { SIMULATION_CONFIG } from '../src/engine/config';
import { runSimulation } from '../src/engine/simulation';
import { SCENARIO_PRESETS } from '../src/scenarios/presets';

// Caso visto no site: Capitalismo de Estado, semente 1, 500 anos. Um habitante sozinho do Ano 369 ao 383,
// com eleições e uma troca de regime no ano da extinção, e a causa "catástrofe ambiental" com ambiente em 96%.
// Depois da P2-18b (política familiar), a semente 1 passou a sobreviver com 23 habitantes. O caso usa a
// semente 3, que se extingue no Ano 423 pelo mesmo caminho. Na rodada P o cenário passou a vir com população
// aberta; o caso continua com a população fechada. As asserções não mudaram.
const st = runSimulation(
  rawData as RawHumanityData,
  { ...SCENARIO_PRESETS.state_capitalism_tech!, seed: 3, durationYears: 500, openPopulation: false },
  500,
  { lightMode: true }
);
const end = st.metrics[st.metrics.length - 1]!;
const popAt = (year: number) => st.metrics.find((m) => m.year === year)?.population ?? 0;

describe('P1-5 e P1-6: extinção', () => {
  it('a história termina em extinção', () => {
    expect(end.population).toBe(0);
  });

  it('P1-5: a causa é o colapso demográfico, não uma catástrofe ambiental', () => {
    expect(st.endCause ?? '').toMatch(/^Colapso demográfico/);
    expect(st.endCause ?? '').not.toMatch(/ambienta/);
  });

  it('P1-6: sem eleição nem troca de regime com menos adultos que o mínimo', () => {
    const min = SIMULATION_CONFIG.politics.minAdultsForPolitics;
    const political = st.events.filter((e) => e.type === 'election' || e.type === 'regime_change');
    const tiny = political.filter((e) => popAt(e.year - 1) < min);
    expect(tiny).toEqual([]);
  });
});

describe('P1-5: "Por que isso aconteceu" no fim da civilização', () => {
  it('mostra a causa registrada pelo motor', async () => {
    const { explainEvent } = await import('../src/ui/copy/eventExplanations');
    const endEvent = st.events.find((e) => e.type === 'civilization_end')!;
    expect(explainEvent(endEvent, 'end').causes[0]).toMatch(/^Colapso demográfico/);
  });
});
