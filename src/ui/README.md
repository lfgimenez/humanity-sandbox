# Camada de Interface (`src/ui/`)

Interface web construída com **React 18**, **TypeScript**, **Tailwind CSS v4**, **Canvas 2D** e **Recharts**, comunicando-se com o motor determinístico exclusivamente através do cliente assíncrono `SimulationWorkerClient` (`src/engine/workerClient.ts`).

## Estrutura

- `App.tsx`: workspace principal estilo SimCity, atalhos globais de teclado (`Espaço`, `←`, `→`, `Shift+→`, `Esc`), ARIA `tablist`/`tabpanel`, layout responsivo e carregamento sob demanda (`React.lazy`) para `ScenarioComparatorView` e `MonteCarloView`.
- `styles.css`: configuração Tailwind v4, `tabular-nums`, contorno de foco `:focus-visible` e suporte a `prefers-reduced-motion`.
- `hooks/`:
  - `useSimulation.ts`: ciclo de vida do Web Worker, deltas (`STEP_DELTA`) e cache LRU limitado (`LruCache(60)`) de snapshots de replay.
  - `useNarrative.ts`: estado em memória da chave Gemini API (sem `localStorage`) e cache por `(runKey, personId, year)`.
- `narrative/`:
  - `factExtractor.ts`: extração estrita de fatos do snapshot atual/anterior, eventos e métricas.
  - `templateNarrator.ts`: gerador determinístico local de diários (1ª pessoa, 2–3 frases), biografias póstumas (3–5 frases) e síntese do cenário (5–8 frases).
  - `geminiNarrator.ts`: cliente opcional `@google/genai` (dynamic import, `store: false`) com fallback automático para templates.
  - `reportBuilder.ts`: agregador completo `Ano 0 → Ano N` e exportador Markdown (`.md`).
- `components/`:
  - Mapa e controles: `TopBar.tsx`, `CityMapCanvas.tsx` (offscreen static layer + rAF direto), `TimeControlBar.tsx`, `AssumptionsModal.tsx`.
  - Pessoa e eventos: `PersonPanel.tsx`, `EventsHighlightsPanel.tsx`, `LeadersLineagesPanel.tsx`, `NarrativeSummaryModal.tsx`.
  - Estatísticas (`stats/`): `FullStatsPanel.tsx` (4 sub-abas, filtro de marcos, modo Expandir), `AgePyramidChart.tsx`, `CausalXRayCard.tsx`, `GroupComparisonPanel.tsx`.
  - Experimentação (`scenarios/`): `ScenarioConfigModal.tsx`, `LiveDecreesModal.tsx`, `ForkModal.tsx`, `ScenarioComparatorView.tsx`, `MonteCarloView.tsx`.
- `utils/`: `colors.ts` (paleta padrão e Okabe-Ito daltônica), `format.ts`, `statsHelpers.ts`, `scenarioIO.ts` e `lruCache.ts`.

## Regras Arquiteturais

1. **Nunca** importar módulos de `src/ui/` dentro de `src/engine/`, `src/data/` ou `src/scenarios/`.
2. **Nunca** usar `localStorage` ou `sessionStorage` (`tests/polish.test.ts` audita estaticamente todo `src/`).
3. **Nunca** inventar dados fora dos snapshots/métricas devolvidos pelo motor.
