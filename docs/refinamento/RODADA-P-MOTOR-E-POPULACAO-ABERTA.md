# Rodada P: motor publicado e população aberta

Este documento registra a rodada para dar contexto ao Antigravity. Não são necessários testes adicionais. Ele substitui as seções "Trabalho do motor que não foi publicado" e "Decisões pendentes" de `RODADA-O-RANKING-E-INTERFACE.md`: o ramo do motor (E1, E2, E2b, E3a e E3b) entrou no `main`.

## P1: comparações que viravam por acaso usam 20 sementes

- As 20 sementes são a 42 e as de 1 a 19 (`LONG_CALIBRATION_SEEDS` em `tests/helpers/seedMedian.ts`). Elas contêm as 5 de antes. Nenhum limite mudou.
- Comparações trocadas:
  - `longHorizonCalibration`, "bounds tech/GDP": todas as medianas do capitalismo de Estado no ambiente equilibrado. O Gini de renda deu 0,31, com mínimo de 0,24.
  - `longHorizonCalibration`, Mini-Pacote 2.1: totalitarismo contra comunismo utópico em 1.000 anos. Deu 6,97 contra 7,16.
  - `longHorizonCalibration`, Pacote #6: escolaridade do comunismo utópico no Ano 500.
  - `demographyPacoteC`, M-05: fecundidade da tecnocracia no Ano 500.
  - `demographyPacoteC`, M-06: razão de população entre teocracia e social-democracia. Antes usava só a semente 42.
- Custo: esses testes ficaram cerca de quatro vezes mais lentos.

## P2: população aberta no Capitalismo de Estado & Metrópole Tech

- O cenário pronto passou a ter `openPopulation: true`. É o único aberto; os demais continuam fechados.
- A tela de montagem ganhou o controle "População aberta". A importação de cenário passou a preservar o campo.
- Em 8 sementes e 1.000 anos, chegam de 273 a 359 imigrantes, contra 645 a 1.203 nascimentos.
- Os testes que medem o cenário fechado (`extinctionCause`, `familyPolicyCostE1`, `familyPolicyMemoryE3a`) agora declaram `openPopulation: false`. As asserções não mudaram.
- Teste novo: `tests/openPopulationPresetP2.test.ts`.

## Resultado

Ranking de 5 cenários, sementes 1 a 20, 1.000 anos, perfil Equilibrado:

| Cenário | Nota mediana | Extinções |
|---|---:|---:|
| Capitalismo de Estado & Metrópole Tech | 7,46 | 0 de 20 |
| Tecnocracia | 7,32 | 1 de 20 |
| Comunismo Clássico Utópico | 7,16 | 0 de 20 |
| Comunitarismo | 7,01 | 0 de 20 |
| Planejamento Central | 6,94 | 0 de 20 |

O primeiro lugar do Capitalismo de Estado & Metrópole Tech não compara só regimes: ele é o único com imigração. Para comparar em condições iguais, use a mesma opção de população nos cinco.

- Suíte: 438 testes em 75 arquivos, todos passam.
- Bateria da semente 42 em 500 anos: 14 de 16 critérios (antes, 13). Falham a anarquia, com 15 trocas de regime (limite de 10), e a catástrofe composta, que uma semente só não decide.
- Navegador: conferidos o botão "Medir efeito" com um decreto real, o controle "População aberta" e o console sem erros.

## Em aberto

- O piso de Gini (0,1625) fica abaixo do real (0,20 a 0,25), porque `politicsAndEnvironments` exige menos de 0,18 no comunismo utópico.
- A memória longa da política familiar (E3a) não reduziu a extinção do cenário fechado: 16 de 20 no Ano 500, contra 14 antes. Ela ficou no motor; o efeito isolado com 20 sementes não foi medido.
