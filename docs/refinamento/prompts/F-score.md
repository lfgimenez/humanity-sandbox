# Pacote F — Nota

Cole depois de `00-CONTEXTO.md`. Detalhe completo na seção 10.8 de `docs/refinamento/REFINAMENTO-HUMANITY-SANDBOX.md`.

**Branch:** `refino/f-score`

## Objetivo

A nota mede o que diz medir e vem com incerteza.

## Antes de começar

Leia a seção 10.8 do documento e o texto completo de cada código citado abaixo. Escreva o plano (itens, arquivos, testes) e espere meu "ok".

## Tarefas

1. **S-01 a S-06** em `src/engine/scoring.ts`. Um por commit, cada um com teste.
2. **S-08.** Dois nomes em todo o app: "Nota do ano" e "Nota do cenário".
3. **S-09.** Pesos como parâmetro de `computeScenarioScore`, com os perfis Equilibrado, Bem-estar, Liberdade e Sustentabilidade.
4. **S-07.** Função `scoreAcrossSeeds(scenario, seeds, years)` que devolve mediana, p10 e p90. Ela roda no worker e pode ser cancelada.
5. Em `tests/refinementTargets.test.ts`, troque `it.fails` por `it` nos testes S-03 e S-04.

## Aceite

- Todos os critérios de `battery:check` passam com 20 sementes.
- A liberdade percebida entra em um pilar só.
- Não resta `it.fails` em `refinementTargets.test.ts`.
- `npm.cmd run typecheck` e `npm.cmd test` passam.

## Revisão humana

No fim, me mostre o ranking dos 30 cenários nos quatro perfis de peso, lado a lado.

## Entrega

Siga o "Formato da entrega" de `00-CONTEXTO.md`.
