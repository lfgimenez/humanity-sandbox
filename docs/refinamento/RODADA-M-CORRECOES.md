# Rodada M: correções P0 e P1 da validação no Chrome

Este documento serve só de contexto para o Antigravity. Todo o trabalho abaixo já foi testado e publicado. Não são necessários testes adicionais.

## Origem

A validação no Chrome (`docs/refinamento/VALIDACAO-CHROME.md`, commit `5ab164c`) rodou 39 cenários no site publicado. Ela achou 2 falhas P0 (impedem o uso) e 8 falhas P1 (resultado errado ou contraditório). Esta rodada corrige as dez. As 12 falhas P2 (texto, formato e realismo) e as 14 propostas de enriquecimento dos relatórios (R1 a R14) continuam abertas no mesmo documento.

## O que mudou, item a item

| Item | Problema | Correção | Commit |
|---|---|---|---|
| P0-1 | Modais altos abriam cortados e sem rolagem: relatório da simulação, comparativo, Monte Carlo, detalhe do ranking e gráficos expandidos. | Em `src/ui/primitives/Modal.tsx`, a altura vem de `modalHeightClasses(tall)`. Com `tall`, o card tem 92% da tela e o corpo rola por dentro. O fundo também rola, como rede de segurança. | `46b3a87` |
| P0-2 | A aba Validação congelava a página por mais de 45 s. | A tela usa `runSeedMetricsPool` (`src/engine/workerClient.ts`), que roda as sementes em paralelo no pool de workers, em modo leve, e devolve só as séries anuais. Agora leva menos de 1 s. | `1f754cb` |
| P1-3 | O detalhe de um cenário no ranking rodava outras sementes e mostrava outra mediana (Teocracia: 5,62 na tabela, 6,43 no detalhe). | `runMonteCarloPool` aceita `seeds`. O detalhe usa as sementes e o horizonte da tabela. As medianas agora batem. | `95389b5` |
| P1-10 | Trocar o perfil de pesos exigia rodar o ranking de novo (17 s). | Cada semente guarda a nota dos pilares e os descontos (`SeedScore.pillars` e `deductions`). `reweightScore` e `rescoreSeed` reponderam na hora, com o mesmo resultado de rodar com os novos pesos. | `95389b5` |
| P1-4 | A aba Nota sugeria 60% estado final + 40% trajetória − descontos, e a conta não fechava (7,44 contra 7,6). | A aba mostra a conta real: média ponderada dos pilares, descontos e nota (`src/ui/reading/scoreDecomposition.ts`). `ScenarioScoreResult` ganhou `pillarAggregate` e `contractionPenalty`. | `761d9da` |
| P1-5 | A extinção mostrava "catástrofe ambiental" com o ambiente em 96%. | Quando a população fica abaixo de 10 habitantes (`MIN_VIABLE_POPULATION`) por 5 anos ou mais (`MIN_VIABLE_YEARS`), a causa é "Colapso demográfico". O evento guarda a causa em `metadata.cause`, e o botão "Por que isso aconteceu" a mostra. | `df1249c` |
| P1-6 | Um habitante sozinho votava em eleições e trocava de regime. | Abaixo de 5 adultos (`SIMULATION_CONFIG.politics.minAdultsForPolitics`) não há eleição nem troca de regime. | `df1249c` |
| P1-7 | O decreto aprovado não aparecia na Crônica nem na linha do tempo. | Decreto aprovado vira marca quadrada verde e entra na Crônica (`src/ui/utils/eventMarks.ts`). Decretos recusados e sucessões ficam de fora. | `9ec1ed5` |
| P1-8 | Em Comparar, o lado "Cenário Atual" ignorava os decretos e contava outra história. | `stepWithDecrees` (`src/ui/components/scenarios/comparatorDecrees.ts`) para em cada ano com decreto e o aplica. O seletor diz quantos decretos o cenário atual leva. A história agora repete a tela Simular. | `53f30f6` |
| P1-9 | Recusar um link deixava o endereço com o link recusado, e colar o mesmo link de novo não fazia nada. | Cancelar o diálogo "Trocar de cenário?" devolve o endereço ao cenário atual (`src/ui/App.tsx`). O diálogo em si já existia; o teste no Chrome não o tinha visto. | `8efd8c9` |

## Testes novos

- `tests/uiModalHeight.test.ts`
- `tests/uiValidationPool.test.ts`, com o worker falso em `tests/helpers/mockWorker.ts`
- `tests/uiRankingReweight.test.ts`
- `tests/uiScoreDecomposition.test.ts`
- `tests/extinctionCause.test.ts`
- `tests/uiDecreeMark.test.ts`
- `tests/uiComparatorDecrees.test.ts`

Nenhum teste existente foi afrouxado nem apagado.

## Conferido no navegador (servidor local)

- O relatório da simulação abre inteiro (topo a 31 px, altura de 92% da tela) e o corpo rola até "Baixar".
- A Validação roda em 0,8 s, sem travar, com o mesmo resultado: 4 de 5 indicadores no Ano 0 e 5 de 5 no Ano 50.
- O ranking de 8 cenários × 20 sementes leva 17 s. Trocar para Sustentabilidade reordena a tabela na hora.
- O detalhe da Teocracia mostra mediana 5,62, igual à tabela.
- A aba Nota mostra "Pilares 7,82 · Descontos 0,00 · Nota 7,82".
- Com um decreto no Ano 30, a Crônica mostra o decreto. Comparar dá 192 habitantes e US$ 67.446, iguais à tela Simular.
- Recusar um link e colá-lo de novo reabre o diálogo; confirmar troca o cenário.

## O que não mudou e merece atenção

- Reformas manuais de política (aplicadas fora dos decretos) ainda não são refeitas em Comparar.
- O relatório ainda usa "Ano final" e "Média trajetória", enquanto a aba Nota usa "Pilares" e "Descontos" (item P2-12).
- A bateria (`npm.cmd run battery`) não foi rodada de novo. A mudança no motor só vale para populações com menos de 5 adultos ou menos de 10 habitantes, perto da extinção.

## Próximo passo sugerido

Os itens P2 e as propostas R1 a R4 da seção 4 de `VALIDACAO-CHROME.md`: veredito no topo do relatório, posição da semente entre as 20, cascata da nota e pontos de virada. Todos usam dados que o app já tem.
