# Pacote E — Módulos e acabamento do motor

Cole depois de `00-CONTEXTO.md`. Detalhe completo na seção 10.7 de `docs/refinamento/REFINAMENTO-HUMANITY-SANDBOX.md`.

**Branch:** `refino/e-modulos`

## Objetivo

Cada módulo faz o que o nome diz e nenhum parâmetro é morto.

## Antes de começar

Leia a seção 10.7 do documento e o texto completo de cada código citado abaixo. Escreva o plano (itens, arquivos, testes) e espere meu "ok".

## Tarefas

1. **M-28.** Troque as comparações por `id` em `src/engine` por parâmetros do módulo. Faça primeiro e sem mudar resultado: a bateria antes e depois precisa ser igual.
2. **M-15, M-16, M-18, M-19, M-20.** Um por commit, cada um com teste.
3. **M-23 a M-27 e M-29 a M-34.** Na ordem da seção 6.
4. Crie `tests/deadParams.test.ts`: para cada parâmetro numérico dos três módulos, mude só ele em 30% para mais e para menos e exija variação acima de 5% em pelo menos um indicador em 100 anos, na mediana de 5 sementes.
5. Liste os parâmetros que falharem no teste e proponha: dar efeito ou remover.

## Aceite

- `deadParams.test.ts` passa ou lista as exceções aprovadas.
- Os critérios de ambiente e do eixo `nationalism` passam em `battery:check`.
- Nenhuma ocorrência de `.id ===` em `src/engine` fora de `institutions.ts`.
- `npm.cmd run typecheck` e `npm.cmd test` passam.

## Revisão humana

Pare antes de M-16 e de M-35: eu decido entre inflação de verdade ou renomear o índice, e entre dar função ao eixo `nationalism` ou remover.

## Entrega

Siga o "Formato da entrega" de `00-CONTEXTO.md`.
