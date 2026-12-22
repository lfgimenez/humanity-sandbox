import type { YearLedger } from '../../engine/ledger';

/** Uma linha do livro-razão: o rótulo, o valor em US$ e o que ela representa. */
export interface LedgerRow {
  key: string;
  label: string;
  value: number;
  /** `total` marca a linha que fecha o bloco; `loss` marca dinheiro que sai da economia sem virar serviço. */
  kind: 'flow' | 'total' | 'loss' | 'stock';
  hint?: string;
}

export interface LedgerSection {
  key: string;
  title: string;
  /** Uma frase que diz o que o bloco responde. */
  question: string;
  rows: LedgerRow[];
}

/** Monta os blocos do livro-razão do ano, na ordem em que o dinheiro corre (F-03). */
export function buildLedgerSections(l: YearLedger): LedgerSection[] {
  return [
    {
      key: 'income',
      title: 'Produto e renda',
      question: 'De onde vem o dinheiro do ano?',
      rows: [
        { key: 'gdp', label: 'Produto da cidade (PIB)', value: l.gdp, kind: 'total' },
        { key: 'labor', label: 'Renda do trabalho', value: l.laborIncomeGross, kind: 'flow' },
        { key: 'capital', label: 'Renda do capital', value: l.capitalIncomeGross, kind: 'flow' },
        { key: 'communal', label: 'Parte comunitária do produto', value: l.communalProductShare, kind: 'flow' },
      ],
    },
    {
      key: 'fiscal',
      title: 'Impostos e orçamento público',
      question: 'Quanto o Estado arrecada e onde gasta?',
      rows: [
        { key: 'tax', label: 'Imposto sobre a renda', value: l.incomeTaxes, kind: 'flow' },
        { key: 'draw', label: 'Retirada do tesouro', value: l.treasuryDraw, kind: 'flow' },
        { key: 'inflow', label: 'Entrada fiscal bruta', value: l.grossFiscalInflow, kind: 'total' },
        { key: 'health', label: 'Saúde', value: l.healthBudget, kind: 'flow' },
        { key: 'education', label: 'Educação', value: l.educationBudget, kind: 'flow' },
        { key: 'security', label: 'Segurança', value: l.securityBudget, kind: 'flow' },
        { key: 'infra', label: 'Infraestrutura', value: l.infraBudget, kind: 'flow' },
        { key: 'transfers', label: 'Transferências às famílias', value: l.transferBudget, kind: 'flow' },
        { key: 'familyPolicy', label: 'Das transferências, política familiar', value: l.familyPolicyBudget ?? 0, kind: 'flow' },
        { key: 'temples', label: 'Das transferências, templos', value: l.templeBudget ?? 0, kind: 'flow' },
        { key: 'budget', label: 'Orçamento que virou serviço', value: l.effectivePublicBudget, kind: 'total' },
        { key: 'diverted', label: 'Desviado por corrupção', value: l.divertedCorruption, kind: 'loss' },
        {
          key: 'deadweight',
          label: 'Perda por corrupção',
          value: l.corruptionDeadweightLoss,
          kind: 'loss',
          hint: 'Dinheiro que se perde no caminho, sem benefício para ninguém.',
        },
        { key: 'admin', label: 'Custo administrativo', value: l.adminLoss, kind: 'loss' },
        { key: 'unallocated', label: 'Sobra que vai ao tesouro', value: l.unallocatedFiscalToTreasury, kind: 'flow' },
      ],
    },
    {
      key: 'pension',
      title: 'Previdência',
      question: 'Quem paga e quem recebe aposentadoria?',
      rows: [
        { key: 'contrib', label: 'Contribuições', value: l.pensionContributions, kind: 'flow' },
        { key: 'benefits', label: 'Benefícios pagos', value: l.pensionBenefitsPaid, kind: 'flow' },
        { key: 'refunds', label: 'Devoluções', value: l.pensionRefunds, kind: 'flow' },
        { key: 'paid', label: 'Transferências pagas no ano', value: l.transfersPaid, kind: 'flow' },
      ],
    },
    {
      key: 'households',
      title: 'Famílias',
      question: 'O que as famílias consomem e guardam?',
      rows: [
        { key: 'consumption', label: 'Consumo', value: l.householdConsumption, kind: 'flow' },
        { key: 'savings', label: 'Poupança privada', value: l.privateHouseholdSavings, kind: 'flow' },
        { key: 'dissaving', label: 'Gasto de poupança antiga', value: l.householdDissaving, kind: 'flow' },
        { key: 'net', label: 'Poupança líquida', value: l.netPrivateSavings, kind: 'total' },
      ],
    },
    {
      key: 'capital',
      title: 'Investimento e capital',
      question: 'Quanto vira capital novo e quanto se perde?',
      rows: [
        { key: 'public-inv', label: 'Investimento público em infraestrutura', value: l.publicInfraInvestment, kind: 'flow' },
        { key: 'private-inv', label: 'Investimento privado', value: l.privateInvestment, kind: 'flow' },
        { key: 'inv', label: 'Investimento total', value: l.totalInvestment, kind: 'total' },
        { key: 'cap-start', label: 'Capital no começo do ano', value: l.capitalStart, kind: 'stock' },
        { key: 'depreciation', label: 'Desgaste do capital', value: l.capitalDepreciation, kind: 'loss' },
        { key: 'disaster', label: 'Perda por desastre', value: l.capitalDisasterLoss, kind: 'loss' },
        { key: 'cap-end', label: 'Capital no fim do ano', value: l.capitalEnd, kind: 'stock' },
      ],
    },
    {
      key: 'inheritance',
      title: 'Heranças',
      question: 'O que acontece com o patrimônio de quem morreu?',
      rows: [
        { key: 'wealth', label: 'Patrimônio de quem morreu', value: l.deathsWealthTotal, kind: 'flow' },
        { key: 'debt', label: 'Dívida perdoada', value: l.deathsDebtWrittenOff, kind: 'flow' },
        { key: 'inh-tax', label: 'Imposto de herança', value: l.inheritanceTax, kind: 'flow' },
        { key: 'heirs', label: 'Passou aos herdeiros', value: l.inheritanceToHeirs, kind: 'flow' },
        { key: 'heirless', label: 'Sem herdeiros, foi ao tesouro', value: l.heirlessEstateToTreasury, kind: 'flow' },
      ],
    },
    {
      key: 'treasury',
      title: 'Caixa do tesouro',
      question: 'O cofre público subiu ou desceu?',
      rows: [
        { key: 'tre-start', label: 'No começo do ano', value: l.treasuryStart, kind: 'stock' },
        { key: 'tre-end', label: 'No fim do ano', value: l.treasuryEnd, kind: 'stock' },
      ],
    },
  ];
}

export interface LedgerLosses {
  /** Soma do que se perdeu no ano sem virar serviço, consumo ou capital. */
  total: number;
  /** Fatia do PIB, de 0 a 1. */
  shareOfGdp: number;
  parts: Array<{ key: string; label: string; value: number }>;
}

/** O que se perdeu no ano: corrupção, administração, desgaste e desastres. */
export function ledgerLosses(l: YearLedger): LedgerLosses {
  const parts = [
    { key: 'deadweight', label: 'Corrupção', value: l.corruptionDeadweightLoss },
    { key: 'admin', label: 'Administração', value: l.adminLoss },
    { key: 'depreciation', label: 'Desgaste do capital', value: l.capitalDepreciation },
    { key: 'disaster', label: 'Desastres', value: l.capitalDisasterLoss },
  ];
  const total = parts.reduce((s, p) => s + p.value, 0);
  return { total, shareOfGdp: l.gdp > 0 ? total / l.gdp : 0, parts };
}

export interface LedgerClosing {
  inflows: number;
  outflows: number;
  /** Diferença entre entradas e saídas, com sinal. */
  imbalance: number;
  /** Verdadeiro quando a diferença cabe na tolerância de 0,1% da escala do ano. */
  closes: boolean;
}

/** Fechamento do ano: entradas iguais às saídas, dentro da tolerância do motor (0,1%). */
export function ledgerClosing(l: YearLedger, tolerance = 0.001): LedgerClosing {
  const scale = Math.max(1, l.totalInflows, l.gdp, l.capitalStart);
  return {
    inflows: l.totalInflows,
    outflows: l.totalOutflows,
    imbalance: l.imbalance,
    closes: Math.abs(l.imbalance) <= scale * tolerance,
  };
}

/** Acha o livro-razão do ano. O Ano 0 não tem fluxo: devolve null. */
export function ledgerForYear(ledgers: readonly YearLedger[], year: number): YearLedger | null {
  return ledgers.find((l) => l.year === year) ?? null;
}
