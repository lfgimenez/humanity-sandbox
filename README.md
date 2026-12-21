# Sandbox da Humanidade

Simulador determinístico de sistemas sociais em tempo contínuo anual para explorar como regimes políticos, sistemas econômicos, políticas religiosas, cultura, demografia e choques globais moldam uma cidade fechada ao longo de séculos.

**Aplicação online:** [`https://humanity-sandbox.web.app`](https://humanity-sandbox.web.app)

> **Aviso de Modelagem (Modelo de Brinquedo):** Todos os coeficientes e regras de transição deste simulador são **heurísticas ajustáveis** para comparação contrafactual de cenários — não representam previsões científicas, econômicas ou demográficas reais. Todas as premissas estão documentadas no botão **Suposições** dentro do aplicativo e em [`src/engine/assumptions.ts`](src/engine/assumptions.ts).

---

## Como Executar

**Pré-requisitos:** Node.js 20+ e npm (no Windows com PowerShell, utilize `npm.cmd`).

```powershell
# Instalar dependências
npm.cmd install

# Iniciar servidor de desenvolvimento (http://localhost:5173/)
npm.cmd run dev

# Checagem estrita de tipos TypeScript
npm.cmd run typecheck

# Executar suíte completa de testes automatizados
npm.cmd test

# Gerar build de produção (dist/)
npm.cmd run build
```

---

## Arquitetura do Sistema

- **Motor puro e determinístico (`src/engine/`, `src/data/`, `src/scenarios/`):**
  - Zero dependências de DOM, React ou LLM; zero uso de `Math.random()`.
  - Toda aleatoriedade passa pelo PRNG determinístico `mulberry32` (`src/engine/prng.ts`). Mesma semente + mesmo cenário produzem exatamente a mesma história.
  - Execução isolada em **Web Worker** (`src/engine/simulation.worker.ts` / `workerClient.ts`) com deltas incrementais (`STEP_DELTA`) e consultas sob demanda (`GET_SNAPSHOT`, `GET_PERSON_TIMELINE`, `GET_LINEAGES`, `APPLY_DECREE`, `UPDATE_POLICIES`, `SET_DURATION`, `ADD_CHALLENGE`, `REMOVE_CHALLENGE`, `FORK`, `RUN_MONTE_CARLO`).
  - **Modo leve para Monte Carlo (`lightMode: true` em `simulation.ts`) + pool paralelo de workers (`runMonteCarloPool` em `workerClient.ts`):** pula snapshots por pessoa, descarta eventos individuais retendo apenas marcos macro (`regime_change`, `election`, `global_event`, `civilization_end`) e poda pessoas falecidas ao fim de cada ano — preservando **paridade bit-a-bit** no estado do PRNG, métricas e `Score Composto`, executando `N` sementes em paralelo via `Math.min(4, hardwareConcurrency || 2)` workers descartáveis com progresso por semente e cancelamento imediato (`AbortController` + `worker.terminate()`).
- **Coorte inicial (`humanidade_100.json` → `src/data/loader.ts`):**
  - 100 personagens iniciais distribuídos nos 5 distritos residenciais (`Centro`, `Distrito Industrial`, `Bairro Popular`, `Bairro Alto`, `Zona Agrícola`), com ruído inicial de ±20% por semente, concentração patrimonial realista (top 1% com ~40% da riqueza), conversão dos 5 eixos de valores (`authority`, `tradition`, `collectivism`, `nationalism` em `−1` a `+1` e `pragmatism` em `0` a `1`), religiosidade, laços bidirecionais e `expansionReserves` para investimento público/comunal fracionário acumulável.
- **Domicílios e topologia compartilhada (`households.ts`, `cityLayout.ts`):**
  - Grade 48×32 com 6 distritos não sobrepostos + 5 marcos cívicos (`Prefeitura`, `Hospital Central`, `Escola Pública`, `Templo Principal`, `Tribunal`).
  - Casais, dependentes e órfãos acolhidos vivem em `Household` compartilhados; bloqueio de união entre parentes próximos, equilíbrio estrutural setorial (`computeTargetSectorJobs`) e herança exata via `partnerIdAtDeath`.
- **Persistência exclusivamente em memória & Deploy contínuo:**
  - Nenhuma informação (cenários, caches de replay, diários ou chave opcional da Gemini API) é persistida no armazenamento do navegador (`tests/polish.test.ts`). Exportações e backups ocorrem via arquivos **JSON** (`schemaVersion: 2`), **CSV** e **Markdown (`.md`)**.
  - Deploy automático em Firebase Hosting (`humanity-sandbox`) via `.github/workflows/firebase-hosting-merge.yml` (`firebase.json`).

---

## Funcionalidades Principais

### 1. Palco Visual Multi-Visão (`CivilizationStage.tsx`) & Controles de Tempo Flexíveis
- **4 modos visuais sincronizados no palco principal (`src/ui/components/views/`):**
  - **Diorama Vivo (`IsometricDioramaView.tsx`):** cidade 2.5D isométrica evolutiva por nível tecnológico, praça cívica central, canal fluvial/árvores sensíveis ao clima, agentes destacados e efeitos de eventos/desafios.
  - **Núcleos & Fluxos (`LivingHubsView.tsx`):** distritos proporcionais por população, fluxos migratórios entre núcleos e alertas setoriais.
  - **Rio do Tempo (`CivilizationRiverView.tsx`):** fluxo histórico secular clicável alternável entre faixas de renda, religiões e espectro político.
  - **Mapa 2D (`CityMapCanvas.tsx`):** grade clássica 48×32 em Canvas com camada estática offscreen, loop rAF, suporte a Pointer Events/pinça, adensamento automático acima de 260 habitantes e animações por desafio.
- **7 modos de cor + 3 mapas de calor por distrito:** Renda, Saúde, Felicidade, Religião, Etnia, Idade e Escolaridade; mapas de calor de Riqueza, Felicidade e Saúde; paleta daltônica **Okabe-Ito**.
- **Horizonte flexível e navegação temporal:** duração configurável de **`1` a `2000` anos** (padrão `100`), ajustável **ao vivo na barra inferior** sem reiniciar a simulação (mais botão rápido `+50a`), Play/Pausa (`Espaço`), velocidades `1x` / `5x` / `20x`, `-1a` (`←`), `+1a` (`→`), `+10a` (`Shift + →`), replay e `Acompanhar`.

### 2. Painel do Personagem, Diário Anual & Biografia Póstuma
- Busca rápida, chips de acompanhados (`pin`), indicadores vitais, 5 eixos de valores, linha do tempo clicável por marco e mini-gráficos individuais.
- **Diário Anual (1ª pessoa, 2–3 frases)** gerado de forma 100% factual a partir do snapshot atual, do ano anterior e dos eventos reais.
- **Biografia Final (3–5 frases)** exibida automaticamente quando o personagem morre, além de árvore genealógica e rede de laços clicável.

### 3. Dashboard de Estatísticas & Raio-X Causal
- **Modo Expandir:** abre o dashboard em modal amplo de 2 colunas para análise das séries temporais.
- **Filtro de Marcos:** alterne entre `Nenhum`, `Crises & Regimes` (padrão) e `Todos`.
- **4 sub-abas especializadas (`FullStatsPanel.tsx`, eixo X alinhado ao Ano 0):**
  - **Demografia:** Pirâmide etária interativa por sexo e faixa quinquenal, População & Domicílios, Nascimentos & Óbitos, Expectativa de vida (`e0`), Fertilidade Total (`TFR` com reposição `2,1`) e Mortalidade Infantil (`‰`).
  - **Economia:** PIB per capita (`US$`), Índice de Preços (base `1,00`; faixa configurada `0,70–4,00` com piso `0,98` em planejamento e reversão anual para `1,0`, observado `0,94–1,57`), Desigualdade (Gini de renda e patrimônio), Faixas de Renda (`%`; pobreza extrema `<= US$ 785/ano` indexada ao custo de vida, abaixo do custo base de subsistência adulta de `US$ 900/ano`), Desemprego & Setor Informal (`%`), Meio Ambiente & Fertilidade do Solo (`%`) e Progresso Tecnológico (`×`; taxa base `0,5%–3,0%/ano` amortecida para `~0,45%–0,57%/ano` com Estado).
  - **Cultura & Política:** **Bússola Política 2D (Esquerda ↔ Direita × Libertário ↔ Autoritário)** (`PoliticalCompassCard.tsx`), **Raio-X Causal** (Legitimidade e Felicidade com `valor / máx` e `Δ` anual), **Espectro Esquerda ↔ Direita**, Legitimidade (`%`), Felicidade & Saúde (`0–100`), Escolaridade (`0–5`), Fome Média (`%`), Religiões (`%`), **5 Eixos de Valores Médios** e Religiosidade Média (`%`).
  - **Grupos:** curvas de felicidade por Religião, Etnia, Sexo, Faixa de Renda ou Distrito e tabela comparativa `Ano 0 → Ano X` com tamanho da amostra (`n`).
- **Aba Linhagens & Líderes (`LeadersLineagesPanel.tsx`):** Chefe de Estado/Governo em exercício, top 5 líderes de opinião emergentes e legado genético das 100 linhagens fundadoras.

### 4. Experimentação Contrafactual: Regimes, Ambientes, Decretos, Fork, Comparador & Monte Carlo
- **Configurar Cenário:** **22 presets curados em 4 categorias**, **18 modelos de governo**, **9 sistemas econômicos**, **6 ambientes iniciais de cidade** (`CITY_ENVIRONMENTS`), 6 políticas religiosas, semente, duração e agenda de eventos. Na linha de base atual (`9ef27df`), o teto espacial base usa `100 × 12 × 1,4 = 1.680` hab. mais bônus de verticalização (observado até `2.824`), os multiplicadores iniciais de ambiente (`0,90×` árido, `+45%` capital industrial, `1,55×` tecnologia) são neutralizados na calibração do Ano 0 e eleições usam candidato único por `argmax` (detalhes em [`docs/especificacao-cenarios.md`](docs/especificacao-cenarios.md)).
- **Decretos ao Vivo & Eventos Futuros:** 8 decretos institucionais no meio da simulação + injeção de eventos futuros.
- **Desafios da Sociedade (`ChallengesModal.tsx`, `src/engine/challenges.ts`):** agende **6 desafios configuráveis** (*Impacto de Meteoro*, *Apagão Tecnológico*, *Chuva de Dinheiro*, *Muro Dividindo a Cidade*, *Inverno Solar*, *Hiperlongevidade*) com fase de alerta, severidade ajustável e reação individual por valores (*Mobilizados*, *Abrigo Privado*, *Fé*, *Protesto*, *Adaptação*).
- **Bifurcar no Ano X (Fork):** congele o estado histórico e compare dois futuros alternativos mantendo eventos e políticas anteriores intactos.
- **Comparador Lado a Lado (`ScenarioComparatorView.tsx`):** dois Web Workers sincronizados, gráficos sobrepostos e `ComparatorReportModal.tsx` com exportação `.md`.
- **Ranking por sementes (aba de Comparar, `screens/compare/`):** escolha os cenários e rode de `5` a `50` sementes (horizontes de `50` a `1000` anos), as mesmas para todos. A tabela mostra a nota mediana, a faixa da pior à melhor semente, empate técnico, "Depende da semente", troca de regime e extinções, com **barra de progresso e cancelamento**. Clicar num cenário abre as bandas `p10–p90`, a taxa de sobrevivência, a estabilidade de regime, os regimes finais e o relatório detalhado (`MonteCarloReportModal.tsx`).

### 5. Score Geral Composto (0,00–10,00) & Relatório Completo com IA (Templates + Gemini API opcional)
- **Nota do cenário (`src/engine/scoring.ts`, modelo versão 2, `SCORE_MODEL_VERSION`):** nota contínua `0,00–10,00` (`A+` a `E`) com **6 pilares** (Bem-Estar & Saúde `25%`, Prosperidade Econômica `20%`, Equidade & Inclusão `18%`, Instituições & Liberdade `15%`, Sustentabilidade Ambiental `12%`, Vitalidade Demográfica `10%`), combinados por média geométrica ponderada. Cada variável conta em um pilar só. O estado final (média dos últimos 20 anos) pesa `60%` e a trajetória `40%`. A prosperidade pontua o crescimento desde o Ano 0, o bem-estar desconta o custo humano (mortes prematuras), e cada troca de regime custa `0,25` ponto por século (teto `0,80`). A penalidade por falta de liberdade é opcional. Há quatro perfis de peso (`SCORE_WEIGHT_PROFILES`). As decisões estão em [`docs/refinamento/DECISOES.md`](docs/refinamento/DECISOES.md), de D-16 a D-21.
- **Notas antigas não são comparáveis:** o modelo da nota mudou no Pacote F (versão 1 para 2). Uma nota calculada antes do Pacote F, guardada num relatório, num CSV de bateria ou num cenário exportado, não pode ser comparada com uma nota da versão 2. Compare só notas da mesma versão.
- Modais **"Resumo & IA"** / **"Relatório & IA"**: síntese narrativa determinística local por padrão (`.md` copiável/baixável) com suporte opcional à **Gemini API** em memória (`GeminiKeyPanel.tsx`, `@google/genai`, `Interactions API`, `store: false`, modelos `gemini-3.5-flash-lite`, `gemini-4-hydrogen`, `gemini-3.1-flash-lite`) e fallback automático.

---

## Calibração & Critérios de Aceite Verificados

- **Determinismo e Paridade (`lightMode`):** saída idêntica bit-a-bit entre execução padrão e `lightMode: true` (`prngState`, métricas anuais e `Score Composto`); zero `Math.random()` (`tests/prng.test.ts`, `tests/simulation.test.ts`, `tests/critiqueRegressions.test.ts`).
- **Desempenho:** 100 anos baseline executados em **`134,9–475,0 ms`** em ambiente de teste (`tests/simulation.test.ts`, requisito `< 2.000 ms`).
- **Suíte automatizada completa (`npm.cmd test`):** validada continuamente via Vitest (inclui determinismo, calibração, E/S JSON e segurança de interface). Confira [`docs/linha-de-base.md`](docs/linha-de-base.md) e [`docs/especificacao-cenarios.md`](docs/especificacao-cenarios.md) para os resultados da bateria de 13 sementes (390 execuções de 500 anos) e o alinhamento com a Seção 5.
- **Calibração inicial e centenária (`Baseline`, semente 42, observada após Pacote #6):**
  - **Ano 0:** `e0 = 71,96` anos · `TFR = 2,32` (média Anos 5–15 = `2,29`) · `Gini renda = 0,5468` · `Gini patrimônio = 0,8585` · `PIB/cap = US$ 7.878` (continuidade Ano 0→1 dentro de ±2,5%).
  - **Ano 50 / Ano 100 (`Baseline`, semente 42):** `pop = 104` no Ano 50 e `pop = 108` no Ano 100, `PIB/cap = US$ 36.990`, `e0 = 79,69` anos, `TFR = 1,62`, `felicidade = 74,32`, `Gini renda = 0,4399`, `saúde ambiental = 63,12%` e desemprego médio de `2,6%`.
- **Calibração estrutural de longo prazo (Pacotes #2–#6, auditoria 500 anos × 30 cenários, semente 42):**
  - `exactPop = 30/30` (contabilidade demográfica exata), `pinnedPrice070 = 0` e `zeroRuptures = 27/30`.
  - **Sobrevivência em baixa fecundidade:** `technocracy` (`pop = 106`, `Score = 7,55`).
  - **Reservas fracionárias acumuláveis:** `utopian_communism` atinge escolaridade `3,42` (`Score = 8,4`).
  - **Equidade e desempenho institucional:** `social_democracy` (`Gini = 0,28`, `PIB/cap = US$ 416.003`, `Score = 8,1`) e `communitarianism` (`Gini = 0,24`) com menor desigualdade que `free_market_minarchist` (`0,41`).
  - **Depreciação sem orçamento & Ateísmo de Estado:** `custom_anarchy_fm_arid` deprecia para `2` leitos hospitalares e `e0 = 16,3` (`Score = 1,23`); `totalitarian_dictatorship` (`7,5%`) e `central_planning_socialism` (`8,3%`) preservam minoria religiosa resiliente.
- **Diferenciação entre cenários:** os **22 presets curados** produzem trajetórias claramente distintas em Gini, felicidade, fertilidade e estabilidade de regime (`tests/simulation.test.ts`, `tests/politicsAndEnvironments.test.ts`, `tests/longHorizonCalibration.test.ts`).
- **Glossário rápido:**
  - **Semente (seed):** número inicial do PRNG `mulberry32` que torna toda a trajetória estocástica 100% reprodutível.
  - **Índice de Gini (`0` a `1`):** mede desigualdade de renda ou patrimônio (`0` = igualdade perfeita, `1` = concentração máxima).
  - **`e0` e `TFR`:** expectativa de vida ao nascer (anos) e taxa de fertilidade total esperada por mulher (reposição ≈ `2,1`).
  - **Legitimidade (`0%–100%`):** adesão cívica resultante de felicidade, igualdade, segurança e liberdade percebida; quedas abaixo do limiar de crise (ou atrito crônico ponderado pela repressão) desencadeiam transições de regime.
