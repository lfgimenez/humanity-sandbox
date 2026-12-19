# Pacote A — Rede de segurança

Cole depois de `00-CONTEXTO.md`. Detalhe completo na seção 10.3 de `docs/refinamento/REFINAMENTO-HUMANITY-SANDBOX.md`.

**Branch:** `refino/a-rede-de-seguranca`

## Objetivo

Medir antes de mexer. Nada neste pacote muda o resultado da simulação.

## Antes de começar

Leia a seção 10.3 do documento e o texto completo de cada código citado abaixo. Escreva o plano (itens, arquivos, testes) e espere meu "ok".

## Tarefas

1. Copie `battery-scenarios.ts`, `run-battery.ts` e `check-acceptance.ts` de `docs/refinamento/scripts/` para `scripts/`.
2. Copie `refinementTargets.test.ts` de `docs/refinamento/tests/` para `tests/`.
3. Adicione `vite-node` às dependências de desenvolvimento e os scripts `battery` e `battery:check` ao `package.json`, como descrito na seção 10.3.
4. Rode `npm.cmd run battery -- --seeds 1-12,42 --years 500 --out battery/linha-de-base.csv`. Leva vários minutos.
5. Rode `npm.cmd run battery:check -- battery/linha-de-base.csv` e grave a saída em `docs/linha-de-base.md`.
6. Compare `battery/linha-de-base.csv` com `docs/refinamento/dados/bateria-13-sementes.csv`, coluna a coluna, ignorando `ms`. Liste qualquer diferença.
7. Crie `tests/ledger.test.ts` com `it.todo` para cada identidade contábil de M-12.
8. Crie um `ErrorBoundary` na raiz e um por região (palco, painel, estatísticas), com o botão "Recarregar visão" (D-14).
9. Valide a importação de cenário em `src/ui/utils/scenarioIO.ts`: tipo e faixa de cada campo, com mensagem por campo (M-36).
10. Limite o cache de retratos do Comparador com `src/ui/utils/lruCache.ts` (D-14).
11. Corrija a especificação de cenários conforme a tabela da seção 5.

## Aceite

- `npm.cmd test` passa. Os seis testes-alvo aparecem como falha esperada.
- A linha de base bate com o CSV de referência.
- Nenhuma métrica da simulação mudou.
- `npm.cmd run typecheck` e `npm.cmd test` passam.

## Revisão humana

Pare depois da tarefa 6 e me mostre as diferenças, se houver. Se a linha de base não bater, o repositório mudou e eu preciso decidir como seguir.

## Entrega

Siga o "Formato da entrega" de `00-CONTEXTO.md`.
