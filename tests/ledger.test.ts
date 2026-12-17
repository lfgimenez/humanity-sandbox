// Identidades contábeis do livro-razão anual (M-12, Pacote B).
//
// No Pacote A os casos ficam marcados como `it.todo` (nenhuma mudança no motor ainda).
// No Pacote B, ao implementar `src/engine/ledger.ts`, substitua cada `it.todo` por asserções reais
// verificando `Σ entradas = Σ saídas` com tolerância de 0,1%.
import { describe, it } from 'vitest';

describe('M-12: livro-razão anual e identidades contábeis', () => {
  it.todo(
    'fecha Σ entradas = Σ saídas com tolerância de 0,1% em cada ano por 200 anos em 5 cenários representativos'
  );

  it.todo(
    'fecha Σ entradas = Σ saídas com tolerância de 0,1% em todos os 22 presets por 100 anos'
  );

  it.todo(
    'desconta o orçamento comunal do produto antes da partilha, sem criar orçamento público do nada'
  );

  it.todo(
    'fecha o fluxo fiscal do tesouro (arrecadação + imposto de herança + saques = gastos públicos + transferências + perdas + variação de caixa)'
  );

  it.todo(
    'contabiliza perda administrativa e corrupção explicitamente como perda de PIB ou salário público, sem destruição silenciosa de receita'
  );

  it.todo(
    'fecha as contas previdenciárias e de transferências (contribuições e orçamento alocado = benefícios pagos + devoluções)'
  );

  it.todo(
    'fecha poupança, investimento e capital físico (Δcapital = investimento alocado − depreciação, sem investimento privado criado do nada)'
  );

  it.todo(
    'fecha heranças e espólios no falecimento (patrimônio = imposto + quinhão de herdeiros + espólio sem herdeiro ao tesouro, com dívida tratada explicitamente)'
  );
});
