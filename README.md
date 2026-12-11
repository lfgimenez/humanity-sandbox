# Sandbox da Humanidade

Simulador determinístico de sistemas sociais em tempo contínuo anual para explorar como regimes políticos, sistemas econômicos, políticas religiosas, cultura, demografia e choques globais moldam uma cidade fechada ao longo de décadas.

> **Aviso de Modelagem (Modelo de Brinquedo):** Todos os coeficientes e regras de transição deste simulador são **heurísticas ajustáveis** para comparação experimental de cenários — não representam previsões científicas, econômicas ou demográficas reais. Todas as premissas estão documentadas no botão **Suposições** dentro do aplicativo e em `src/engine/assumptions.ts`.

---

## Como Executar

**Pré-requisitos:** Node.js 20+ e npm (no Windows com PowerShell restrito, use `npm.cmd`).

```powershell
# Instalar dependências
npm.cmd install

# Iniciar servidor de desenvolvimento (http://localhost:5173/)
npm.cmd run dev

# Checagem estrita de tipos TypeScript
npm.cmd run typecheck

# Executar suíte completa de testes automatizados (15 arquivos / 68 testes)
npm.cmd test

# Gerar build de produção (dist/)
npm.cmd run build
```

---

## Arquitetura do Sistema

- **Motor puro e determinístico (`src/engine/`, `src/data/`, `src/scenarios/`):**
  - Zero dependências de DOM, React ou LLM; zero uso de `Math.random()`.
  - Toda aleatoriedade passa pelo PRNG determinístico `mulberry32` (`src/engine/prng.ts`). Mesma semente + mesmo cenário produzem exatamente a mesma história.
  - Execução isolada em **Web Worker** (`src/engine/simulation.worker.ts` / `workerClient.ts`) utilizando deltas incrementais (`STEP_DELTA`) e consultas sob demanda (`GET_SNAPSHOT`, `GET_PERSON_TIMELINE`, `GET_LINEAGES`, `APPLY_DECREE`, `UPDATE_POLICIES`, `FORK`, `RUN_MONTE_CARLO`).
- **Coorte inicial (`humanidade_100.json` → `src/data/loader.ts`):**
  - 100 personagens iniciais distribuídos nos 5 distritos residenciais (`Centro`, `Distrito Industrial`, `Bairro Popular`, `Bairro Alto`, `Zona Agrícola`), com ruído inicial de ±20% por semente, concentração patrimonial realista (top 1% com ~40% da riqueza), conversão dos 5 eixos de valores (`-1` a `+1`), religiosidade e laços bidirecionais.
- **Domicílios e topologia compartilhada (`households.ts`, `cityLayout.ts`):**
  - Grade 48×32 com 6 distritos não sobrepostos + 5 marcos cívicos (`Prefeitura`, `Hospital Central`, `Escola Pública`, `Templo Principal`, `Tribunal`).
  - Casais, dependentes e órfãos acolhidos vivem em `Household` compartilhados; bloqueio de união entre parentes próximos, equilíbrio de oferta agrícola e herança exata via `partnerIdAtDeath`.
- **Persistência exclusivamente em memória:**
  - Nenhuma informação (cenários, caches de replay, diários ou chave opcional da Gemini API) é gravada em `localStorage` ou `sessionStorage`. Exportações e backups ocorrem via arquivos **JSON**, **CSV** e **Markdown (`.md`)**.

---

## Funcionalidades Principais

### 1. Mapa Diorama 2.5D Interativo & Controles de Tempo Flexíveis
- **Diorama 2.5D em Canvas otimizado:** prédios extrudados por nível tecnológico, avenidas conectadas, canal fluvial/árvores sensíveis à saúde ambiental e ao clima, mini-cidadãos expressivos (coroa do governante, abrigo privado, caminhada animada) e botão **Balões** mostrando posturas e alertas em tempo real (`CityMapCanvas.tsx`), com animações dedicadas por desafio (meteoro + domo/torre de defesa, muro urbano, neve, chuva de moedas, apagão e aura de longevidade).
- **7 modos de cor:** Renda, Saúde, Felicidade, Religião, Etnia, Idade e Escolaridade + **3 mapas de calor por distrito** (Riqueza, Felicidade, Saúde) + **paleta daltônica Okabe-Ito**.
- **Horizonte flexível e navegação temporal:** duração configurável de **`1` a `2000` anos** (padrão `100`), ajustável **ao vivo na barra inferior** sem reiniciar a simulação (mais botão rápido `+50a`), além de Play/Pausa (`Espaço`), velocidades `1x` / `5x` / `20x`, `-1a` (`←`), `+1a` (`→`), `+10a` (`Shift + →`), replay e `Acompanhar`.

### 2. Painel do Personagem, Diário Anual & Biografia Póstuma
- Busca rápida, chips de acompanhados (`pin`), indicadores vitais, 5 eixos de valores, linha do tempo clicável por marco e mini-gráficos individuais.
- **Diário Anual (1ª pessoa, 2–3 frases)** com navegação ano a ano, gerado de forma 100% factual a partir do snapshot atual, do ano anterior e dos eventos reais.
- **Biografia Final (3–5 frases)** exibida automaticamente quando o personagem morre, além de árvore genealógica e rede de laços clicável.

### 3. Dashboard de Estatísticas & Raio-X Causal
- **Modo Expandir:** abre o dashboard em modal amplo de 2 colunas para análise confortável das séries temporais.
- **Filtro de Marcos:** alterne entre `Nenhum`, `Crises & Regimes` (padrão) e `Todos` para controlar linhas verticais de referência nos gráficos.
- **4 sub-abas especializadas (1 escala clara por gráfico, eixo X alinhado ao Ano 0):**
  - **Demografia:** Pirâmide etária interativa por sexo e faixa quinquenal, População & Domicílios, Nascimentos & Óbitos, Expectativa de vida (`e0`), Fertilidade Total (`TFR` com linha de reposição `2,1`) e Mortalidade Infantil (`‰`).
  - **Economia:** PIB per capita (`US$`), Índice de Preços (base `1,00`), Desigualdade (Gini de renda e patrimônio), Faixas de Renda (`%`), Desemprego & Setor Informal (`%`), Meio Ambiente & Fertilidade do Solo (`%`) e Progresso Tecnológico (`×`).
  - **Cultura & Política:** **Bússola Política 2D (Esquerda ↔ Direita × Libertário ↔ Autoritário)** com distribuição percentual e polarização (`PoliticalCompassCard.tsx`), **Raio-X Causal** (decomposição da Legitimidade e Felicidade com `valor / máx` e `Δ` anual), gráfico de **Espectro Esquerda ↔ Direita**, Legitimidade Política (`%` com limiar de crise em `35%`), Felicidade & Saúde (`0–100`), Escolaridade (`0–5`), Fome Média (`%`), Participação das Religiões (`%`), **5 Eixos de Valores Médios** (Autoridade, Tradição, Coletivismo, Nacionalismo e Pragmatismo) e Religiosidade Média (`%`).
  - **Grupos:** curvas de felicidade por Religião, Etnia, Sexo, Faixa de Renda ou Distrito e tabela comparativa `Ano 0 → Ano X` com tamanho da amostra (`n`).
- **Aba Linhagens & Líderes:** exibe o **Chefe de Estado / Governo em exercício** (Rei/Rainha com sucessão dinástica, General-Presidente, Líder Populista, Presidente etc.), top 5 líderes de opinião emergentes e sobrevivência das 100 linhagens fundadoras.

### 4. Experimentação Contrafactual: Regimes, Ambientes, Decretos, Fork, Comparador & Monte Carlo
- **Configurar Cenário:** **22 presets curados em 4 categorias**, **18 modelos de governo** (incluindo Ditadura Militar, Ditadura Totalitária, Monarquia Absolutista e Constitucional, Comunismo Clássico Utópico, Populismo de Esquerda e Direita, Minarquia, Oligarquia e Eco-Democracia), **9 sistemas econômicos** (incluindo Comunismo de Abundância, Capitalismo de Estado, Economia Verde e Capitalismo Extrativista), **6 ambientes iniciais de cidade** (`CITY_ENVIRONMENTS`), 6 políticas religiosas, semente, duração e agenda de eventos. Alterações manuais atualizam automaticamente o rótulo para `Personalizado (...)`.
- **Decretos ao Vivo & Eventos Futuros:** aplique 8 decretos institucionais no meio da simulação ou agende choques futuros (ex.: pandemia no Ano 30).
- **Desafios da Sociedade & Comportamento Coletivo (`ChallengesModal.tsx`, `src/engine/challenges.ts`):** agende **6 desafios configuráveis** (*Impacto de Meteoro*, *Apagão Tecnológico*, *Chuva de Dinheiro*, *Muro Dividindo a Cidade*, *Inverno Solar*, *Hiperlongevidade*) com ano de alerta prévio, ano-alvo, duração e severidade (`0,6×`/`1,0×`/`1,5×`), observando como cada habitante reage pelos seus 5 eixos de valores (*Mobilizados*, *Abrigo Privado*, *Fé*, *Protesto*, *Adaptação*) e como diferentes regimes constroem a preparação coletiva (`0–100%`).
- **Bifurcar no Ano X (Fork):** congele o estado histórico no ano inspecionado e divida a história para comparar dois futuros alternativos lado a lado.
- **Comparador Lado a Lado:** dois Web Workers sincronizados, 2 mapas independentes, gráficos sobrepostos (incluindo **Score Geral 0–10**), tabela de divergências finais, banner comparativo de Score Geral e modal **Relatório & IA** com síntese analítica (templates ou Gemini API), decomposição dos 6 pilares, tabela estatística completa (Final, Média, Pico e Δ) e exportação `.md`.
- **Monte Carlo:** execute de 10 a 100 sementes diferentes com resumo ampliado (`min`, `p10`, `p50`, `média`, `p90`, `máx`, `desvio padrão`), faixas `p10–p90`, taxa de sobrevivência e estabilidade de regime, gráfico de **Score Geral Composto (0–10)** e modal **Relatório & IA** completo com exportação `.md`.

### 5. Score Geral Composto (0,00–10,00) & Relatório Completo com IA (Templates + Gemini API opcional)
- **Score Geral Composto (`src/engine/scoring.ts`):** nota contínua com 2 casas decimais (`0,00` a `10,00` + conceito `A+` a `E`) agregando **6 pilares ponderados**: Bem-Estar & Saúde (`25%`), Prosperidade Econômica (`20%`), Equidade & Inclusão (`18%`), Instituições & Liberdade (`15%`), Sustentabilidade Ambiental (`12%`) e Vitalidade Demográfica (`10%`), combinando estado final (`60%`), média da trajetória histórica (`40%`) e penalidade por rupturas institucionais (`até -0,80`), visível na barra de KPIs, no **Relatório Completo**, no **Comparador** e no **Monte Carlo**.
- Modais **"Resumo & IA"** (Simulação Única) e **"Relatório & IA"** (Comparador e Monte Carlo):
  - **Relatório Completo / Estatístico:** KPIs principais e Score Geral por pilar, Síntese Narrativa (com opção de **Copiar (.md)** e **Baixar (.md)**), tabelas comparativas `Ano 0 → Ano N` com `Δ` (Demografia, Economia & Meio Ambiente, Sociedade & Política), distribuição de religiões, 5 eixos de valores, faixas de renda, resumo por distritos, Top 5 linhagens, líderes de opinião e cronologia de marcos históricos (ou comparativos A vs B e percentis `p10–p90` no Comparador e Monte Carlo).
  - **Configurar Gemini API (Opcional):** suporta chave fornecida pelo usuário **apenas em memória** (`GeminiKeyPanel.tsx`) via `@google/genai` (`Interactions API`, `store: false`, modelos `gemini-3.5-flash-lite`, `gemini-4-hydrogen`, `gemini-3.1-flash-lite`) com fallback automático para templates determinísticos locais caso não haja chave ou em falhas de rede/cota.

---

## Calibração & Critérios de Aceite Verificados

- **Determinismo:** saída idêntica com mesma semente e cenário (`tests/prng.test.ts`, `tests/simulation.test.ts`, `tests/critiqueRegressions.test.ts`).
- **Desempenho:** 100 anos baseline executados em **`274,6 ms`** (requisito: `< 2.000 ms`).
- **Calibração inicial (Baseline, semente 42):**
  - Ano 0: `e0 = 71,96` anos · `TFR = 2,16` (média anos 5–15 = `2,36`) · `Gini renda = 0,5676` · `Gini patrimônio = 0,8602`.
  - Longo prazo realista (rendimentos decrescentes na fronteira tecnológica, efeito Baumol nos custos urbanos, saúde individual com equilíbrio estratificado por idade/fragilidade em `demography.ts`, pressão ambiental escalada pelo PIB com teto limpo assintótico, resposta do mercado agrícola à escassez e longevidade tecnológica gradual): no **Ano 100 (Baseline, semente 42)** atinge `pop = 156` (`121` no Ano 50), `PIB/cap = US$ 49.843`, `e0 = 85,24` anos, `TFR = 2,12`, `felicidade = 77,99`, `saúde ambiental = 99,84%` e desemprego médio de `2,4%`.
- **Diferenciação entre cenários:** os 9 presets geram trajetórias claramente distintas em desigualdade (Gini), bem-estar (felicidade) e fertilidade.
- **Glossário rápido:**
  - **Semente (seed):** número inicial do PRNG `mulberry32` que torna toda a trajetória estocástica 100% reprodutível.
  - **Índice de Gini (`0` a `1`):** mede desigualdade de renda ou patrimônio (`0` = igualdade perfeita, `1` = concentração máxima).
  - **`e0` e `TFR`:** expectativa de vida ao nascer (anos) e taxa de fertilidade total esperada por mulher (reposição ≈ `2,1`).
  - **Legitimidade (`0%–100%`):** adesão cívica resultante de felicidade, igualdade, segurança e liberdade percebida; quedas sustentadas abaixo de `35%` desencadeiam crises de regime.
