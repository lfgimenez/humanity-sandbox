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

## Pacote H

Cada decisão traz o motivo e a alternativa descartada.

### H1. Casca, rotas e barra superior (D-01, D-06)
- **Rotas por hash:** `#/simular`, `#/comparar` e `#/novo`. Motivo: o botão Voltar do navegador funciona e a tela Novo experimento tem endereço. Alternativa descartada: estado local em `App`, que perdia a tela ao recarregar.
- **Preferências é um menu de engrenagem com o tema dentro.** Motivo: a barra fica com três grupos e o tema não ocupa um botão próprio. No celular o tema volta a ser um botão de 44 px, como no `celular.html`.
- **Só Reproduzir é botão cheio.** Relatório só vira botão principal quando a simulação chega ao horizonte. Motivo: um único destaque por tela.
- **Na tela Novo experimento nenhum dos dois modos fica marcado.** Motivo: a tela não pertence a Simular nem a Comparar.

### H2. Palco e painel de leitura (D-03, D-04, D-05)
- **"Cidade" mostra o mapa de distritos por padrão.** O Diorama 2.5D continua como alternativa, com o nome "Vista 3D", ao lado de "Distritos" e "Mapa". Decisão dada pelo dono.
- **As abas Estatísticas, Linhagens e Eventos saem do painel direito.** Linhagens vira uma aba interna de Pessoas, Eventos vira a Crônica e as estatísticas ficam na visão Gráficos do palco.
- **A nota da faixa e a da aba Nota vêm de `computeScenarioScore`.** Motivo: um número só em todo o app. A aba Nota diz "uma história possível" e leva ao Comparar até existir `scoreAcrossSeeds` (ver lista de `TODO(motor)`).
- **Glossário omitido.** Motivo: o texto do glossário não existe no repositório e inventá-lo seria criar conteúdo de domínio. Fica para o dono.
- **`EventsHighlightsPanel` apagado.** A Crônica cobre o mesmo conteúdo.

### H3. Novo experimento (D-08)
- **Tela inteira no lugar do modal `ScenarioConfigModal`**, que foi apagado. Seis perguntas prontas, seis controles principais e "Mais ajustes" com os outros 16.
- **O horizonte é uma lista (100, 200, 500, 1000 e o valor atual).** Motivo: o limite de 2.000 anos do comparador e o de 1.000 do modal eram um aviso a menos para o leitor. Alternativa: campo livre, que repetia a divergência.
- **Desafios só são contados na tela Novo experimento e entram pelo menu Intervir.**
- **Nome do cenário:** "Cenário próprio, N controles alterados". Mudar só semente ou horizonte não renomeia. Motivo: D-08.
- **Trocar de cenário com anos simulados pede confirmação** ("Recomeçar do ano 0?").

### H4. Comparar (D-09)
- **O Monte Carlo foi absorvido por "Ranking por sementes".** `MonteCarloView` foi apagado e suas faixas ficam no detalhe de cada cenário.
- **O ranking é montado na interface, cenário a cenário, com `runMonteCarloSim`.** Sementes 1 a N, as mesmas para todos os cenários. Motivo: o motor não tem `scoreAcrossSeeds`. Marcado `TODO(motor)`.
- **Empate técnico:** a mediana de cada cenário cai dentro da faixa mínimo–máximo do outro. Regra E, não OU. Motivo: com OU uma cadeia de cinco cenários virava empate.
- **"Depende da semente"** quando máximo menos mínimo é pelo menos 2,5 pontos. Limite escolhido pela dispersão vista nas rodadas de teste; vira parâmetro (`SPREAD_THRESHOLD`).
- **Perfis de peso:** só "Equilibrado" está ativo. Os outros aparecem desligados. Motivo: o motor tem um perfil só. `TODO(motor)`.
- **Resultados do ranking vivem em `CompareScreen`**, para não se perderem ao trocar de aba.
- **Comparador lado a lado:** um seletor de visão acima dos dois palcos, diferenças em p.p. (taxas) e em % (renda), eixos em pt-BR e sem animação.

### H5. Celular e tablet (D-10, D-11)
- **Abaixo de 640 px o cabeçalho é outro:** 56 px, nome do cenário com semente e horizonte, tema e um menu único (modos, Novo experimento, Intervir, Relatório, Suposições). Motivo: copiar `celular.html`. Entre 640 e 1023 px vale o cabeçalho de desktop, sem o nome do produto.
- **Palco com 62dvh no celular e 55dvh no tablet**, não 55dvh nos dois. Motivo: com 55dvh o mapa de distritos ficava pequeno demais no celular, depois das duas barras de controle. O painel de leitura vem abaixo, com 460 px de altura e cantos arredondados, e a página rola.
- **A folha inferior não tem estados recolhido e expandido.** O painel fica sempre aberto abaixo do palco e a página rola. Alternativa: folha arrastável, que exige gestos e foco em ordem. Não foi feita.
- **No celular a faixa de indicadores rola na horizontal**, com a nota primeiro. No tablet vale a grade de desktop.
- **O mapa de distritos usa duas colunas no celular** (`COLUMNS_PHONE`), para os cartões não encolherem a 35% do tamanho.
- **O botão de velocidade fica no menu "mais" do celular.** O `celular.html` tem um botão de 5×, que não coube junto com a linha do tempo em 375 px. Alternativa: esconder o ano.
- **Alvos de toque de 44 px** no cabeçalho, na barra de tempo, nas abas do painel e nos controles do palco no celular.

### D-07 e D-12 nas telas tocadas
- **Expectativa de vida e mortalidade infantil não ganham segunda média móvel.** O motor já entrega as duas suavizadas (M-08, M-10). Só "Filhos por mulher" (TFR) mostra a média de 10 anos com o valor anual em linha fina.
- **Texto:** "Renda por pessoa" (não "PIB per capita"), "Relatório", "Horizonte", "Lente", títulos em caixa de frase.

### Lista de `TODO(motor)` do pacote H
1. `scoreAcrossSeeds` e a faixa provável da nota: hoje o ranking roda `runMonteCarloSim` cenário a cenário.
2. Perfis de peso da nota (Bem-estar, Liberdade, Sustentabilidade).
3. `questionPt` nos presets: hoje `PRESET_QUESTIONS` em `src/ui/copy/presetQuestions.ts` guarda as perguntas.
4. Causa da mudança de regime: a coluna "Troca de regime" só conta ocorrências.
5. Aba Nota: a faixa de 20 sementes não aparece na própria aba. O botão "Ver a faixa em 20 sementes" abre o Comparar e roda o ranking.

### Fora do escopo, anotado para depois
- Limpar o parâmetro legado `colorblind` das funções de cor.
- As cores do canvas (`SCENE`) não são semânticas: seguem por constante em `theme/`.
- O glossário dentro de Suposições depende de texto do dono.
