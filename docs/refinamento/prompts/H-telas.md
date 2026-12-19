# Pacote H — Telas do redesign

Cole depois de `00-CONTEXTO.md`. Detalhe completo na seção 10.10 de `docs/refinamento/REFINAMENTO-HUMANITY-SANDBOX.md`.

**Branch:** `refino/h-telas`

## Objetivo

Aplicar a seção 8.4 do documento. Cinco etapas; pare ao fim de cada uma.

## Antes de começar

Leia a seção 10.10 do documento e o texto completo de cada código citado abaixo. Escreva o plano (itens, arquivos, testes) e espere meu "ok".

## Tarefas

1. **H1. Casca.** Barra superior (D-01), faixa de indicadores (D-02) e transporte (D-06). Componentes `Stat`, `ScoreBadge`, `Timeline`, `EventMark`. Referência: `prototipo/simular.html`.
2. **H2. Palco e painel de leitura.** Uma barra no palco (D-05), `DistrictMap` como visão padrão, painel com as abas Resumo, Nota, Crônica e Pessoas (D-03, D-04). Referências: `simular.html`, `simular-aba-nota.html`, `simular-aba-cronica.html`.
3. **H3. Novo experimento.** Tela no lugar do modal de configuração (D-08), com `QuestionCard` e `ParamSlider`. Campo `questionPt` nos 22 presets. Referência: `novo-experimento.html`.
4. **H4. Comparar.** Uma tela com as abas "Ranking por sementes" e "Dois cenários lado a lado" (D-09). `RankingTable` como `<table>` real e `RangeBar`. Referência: `comparar.html`.
5. **H5. Celular e tablet.** D-10 e D-11. Referência: `celular.html`.
6. Em cada etapa, aplique D-07 (gráficos) e D-12 (texto) nos arquivos tocados.
7. Copie medidas, espaçamentos e textos dos HTML de referência. Não copie o HTML: escreva componentes React com os tokens.

## Aceite

- Em 1024 px nada corta nem se sobrepõe. Em 375 px o botão Reproduzir está visível e a página não rola na horizontal.
- O app abre sem pessoa selecionada, na aba Resumo.
- A aba Nota mostra a decomposição real de `computeScenarioScore`.
- Mudar só a semente não renomeia o cenário. Trocar de cenário com anos simulados pede confirmação.
- Alvos de toque de 44 px no celular.
- `npm.cmd run typecheck` e `npm.cmd test` passam.

## Revisão humana

Pare ao fim de cada etapa e me mostre capturas em 1440 px, 1024 px e 375 px, nos dois temas. Antes de H2, pergunte se o Diorama 2.5D continua como visão padrão.

## Entrega

Siga o "Formato da entrega" de `00-CONTEXTO.md`.
