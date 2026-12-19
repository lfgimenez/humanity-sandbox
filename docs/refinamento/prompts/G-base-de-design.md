# Pacote G — Base de design

Cole depois de `00-CONTEXTO.md`. Detalhe completo na seção 10.9 de `docs/refinamento/REFINAMENTO-HUMANITY-SANDBOX.md`.

**Branch:** `refino/g-base-de-design`

## Objetivo

Tokens, fontes e componentes base. Nenhuma tela muda de estrutura.

## Antes de começar

Leia a seção 10.9 do documento e o texto completo de cada código citado abaixo. Escreva o plano (itens, arquivos, testes) e espere meu "ok".

## Tarefas

1. Cole `docs/refinamento/design/tokens.css` no topo de `src/ui/styles.css`, depois do `@import "tailwindcss"`.
2. Instale `@fontsource/ibm-plex-sans` (400, 500, 600) e `@fontsource/ibm-plex-mono` (400, 500). Importe no ponto de entrada. Remova a referência a Inter.
3. Copie `docs/refinamento/design/chartPalette.ts` para `src/ui/theme/`. Use nos gráficos e no canvas. Remova o botão "Daltônico".
4. Tema: classe `dark` no `<html>`, valor inicial por `prefers-color-scheme`, escolha guardada em `localStorage`.
5. Crie `src/ui/primitives/`: `Button`, `Tabs`, `Modal`, `Popover`, `Select`, `Card`, `Badge`. `Modal` usa `useAccessibleModal`. `Popover` fecha com Esc e com clique fora.
6. Troque as nove cascas de modal por `Modal` e as cinco cópias do seletor de cenário por um componente.
7. Troque cores soltas por tokens, um arquivo por commit. Comece por `text-slate-500`.
8. Regra de lint: sem cor hexadecimal e sem `.toFixed(` em `src/ui/**/*.tsx`, exceto em `theme/`.

## Aceite

- Nenhuma cor hexadecimal em `src/ui/components`.
- Os dois temas legíveis em todas as telas.
- Texto de leitura com 13 px ou mais; rótulo em caixa alta com 11 px ou mais.
- O popover da nota fecha com Esc e com clique fora.
- `npm.cmd run typecheck` e `npm.cmd test` passam.

## Revisão humana

Me mostre capturas da tela principal nos dois temas, ao lado de `prototipo/simular.html` e `prototipo/simular-claro.html`. Só cor e tipo devem ter mudado.

## Entrega

Siga o "Formato da entrega" de `00-CONTEXTO.md`.
