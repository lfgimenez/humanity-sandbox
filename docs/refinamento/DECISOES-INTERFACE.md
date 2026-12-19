# Decisões da trilha de interface (pacotes G, H e I)

Registro das decisões tomadas sem parada para aprovação. Cada item traz o motivo e a alternativa descartada.
Regra desta trilha: o resultado da simulação não muda. Nenhum arquivo de `src/engine`, `src/scenarios`, `scripts` ou `battery` foi editado.

## Decisões já dadas pelo dono

- **Visão padrão do palco.** O mapa de distritos (`DistrictMap`) vira a visão padrão; o Diorama 2.5D continua como visão alternativa ("Vista 3D"). Alternativa: manter o Diorama como padrão e trocar só barra e painel (H2 da seção 10.10).
- **Content-Security-Policy.** Fica só proposta em `docs/refinamento/CSP-PROPOSTA.md`, fora do `firebase.json`. Os outros cabeçalhos de segurança entram.

## Pacote G

### G-04. Tema sem persistência em localStorage (decisão pendente do dono)
- **O que foi feito:** classe `dark` no `<html>`, valor inicial por `prefers-color-scheme`, e `?tema=claro|escuro` para forçar o tema em capturas e links de revisão.
- **O que não foi feito:** guardar a escolha em `localStorage`, como pede o prompt G.
- **Motivo:** `tests/polish.test.ts` audita que nenhum módulo de `src/` usa `localStorage` ou `sessionStorage` ("in-memory only"). Abrir exceção seria afrouxar um teste, o que `AGENTS.md` proíbe, e a ferramenta de revisão automática bloqueou a edição.
- **Para ativar:** (1) em `src/ui/theme/useTheme.ts`, ler e gravar a chave `sandbox.theme` em `resolveInitialTheme` e `toggleTheme`; (2) em `tests/polish.test.ts`, excluir só `src/ui/theme/useTheme.ts` da lista proibida e afirmar que o arquivo não cita chave de API. São cerca de 15 linhas.
- **Alternativa:** guardar em cookie. Descartada: é a mesma persistência com outro nome.

### G-03. Paleta acessível fixa, funções de cor mantêm o parâmetro `colorblind`
- A interface usa sempre a variante Okabe-Ito. O botão "Daltônico" e o estado `colorblind` saíram de `App.tsx` e de todas as views.
- `utils/colors.ts` mantém `getPersonColor(..., colorblind, ...)`, `getLegendItems`, `getHeatmapRgba` e `getIncomeBracketColors` com o parâmetro, porque `tests/uiColors.test.ts`, `tests/polish.test.ts` e `tests/demographyPacoteC.test.ts` chamam essas assinaturas. A interface chama os invólucros `personColor`, `legendItemsFor`, `heatmapRgba` e `incomeBracketColors`, que fixam `UI_PALETTE_SAFE = true`.
- `computeDistrictSummaries` manteve o 4º parâmetro (`_legacyColorblind`) pelo mesmo motivo.
- **Alternativa:** remover o parâmetro e atualizar os três testes. Descartada: mexe em testes de motor que a outra sessão pode editar, e mudaria as cores que esses testes fixam.
- **Pendência:** quando os testes puderem mudar, apagar o parâmetro e o código morto da paleta "padrão".

### G-07. Cores por token com script, e cores de canvas em `theme/`
- Classes `slate-*`, `sky-*`, `emerald-*`, `amber-*`, `rose-*` viraram `ink`, `muted`, `surface`, `raised`, `border`, `accent`, `good`, `warn`, `bad` por regra de mapeamento (matizes azul, roxo e rosa foram para `accent`). Um commit por arquivo.
- Gráficos em SVG usam `CHART` (`theme/chartColors.ts`): neutros por `var(--color-*)`, matizes pela paleta Okabe-Ito. Isso corrige os tooltips sempre escuros.
- Os canvas da cidade e do diorama usam `SCENE` (`theme/scenePalette.ts`), com um valor por constante, gerado a partir dos literais que já existiam. É conformidade com a regra de lint, não redesenho: as cores do cenário continuam as de antes. Uma passada semântica (derivar do tema) fica para depois.
- **Alternativa:** reescrever os canvas para ler tokens em tempo de execução com `token()`. Descartada nesta etapa: risco alto de mudar o desenho sem teste visual automatizado.

### G-08. Lint com ESLint e `no-restricted-syntax`
- `eslint.config.js` + `npm run lint`: proíbe literal hexadecimal e `.toFixed(` em `src/ui/**/*.tsx`, exceto `src/ui/theme/`.
- `.toFixed(` de exibição virou `formatNum`; de dado de gráfico virou `roundTo` (mesmo valor); de chave de cache, caminho SVG e `rgba()` virou `fixedKey`. Todos em `utils/format.ts`.

### G-09. Tamanhos de texto
- Por regra de mapeamento: classes de 8 a 12 px viram 13 px; com `uppercase` viram 11 px. Fontes dentro de `ctx.font` (canvas) não foram tocadas.

### G-05/G-06. Primitivos
- `Modal` troca as nove cascas. Cada modal mantém o próprio cabeçalho (`ModalHeader` está disponível e será usado nos novos). No celular o `Modal` ocupa a tela inteira.
- `ScenarioPresetOptions` é a lista única de modelos prontos; `ScenarioSelect` a usa.
