import type { DecreeId, SimulationEvent, WorkerStepDeltaPayload } from '../../../engine/types';

export interface AppliedDecree {
  year: number;
  decreeId: DecreeId;
}

/** O que `stepWithDecrees` precisa do cliente do worker. */
export interface DecreeStepClient {
  step(years: number): Promise<WorkerStepDeltaPayload>;
  applyDecree(decreeId: DecreeId): Promise<{ event: SimulationEvent }>;
}

/** Aplica os decretos do ano `year`, na ordem em que foram aprovados. Devolve os eventos. */
export async function applyDecreesAt(
  client: DecreeStepClient,
  year: number,
  decrees: readonly AppliedDecree[]
): Promise<SimulationEvent[]> {
  const events: SimulationEvent[] = [];
  for (const d of decrees) {
    if (d.year === year) events.push((await client.applyDecree(d.decreeId)).event);
  }
  return events;
}

/**
 * P1-8: avança `years` anos parando em cada ano com decreto, para refazer as intervenções da tela Simular
 * no mesmo ponto. Um decreto do ano Y entra depois de a simulação chegar a Y, como em Simular. Os decretos
 * do Ano 0 ficam com quem inicia a simulação. Junta as partes num delta só.
 */
export async function stepWithDecrees(
  client: DecreeStepClient,
  fromYear: number,
  years: number,
  decrees: readonly AppliedDecree[]
): Promise<WorkerStepDeltaPayload> {
  const target = fromYear + years;
  let year = fromYear;
  let merged: WorkerStepDeltaPayload | null = null;
  while (year < target) {
    const nextDecree = decrees.map((d) => d.year).filter((y) => y > year && y < target).sort((a, b) => a - b)[0];
    const stop = nextDecree ?? target;
    const delta = await client.step(stop - year);
    const decreeEvents = delta.civilizationEnded ? [] : await applyDecreesAt(client, delta.year, decrees);
    merged = merged
      ? {
          ...delta,
          newMetrics: [...merged.newMetrics, ...delta.newMetrics],
          newEvents: [...merged.newEvents, ...delta.newEvents, ...decreeEvents],
          newPersonsMeta: [...merged.newPersonsMeta, ...delta.newPersonsMeta],
        }
      : { ...delta, newEvents: [...delta.newEvents, ...decreeEvents] };
    if (delta.civilizationEnded || delta.year <= year) break;
    year = delta.year;
  }
  if (!merged) throw new Error('Nada para avançar.');
  return merged;
}
