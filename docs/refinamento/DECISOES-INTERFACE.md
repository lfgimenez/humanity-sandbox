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

## Pacote I. Acabamento (D-13 a D-16)

### D-15. Segurança e metadados
- **Cabeçalhos em `firebase.json`:** `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` e `Permissions-Policy` com câmera, microfone, geolocalização, pagamento, USB e `interest-cohort` desligados. Motivo: o app não usa nenhum desses recursos.
- **`Content-Security-Policy` fica só em `docs/refinamento/CSP-PROPOSTA.md`.** Decisão do dono: a política pode quebrar a narração do Gemini, e isso só aparece testando num canal de pré-visualização com a chave ligada. O documento traz a política, o motivo de cada linha e o roteiro de teste. Alternativa: `Content-Security-Policy-Report-Only` já em produção. Não foi feita porque também mexe no `firebase.json` publicado.
- **`index.html`:** descrição, favicon em SVG embutido (não existe pasta `public/` e o pacote não pode criar uma fora do escopo), `theme-color` para claro (`#f4f6f7`) e escuro (`#0c1418`), Open Graph sem `og:image` (não há imagem no repositório).
- **Texto da chave Gemini:** manda restringir a chave ao endereço publicado e avisa que os fatos da simulação vão ao Google quando há chave. Antes citava `localhost`.
- **Não feito:** conferir os identificadores de modelo de `src/ui/narrative/geminiNarrator.ts` na documentação da API e listá-los pela API. Sem acesso à chave, a conferência não é verificável aqui.

### D-16. Arquivos grandes
Cada divisão é um commit, sem mudança de comportamento.
- `NarrativeSummaryModal` perdeu a cópia do painel da chave e usa `scenarios/GeminiKeyPanel` (prop `showAutoDiary` para a opção do diário). De 1109 para 940 linhas.
- `ScenarioComparatorView` entregou `ComparatorOverlayChart` e `ComparatorDiffRow`.
- `CityMapCanvas` entregou as funções de formas ao módulo `map/drawShapes.ts`. Chega a 1409 linhas.
- **Atualização (pacote K):** o que está listado a seguir como "não feito" foi feito no pacote K, exceto o que a seção "Pacote K, D-16" diz que ficou. Texto original:
- **Não feito, por escolha:** dividir o desenho estático, o de pessoas e a câmera do mapa; `diorama/render.ts`; `useStatsSeries`, `StatsTabs` e `ExpandedStatsModal` no painel de gráficos; `PersonPanel`; `useSimulation`; `SimulationScreen`, `useGlobalShortcuts` e `ModalHost` no `App`. Motivo: essas partes compartilham estado e efeitos com o componente, e a divisão pede reescrever os efeitos. Sem teste visual automático do canvas, o risco de mudar o resultado na tela é maior que o ganho. Alternativa: dividir só por arquivo, copiando o código. Não resolve o acoplamento.

### D-13. Acessibilidade
- **Contador de modais** (`hooks/modalCounter.ts`), ligado ao `useAccessibleModal`. Os atalhos de Espaço e das setas só valem com zero modais abertos, inclusive nos modais das telas Comparar e Novo experimento, que antes não entravam na conta do `App`. Teste: `tests/uiModalCounter.test.ts`.
- **Diorama:** `role="img"` com o resumo por distrito no rótulo, lista de botões reais por distrito (escondida, aparece ao receber o foco) e sem animação contínua com `prefers-reduced-motion`.
- **Mapa:** `aria-pressed` em Balões, rótulo no mapa de calor. **Comparador:** rótulo no controle de ano.
- **Crônica:** só anuncia o último evento com a simulação pausada (`aria-live="off"` durante a reprodução, já feito em H2).
- **Alternativa não feita:** camada HTML sobre o mapa com um elemento por habitante. O custo com 1000 habitantes é alto. A busca na aba Pessoa já dá acesso por teclado a cada pessoa.

### D-14. Desempenho
- **`React.memo`** em `AppHeader`, `IndicatorStrip`, `Transport`, `ReadingPanel` e `CivilizationStage`.
- **Gráficos a 4 Hz** durante a reprodução (`useThrottledValue`, 250 ms) só na visão Gráficos. Com a simulação pausada, vale o valor na hora.
- **`devicePixelRatio` limitado a 2** no mapa e no Diorama.
- **Já feitos antes:** redução a 300 pontos (D-07) e `ErrorBoundary` por região (palco, painel, estatísticas).
- **Não feito:** dois contextos (tempo e dados). Exige dividir `useSimulation`, que ficou fora de D-16 pelo mesmo motivo. A linha do tempo da pessoa já só é buscada ao pausar ou ao trocar de pessoa.

## Pacote J. Funcionalidades (ligar a interface ao motor)

Cada decisão traz o motivo e a alternativa descartada. A conferência na tela não foi feita (sem navegador nesta sessão).

### F-01. Ranking com `runScoreAcrossSeedsPool` (resolve `TODO(motor)` 1 e 5 do pacote H)
- **Fonte única.** O ranking (`useRanking`/`runRankingJob`) chama `runScoreAcrossSeedsPool` de `workerClient.ts`, um cenário por vez, com as sementes 1 a N iguais para todos, e cancela por `AbortSignal`. A tabela mostra mediana, faixa p10–p90 e parcela extinta (`SeedScoreSummary`).
- **Empate técnico** vem de `isTechnicalTie` do motor (diferença das medianas menor que o desvio entre sementes). A regra da interface (mediana de cada um dentro da faixa mínimo–máximo do outro) saiu. O teste `tests/uiRankingModel.test.ts` foi reescrito para o resumo do motor.
- **"Depende da semente"** passa a medir p90 menos p10 (limite `SPREAD_THRESHOLD` = 2,0 pontos, antes 2,5 sobre mínimo–máximo), porque a faixa p10–p90 é mais estreita que a mínimo–máximo.
- **Coluna "Troca de regime" saiu.** O resumo de nota não traz regime. Entrou a coluna "Extinção" (n de N sementes). Alternativa descartada: rodar `runMonteCarloSim` também, o que dobraria o custo do lote.
- **Detalhe do cenário** (faixas ao longo do tempo) roda `runMonteCarloSim` só quando alguém abre o cenário, com as mesmas N sementes do ranking e cancelamento ao fechar. Os botões "Relatório e IA" ficam desligados até o resultado chegar.
- **Menos de 20 sementes** (`MIN_SEEDS_FOR_RANKING`): aviso "a ordem do ranking é pouco confiável". O campo continua aceitando de 5 a 50.
- **Aba Nota:** botão "Calcular a faixa em 20 sementes" (hook `useSeedBand`, mesma fonte). Mostra mediana, p10–p90 e parcela extinta. O horizonte é o do cenário, entre 50 e 300 anos, para terminar em segundos. Sem a faixa, a aba escreve `SINGLE_SEED_NOTE_PT` ("uma história possível"). O botão para o Comparar continua, como "Comparar com outros cenários".

### F-06. Perfis de peso na tela Comparar (resolve `TODO(motor)` 2 do pacote H)
- Os quatro perfis de `SCORE_WEIGHT_PROFILES` (Equilibrado, Bem-estar, Liberdade, Sustentabilidade) são botões ativos. O perfil escolhido vai como `weights` ao `runScoreAcrossSeedsPool`. A tela mostra a descrição e os pesos em pontos percentuais, na ordem dos pilares.
- **Como o ranking muda:** quando o lote termina com um perfil diferente do lote anterior, a tabela ganha a coluna "Frente ao <perfil anterior>" ("sobe 2 posições", "cai 1 posição", "mesma posição", "novo"). Se o perfil escolhido difere do da tabela, aparece o aviso "a tabela usa o perfil X; rode de novo".
- **Modo livre não foi feito.** `ScoreOptions.weights` aceita pesos livres, mas o editor de sete controles com normalização pede desenho próprio. Fica para depois. O interruptor `normativeFreedomPenalty` também não entrou (não estava nos itens).

### S-08 e S-05. Nomes da nota e referência do Ano 0
- "Score Geral", "Score Composto", "Score Anual" e "Score por Pilar" viraram "Nota do cenário" (trajetória) e "Nota do ano" (retrato) em `NarrativeSummaryModal`, `ComparatorReportModal`, `MonteCarloReportModal`, `MonteCarloResultPanel`, `ScenarioComparatorView`, `advancedReports`, `geminiNarrator`, `reportBuilder` e `src/ui/README.md`. `TopBar`, `IndicatorStrip` e `ScoreBadge` já usavam os nomes certos; `ScoreBadge` agora lê `SCORE_NAMES_PT` e `SINGLE_SEED_NOTE_PT`.
- **Literais em texto, não importados.** Os textos de relatório e os JSX escrevem "Nota do cenário" e "Nota do ano" por extenso, em vez de interpolar `SCORE_NAMES_PT`. Motivo: a troca ficou mecânica e legível, e o teste `tests/uiScoreNames.test.ts` trava a divergência (proíbe "Score Geral/Composto/Anual" em `src/ui` e confere que `SCORE_NAMES_PT` bate com os rótulos). Alternativa descartada: interpolar a constante em cada string, que obrigava reescrever dezenas de templates.
- **Teste de relatório atualizado:** `tests/scoringAndAdvancedReports.test.ts` esperava os rótulos antigos. Agora espera "Nota do ano (0–10)", "## Nota do cenário por pilar (0–10)", "Nota do cenário" (linha de distribuição do Monte Carlo), "## Nota do cenário por pilar", "Nota do cenário (0–10)" e "Nota do ano (p50)". Nenhuma asserção numérica mudou.
- **Ano 0 sem nota.** A faixa de indicadores mostra "—" e "Aparece depois da primeira simulação" no Ano 0; a aba Nota diz para apertar Reproduzir.
- **S-05.** Todo `computeSnapshotScore` em `src/ui` passa `{ reference: <Ano 0 da execução> }`: `ScenarioComparatorView` (série, nota do ano e diferença, uma referência por lado), `advancedReports` (linha "Nota do ano" do comparador, uma referência por lado) e `reportBuilder` (marcos da trajetória). `computeScenarioScore` já usa o Ano 0 por padrão. O teste de código-fonte confere que nenhuma chamada fica sem `reference`.
- **Não feito:** o interruptor `normativeFreedomPenalty` (S-01), fora dos itens.

### M-16. "Índice de escassez"
- O rótulo "Índice de preços" saiu do gráfico de estatísticas (título e série em `statsCharts.ts`) e da linha do relatório (`reportBuilder.ts`). O campo continua `priceIndex` no motor. Teste: `tests/uiRotulos.test.ts`.

### F-02. "Por que isso aconteceu" com os dados do evento (resolve `TODO(motor)` 4 do pacote H)
- `explainEvent(evento, tipo)` em `src/ui/copy/eventExplanations.ts`. Na troca de regime com `metadata`, o botão mostra o texto geral, as causas (`metadata.causes`, separadas por ponto e vírgula), o tipo de transição (`transitionType`, violenta ou pacífica, com `conflictYears`) e o risco de ruptura (`hazard`). Sem `metadata` ou em outros tipos, o texto geral de antes.
- **Diferença do prompt J:** o prompt fala em `causalBreakdown` com três fatores e valor. `causalBreakdown` está nas métricas anuais (`YearMetrics`), não no evento de troca de regime, e o pedido desta sessão manda usar `metadata.causes`, `transitionType` e `violent`. A interface mostra as causas como lista, sem valor numérico separado. Os números vêm embutidos no texto do motor ("legitimidade 18%").
- Teste: `tests/uiEventExplanations.test.ts`.

### F-08. Faixa de regime com um segmento por período
- A faixa já tinha um segmento por período (`buildRegimeSpans`, pacote H). Esta etapa liga cada segmento ao evento `regime_change` que o abriu (`annotateRegimeSpans`: mesmo regime de destino, ano a um de distância). A dica de cada segmento diz como o regime entrou ("Entrou por golpe militar (violenta, 2 anos de conflito)"), e transição violenta leva uma borda esquerda no tom de alerta. Um parágrafo só para leitor de tela lista todos os regimes (`aria-describedby` da linha do tempo).
- Estado vazio: sem eventos ou sem métricas, a faixa não tem segmentos nem texto extra. Testes em `tests/uiStagePacote.test.ts`.
- **Não conferido no navegador:** a borda de transição violenta e o contraste dos dois tons alternados.

### F-09. Aviso de modelo de brinquedo
- O aviso existia na aba Nota, em Novo experimento e no README. Passa a vir de uma constante só (`TOY_MODEL_NOTE_PT` em `src/ui/copy/toyModel.ts`), usada na aba Nota, na dica do selo da nota (faixa de indicadores) e acima da nota em `NarrativeSummaryModal`, `ComparatorReportModal` e `MonteCarloReportModal`.
- **Relatórios exportados:** os três Markdown (simulação, comparador, Monte Carlo) trazem o aviso em citação logo depois do resumo. O da simulação acrescenta que a nota vem de uma semente ("uma história possível").
- Teste: `tests/uiRelatorioAviso.test.ts`.
- **Não conferido no navegador:** o espaçamento do aviso nos três modais.

### F-10. Cenário e semente no `location.hash`
- **Formato:** `#/simular?cenario=<id>&semente=<n>&anos=<n>` (também em `#/comparar` e `#/novo`). Ao abrir um link com esses parâmetros, o app aplica o cenário pronto com a semente e o horizonte pedidos. Depois, a cada mudança de cenário, semente, horizonte ou rota, o hash é reescrito com `history.replaceState` (não enche o histórico do Voltar). Trocar de rota mantém os parâmetros (`hashWithRoute`).
- **Só cenários prontos viajam no link.** Cenário montado em Novo experimento não cabe numa URL curta; nesse caso o hash fica só com a rota e "Copiar link do cenário" aparece desligado, com a dica "Só cenários prontos têm link". Alternativa descartada: codificar a configuração inteira em base64, que gera links enormes e frágeis diante de mudanças no tipo `ScenarioConfig`.
- **Valores inválidos:** cenário desconhecido ignora o link; semente fora de 0 a 4294967295 ou horizonte fora de 1 a 2000 caem nos valores do cenário pronto.
- **Colar outro link na mesma aba** (evento `hashchange`) aplica o novo cenário, com o diálogo "Trocar de cenário?" quando já há anos simulados.
- **"Copiar link do cenário"** fica em Preferências (desktop) e no menu do celular. Mostra "Link copiado" por 2 segundos.
- Testes: `tests/uiShareLink.test.ts` (ida e volta do link, estado vazio, valores inválidos, cenário editado, troca de rota). **Não conferido no navegador:** a abertura real do link, a cópia para a área de transferência e o diálogo de troca. Não há teste de renderização (sem jsdom no projeto).

### M-20. Painel de decretos com custo, ano de liberação e recusa
- Foi mudança pequena, então entrou. O painel escreve a regra (4% do PIB do último ano, pago pelo tesouro, intervalo de 10 anos). Cada decreto dentro do intervalo mostra "Disponível a partir do Ano X" e o botão fica desligado. Com tesouro menor que o custo, o cartão avisa que o efeito sai proporcional. O alerta de recusa mostra a descrição do evento `decree` com `metadata.refused` quando a recusa é do ano atual.
- `decreeStatus` (`src/ui/utils/decreeStatus.ts`) chama `decreeAvailableFromYear` do motor com um estado parcial (só `year` e `appliedDecrees`, que é o que a função lê), por isso o cast. Se o motor passar a ler outro campo, o teste `tests/uiDecreeStatus.test.ts` deve quebrar.
- **Correção de defeito:** `useSimulation.applyDecree` registrava como aplicado todo decreto, inclusive o recusado. Agora o decreto recusado (`metadata.refused`) não entra em `appliedDecrees`.
- **Não conferido no navegador:** layout do aviso e dos botões desligados.
- **Não feito:** a lista de decretos recusados na Crônica.

### Situação da lista de `TODO(motor)` do pacote H
1. `scoreAcrossSeeds` e a faixa da nota: resolvido (F-01).
2. Perfis de peso: resolvido (F-06); falta o modo livre.
3. `questionPt` nos presets: segue aberto, fora do escopo do pacote J (`src/scenarios` não pode ser editado nesta trilha).
4. Causa da mudança de regime: resolvido (F-02).
5. Faixa de 20 sementes na aba Nota: resolvido (F-01, botão "Calcular a faixa em 20 sementes").

### Fora do pacote J, anotado
- F-03, F-04, F-05, F-07 e o interruptor `regimeLocked` não foram feitos, como pedido.
- Pendências de interface da trilha do motor que seguem abertas: interruptor `normativeFreedomPenalty`, modo livre de pesos, razão de dependência e mortes prematuras no painel de estatísticas, traços de comportamento no editor de cenário, percentual de votos nas eleições e `privateReligion` no perfil da pessoa.

## Pacote K. Segunda rodada da interface

Cada decisão traz o motivo e a alternativa descartada. Conferido no navegador embutido do app (dev server e build de preview).

### K1. Confronto com o protótipo
Diferenças, o que foi corrigido e o que ficou de propósito: `CONFRONTO-PROTOTIPO.md`. Capturas regravadas em `capturas/k-*`.
- **Mapa de distritos ajustado à altura real do palco** em vez de um tamanho fixo de ponto. Alternativa: manter o ponto fixo e rolar. Descartada: esconde distritos no 1024 px.

### F-03. Aba Economia (livro-razão)
- O livro-razão só é buscado com a aba ativa e a simulação pausada, porque `getState()` do worker copia o estado inteiro. Alternativa: buscar a cada ano. Descartada: travaria a reprodução.
- O comparador de dois cenários não mostra a aba. Cada lado teria que carregar o seu livro-razão. Fica para depois.
- Modelo puro e testado em `ledgerModel.ts` (`tests/uiLedgerModel.test.ts`).

### F-04. Sensibilidade
- Cinco valores igualmente espaçados na faixa do controle, cada um com uma rodada de Monte Carlo. Alternativa: varrer por passo fixo. Descartada: faixas diferentes (0 a 1 e 0 a 100) dariam números de pontos diferentes.
- Força do efeito: forte a partir de 1 ponto de nota, moderada de 0,3 a 1, fraca abaixo. Se o efeito for menor que metade da faixa p10–p90, a leitura diz que é ruído. Limites escolhidos para casar com a leitura do ranking (empate técnico).

### F-07. Modo validação
- As cinco referências (expectativa de vida 73, filhos por mulher 2,3, Gini 0,40, mortalidade infantil 27, capital/produto 3,0) são valores redondos de memória de fontes públicas (ONU, Banco Mundial, Penn World Table), com faixa de tolerância. Alternativa: citar o ano e o país de cada uma. Não feita: o app diz "mundo real, valores de referência" e não afirma precisão. Quem quiser trocar edita `validationModel.ts`.
- Achado que não foi escondido: no ano 0 o Gini do Baseline é 0,55, fora da faixa de 0,30 a 0,50. Nos 50 anos o Baseline fica dentro nos cinco. O teste afirma as duas coisas.
- F-05 continua com a sessão do motor.

### K3. Pendências de tela
- **Modo livre de pesos:** seis controles que o app normaliza para somar 100%. O rótulo do perfil carrega os pesos (`Livre (25/20/…)`), para o aviso de "perfil diferente" funcionar. Pesos todos zero voltam ao equilibrado. Alternativa: campos numéricos. Descartada: o controle deslizante mostra a troca entre pilares.
- **`normativeFreedomPenalty`: não feito.** `runScoreAcrossSeedsPool` só repassa os pesos; ligar o interruptor pede três edições no motor (`types.ts`, `workerClient.ts`, `simulation.worker.ts`), fora do escopo desta sessão. O pedido com o trecho de código está em `K-pedidos-ao-motor.md` na pasta de notas. Alternativa: um interruptor que não faz nada. Descartada.
- **`regimeLocked`:** caixa "Manter o regime fixo" em "Mais ajustes" e leitura na importação de JSON (só booleano; outro tipo é rejeitado com mensagem). Conta no total de controles alterados.
- **Razão de dependência e mortes prematuras:** dois gráficos em Demografia, mais as linhas na tabela de estatísticas.
- **Eleições:** aparecem na Crônica com vencedor, percentual de votos, número de candidatos e se o governo da vez perdeu. Não entram na linha do tempo do rodapé, para não poluir. Alternativa: marca própria na linha. Descartada: já há uma marca por troca de regime.
- **`privateReligion`:** o dado não está no retrato anual da pessoa, então o botão "Ver fé privada" lê o estado completo do motor sob demanda, só da pessoa viva, no último ano e com a simulação pausada. Alternativa: esperar o motor colocar o campo no retrato. O pedido está nas notas. Quando o campo entrar no retrato, a leitura pode passar a valer em qualquer ano e o botão deixa de ser necessário (troca ainda não feita).

### K4. Divisões de arquivo (D-16)
Cada uma num commit, sem mudar comportamento, conferida no navegador.
- `App`: 570 para 324 linhas (`SimulationScreen`, `ModalHost`, `useGlobalShortcuts`).
- `FullStatsPanel`: 390 para 246 (`statsSeries`, `StatsTabs`, `ExpandedStatsModal`).
- `PersonPanel`: 821 para 162 (sete componentes em `components/person/`). O estado da fé privada foi para `PersonHeader`, que é quem o usa.
- `CityMapCanvas`: 1409 para 873 (`drawStaticLayer`, `drawAvatars`, `useMapCamera`).
- `IsometricDioramaView`: só a geometria (`isoGeometry`), 823 para 738. O resto é um único `useCallback` de desenho que mistura geometria e estado, e dividir pede reescrevê-lo.
- **Teste ajustado, sem afrouxar:** `tests/errorBoundary.test.ts` lia só `App.tsx` para achar as três regiões protegidas (`palco`, `painel`, `estatísticas`). Elas foram para `SimulationScreen.tsx`, então o teste agora lê os dois arquivos. As asserções são as mesmas.
- **`useSimulation` (575 linhas) não foi dividido.** É um hook só, com um estado grande ligado ao worker. Dividir cria dois hooks que precisam trocar referências e ordem de efeitos, sem teste que pegue uma regressão. Alternativa: extrair só funções puras. Há poucas. Fica como dívida.

### K5. Acessibilidade
Detalhes em `ACESSIBILIDADE.md`. Decisões:
- **Novo token `--color-control-border`** para contorno de campo e botão secundário (3:1, WCAG 1.4.11). Alternativa: escurecer `--color-border` para todos. Descartada: divisórias e cartões ficariam pesados.
- **Tons de bom, aviso e ruim do tema claro, e ruim do escuro, ajustados** para que o texto em selo translúcido passe de 4,5:1. Alternativa: texto de selo em cor de tinta. Descartada: perde a leitura por cor que o resto do app usa.
- O que só leitor de tela real e teste com pessoa cobrem está listado no documento.

### K6. CSP
Política como `<meta http-equiv>` atrás de `VITE_CSP=1`, só no build. Teste local sem violações no console; narração do Gemini e exportação não testadas (precisam da chave do usuário). `firebase.json` intacto. Detalhes e roteiro em `CSP-PROPOSTA.md`. Alternativa descartada: ligar a política também no servidor de desenvolvimento (precisaria de `'unsafe-inline'` para o React Refresh e testaria outra política).

### K7. Identificadores de modelo do Gemini
Conferidos em 19/12/2026 nas páginas públicas de modelos e de descontinuação da API do Gemini (`ai.google.dev` redireciona para `aistudio.google.com/docs`):
- `gemini-3.5-flash-lite`: existe, estável. É o padrão do app. Sem data de desligamento.
- `gemini-4-hydrogen`: existe, listado na tabela de modelos Gemini 4 sem rótulo de estado. Sem data de desligamento.
- `gemini-3.1-flash-lite`: existe, estável, **mas está descontinuado com desligamento em 7 de maio de 2027**, e a substituição indicada é `gemini-3.5-flash-lite`.
Nenhum é obsoleto hoje, então nada foi trocado. **Pendência com prazo:** tirar `gemini-3.1-flash-lite` da lista de `geminiNarrator.ts` antes de maio de 2027. Alternativa: tirar já. Não feita: a regra era trocar só o que estivesse claramente obsoleto, e ele ainda funciona. O teste real com chave é do dono.

