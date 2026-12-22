# Rodada R: recuperação do Estado e ranking com regime travado

## Problema

Governos populistas reduzem a capacidade do Estado (0,005 por ano, até 0,35) e elevam a corrupção (0,004 por ano, até 0,72). Nenhuma regra desfazia o dano sob o mesmo regime. Com o regime travado, 49 de 50 sementes do Livre Mercado terminavam na corrupção máxima.

## R1: recuperação

- Quando o governante não é populista, a capacidade sobe 0,0025 e a corrupção cai 0,002 por ano, até a linha de base do regime.
- A velocidade é metade da do dano. É uma escolha de modelagem, não um dado histórico.
- A linha de base inclui os decretos. A regra só repara dano: um nível melhor que a linha de base é mantido.
- Parâmetros em `src/engine/config.ts`: `stateCapacityRecoveryPerYear` e `corruptionRecoveryPerYear`. Função: `recoverInstitutions`.

## R2: teste de extinção

O teste "democracias ricas não se extinguem em 500 anos" exigia zero falhas em 10 sementes e virou com a semente 9 do Baseline. Em 60 sementes de três democracias, houve 2 extinções em 180 histórias antes da R1 e 2 depois. O critério passou a ser no máximo 5% de 60 sementes, com aprovação do responsável pelo projeto.

## Ranking com regime travado

50 sementes, 1000 anos, população aberta e ambiente equilibrado para todos, perfil Equilibrado.

| # | Cenário | Antes | Depois |
|---:|---|---:|---:|
| 1 | Eco-Democracia | 8,02 | 8,04 |
| 2 | Democracia Social | 7,75 | 7,75 |
| 3 | Monarquia Constitucional | 7,35 | 7,35 |
| 4 | Baseline e Pós-Crise | 7,03 | 7,17 |
| 6 | Tecnocracia | 7,16 | 7,16 |
| 7 | Capitalismo de Estado | 7,12 | 7,12 |
| 8 | Comunismo Utópico | 7,05 | 7,05 |
| 9 | Livre Mercado | 6,13 | 6,72 |
| 10 | Comunitarismo e Comuna Agrária | 6,37 | 6,69 |
| 12 | Minarquia | 5,45 | 6,25 |
| 13 | Planejamento Central | 6,20 | 6,20 |
| 14 | Monarquia Absolutista | 5,79 | 5,79 |
| 15 | Teocracia | 5,46 | 5,46 |
| 16 | Ditadura Totalitária | 5,34 | 5,34 |
| 17 | Autocracia | 5,26 | 5,26 |
| 18 | Ditadura Militar | 5,13 | 5,13 |
| 19 | Populismo de Esquerda | 4,75 | 4,75 |
| 20 | Populismo de Direita | 3,42 | 3,42 |
| 21 | Oligarquia | 3,02 | 3,02 |
| 22 | Anarquia | 1,50 | 1,50 |

Empates técnicos: 4º ao 8º, 9º ao 11º, 12º e 13º. No mesmo ambiente, Baseline e Pós-Crise são idênticos, assim como Comunitarismo e Comuna Agrária.

Cada cenário é um pacote de governo, economia e religião. A trava mantém regimes que cairiam por baixa legitimidade.

## Ranking livre

Nenhum cenário mudou além da margem de erro. As extinções passaram de 49 para 46 em 1.100 histórias. A Eco-Democracia (7,55) e a Democracia Social (7,54) seguem empatadas na frente.

## Verificação e pontos em aberto

- Bateria de aceite com a semente 42: 14 de 16. Falham a anarquia (15 trocas, limite de 10) e a catástrofe composta, que uma semente não decide.
- Os regimes populistas travados seguem no pior nível, porque neles todo governante eleito é populista por definição.
