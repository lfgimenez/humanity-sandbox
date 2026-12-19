// Identidades contábeis do livro-razão anual (M-12, Pacote B).
import { describe, expect, it } from 'vitest';
import rawData from '../humanidade_100.json';
import type { RawHumanityData } from '../src/data/rawTypes';
import { runInheritanceStep } from '../src/engine/demography';
import { validateYearLedger } from '../src/engine/ledger';
import { createSimulation, runSimulation } from '../src/engine/simulation';
import { SCENARIO_PRESETS } from '../src/scenarios/presets';

const cohortData = rawData as RawHumanityData;

describe('M-12: livro-razão anual e identidades contábeis', () => {
  it('fecha Σ entradas = Σ saídas com tolerância de 0,1% em cada ano por 200 anos em 5 cenários representativos', () => {
    const ids = [
      'baseline',
      'social_democracy',
      'free_market_minarchist',
      'central_planning_socialism',
      'anarchy',
    ] as const;

    for (const id of ids) {
      const state = runSimulation(
        cohortData,
        { ...SCENARIO_PRESETS[id]!, seed: 42, durationYears: 200 },
        200,
        { lightMode: true }
      );
      expect(state.ledgers).toHaveLength(200);
      for (const ledger of state.ledgers) {
        const check = validateYearLedger(ledger, 0.001);
        expect(check.balanced, `${id} ano ${ledger.year}: imbalance=${check.imbalance}`).toBe(true);
      }
    }
  });

  it('fecha Σ entradas = Σ saídas com tolerância de 0,1% em todos os 22 presets por 100 anos', () => {
    const presets = Object.values(SCENARIO_PRESETS);
    expect(presets).toHaveLength(22);

    for (const preset of presets) {
      const state = runSimulation(
        cohortData,
        { ...preset, seed: 42, durationYears: 100 },
        100,
        { lightMode: true }
      );
      expect(state.ledgers).toHaveLength(100);
      for (const ledger of state.ledgers) {
        const check = validateYearLedger(ledger, 0.001);
        expect(
          check.balanced,
          `${preset.id} ano ${ledger.year}: imb=${check.imbalance}, fiscal=${check.fiscalMismatch}, cap=${check.capitalMismatch}, treas=${check.treasuryMismatch}, prim=${check.primaryIncomeMismatch}`
        ).toBe(true);
      }
    }
  }, 60_000);

  it('desconta o orçamento comunal do produto antes da partilha, sem criar orçamento público do nada', () => {
    const state = runSimulation(
      cohortData,
      { ...SCENARIO_PRESETS.utopian_communism!, seed: 42, durationYears: 100 },
      100,
      { lightMode: true }
    );

    for (const l of state.ledgers) {
      // Orçamento público bruto nunca excede produto + saque real de tesouro
      expect(l.grossFiscalInflow).toBeCloseTo(l.incomeTaxes + l.communalProductShare + l.treasuryDraw, 6);
      expect(l.incomeTaxes + l.communalProductShare).toBeLessThanOrEqual(l.gdp + 1e-6);
      // Soma do consumo privado + poupança líquida privada + poupança comunal + imposto/cota comunal - desvios/transferências = PIB
      const impliedDisposable =
        l.householdConsumption +
        l.privateHouseholdSavings +
        l.communalSavingsToTreasury -
        l.householdDissaving;
      const expectedDisposable =
        l.gdp - l.incomeTaxes - l.communalProductShare + l.divertedCorruption + l.transfersPaid;
      expect(impliedDisposable).toBeCloseTo(expectedDisposable, 4);
    }
    // Tesouro da utopia é usado ao longo do tempo em vez de apenas acumular infinitamente
    expect(state.ledgers.some((l) => l.treasuryDraw > 0)).toBe(true);
  });

  it('fecha o fluxo fiscal do tesouro (arrecadação + imposto de herança + saques = gastos públicos + transferências + perdas + variação de caixa)', () => {
    for (const id of ['baseline', 'utopian_communism', 'anarchy', 'autocracy'] as const) {
      const state = runSimulation(
        cohortData,
        { ...SCENARIO_PRESETS[id]!, seed: 42, durationYears: 100 },
        100,
        { lightMode: true }
      );
      for (const l of state.ledgers) {
        const inflowsToFiscalAndTreasury =
          l.incomeTaxes +
          l.communalProductShare +
          l.inheritanceTax +
          l.heirlessEstateToTreasury +
          l.communalSavingsToTreasury +
          l.communalSocializedToTreasury;

        const outflowsAndCashDelta =
          l.healthBudget +
          l.educationBudget +
          l.securityBudget +
          l.infraBudget +
          l.transferBudget +
          l.divertedCorruption +
          l.corruptionDeadweightLoss +
          l.adminLoss +
          (l.treasuryEnd - l.treasuryStart);

        expect(outflowsAndCashDelta).toBeCloseTo(inflowsToFiscalAndTreasury, 4);
      }
    }
  });

  it('contabiliza perda administrativa e corrupção explicitamente como perda de PIB ou salário público, sem destruição silenciosa de receita', () => {
    const state = runSimulation(
      cohortData,
      { ...SCENARIO_PRESETS.autocracy!, seed: 42, durationYears: 60, regimeLocked: true },
      60,
      { lightMode: true }
    );
    const l1 = state.ledgers[0]!;
    expect(l1.corruptionDeadweightLoss).toBeGreaterThan(0);
    expect(l1.adminLoss).toBeGreaterThan(0);

    for (const l of state.ledgers) {
      const check = validateYearLedger(l, 0.001);
      expect(check.fiscalMismatch).toBeLessThan(1e-4);
    }

    // Sem estado (pesos = 0), nenhum saque é destruído silenciosamente
    const anarchy = runSimulation(
      cohortData,
      { ...SCENARIO_PRESETS.anarchy!, seed: 42, durationYears: 60, regimeLocked: true },
      60,
      { lightMode: true }
    );
    for (const l of anarchy.ledgers) {
      expect(l.treasuryDraw).toBe(0);
      expect(l.adminLoss).toBe(0);
      expect(l.treasuryEnd).toBeGreaterThanOrEqual(l.treasuryStart - 1e-6);
    }
  });

  it('fecha as contas previdenciárias e de transferências (contribuições e orçamento alocado = benefícios pagos + devoluções)', () => {
    const state = runSimulation(
      cohortData,
      { ...SCENARIO_PRESETS.social_democracy!, seed: 42, durationYears: 100 },
      100,
      { lightMode: true }
    );
    expect(state.ledgers.some((l) => l.pensionContributions > 0)).toBe(true);
    for (const l of state.ledgers) {
      expect(l.pensionContributions).toBeCloseTo(l.pensionBenefitsPaid + l.pensionRefunds, 4);
      expect(l.transfersPaid).toBeCloseTo(l.transferBudget, 4);
    }
  });

  it('fecha poupança, investimento e capital físico (Δcapital = investimento alocado − depreciação, sem investimento privado criado do nada)', () => {
    for (const id of ['baseline', 'free_market_minarchist', 'oligarchy_extractivist'] as const) {
      const state = runSimulation(
        cohortData,
        { ...SCENARIO_PRESETS[id]!, seed: 42, durationYears: 100 },
        100,
        { lightMode: true }
      );
      for (const l of state.ledgers) {
        expect(l.privateInvestment).toBeLessThanOrEqual(Math.max(0, l.netPrivateSavings) + 1e-6);
        const expectedCapEnd =
          l.capitalStart + l.capitalInvestmentAllocated - l.capitalDepreciation - l.capitalDisasterLoss;
        expect(l.capitalEnd).toBeCloseTo(expectedCapEnd, 4);
      }
    }
  });

  it('fecha heranças e espólios no falecimento (patrimônio = imposto + quinhão de herdeiros + espólio sem herdeiro ao tesouro, com dívida tratada explicitamente)', () => {
    const state = createSimulation(cohortData, SCENARIO_PRESETS.baseline!);
    const heirless = state.persons.find((p) => p.alive)!;
    heirless.partnerId = null;
    heirless.childrenIds = [];
    heirless.parentIds = [];
    heirless.ties = [];
    heirless.alive = false;
    heirless.wealth = 400_000;

    const indebted = state.persons.find((p) => p.alive && p.id !== heirless.id)!;
    indebted.alive = false;
    indebted.wealth = -15_000;

    const capBefore = state.city.capital;
    const treasBefore = state.city.treasury;

    const res = runInheritanceStep(
      [
        { person: heirless, partnerIdAtDeath: null },
        { person: indebted, partnerIdAtDeath: null },
      ],
      state.persons,
      state.city,
      state.activeGovernment,
      state.activeEconomy
    );

    // Sem salto artificial de capital por herança sem herdeiro
    expect(state.city.capital).toBe(capBefore);
    expect(res.deathsWealthTotal).toBeCloseTo(400_000, 4);
    expect(res.deathsDebtWrittenOff).toBeCloseTo(15_000, 4);
    expect(res.heirlessEstateToTreasury).toBeGreaterThan(0);
    expect(res.inheritanceTax + res.inheritanceToHeirs + res.heirlessEstateToTreasury).toBeCloseTo(
      res.deathsWealthTotal,
      4
    );
    expect(state.city.treasury - treasBefore).toBeCloseTo(
      res.inheritanceTax + res.heirlessEstateToTreasury,
      4
    );

    const run100 = runSimulation(
      cohortData,
      { ...SCENARIO_PRESETS.baseline!, seed: 42, durationYears: 100 },
      100,
      { lightMode: true }
    );
    for (const l of run100.ledgers) {
      expect(l.inheritanceTax + l.inheritanceToHeirs + l.heirlessEstateToTreasury).toBeCloseTo(
        l.deathsWealthTotal,
        4
      );
    }
  });
});
