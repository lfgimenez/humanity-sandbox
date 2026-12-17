# Camada de Interface (`src/ui/`)

Interface web construída com **React 18**, **TypeScript**, **Tailwind CSS v4**, **Canvas 2D** e **Recharts**, comunicando-se com o motor determinístico exclusivamente através de `SimulationWorkerClient` (`src/engine/workerClient.ts`) — incluindo um pool paralelo dedicado de Web Workers descartáveis para execuções **Monte Carlo**.

## Estrutura

- `App.tsx`: workspace principal estilo SimCity, atalhos globais de teclado (`Espaço`, `←`, `→`, `Shift+→`, `Esc`), ARIA `tablist`/`tabpanel`, layout responsivo e carregamento sob demanda (`React.lazy`) para `ScenarioComparatorView` e `MonteCarloView`.
- `styles.css`: configuração Tailwind v4, `tabular-nums`, contorno de foco `:focus-visible` e suporte a `prefers-reduced-motion`.
- `hooks/`:
  - `useSimulation.ts`: ciclo de vida do Web Worker, deltas (`STEP_DELTA`), controle de duração ao vivo (`SET_DURATION`), orquestração de pool Monte Carlo (`runMonteCarlo` com `AbortController` e progresso em tempo real) e cache LRU limitado (`LruCache(60)`) de snapshots de replay.
  - `useNarrative.ts`: estado em memória da chave Gemini API e cache por `(runKey, personId, year)`.
  - `useAccessibleModal.ts`: focus-trap, fechamento por `Esc` e restauração de foco em modais acessíveis.
- `narrative/`:
  - `factExtractor.ts`: extração estrita de fatos do snapshot atual/anterior, eventos e métricas.
  - `templateNarrator.ts`: gerador determinístico local de diários (1ª pessoa, 2–3 frases), biografias póstumas (3–5 frases) e síntese do cenário (5–8 frases).
  - `geminiNarrator.ts`: cliente opcional `@google/genai` (dynamic import, `store: false`) com fallback automático para templates.
  - `reportBuilder.ts`: agregador completo `Ano 0 → Ano N`, pilares do Score Composto e exportador Markdown (`.md`).
  - `advancedReports.ts`: geração dos relatórios estendidos de **Comparador** e **Monte Carlo** (incluindo distribuição de regimes finais `finalRegimes`, distinção entre *Score Composto* e *Score Anual p50*, e `DP` formatado em moeda para PIB per capita).
- `components/`:
  - Palco Visual (`views/`): `CivilizationStage.tsx` (alternância entre **Diorama Vivo** em `IsometricDioramaView.tsx`, **Núcleos & Fluxos** em `LivingHubsView.tsx`, **Rio do Tempo** em `CivilizationRiverView.tsx` e **Mapa 2D** em `CityMapCanvas.tsx`), apoiado por `viewDataHelpers.ts`.
  - Controles principais: `TopBar.tsx`, `CityMapCanvas.tsx` (offscreen static layer + rAF + Pointer Events/pinça), `TimeControlBar.tsx`, `AssumptionsModal.tsx`.
  - Pessoa, líderes e eventos: `PersonPanel.tsx`, `EventsHighlightsPanel.tsx`, `LeadersLineagesPanel.tsx`, `NarrativeSummaryModal.tsx`.
  - Estatísticas (`stats/`): `FullStatsPanel.tsx` (4 sub-abas, filtro de marcos, modo Expandir), `AgePyramidChart.tsx`, `CausalXRayCard.tsx`, `GroupComparisonPanel.tsx`, `PoliticalCompassCard.tsx`.
  - Experimentação (`scenarios/`): `ScenarioConfigModal.tsx`, `LiveDecreesModal.tsx`, `ChallengesModal.tsx`, `ForkModal.tsx`, `ScenarioComparatorView.tsx`, `ComparatorReportModal.tsx`, `MonteCarloView.tsx` (barra de progresso por semente, tempo decorrido/estimado, cancelamento imediato e aviso de lotes grandes), `MonteCarloReportModal.tsx` e `GeminiKeyPanel.tsx`.
- `utils/`: `colors.ts` (paleta padrão e Okabe-Ito daltônica), `format.ts`, `statsHelpers.ts`, `scenarioIO.ts` e `lruCache.ts`.

## Regras Arquiteturais

1. **Nunca** importar módulos de `src/ui/` dentro de `src/engine/`, `src/data/` ou `src/scenarios/`.
2. **Nunca** usar armazenamento persistente de navegador para estado/chaves de sessão (`tests/polish.test.ts` audita estaticamente todo `src/` para manter estado 100% em memória).
3. **Nunca** inventar dados fora dos snapshots/métricas devolvidos pelo motor.
