// F-03: o modelo do livro-razão na interface usa o que o motor entrega, sem recalcular nada.
import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import { runSimulation } from '../src/engine/simulation';
import { SCENARIO_PRESETS } from '../src/scenarios/presets';
import { buildLedgerSections, ledgerClosing, ledgerForYear, ledgerLosses } from '../src/ui/utils/ledgerModel';

const state = runSimulation(
  rawData as RawHumanityData,
  { ...SCENARIO_PRESETS.baseline!, seed: 42, durationYears: 40 },
  40,
  { lightMode: true }
);

describe('Interface: livro-razão (F-03)', () => {
  it('acha o livro do ano e devolve null no Ano 0', () => {
    expect(ledgerForYear(state.ledgers, 0)).toBeNull();
    expect(ledgerForYear(state.ledgers, 10)?.year).toBe(10);
  });

  it('monta os sete blocos e mostra cada valor igual ao do motor', () => {
    const ledger = ledgerForYear(state.ledgers, 10)!;
    const sections = buildLedgerSections(ledger);
    expect(sections.map((s) => s.key)).toEqual([
      'income',
      'fiscal',
      'pension',
      'households',
      'capital',
      'inheritance',
      'treasury',
    ]);
    const row = (key: string) => sections.flatMap((s) => s.rows).find((r) => r.key === key)!;
    expect(row('gdp').value).toBe(ledger.gdp);
    expect(row('tax').value).toBe(ledger.incomeTaxes);
    expect(row('inv').value).toBe(ledger.totalInvestment);
    expect(row('cap-end').value).toBe(ledger.capitalEnd);
    expect(new Set(sections.flatMap((s) => s.rows.map((r) => r.key))).size).toBe(
      sections.reduce((n, s) => n + s.rows.length, 0)
    );
  });

  it('soma as perdas do ano e as põe como fatia do PIB', () => {
    const ledger = ledgerForYear(state.ledgers, 10)!;
    const losses = ledgerLosses(ledger);
    expect(losses.total).toBeCloseTo(
      ledger.corruptionDeadweightLoss + ledger.adminLoss + ledger.capitalDepreciation + ledger.capitalDisasterLoss,
      6
    );
    expect(losses.shareOfGdp).toBeCloseTo(losses.total / ledger.gdp, 9);
  });

  it('diz que as contas fecham em todos os anos simulados', () => {
    for (const ledger of state.ledgers) expect(ledgerClosing(ledger).closes).toBe(true);
  });
});
