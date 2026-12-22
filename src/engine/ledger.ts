export interface YearLedger {
  year: number;

  // 1. Produto e renda primária
  gdp: number;
  laborIncomeGross: number;
  capitalIncomeGross: number;
  primaryIncomeSum: number;
  communalProductShare: number;

  // 2. Fluxo fiscal e orçamento público
  incomeTaxes: number;
  treasuryDraw: number;
  grossFiscalInflow: number;
  divertedCorruption: number;
  corruptionDeadweightLoss: number;
  adminLoss: number;
  unallocatedFiscalToTreasury: number;
  healthBudget: number;
  educationBudget: number;
  securityBudget: number;
  infraBudget: number;
  transferBudget: number;
  /** E1: family policy benefits, already counted inside `transferBudget`. Absent in old ledgers. */
  familyPolicyBudget?: number;
  /** E2: temple funding, already counted inside `transferBudget`. Absent in old ledgers. */
  templeBudget?: number;
  effectivePublicBudget: number;

  // 3. Previdência e transferências
  pensionContributions: number;
  pensionBenefitsPaid: number;
  pensionRefunds: number;
  transfersPaid: number;

  // 4. Consumo e poupança das famílias
  householdConsumption: number;
  privateHouseholdSavings: number;
  householdDissaving: number;
  communalSavingsToTreasury: number;
  communalSocializedToTreasury: number;
  netPrivateSavings: number;

  // 5. Investimento e capital físico
  publicInfraInvestment: number;
  privateInvestment: number;
  retainedPrivateSavings: number;
  totalInvestment: number;
  capitalInvestmentAllocated: number;
  urbanExpansionAllocated: number;
  capitalStart: number;
  capitalDisasterLoss: number;
  capitalDepreciation: number;
  capitalEnd: number;

  // 6. Heranças e espólios no falecimento
  deathsWealthTotal: number;
  deathsDebtWrittenOff: number;
  inheritanceTax: number;
  inheritanceToHeirs: number;
  heirlessEstateToTreasury: number;

  // 7. Caixa do tesouro
  treasuryStart: number;
  treasuryEnd: number;

  // 8. Fechamento agregado (Σ entradas = Σ saídas)
  totalInflows: number;
  totalOutflows: number;
  imbalance: number;
}

export type YearLedgerInput = Omit<
  YearLedger,
  | 'primaryIncomeSum'
  | 'grossFiscalInflow'
  | 'effectivePublicBudget'
  | 'netPrivateSavings'
  | 'retainedPrivateSavings'
  | 'totalInvestment'
  | 'totalInflows'
  | 'totalOutflows'
  | 'imbalance'
>;

export interface YearLedgerCheckResult {
  balanced: boolean;
  maxAllowedImbalance: number;
  imbalance: number;
  treasuryMismatch: number;
  capitalMismatch: number;
  pensionMismatch: number;
  inheritanceMismatch: number;
  fiscalMismatch: number;
  primaryIncomeMismatch: number;
}

/**
 * Assembles an annual double-entry flow & stock ledger and computes aggregate inflows vs outflows.
 */
export function buildYearLedger(input: YearLedgerInput): YearLedger {
  const primaryIncomeSum = input.laborIncomeGross + input.capitalIncomeGross;
  const grossFiscalInflow = input.incomeTaxes + input.communalProductShare + input.treasuryDraw;
  const effectivePublicBudget =
    input.healthBudget +
    input.educationBudget +
    input.securityBudget +
    input.infraBudget +
    input.transferBudget;
  const netPrivateSavings = input.privateHouseholdSavings - input.householdDissaving;
  const retainedPrivateSavings = Math.max(0, input.privateHouseholdSavings - input.privateInvestment);
  const totalInvestment = input.publicInfraInvestment + input.privateInvestment;

  const treasuryDeposits =
    input.communalSavingsToTreasury +
    input.communalSocializedToTreasury +
    input.unallocatedFiscalToTreasury +
    input.inheritanceTax +
    input.heirlessEstateToTreasury;

  const totalInflows =
    input.gdp +
    input.householdDissaving +
    input.treasuryDraw +
    input.deathsWealthTotal +
    input.communalSocializedToTreasury;

  const totalOutflows =
    input.householdConsumption +
    input.healthBudget +
    input.educationBudget +
    input.securityBudget +
    totalInvestment +
    retainedPrivateSavings +
    input.corruptionDeadweightLoss +
    input.adminLoss +
    treasuryDeposits +
    input.inheritanceToHeirs;

  return {
    ...input,
    primaryIncomeSum,
    grossFiscalInflow,
    effectivePublicBudget,
    netPrivateSavings,
    retainedPrivateSavings,
    totalInvestment,
    totalInflows,
    totalOutflows,
    imbalance: totalInflows - totalOutflows,
  };
}

/**
 * Verifies every accounting identity of a YearLedger within the specified relative tolerance.
 */
export function validateYearLedger(
  ledger: YearLedger,
  toleranceRatio = 0.001
): YearLedgerCheckResult {
  const scale = Math.max(1, ledger.totalInflows, ledger.gdp, ledger.capitalStart);
  const maxAllowedImbalance = scale * toleranceRatio;

  const treasuryDeposits =
    ledger.communalSavingsToTreasury +
    ledger.communalSocializedToTreasury +
    ledger.unallocatedFiscalToTreasury +
    ledger.inheritanceTax +
    ledger.heirlessEstateToTreasury;

  const treasuryMismatch = Math.abs(
    ledger.treasuryEnd - ledger.treasuryStart - (treasuryDeposits - ledger.treasuryDraw)
  );
  const capitalMismatch = Math.abs(
    ledger.capitalEnd -
      ledger.capitalStart -
      (ledger.capitalInvestmentAllocated - ledger.capitalDepreciation - ledger.capitalDisasterLoss)
  );
  const pensionMismatch = Math.abs(
    ledger.pensionContributions - (ledger.pensionBenefitsPaid + ledger.pensionRefunds)
  );
  const inheritanceMismatch = Math.abs(
    ledger.deathsWealthTotal -
      (ledger.inheritanceTax + ledger.inheritanceToHeirs + ledger.heirlessEstateToTreasury)
  );
  const fiscalMismatch = Math.abs(
    ledger.grossFiscalInflow -
      (ledger.effectivePublicBudget +
        ledger.divertedCorruption +
        ledger.corruptionDeadweightLoss +
        ledger.adminLoss +
        ledger.unallocatedFiscalToTreasury)
  );
  const primaryIncomeMismatch = Math.abs(ledger.gdp - ledger.primaryIncomeSum);
  const imbalance = Math.abs(ledger.imbalance);

  const balanced =
    imbalance <= maxAllowedImbalance &&
    treasuryMismatch <= maxAllowedImbalance &&
    capitalMismatch <= maxAllowedImbalance &&
    pensionMismatch <= maxAllowedImbalance &&
    inheritanceMismatch <= maxAllowedImbalance &&
    fiscalMismatch <= maxAllowedImbalance &&
    primaryIncomeMismatch <= maxAllowedImbalance;

  return {
    balanced,
    maxAllowedImbalance,
    imbalance,
    treasuryMismatch,
    capitalMismatch,
    pensionMismatch,
    inheritanceMismatch,
    fiscalMismatch,
    primaryIncomeMismatch,
  };
}
