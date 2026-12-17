# Regras do agente para o refinamento do Sandbox da Humanidade

Copie este arquivo para a raiz do repositório. Se a sua versão do Antigravity não ler `AGENTS.md`, cole o conteúdo como regra do workspace.

## Projeto

Simulador determinístico de sociedades. TypeScript, React 18, Vite 6, Tailwind 4, Recharts, Vitest. O motor fica em `src/engine` e roda em um Web Worker. A interface fica em `src/ui`.

O plano de trabalho está em `docs/refinamento/REFINAMENTO-HUMANITY-SANDBOX.md`, seção 10. Os códigos M-xx, S-xx, D-xx e F-xx se referem às seções 6 a 9 desse documento.

## Comandos

- `npm.cmd run typecheck`
- `npm.cmd test`
- `npm.cmd run build`
- `npm.cmd run battery -- --seeds 42 --years 500` (bateria sem interface)
- `npm.cmd run battery:check -- battery/bateria.csv` (critérios de aceite)

## Regras

1. Escreva o plano antes de editar e espere aprovação.
2. Um item por commit. A mensagem começa com o código do item.
3. Rode `typecheck` e `test` depois de cada item.
4. Mudança no motor entra com um teste que falha antes e passa depois.
5. Nunca apague nem afrouxe um teste para passar. Número exato de calibração vira faixa.
6. Nunca crie regra por `id` de regime, economia ou ambiente. Use parâmetro do módulo.
7. Nunca use `Math.random` ou `Date` em `src/engine`. A mesma semente repete a mesma história.
8. Não toque em arquivos fora do escopo do pacote. Anote achados em `docs/refinamento/ACHADOS.md`.
9. Procure código pelo nome da função. Os números de linha do documento são do commit `9ef27df`.
10. Interface: use os tokens de `src/ui/styles.css`. Sem cor hexadecimal e sem `.toFixed(` em componentes.
11. Texto de interface em português do Brasil, um termo por conceito (D-12 do documento).
12. Não faça `git push` nem deploy.
13. Pare nos pontos marcados como "Revisão humana".

## Testes-alvo

`tests/refinementTargets.test.ts` usa `it.fails` para comportamentos que o motor ainda não tem. Quando um item corrigir o comportamento, troque `it.fails` por `it`. Não mude a asserção.
