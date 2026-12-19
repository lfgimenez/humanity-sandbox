# Pacote B — Economia que fecha

Cole depois de `00-CONTEXTO.md`. Detalhe completo na seção 10.4 de `docs/refinamento/REFINAMENTO-HUMANITY-SANDBOX.md`.

**Branch:** `refino/b-economia`

## Objetivo

O PIB responde ao cenário e o dinheiro não aparece nem some.

## Antes de começar

Leia a seção 10.4 do documento e o texto completo de cada código citado abaixo. Escreva o plano (itens, arquivos, testes) e espere meu "ok".

## Tarefas

1. **M-12.** Crie `src/engine/ledger.ts` com as contas do ano. Troque os `it.todo` de `tests/ledger.test.ts` por testes reais: soma de entradas igual à soma de saídas em todo ano de 200 anos, em 5 cenários.
2. **M-11.** Antes de corrigir, escreva um teste que mostre o problema: PIB per capita do Ano 0 igual em todos os cenários e o salto de PIB na troca de regime. Depois calibre o Ano 0 uma vez, contra `baseline` no ambiente `balanced`, e use o mesmo fator nos outros cenários.
3. **M-14.** Um estoque de capital só. Razão capital/produto entre 2 e 5 no Ano 0.
4. **M-13.** O orçamento público sai do imposto arrecadado. Remova o orçamento criado com imposto zero.
5. **M-17.** Remova o Gini por decreto do planejamento central. A compressão salarial vira parâmetro, com custo em produtividade.
6. Recalibre o Ano 0 do `baseline`: PIB per capita perto de US$ 7,9 mil e Gini de renda entre 0,45 e 0,55.
7. Reescreva como faixas os trechos de `tests/longHorizonCalibration.test.ts` que fixam número exato de economia.
8. Em `tests/refinementTargets.test.ts`, troque `it.fails` por `it` nos testes M-11 e M-17.

## Aceite

- `ledger.test.ts` passa.
- O critério "PIB per capita do Ano 0 varia entre cenários" passa em `battery:check`.
- Razão capital/produto do `baseline` entre 2 e 5 no Ano 0 e no Ano 100.
- Gini de renda do planejamento central igual ou acima de 0,15 em 200 anos.
- `npm.cmd run typecheck` e `npm.cmd test` passam.

## Revisão humana

Pare depois do teste da tarefa 2 e me mostre o resultado: esse achado foi inferido por leitura. No fim, mostre as dez maiores mudanças de nota contra a linha de base.

## Entrega

Siga o "Formato da entrega" de `00-CONTEXTO.md`.
